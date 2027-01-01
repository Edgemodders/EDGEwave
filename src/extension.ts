// EDGEwave: the EDGE sound studio for Cyberpunk 2077 modding. Builds on REDcode (src/redcode.ts);
// the design is in docs/design.md.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { makeApi, type EDGEwaveApi } from "./api";
import { SoundEditorProvider } from "./editor";
import { GameAssets, openKey, type AssetNode } from "./gameAssets";
import { connectAssistant, installServer, registerWithEditor } from "./mcp";
import { newDeskSound, newSound, openFile, openSound, ViewType } from "./openSound";
import type { SoundRef } from "./redcode";
import { SoundEvents } from "./soundEvents";
import { listDesk } from "./desk";
import { registerDeskCommands } from "./deskCommands";
import { DeskView } from "./deskView";
import { LibraryView, type LibraryNode } from "./libraryView";
import { ProjectView, type NamedItem } from "./projectView";
import { isV, type VoiceLine } from "./voice";
import { loadRecord } from "./voiceBatch";
import { VoiceLines } from "./voiceLines";
import { voicesForRednode } from "./voicePackage/install";
import { VoiceTools } from "./voiceTools";
import { VoiceIndex } from "./voIndexHost";
import { SoundSearch } from "./soundSearchPanel";
import { BankIndexHost } from "./bankIndexHost";
import { MetaIndexHost } from "./metaIndexHost";
import { LineSpeaker } from "./speakLineHost";
import { registerWiki } from "./wiki";

export function activate(context: vscode.ExtensionContext): EDGEwaveApi {
  const log = vscode.window.createOutputChannel("EDGEwave");
  const voices = new VoiceTools(context, log);
  const voiceLines = new VoiceLines(context, log, voices);
  // The ElevenLabs key in REDcode's shared store (EDGEwave #12): hear its changes, move EDGEwave's own copy there.
  void voices.watch().then((d) => context.subscriptions.push(...d));
  const events = new SoundEvents(context, (l) => log.appendLine(l));
  // speakLine for other tools (#13), and the character voices it shares with Voice Lines.
  const speaker = new LineSpeaker(context, log, voices, events);
  voiceLines.offer = (who, gender, id, name) => speaker.offerFromVoiceLines(who, gender, id, name);
  const version = String((context.extension.packageJSON as { version?: string }).version ?? "0.0.0");
  const desk = new DeskView(context);
  // Mixes outside the open folder that may have put a sound in the project: the Desk's and Recent's.
  const project = new ProjectView(context, () => [...listDesk().map((i) => i.doc), ...(context.globalState.get<string[]>("edgewave.recentSounds") ?? [])]);
  const library = new LibraryView(context);
  // A tree view, not just a provider: Reveal in Library selects a sound in it.
  const libraryTree = vscode.window.createTreeView("edgewave.library", { treeDataProvider: library });
  library.query.attach(libraryTree as vscode.TreeView<unknown>, (e) => ((e as LibraryNode).kind === "folder" ? `folder:${(e as { rel: string }).rel}` : undefined));
  const editor = new SoundEditorProvider(context, log, voices, (uri) => void desk.remember(uri));
  editor.rendered = (file) => voiceLines.rendered(file);
  // A4 step 1: the voice lines with their subtitles, read once for each game version (src/voIndex.ts).
  const voiceIndex = new VoiceIndex((l) => log.appendLine(l));
  // A4 step 3: each event's sounds from the game's banks, when REDcode's REDbridge can read them (off until then).
  const bankIndex = new BankIndexHost((l) => log.appendLine(l));
  const assets = new GameAssets(events, editor, voiceIndex, bankIndex);
  // A4 step 2: the Sound Search tab, over the same voice lines and Game Assets' events.
  // A5: which of the game's things and radio stations play each event, from its audio metadata (src/metaIndex.ts).
  const metaIndex = new MetaIndexHost((l) => log.appendLine(l), async () => (await events.events()).map((e) => e.name));
  const soundSearch = new SoundSearch(context, voiceIndex, assets, events, (l) => log.appendLine(l), bankIndex, metaIndex);
  context.subscriptions.push(
    log,
    vscode.window.registerCustomEditorProvider(ViewType, editor, {
      webviewOptions: { retainContextWhenHidden: true },
    }),
    // REDcode's Open in EDGEwave runs this with the sound now playing.
    // Other EDGE tools (REDcode's Open In..., EDGEdb) open a game .wem through package.json's edgemodders.opens
    // (REDcode #70, EDGEwave #20) with { path }; a plain game path is taken too.
    vscode.commands.registerCommand("edgewave.openSound", (ref: SoundRef | string) => {
      const r: SoundRef = typeof ref === "string" ? { path: ref } : ref;
      log.appendLine(`Open sound: ${JSON.stringify(r)}`);
      return openSound(r);
    }),
    vscode.commands.registerCommand("edgewave.open", (uri?: vscode.Uri) => openFile(uri)),
    vscode.commands.registerCommand("edgewave.newSound", (file?: string) => newSound(file)),
    vscode.commands.registerCommand("edgewave.newDeskSound", () => newDeskSound()),
    vscode.commands.registerCommand("edgewave.elevenlabs.setKey", () => voices.setKey()),
    vscode.commands.registerCommand("edgewave.elevenlabs.clearKey", () => voices.clearKey()),
    // EDGEwave Voice, the REDnode package: install it in the game and name its voices.
    vscode.commands.registerCommand("edgewave.rednodeVoice", async () => {
      try {
        await voicesForRednode(context, voices, log);
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEwave: ${(e as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("edgewave.elevenlabs.voices", async () => {
      try {
        await voices.manageVoices();
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEwave: ${(e as Error).message}`);
      }
    }),
  );
  context.subscriptions.push(
    // The Desk (the Sounds view until 0.3, its id kept), the Project and the Library.
    desk.query.attach(vscode.window.createTreeView("edgewave.sounds", { treeDataProvider: desk }) as vscode.TreeView<unknown>),
    project.query.attach(vscode.window.createTreeView("edgewave.project", { treeDataProvider: project }) as vscode.TreeView<unknown>),
    // Filter on every view, Search on Game Assets (src/viewQuery.ts, the EDGE tools' rule of 2026-12-20).
    ...([["desk", desk.query], ["project", project.query], ["library", library.query], ["gameAssets", assets.query]] as const).flatMap(([key, q]) => [
      vscode.commands.registerCommand(`edgewave.${key}.filter`, () => q.askFilter()),
      // The same, wearing the filled funnel while a filter is on (the EDGE tools' rule, 2026-12-25).
      vscode.commands.registerCommand(`edgewave.${key}.filterOn`, () => q.askFilter()),
      vscode.commands.registerCommand(`edgewave.${key}.clearFilter`, () => q.setFilter(undefined)),
    ]),
    vscode.commands.registerCommand("edgewave.gameAssets.search", () => assets.askSearch()),
    // The same, wearing the filled magnifier while a search is on (the EDGE tools' rule, 2026-12-28).
    vscode.commands.registerCommand("edgewave.gameAssets.searchOn", () => assets.askSearch()),
    vscode.commands.registerCommand("edgewave.gameAssets.clearSearch", () => assets.query.setSearch(undefined)),
    vscode.commands.registerCommand("edgewave.soundSearch", (query?: unknown) => soundSearch.show(typeof query === "string" ? query : assets.searchText)),
    libraryTree,
    vscode.commands.registerCommand("edgewave.forgetRecent", (node) => desk.forget(node)),
    vscode.commands.registerCommand("edgewave.clearRecent", () => desk.clearRecent()),
    // With no folder, VS Code's own Open Folder dialog.
    vscode.commands.registerCommand("edgewave.openFolder", () => vscode.commands.executeCommand("vscode.openFolder")),
    // The Project view's Project sounds: hear one, copy its name for a quest or script, show its WAV.
    vscode.commands.registerCommand("edgewave.hearSound", async (n?: NamedItem) => {
      if (!n) return;
      try {
        const r = await events.play(n.name, n.dir);
        if (!r.ok) void vscode.window.showInformationMessage(`EDGEwave: ${r.reason}`);
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEwave: ${(e as Error).message}`);
      }
    }),
    // A sound another tool played with playEvent's show: false (#8).
    vscode.commands.registerCommand("edgewave.stopSound", () => events.stop()),
    vscode.commands.registerCommand("edgewave.copySoundName", async (n?: NamedItem) => {
      if (!n) return;
      await vscode.env.clipboard.writeText(n.name);
      vscode.window.setStatusBarMessage(`EDGEwave: copied ${n.name}`, 3000);
    }),
    vscode.commands.registerCommand("edgewave.revealSound", (n?: NamedItem) => n?.file && vscode.commands.executeCommand("revealInExplorer", vscode.Uri.file(path.join(n.dir, n.file)))),
    vscode.commands.registerCommand("edgewave.voiceLines", () => openRecordedQuest(voiceLines)),
    // Game Assets: the game's sounds only.
    assets.query.attach(vscode.window.createTreeView("edgewave.gameAssets", { treeDataProvider: assets }) as vscode.TreeView<unknown>, (e) => openKey(e as AssetNode)),
    vscode.commands.registerCommand("edgewave.gameAssets.refresh", () => assets.refresh()),
    vscode.commands.registerCommand("edgewave.hearGameSound", (n?: AssetNode) => assets.hear(n)),
    vscode.commands.registerCommand("edgewave.playGameSound", (n?: AssetNode) => assets.play(n)),
    vscode.commands.registerCommand("edgewave.playInGame", (n?: AssetNode) => assets.playInGame(n)),
    vscode.commands.registerCommand("edgewave.openGameSound", (n?: AssetNode) => assets.open(n)),
    vscode.commands.registerCommand("edgewave.addGameSound", (n?: AssetNode) => assets.addToOpen(n)),
    vscode.commands.registerCommand("edgewave.copyGameName", (n?: AssetNode) => assets.copyName(n)),
    vscode.commands.registerCommand("edgewave.connectAssistant", () => connectAssistant(context, (l) => log.appendLine(l), () => log.show(true))),
  );
  registerWiki(context);
  registerDeskCommands(context, { desk, project, library, libraryTree, events, log: (l) => log.appendLine(l) });
  // A development (F5) build leaves the assistants' server file alone at start, so an F5 window does not change the
  // server the modder's assistant runs (EDGEfx's pattern, point b); Connect an Assistant puts it in place once a row is
  // picked.
  if (context.extensionMode !== vscode.ExtensionMode.Development) installServer(context.extensionPath, (l) => log.appendLine(l));
  context.subscriptions.push(...registerWithEditor(context, version, (l) => log.appendLine(l)));
  context.subscriptions.push(
    vscode.commands.registerCommand("edgewave.characterVoices", async () => {
      try {
        await speaker.manage();
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEwave: ${(e as Error).message}`);
      }
    }),
  );
  return makeApi(version, voiceLines, events, speaker, (l) => log.appendLine(l));
}

/** Voice Lines on a quest voiced before: its lines as voice.json has them (EDGEquest opens it with the story's). */
async function openRecordedQuest(voiceLines: VoiceLines): Promise<void> {
  const roots = vscode.workspace.workspaceFolders?.map((f) => f.uri.fsPath) ?? [];
  const quests = roots.flatMap((root) => {
    const dir = path.join(root, "source", "raw", "edgewave", "voice");
    return fs.existsSync(dir) ? fs.readdirSync(dir).filter((q) => fs.existsSync(path.join(dir, q, "voice.json"))).map((quest) => ({ root, quest })) : [];
  });
  if (!quests.length) {
    void vscode.window.showInformationMessage("EDGEwave: no quest has voice lines here yet. EDGEquest's Storyboard hands a quest's lines to Voice Lines (its Generate buttons).");
    return;
  }
  const pick = quests.length === 1 ? quests[0] : (await vscode.window.showQuickPick(quests.map((q) => ({ label: q.quest, description: q.root, q })), { title: "EDGEwave: Voice Lines for which quest?" }))?.q;
  if (!pick) return;
  const record = loadRecord(pick.root, pick.quest);
  const lines: VoiceLine[] = Object.entries(record.lines).map(([id, l]) => ({ id, scene: l.scene, speaker: l.speaker, text: l.text, say: l.say, direction: l.direction, both: !!l.male || isV(l.speaker) }));
  void voiceLines.open({ projectDir: pick.root, quest: pick.quest, lines });
}

export function deactivate(): void {}
