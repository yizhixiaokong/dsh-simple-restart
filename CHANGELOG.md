# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.2] — 2026-12-28

### Changed

- Support window moved to DSH 0.4: `engines.dsh` is now
  `>=0.4.0-rc.1 <0.5.0`, with the same range on the
  `@deepseek-ai/dsh-client-locale`, `@deepseek-ai/dsh-client-ui-settings` and
  `@deepseek-ai/dsh-host-webserver` peers (cordis peer `>=4.3.0 <5`).
- `@deepseek-ai/schemastery` `~3.20.0` → `~3.21.0`, matching the schemastery
  the 0.4 runtime ships.
- The client injects the renamed timer service: `timer` → `std:timer`.

### Verified

- Booted from the published package against a web profile that links this
  checkout: 0.4.0-rc.1 — the route answers and the client bundle is in the boot
  graph. 0.3.0-rc.5 skips the bundle during boot and starts normally.

## [0.2.1] — 2026-12-15

### Changed

- `engines.dsh` is now `>=0.2.0-rc.1 <0.4.0`, and the three `@deepseek-ai/dsh*`
  peers carry the same window. The `dsh.compatibility` block is gone — no DSH
  release reads it, so it only ever misled the plugin market's check.
- `@deepseek-ai/schemastery` `~3.19.0` → `~3.20.0`, matching the schemastery
  the 0.3 runtime ships; the smoke suite and a real boot both validate the
  config schema on it.
- Both halves are wrapped: an incompatible runtime leaves the row inert with
  one warning instead of recording an activation failure.
- Re-registering the seats no longer drops every surface when one seat throws;
  the failure is warned and the remaining surfaces stay mounted.

### Verified

- Booted from published packages against a web profile that links this
  checkout: 0.2.0-rc.1, 0.2.1-rc.5, 0.2.2-rc.5, 0.2.3-alpha.4, 0.3.0-rc.1 and
  0.3.0-rc.2 — the route answers and the client bundle is in the boot graph on
  each. 0.1.7-rc.2 skips the bundle during boot and starts normally.

## [0.2.0] — 2026-11-23

### Added

- A sidebar panel entry (id `dsh-simple-restart`) that opens a full restart
  panel with the host pid, port and supervisor, plus the same two-step restart.
- A `placement` config key (`both` | `sidebar` | `settings`), read by the
  client from a new read-only `GET /dsh-simple-restart/api/info` route.
- Typed `Config` export (schemastery) so the host loader validates the row's
  config on activation.
- Plugin-manager metadata: `locale/en.json` + `locale/zh.json` (`meta.title`,
  `meta.description`), `icon.svg`, and `docs/DETAIL.md`, exported through
  `./locale/*.json` and `./icon`.
- `immediately: true` on the client manifest row.
- A Configuration section on the plugin's detail page (`plugins.bundle.config`,
  keyed by the bundle name) and on the row's Configure page
  (`plugins.row.config`, keyed `dsh-simple-restart#simple-restart`). Both render
  the same form, which reads and writes the effective placement through
  `GET`/`POST /dsh-simple-restart/api/config`.
- Placement values picked in the Plugin Manager are persisted to
  `~/.dsh/simple-restart/settings.json` and override the row's YAML config.

### Changed

- Targets DSH 0.2.x only: `engines.dsh` is now `>=0.2.0-rc.1 <0.3.0`, the
  client manifest lists the locale package, and the host half depends on
  `@deepseek-ai/schemastery` for its `Config` schema. The 0.1.5 compatibility
  line is gone.
- Client text is localized through `ctx.locale` (English and Chinese) instead of
  hard-coded strings.
- The client half now injects `slots`, `locale` and `timer`.
- The `cordis` peer range is `>=4.0.4 <5` so a plain `npm install` resolves one
  cordis version; CI installs the runtime dependency before the smoke test.

### Removed

- Support for DSH 0.1.5 and earlier.

## [0.1.2] — 2026-11-10

### Added

- A supervised host can now be restarted when its unit starts the process again
  on any exit (`Restart=always`). The row answers `202` with
  `mode: "self-exit"`, waits `selfExitDelayMs` (1500ms) and signals itself; the
  unit starts the replacement. Nothing is spawned detached, so
  `KillMode=control-group` — the reason a supervised host used to be refused
  outright — has nothing to kill, and no privileges are involved.
- `selfExitDelayMs` config key.
- `owningUnitFrom()`, `planRestart()` and `preventsSignalRestart()`, exported so
  the decision table is covered offline in `scripts/smoke.mjs`.

### Changed

- "systemd detected" is no longer a flat refusal: the route reads the owning
  unit's `Restart=` policy and refuses only where that policy does not cover a
  clean exit (which is what a signal produces). The self-exit is taken only when
  this process is the unit's `MainPID` — the process systemd restarts — and
  `RestartPreventExitStatus=` does not list `SIGTERM`, since that property
  overrides `Restart=`. `allowRestart: true` still forces the detached-helper
  path, `false` still refuses, and the `202` body now carries `mode` (plus
  `unit` and `signalMs` on the self-exit path).
- The settings row reports a self-exit by its unit and delay, instead of showing
  the helper fields, which a self-exit does not have.

## [0.1.1] — 2026-09-28

### Changed

- The host requirement is now declared where the plugin market reads it:
  `engines.dsh: ">=0.1.5-rc.1"` plus `@deepseek-ai/dsh*` peers for the packages
  this plugin uses (`dsh-client-ui-settings`, which its card seats into, and
  `dsh-host-webserver`, which serves its route). The market's compatibility
  popover lists one line per declaration, so the entry now shows the concrete
  requirement instead of "undeclared".

## [0.1.0] — 2026-09-15

### Added

- One row in **Settings → General** that restarts `dsh web`, with a two-step
  confirm (armed for 5s) and an inline result that reports the host pid stepping
  aside, the helper's pid and the diagnostics path.
- `POST /dsh-simple-restart/api/restart`, owned by this package: no dependency on
  another plugin's route.
- A detached `node -e` helper that waits for the listening port to become free
  (probing by connect, never by bind), starts the replacement with the original
  invocation, and watches for up to 20s that it bound the port.
- Diagnostics written after the handoff to
  `$TMPDIR/dsh-simple-restart-<timestamp>.err.log`, because the process that would
  otherwise report a failure is the one that just exited.
- Guard rails before anything is spawned: POST only, loopback peer only, no
  forwarding headers, `Origin` must match `Host`, no debugger, and a refusal
  under a detected systemd supervisor unless `allowRestart: true`.

### Notes

- Shipped as `dsh-simple-restart`. It was developed under the working name
  `dsh-restart-button`, which is already published on npm by another project and
  used by several other repositories; the package name, the client bundle id,
  the settings-row key, the diagnostics prefix and the route
  (`/dsh-simple-restart/api/restart`) were all renamed before the first release.
  The route matters beyond naming: other restart plugins register
  `/dsh-restart/...`, and two plugins cannot own the same route.
- Shipped as a real package rather than a dynamic plugin: a dynamic plugin is
  unloaded by the very restart it triggers, and it has no way to spawn a
  detached process.
- The supervisor check requires two signals (`INVOCATION_ID`/`JOURNAL_STREAM`
  *and* a parent that is the manager) so that an ordinary terminal, which
  inherits the journal variables, is not misread as systemd.

[0.1.0]: https://github.com/yizhixiaokong/dsh-simple-restart/releases/tag/v0.1.0
