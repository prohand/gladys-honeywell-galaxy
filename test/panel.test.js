import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { areaIds } from '../src/devices/area.js';
import { zoneIds } from '../src/devices/zone.js';
import { CONTROL_ERRORS, GalaxyPanel, SCENE_TRIGGERS } from '../src/galaxy/panel.js';
import { setup } from './fixtures/setup.js';

const house = (config) => config.areaList[0];
const garage = (config) => config.areaList[1];

test('a read publishes the mode and alarm of each group and the state of each zone', async () => {
  const { gladys, runtime, config, fakePanel } = setup({
    panel: { zones: { 1001: 'open', 1002: 'tamper_open' } },
  });
  await runtime.poll();

  const houseIds = areaIds(gladys, config, house(config));
  const garageIds = areaIds(gladys, config, garage(config));
  assert.equal(gladys.fake.lastState(houseIds.feature('mode')), 'unset');
  assert.equal(gladys.fake.lastState(houseIds.feature('alarm')), 0);
  assert.equal(gladys.fake.lastState(garageIds.feature('mode')), 'set');

  const door = zoneIds(gladys, config, config.zoneList[0]);
  const hall = zoneIds(gladys, config, config.zoneList[1]);
  assert.equal(gladys.fake.lastState(door.feature('detection')), 0, 'an open door reads 0');
  assert.equal(gladys.fake.lastState(door.feature('state')), 'open');
  assert.equal(gladys.fake.lastState(hall.feature('detection')), 0);
  assert.equal(gladys.fake.lastState(hall.feature('tamper')), 1);

  assert.deepEqual(fakePanel.received, ['<login>', 'SA', 'SA91', 'ZS1001', 'ZS1002']);
});

test('a second read with nothing new publishes nothing', async () => {
  const { gladys, runtime } = setup();
  await runtime.poll();
  const count = gladys.fake.states.length;
  await runtime.poll();
  assert.equal(gladys.fake.states.length, count);
});

test('the first read reports the panel connected and the devices local', async () => {
  const { gladys, runtime, config } = setup();
  await runtime.poll();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  const ids = new Set(gladys.fake.transports.map((entry) => entry.device_external_id));
  assert.ok(ids.has(areaIds(gladys, config, house(config)).device));
  assert.ok(gladys.fake.transports.every((entry) => entry.transport === DEVICE_TRANSPORTS.LOCAL));
  assert.equal(gladys.fake.sceneEvents.length, 0, 'no transition on the first read');
});

test('a group going into alarm fires area_alarm once', async () => {
  const { gladys, runtime, config, fakePanel } = setup();
  await runtime.poll();
  fakePanel.alarms[2] = 'alarm';
  await runtime.poll();
  await runtime.poll();

  const alarms = gladys.fake.sceneEvents.filter((e) => e.key === SCENE_TRIGGERS.AREA_ALARM);
  assert.equal(alarms.length, 1, 'one event per transition');
  assert.deepEqual(alarms[0].data, {
    device: areaIds(gladys, config, garage(config)).device,
    area: 'A2',
    area_name: 'Garage',
  });
  assert.equal(gladys.fake.lastState(areaIds(gladys, config, garage(config)).feature('alarm')), 1);
});

test('a group alarm already active at startup fires nothing', async () => {
  const { gladys, runtime } = setup({ panel: { alarms: { 1: 'alarm' } } });
  await runtime.poll();
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('a change of arming mode fires area_mode_changed with the previous mode', async () => {
  const { gladys, runtime, config, fakePanel } = setup();
  await runtime.poll();
  fakePanel.modes[1] = 'part_set';
  await runtime.poll();

  const [event] = gladys.fake.sceneEvents;
  assert.equal(event.key, SCENE_TRIGGERS.AREA_MODE_CHANGED);
  assert.deepEqual(event.data, {
    device: areaIds(gladys, config, house(config)).device,
    mode: 'part_set',
    previous_mode: 'unset',
    area: 'A1',
    area_name: 'House',
  });
});

test('an unreachable panel is reported, then its return fires the connection trigger', async () => {
  const { gladys, runtime, fakePanel } = setup();
  await runtime.poll();
  fakePanel.unreachable = true;
  await runtime.poll();

  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.ok(gladys.fake.connectionStatus.message.en.includes('cannot be reached'));
  assert.ok(gladys.fake.transports.at(-1).transport === DEVICE_TRANSPORTS.UNREACHABLE);
  assert.deepEqual(gladys.fake.sceneEvents.at(-1), {
    key: SCENE_TRIGGERS.PANEL_CONNECTION_CHANGED,
    data: { status: 'offline', error: 'unreachable' },
  });

  fakePanel.unreachable = false;
  await runtime.poll();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.deepEqual(gladys.fake.sceneEvents.at(-1).data, { status: 'online', error: null });
});

test('a wrong remote code is told to the user', async () => {
  const { gladys, runtime } = setup({ config: { remote_code: '000000' } });
  await runtime.poll();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /code distant/);
});

test('a zone the panel does not know is skipped, the others are read', async () => {
  const { gladys, runtime, config } = setup({ config: { zones: '1001, 1099=Unknown' } });
  await runtime.poll();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  const known = zoneIds(gladys, config, config.zoneList[0]);
  assert.equal(gladys.fake.lastState(known.feature('state')), 'closed');
});

test('every change the runtime reads nudges the widget', async () => {
  const { runtime, fakePanel, changes } = setup();
  await runtime.poll();
  const afterFirst = changes.count;
  assert.ok(afterFirst > 0);
  await runtime.poll();
  assert.equal(changes.count, afterFirst, 'nothing changed, no nudge');
  fakePanel.zones[1002] = 'open';
  await runtime.poll();
  assert.equal(changes.count, afterFirst + 1);
});

test('the orders are refused while the control is disabled', async () => {
  const { runtime, fakePanel } = setup();
  await assert.rejects(
    runtime.areaAction(1, 'set'),
    (err) => err.code === CONTROL_ERRORS.CONTROL_DISABLED,
  );
  await assert.rejects(runtime.omitZone('1001', true), (err) => err.code === 'control_disabled');
  assert.deepEqual(fakePanel.received, [], 'nothing was sent to the panel');
});

test('with the control enabled, the orders reach the panel', async () => {
  const { runtime, fakePanel } = setup({ config: { allow_control: true } });
  await runtime.areaAction(1, 'set');
  await runtime.areaAction(0, 'unset');
  await runtime.omitZone('1002', true);
  assert.deepEqual(
    fakePanel.received.filter((text) => text !== '<login>'),
    ['SA1*1', 'SA*0', 'SB1002*1'],
  );
  assert.ok(fakePanel.omitted.has('1002'));
});

test('an unconfigured runtime neither reads nor sends anything', async () => {
  const gladys = createFakeGladys();
  const runtime = new GalaxyPanel(gladys);
  runtime.configure(normalizeConfig());
  assert.equal(runtime.client, null);
  await runtime.poll();
  assert.equal(gladys.fake.requests.length, 0);
  await assert.rejects(runtime.areaAction(1, 'set'), (err) => err.code === 'not_configured');
  await assert.rejects(runtime.testConnection(), (err) => err.code === 'not_configured');
});

test('start reads at once, then at the configured interval, until stop', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { runtime } = setup({ config: { poll_interval: 30 } });
  const polls = [];
  runtime.poll = async () => {
    polls.push(Date.now());
  };
  runtime.start();
  t.mock.timers.tick(0);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(polls.length, 1);
  t.mock.timers.tick(29_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(polls.length, 1);
  t.mock.timers.tick(1_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(polls.length, 2);
  runtime.stop();
  t.mock.timers.tick(60_000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(polls.length, 2);
});

test('summary counts the armed groups, the alarms and the open zones', async () => {
  const { runtime } = setup({
    panel: {
      modes: { 1: 'part_set', 2: 'set' },
      alarms: { 2: 'alarm' },
      zones: { 1001: 'open', 1002: 'closed' },
    },
  });
  await runtime.poll();
  const summary = runtime.summary();
  assert.equal(summary.reachable, true);
  assert.equal(summary.armedAreas, 2);
  assert.equal(summary.alarmAreas, 1);
  assert.equal(summary.openZones, 1);
  assert.equal(summary.areas[1].alarm, 'alarm');
});
