// -----------------------------------------------------------------------------
// Device type: GROUP (area) of the Galaxy panel.
//
// A Galaxy Dimension splits the premises into up to 32 groups (A1 to D8),
// each armed, part armed or disarmed on its own. One Gladys device per group
// the user listed in the configuration, with:
//   - `mode`: the arming mode, a text/select feature (Gladys has no alarm
//     panel category; the select keeps it away from the generic switches a
//     "turn everything off" would reach). Commands go through onSetValue and
//     are refused while the user has not enabled the control;
//   - `alarm`: 1 while the group is in alarm (siren category, read only).
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { AREA_MODES } from '../galaxy/sia.js';

export const AREA_DEVICE_TYPE = 'area';

export const AREA_FEATURES = { MODE: 'mode', ALARM: 'alarm' };

// Labels of the select options: a plain string per option in the SDK, so
// the English one (the device and feature names are editable in Gladys).
const MODE_LABELS = { unset: 'Disarmed', set: 'Armed', part_set: 'Part armed' };

/** External ids of a group: the panel account and the group number. */
export function areaIds(gladys, config, area) {
  return gladys.externalIds(AREA_DEVICE_TYPE, `${config.account}-${area.number}`);
}

/**
 * Discovery payload of one group.
 * @param {object} gladys
 * @param {object} config normalized config
 * @param {{ number: number, label: string, name: string }} area
 */
export function buildAreaDevice(gladys, config, area) {
  const ids = areaIds(gladys, config, area);
  return {
    name: area.name === area.label ? `Galaxy ${area.label}` : `Galaxy ${area.name}`,
    external_id: ids.device,
    params: [{ name: 'GALAXY_GROUP', value: area.label }],
    features: [
      {
        name: 'Arming mode',
        external_id: ids.feature(AREA_FEATURES.MODE),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.SELECT,
        min: 0,
        max: 0,
        // Always controllable in the UI: the device fields are frozen when
        // the user creates the device, while the control can be enabled or
        // disabled at any time in the configuration.
        read_only: false,
        has_feedback: true,
        keep_history: false,
        supported_options: AREA_MODES.map((mode, index) => ({
          value: mode,
          label: MODE_LABELS[mode],
          sort_order: index,
        })),
      },
      {
        name: 'Alarm',
        external_id: ids.feature(AREA_FEATURES.ALARM),
        category: DEVICE_FEATURE_CATEGORIES.SIREN,
        type: DEVICE_FEATURE_TYPES.SIREN.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
  };
}

/**
 * States of one group, in the publishStates format.
 * @param {{ mode: string, alarm: string }} status mode from `SA`, alarm from `SA91`
 */
export function areaStates(gladys, config, area, status) {
  const ids = areaIds(gladys, config, area);
  return [
    { device_feature_external_id: ids.feature(AREA_FEATURES.MODE), text: status.mode },
    {
      device_feature_external_id: ids.feature(AREA_FEATURES.ALARM),
      state: status.alarm === 'alarm' ? 1 : 0,
    },
  ];
}
