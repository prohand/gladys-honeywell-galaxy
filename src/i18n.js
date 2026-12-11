// -----------------------------------------------------------------------------
// Texts shown by the code (action messages, widget content), in the four
// languages of the manifest. Gladys picks the user's language from these
// multi-language objects, with English as the fallback.
// -----------------------------------------------------------------------------

const MESSAGES = {
  mode_unset: { en: 'Disarmed', fr: 'Désarmé', de: 'Unscharf', es: 'Desarmado' },
  mode_set: { en: 'Armed', fr: 'Armé', de: 'Scharf', es: 'Armado' },
  mode_part_set: {
    en: 'Part armed',
    fr: 'Armé partiel',
    de: 'Teilscharf',
    es: 'Armado parcial',
  },
  mode_unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
  alarm: { en: 'ALARM', fr: 'ALARME', de: 'ALARM', es: 'ALARMA' },
  reset_required: {
    en: 'Reset required',
    fr: 'Acquittement requis',
    de: 'Rücksetzen nötig',
    es: 'Rearme necesario',
  },
  panel: { en: 'Panel', fr: 'Centrale', de: 'Zentrale', es: 'Central' },
  online: { en: 'Connected', fr: 'Connectée', de: 'Verbunden', es: 'Conectada' },
  offline: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
  waiting: { en: 'Waiting…', fr: 'En attente…', de: 'Warten…', es: 'Esperando…' },
  armed_areas: {
    en: 'Armed groups',
    fr: 'Groupes armés',
    de: 'Scharfe Gruppen',
    es: 'Grupos armados',
  },
  alarms: { en: 'Alarms', fr: 'Alarmes', de: 'Alarme', es: 'Alarmas' },
  open_zones: { en: 'Open zones', fr: 'Zones ouvertes', de: 'Offene Zonen', es: 'Zonas abiertas' },
  arm_all: { en: 'Arm all', fr: 'Tout armer', de: 'Alles scharf', es: 'Armar todo' },
  part_arm_all: {
    en: 'Part arm all',
    fr: 'Armer en partiel',
    de: 'Alles teilscharf',
    es: 'Armado parcial',
  },
  disarm_all: { en: 'Disarm all', fr: 'Tout désarmer', de: 'Alles unscharf', es: 'Desarmar todo' },
  reset_all: {
    en: 'Reset alarms',
    fr: 'Acquitter',
    de: 'Alarme rücksetzen',
    es: 'Rearmar alarmas',
  },
  not_configured: {
    en: 'Enter the module address, the remote code and the account number in the configuration.',
    fr: "Saisissez l'adresse du module, le code distant et le numéro de compte dans la configuration.",
    de: 'Geben Sie in der Konfiguration die Moduladresse, den Fernzugriffscode und die Kundennummer ein.',
    es: 'Introduzca la dirección del módulo, el código remoto y el número de abonado en la configuración.',
  },
  control_disabled: {
    en: 'Arming from Gladys is disabled: enable it in the configuration.',
    fr: "L'armement depuis Gladys est désactivé : activez-le dans la configuration.",
    de: 'Scharfschalten über Gladys ist deaktiviert: in der Konfiguration aktivieren.',
    es: 'El armado desde Gladys está desactivado: actívelo en la configuración.',
  },
  command_sent: {
    en: 'Order sent to the panel.',
    fr: 'Ordre envoyé à la centrale.',
    de: 'Befehl an die Zentrale gesendet.',
    es: 'Orden enviada a la central.',
  },
  error_unreachable: {
    en: 'The Ethernet module cannot be reached: check its address and port.',
    fr: 'Le module Ethernet est injoignable : vérifiez son adresse et son port.',
    de: 'Das Ethernet-Modul ist nicht erreichbar: Adresse und Port prüfen.',
    es: 'No se puede acceder al módulo Ethernet: compruebe su dirección y su puerto.',
  },
  error_auth: {
    en: 'The panel refused the remote code.',
    fr: 'La centrale a refusé le code distant.',
    de: 'Die Zentrale hat den Fernzugriffscode abgelehnt.',
    es: 'La central ha rechazado el código remoto.',
  },
  error_rejected: {
    en: 'The panel refused the order (check SIA level 4 and the group state).',
    fr: "La centrale a refusé l'ordre (vérifiez le niveau SIA 4 et l'état du groupe).",
    de: 'Die Zentrale hat den Befehl abgelehnt (SIA-Level 4 und Gruppenstatus prüfen).',
    es: 'La central ha rechazado la orden (compruebe el nivel SIA 4 y el estado del grupo).',
  },
  error_timeout: {
    en: 'The panel did not answer in time.',
    fr: "La centrale n'a pas répondu à temps.",
    de: 'Die Zentrale hat nicht rechtzeitig geantwortet.',
    es: 'La central no respondió a tiempo.',
  },
  error_protocol: {
    en: 'Unexpected answer from the panel (check SIA level 4 and that encryption is off).',
    fr: 'Réponse inattendue de la centrale (vérifiez le niveau SIA 4 et le chiffrement désactivé).',
    de: 'Unerwartete Antwort der Zentrale (SIA-Level 4 und deaktivierte Verschlüsselung prüfen).',
    es: 'Respuesta inesperada de la central (compruebe el nivel SIA 4 y el cifrado desactivado).',
  },
};

/**
 * Multi-language text of a message key.
 * @param {keyof typeof MESSAGES} key
 */
export function t(key) {
  const message = MESSAGES[key];
  if (!message) {
    throw new Error(`Unknown message: ${key}`);
  }
  return message;
}

/**
 * Apply `fn` to every language of a multi-language object.
 * @param {Record<string, string>} message
 * @param {(text: string, lang: string) => string} fn
 */
export function mapLanguages(message, fn) {
  return Object.fromEntries(Object.entries(message).map(([lang, text]) => [lang, fn(text, lang)]));
}

/** Multi-language message of a failed exchange (a GalaxyError code). */
export function errorMessage(err) {
  // The integration's own refusals (control_disabled, not_configured) are
  // message keys themselves; the panel exchanges map to error_<code>.
  return MESSAGES[`error_${err?.code}`] ?? MESSAGES[err?.code] ?? MESSAGES.error_protocol;
}

export const LANGUAGES = ['en', 'fr', 'de', 'es'];
export { MESSAGES };
