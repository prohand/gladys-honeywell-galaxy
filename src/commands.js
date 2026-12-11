// -----------------------------------------------------------------------------
// Device commands (onSetValue): the arming mode chosen on a group device.
//
// The value is the selected option of the `mode` text/select feature: unset,
// set or part_set. The confirmed mode is published by the read that follows
// the order (has_feedback), not assumed here: the panel may refuse to arm a
// group with an open zone.
// -----------------------------------------------------------------------------

import { AREA_FEATURES, areaIds } from './devices/area.js';
import { findDevice } from './devices/index.js';
import { AREA_MODES } from './galaxy/sia.js';

/**
 * Run a command received from Gladys. Throwing acks it as failed, and the
 * message reaches the user.
 */
export async function handleSetValue(gladys, { device, feature, value, config, panel }) {
  const found = findDevice(gladys, config, device.external_id);
  if (found?.kind !== 'area') {
    throw new Error(`No command on ${device.external_id}`);
  }
  if (feature.external_id !== areaIds(gladys, config, found.area).feature(AREA_FEATURES.MODE)) {
    throw new Error(`No command on ${feature.external_id}`);
  }
  const mode = String(value);
  if (!AREA_MODES.includes(mode)) {
    throw new Error(`Unknown arming mode: ${mode}`);
  }
  await panel.areaAction(found.area.number, mode);
}
