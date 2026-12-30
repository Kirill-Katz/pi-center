import { execFileSync, spawnSync } from "node:child_process";

export const SESSION = "pi-center";
export const WINDOW = "center";

export function tmux(args) {
  return execFileSync("tmux", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

export function tmuxOk(args) {
  try {
    tmux(args);
    return true;
  } catch {
    return false;
  }
}

export function inTmux() {
  return Boolean(process.env.TMUX);
}

export function sessionExists() {
  return tmuxOk(["has-session", "-t", SESSION]);
}

export function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

/** Join an argv array into a single shell command string. */
export function joinCommand(argv) {
  return argv.map(shellQuote).join(" ");
}

export function sidebarCommand({ contentPane, sidebarScript }) {
  return [
    shellQuote(process.execPath),
    shellQuote(sidebarScript),
    "--content-pane",
    shellQuote(contentPane),
  ].join(" ");
}

/** Create the pi-center tmux session: content pane + left sidebar pane. */
export function createSession({ sidebarScript }) {
  // Placeholder content process; the sidebar immediately respawns it with a tool.
  const contentPane = tmux([
    "new-session",
    "-d",
    "-s",
    SESSION,
    "-n",
    WINDOW,
    "-P",
    "-F",
    "#{pane_id}",
    "-x",
    "220",
    "-y",
    "50",
    "sleep",
    "86400",
  ]);

  const sidebarPane = tmux([
    "split-window",
    "-h",
    "-b",
    "-t",
    `${SESSION}:${WINDOW}`,
    "-l",
    "30",
    "-P",
    "-F",
    "#{pane_id}",
    sidebarCommand({ contentPane, sidebarScript }),
  ]);

  // Chrome-free look: no status bar, subtle border, keep exited panes visible.
  tmuxOk(["set-option", "-t", SESSION, "status", "off"]);
  tmuxOk(["set-option", "-w", "-t", `${SESSION}:${WINDOW}`, "pane-border-style", "fg=colour238,bg=colour238"]);
  tmuxOk(["set-option", "-w", "-t", `${SESSION}:${WINDOW}`, "pane-active-border-style", "fg=colour238,bg=colour238"]);
  tmuxOk(["set-option", "-w", "-t", `${SESSION}:${WINDOW}`, "remain-on-exit", "on"]);
  tmuxOk(["select-pane", "-t", sidebarPane]);

  return { contentPane, sidebarPane };
}

/** Focus the pi-center session (attach from outside tmux, switch inside tmux). */
export function attach() {
  if (inTmux()) {
    tmuxOk(["switch-client", "-t", SESSION]);
    return;
  }
  spawnSync("tmux", ["attach-session", "-t", SESSION], { stdio: "inherit" });
}

export function paneDead(paneId) {
  try {
    return tmux(["display-message", "-p", "-t", paneId, "#{pane_dead}"]) === "1";
  } catch {
    return false;
  }
}

export function respawnTool(paneId, command) {
  tmuxOk(["respawn-pane", "-k", "-t", paneId, joinCommand(command)]);
}

export function killSession() {
  tmuxOk(["kill-session", "-t", SESSION]);
}
