// Shared setup of the tests: a fake Gladys, a fake Galaxy module and the
// runtime wired between them.

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../../src/config.js';
import { GalaxyClient } from '../../src/galaxy/client.js';
import { GalaxyPanel } from '../../src/galaxy/panel.js';
import { createFakePanel } from './fake-panel.js';

export const TEST_CONFIG = {
  host: '192.168.1.50',
  remote_code: '123456',
  account: '123456',
  areas: '1=House, 2=Garage',
  zones: '1001=Front door:door, 1002=Hall',
};

export function setup({ config = {}, panel = {} } = {}) {
  const gladys = createFakeGladys();
  const fakePanel = createFakePanel({
    modes: { 1: 'unset', 2: 'set' },
    zones: { 1001: 'closed', 1002: 'closed' },
    ...panel,
  });
  const changes = { count: 0 };
  const runtime = new GalaxyPanel(gladys, {
    createClient: (options) =>
      new GalaxyClient({ ...options, connect: fakePanel.connect, timeoutMs: 200 }),
    onChange: () => {
      changes.count += 1;
    },
  });
  const normalized = normalizeConfig({ ...TEST_CONFIG, ...config });
  runtime.configure(normalized);
  return { gladys, fakePanel, runtime, config: normalized, changes };
}
