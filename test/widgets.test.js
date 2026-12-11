import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { GalaxyPanel } from '../src/galaxy/panel.js';
import { MANIFEST_ACTIONS } from '../src/actions.js';
import { LANGUAGES } from '../src/i18n.js';
import { PANEL_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { setup } from './fixtures/setup.js';

const widget = WIDGETS[PANEL_STATUS_WIDGET];

const getContent = (gladys, runtime) =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', panel: runtime });

const buttonsOf = (content) => content.components.filter((c) => c.type === 'button');

// Every multi-language text of a content, whatever its depth.
function texts(value) {
  if (Array.isArray(value)) {
    return value.flatMap(texts);
  }
  if (value && typeof value === 'object') {
    if (typeof value.en === 'string') {
      return [value];
    }
    return Object.values(value).flatMap(texts);
  }
  return [];
}

test('the content is rendered exactly as sent, in every state', async () => {
  const unconfigured = new GalaxyPanel(createFakeGladys());
  unconfigured.configure(normalizeConfig());
  const scenarios = [
    unconfigured,
    setup().runtime,
    setup({ config: { allow_control: true }, panel: { alarms: { 1: 'alarm' } } }).runtime,
    setup({ panel: { alarms: { 2: 'reset_required' } } }).runtime,
  ];
  scenarios[1].status.reachable = false;
  for (const runtime of scenarios.slice(2)) {
    await runtime.poll();
  }
  for (const runtime of scenarios) {
    const content = await getContent(runtime.gladys, runtime);
    assert.deepEqual(validateWidgetContent(content), []);
    for (const text of texts(content)) {
      for (const lang of LANGUAGES) {
        assert.ok(text[lang], `missing ${lang} in ${JSON.stringify(text)}`);
      }
    }
  }
});

test('the unconfigured content tells what to fill in', async () => {
  const runtime = new GalaxyPanel(createFakeGladys());
  runtime.configure(normalizeConfig());
  const content = await getContent(runtime.gladys, runtime);
  assert.equal(content.components[0].type, 'text');
  assert.match(content.components[0].text.en, /remote code/);
});

test('one status row per group, after the connection row', async () => {
  const { gladys, runtime } = setup({
    panel: { modes: { 1: 'set', 2: 'unset' }, alarms: { 2: 'alarm' } },
  });
  await runtime.poll();
  const status = (await getContent(gladys, runtime)).components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label.en ?? item.label, item.value.en, item.color]),
    [
      ['Panel', 'Connected', 'success'],
      ['House', 'Armed', 'primary'],
      ['Garage', 'ALARM', 'danger'],
    ],
  );
});

test('no button while the control is disabled', async () => {
  const { gladys, runtime } = setup();
  await runtime.poll();
  assert.equal(buttonsOf(await getContent(gladys, runtime)).length, 0);
});

test('with the control enabled, every button confirms, is handled and toasts', async () => {
  const { gladys, runtime, fakePanel } = setup({
    config: { allow_control: true },
    panel: { alarms: { 1: 'alarm' } },
  });
  await runtime.poll();
  const buttons = buttonsOf(await getContent(gladys, runtime));
  assert.equal(buttons.length, 4, 'arm, part arm, disarm and reset during an alarm');
  for (const { action } of buttons) {
    assert.equal(action.confirm, true);
    const toast = await widget.action(gladys, {
      actionKey: action.key,
      params: action.params ?? {},
      panel: runtime,
    });
    assert.ok(toast.en.length <= 200);
    assert.equal(toast.en, 'Order sent to the panel.');
  }
  assert.deepEqual(
    fakePanel.received.filter((text) => text.startsWith('SA*')),
    ['SA*1', 'SA*2', 'SA*0', 'SA*3'],
  );
});

test('a widget order the configuration refuses answers why, in every language', async () => {
  const { gladys, runtime } = setup();
  const toast = await widget.action(gladys, {
    actionKey: 'arm_all',
    params: {},
    panel: runtime,
  });
  assert.match(toast.en, /disabled/);
  assert.ok(LANGUAGES.every((lang) => toast[lang]));
});

test('an unknown widget action fails', async () => {
  const { gladys, runtime } = setup();
  await assert.rejects(
    widget.action(gladys, { actionKey: 'self_destruct', params: {}, panel: runtime }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.equal(gladys.fake.widgetRefreshes.length, Object.keys(WIDGETS).length);
});

// --- Manifest action ---------------------------------------------------------

test('test_connection says how many groups are armed', async () => {
  const { gladys, runtime, config } = setup({ panel: { modes: { 1: 'set', 2: 'part_set' } } });
  const message = await MANIFEST_ACTIONS.test_connection(gladys, {
    fields: {},
    config,
    panel: runtime,
  });
  assert.match(message.en, /2 of 2 configured groups armed/);
  assert.ok(LANGUAGES.every((lang) => message[lang]));
});

test('test_connection explains a failure in every language', async () => {
  const { gladys, runtime, config } = setup({ config: { remote_code: '000000' } });
  const message = await MANIFEST_ACTIONS.test_connection(gladys, {
    fields: {},
    config,
    panel: runtime,
  });
  assert.match(message.en, /remote code/);
  assert.ok(LANGUAGES.every((lang) => message[lang]));
});
