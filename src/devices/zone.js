// -----------------------------------------------------------------------------
// Device type: ZONE of the Galaxy panel (a detector wired on a RIO input).
//
// The panel reports the electrical state of each zone (`ZS<zone>`): closed,
// open, tamper, masked, fault... One Gladys device per zone the user listed,
// with:
//   - the detection, whose category follows the kind of detector the user
//     declared (motion by default, door, smoke, leak);
//   - `tamper`: 1 while the zone wiring or the detector cover is tampered;
//   - `state`: the raw zone state as a text, for the diagnosis (masked,
//     fault, resistance out of range).
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { isZoneOpen, isZoneTamper } from '../galaxy/sia.js';

export const ZONE_DEVICE_TYPE = 'zone';

export const ZONE_FEATURES = { DETECTION: 'detection', TAMPER: 'tamper', STATE: 'state' };

const DETECTION = {
  motion: { name: 'Motion', category: DEVICE_FEATURE_CATEGORIES.MOTION_SENSOR },
  door: { name: 'Opening', category: DEVICE_FEATURE_CATEGORIES.OPENING_SENSOR },
  smoke: { name: 'Smoke', category: DEVICE_FEATURE_CATEGORIES.SMOKE_SENSOR },
  leak: { name: 'Leak', category: DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR },
};

/** External ids of a zone: the panel account and the 4-digit zone number. */
export function zoneIds(gladys, config, zone) {
  return gladys.externalIds(ZONE_DEVICE_TYPE, `${config.account}-${zone.number}`);
}

/**
 * Discovery payload of one zone.
 * @param {{ number: string, name: string, type: string }} zone
 */
export function buildZoneDevice(gladys, config, zone) {
  const ids = zoneIds(gladys, config, zone);
  const detection = DETECTION[zone.type] ?? DETECTION.motion;
  return {
    name: zone.name,
    external_id: ids.device,
    params: [{ name: 'GALAXY_ZONE', value: zone.number }],
    features: [
      {
        name: detection.name,
        external_id: ids.feature(ZONE_FEATURES.DETECTION),
        category: detection.category,
        type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Tamper',
        external_id: ids.feature(ZONE_FEATURES.TAMPER),
        category: DEVICE_FEATURE_CATEGORIES.TAMPER,
        type: DEVICE_FEATURE_TYPES.TAMPER.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Zone state',
        external_id: ids.feature(ZONE_FEATURES.STATE),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: false,
      },
    ],
  };
}

/**
 * Value of the detection feature. Gladys reads an opening sensor as
 * 1 = closed, 0 = open; every other detector as 1 = detected.
 */
export function detectionValue(zone, state) {
  const open = isZoneOpen(state);
  if (zone.type === 'door') {
    return open ? 0 : 1;
  }
  return open ? 1 : 0;
}

/** States of one zone, in the publishStates format. */
export function zoneStates(gladys, config, zone, state) {
  const ids = zoneIds(gladys, config, zone);
  return [
    {
      device_feature_external_id: ids.feature(ZONE_FEATURES.DETECTION),
      state: detectionValue(zone, state),
    },
    {
      device_feature_external_id: ids.feature(ZONE_FEATURES.TAMPER),
      state: isZoneTamper(state) ? 1 : 0,
    },
    { device_feature_external_id: ids.feature(ZONE_FEATURES.STATE), text: state },
  ];
}
