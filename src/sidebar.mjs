import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

import { loadTools } from "./registry.mjs";
import { killWindow, paneActive, respawnTool, selectPane } from "./host.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STATE_FILE = path.join(os.homedir(), ".config", "pi-center", "state.json");

const C = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  reverse: "\x1b[7m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  grey: "\x1b[38;5;245m",
  greenBg: "\x1b[42m",
  blackFg: "\x1b[30m",
  black: "\x1b[0m",
};

function wrap(text, width) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  for (const word of words) {
    if (!cur) cur = word;
    else if ((cur + " " + word).length <= width) cur += " " + word;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--content-pane") out.contentPane = argv[++i];
    else if (argv[i] === "--sidebar") out.sidebar = true;
    else if (argv[i] === "--window") out.windowId = argv[++i];
  }
  return out;
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return {};
  }
}

function saveState(patch) {
  try {
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify({ ...loadState(), ...patch }, null, 2) + "\n");
  } catch {
    /* non-fatal */
  }
}

export function runSidebar(argv) {
  const { contentPane, windowId } = parseArgs(argv);
  if (!contentPane) {
    process.stderr.write("pi-center sidebar: missing --content-pane\n");
    process.exit(1);
  }

  const out = process.stdout;
  const inp = process.stdin;

  let tools = loadTools(ROOT);
  let cursor = 0;
  let status = "";
  let statusColor = C.dim;
  let sidebarActive = true;

  const saved = loadState();
  if (saved.lastTool) {
    const i = tools.findIndex((t) => t.name === saved.lastTool);
    if (i >= 0) cursor = i;
  }

  const enterAlt = () => out.write("\x1b[?1049h\x1b[?25l");
  const leaveAlt = () => out.write("\x1b[?1049l\x1b[?25h");


  function draw() {
    const cols = out.columns || 80;
    const rows = out.rows || 24;
    const width = Math.max(18, Math.min(cols, 40));
    const inner = width - 2;

    const current = tools[cursor];
    const activeLabel = sidebarActive ? "Menu" : current ? current.title : "tool";
    const inactiveLabel = sidebarActive ? (current ? current.title : "tool") : "Menu";

    const lines = [];
    lines.push(`${C.dim} pi-center${C.reset}`);
    lines.push(
      ` ${C.greenBg}${C.blackFg}${C.bold} ${activeLabel} ${C.reset} ${C.dim}${inactiveLabel}${C.reset}`,
    );
    lines.push(`${C.dim} ${"─".repeat(Math.max(0, inner))}${C.reset}`);
    if (tools.length === 0) {
      lines.push(`${C.dim} no tools found in tools/${C.reset}`);
    }
    tools.forEach((t, i) => {
      const selected = i === cursor;
      const label = `${i + 1}  ${t.title}`;
      const lineText = label.length > inner ? label.slice(0, inner) : label;
      if (selected && sidebarActive)
        lines.push(`${C.greenBg}${C.blackFg}${C.bold} ❯ ${lineText.padEnd(Math.max(0, inner - 2))}${C.reset}`);
      else if (selected) lines.push(`${C.bold}${C.dim} ❯ ${lineText.padEnd(Math.max(0, inner - 2))}${C.reset}`);
      else lines.push(`   ${lineText}`);
      if (t.description && selected) {
        const wrapped = wrap(t.description, Math.max(8, inner - 5));
        for (const part of wrapped) lines.push(`${C.dim}   ${part}${C.reset}`);
      }
    });

    // footer pinned to the bottom
    const footer = sidebarActive
      ? `${C.dim}↑↓ move · Enter open · Tab tool · 1-${tools.length || 1} jump · r reload · q quit${C.reset}`
      : `${C.dim}Tab to return to menu${C.reset}`;
    while (lines.length < rows - 2) lines.push("");
    if (status) lines.push(`${statusColor}${status}${C.reset}`);
    else lines.push("");
    lines.push(footer.length > cols ? `${C.dim}↑↓ Enter Tab q${C.reset}` : footer);

    out.write("\x1b[H" + "\x1b[2J" + lines.slice(0, rows).join("\n"));
  }

  function launch(index, { moveCursor = true } = {}) {
    const t = tools[index];
    if (!t) return;
    if (moveCursor) cursor = index;
    respawnTool(contentPane, t.command);
    saveState({ lastTool: t.name });
    status = `${C.green}${t.title}${C.reset}`;
    statusColor = C.dim;
    draw();
  }

  readline.emitKeypressEvents(inp);
  if (inp.isTTY) inp.setRawMode(true);
  inp.resume();

  inp.on("keypress", (str, key) => {
    if (!key) return;
    if (key.ctrl && key.name === "c") return quit();
    if (str === "q" || key.name === "escape") return quit();
    if (key.name === "up" || str === "k") {
      if (!tools.length) return;
      cursor = (cursor - 1 + tools.length) % tools.length;
      draw();
    } else if (key.name === "down" || str === "j") {
      if (!tools.length) return;
      cursor = (cursor + 1) % tools.length;
      draw();
    } else if (key.name === "tab") {
      selectPane(contentPane);

    } else if (key.name === "return" || key.name === "enter") {
      launch(cursor);
      selectPane(contentPane);
    } else if (str === "r") {
      tools = loadTools(ROOT);
      if (cursor >= tools.length) cursor = 0;
      launch(cursor);
    } else if (str && /^[1-9]$/.test(str)) {
      const i = tools.findIndex((t) => t.key === str);
      if (i >= 0) launch(i);
    }
  });

  const onResize = () => draw();

  const focusTimer = setInterval(() => {
    const nowActive = !paneActive(contentPane);
    if (nowActive !== sidebarActive) {
      sidebarActive = nowActive;
      draw();
    }
  }, 400);
  focusTimer.unref();
  out.on("resize", onResize);

  function quit() {
    out.off("resize", onResize);
    leaveAlt();
    if (inp.isTTY) inp.setRawMode(false);
    inp.pause();
    if (windowId) killWindow(windowId);
    process.exit(0);
  }

  process.on("exit", () => {
    try {
      leaveAlt();
    } catch {
      /* ignore */
    }
  });

  enterAlt();
  draw();
  if (tools.length) launch(cursor);
}

// allow `node sidebar.mjs --sidebar --content-pane %1`
const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) runSidebar(process.argv.slice(2));
