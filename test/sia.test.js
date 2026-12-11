import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FUNCTION_CODES,
  commands,
  computeParity,
  decodeBlocks,
  encodeBlock,
  isZoneOpen,
  isZoneTamper,
  parseAreaAlarms,
  parseAreaModes,
  parseZoneState,
} from '../src/galaxy/sia.js';

test('the ACK block is the one the Galaxy modules send: 00 38 C7', () => {
  assert.deepEqual(
    [...encodeBlock(FUNCTION_CODES.ACK, '', { ackRequest: false })],
    [0x00, 0x38, 0xc7],
  );
});

test('a command block carries its length, the ack request flag and the parity', () => {
  const block = encodeBlock(FUNCTION_CODES.CONTROL, 'SA91');
  assert.equal(block[0], 0x40 | 4);
  assert.equal(block[1], 0x43);
  assert.equal(block.subarray(2, 6).toString(), 'SA91');
  assert.equal(block[6], computeParity(block[0], block[1], Buffer.from('SA91')));
});

test('a block longer than 63 data bytes is refused', () => {
  assert.throws(() => encodeBlock(FUNCTION_CODES.CONTROL, 'x'.repeat(64)), /too long/);
});

test('decodeBlocks splits a stream and keeps an incomplete block for later', () => {
  const first = encodeBlock(FUNCTION_CODES.CONFIGURATION, 'AL4', { ackRequest: false });
  const second = encodeBlock(FUNCTION_CODES.CONTROL, 'SA*0120');
  const stream = Buffer.concat([first, second]);

  const partial = decodeBlocks(stream.subarray(0, first.length + 3));
  assert.equal(partial.blocks.length, 1);
  assert.equal(partial.blocks[0].functionCode, FUNCTION_CODES.CONFIGURATION);
  assert.equal(partial.blocks[0].data.toString(), 'AL4');
  assert.equal(partial.blocks[0].valid, true);
  assert.equal(partial.rest.length, 3);

  const rest = decodeBlocks(Buffer.concat([partial.rest, stream.subarray(first.length + 3)]));
  assert.equal(rest.blocks.length, 1);
  assert.equal(rest.blocks[0].data.toString(), 'SA*0120');
  assert.equal(rest.rest.length, 0);
});

test('decodeBlocks flags a block whose parity is wrong', () => {
  const block = encodeBlock(FUNCTION_CODES.CONTROL, 'SA');
  block[block.length - 1] ^= 0xff;
  assert.equal(decodeBlocks(block).blocks[0].valid, false);
});

test('the area commands follow the Galaxy syntax', () => {
  assert.equal(commands.readAreaModes().data, 'SA');
  assert.equal(commands.readAreaAlarms().data, 'SA91');
  assert.equal(commands.areaAction(0, 'set').data, 'SA*1');
  assert.equal(commands.areaAction(2, 'unset').data, 'SA2*0');
  assert.equal(commands.areaAction(12, 'part_set').data, 'SA12*2');
  assert.equal(commands.areaAction(1, 'reset').data, 'SA1*3');
  assert.equal(commands.areaAction(1, 'abort').data, 'SA1*4');
  assert.equal(commands.areaAction(1, 'force_set').data, 'SA1*5');
  assert.throws(() => commands.areaAction(1, 'explode'), /Unknown area action/);
});

test('the zone commands follow the Galaxy syntax', () => {
  assert.deepEqual(commands.readZone('1001'), {
    functionCode: FUNCTION_CODES.EXTENDED,
    data: 'ZS1001',
  });
  assert.equal(commands.omitZone('1001', true).data, 'SB1001*1');
  assert.equal(commands.omitZone('1001', false).data, 'SB1001*0');
});

test('parseAreaModes and parseAreaAlarms read one digit per group', () => {
  const modes = parseAreaModes(`SA*120${'0'.repeat(29)}`);
  assert.equal(modes.size, 32);
  assert.equal(modes.get(1), 'set');
  assert.equal(modes.get(2), 'part_set');
  assert.equal(modes.get(3), 'unset');

  const alarms = parseAreaAlarms(`SA91*012${'0'.repeat(29)}`);
  assert.equal(alarms.get(1), 'normal');
  assert.equal(alarms.get(2), 'alarm');
  assert.equal(alarms.get(3), 'reset_required');
});

test('an area answer without values is an error', () => {
  assert.throws(() => parseAreaModes('SA'), /Unexpected answer/);
});

test('parseZoneState reads the zone state digit', () => {
  assert.equal(parseZoneState('ZS1001*2'), 'closed');
  assert.equal(parseZoneState('ZS1001*4'), 'open');
  assert.equal(parseZoneState('ZS1001*6'), 'masked');
  assert.throws(() => parseZoneState('ZS1001*'), /Unexpected zone answer/);
  assert.throws(() => parseZoneState('ZS1001*9'), /Unexpected zone answer/);
});

test('open and tamper zone states', () => {
  assert.equal(isZoneOpen('open'), true);
  assert.equal(isZoneOpen('closed'), false);
  for (const state of ['tamper_short', 'tamper_open', 'tamper_cv']) {
    assert.equal(isZoneTamper(state), true, state);
  }
  assert.equal(isZoneTamper('open'), false);
});
