// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen (manifest
// `actions`). The resolved multi-language message is shown under the button.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { GalaxyError } from './galaxy/client.js';
import { errorMessage, mapLanguages } from './i18n.js';

const logger = createLogger({ name: 'actions' });

const CONNECTED = {
  en: 'Connected to the panel: {armed} of {count} configured groups armed.',
  fr: 'Connexion à la centrale réussie : {armed} groupe(s) armé(s) sur {count} configuré(s).',
  de: 'Mit der Zentrale verbunden: {armed} von {count} konfigurierten Gruppen scharf.',
  es: 'Conectado a la central: {armed} de {count} grupos configurados armados.',
};

export const MANIFEST_ACTIONS = {
  // Log in with the remote code and read the groups once, without waiting
  // for the next poll: the first thing to try after filling the form.
  async test_connection(gladys, { panel, config }) {
    logger.info('Action test_connection');
    try {
      const modes = await panel.testConnection();
      const armed = config.areaList.filter((area) =>
        ['set', 'part_set'].includes(modes.get(area.number)),
      ).length;
      return mapLanguages(CONNECTED, (text) =>
        text.replace('{armed}', String(armed)).replace('{count}', String(config.areaList.length)),
      );
    } catch (err) {
      if (err instanceof GalaxyError) {
        return errorMessage(err);
      }
      throw err;
    }
  },
};
