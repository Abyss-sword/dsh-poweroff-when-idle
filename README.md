# Auto shutdown (DSH plugin, v1.2)

**[English](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.md) | [日本語](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.ja.md) | [한국어](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.ko.md) | [简体中文](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.zh.md)**

A DSH plugin that runs a Windows shutdown at the moment **every** DSH session goes idle,
so an unattended job can power the machine off when it finishes instead of sitting there
until morning.

It is not a countdown the model has to remember: the plugin watches the Host's own agent
lifecycle, so a follow-up turn, a subagent, a workflow, or a background job all postpone
the shutdown without anyone having to say so.

## Install

From the DSH plugin market's Discover page (see [the index section](#self-hosted-plugin-market-index)
to point your market at this repository), or through **Plugins → Add plugin** with a local
directory:

```powershell
git clone https://github.com/Abyss-sword/dsh-poweroff-when-idle.git
```

The bundle inserts one Host plugin; no configuration is needed. Remove the bundle through
Plugin Manager to uninstall.

## Usage

| Action | Command | Tool |
| --- | --- | --- |
| Arm | `/poweroff` | `poweroff_when_idle` |
| Inspect | `/poweroff-status` | `poweroff_control` (`status`) |
| Cancel | `/poweroff-cancel` | `poweroff_control` (`cancel`) |

You can also just say "power off when everything is done" — the agent calls
`poweroff_when_idle` for you.

The same controls are in the sidebar: open **Power off when idle**, choose the mode, the quiet
period, and the countdown, then press **Arm**. The panel and the commands drive one state
machine, so either surface shows what the other did.
Settings also gains a **Remote connection** page: the desktop build hides the official one, so it fetches the owner login link for signing another browser in.

```text
/poweroff                # default: 90 s of quiet, then a 60 s countdown
/poweroff force          # countdown that also force-closes blocking programs (/f)
/poweroff immediate      # shut down now, no cancel window
/poweroff 300            # custom countdown in seconds
/poweroff grace=300      # custom quiet period (seconds) before the countdown starts
/poweroff --dry-run      # log the exact command line instead of running it
/poweroff --ignore-jobs  # do not wait for background jobs
/poweroff at 23:30      # shut down at a local wall-clock time (tomorrow if it already passed)
```

Tool parameters mirror the flags: `mode`, `grace_seconds`, `countdown_seconds`,
`expires_minutes`, `dry_run`, `ignore_background_jobs`.

Nothing is armed at load time. Without `/poweroff` or a tool call the plugin never shuts
the machine down.

## How it decides that everything is done

- **`agent/status`** carries every live agent's `idle` ⇄ `running` transition. The plugin
  keeps a set of running session ids and starts the quiet period only when the set empties.
- **Subagents and workflows** (`subagent/*`, `workflow/*`) touch the same clock, so work
  that outlives its parent's turn still postpones the shutdown.
- **Background jobs** (`run_in_background`) are read from the Host's `jobs` registry. Only
  owner-bound jobs count, because unowned entries come from unscoped maintenance work that
  no session is waiting on. `/poweroff-status` names whatever is blocking.
- **A tool call counts its own turn**: a session whose turn was already running when the
  plugin loaded is still counted, so arming mid-turn cannot shut the machine down under you.
- **Any activity cancels a pending countdown.** If a session starts running while
  `shutdown.exe /s` is already scheduled — even while that spawn is still in flight — the
  plugin runs `shutdown.exe /a` and waits for the next quiet period. It stays armed.

When the quiet period elapses with nothing running, the plugin spawns
`C:\Windows\System32\shutdown.exe /s /t <n>`. The countdown then belongs to Windows, so it
survives this process exiting.

## Safety

- **Default off.** An arming that never fires expires after 12 hours (`expires_minutes`),
  so a forgotten `/poweroff` cannot power the machine off the next afternoon.
- **Two-stage.** The quiet period (`grace_seconds`, default 90) comes first; only then does
  Windows start its own countdown (default 60), which you can still see and cancel.
- **`countdown` does not force.** A program with unsaved work can stall it; Windows keeps
  the prompt on screen rather than closing it. `force` adds `/f`, and `immediate` skips the
  window entirely — both can lose unsaved work in other programs.
- **Cancel means cancel.** `/poweroff-cancel` aborts the pending countdown and disarms.
  Replying in the chat only postpones the shutdown; it does not cancel it.
- **Windows only.** On other platforms the plugin answers with a clear message instead of
  arming a shutdown that cannot run.

## Verify it works

Arm a long, cancellable countdown and watch the state:

```text
/poweroff 300
/poweroff-status     # shows the quiet period, then the scheduled countdown
/poweroff-cancel     # aborts the countdown; the machine stays on
```

For a full end-to-end check without risking a shutdown, use `--dry-run`: it logs the exact
`shutdown.exe` command line and never runs it. Host logs go to the DSH desktop log file;
every arming, quiet period, abort, and failure is logged with the `[poweroff-when-idle]`
prefix.

## Self-hosted plugin-market index

The repository ships a format-1 market index at [market/index.json](market/index.json)
(the icon is embedded as a data URL, so nothing else needs hosting). Add it to your DSH
plugin market's index list to install from the Discover page:

```yaml
- id: plugin-market
  name: "@deepseek-ai/dsh-plugin-market"
  config:
    indexes:
      - https://cdn.jsdelivr.net/gh/Abyss-sword/dsh-poweroff-when-idle@main/market/index.json
```

`raw.githubusercontent.com` works too; jsDelivr is the mirror. The index pins a git commit —
after publishing a new version, run `node scripts/gen-market-index.mjs` and commit the
update (`scripts/validate-market-index.mjs` validates it against the official format-1
rules).

## Compatibility and disclaimer

- Built and verified against DSH `0.2.3-alpha.2`. It depends on Host events (`agent/status`,
  `agent/disposed`, `subagent/*`, `workflow/*`) and on the `jobs` registry; a future DSH
  release may change them.
- The plugin only ever runs `shutdown.exe` with `/s`, `/f`, `/t`, `/c`, and `/a`; it never
  touches other system settings.
- Verified on Windows 11: unit tests cover the state machine, and the scheduling, abort, and
  argument quoting paths were exercised against the real `shutdown.exe`.

## License

[MIT](LICENSE) © 2026 Abyss-sword
