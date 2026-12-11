# Honeywell Galaxy

Honeywell Galaxy Dimension alarm panels in Gladys, over the local network: arming mode and alarm of each group, zone states, arming and disarming, scene triggers and actions, dashboard widget.

_Centrales d'alarme Honeywell Galaxy Dimension dans Gladys, en local._

The integration talks to the panel's Ethernet module in SIA level 4 (TCP port 10005, "remote" user code), like the Home Assistant Galaxy integrations it is modelled on.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-honeywell-galaxy/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Honeywell Galaxy** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-honeywell-galaxy · Open in a codespace: https://codespaces.new/prohand/gladys-honeywell-galaxy

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-honeywell-galaxy:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
