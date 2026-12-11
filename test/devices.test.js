import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { buildDiscoveredDevices, findDevice } from '../src/devices/index.js';
import { detectionValue } from '../src/devices/zone.js';
import { handleSetValue } from '../src/commands.js';
import { TEST_CONFIG, setup } from './fixtures/setup.js';

const gladys = createFakeGladys();
const config = normalizeConfig({
  ...TEST_CONFIG,
  zones: '1001=Front door:door, 1002=Hall, 1003=Kitchen:smoke, 1004=Cellar:leak',
});

test('one device per configured group and zone', () => {
  const devices = buildDiscoveredDevices(gladys, config);
  assert.deepEqual(
    devices.map((device) => device.name),
    ['Galaxy House', 'Galaxy Garage', 'Front door', 'Hall', 'Kitchen', 'Cellar'],
  );
});

test('no device as long as the account number is missing', () => {
  assert.deepEqual(buildDiscoveredDevices(gladys, normalizeConfig({ areas: '1' })), []);
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does: external_id
  // prefix, known category/type, and the NOT NULL columns of each feature.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, config));
  assert.equal(fresh.fake.discoveredDevices.length, 6);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys, config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('no device is polled by Gladys: the integration reads the panel itself', () => {
  for (const device of buildDiscoveredDevices(gladys, config)) {
    assert.equal(device.poll_frequency, undefined, device.name);
  }
});

test('external ids come from the account and the Galaxy numbers, never from a name', () => {
  const renamed = normalizeConfig({ ...TEST_CONFIG, areas: '1=Home, 2=Shed', zones: '1001=Door' });
  const before = buildDiscoveredDevices(gladys, config);
  const after = buildDiscoveredDevices(gladys, renamed);
  assert.equal(after[0].external_id, before[0].external_id);
  assert.equal(after[2].external_id, before[2].external_id);
  assert.match(before[0].external_id, /:area:123456-1$/);
  assert.match(before[2].external_id, /:zone:123456-1001$/);
  const ids = before.map((device) => device.external_id);
  assert.equal(new Set(ids).size, ids.length);
});

test('a group carries a select of the arming modes and a read-only alarm', () => {
  const [houseDevice] = buildDiscoveredDevices(gladys, config);
  const [mode, alarm] = houseDevice.features;
  assert.equal(mode.category, DEVICE_FEATURE_CATEGORIES.TEXT);
  assert.equal(mode.type, DEVICE_FEATURE_TYPES.TEXT.SELECT);
  assert.deepEqual(
    mode.supported_options.map((option) => option.value),
    ['unset', 'set', 'part_set'],
  );
  assert.equal(alarm.category, DEVICE_FEATURE_CATEGORIES.SIREN);
  assert.equal(alarm.read_only, true);
});

test('the zone detection category follows the declared detector kind', () => {
  const zones = buildDiscoveredDevices(gladys, config).slice(2);
  assert.deepEqual(
    zones.map((zone) => zone.features[0].category),
    [
      DEVICE_FEATURE_CATEGORIES.OPENING_SENSOR,
      DEVICE_FEATURE_CATEGORIES.MOTION_SENSOR,
      DEVICE_FEATURE_CATEGORIES.SMOKE_SENSOR,
      DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR,
    ],
  );
  for (const zone of zones) {
    assert.equal(zone.features[1].category, DEVICE_FEATURE_CATEGORIES.TAMPER);
  }
});

test('an opening sensor reads 1 when closed, every other detector 1 when triggered', () => {
  const door = { type: 'door' };
  const pir = { type: 'motion' };
  assert.equal(detectionValue(door, 'closed'), 1);
  assert.equal(detectionValue(door, 'open'), 0);
  assert.equal(detectionValue(pir, 'open'), 1);
  assert.equal(detectionValue(pir, 'closed'), 0);
});

test('findDevice routes an external id back to its group or zone', () => {
  const [houseDevice, , doorDevice] = buildDiscoveredDevices(gladys, config);
  assert.equal(findDevice(gladys, config, houseDevice.external_id).area.number, 1);
  assert.equal(findDevice(gladys, config, doorDevice.external_id).zone.number, '1001');
  assert.equal(findDevice(gladys, config, 'ext:test-integration:area:other-1'), null);
  assert.equal(findDevice(gladys, config, undefined), null);
});

test('choosing an arming mode on a group sends the order', async () => {
  const {
    gladys: fake,
    runtime,
    config: cfg,
    fakePanel,
  } = setup({
    config: { allow_control: true },
  });
  const [houseDevice] = buildDiscoveredDevices(fake, cfg);
  await handleSetValue(fake, {
    device: houseDevice,
    feature: houseDevice.features[0],
    value: 'part_set',
    config: cfg,
    panel: runtime,
  });
  assert.ok(fakePanel.received.includes('SA1*2'));
});

test('a command on a read-only feature or an unknown mode is refused', async () => {
  const { gladys: fake, runtime, config: cfg } = setup({ config: { allow_control: true } });
  const [houseDevice, , doorDevice] = buildDiscoveredDevices(fake, cfg);
  const run = (device, feature, value) =>
    handleSetValue(fake, { device, feature, value, config: cfg, panel: runtime });
  await assert.rejects(run(houseDevice, houseDevice.features[1], 1), /No command/);
  await assert.rejects(run(doorDevice, doorDevice.features[0], 1), /No command/);
  await assert.rejects(run(houseDevice, houseDevice.features[0], 'explode'), /Unknown arming mode/);
});
