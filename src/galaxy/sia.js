// -----------------------------------------------------------------------------
// SIA blocks, as spoken by the Galaxy Ethernet module (SIA level 4).
//
// The Galaxy panels (Dimension GD-48/96/264/520, Flex, Galaxy 3) talk SIA in
// binary blocks, the same on the RS232 module and on the Ethernet module:
//
//   byte 0      header: data length (bits 0-5) | 0x40 ack request | 0x80 reverse channel
//   byte 1      function code ('?' remote login, 'C' control, 'X' extended...)
//   bytes 2..n  ASCII data (63 bytes at most)
//   last byte   parity: 0xFF XOR header XOR function code XOR every data byte
//
// Pure functions only: no socket here, so everything is unit-tested.
// -----------------------------------------------------------------------------

export const ACK_REQUEST = 0x40;
const LENGTH_MASK = 0x3f;
export const MAX_DATA_LENGTH = 63;

export const FUNCTION_CODES = {
  ACK: 0x38,
  ALT_ACK: 0x08,
  REJECT: 0x39,
  ALT_REJECT: 0x09,
  REMOTE_LOGIN: 0x3f,
  CONFIGURATION: 0x40,
  CONTROL: 0x43,
  EXTENDED: 0x58,
};

const ACKS = new Set([FUNCTION_CODES.ACK, FUNCTION_CODES.ALT_ACK]);
const REJECTS = new Set([FUNCTION_CODES.REJECT, FUNCTION_CODES.ALT_REJECT]);

export const isAck = (functionCode) => ACKS.has(functionCode);
export const isReject = (functionCode) => REJECTS.has(functionCode);

/**
 * Parity byte of a block.
 * @param {number} header
 * @param {number} functionCode
 * @param {Buffer} data
 */
export function computeParity(header, functionCode, data) {
  let parity = 0xff ^ header ^ functionCode;
  for (const byte of data) {
    parity ^= byte;
  }
  return parity;
}

/**
 * Encode one block.
 * @param {number} functionCode
 * @param {string|Buffer} [data]
 * @param {{ ackRequest?: boolean }} [options]
 */
export function encodeBlock(functionCode, data = '', { ackRequest = true } = {}) {
  const payload = Buffer.isBuffer(data) ? data : Buffer.from(data, 'latin1');
  if (payload.length > MAX_DATA_LENGTH) {
    throw new Error(`SIA block too long (${payload.length} bytes, ${MAX_DATA_LENGTH} at most)`);
  }
  const header = payload.length | (ackRequest ? ACK_REQUEST : 0);
  return Buffer.concat([
    Buffer.from([header, functionCode]),
    payload,
    Buffer.from([computeParity(header, functionCode, payload)]),
  ]);
}

/**
 * Split a byte stream into blocks. Returns the complete blocks and the bytes
 * of the incomplete one, to prepend to the next chunk.
 * @param {Buffer} buffer
 * @returns {{ blocks: { header: number, functionCode: number, data: Buffer, valid: boolean }[], rest: Buffer }}
 */
export function decodeBlocks(buffer) {
  const blocks = [];
  let offset = 0;
  while (buffer.length - offset >= 3) {
    const header = buffer[offset];
    const total = (header & LENGTH_MASK) + 3;
    if (buffer.length - offset < total) {
      break;
    }
    const functionCode = buffer[offset + 1];
    const data = buffer.subarray(offset + 2, offset + total - 1);
    const parity = buffer[offset + total - 1];
    blocks.push({
      header,
      functionCode,
      data: Buffer.from(data),
      valid: parity === computeParity(header, functionCode, data),
    });
    offset += total;
  }
  return { blocks, rest: Buffer.from(buffer.subarray(offset)) };
}

// --- Galaxy SIA level 4 commands ---------------------------------------------
// Command strings documented by openGalaxy (Galaxy.cpp) and used by the
// Home Assistant "Galaxy GD48" integration.

/** Area (group) actions of the `SA<area>*<action>` control command. */
export const AREA_ACTIONS = {
  unset: 0,
  set: 1,
  part_set: 2,
  reset: 3,
  abort: 4,
  force_set: 5,
};

/** Armed state of an area, as reported by `SA`. */
export const AREA_MODES = ['unset', 'set', 'part_set'];

/** Alarm state of an area, as reported by `SA91`. */
export const ALARM_STATES = ['normal', 'alarm', 'reset_required'];

/** Zone states, as reported by `ZS<zone>` (index = the digit the panel sends). */
export const ZONE_STATES = [
  'tamper_short', // 0: tamper short circuit
  'low_resistance', // 1
  'closed', // 2
  'high_resistance', // 3
  'open', // 4
  'tamper_open', // 5: tamper open circuit
  'masked', // 6
  'tamper_cv', // 7
  'fault', // 8
];

const TAMPER_STATES = new Set(['tamper_short', 'tamper_open', 'tamper_cv']);

export const isZoneOpen = (state) => state === 'open';
export const isZoneTamper = (state) => TAMPER_STATES.has(state);

export const commands = {
  /** Armed state of the 32 areas. */
  readAreaModes: () => ({ functionCode: FUNCTION_CODES.CONTROL, data: 'SA' }),
  /** Alarm state of the 32 areas. */
  readAreaAlarms: () => ({ functionCode: FUNCTION_CODES.CONTROL, data: 'SA91' }),
  /** Arm, disarm, reset... one area (1-32), or every area (0). */
  areaAction: (area, action) => {
    const code = AREA_ACTIONS[action];
    if (code === undefined) {
      throw new Error(`Unknown area action: ${action}`);
    }
    return {
      functionCode: FUNCTION_CODES.CONTROL,
      data: area === 0 ? `SA*${code}` : `SA${area}*${code}`,
    };
  },
  /** State of one zone (4-digit number, e.g. 1001). */
  readZone: (zone) => ({ functionCode: FUNCTION_CODES.EXTENDED, data: `ZS${zone}` }),
  /** Omit (bypass) or reinstate one zone. */
  omitZone: (zone, omit) => ({
    functionCode: FUNCTION_CODES.CONTROL,
    data: `SB${zone}*${omit ? 1 : 0}`,
  }),
};

// The value part of an answer: everything after the `*` ("SA91*0010..." → "0010...").
function valueOf(answer) {
  const star = answer.indexOf('*');
  return star === -1 ? '' : answer.slice(star + 1);
}

function parseAreaDigits(answer, states) {
  const digits = valueOf(answer);
  if (digits.length === 0) {
    throw new Error(`Unexpected answer from the panel: "${answer}"`);
  }
  const result = new Map();
  for (let i = 0; i < Math.min(digits.length, 32); i += 1) {
    result.set(i + 1, states[Number(digits[i])] ?? states[0]);
  }
  return result;
}

/** "SA*1200..." → Map(area → 'unset' | 'set' | 'part_set'). */
export const parseAreaModes = (answer) => parseAreaDigits(answer, AREA_MODES);

/** "SA91*0100..." → Map(area → 'normal' | 'alarm' | 'reset_required'). */
export const parseAreaAlarms = (answer) => parseAreaDigits(answer, ALARM_STATES);

/** "ZS1001*2" → 'closed'. */
export function parseZoneState(answer) {
  const state = ZONE_STATES[Number.parseInt(valueOf(answer).charAt(0), 10)];
  if (state === undefined) {
    throw new Error(`Unexpected zone answer from the panel: "${answer}"`);
  }
  return state;
}
