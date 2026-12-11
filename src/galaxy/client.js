// -----------------------------------------------------------------------------
// Local client of the Galaxy Ethernet module (SIA level 4, TCP port 10005).
//
// One exchange = one TCP session: remote login with the remote code (block
// '?'), the panel answers with its configuration (block '@'), then the
// commands, one block each, answered by a data block, an ACK or a REJECT.
//
// The integration opens the connection itself (unicast, from its container to
// the module): nothing to open on the Gladys side, and it works on the bridge
// network the integration containers run on.
//
// Some module firmwares close the session after each command: the session
// then logs in again, transparently, before the next one.
// -----------------------------------------------------------------------------

import net from 'node:net';
import { createLogger } from '@gladysassistant/integration-sdk';
import { FUNCTION_CODES, decodeBlocks, encodeBlock, isAck, isReject } from './sia.js';

const logger = createLogger({ name: 'galaxy-client' });

export const DEFAULT_TIMEOUT_MS = 8000;

/** Why an exchange with the panel failed, so the UI can tell the user. */
export const GALAXY_ERRORS = {
  UNREACHABLE: 'unreachable',
  AUTH: 'auth',
  REJECTED: 'rejected',
  TIMEOUT: 'timeout',
  PROTOCOL: 'protocol',
};

export class GalaxyError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'GalaxyError';
    this.code = code;
  }
}

const defaultConnect = ({ host, port }) => net.createConnection({ host, port });

class Connection {
  constructor(socket) {
    this.socket = socket;
    this.buffer = Buffer.alloc(0);
    this.blocks = [];
    this.waiter = null;
    this.closed = false;
    this.lastError = null;

    socket.on('data', (chunk) => {
      const { blocks, rest } = decodeBlocks(Buffer.concat([this.buffer, chunk]));
      this.buffer = rest;
      this.blocks.push(...blocks);
      this.#wake();
    });
    socket.on('error', (err) => {
      this.lastError = err;
    });
    socket.on('close', () => {
      this.closed = true;
      this.#wake();
    });
  }

  #wake() {
    if (this.waiter) {
      const { resolve } = this.waiter;
      this.waiter = null;
      resolve();
    }
  }

  async nextBlock(timeoutMs) {
    while (this.blocks.length === 0) {
      if (this.closed) {
        const err = new GalaxyError(GALAXY_ERRORS.PROTOCOL, 'The panel closed the connection');
        err.closed = true;
        throw err;
      }
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.waiter = null;
          reject(new GalaxyError(GALAXY_ERRORS.TIMEOUT, 'The panel did not answer in time'));
        }, timeoutMs);
        this.waiter = {
          resolve: () => {
            clearTimeout(timer);
            resolve();
          },
        };
      });
    }
    return this.blocks.shift();
  }

  write(block) {
    this.socket.write(block);
  }

  close() {
    this.closed = true;
    this.socket.destroy();
  }
}

class Session {
  constructor(client) {
    this.client = client;
    this.connection = null;
  }

  async open() {
    const { host, port, timeoutMs, connect } = this.client;
    const socket = connect({ host, port });
    const connection = new Connection(socket);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new GalaxyError(GALAXY_ERRORS.UNREACHABLE, `No answer from ${host}:${port}`));
      }, timeoutMs);
      const onConnect = () => {
        cleanup();
        resolve();
      };
      const onError = (err) => {
        cleanup();
        reject(
          new GalaxyError(
            GALAXY_ERRORS.UNREACHABLE,
            `Cannot reach ${host}:${port} (${err.code ?? err.message})`,
          ),
        );
      };
      const cleanup = () => {
        clearTimeout(timer);
        socket.off('connect', onConnect);
        socket.off('error', onError);
      };
      socket.once('connect', onConnect);
      socket.once('error', onError);
    }).catch((err) => {
      connection.close();
      throw err;
    });
    this.connection = connection;

    // Remote login: the module answers with a configuration block when the
    // remote code matches the "remote" user programmed in the panel.
    connection.write(encodeBlock(FUNCTION_CODES.REMOTE_LOGIN, this.client.remoteCode));
    const answer = await connection.nextBlock(timeoutMs);
    if (answer.functionCode !== FUNCTION_CODES.CONFIGURATION) {
      throw new GalaxyError(GALAXY_ERRORS.AUTH, 'The panel refused the remote code');
    }
  }

  /**
   * Send one command and resolve its answer ('' for a bare ACK).
   * @param {{ functionCode: number, data: string }} command
   * @param {{ expectAnswer?: boolean }} [options] a query waits for a data block
   */
  async send(command, { expectAnswer = false } = {}) {
    try {
      return await this.#exchange(command, expectAnswer);
    } catch (err) {
      // The module closed the session (after its previous answer) before
      // reading this command: log in again and send it once more. Every
      // command is idempotent (it sets a state, it never toggles one).
      if (!err.closed) {
        throw err;
      }
      this.close();
      return this.#exchange(command, expectAnswer);
    }
  }

  async #exchange({ functionCode, data }, expectAnswer) {
    if (!this.connection || this.connection.closed) {
      await this.open();
    }
    const { connection } = this;
    logger.debug(`TX ${String.fromCharCode(functionCode)} ${data}`);
    connection.write(encodeBlock(functionCode, data));
    for (;;) {
      const block = await connection.nextBlock(this.client.timeoutMs);
      if (!block.valid) {
        throw new GalaxyError(GALAXY_ERRORS.PROTOCOL, 'Invalid parity in the panel answer');
      }
      if (isReject(block.functionCode)) {
        throw new GalaxyError(GALAXY_ERRORS.REJECTED, `The panel refused "${data}"`);
      }
      if (isAck(block.functionCode)) {
        if (!expectAnswer) {
          return '';
        }
        continue;
      }
      const text = block.data.toString('latin1');
      logger.debug(`RX ${String.fromCharCode(block.functionCode)} ${text}`);
      return text;
    }
  }

  close() {
    this.connection?.close();
    this.connection = null;
  }
}

export class GalaxyClient {
  /**
   * @param {{ host: string, port: number, remoteCode: string, timeoutMs?: number, connect?: Function }} options
   * `connect` returns a net.Socket-like object (tests pass a fake panel).
   */
  constructor({
    host,
    port,
    remoteCode,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    connect = defaultConnect,
  }) {
    this.host = host;
    this.port = port;
    this.remoteCode = String(remoteCode);
    this.timeoutMs = timeoutMs;
    this.connect = connect;
    this.lock = Promise.resolve();
  }

  /**
   * Run `fn(session)` inside one logged-in session. Exchanges are serialized:
   * the module serves one remote session at a time.
   * @template T
   * @param {(session: Session) => Promise<T>} fn
   * @returns {Promise<T>}
   */
  run(fn) {
    const exchange = this.lock.then(async () => {
      const session = new Session(this);
      try {
        await session.open();
        return await fn(session);
      } finally {
        session.close();
      }
    });
    this.lock = exchange.catch(() => {});
    return exchange;
  }
}
