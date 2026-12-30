import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadTools } from "./registry.mjs";
import {
  attachSession,
  createFallbackSession,
  createWindow,
  currentSession,
  ensureTabToggle,
  findWindow,
  inTmux,
  selectWindow,
} from "./host.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SIDEBAR = path.join(ROOT, "src", "sidebar.mjs");

const argv = process.argv.slice(2);

if (argv.includes("--sidebar")) {
  const { runSidebar } = await import("./sidebar.mjs");
  runSidebar(argv);
} else {
  const tools = loadTools(ROOT);
  if (tools.length === 0) {
    console.error("pi-center: no tools found under tools/ (run: git submodule update --init)");
    process.exit(1);
  }

  const detached = argv.includes("--detached");

  if (inTmux()) {
    // Open as a normal window in the current tmux session (no separate session).
    const session = currentSession();
    ensureTabToggle();
    let win = findWindow(session);
    if (!win) win = createWindow({ session, sidebarScript: SIDEBAR }).windowId;
    if (!detached) selectWindow(win);
  } else {
    // Not inside tmux: fall back to a standalone tmux session.
    createFallbackSession({ sidebarScript: SIDEBAR });
    if (!detached) attachSession();
  }
}
