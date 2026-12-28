// Which assistants this PC has, and whether each already reaches EDGEwave's MCP server: for "Connect an Assistant
// (MCP)...", one "Connect ..." row for each assistant found (the owner's yes, 2026-12-26, for every EDGE tool). Copied
// from EDGEmat's extensions/edgemat/src/connect.ts (its main 50c7b03), itself from EDGEfx's src/connect.ts (the pattern,
// its main 8b0103a; both MIT, Edgemodders): a command found in its installer's folder when it is not on the PATH, and the
// ElevenLabs key in the server's environment never shown (EDGEwave's own rule since 0.2.0: <key> in every copied, shown
// or logged line). When an installed, enabled Claude Code plugin already carries the server, a registration of our own
// beside it runs every tool twice, so we say so and add none. Since 2026-12-27 (the owner's yes, for every tool; EDGEfx
// main e7bebd5): Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode too, each by an entry written into its own
// settings file after a backup, every other entry kept, only when its Connect row is picked; those files are plain
// text, so the key goes into one only after the modder's yes (EDGEweb's point 15). No VS Code imports: the home folder
// and the way a command runs are given, so the tests use a scratch home and stand-in commands, never the owner's real
// settings.
import * as fs from "node:fs";
import * as path from "node:path";

/** Runs a command line in a shell (claude is often a .cmd on Windows), in `cwd` when given. */
export type Run = (line: string, cwd?: string) => Promise<{ ok: boolean; out: string }>;

export const SERVER = "edgewave";

type CommandId = "claude" | "codex";
type FileId = "desktop" | "gemini" | "cursor" | "windsurf" | "opencode";

export type Assistant = {
  id: CommandId | FileId;
  name: string;
  /** Its command answered, on the PATH or where its installer puts it. Without it the row can only copy the command. An app by its file: true. */
  cli: boolean;
  /** The command's file, when it was found in its installer's folder and not on the PATH. */
  at?: string;
  /** How EDGEwave reaches it now. */
  connected: { user: boolean; here: boolean; plugin?: string };
  /** For an app connected by its settings file: that file. */
  config?: string;
};

const ASK = "ask it to find a sound event, or to voice a quest's lines.";
/** The apps connected through their own settings file: where it is, its shape, and how the app takes a new entry. */
const FILE_APPS: { id: FileId; name: string; folder: (home: string) => string; file: string; next: string }[] = [
  { id: "desktop", name: "Claude Desktop", folder: (h) => path.join(h, "AppData", "Roaming", "Claude"), file: "claude_desktop_config.json", next: `Quit Claude Desktop from its icon by the clock and start it again, then ${ASK}` },
  { id: "gemini", name: "Gemini CLI", folder: (h) => path.join(h, ".gemini"), file: "settings.json", next: `Start a new Gemini CLI session and ${ASK}` },
  { id: "cursor", name: "Cursor", folder: (h) => path.join(h, ".cursor"), file: "mcp.json", next: `Cursor takes it at its next start, or in its settings' MCP list. Then ${ASK}` },
  { id: "windsurf", name: "Windsurf", folder: (h) => path.join(h, ".codeium", "windsurf"), file: "mcp_config.json", next: `Refresh the list in Windsurf's MCP settings, or start it again. Then ${ASK}` },
  { id: "opencode", name: "OpenCode", folder: (h) => path.join(h, ".config", "opencode"), file: "opencode.json", next: `Start a new OpenCode session and ${ASK}` },
];
const fileApp = (id: Assistant["id"]) => FILE_APPS.find((f) => f.id === id);
/** Where the servers are in an app's settings file. */
const keyOf = (id: Assistant["id"]) => (id === "opencode" ? "mcp" : "mcpServers");

const readJson = (file: string): any => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
};
const samePath = (a: string, b: string) => a.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase() === b.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

/** An installed and enabled Claude Code plugin that carries a server of this name, as `plugin:<plugin>:<server>`. */
export function pluginWith(home: string, server: string): string | undefined {
  const installed = readJson(path.join(home, ".claude", "plugins", "installed_plugins.json"))?.plugins ?? {};
  const enabled = readJson(path.join(home, ".claude", "settings.json"))?.enabledPlugins ?? {};
  for (const [key, installs] of Object.entries<unknown>(installed)) {
    if (enabled[key] !== true) continue; // an entry there only turns on a plugin that is installed; both are needed
    for (const install of Array.isArray(installs) ? installs : []) {
      const dir = (install as { installPath?: unknown })?.installPath;
      if (typeof dir !== "string") continue;
      const manifest = readJson(path.join(dir, ".claude-plugin", "plugin.json"));
      let servers = manifest?.mcpServers;
      if (typeof servers === "string") servers = readJson(path.resolve(dir, servers))?.mcpServers ?? readJson(path.resolve(dir, servers));
      servers ??= readJson(path.join(dir, ".mcp.json"))?.mcpServers ?? readJson(path.join(dir, ".mcp.json"));
      if (servers && typeof servers === "object" && server in servers) return `plugin:${manifest?.name ?? key.split("@")[0]}:${server}`;
    }
  }
  return undefined;
}

/** Where an assistant's installers put its command, when that folder may not be on the PATH the editor got. */
export function spotsFor(id: CommandId, home: string, appData = path.join(home, "AppData", "Roaming"), windows = process.platform === "win32"): string[] {
  if (windows) return [...(id === "claude" ? [path.join(home, ".local", "bin", "claude.exe")] : []), path.join(appData, "npm", `${id}.cmd`)];
  return id === "claude" ? [path.join(home, ".local", "bin", "claude"), path.join(home, ".claude", "local", "claude")] : [];
}

/** The assistants found on this PC: by their command, or by their settings folder when the command is not on the PATH. */
export async function findAssistants(home: string, run: Run, folder?: string, appData?: string): Promise<Assistant[]> {
  const found: Assistant[] = [];
  const [claudeCli, codexCli] = await Promise.all([run("claude --version"), run("codex --version")]);
  const spot = (id: CommandId, ok: boolean) => (ok ? undefined : spotsFor(id, home, appData).find((f) => fs.existsSync(f)));
  const claudeAt = spot("claude", claudeCli.ok), codexAt = spot("codex", codexCli.ok);
  if (claudeCli.ok || claudeAt || fs.existsSync(path.join(home, ".claude.json")) || fs.existsSync(path.join(home, ".claude"))) {
    const config = readJson(path.join(home, ".claude.json")) ?? {};
    const project = folder ? Object.entries<{ mcpServers?: Record<string, unknown> }>(config.projects ?? {}).find(([p]) => samePath(p, folder))?.[1] : undefined;
    found.push({
      id: "claude", name: "Claude Code", cli: claudeCli.ok || !!claudeAt, ...(claudeAt ? { at: claudeAt } : {}),
      connected: { user: !!config.mcpServers?.[SERVER], here: !!project?.mcpServers?.[SERVER], plugin: pluginWith(home, SERVER) },
    });
  }
  if (codexCli.ok || codexAt || fs.existsSync(path.join(home, ".codex"))) {
    let toml = "";
    try {
      toml = fs.readFileSync(path.join(home, ".codex", "config.toml"), "utf8");
    } catch {
      // none yet
    }
    found.push({ id: "codex", name: "Codex", cli: codexCli.ok || !!codexAt, ...(codexAt ? { at: codexAt } : {}), connected: { user: new RegExp(`^\\s*\\[mcp_servers\\.("?)${SERVER}\\1\\]`, "m").test(toml), here: false } });
  }
  // The apps, by their settings folder alone: their commands open windows, so none is run.
  for (const app of FILE_APPS) {
    const dir = app.folder(home);
    if (!fs.existsSync(dir)) continue;
    const jsonc = path.join(dir, app.file.replace(/\.json$/, ".jsonc"));
    const config = app.id === "opencode" && !fs.existsSync(path.join(dir, app.file)) && fs.existsSync(jsonc) ? jsonc : path.join(dir, app.file);
    found.push({ id: app.id, name: app.name, cli: true, config, connected: { user: !!readJson(config)?.[keyOf(app.id)]?.[SERVER], here: false } });
  }
  return found;
}

/** EDGEwave's entry in an app's settings file: OpenCode's has the command as a list, the others the shape Claude Desktop set. */
export function entryFor(id: Assistant["id"], runner: { command: string; env: Record<string, string> }, file: string): Record<string, unknown> {
  const env = Object.keys(runner.env).length ? runner.env : undefined;
  if (id === "opencode") return { type: "local", command: [runner.command, file], enabled: true, ...(env ? { environment: env } : {}) };
  return { command: runner.command, args: [file], ...(env ? { env } : {}) };
}

/** The entry as text, to paste into the app's settings file by hand. */
export const entryText = (id: Assistant["id"], runner: { command: string; env: Record<string, string> }, file: string): string =>
  JSON.stringify({ [keyOf(id)]: { [SERVER]: entryFor(id, runner, file) } }, null, 2);

/** A message with the tool's name in front, once: "EDGEwave: EDGEwave is connected" reads badly. */
export const titled = (said: string): string => (said.startsWith("EDGEwave") ? said : `EDGEwave: ${said}`);

/** What a row says of how EDGEwave reaches the assistant now. */
export function stateOf(a: Assistant): string {
  if (a.connected.plugin && (a.connected.user || a.connected.here)) return `connected twice: by the EDGE plugin (${a.connected.plugin}) and by an entry of its own${a.connected.user ? "" : " in this folder"}`;
  if (a.connected.plugin) return `connected by the EDGE plugin (${a.connected.plugin})`;
  if (a.connected.user) return "connected";
  if (a.connected.here) return "connected in this folder only";
  return a.cli ? "" : `its ${a.id} command is not on the PATH`;
}

const quote = (s: string) => `"${s}"`;

const isKey = (name: string) => name.endsWith("_API_KEY");

/** An environment with each key's value as `<key>`: for a line that is copied, shown or logged. */
export const masked = (env: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(env).map(([k, v]) => [k, isKey(k) ? "<key>" : v]));

/** The one line that registers the server with an assistant, for every session of it; for an app, its entry as text. */
export function addLine(id: Assistant["id"], runner: { command: string; env: Record<string, string> }, file: string): string {
  if (fileApp(id)) return entryText(id, runner, file);
  const env = Object.entries(runner.env);
  if (id === "claude") return ["claude mcp add --scope user", SERVER, ...env.map(([k, v]) => `-e ${k}=${v}`), "--", quote(runner.command), quote(file)].join(" ");
  return ["codex mcp add", SERVER, ...env.map(([k, v]) => `--env ${k}=${v}`), "--", quote(runner.command), quote(file)].join(" ");
}

/** `copy`: a line for the modder to copy and run, when the right step is theirs to take. */
/** `ran`: a command was run or a settings file written; a refusal leaves it out, and nothing goes to the log as run. */
export type Outcome = { ok: boolean; said: string; line: string; removed: string[]; copy?: string; ran?: true };

/**
 * Writes EDGEwave's entry into an app's settings file: read whole, a copy kept beside it first, every other entry kept,
 * written through a temporary file. A file that is not plain JSON (comments, trailing commas), or whose servers key has
 * a shape we do not know, is left as it is, with the entry to copy. `copy` is the entry as shown, its key masked; `stamp`
 * names the backup. Any failure (read-only, held by the app, a folder in its place) leaves the file as it was and takes
 * away the temporary file and the backup.
 */
function writeEntry(a: Assistant, entry: Record<string, unknown>, copy: string, stamp: string): Outcome {
  const config = a.config!;
  const temp = `${config}.edgewave-${process.pid}.tmp`;
  let backup: string | undefined;
  try {
    return writeEntryIn(a, entry, copy, stamp, temp, (b) => (backup = b));
  } catch (e) {
    fs.rmSync(temp, { force: true });
    if (backup) fs.rmSync(backup, { force: true });
    const why = e instanceof Error ? e.message.replace(/^[A-Z]+: /, "") : String(e);
    return { ok: false, line: copy, removed: [], copy, said: `${config} was not changed: ${why}. If ${a.name} is open, close it and try again, or copy EDGEwave's entry and add it there yourself.` };
  }
}

function writeEntryIn(a: Assistant, entry: Record<string, unknown>, copy: string, stamp: string, temp: string, keptAt: (backup: string) => void): Outcome {
  const config = a.config!;
  const app = fileApp(a.id)!;
  let json: Record<string, unknown> | undefined = {};
  if (fs.existsSync(config)) {
    const text = fs.readFileSync(config, "utf8");
    try {
      json = text.trim() ? JSON.parse(text) : {};
    } catch {
      json = undefined;
    }
    if (!json || typeof json !== "object" || Array.isArray(json)) {
      return { ok: false, line: copy, removed: [], copy, said: `${config} is not plain JSON (it may have comments in it), so EDGEwave left it as it is. Copy EDGEwave's entry and add it there yourself.` };
    }
  }
  const key = keyOf(a.id);
  const servers = json[key];
  if (servers !== undefined && (typeof servers !== "object" || servers === null || Array.isArray(servers))) {
    return { ok: false, line: copy, removed: [], copy, said: `${config} has "${key}" in a shape EDGEwave does not know, so it was left as it is. Copy EDGEwave's entry and add it there yourself.` };
  }
  const had = !!(servers as Record<string, unknown> | undefined)?.[SERVER];
  let backup: string | undefined;
  if (fs.existsSync(config)) {
    backup = `${config}.${stamp}.edgewave-backup`;
    fs.copyFileSync(config, backup);
    keptAt(backup);
  }
  json[key] = { ...((servers as Record<string, unknown>) ?? {}), [SERVER]: entry };
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(temp, `${JSON.stringify(json, null, 2)}\n`);
  fs.renameSync(temp, config);
  return {
    ok: true, ran: true, line: copy, removed: had ? ["its earlier entry, replaced"] : [],
    said: `EDGEwave is connected to ${a.name}: its entry is in ${config}${backup ? `, and the file as it was is kept beside it (${path.basename(backup)})` : ""}. ${app.next}`,
  };
}

/**
 * The lines that take away an assistant's own entries for the server, beside a plugin that carries it: never run by
 * EDGEwave, since some keep their own on purpose (a newer server than the plugin's, while developing it).
 */
export function removeLines(a: Assistant): string[] {
  if (a.id === "codex") return a.connected.user ? [`codex mcp remove ${SERVER}`] : [];
  if (a.id !== "claude") return [];
  return [...(a.connected.user ? [`claude mcp remove --scope user ${SERVER}`] : []), ...(a.connected.here ? [`claude mcp remove --scope local ${SERVER}`] : [])];
}

/**
 * Connects one assistant: takes away EDGEwave's earlier registrations (Claude Code's in this folder too), then adds it
 * for every session. Adds nothing when a plugin already carries the server, and refuses a server path with an
 * unexpanded %VARIABLE%, which the assistant could not run. The runner's environment may hold the ElevenLabs key: the
 * line answered and what is said have it masked.
 */
export async function connect(a: Assistant, shell: Run, runner: { command: string; env: Record<string, string> }, file: string, folder?: string, stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14)): Promise<Outcome> {
  const line = addLine(a.id, { ...runner, env: masked(runner.env) }, file);
  // An app: its entry written into its settings file (the key in it only when the runner holds it, after a yes).
  if (a.config) {
    if (/%[^%\s]+%/.test(file) || /%[^%\s]+%/.test(runner.command)) return { ok: false, line, removed: [], copy: line, said: `The server's path has an unexpanded variable in it (${file}), which ${a.name} could not run. Copy the entry and put the real path in.` };
    return writeEntry(a, entryFor(a.id, runner, file), line, stamp);
  }
  // The assistant's command by its full path when it is not on the PATH.
  const run: Run = (l, cwd) => shell(a.at ? l.replace(a.id, () => quote(a.at!)) : l, cwd);
  if (a.connected.plugin) {
    const extra = removeLines(a);
    if (!extra.length) return { ok: false, line, removed: [], said: `The EDGE plugin already connects EDGEwave to ${a.name} (${a.connected.plugin}). A registration of EDGEwave's own beside it would run every tool twice, so none was added.` };
    return {
      // One line each, joined by a line break: Windows PowerShell 5.1 refuses && (EDGEweb's run).
      ok: false, line, removed: [], copy: extra.join("\n"),
      said: `EDGEwave is connected to ${a.name} twice: by the EDGE plugin (${a.connected.plugin}) and by an entry of its own${a.connected.user ? "" : " in this folder"}, so every tool runs twice. Nothing was changed. To keep only the plugin's, run ${extra.length > 1 ? "these two lines" : "this"}: ${extra.join(", then ")}${a.connected.here ? " (the local one in this folder)" : ""}. Keep your own only if you mean to, such as a newer server than the plugin's.`,
    };
  }
  if (/%[^%\s]+%/.test(file) || /%[^%\s]+%/.test(runner.command)) return { ok: false, line, removed: [], said: `The server's path has an unexpanded variable in it (${file}), which ${a.name} could not run. Copy the command and put the real path in.` };
  if (!a.cli) return { ok: false, line, removed: [], said: `${a.name}'s ${a.id} command isn't on the PATH${a.id === "claude" ? " (Claude Code's VS Code extension keeps its own)" : ""}. Copy the command and run it where ${a.name} works.` };
  const removed: string[] = [];
  if (a.id === "claude") {
    if (a.connected.user && (await run(`claude mcp remove --scope user ${SERVER}`)).ok) removed.push("for every session");
    if (a.connected.here && folder && (await run(`claude mcp remove --scope local ${SERVER}`, folder)).ok) removed.push("in this folder");
  } else if (a.connected.user && (await run(`codex mcp remove ${SERVER}`)).ok) removed.push("for every session");
  const added = await run(addLine(a.id, runner, file));
  if (added.ok) return { ok: true, ran: true, line, removed, said: `EDGEwave is connected to ${a.name}. Start a new ${a.name} session in your project's folder and ask it to find a sound event, or to voice a quest's lines.` };
  const out = Object.entries(runner.env).filter(([k, v]) => isKey(k) && v).reduce((t, [, v]) => t.replaceAll(v, "<key>"), added.out);
  const first = (out.split(/\r?\n/).find(Boolean) ?? "no answer").replace(/[.!?]?$/, ".");
  return {
    ok: false, ran: true, line, removed,
    said: `${a.name} didn't take the server: ${first}${removed.length ? ` EDGEwave's earlier registration (${removed.join(", ")}) was removed before, so ${a.name} has none now: copy the command and run it where ${a.name} works.` : ""}`,
  };
}
