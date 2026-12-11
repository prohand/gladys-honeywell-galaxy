import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { SCENE_TRIGGERS } from '../src/galaxy/panel.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { setup } from './fixtures/setup.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);

const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

function assertDeclaredOutputs(key, outputs) {
  const declared = keysOf(declarationOf('scene_actions', key).outputs);
  for (const [name, value] of Object.entries(outputs)) {
    assert.ok(declared.includes(name), `output "${name}" of ${key} is not declared`);
    assert.ok(value === null || typeof value !== 'object', `output "${name}" must be a scalar`);
  }
}

// --- Triggers ----------------------------------------------------------------

test('the trigger data only carries keys the trigger declares', async () => {
  const { gladys, runtime, fakePanel } = setup();
  await runtime.poll();
  fakePanel.modes[1] = 'set';
  fakePanel.alarms[1] = 'alarm';
  await runtime.poll();
  fakePanel.unreachable = true;
  await runtime.poll();

  const fired = new Set(gladys.fake.sceneEvents.map((event) => event.key));
  assert.deepEqual([...fired].sort(), Object.values(SCENE_TRIGGERS).sort(), 'every trigger fired');
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = declarationOf('scene_triggers', key);
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.ok(value === null || typeof value !== 'object', `${key}: data.${name} primitive`);
    }
    // The values of a multi_select filter must be among its options.
    for (const field of trigger.fields.filter((f) => f.options)) {
      assert.ok(
        field.options.some((option) => option.value === data[field.key]),
        `${key}: data.${field.key} "${data[field.key]}" is not an option`,
      );
    }
  }
});

// --- set_area_mode -------------------------------------------------------------

test('set_area_mode arms the chosen group and says the panel accepted', async () => {
  const { gladys, runtime, config, fakePanel } = setup({ config: { allow_control: true } });
  const [, garage] = buildDiscoveredDevices(gladys, config);
  const outputs = await SCENE_ACTIONS.set_area_mode(gladys, {
    fields: { device: garage.external_id, mode: 'part_set' },
    config,
    panel: runtime,
  });
  assert.deepEqual(outputs, { accepted: true });
  assertDeclaredOutputs('set_area_mode', outputs);
  assert.ok(fakePanel.received.includes('SA2*2'));
});

test('set_area_mode without a group acts on every group', async () => {
  const { gladys, runtime, config, fakePanel } = setup({ config: { allow_control: true } });
  await SCENE_ACTIONS.set_area_mode(gladys, { fields: { mode: 'reset' }, config, panel: runtime });
  assert.ok(fakePanel.received.includes('SA*3'));
});

test('set_area_mode reports a refusal of the panel through its output', async () => {
  const { gladys, runtime, config, fakePanel } = setup({ config: { allow_control: true } });
  fakePanel.refuse.add('SA*1');
  const outputs = await SCENE_ACTIONS.set_area_mode(gladys, {
    fields: { mode: 'set' },
    config,
    panel: runtime,
  });
  assert.deepEqual(outputs, { accepted: false });
});

test('set_area_mode fails while the control is disabled, or on a zone', async () => {
  const { gladys, runtime, config } = setup();
  await assert.rejects(
    SCENE_ACTIONS.set_area_mode(gladys, { fields: { mode: 'unset' }, config, panel: runtime }),
    /disabled/,
  );
  const zone = buildDiscoveredDevices(gladys, config)[2];
  await assert.rejects(
    SCENE_ACTIONS.set_area_mode(gladys, {
      fields: { device: zone.external_id, mode: 'unset' },
      config,
      panel: runtime,
    }),
    /not a Galaxy group/,
  );
});

test('set_area_mode only offers the declared modes', async () => {
  const declared = declarationOf('scene_actions', 'set_area_mode')
    .fields.find((field) => field.key === 'mode')
    .options.map((option) => option.value);
  assert.deepEqual(declared.sort(), ['abort', 'force_set', 'part_set', 'reset', 'set', 'unset']);
  const { gladys, runtime, config } = setup({ config: { allow_control: true } });
  await assert.rejects(
    SCENE_ACTIONS.set_area_mode(gladys, { fields: { mode: 'explode' }, config, panel: runtime }),
    /Unknown mode/,
  );
});

// --- omit_zone -------------------------------------------------------------------

test('omit_zone omits, then reinstates the chosen zone', async () => {
  const { gladys, runtime, config, fakePanel } = setup({ config: { allow_control: true } });
  const hall = buildDiscoveredDevices(gladys, config)[3];
  const omitted = await SCENE_ACTIONS.omit_zone(gladys, {
    fields: { device: hall.external_id, omit: true },
    config,
    panel: runtime,
  });
  assert.deepEqual(omitted, { accepted: true });
  assertDeclaredOutputs('omit_zone', omitted);
  assert.ok(fakePanel.omitted.has('1002'));

  await SCENE_ACTIONS.omit_zone(gladys, {
    fields: { device: hall.external_id, omit: false },
    config,
    panel: runtime,
  });
  assert.equal(fakePanel.omitted.has('1002'), false);
});

test('omit_zone refuses a group', async () => {
  const { gladys, runtime, config } = setup({ config: { allow_control: true } });
  const [house] = buildDiscoveredDevices(gladys, config);
  await assert.rejects(
    SCENE_ACTIONS.omit_zone(gladys, {
      fields: { device: house.external_id },
      config,
      panel: runtime,
    }),
    /not a Galaxy zone/,
  );
});

// --- refresh_status ------------------------------------------------------------

test('refresh_status reads the panel and returns the counts', async () => {
  const { gladys, runtime, config } = setup({
    panel: { modes: { 1: 'set', 2: 'set' }, alarms: { 1: 'alarm' }, zones: { 1001: 'open' } },
  });
  const outputs = await SCENE_ACTIONS.refresh_status(gladys, {
    fields: {},
    config,
    panel: runtime,
  });
  assert.deepEqual(outputs, { reachable: true, armed_areas: 2, alarm_areas: 1, open_zones: 1 });
  assertDeclaredOutputs('refresh_status', outputs);
});

test('refresh_status reports an unreachable panel instead of failing', async () => {
  const { gladys, runtime, config, fakePanel } = setup();
  fakePanel.unreachable = true;
  const outputs = await SCENE_ACTIONS.refresh_status(gladys, {
    fields: {},
    config,
    panel: runtime,
  });
  assert.equal(outputs.reachable, false);
});
