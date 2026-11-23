# dsh-simple-restart

Restart the running `dsh web` host without leaving the page. The plugin owns
one guarded Host route and mounts two optional client surfaces over it: a row
in **Settings → General**, and a **sidebar panel** entry that opens a full
restart panel. Which surfaces exist is the plugin row's `placement` config,
overridden by whatever the Plugin Manager's Configuration form saved to
`~/.dsh/simple-restart/settings.json`; a pick there applies at once and the
surfaces re-register without a reload.

## Why a helper at all

A process cannot replace itself. It can stop, and something else has to start
the successor **after** the listening port is free — starting earlier dies with
`EADDRINUSE`. The Host therefore spawns a detached helper, hands it the exact
boot invocation, and then terminates itself. The helper polls the port, starts
the replacement, verifies that it came up, and writes a diagnosis if it did not
(the process that would otherwise log the failure is the one that just exited).

## Configuration

| key | type | default | meaning |
| --- | --- | --- | --- |
| `placement` | `"both" \| "sidebar" \| "settings"` | `"both"` | Which client surfaces to mount. |
| `allowRestart` | boolean | unset | Force the detached-helper restart even where the supervisor would not restart this process. `false` always refuses. |
| `selfExitDelayMs` | number | `1500` | Delay before a self-exit signals the Host, in milliseconds. |

Config is validated by the Host loader through this package's `Config` export;
an unknown `placement` value falls back to `both` at the client.

## HTTP API

All routes are loopback-only and refuse forwarded requests. The config and
restart routes also require a same-origin `Origin` header.

| route | method | answer |
| --- | --- | --- |
| `/dsh-simple-restart/api/info` | `GET` | `200 { ok, version, pid, port, supervisor, allowRestart, placement, selfExitDelayMs }` |
| `/dsh-simple-restart/api/config` | `GET`/`POST` | `200 { ok, placement }`; `400` rejected value |
| `/dsh-simple-restart/api/restart` | `POST` | `202 { ok, mode: "helper" \| "self-exit", ... }`, `403` refused, `405` wrong method, `409` already scheduled |

## Surfaces

- **Settings row**: two-step confirmation, then the outcome text (helper pid and
  log path, or the unit and delay for a self-exit).
- **Sidebar panel**: the same two-step restart plus the Host's pid, port, and
  supervisor, read from the info route when the panel opens, and the same
  placement segments as the Plugin Manager page, applied on the spot.

Set `placement: "settings"` or `"sidebar"` to keep only one of them. The
settings row remains the default surface because it is where a restart is
usually looked for.
