import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadTools } from "./registry.mjs";
import { attach, createSession, inTmux, sessionExists, SESSION } from "./host.mjs";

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

  if (!sessionExists()) createSession({ sidebarScript: SIDEBAR });

  if (argv.includes("--detached")) {
    console.log(`pi-center: session '${SESSION}' running`);
  } else {
    attach();
  }
}
