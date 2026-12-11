// -----------------------------------------------------------------------------
// Device registry: the groups (areas) and zones of the panel the user listed
// in the configuration.
//
// The external ids are built from the panel account number and the Galaxy
// group / zone numbers, never from a name: renaming a zone in the
// configuration keeps its device, history and scenes.
// -----------------------------------------------------------------------------

import { areaIds, buildAreaDevice } from './area.js';
import { buildZoneDevice, zoneIds } from './zone.js';

/**
 * Discovery payload: one device per configured group, then per zone. Nothing
 * as long as the account number (part of every id) is not set.
 */
export function buildDiscoveredDevices(gladys, config) {
  if (!config.account) {
    return [];
  }
  return [
    ...config.areaList.map((area) => buildAreaDevice(gladys, config, area)),
    ...config.zoneList.map((zone) => buildZoneDevice(gladys, config, zone)),
  ];
}

/** Every device external id of the configuration. */
export function deviceExternalIds(gladys, config) {
  return buildDiscoveredDevices(gladys, config).map((device) => device.external_id);
}

/**
 * Find the group or zone behind a device external id.
 * @returns {{ kind: 'area', area: object } | { kind: 'zone', zone: object } | null}
 */
export function findDevice(gladys, config, externalId) {
  if (!config.account || !externalId) {
    return null;
  }
  const area = config.areaList.find((a) => areaIds(gladys, config, a).device === externalId);
  if (area) {
    return { kind: 'area', area };
  }
  const zone = config.zoneList.find((z) => zoneIds(gladys, config, z).device === externalId);
  if (zone) {
    return { kind: 'zone', zone };
  }
  return null;
}
