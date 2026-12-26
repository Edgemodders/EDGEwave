// Connect an Assistant (src/connect.ts, EDGEfx's pattern through EDGEmat's copy): which assistants are found, how each
// reaches EDGEwave now, and what connecting runs, with the ElevenLabs key never in a line shown. A scratch home folder
// and stand-in commands: never the owner's real settings or the real claude and codex.
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { addLine, connect, findAssistants, masked, pluginWith, stateOf, type Run } from "../src/connect";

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
