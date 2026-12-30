# pi-center

One command, one terminal: all your local Pi tools in a single place.

A tiny native-feeling control center: a left sidebar lists every tool, and the
main area shows the selected tool's real TUI (or CLI) — unchanged, unmodified,
still fully usable standalone.

```
 pi-center            │ pi-fleet · 6 agents in tmux
 ──────────────────── │  WINDOW       DIRECTORY            STATUS ...
 ❯ 1  Fleet          │  entry:1.0    ~/Projects/Work/...  ○ idle
   2  Stats          │  entry:2.0    ~/Projects/Work/...  ○ idle
   3  Profiles       │
 ↑↓ move · Enter open · 1-3 jump · r reload · q quit
```

## Install

```sh
git clone --recurse-submodules git@github.com:Kirill-Katz/pi-center.git
ln -sf "$PWD/pi-center/bin/pi-center" ~/.local/bin/pi-center
```

Already have the repo? Just `git submodule update --init`.

To make normal `pi` launches honor the selection in the Profiles pane, follow
[the pi-profiles installation steps](tools/pi-profiles/README.md#installation),
including the managed launcher hook for existing tmux panes.

## Usage

```sh
pi-center
```

That's it — no tmux commands to remember. Inside tmux, `pi-center` opens a
normal window named `pi-center` in your **current** tmux session (with the
sidebar as the left pane and the tool in the right pane) and switches you to
it. Your other windows, status bar, and session layout stay untouched — switch
windows like you always do. Outside tmux it falls back to a standalone tmux
session.

Keys:

- **↑ / ↓** or `j` / `k` — move
- **Enter** — open / restart the selected tool
- **1 – 9** — jump directly to a tool and open it
- **r** — reload manifests and restart the current tool
- **q / Esc / Ctrl-C** — close the pi-center window (returns to your previous window)

## How tools are hosted (no TUI reimplementation)

Each tool is a normal terminal program and stays 100% standalone. pi-center
spawns it in a tmux pane (`tmux respawn-pane -k`) to the right of the sidebar
inside its own window of your current session. tmux provides the terminal
emulation, resize, keys and colors — pi-center only owns the sidebar.

## Adding a tool

1. Add it as a git submodule under `tools/`:

   ```sh
   git submodule add git@github.com:Kirill-Katz/<repo>.git tools/<name>
   ```

2. Add a `pi-tool.json` manifest at the repo root:

   ```json
   {
     "name": "fleet",
     "title": "Fleet",
     "description": "Live Pi agents running in tmux",
     "command": ["bin/pi-fleet"],
     "key": "1"
   }
   ```

   `command` is argv resolved relative to the tool directory (first element).
   Without a manifest, pi-center falls back to `tools/<name>/bin/<name>`.

Extra tools outside this repo can be listed in `~/.config/pi-center/tools.json`
(an array of the same manifest objects, with absolute or PATH command).

## Layout

```
bin/pi-center        entry point
src/main.mjs         launcher: ensure tmux session, attach
src/sidebar.mjs      the left-bar TUI
src/host.mjs         tmux plumbing (session, panes, respawn)
src/registry.mjs     tool discovery from manifests
tools/               git submodules: pi-fleet, pi-stats, pi-profiles
```

State (last opened tool) is kept in `~/.config/pi-center/state.json`.
