import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Discover tools for pi-center.
 *
 * Sources:
 *   1. tools/<name>/pi-tool.json in this repo (git submodules)
 *   2. legacy convention: tools/<name>/bin/<name>
 *   3. ~/.config/pi-center/tools.json (extra user entries, optional)
 *
 * Manifest shape:
 *   { "name": "fleet", "title": "Fleet", "description": "...",
 *     "command": ["bin/pi-fleet"], "key": "1" }
 */
export function loadTools(root) {
  const tools = [];
  const seen = new Set();

  const add = (m, baseDir) => {
    if (!m || typeof m !== "object") return;
    const name = String(m.name || (baseDir && path.basename(baseDir)) || "");
    if (!name || seen.has(name)) return;
    const raw = Array.isArray(m.command) ? m.command : m.command ? [m.command] : [];
    if (!raw.length) return;
    const command = raw.map((part, i) => {
      if (typeof part !== "string") return String(part);
      if (i === 0 && baseDir && !path.isAbsolute(part)) return path.join(baseDir, part);
      return part;
    });
    seen.add(name);
    tools.push({
      name,
      title: m.title || name,
      description: m.description || "",
      command,
      key: m.key ? String(m.key) : String(tools.length + 1),
      dir: baseDir || "",
    });
  };

  const toolsDir = path.join(root, "tools");
  if (fs.existsSync(toolsDir)) {
    const entries = fs
      .readdirSync(toolsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith("."))
      .map((d) => d.name)
      .sort();
    for (const entry of entries) {
      const dir = path.join(toolsDir, entry);
      const manifestPath = path.join(dir, "pi-tool.json");
      if (fs.existsSync(manifestPath)) {
        try {
          add(JSON.parse(fs.readFileSync(manifestPath, "utf8")), dir);
        } catch {
          /* ignore invalid manifest */
        }
      } else {
        const fallback = path.join(dir, "bin", entry);
        if (fs.existsSync(fallback)) add({ name: entry, command: [`bin/${entry}`] }, dir);
      }
    }
  }

  const userFile = path.join(os.homedir(), ".config", "pi-center", "tools.json");
  if (fs.existsSync(userFile)) {
    try {
      const extra = JSON.parse(fs.readFileSync(userFile, "utf8"));
      if (Array.isArray(extra)) for (const m of extra) add(m, "");
    } catch {
      /* ignore invalid user file */
    }
  }

  tools.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
  return tools;
}
