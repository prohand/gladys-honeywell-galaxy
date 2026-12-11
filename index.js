// -----------------------------------------------------------------------------
// Entry point of the Honeywell Galaxy integration.
//
// Role of this file: wire the SDK to the panel runtime (src/galaxy/panel.js).
// It holds no protocol logic. It only:
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the event handlers BEFORE connect();
//   3. connects, publishes the groups and zones, and starts reading the panel.
//
// Environment variables provided by the Gladys supervisor to the container
// (GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR)
// are read by the SDK: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { buildDiscoveredDevices } from './src/devices/index.js';
import { GalaxyPanel } from './src/galaxy/panel.js';
import { handleSetValue } from './src/commands.js';
import { MANIFEST_ACTIONS } from './src/actions.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();

// The runtime nudges the dashboard widget on every change it reads.
const panel = new GalaxyPanel(gladys, { onChange: () => refreshWidgets(gladys) });

const context = () => ({ config: panel.config, panel });

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the groups and zones');
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, panel.config));
});

// --- Command: arming mode chosen on a group device -----------------------------
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  await handleSetValue(gladys, { device, feature, value, ...context() });
});

// --- Device created: publish its current states right away -------------------
gladys.onDeviceCreated(async () => {
  await panel.poll();
});

// --- Manifest actions: buttons in the Configuration screen -------------------
for (const [actionKey, handler] of Object.entries(MANIFEST_ACTIONS)) {
  gladys.onAction(actionKey, (fields) => handler(gladys, { fields, ...context() }));
}

// --- Scene actions -------------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, ...context() }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, ...context() }));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(gladys, { actionKey, params, settings, ...context() }),
  );
}

// --- (Re)start the runtime with a configuration ------------------------------
async function applyConfig(rawConfig) {
  panel.stop();
  panel.configure(normalizeConfig(rawConfig));
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, panel.config));
  if (!panel.client) {
    await gladys.setConnectionStatus(false, {
      en: 'Enter the module address, the remote code and the account number.',
      fr: "Saisissez l'adresse du module, le code distant et le numéro de compte.",
      de: 'Moduladresse, Fernzugriffscode und Kundennummer eingeben.',
      es: 'Introduzca la dirección del módulo, el código remoto y el número de abonado.',
    });
  }
  refreshWidgets(gladys);
  panel.start();
}

gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  await applyConfig(newConfig);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    await applyConfig(await gladys.getConfig());
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Initialisierung fehlgeschlagen, prüfen Sie die Logs der Integration.',
        es: 'La inicialización ha fallado, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

// Nothing can be published while Gladys is unreachable: pause the reads, the
// next connection restarts them.
gladys.on('disconnected', () => {
  panel.stop();
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  panel.stop();
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the Honeywell Galaxy integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
