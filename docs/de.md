# Honeywell Galaxy

Steuern und überwachen Sie eine **Honeywell Galaxy Dimension** Alarmzentrale (GD-48, GD-96, GD-264, GD-520) aus Gladys, lokal über ihr Ethernet-Modul: Zustand jeder Gruppe, Alarme, Zonenzustände, Scharf- und Unscharfschalten.

## Voraussetzungen

- Eine Galaxy-Zentrale mit **Ethernet-Modul** (E080) in Ihrem Netzwerk, mit fester IP-Adresse.
- In der Programmierung der Zentrale (durch Ihren Errichter oder mit der RSS-Software):
  - Format **SIA-Level 4** (das einzige Level, das Befehle annimmt);
  - **Verschlüsselung aus** am Ethernet-Modul;
  - ein Benutzer vom Typ **„Fernzugriff“** (remote) mit 6-stelligem Code;
  - falls nötig, die IP-Adresse von Gladys für den SIA-Zugang freigeben.
- Gladys verbindet sich über **TCP-Port 10005** mit dem Modul: auf der Gladys-Seite muss nichts geöffnet werden.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Honeywell Galaxy** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Im Reiter **Konfiguration** der Integration:

| Feld                     | Zweck                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| Moduladresse             | IP-Adresse des Ethernet-Moduls, z. B. `192.168.1.50`.                                                     |
| Steuerport               | `10005`, sofern nicht geändert.                                                                           |
| Fernzugriffscode         | 6-stelliger Code des Fernzugriff-Benutzers.                                                               |
| Kundennummer             | Kundennummer der Zentrale. Sie identifiziert die Geräte in Gladys: später nicht mehr ändern.              |
| Gruppen                  | Anzuzeigende Gruppen: `1=Haus, 2=Garage` oder `A1, A2` (1 bis 32, A1 bis D8).                             |
| Zonen                    | Anzuzeigende Zonen: `1001=Haustür:door, 1002=Flur`. Arten: `motion`, `door`, `smoke`, `leak`.             |
| Schalten erlauben        | Standardmäßig aus: Gladys liest die Zentrale nur. Einschalten, um aus Gladys scharf/unscharf zu schalten. |
| Aktualisierungsintervall | Wie oft die Zentrale gelesen wird (standardmäßig 10 s).                                                   |

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Meldung zeigt, wie viele Gruppen scharf sind, oder warum es fehlschlug (Modul nicht erreichbar, Code abgelehnt…).

Öffnen Sie dann **Erkennung**, um die Gruppen und Zonen hinzuzufügen.

## Geräte

- **Gruppe**: _Schaltzustand_ (Unscharf, Scharf, Teilscharf), aus Gladys änderbar, wenn die Steuerung erlaubt ist, und _Alarm_ (1 während eines Alarms).
- **Zone**: die Erkennung (Bewegung, Öffnung, Rauch oder Wasser je nach angegebener Art; eine Öffnung meldet 1, wenn sie geschlossen ist), die _Sabotage_ und der _Rohzustand_ der Zone (`closed`, `open`, `masked`, `fault`…).

Jedes Gerät trägt ein Abzeichen „lokal“ oder „nicht erreichbar“, wenn die Zentrale nicht mehr antwortet.

## Szenen und Dashboards

**Auslöser**

- _Galaxy-Alarm ausgelöst_: Eine Gruppe geht in Alarm (Filter: die Gruppe; Variablen: Gruppennummer und -name).
- _Galaxy-Schaltzustand geändert_: Eine Gruppe wird scharf, teilscharf oder unscharf geschaltet, am Bedienteil, per Chip oder aus Gladys (Filter: Gruppe, neuer Zustand; Variablen: neuer Zustand, vorheriger Zustand, Gruppe).
- _Verbindung zur Galaxy-Zentrale geändert_: Die Zentrale antwortet nicht mehr oder wieder (Variablen: Status, Grund).

**Aktionen** (die Steuerung muss in der Konfiguration erlaubt sein)

- _Galaxy scharf/unscharf schalten_: scharf, teilscharf, zwangsscharf, unscharf, Alarm rücksetzen oder Scharfschaltung abbrechen, für eine oder alle Gruppen. Ausgabe: _von der Zentrale angenommen_.
- _Galaxy-Zone sperren_: sperrt eine Zone für die nächste Scharfschaltung oder hebt die Sperre auf.
- _Galaxy-Zentrale lesen_: liest die Zentrale sofort und gibt den nächsten Aktionen die Anzahl scharfer Gruppen, Gruppen im Alarm und offener Zonen.

**Widget** _Galaxy-Alarm_: Zähler (scharfe Gruppen, Alarme, offene Zonen), der Zustand jeder Gruppe und der Verbindung und, wenn die Steuerung erlaubt ist, die Tasten **Alles scharf**, **Alles teilscharf**, **Alles unscharf** und **Alarme rücksetzen** (mit Bestätigung).

## Sicherheit

Der Fernzugriffscode bleibt in der Gladys-Konfiguration und erscheint nie in den Logs. Solange die Steuerung nicht erlaubt ist, liest die Integration die Zentrale nur. Einmal erlaubt, kann jeder Gladys-Benutzer scharf- oder unscharfschalten: nur in einer vertrauenswürdigen Umgebung aktivieren.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-honeywell-galaxy/issues).
