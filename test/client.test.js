import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GALAXY_ERRORS, GalaxyClient } from '../src/galaxy/client.js';
import { commands } from '../src/galaxy/sia.js';
import { createFakePanel } from './fixtures/fake-panel.js';

function clientFor(panel, overrides = {}) {
  return new GalaxyClient({
    host: '192.168.1.50',
    port: 10005,
    remoteCode: '123456',
    timeoutMs: 100,
    connect: panel.connect,
    ...overrides,
  });
}

test('a session logs in, then runs several commands', async () => {
  const panel = createFakePanel({ modes: { 1: 'set' } });
  const answers = await clientFor(panel).run(async (session) => [
    await session.send(commands.readAreaModes(), { expectAnswer: true }),
    await session.send(commands.areaAction(1, 'unset')),
  ]);
  assert.match(answers[0], /^SA\*1/);
  assert.equal(answers[1], '', 'an order is answered by a bare ACK');
  assert.deepEqual(panel.received, ['<login>', 'SA', 'SA1*0']);
  assert.equal(panel.connections, 1);
});

test('the remote code is never sent in clear in the recorded commands', async () => {
  const panel = createFakePanel();
  await clientFor(panel).run((session) =>
    session.send(commands.readAreaModes(), { expectAnswer: true }),
  );
  assert.ok(!panel.received.some((text) => text.includes('123456')));
});

test('a wrong remote code is reported as an authentication error', async () => {
  const panel = createFakePanel({ remoteCode: '654321' });
  await assert.rejects(
    clientFor(panel).run((session) => session.send(commands.readAreaModes())),
    (err) => err.code === GALAXY_ERRORS.AUTH,
  );
});

test('an unreachable module is reported as such', async () => {
  const panel = createFakePanel();
  panel.unreachable = true;
  await assert.rejects(
    clientFor(panel).run(() => {}),
    (err) => err.code === GALAXY_ERRORS.UNREACHABLE && /ECONNREFUSED/.test(err.message),
  );
});

test('a silent module times out', async () => {
  const panel = createFakePanel();
  panel.silent = true;
  await assert.rejects(
    clientFor(panel).run(() => {}),
    (err) => err.code === GALAXY_ERRORS.TIMEOUT,
  );
});

test('a refused command is reported as rejected', async () => {
  const panel = createFakePanel();
  await assert.rejects(
    clientFor(panel).run((session) =>
      session.send(commands.readZone('9999'), { expectAnswer: true }),
    ),
    (err) => err.code === GALAXY_ERRORS.REJECTED,
  );
});

test('a module that closes the session after each command is logged in again', async () => {
  const panel = createFakePanel({ zones: { 1001: 'open' } });
  panel.closeAfterEachCommand = true;
  const answers = await clientFor(panel).run(async (session) => [
    await session.send(commands.readAreaModes(), { expectAnswer: true }),
    await session.send(commands.readZone('1001'), { expectAnswer: true }),
  ]);
  assert.equal(answers[1], 'ZS1001*4');
  assert.equal(panel.connections, 2);
  // The second command may reach the closing session first: it is sent
  // again on the new one.
  assert.deepEqual(panel.received.slice(-2), ['<login>', 'ZS1001']);
});

test('exchanges are serialized: one session at a time', async () => {
  const panel = createFakePanel();
  const client = clientFor(panel);
  const order = [];
  await Promise.all([
    client.run(async (session) => {
      order.push('first:start');
      await session.send(commands.readAreaModes(), { expectAnswer: true });
      order.push('first:end');
    }),
    client.run(async () => {
      order.push('second');
    }),
  ]);
  assert.deepEqual(order, ['first:start', 'first:end', 'second']);
});

test('a failed exchange does not block the next one', async () => {
  const panel = createFakePanel();
  const client = clientFor(panel);
  await assert.rejects(
    client.run(() => Promise.reject(new Error('boom'))),
    /boom/,
  );
  const answer = await client.run((session) =>
    session.send(commands.readAreaAlarms(), { expectAnswer: true }),
  );
  assert.match(answer, /^SA91\*/);
});
