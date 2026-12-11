# Honeywell Galaxy

Control and monitor a **Honeywell Galaxy Dimension** alarm panel (GD-48, GD-96, GD-264, GD-520) from Gladys, locally, through its Ethernet module: mode of each group, alarms, zone states, arming and disarming.

## Requirements

- A Galaxy panel with an **Ethernet module** (E080) on your network, with a fixed IP address.
- In the panel programming (by your installer or with the RSS software):
  - **SIA level 4** format (the only level that accepts commands);
  - **encryption off** on the Ethernet module;
  - a **"remote"** user with a 6-digit code;
  - if needed, the IP address of Gladys allowed for the SIA access.
- Gladys connects to the module on **TCP port 10005**: nothing to open on the Gladys side.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Honeywell Galaxy** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

In the **Configuration** tab of the integration:

| Field            | Purpose                                                                                         |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| Module address   | IP address of the Ethernet module, e.g. `192.168.1.50`.                                         |
| Control port     | `10005` unless changed.                                                                         |
| Remote code      | 6-digit code of the "remote" user.                                                              |
| Account number   | Client code of the panel. It identifies the devices in Gladys: do not change it afterwards.     |
| Groups           | The groups to show: `1=House, 2=Garage` or `A1, A2` (1 to 32, A1 to D8).                        |
| Zones            | The zones to show: `1001=Front door:door, 1002=Hall`. Kinds: `motion`, `door`, `smoke`, `leak`. |
| Allow arming     | Off by default: Gladys only reads the panel. Turn it on to arm and disarm from Gladys.          |
| Refresh interval | How often the panel is read (10 s by default).                                                  |

Save, then click **Test the connection**: the message tells how many groups are armed, or why it failed (module unreachable, code refused…).

Then open **Discovery** to add the groups and zones.

## Devices

- **Group**: _Arming mode_ (Disarmed, Armed, Part armed), editable from Gladys when the control is allowed, and _Alarm_ (1 during an alarm).
- **Zone**: the detection (motion, opening, smoke or leak depending on the declared kind; an opening reads 1 when closed), the _tamper_ and the _raw state_ of the zone (`closed`, `open`, `masked`, `fault`…).

Every device carries a "local" badge, or "unreachable" when the panel stops answering.

## Scenes and dashboards

**Triggers**

- _Galaxy alarm triggered_: a group goes into alarm (filter: the group; variables: group number and name).
- _Galaxy arming mode changed_: a group is armed, part armed or disarmed, from a keypad, a tag or Gladys (filters: group, new mode; variables: new mode, previous mode, group).
- _Galaxy panel connection changed_: the panel stops answering, or answers again (variables: status, reason).

**Actions** (the control must be allowed in the configuration)

- _Arm or disarm the Galaxy_: arm, part arm, force arm, disarm, reset the alarm or abort arming, on one group or all of them. Output: _accepted by the panel_.
- _Omit a Galaxy zone_: omit (bypass) a zone for the next arming, or reinstate it.
- _Read the Galaxy panel_: read the panel now and give the next actions the number of armed groups, groups in alarm and open zones.

**Widget** _Galaxy alarm_: counters (armed groups, alarms, open zones), the state of each group and of the connection and, when the control is allowed, the **Arm all**, **Part arm all**, **Disarm all** and **Reset alarms** buttons (with a confirmation).

## Security

The remote code stays in the Gladys configuration and never appears in the logs. As long as the control is not allowed, the integration only reads the panel. Once allowed, every Gladys user can arm or disarm: keep it for a trusted installation.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-honeywell-galaxy/issues).
