// Connect an Assistant (src/connect.ts, EDGEfx's pattern through EDGEmat's copy): which assistants are found, how each
// reaches EDGEwave now, and what connecting runs, with the ElevenLabs key never in a line shown. A scratch home folder
// and stand-in commands: never the owner's real settings or the real claude and codex.
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { addLine, connect, findAssistants, masked, pluginWith, stateOf, titled, type Run } from "../src/connect";

const scratch = () => fs.mkdtempSync(path.join(os.tmpdir(), "edgewave-connect-"));
const write = (file: string, body: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof body === "string" ? body : JSON.stringify(body));
};
/** Stand-in commands: the ones named answer, every line is noted. */
const commands = (answer: string[], fail: RegExp[] = [], out = "refused\nmore") => {
  const ran: { line: string; cwd?: string }[] = [];
  const run: Run = async (line, cwd) => {
    ran.push({ line, cwd });
    const failed = fail.some((f) => f.test(line));
    return { ok: answer.some((c) => line.startsWith(`${c} `)) && !failed, out: failed ? out : "ok" };
  };
  return { run, ran };
};
const NODE = { command: "node", env: {} };
const FILE = "C:\\Users\\x\\AppData\\Local\\EDGEwave\\mcp\\edgewave-mcp.cjs";
// No installer folders in the scratch home: appData points inside it.
const find = (home: string, run: Run, folder?: string) => findAssistants(home, run, folder, path.join(home, "AppData", "Roaming"));

test("nothing found on a clean PC; each assistant by its command or by its settings folder", async () => {
  const home = scratch();
  try {
    assert.deepEqual(await find(home, commands([]).run), []);
    fs.mkdirSync(path.join(home, ".codex"));
    const one = await find(home, commands([]).run);
    assert.deepEqual(one.map((a) => [a.id, a.cli]), [["codex", false]]);
    assert.match(stateOf(one[0]), /codex command is not on the PATH/);
    const both = await find(home, commands(["claude", "codex"]).run);
    assert.deepEqual(both.map((a) => [a.id, a.cli]), [["claude", true], ["codex", true]]);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("how each reaches EDGEwave: for every session, in this folder only, or through a plugin", async () => {
  const home = scratch();
  try {
    write(path.join(home, ".claude.json"), { mcpServers: { edgewave: {} }, projects: { "E:/Mods/Proj": { mcpServers: { edgewave: {} } } } });
    write(path.join(home, ".codex", "config.toml"), '[mcp_servers.pencil]\ncommand = "x"\n\n[mcp_servers.edgewave]\ncommand = "node"\n');
    const [claude, codex] = await find(home, commands(["claude", "codex"]).run, "e:\\mods\\proj\\");
    assert.deepEqual(claude.connected, { user: true, here: true, plugin: undefined });
    assert.equal(stateOf(claude), "connected");
    assert.deepEqual(codex.connected, { user: true, here: false });

    // A plugin counts only when it is installed, enabled, and carries a server of this name (the EDGE plugin does not
    // carry edgewave today: both cases are kept for when it does).
    const dir = path.join(home, ".claude", "plugins", "cache", "edgemodders", "edge", "0.3.0");
    write(path.join(home, ".claude", "plugins", "installed_plugins.json"), { version: 2, plugins: { "edge@edgemodders": [{ scope: "user", installPath: dir }] } });
    write(path.join(dir, ".claude-plugin", "plugin.json"), { name: "edge", mcpServers: { rednode: {}, redcode: {} } });
    write(path.join(home, ".claude", "settings.json"), { enabledPlugins: { "edge@edgemodders": true } });
    assert.equal(pluginWith(home, "edgewave"), undefined, "installed and enabled, but without edgewave");
    write(path.join(dir, ".claude-plugin", "plugin.json"), { name: "edge", mcpServers: { rednode: {}, edgewave: {} } });
    assert.equal(pluginWith(home, "edgewave"), "plugin:edge:edgewave");
    write(path.join(home, ".claude", "settings.json"), { enabledPlugins: { "edge@edgemodders": false } });
    assert.equal(pluginWith(home, "edgewave"), undefined, "not enabled");
    write(path.join(home, ".claude", "settings.json"), { enabledPlugins: { "edge@edgemodders": true } });
    const [withPlugin] = await find(home, commands(["claude"]).run);
    assert.match(stateOf(withPlugin), /connected twice: by the EDGE plugin \(plugin:edge:edgewave\) and by an entry of its own/);
    write(path.join(home, ".claude.json"), {});
    const [pluginOnly] = await find(home, commands(["claude"]).run);
    assert.equal(stateOf(pluginOnly), "connected by the EDGE plugin (plugin:edge:edgewave)");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("connecting runs each assistant's own command, after taking the earlier registrations away", async () => {
  assert.equal(addLine("claude", { command: "C:\\Code\\Code.exe", env: { ELECTRON_RUN_AS_NODE: "1" } }, FILE), `claude mcp add --scope user edgewave -e ELECTRON_RUN_AS_NODE=1 -- "C:\\Code\\Code.exe" "${FILE}"`);
  assert.equal(addLine("codex", NODE, FILE), `codex mcp add edgewave -- "node" "${FILE}"`);
  const claude = { id: "claude" as const, name: "Claude Code", cli: true, connected: { user: true, here: true } };
  const c = commands(["claude"]);
  const done = await connect(claude, c.run, NODE, FILE, "E:\\Mods\\Proj");
  assert.ok(done.ok);
  assert.deepEqual(c.ran, [
    { line: "claude mcp remove --scope user edgewave", cwd: undefined },
    { line: "claude mcp remove --scope local edgewave", cwd: "E:\\Mods\\Proj" },
    { line: `claude mcp add --scope user edgewave -- "node" "${FILE}"`, cwd: undefined },
  ]);
  assert.deepEqual(done.removed, ["for every session", "in this folder"]);
  const x = commands(["codex"]);
  assert.ok((await connect({ id: "codex", name: "Codex", cli: true, connected: { user: false, here: false } }, x.run, NODE, FILE)).ok);
  assert.deepEqual(x.ran.map((r) => r.line), [`codex mcp add edgewave -- "node" "${FILE}"`], "nothing to remove first");
});

test("refusals say why: a plugin has it, connected twice (two remove lines, one per line), a %VARIABLE% path, no command, a failed add", async () => {
  const c = commands(["claude"]);
  const plugin = await connect({ id: "claude", name: "Claude Code", cli: true, connected: { user: false, here: false, plugin: "plugin:edge:edgewave" } }, c.run, NODE, FILE);
  assert.ok(!plugin.ok && /already connects EDGEwave to Claude Code \(plugin:edge:edgewave\)/.test(plugin.said) && /run every tool twice/.test(plugin.said));
  const twice = { id: "claude" as const, name: "Claude Code", cli: true, connected: { user: true, here: true, plugin: "plugin:edge:edgewave" } };
  const both = await connect(twice, c.run, NODE, FILE, "E:\\Mods\\Proj");
  assert.ok(!both.ok && /runs twice/.test(both.said) && /Nothing was changed/.test(both.said));
  // Windows PowerShell 5.1 refuses && between two commands: one per line.
  assert.equal(both.copy, "claude mcp remove --scope user edgewave\nclaude mcp remove --scope local edgewave");
  assert.ok(!both.copy!.includes("&&"));
  const percent = await connect({ id: "codex", name: "Codex", cli: true, connected: { user: false, here: false } }, c.run, NODE, "%LOCALAPPDATA%\\EDGEwave\\mcp\\edgewave-mcp.cjs");
  assert.ok(!percent.ok && /unexpanded variable/.test(percent.said));
  const none = await connect({ id: "claude", name: "Claude Code", cli: false, connected: { user: false, here: false } }, c.run, NODE, FILE);
  assert.ok(!none.ok && /isn't on the PATH \(Claude Code's VS Code extension keeps its own\)/.test(none.said));
  assert.deepEqual(c.ran, [], "nothing was run for any of these");
  const f = commands(["codex"], [/^codex mcp add/]);
  const failed = await connect({ id: "codex", name: "Codex", cli: true, connected: { user: true, here: false } }, f.run, NODE, FILE);
  assert.match(failed.said, /Codex didn't take the server: refused\. EDGEwave's earlier registration \(for every session\) was removed before, so Codex has none now/);
});

test("the apps are found by their settings folder, and connected by an entry written into their own file", async () => {
  const home = scratch();
  try {
    write(path.join(home, "AppData", "Roaming", "Claude", "claude_desktop_config.json"), { mcpServers: {}, preferences: { x: 1 } });
    write(path.join(home, ".gemini", "settings.json"), { mcpServers: { pencil: { command: "p", args: [], env: {} } }, theme: "dark" });
    fs.mkdirSync(path.join(home, ".cursor"));
    write(path.join(home, ".codeium", "windsurf", "mcp_config.json"), { mcpServers: { edgewave: { command: "old", args: ["old.cjs"] } } });
    write(path.join(home, ".config", "opencode", "opencode.json"), { $schema: "https://opencode.ai/config.json", mcp: { pencil: { type: "local", command: ["p"], enabled: true } } });
    const found = await find(home, commands([]).run);
    assert.deepEqual(found.map((a) => [a.id, stateOf(a)]), [["desktop", ""], ["gemini", ""], ["cursor", ""], ["windsurf", "connected"], ["opencode", ""]]);
    const by = (id: string) => found.find((a) => a.id === id)!;
    const c = commands([]);
    const desktop = await connect(by("desktop"), c.run, NODE, FILE, undefined, "20261227120000");
    assert.ok(desktop.ok && /Quit Claude Desktop/.test(desktop.said) && /claude_desktop_config\.json\.20261227120000\.edgewave-backup/.test(desktop.said));
    const desktopFile = path.join(home, "AppData", "Roaming", "Claude", "claude_desktop_config.json");
    assert.deepEqual(JSON.parse(fs.readFileSync(desktopFile, "utf8")), { mcpServers: { edgewave: { command: "node", args: [FILE] } }, preferences: { x: 1 } });
    assert.deepEqual(JSON.parse(fs.readFileSync(`${desktopFile}.20261227120000.edgewave-backup`, "utf8")), { mcpServers: {}, preferences: { x: 1 } }, "the file as it was, kept");
    await connect(by("gemini"), c.run, { command: "C:\\Code\\Code.exe", env: { ELECTRON_RUN_AS_NODE: "1" } }, FILE, undefined, "s");
    const gemini = JSON.parse(fs.readFileSync(path.join(home, ".gemini", "settings.json"), "utf8"));
    assert.deepEqual(gemini.mcpServers.edgewave, { command: "C:\\Code\\Code.exe", args: [FILE], env: { ELECTRON_RUN_AS_NODE: "1" } });
    assert.ok(gemini.mcpServers.pencil && gemini.theme === "dark", "every other entry stays");
    const cursor = await connect(by("cursor"), c.run, NODE, FILE, undefined, "s");
    assert.ok(cursor.ok && !/kept beside it/.test(cursor.said), "a new file: nothing to keep");
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, ".cursor", "mcp.json"), "utf8")), { mcpServers: { edgewave: { command: "node", args: [FILE] } } });
    assert.deepEqual((await connect(by("windsurf"), c.run, NODE, FILE, undefined, "s")).removed, ["its earlier entry, replaced"]);
    await connect(by("opencode"), c.run, NODE, FILE, undefined, "s");
    const open = JSON.parse(fs.readFileSync(path.join(home, ".config", "opencode", "opencode.json"), "utf8"));
    assert.deepEqual(open.mcp.edgewave, { type: "local", command: ["node", FILE], enabled: true }, "OpenCode's own shape: the command as a list");
    assert.ok(open.mcp.pencil && open.$schema);
    assert.deepEqual(c.ran, [], "no command was run for any app");
    assert.equal(stateOf((await find(home, commands([]).run)).find((a) => a.id === "opencode")!), "connected");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("a settings file that is not plain JSON, or cannot be written, is left as it was, with the entry to copy and nothing left beside it", async () => {
  const home = scratch();
  const cursorFile = path.join(home, ".cursor", "mcp.json");
  const locked = process.platform === "win32" ? cursorFile : path.dirname(cursorFile);
  try {
    const jsonc = path.join(home, ".config", "opencode", "opencode.jsonc");
    write(jsonc, '{\n  // mine\n  "mcp": {}\n}\n');
    const [open] = await find(home, commands([]).run);
    assert.equal(open.config, jsonc, "opencode.jsonc when there is no opencode.json");
    const r = await connect(open, commands([]).run, NODE, FILE, undefined, "s");
    assert.ok(!r.ok && /not plain JSON/.test(r.said) && /"mcp"/.test(r.copy ?? ""));
    assert.equal(fs.readFileSync(jsonc, "utf8"), '{\n  // mine\n  "mcp": {}\n}\n');
    assert.deepEqual(fs.readdirSync(path.dirname(jsonc)), ["opencode.jsonc"], "no backup, no temporary file");
    write(cursorFile, { mcpServers: { pencil: {} } });
    // Read-only: on Windows the file (the rename over it fails, EPERM); elsewhere its folder, since Linux lets a rename
    // replace a read-only file (GitHub's Check on c5df6a3; EDGEfactory's 22d5cb0).
    fs.chmodSync(locked, process.platform === "win32" ? 0o444 : 0o555);
    const cursor = (await find(home, commands([]).run)).find((a) => a.id === "cursor")!;
    const ro = await connect(cursor, commands([]).run, NODE, FILE, undefined, "s");
    assert.ok(!ro.ok && /was not changed/.test(ro.said) && /"mcpServers"/.test(ro.copy ?? ""), ro.said);
    assert.deepEqual(JSON.parse(fs.readFileSync(cursorFile, "utf8")), { mcpServers: { pencil: {} } });
    assert.deepEqual(fs.readdirSync(path.dirname(cursorFile)), ["mcp.json"]);
  } finally {
    try {
      fs.chmodSync(locked, process.platform === "win32" ? 0o644 : 0o755);
    } catch {
      // gone
    }
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("the ElevenLabs key in an app's settings file: only when the runner holds it (after a yes), and <key> in what is shown and copied", async () => {
  const home = scratch();
  try {
    write(path.join(home, ".gemini", "settings.json"), {});
    const [gemini] = await find(home, commands([]).run);
    const env = { ELEVENLABS_API_KEY: "sk_test_0123" };
    const yes = await connect(gemini, commands([]).run, { command: "node", env }, FILE, undefined, "s");
    assert.equal(JSON.parse(fs.readFileSync(gemini.config!, "utf8")).mcpServers.edgewave.env.ELEVENLABS_API_KEY, "sk_test_0123", "the modder said yes: in the file");
    assert.ok(!JSON.stringify(yes).includes("sk_test_0123") && yes.line.includes("<key>"), "never in what is shown");
    const no = await connect(gemini, commands([]).run, NODE, FILE, undefined, "t");
    assert.ok(no.ok && !JSON.parse(fs.readFileSync(gemini.config!, "utf8")).mcpServers.edgewave.env, "no: the entry without it");
    assert.ok(addLine("cursor", { command: "node", env: masked(env) }, FILE).includes('"ELEVENLABS_API_KEY": "<key>"'), "only copied: <key>");
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("the tool's name in front of a message, once", () => {
  assert.equal(titled("EDGEwave is connected to Claude Code twice."), "EDGEwave is connected to Claude Code twice.");
  assert.equal(titled("Codex didn't take the server."), "EDGEwave: Codex didn't take the server.");
});

test("the ElevenLabs key: run with the real key, but <key> in every line shown, copied or answered", async () => {
  const env = { ELECTRON_RUN_AS_NODE: "1", ELEVENLABS_API_KEY: "sk_test_0123" };
  assert.deepEqual(masked(env), { ELECTRON_RUN_AS_NODE: "1", ELEVENLABS_API_KEY: "<key>" });
  const c = commands(["claude"]);
  const done = await connect({ id: "claude", name: "Claude Code", cli: true, connected: { user: false, here: false } }, c.run, { command: "node", env }, FILE);
  assert.ok(done.ok && c.ran[0].line.includes("ELEVENLABS_API_KEY=sk_test_0123"), "the line run has the key");
  assert.ok(!JSON.stringify(done).includes("sk_test_0123") && done.line.includes("ELEVENLABS_API_KEY=<key>"));
  // An error that repeats the key: masked too.
  const f = commands(["claude"], [/^claude mcp add/], "bad value sk_test_0123 for ELEVENLABS_API_KEY");
  const failed = await connect({ id: "claude", name: "Claude Code", cli: true, connected: { user: false, here: false } }, f.run, { command: "node", env }, FILE);
  assert.ok(!failed.ok && !failed.said.includes("sk_test_0123") && failed.said.includes("<key>"));
});
