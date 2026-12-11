// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+).
//
// Each handler receives the RESOLVED fields (a `"source": "devices"` field is
// the chosen device external id) and resolves the declared `outputs`. A panel
// refusing an order is an output (`accepted: false`): a scene action is never
// a condition, the scene author gates the next actions on it. A missing
// configuration, a disabled control or an unreachable panel throws: the scene
// logs the failure of this action and goes on.
//
// The scene TRIGGERS are fired by the panel runtime (src/galaxy/panel.js) on
// the transitions it reads; never as a consequence of these actions directly.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { findDevice } from './devices/index.js';
import { GALAXY_ERRORS } from './galaxy/client.js';
import { AREA_ACTIONS } from './galaxy/sia.js';

const logger = createLogger({ name: 'scenes' });

/** Run an order; a refusal by the panel resolves false instead of throwing. */
async function accepted(order) {
  try {
    await order();
    return true;
  } catch (err) {
    if (err.code === GALAXY_ERRORS.REJECTED) {
      return false;
    }
    throw err;
  }
}

export const SCENE_ACTIONS = {
  async set_area_mode(gladys, { fields, config, panel }) {
    logger.info(`Scene action set_area_mode <- ${fields.device ?? 'all'} ${fields.mode}`);
    if (AREA_ACTIONS[fields.mode] === undefined) {
      throw new Error(`Unknown mode: ${fields.mode}`);
    }
    let area = 0; // every group
    if (fields.device) {
      const found = findDevice(gladys, config, fields.device);
      if (found?.kind !== 'area') {
        throw new Error('The chosen device is not a Galaxy group');
      }
      area = found.area.number;
    }
    return { accepted: await accepted(() => panel.areaAction(area, fields.mode)) };
  },

  async omit_zone(gladys, { fields, config, panel }) {
    logger.info(`Scene action omit_zone <- ${fields.device} ${fields.omit}`);
    const found = findDevice(gladys, config, fields.device);
    if (found?.kind !== 'zone') {
      throw new Error('The chosen device is not a Galaxy zone');
    }
    const omit = fields.omit !== false;
    return { accepted: await accepted(() => panel.omitZone(found.zone.number, omit)) };
  },

  async refresh_status(gladys, { panel }) {
    logger.info('Scene action refresh_status');
    await panel.poll();
    const summary = panel.summary();
    return {
      reachable: summary.reachable === true,
      armed_areas: summary.armedAreas,
      alarm_areas: summary.alarmAreas,
      open_zones: summary.openZones,
    };
  },
};
