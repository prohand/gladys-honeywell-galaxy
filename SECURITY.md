# Security policy

## Supported versions

Only the latest release of the Honeywell Galaxy integration receives security fixes. Update
the integration from Gladys before reporting a problem.

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub: open the [Security tab](https://github.com/prohand/gladys-honeywell-galaxy/security)
of this repository, then **Report a vulnerability**.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords, remote codes and addresses first).

The fix ships as a new version of the integration, and the advisory is published
once users can update.

## Scope

In scope: the code of this repository and the Docker image it publishes.

The integration holds the remote code of the alarm panel and, when the user
enables it, can arm and disarm the panel: anything that leaks that code or lets
someone send an order without that consent is in scope.

Out of scope: the Honeywell Galaxy panel and its Ethernet module firmware,
Gladys Assistant itself (report to
[GladysAssistant/Gladys](https://github.com/GladysAssistant/Gladys/security)) and
the third-party services and APIs this integration talks to.
