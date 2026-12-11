// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): the panel at a glance.
//
// Counters (armed groups, alarms, open zones), one status row per group with
// its arming mode or its alarm, the connection to the panel, and — when the
// user enabled the control — buttons to arm, part arm, disarm every group and
// reset the alarms. Every button asks for a confirmation first.
//
// The content is computed from the last panel read; the runtime nudges the
// widget (requestWidgetRefresh) on every change it reads, the TTL is only a
// safety net.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS, createLogger } from '@gladysassistant/integration-sdk';
import { GalaxyError } from './galaxy/client.js';
import { errorMessage, t } from './i18n.js';

const logger = createLogger({ name: 'widgets' });

export const PANEL_STATUS_WIDGET = 'panel_status';

/** Keys of the `button` actions the content declares, and the order each sends to every group. */
export const WIDGET_ACTIONS = {
  arm_all: 'set',
  part_arm_all: 'part_set',
  disarm_all: 'unset',
  reset_all: 'reset',
};

// Status rows: the connection, then 9 groups at most (10 items per status).
const MAX_AREA_ROWS = 9;
const NO_VALUE = '—';

function areaRow({ area, mode, alarm }) {
  const label = area.name.slice(0, 40);
  if (alarm === 'alarm') {
    return { label, icon: 'alert-triangle', value: t('alarm'), color: WIDGET_COLORS.DANGER };
  }
  if (alarm === 'reset_required') {
    return {
      label,
      icon: 'alert-circle',
      value: t('reset_required'),
      color: WIDGET_COLORS.WARNING,
    };
  }
  switch (mode) {
    case 'set':
      return { label, icon: 'lock', value: t('mode_set'), color: WIDGET_COLORS.PRIMARY };
    case 'part_set':
      return { label, icon: 'lock', value: t('mode_part_set'), color: WIDGET_COLORS.INFO };
    case 'unset':
      return { label, icon: 'unlock', value: t('mode_unset'), color: WIDGET_COLORS.NEUTRAL };
    default:
      return { label, icon: 'help-circle', value: t('mode_unknown'), color: WIDGET_COLORS.NEUTRAL };
  }
}

function connectionRow(summary) {
  if (summary.reachable === true) {
    return { label: t('panel'), icon: 'wifi', value: t('online'), color: WIDGET_COLORS.SUCCESS };
  }
  if (summary.reachable === false) {
    return {
      label: t('panel'),
      icon: 'wifi-off',
      value: t('offline'),
      color: WIDGET_COLORS.DANGER,
    };
  }
  return { label: t('panel'), icon: 'wifi', value: t('waiting'), color: WIDGET_COLORS.NEUTRAL };
}

// The button label and its action share the key (arm_all, disarm_all...).
function button(key, icon, style) {
  return { type: 'button', label: t(key), icon, style, action: { key, confirm: true } };
}

/** Widget content from the panel summary (see GalaxyPanel.summary()). */
export function buildPanelStatusContent(summary) {
  if (!summary.configured) {
    return {
      ttl_seconds: 300,
      components: [{ type: 'text', variant: 'body', text: t('not_configured') }],
    };
  }
  const read = summary.reachable !== null;
  const components = [
    {
      type: 'value',
      label: t('armed_areas'),
      icon: 'lock',
      value: read ? summary.armedAreas : NO_VALUE,
      color: WIDGET_COLORS.PRIMARY,
    },
    {
      type: 'value',
      label: t('alarms'),
      icon: 'bell',
      value: read ? summary.alarmAreas : NO_VALUE,
      color: summary.alarmAreas > 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.SUCCESS,
    },
    {
      type: 'value',
      label: t('open_zones'),
      icon: 'activity',
      value: read ? summary.openZones : NO_VALUE,
      color: summary.openZones > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
    },
    {
      type: 'status',
      items: [connectionRow(summary), ...summary.areas.slice(0, MAX_AREA_ROWS).map(areaRow)],
    },
  ];
  if (summary.allowControl) {
    components.push(
      button('arm_all', 'lock', 'primary'),
      button('part_arm_all', 'moon', 'secondary'),
      button('disarm_all', 'unlock', 'danger'),
    );
    if (summary.alarmAreas > 0 || summary.resetRequired) {
      components.push(button('reset_all', 'rotate-ccw', 'secondary'));
    }
  }
  return { ttl_seconds: 60, components };
}

export const WIDGETS = {
  [PANEL_STATUS_WIDGET]: {
    async get(gladys, { panel }) {
      logger.debug(`onWidgetGet <- ${PANEL_STATUS_WIDGET}`);
      return buildPanelStatusContent(panel.summary());
    },

    // The order comes from the action key the content declared, never from
    // user input (a dashboard can hang on a shared wall).
    async action(gladys, { actionKey, panel }) {
      logger.info(`onWidgetAction <- ${PANEL_STATUS_WIDGET}.${actionKey}`);
      const mode = Object.hasOwn(WIDGET_ACTIONS, actionKey) ? WIDGET_ACTIONS[actionKey] : undefined;
      if (!mode) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      try {
        await panel.areaAction(0, mode);
      } catch (err) {
        // The panel or the configuration said no: tell the user why, in
        // their language, instead of a raw error.
        if (err instanceof GalaxyError) {
          return errorMessage(err);
        }
        throw err;
      }
      return t('command_sent');
    },
  },
};

/** Ask the core to re-pull every widget now (rate-limited core-side). */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
