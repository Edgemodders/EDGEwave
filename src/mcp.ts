// EDGEwave's MCP server for assistants ships inside the extension (dist/mcp/edgewave-mcp.cjs, from
// src/mcp/server.ts), as EDGEmat's does. On start the extension copies it to a fixed path in EDGEwave's own folder, so
// a Claude Code registration survives updates (a development build only once a Connect row is picked). It registers the
// server with VS Code's own MCP support where the editor has it (1.101 and later). "Connect an Assistant (MCP)..."
// registers it with each assistant found (Claude Code, Codex, Claude Desktop, Gemini CLI, Cursor, Windsurf, OpenCode:
// src/connect.ts), or copies the command or a JSON entry for other clients.
//
// The ElevenLabs key (EDGEwave #12): with REDcode's shared key store, the server reads it there itself, through
// REDbridge (src/keyStore.ts), so no client holds it; VS Code's own registration passes only where REDbridge is.
// With an older REDcode, the key from EDGEwave's secret storage goes in the server's environment, as before.

import { exec, execFile } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { addLine, connect, findAssistants, masked, SERVER, stateOf, titled, type Assistant, type Run } from "./connect";
import { edgewaveHome } from "./events";
import { bridgeExe, keyStore } from "./keysHost";
import { claudeHoldsKey } from "./keyStore";

type Log = (line: string) => void;

const KeySecret = "edgewave.elevenlabs.apiKey";
export const serverFile = () => path.join(edgewaveHome(), "mcp", "edgewave-mcp.cjs");

/** Copies the bundled server to its fixed path when it is missing or differs. */
export function installServer(extensionPath: string, log: Log): void {
  const from = path.join(extensionPath, "dist", "mcp", "edgewave-mcp.cjs");
  const to = serverFile();
  try {
    if (!fs.existsSync(from)) return log(`MCP: no server in the extension at ${from}`);
    const bundled = fs.readFileSync(from);
    if (fs.existsSync(to) && fs.readFileSync(to).equals(bundled)) return;
    fs.mkdirSync(path.dirname(to), { recursive: true });
    const temp = `${to}.${process.pid}.tmp`;
    fs.writeFileSync(temp, bundled);
    fs.renameSync(temp, to);
    log(`MCP: server updated at ${to}`);
  } catch (e) {
    log(`MCP: could not copy the server to ${to}: ${(e as Error).message}`);
  }
}

/** The key for the server's environment: none with REDcode's key store (the server reads it there), else EDGEwave's own. */
async function keyEnv(context: vscode.ExtensionContext): Promise<Record<string, string>> {
  if (await keyStore()) return {};
  const k = await context.secrets.get(KeySecret);
  return k ? { ELEVENLABS_API_KEY: k } : {};
}

/** For VS Code's own registration: where REDbridge is, so the server finds it even with redcode.bridgePath unset. */
function bridgeEnv(): Record<string, string> {
  const exe = bridgeExe();
  return exe ? { EDGEWAVE_REDBRIDGE: exe } : {};
}

interface McpApi {
  registerMcpServerDefinitionProvider?: (id: string, provider: unknown) => vscode.Disposable;
}
type McpDefinition = new (label: string, command: string, args: string[], env: Record<string, string>, version?: string) => unknown;

const editorMcp = () => {
  const lm = (vscode as unknown as { lm?: McpApi }).lm;
  const Def = (vscode as unknown as { McpStdioServerDefinition?: McpDefinition }).McpStdioServerDefinition;
  return lm?.registerMcpServerDefinitionProvider && Def ? { lm, Def } : undefined;
};

/** Registers the server with the editor's own MCP support, when it has one. VS Code's binary runs it as Node. */
export function registerWithEditor(context: vscode.ExtensionContext, version: string, log: Log): vscode.Disposable[] {
  const api = editorMcp();
  if (!api) return [];
  const changed = new vscode.EventEmitter<void>();
  try {
    return [
      changed,
      api.lm.registerMcpServerDefinitionProvider!("edgewave.mcp", {
        onDidChangeMcpServerDefinitions: changed.event,
        provideMcpServerDefinitions: async () => [new api.Def("EDGEwave", process.execPath, [serverFile()], { ELECTRON_RUN_AS_NODE: "1", ...bridgeEnv(), ...(await keyEnv(context)) }, version)],
      }),
      context.secrets.onDidChange((e) => {
        if (e.key === KeySecret) changed.fire();
      }),
    ];
  } catch (e) {
    changed.dispose();
    log(`MCP: the editor's MCP support refused the server, so agents in this editor won't see it: ${(e as Error).message}`);
    return [];
  }
}


/** Node 20 or later on the PATH, for Claude Code to run the server with; else VS Code's own binary as Node. */
function runner(): Promise<{ command: string; env: Record<string, string> }> {
  return new Promise((resolve) => {
    execFile("node", ["--version"], { windowsHide: true, timeout: 10000 }, (err, out) => {
      const major = Number(/^v(\d+)/.exec(String(out).trim())?.[1] ?? 0);
      resolve(!err && major >= 20 ? { command: "node", env: {} } : { command: process.execPath, env: { ELECTRON_RUN_AS_NODE: "1" } });
    });
  });
}

/**
 * "Connect an Assistant (MCP)...": a Connect row for each assistant found (Claude Code, Codex) with its state, a copy
 * row for each, then Copy a JSON entry and Reveal the server file (EDGEfx's pattern, the owner's yes 2026-12-26, through
 * EDGEmat's copy, src/connect.ts). EDGEwave's own on top: with REDcode's Keys the server reads the ElevenLabs key there
 * and no client holds it; with an older REDcode the key goes in only after a yes, asked only where something would be
 * registered, and every copied, shown or logged line has <key> in its place. EDGEWAVE_CONNECT_HOME: a scratch home.
 */
export async function connectAssistant(context: vscode.ExtensionContext, log: Log, showLog: () => void = () => undefined): Promise<void> {
  if (!fs.existsSync(path.join(context.extensionPath, "dist", "mcp", "edgewave-mcp.cjs"))) {
    void vscode.window.showErrorMessage("EDGEwave: the MCP server file is missing. Reinstall EDGEwave, then try again.");
    return;
  }
  const file = serverFile();
  const scratch = process.env.EDGEWAVE_CONNECT_HOME;
  const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const shell: Run = (line, cwd) =>
    new Promise((resolve) => exec(line, { windowsHide: true, timeout: 60000, ...(cwd ? { cwd } : {}) }, (err, stdout, stderr) => resolve({ ok: !err, out: `${stdout}${stderr}`.trim() })));
  const [run, found, store] = await Promise.all([runner(), findAssistants(scratch || os.homedir(), shell, folder, scratch ? undefined : process.env.APPDATA), keyStore().then((s) => !!s)]);
  // An entry EDGEwave 0.2.0 made may hold the key; connecting again replaces it with one that does not.
  const holds = store && !scratch && claudeHoldsKey();
  // Only VS Code's own chat reads the editor's registration, and only while its AI features are on: EDGEkit turns them
  // off, and Claude Code never reads it (EDGEfx's pattern, 2026-12-21).
  const chatOn = !!editorMcp() && vscode.workspace.getConfiguration("chat").get<boolean>("disableAIFeatures") !== true;
  const inEditor = chatOn ? "VS Code's own chat already sees EDGEwave's tools. For any other assistant, pick one below." : "Pick how to connect an assistant to EDGEwave's tools.";
  type Row = vscode.QuickPickItem & { act: "connect" | "copy" | "json" | "reveal"; who?: Assistant };
  const rows: Row[] = [
    ...found.map((a): Row => ({
      label: `$(plug) Connect ${a.name}`,
      description: stateOf(a),
      detail: a.connected.plugin && (a.connected.user || a.connected.here)
        ? "Every tool runs twice. Pick it for the line that removes EDGEwave's own entry, leaving the plugin's."
        : a.connected.plugin
          ? `Nothing to do: the plugin brings EDGEwave's tools to ${a.name}. A second registration would run every tool twice.`
          : a.config
            // The short words first: a long path at the front cut off the part a careful modder reads (EDGEfx c08420c).
            // Short words, so the row shows them all: "Close Claude Desktop first." is the one thing to do, so it leads; the
            // file's name is in the path (EDGEweb's recheck, 2026-12-28). Claude Desktop's only just fits: never longer.
            ? `${a.id === "desktop" ? "Close Claude Desktop first. " : ""}Adds EDGEwave to its settings file, after a copy. Nothing else changes. (${a.config})`
            : holds && a.id === "claude"
              ? "Replaces Claude Code's entry for EDGEwave, which holds your ElevenLabs key, with one that reads it from REDcode's Keys. Then start a new Claude Code session."
              : `Registers EDGEwave for every ${a.name} session, replacing an older registration. Then start a new ${a.name} session in your project's folder.`,
      act: "connect", who: a,
    })),
    ...found.filter((a) => !a.connected.plugin).map((a): Row => a.config
      ? { label: `$(json) Copy the ${a.name} entry`, description: "to add it yourself", detail: `The same entry, to paste into ${path.basename(a.config)}.`, act: "copy", who: a }
      : { label: `$(terminal) Copy the ${a.name} command`, description: "to run it yourself", detail: "The same registration, as one line to paste in a terminal.", act: "copy", who: a }),
    { label: "$(json) Copy a JSON entry", description: "for other MCP clients", detail: "The server entry for a client's MCP settings file.", act: "json" },
    { label: "$(file) Reveal the server file", description: file, detail: "Any MCP client can run it with Node 20 or later.", act: "reveal" },
  ];
  const picked = await vscode.window.showQuickPick(rows, { title: "EDGEwave: Connect an Assistant (MCP)", placeHolder: inEditor });
  if (!picked) return;
  // Put in place only now, for the pick that uses it: an F5 window opening the list does not change the server the
  // modder's assistant runs (EDGEfx's pattern, point b).
  installServer(context.extensionPath, log);
  if (!fs.existsSync(file)) {
    void vscode.window.showErrorMessage(`EDGEwave: the MCP server could not be put at ${file}. The output says why.`);
    return;
  }
  if (picked.act === "reveal") {
    await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(file));
    return;
  }
  const a = picked.who;
  const node = run.command === process.execPath ? " It runs with VS Code's own Node, since Node 20 or later isn't on the PATH: connect again if VS Code moves." : "";

  // With REDcode's key store the server reads the key there, so no client holds it. With an older REDcode, the key
  // only when asked, and only where something would be registered: the client keeps it in its own settings file, in
  // plain text. A copied command names it <key>, never the key itself.
  let env = { ...run.env };
  const keys = store ? {} : await keyEnv(context);
  const registers = picked.act === "json" || (picked.act === "connect" && !!a && a.cli && !a.connected.plugin);
  if (!registers) env = { ...env, ...keys };
  else if (keys.ELEVENLABS_API_KEY) {
    const give = await vscode.window.showQuickPick(
      [
        { label: "Yes, include my ElevenLabs key", detail: "So the assistant can voice lines (voice_lines) and list voices. The client stores the key in its own settings file, in plain text. Voicing spends your credits.", give: true },
        { label: "No", detail: "Sound events, Sound Search and custom sounds work without it. You can connect again later.", give: false },
      ],
      { title: "Give the assistant your ElevenLabs key too?" },
    );
    if (!give) return;
    if (give.give) env = { ...env, ...keys };
  }
  const fromKeys = store ? " It reads your ElevenLabs key from REDcode's Keys, through REDbridge." : "";

  if (picked.act === "json" || !a) {
    await vscode.env.clipboard.writeText(JSON.stringify({ [SERVER]: { command: run.command, args: [file], ...(Object.keys(env).length ? { env } : {}) } }, null, 2));
    void vscode.window.showInformationMessage(`EDGEwave: Copied the JSON entry for EDGEwave's server.${fromKeys}${node}`);
    return;
  }
  if (picked.act === "copy") {
    const line = addLine(a.id, { ...run, env: masked(env) }, file);
    await vscode.env.clipboard.writeText(line);
    const keyFirst = "Put your ElevenLabs key in place of <key>, or leave out that part, then";
    const how = a.config
      ? env.ELEVENLABS_API_KEY ? `${keyFirst} add it to ${a.config} and start ${a.name} again.` : `Add it to ${a.config}, then start ${a.name} again.`
      : env.ELEVENLABS_API_KEY ? `${keyFirst} paste it in a terminal.` : `Paste it in a terminal, then start a new ${a.name} session.`;
    void vscode.window.showInformationMessage(`EDGEwave: Copied. ${how}${node}`);
    log(`MCP: ${a.config ? `EDGEwave's entry for ${a.config}` : line}`);
    return;
  }

  if (a.at) log(`MCP: ${a.id} is not on the PATH; using ${a.at}`);
  const result = await connect(a, shell, { ...run, env }, file, folder);
  // Only what was run or written: a refusal (the plugin has it, no command, a %VARIABLE% path) ran nothing (EDGEweb's run).
  if (result.ran) log(`MCP: ${a.config ? `EDGEwave's entry for ${a.config}` : result.line}`);
  if (result.removed.length) log(`MCP: removed EDGEwave's earlier registration with ${a.name} (${result.removed.join(", ")})`);
  log(`MCP: ${result.said}`);
  const said = titled(result.said);
  if (result.ok) {
    void vscode.window.showInformationMessage(`${said}${fromKeys}${node}`);
    return;
  }
  if (a.connected.plugin) {
    if (!result.copy) {
      void vscode.window.showInformationMessage(said);
      return;
    }
    // Connected twice: the modder's own entry is theirs to remove, so the line is only copied.
    if ((await vscode.window.showWarningMessage(said, "Copy the Remove Command")) === "Copy the Remove Command") await vscode.env.clipboard.writeText(result.copy);
    return;
  }
  const copyIt = a.config ? "Copy the Entry" : "Copy the Command";
  const choice = await vscode.window.showWarningMessage(said, copyIt, "Show Log");
  if (choice === copyIt) await vscode.env.clipboard.writeText(result.copy ?? result.line);
  else if (choice === "Show Log") showLog();
}
