// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module provides the defaults and normalizes the received object, so the
// rest of the code never deals with `undefined` nor with the free-text lists
// of groups and zones.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // IP address of the Galaxy Ethernet module (E080).
  host: '',
  // SIA level 4 control port of the module.
  port: 10005,
  // Remote code: the 6-digit code of the "remote" user programmed in the panel.
  remote_code: '',
  // Account number (client code) of the panel: identifies it in the device ids.
  account: '',
  // Groups (areas) to publish: "1=House, 2=Garage" or "A1, A2".
  areas: '1',
  // Zones to publish: "1001=Front door:door, 1002=Hall".
  zones: '',
  // Arming and disarming from Gladys: off until the user opts in.
  allow_control: false,
  // Seconds between two reads of the panel.
  poll_interval: 10,
};

export const POLL_INTERVAL_MIN = 5;
export const POLL_INTERVAL_MAX = 300;

/** The zone kinds a user can declare, and the default one. */
export const ZONE_TYPES = ['motion', 'door', 'smoke', 'leak'];
const DEFAULT_ZONE_TYPE = 'motion';

const GROUP_LETTERS = 'ABCD';

/**
 * Galaxy Dimension label of an area: 1 → "A1", 9 → "B1", 32 → "D8".
 * @param {number} area 1-32
 */
export function areaLabel(area) {
  return `${GROUP_LETTERS[Math.floor((area - 1) / 8)]}${((area - 1) % 8) + 1}`;
}

function parseAreaNumber(token) {
  const letter = token.match(/^([A-Da-d])([1-8])$/);
  if (letter) {
    return GROUP_LETTERS.indexOf(letter[1].toUpperCase()) * 8 + Number(letter[2]);
  }
  if (/^\d{1,2}$/.test(token)) {
    const area = Number(token);
    return area >= 1 && area <= 32 ? area : null;
  }
  return null;
}

// "a, b; c\nd" → ['a', 'b', 'c', 'd'], each entry split on its first '='.
function entries(text) {
  return String(text ?? '')
    .split(/[,;\n]/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const equal = entry.indexOf('=');
      return equal === -1
        ? { id: entry, name: '' }
        : { id: entry.slice(0, equal).trim(), name: entry.slice(equal + 1).trim() };
    });
}

/**
 * Parse the `areas` field: "1=House, B2=Garage" → [{ number, label, name }].
 * Invalid and duplicated entries are skipped.
 */
export function parseAreas(text) {
  const areas = new Map();
  for (const { id, name } of entries(text)) {
    const number = parseAreaNumber(id);
    if (number !== null && !areas.has(number)) {
      const label = areaLabel(number);
      areas.set(number, { number, label, name: name || label });
    }
  }
  return [...areas.values()];
}

/**
 * Parse the `zones` field: "1001=Front door:door, 1002" → [{ number, name, type }].
 * A zone is its 4-digit Galaxy number (line, RIO, input); the optional
 * `:type` suffix tells what is wired on it (motion by default).
 */
export function parseZones(text) {
  const zones = new Map();
  for (const { id, name: rawName } of entries(text)) {
    let name = rawName;
    let type = DEFAULT_ZONE_TYPE;
    const colon = rawName.lastIndexOf(':');
    const suffix =
      colon === -1
        ? ''
        : rawName
            .slice(colon + 1)
            .trim()
            .toLowerCase();
    if (ZONE_TYPES.includes(suffix)) {
      type = suffix;
      name = rawName.slice(0, colon).trim();
    }
    // A zone can also be typed without a name: "1001:door".
    let number = id;
    const idColon = id.indexOf(':');
    if (
      idColon !== -1 &&
      ZONE_TYPES.includes(
        id
          .slice(idColon + 1)
          .trim()
          .toLowerCase(),
      )
    ) {
      type = id
        .slice(idColon + 1)
        .trim()
        .toLowerCase();
      number = id.slice(0, idColon).trim();
    }
    if (/^\d{4}$/.test(number) && !zones.has(number)) {
      zones.set(number, { number, name: name || `Zone ${number}`, type });
    }
  }
  return [...zones.values()];
}

/** Keep only the characters an external id can safely carry. */
export function sanitizeAccount(account) {
  return String(account ?? '')
    .trim()
    .replace(/[^A-Za-z0-9-]/g, '');
}

/**
 * Merge the user config with the defaults, and parse the lists.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const merged = { ...DEFAULT_CONFIG, ...raw };
  const pollInterval = Number(merged.poll_interval);
  const port = Number(merged.port);
  return {
    ...merged,
    host: String(merged.host ?? '').trim(),
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : DEFAULT_CONFIG.port,
    remote_code: String(merged.remote_code ?? '').trim(),
    account: sanitizeAccount(merged.account),
    allow_control: merged.allow_control === true || merged.allow_control === 'true',
    poll_interval: Number.isFinite(pollInterval)
      ? Math.min(POLL_INTERVAL_MAX, Math.max(POLL_INTERVAL_MIN, pollInterval))
      : DEFAULT_CONFIG.poll_interval,
    areaList: parseAreas(merged.areas),
    zoneList: parseZones(merged.zones),
  };
}

/** True when the panel can be reached: address, code and account are set. */
export function isConfigured(config) {
  return Boolean(config.host && config.remote_code && config.account);
}
