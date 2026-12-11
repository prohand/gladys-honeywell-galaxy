// -----------------------------------------------------------------------------
// Runtime of the integration: reads the panel at the configured interval and
// mirrors it in Gladys.
//
// Every read opens one SIA level 4 session on the Ethernet module and asks:
//   - `SA`   the arming mode of the 32 groups;
//   - `SA91` their alarm state;
//   - `ZS<zone>` the state of each configured zone.
// The result is published as device states (only the changed values), the
// transitions fire the scene triggers declared in the manifest, and the
// reachability of the panel drives the connection status and the per-device
// transport badges.
//
// The commands (arm, disarm, reset, omit a zone) go through the same client:
// the module serves one remote session at a time, the client serializes them.
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS, createLogger } from '@gladysassistant/integration-sdk';
import { GALAXY_ERRORS, GalaxyClient, GalaxyError } from './client.js';
import {
  AREA_ACTIONS,
  commands,
  isZoneOpen,
  parseAreaAlarms,
  parseAreaModes,
  parseZoneState,
} from './sia.js';
import { isConfigured, normalizeConfig } from '../config.js';
import { areaIds, areaStates } from '../devices/area.js';
import { zoneStates } from '../devices/zone.js';
import { deviceExternalIds } from '../devices/index.js';
import { errorMessage } from '../i18n.js';

const logger = createLogger({ name: 'galaxy' });

/** Scene trigger keys, as declared in the manifest `scene_triggers`. Keys are forever. */
export const SCENE_TRIGGERS = {
  AREA_ALARM: 'area_alarm',
  AREA_MODE_CHANGED: 'area_mode_changed',
  PANEL_CONNECTION_CHANGED: 'panel_connection_changed',
};

/** Errors of the integration itself, before any exchange with the panel. */
export const CONTROL_ERRORS = {
  NOT_CONFIGURED: 'not_configured',
  CONTROL_DISABLED: 'control_disabled',
};

// A stable value is re-sent every 30 minutes, so Gladys keeps it recently dated.
const HEARTBEAT_MS = 30 * 60 * 1000;
// Let the panel apply an order before reading it back.
const REFRESH_AFTER_COMMAND_MS = 1500;
const TRANSPORTS_PER_REQUEST = 100;

function emptyStatus() {
  return { reachable: null, error: null, areas: new Map(), zones: new Map(), updatedAt: null };
}

export class GalaxyPanel {
  /**
   * @param {object} gladys the SDK client (or the fake Gladys in the tests)
   * @param {{ createClient?: (options: object) => GalaxyClient, onChange?: () => void }} [options]
   */
  constructor(gladys, { createClient = (options) => new GalaxyClient(options), onChange } = {}) {
    this.gladys = gladys;
    this.createClient = createClient;
    this.onChange = onChange ?? (() => {});
    this.config = normalizeConfig();
    this.client = null;
    this.status = emptyStatus();
    this.timer = null;
    this.running = false;
  }

  /** Apply a (new) normalized configuration; the previous readings are forgotten. */
  configure(config) {
    this.config = config;
    this.client = isConfigured(config)
      ? this.createClient({ host: config.host, port: config.port, remoteCode: config.remote_code })
      : null;
    this.status = emptyStatus();
  }

  /** Start reading the panel now, then at the configured interval. */
  start() {
    this.running = true;
    this.#schedule(0);
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = null;
  }

  #schedule(delayMs) {
    clearTimeout(this.timer);
    if (!this.running) {
      return;
    }
    this.timer = setTimeout(async () => {
      try {
        await this.poll();
      } catch (err) {
        logger.error('Panel read failed', err);
      }
      this.#schedule(this.config.poll_interval * 1000);
    }, delayMs);
  }

  /** Read the panel once over one session. */
  async read() {
    const { areaList, zoneList } = this.config;
    return this.client.run(async (session) => {
      const modes = parseAreaModes(
        await session.send(commands.readAreaModes(), { expectAnswer: true }),
      );
      const alarms = parseAreaAlarms(
        await session.send(commands.readAreaAlarms(), { expectAnswer: true }),
      );
      const zones = new Map();
      for (const zone of zoneList) {
        try {
          const answer = await session.send(commands.readZone(zone.number), { expectAnswer: true });
          zones.set(zone.number, parseZoneState(answer));
        } catch (err) {
          // A zone number the panel does not know is refused: skip it, the
          // other zones still count.
          if (err.code !== GALAXY_ERRORS.REJECTED) {
            throw err;
          }
          logger.warn(`Zone ${zone.number} refused by the panel: check its number`);
        }
      }
      const areas = new Map(
        areaList.map((area) => [
          area.number,
          { mode: modes.get(area.number) ?? null, alarm: alarms.get(area.number) ?? null },
        ]),
      );
      return { areas, zones };
    });
  }

  /**
   * Read the panel and mirror it in Gladys. Resolves the current status; a
   * panel that cannot be read is reported, never thrown.
   */
  async poll() {
    if (!this.client) {
      return this.status;
    }
    let snapshot;
    try {
      snapshot = await this.read();
    } catch (err) {
      logger.warn(`Panel unreachable: ${err.message}`);
      await this.#setReachable(false, err);
      return this.status;
    }
    await this.#setReachable(true, null);
    await this.#apply(snapshot);
    return this.status;
  }

  async #setReachable(reachable, err) {
    const previous = this.status.reachable;
    const error = err ? (err.code ?? GALAXY_ERRORS.PROTOCOL) : null;
    if (previous === reachable && this.status.error === error) {
      return;
    }
    this.status.reachable = reachable;
    this.status.error = error;
    this.onChange();
    try {
      await this.gladys.setConnectionStatus(reachable, reachable ? undefined : errorMessage(err));
      await this.publishTransports();
      if (previous !== null && previous !== reachable) {
        await this.gladys.publishSceneEvent(SCENE_TRIGGERS.PANEL_CONNECTION_CHANGED, {
          status: reachable ? 'online' : 'offline',
          error,
        });
      }
    } catch (publishErr) {
      logger.error('Connection status publication failed', publishErr);
    }
  }

  /** Publish the transport badge of every device: local, or unreachable. */
  async publishTransports() {
    const transport =
      this.status.reachable === false ? DEVICE_TRANSPORTS.UNREACHABLE : DEVICE_TRANSPORTS.LOCAL;
    const ids = deviceExternalIds(this.gladys, this.config);
    for (let i = 0; i < ids.length; i += TRANSPORTS_PER_REQUEST) {
      await this.gladys.publishTransports(
        ids.slice(i, i + TRANSPORTS_PER_REQUEST).map((external_id) => ({ external_id, transport })),
      );
    }
  }

  async #apply({ areas, zones }) {
    const { gladys, config } = this;
    const states = [];
    const events = [];
    let changed = false;

    for (const area of config.areaList) {
      const current = areas.get(area.number);
      if (!current?.mode) {
        continue;
      }
      const previous = this.status.areas.get(area.number);
      states.push(...areaStates(gladys, config, area, current));
      const device = areaIds(gladys, config, area).device;
      if (previous && previous.mode !== current.mode) {
        events.push([
          SCENE_TRIGGERS.AREA_MODE_CHANGED,
          {
            device,
            mode: current.mode,
            previous_mode: previous.mode,
            area: area.label,
            area_name: area.name,
          },
        ]);
      }
      if (previous && previous.alarm !== 'alarm' && current.alarm === 'alarm') {
        events.push([
          SCENE_TRIGGERS.AREA_ALARM,
          { device, area: area.label, area_name: area.name },
        ]);
      }
      if (!previous || previous.mode !== current.mode || previous.alarm !== current.alarm) {
        changed = true;
      }
      this.status.areas.set(area.number, current);
    }

    for (const zone of config.zoneList) {
      const state = zones.get(zone.number);
      if (!state) {
        continue;
      }
      states.push(...zoneStates(gladys, config, zone, state));
      if (this.status.zones.get(zone.number) !== state) {
        changed = true;
      }
      this.status.zones.set(zone.number, state);
    }
    this.status.updatedAt = new Date();

    try {
      if (states.length > 0) {
        await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
      }
      for (const [key, data] of events) {
        await gladys.publishSceneEvent(key, data);
      }
    } catch (err) {
      logger.error('State publication failed', err);
    }
    if (changed) {
      this.onChange();
    }
  }

  #assertCanControl() {
    if (!this.client) {
      throw new GalaxyError(CONTROL_ERRORS.NOT_CONFIGURED, 'The panel is not configured');
    }
    if (!this.config.allow_control) {
      throw new GalaxyError(CONTROL_ERRORS.CONTROL_DISABLED, 'Control from Gladys is disabled');
    }
  }

  #refreshSoon() {
    if (this.running) {
      this.#schedule(REFRESH_AFTER_COMMAND_MS);
    }
  }

  /**
   * Arm, part arm, force arm, disarm, reset or abort one group, or every
   * group (`area` 0).
   * @param {number} area 0-32
   * @param {keyof typeof AREA_ACTIONS} action
   */
  async areaAction(area, action) {
    this.#assertCanControl();
    if (AREA_ACTIONS[action] === undefined) {
      throw new Error(`Unknown action: ${action}`);
    }
    logger.info(`Group ${area === 0 ? 'all' : area} <- ${action}`);
    await this.client.run((session) => session.send(commands.areaAction(area, action)));
    this.#refreshSoon();
  }

  /** Omit (bypass) a zone for the next arming, or reinstate it. */
  async omitZone(zoneNumber, omit) {
    this.#assertCanControl();
    logger.info(`Zone ${zoneNumber} <- ${omit ? 'omit' : 'reinstate'}`);
    await this.client.run((session) => session.send(commands.omitZone(zoneNumber, omit)));
    this.#refreshSoon();
  }

  /** Log in and read the groups once: the "Test the connection" button. */
  async testConnection() {
    if (!this.client) {
      throw new GalaxyError(CONTROL_ERRORS.NOT_CONFIGURED, 'The panel is not configured');
    }
    return this.client.run(async (session) =>
      parseAreaModes(await session.send(commands.readAreaModes(), { expectAnswer: true })),
    );
  }

  /** What the widget and the scene actions show: counts and per-group state. */
  summary() {
    const { areaList, zoneList } = this.config;
    const areas = areaList.map((area) => ({
      area,
      mode: this.status.areas.get(area.number)?.mode ?? null,
      alarm: this.status.areas.get(area.number)?.alarm ?? null,
    }));
    return {
      configured: this.client !== null,
      reachable: this.status.reachable,
      error: this.status.error,
      allowControl: this.config.allow_control,
      areas,
      armedAreas: areas.filter((a) => a.mode === 'set' || a.mode === 'part_set').length,
      alarmAreas: areas.filter((a) => a.alarm === 'alarm').length,
      resetRequired: areas.some((a) => a.alarm === 'reset_required'),
      openZones: zoneList.filter((zone) => isZoneOpen(this.status.zones.get(zone.number))).length,
    };
  }
}
