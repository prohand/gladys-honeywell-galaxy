// -----------------------------------------------------------------------------
// In-memory Galaxy Ethernet module, for the tests (never touches the network).
//
// `panel.connect` has the signature of net.createConnection: it returns a
// socket-like EventEmitter that answers the SIA level 4 blocks like the
// module does (remote login, SA, SA91, ZS<zone>, SA<area>*<action>, SB<zone>).
// -----------------------------------------------------------------------------

import { EventEmitter } from 'node:events';
import {
  AREA_MODES,
  ALARM_STATES,
  FUNCTION_CODES,
  ZONE_STATES,
  decodeBlocks,
  encodeBlock,
} from '../../src/galaxy/sia.js';

const ACTION_MODES = { 0: 'unset', 1: 'set', 2: 'part_set', 5: 'set' };

/**
 * @param {object} [options]
 * @param {string} [options.remoteCode]
 * @param {Record<number, string>} [options.modes] area → 'unset' | 'set' | 'part_set'
 * @param {Record<number, string>} [options.alarms] area → 'normal' | 'alarm' | 'reset_required'
 * @param {Record<string, string>} [options.zones] zone number → zone state name
 */
export function createFakePanel({
  remoteCode = '123456',
  modes = {},
  alarms = {},
  zones = {},
} = {}) {
  const panel = {
    remoteCode,
    modes: { ...modes },
    alarms: { ...alarms },
    zones: { ...zones },
    omitted: new Set(),
    // Commands received, the login code masked.
    received: [],
    connections: 0,
    unreachable: false,
    silent: false,
    closeAfterEachCommand: false,
    refuse: new Set(),
  };

  const digits = (states, values) =>
    Array.from({ length: 32 }, (_, i) =>
      Math.max(0, states.indexOf(values[i + 1] ?? states[0])),
    ).join('');

  function answer(functionCode, text) {
    if (panel.refuse.has(text)) {
      return encodeBlock(FUNCTION_CODES.REJECT, '', { ackRequest: false });
    }
    if (functionCode === FUNCTION_CODES.CONTROL && text === 'SA') {
      return encodeBlock(FUNCTION_CODES.CONTROL, `SA*${digits(AREA_MODES, panel.modes)}`, {
        ackRequest: false,
      });
    }
    if (functionCode === FUNCTION_CODES.CONTROL && text === 'SA91') {
      return encodeBlock(FUNCTION_CODES.CONTROL, `SA91*${digits(ALARM_STATES, panel.alarms)}`, {
        ackRequest: false,
      });
    }
    const areaAction = text.match(/^SA(\d*)\*(\d)$/);
    if (functionCode === FUNCTION_CODES.CONTROL && areaAction) {
      const areas = areaAction[1]
        ? [Number(areaAction[1])]
        : Array.from({ length: 32 }, (_, i) => i + 1);
      const action = Number(areaAction[2]);
      for (const area of areas) {
        if (ACTION_MODES[action]) {
          panel.modes[area] = ACTION_MODES[action];
        }
        if (action === 3) {
          panel.alarms[area] = 'normal';
        }
      }
      return encodeBlock(FUNCTION_CODES.ACK, '', { ackRequest: false });
    }
    const zone = text.match(/^ZS(\d{4})$/);
    if (functionCode === FUNCTION_CODES.EXTENDED && zone) {
      const state = panel.zones[zone[1]];
      if (state === undefined) {
        return encodeBlock(FUNCTION_CODES.REJECT, '', { ackRequest: false });
      }
      return encodeBlock(FUNCTION_CODES.EXTENDED, `ZS${zone[1]}*${ZONE_STATES.indexOf(state)}`, {
        ackRequest: false,
      });
    }
    const omit = text.match(/^SB(\d{4})\*([01])$/);
    if (functionCode === FUNCTION_CODES.CONTROL && omit) {
      if (omit[2] === '1') {
        panel.omitted.add(omit[1]);
      } else {
        panel.omitted.delete(omit[1]);
      }
      return encodeBlock(FUNCTION_CODES.ACK, '', { ackRequest: false });
    }
    return encodeBlock(FUNCTION_CODES.REJECT, '', { ackRequest: false });
  }

  panel.connect = () => {
    const socket = new EventEmitter();
    let buffer = Buffer.alloc(0);
    let loggedIn = false;
    let destroyed = false;
    panel.connections += 1;

    const send = (block) =>
      setImmediate(() => {
        if (!destroyed && !panel.silent) {
          socket.emit('data', block);
        }
      });
    const close = () => {
      if (!destroyed) {
        destroyed = true;
        setImmediate(() => socket.emit('close'));
      }
    };

    socket.write = (chunk) => {
      const { blocks, rest } = decodeBlocks(Buffer.concat([buffer, chunk]));
      buffer = rest;
      for (const block of blocks) {
        const text = block.data.toString('latin1');
        if (block.functionCode === FUNCTION_CODES.REMOTE_LOGIN) {
          panel.received.push('<login>');
          loggedIn = text === panel.remoteCode;
          send(
            loggedIn
              ? encodeBlock(FUNCTION_CODES.CONFIGURATION, 'AL4', { ackRequest: false })
              : encodeBlock(FUNCTION_CODES.REJECT, '', { ackRequest: false }),
          );
          continue;
        }
        panel.received.push(text);
        send(
          loggedIn
            ? answer(block.functionCode, text)
            : encodeBlock(FUNCTION_CODES.REJECT, '', { ackRequest: false }),
        );
        if (panel.closeAfterEachCommand) {
          setImmediate(close);
        }
      }
      return true;
    };
    socket.destroy = close;

    setImmediate(() => {
      if (panel.unreachable) {
        destroyed = true;
        socket.emit(
          'error',
          Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }),
        );
        socket.emit('close');
      } else {
        socket.emit('connect');
      }
    });
    return socket;
  };

  return panel;
}
