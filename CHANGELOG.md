# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-11

### Added

- First version of the Honeywell Galaxy integration, created from the Gladys JavaScript template.
- Local connection to Galaxy Dimension panels through the Ethernet module (SIA level 4, TCP port 10005, remote code), read at a configurable interval.
- One device per configured group (arming mode, alarm) and per zone (motion, opening, smoke or leak detection, tamper, raw state), with a local / unreachable transport badge.
- Arming, part arming and disarming from Gladys, off until enabled in the configuration.
- Scene triggers: alarm triggered, arming mode changed, panel connection changed.
- Scene actions: arm or disarm (one group or all, reset, abort), omit a zone, read the panel.
- Dashboard widget: armed groups, alarms, open zones, per-group state and arming buttons.
- "Test the connection" button in the configuration screen.
- Manifest texts and documentation in English, French, German and Spanish; cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The template examples: demo devices, Open-Meteo weather driver and their manifest entries.

[Unreleased]: https://github.com/prohand/gladys-honeywell-galaxy/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-honeywell-galaxy/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-honeywell-galaxy/releases/tag/v1.1.0
