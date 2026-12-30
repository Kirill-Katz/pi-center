import { execFileSync, spawnSync } from "node:child_process";

export const WINDOW_NAME = "pi-center";
const FALLBACK_SESSION = "pi-center";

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

export function currentSession() {
  return tmux(["display-message", "-p", "#{session_name}"]);
}

export function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

/** Join an argv array into a single shell command string. */
export function joinCommand(argv) {
  return argv.map(shellQuote).join(" ");
}

export function sidebarCommand({ contentPane, windowId, sidebarScript }) {
  return [
    shellQuote(process.execPath),
    shellQuote(sidebarScript),
    "--content-pane",
    shellQuote(contentPane),
    "--window",
    shellQuote(windowId),
  ].join(" ");
}

export function findWindow(session) {
  try {
    const out = tmux(["list-windows", "-t", session, "-F", "#{window_id}\t#{window_name}"]);
    for (const line of out.split("\n")) {
      const [id, name] = line.split("\t");
      if (name === WINDOW_NAME) return id;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function selectWindow(windowId) {
  tmuxOk(["select-window", "-t", windowId]);
}

export function ensureTabToggle() {
  enableTabToggle();
}

/**
 * Plain Tab toggles focus between sidebar and tool inside the pi-center window.
 * Everywhere else, Tab is forwarded to the pane untouched (root-table binding
 * with a window-name condition — does NOT touch the session key-table).
 */
function enableTabToggle() {
  tmuxOk([
    "bind-key",
    "-T",
    "root",
    "Tab",
    "if-shell",
    "-F",
    "#{==:#{window_name},pi-center}",
    "select-pane -l",
    "send-keys Tab",
  ]);
  tmuxOk(["unbind-key", "-T", "prefix", "Tab"]);
}

function styleWindow(windowId) {
  // Subtle divider that visually blends with the sidebar, keep exited panes visible.
  tmuxOk(["set-option", "-w", "-t", windowId, "pane-border-style", "fg=colour238,bg=colour238"]);
  tmuxOk(["set-option", "-w", "-t", windowId, "pane-active-border-style", "fg=colour238,bg=colour238"]);
  tmuxOk(["set-option", "-w", "-t", windowId, "remain-on-exit", "on"]);
}

/** Create the pi-center window in the given session (or a new session outside tmux). */
export function createWindow({ session, sidebarScript }) {
  const args = [
    "new-window",
    "-d",
    "-P",
    "-F",
    "#{pane_id}\t#{window_id}",
    "-n",
    WINDOW_NAME,
  ];
  if (session) args.push("-t", session);
  args.push("sleep", "86400");
  const out = tmux(args);
  const [contentPane, windowId] = out.split("\t");

  // Left sidebar pane.
  tmux([
    "split-window",
    "-h",
    "-b",
    "-t",
    contentPane,
    "-l",
    "30",
    "-P",
    "-F",
    "#{pane_id}",
    sidebarCommand({ contentPane, windowId, sidebarScript }),
  ]);
  styleWindow(windowId);
  enableTabToggle();
  return { contentPane, windowId };
}

/** Outside tmux: spin up a standalone session holding the center window, then attach. */
export function createFallbackSession({ sidebarScript }) {
  const created = tmux([
    "new-session",
    "-d",
    "-s",
    FALLBACK_SESSION,
    "-n",
    WINDOW_NAME,
    "-P",
    "-F",
    "#{pane_id}\t#{window_id}",
    "-x",
    "220",
    "-y",
    "50",
    "sleep",
    "86400",
  ]);
  const [contentPane, windowId] = created.split("\t");
  tmux([
    "split-window",
    "-h",
    "-b",
    "-t",
    contentPane,
    "-l",
    "30",
    "-P",
    "-F",
    "#{pane_id}",
    sidebarCommand({ contentPane, windowId, sidebarScript }),
  ]);
  styleWindow(windowId);
  enableTabToggle();
  return { contentPane, windowId };
}

export function attachSession(session = FALLBACK_SESSION) {
  spawnSync("tmux", ["attach-session", "-t", session], { stdio: "inherit" });
}

export function paneDead(paneId) {
  try {
    return tmux(["display-message", "-p", "-t", paneId, "#{pane_dead}"]) === "1";
  } catch {
    return false;
  }
}

export function respawnTool(paneId, command) {
  // Keep the pane alive after the tool exits so tmux never shows "Pane is dead"
  // (and one-shot tools like pi-stats leave their output readable on screen).
  tmuxOk(["respawn-pane", "-k", "-t", paneId, `${joinCommand(command)}; exec sleep 86400`]);
}

export function paneActive(paneId) {
  try {
    return tmux(["display-message", "-p", "-t", paneId, "#{pane_active}"]) === "1";
  } catch {
    return false;
  }
}

export function selectPane(paneId) {
  tmuxOk(["select-pane", "-t", paneId]);
}

export function killWindow(windowId) {
  tmuxOk(["kill-window", "-t", windowId]);
}
