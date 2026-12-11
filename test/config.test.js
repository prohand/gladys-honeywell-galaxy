import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  areaLabel,
  isConfigured,
  normalizeConfig,
  parseAreas,
  parseZones,
} from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  const config = normalizeConfig();
  for (const [key, value] of Object.entries(DEFAULT_CONFIG)) {
    assert.deepEqual(config[key], value, key);
  }
  assert.deepEqual(config.areaList, [{ number: 1, label: 'A1', name: 'A1' }]);
  assert.deepEqual(config.zoneList, []);
  assert.equal(isConfigured(config), false);
});

test('normalizeConfig coerces the values coming from a form', () => {
  const config = normalizeConfig({
    host: ' 192.168.1.50 ',
    port: '10005',
    remote_code: 123456,
    account: ' 12 34/56 ',
    allow_control: 'true',
    poll_interval: '30',
  });
  assert.equal(config.host, '192.168.1.50');
  assert.equal(config.port, 10005);
  assert.equal(config.remote_code, '123456');
  assert.equal(config.account, '123456', 'only id-safe characters are kept');
  assert.equal(config.allow_control, true);
  assert.equal(config.poll_interval, 30);
  assert.equal(isConfigured(config), true);
});

test('normalizeConfig bounds the refresh interval and rejects an invalid port', () => {
  assert.equal(normalizeConfig({ poll_interval: 1 }).poll_interval, 5);
  assert.equal(normalizeConfig({ poll_interval: 9999 }).poll_interval, 300);
  assert.equal(normalizeConfig({ poll_interval: 'abc' }).poll_interval, 10);
  assert.equal(normalizeConfig({ port: 70000 }).port, 10005);
});

test('the control stays disabled unless explicitly enabled', () => {
  assert.equal(normalizeConfig({ allow_control: 'yes' }).allow_control, false);
  assert.equal(normalizeConfig({ allow_control: true }).allow_control, true);
});

test('areaLabel names the groups like the Galaxy keypad', () => {
  assert.equal(areaLabel(1), 'A1');
  assert.equal(areaLabel(8), 'A8');
  assert.equal(areaLabel(9), 'B1');
  assert.equal(areaLabel(32), 'D8');
});

test('parseAreas reads numbers, keypad labels and names', () => {
  assert.deepEqual(parseAreas('1=House; b2 = Garage\n32'), [
    { number: 1, label: 'A1', name: 'House' },
    { number: 10, label: 'B2', name: 'Garage' },
    { number: 32, label: 'D8', name: 'D8' },
  ]);
});

test('parseAreas skips invalid and duplicated groups', () => {
  assert.deepEqual(
    parseAreas('0, 33, E1, A9, 1, 1=Again').map((a) => a.number),
    [1],
  );
  assert.deepEqual(parseAreas(''), []);
});

test('parseZones reads numbers, names and detector kinds', () => {
  assert.deepEqual(parseZones('1001=Front door:door, 1002=Hall, 1003:smoke, 1004=Kitchen: leak'), [
    { number: '1001', name: 'Front door', type: 'door' },
    { number: '1002', name: 'Hall', type: 'motion' },
    { number: '1003', name: 'Zone 1003', type: 'smoke' },
    { number: '1004', name: 'Kitchen', type: 'leak' },
  ]);
});

test('parseZones keeps a colon that is not a detector kind in the name', () => {
  assert.deepEqual(parseZones('1011=Hall: upstairs'), [
    { number: '1011', name: 'Hall: upstairs', type: 'motion' },
  ]);
});

test('parseZones skips what is not a 4-digit zone number', () => {
  assert.deepEqual(parseZones('101, 10011, abcd, 1001, 1001=Twice'), [
    { number: '1001', name: 'Zone 1001', type: 'motion' },
  ]);
});
