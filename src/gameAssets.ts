// The Game Assets view in EDGEwave's container: the game's sounds only, so a modder finds a sound without
// going to REDcode's Game Assets and back. Three groups:
//   Sound effects  REDcode's sound index (each event's variations, Opus in the .opuspak files), named from the
//                  game's own event list (src/events.ts), grouped by the parts of their names
//   Voice lines    the .wem files in base\ and ep1\localization\<language>\vo, vo_holocall, vo_helmet and
//                  vo_rewinded, for the languages installed; big folders grouped by name parts (judy, judy_q307)
//   Music and streamed sounds  base\sound\soundbanks\media: Wwise's streamed .wem files, named by number
// A click plays the sound in the Hear panel; inline, Open in EDGEwave, Add to the Open Sound, Copy Name.
// Filter and Search, as every EDGE tool's views have them (src/viewQuery.ts): Search finds by loose words, in an
// event's name or its tags and in file names, and decides what the view shows; Filter narrows that to the exact words
// or * pattern typed, keeping the tree. Folders come from REDcode's REDbridge (archive.tree, archive.search), one level
// per request; with a filter or a search, the voice lines' folders are those holding a hit.

import * as vscode from "vscode";
import { formatSize, groupByParts, isAudioFile, isVoiceFolder } from "./assetTree";
import { looksLikeVoice, type Source } from "./doc";
import type { SoundEditorProvider } from "./editor";
import { redcode, type GameFileInfo, type SoundEventInfo, type SoundRef } from "./redcode";
import { eventNotes, type SoundEvents } from "./soundEvents";
import { ViewQuery } from "./viewQuery";
import { lineScorer, searchLines, type VoLine } from "./voIndex";
import type { VoiceIndex } from "./voIndexHost";
import { wemPath } from "./bankIndex";
import type { BankIndexHost } from "./bankIndexHost";

/** A sound effect event, named from the game's list when REDcode's index has no name. */
interface SfxEvent {
  hash: number;
  name: string;
  named: boolean;
  tags: string[];
  sounds: number[];
}

type Root = "sfx" | "voice" | "media";

/** What the view shows with a search or a filter on: each list after the filter, and how many the search gave before it. */
interface Found {
  events: SfxEvent[];
  voice: GameFileInfo[];
  media: GameFileInfo[];
  capped: boolean;
  /** Too few letters to look through the files. */
  short: boolean;
  before: { events: number; voice: number; media: number };
  /** With a search: each voice line file's score (lower-case path), its name's words and its line's (lineScorer). */
  rank?: Map<string, number>;
}

export type AssetNode =
  | { kind: "root"; root: Root }
  | { kind: "sfxGroup"; prefix: string; count: number }
  | { kind: "event"; event: SfxEvent }
  | { kind: "variation"; event: SfxEvent; soundHash: number; index: number }
  | { kind: "voiceRoot"; path: string; label: string }
  | { kind: "language"; path: string; name: string; files: number }
  | { kind: "folder"; path: string; name: string; files: number }
  | { kind: "fileGroup"; folder: string; prefix: string; count: number }
  | { kind: "file"; file: GameFileInfo; inFilter?: boolean }
  | { kind: "note"; id: string; text: string };

const MediaFolder = "base\\sound\\soundbanks\\media";
/** The most files one of the bridge's searches returns: its own limit. */
const SearchCap = 5000;
const Most = 400;

const baseName = (p: string) => p.split("\\").pop() ?? p;

/** What a voice line's file says: male V's words for the male file when they differ. */
const sayOf = (l: VoLine, file: string) => (l.textM && l.m && l.m.toLowerCase() === file.toLowerCase() ? l.textM : l.text);
/** Who says a line, and where. */
const whereSaid = (l: VoLine) => [l.speaker && `Said by ${l.speaker}`, l.quest && `quest ${l.quest}`, `scene ${l.scene}`, l.group && `(${l.group})`].filter(Boolean).join(", ");

/** A row's key for its open state, the same with or without a query (src/viewQuery.ts). */
export function openKey(n: AssetNode): string | undefined {
  switch (n.kind) {
    case "root": return `root:${n.root}`;
    case "sfxGroup": return `sfxGroup:${n.prefix}`;
    case "fileGroup": return `fileGroup:${n.folder}:${n.prefix}`;
    case "event": return `event:${n.event.hash}`;
    case "voiceRoot": case "language": case "folder": return `${n.kind}:${n.path.toLowerCase()}`;
    default: return undefined;
  }
}
const folderOf = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf("\\")));

export class GameAssets implements vscode.TreeDataProvider<AssetNode> {
  private readonly changed = new vscode.EventEmitter<AssetNode | undefined>();
  readonly onDidChangeTreeData = this.changed.event;
  private sfxEvents?: Promise<SfxEvent[]>;
  private readonly folders = new Map<string, Promise<GameFileInfo[]>>();
  readonly query = new ViewQuery("gameAssets", "the game's sounds", () => {
    this.found = undefined;
    this.changed.fire(undefined);
  });
  private found?: Promise<Found>;

  constructor(
    private readonly events: SoundEvents,
    private readonly editor: SoundEditorProvider,
    private readonly voices?: VoiceIndex,
    private readonly bank?: BankIndexHost,
  ) {}

  /** Event names by their Wwise hash, from the game's list: for a media file's row, the events that play it (A4 step 3). */
  private names?: Map<number, string>;
  private async eventNames(): Promise<Map<number, string>> {
    this.names ??= new Map((await this.events.events().catch(() => [])).map((e) => [e.hash, e.name]));
    return this.names;
  }

  /** A media file's id (base\sound\soundbanks\media\<id>.wem), or undefined for any other path. */
  private mediaId(file: string): number | undefined {
    const m = /^base\\sound\\soundbanks\\media\\(\d+)\.wem$/i.exec(file);
    return m ? Number(m[1]) : undefined;
  }

  refresh(): void {
    this.sfxEvents = undefined;
    this.folders.clear();
    this.found = undefined;
    this.changed.fire(undefined);
  }

  get pattern(): string | undefined {
    return this.query.filter?.pattern;
  }

  private async bridge() {
    const b = (await redcode()).bridge();
    if (!b || typeof b.tree !== "function") throw new Error("REDcode's REDbridge is not running: open a REDcode project, or start it from REDcode");
    return b;
  }

  /** The sound effect events as this view lists them, for Sound Search (src/soundSearchPanel.ts). */
  soundEffects(): Promise<SfxEvent[]> {
    return this.sfx();
  }

  /** REDcode's sound effect events, each with a name: REDcode's, else the game's event list's, else its hash. */
  private sfx(): Promise<SfxEvent[]> {
    this.sfxEvents ??= (async () => {
      const { events } = await (await redcode()).soundIndex();
      const names = new Map((await this.events.events().catch(() => [])).map((e) => [e.hash, e.name]));
      const out = events
        .filter((e: SoundEventInfo) => e.sounds.length)
        .map((e): SfxEvent => {
          const name = e.name ?? names.get(e.hash);
          return { hash: e.hash, name: name ?? `event ${e.hash}`, named: !!name, tags: e.tags, sounds: e.sounds };
        });
      return out.sort((a, b) => Number(!a.named) - Number(!b.named) || a.name.localeCompare(b.name));
    })().catch((e) => {
      this.sfxEvents = undefined;
      throw e;
    });
    return this.sfxEvents;
  }

  /** A folder's audio files, from the bridge once. */
  private files(folder: string): Promise<GameFileInfo[]> {
    let p = this.folders.get(folder);
    if (!p) {
      p = this.bridge()
        .then((b) => b.tree(folder))
        .then((t) => t.files.filter((f) => isAudioFile(f.name)));
      p.catch(() => this.folders.delete(folder));
      this.folders.set(folder, p);
    }
    return p;
  }

  /**
   * What the view shows with a search or a filter on. Events: the search's hits (by name, tags or hash), best first,
   * or all; then the filter's exact words. Files: what the bridge's search finds for each searched word (or the
   * filter's longest fragment), then the filter's exact words.
   */
  private results(): Promise<Found> {
    this.found ??= (async () => {
      const { search, filter } = this.query;
      const all = await this.sfx().catch(() => []);
      const scored = search ? all.map((e) => ({ e, n: search.score(e.name, e.tags) + (search.words.includes(String(e.hash)) || e.sounds.some((x) => search.words.includes(String(x))) ? 1 : 0) })).filter((x) => x.n > 0) : [];
      const base = search ? scored.sort((a, b) => b.n - a.n || a.e.name.localeCompare(b.e.name)).map((x) => x.e) : all;
      const events = filter ? base.filter((e) => filter.test(e.name) || filter.seed === String(e.hash) || e.sounds.some((x) => String(x) === filter.seed)) : base;
      const words = search ? search.words.filter((w) => w.length >= 2) : [];
      const seeds = [...new Set([...words, ...(filter && filter.seed.length >= 2 ? [filter.seed] : [])])];
      let files: GameFileInfo[] = [];
      let capped = false;
      if (seeds.length) {
        const b = await this.bridge();
        const seen = new Set<string>();
        for (const seed of seeds) {
          const r = await b.search(seed, SearchCap);
          capped ||= r.total > r.items.length;
          for (const x of r.items) {
            const name = x.name.toLowerCase();
            if (!isAudioFile(x.name) || seen.has(name) || (search && !words.some((w) => name.includes(w)))) continue;
            seen.add(name);
            files.push(x);
          }
        }
      }
      if (search && this.voices) {
        const index = await this.voices.ensure();
        if (index) {
          const seen = new Set(files.map((x) => x.name.toLowerCase()));
          for (const l of searchLines(index, search)) for (const w of [l.f, l.m]) if (w && !seen.has(w.toLowerCase())) (seen.add(w.toLowerCase()), files.push({ hash: "", name: w, size: 0, archive: "" }));
        }
      }
      // A music or streamed file found by the name of an event that plays it (A4 step 3: q307_coma finds the cue's tracks).
      if (search && this.bank && (await this.bank.ensure())) {
        const names = await this.eventNames();
        const seen = new Set(files.map((x) => x.name.toLowerCase()));
        for (const [hash, name] of names) {
          if (search.score(name) < search.words.length) continue;
          for (const m of this.bank.event(hash)?.m ?? []) {
            const file = wemPath(m);
            if (this.bank.isWem(m) && !seen.has(file.toLowerCase())) (seen.add(file.toLowerCase()), files.push({ hash: "", name: file, size: 0, archive: "" }));
          }
        }
      }
      // The places the view has without a query, so a query only narrows it: voice lines under a localization folder,
      // music and streamed sounds in the media folder itself. Any other .wem is not in the view.
      const isVoice = (x: GameFileInfo) => /^(base|ep1)\\localization\\/i.test(x.name);
      const isMedia = (x: GameFileInfo) => x.name.toLowerCase().startsWith(MediaFolder + "\\") && !x.name.slice(MediaFolder.length + 1).includes("\\");
      const before = { events: base.length, voice: files.filter(isVoice).length, media: files.filter(isMedia).length };
      if (filter) files = files.filter((x) => filter.test(x.name));
      const voice = files.filter(isVoice);
      let rank: Map<string, number> | undefined;
      if (search) {
        const said = lineScorer(search);
        rank = new Map(voice.map((x) => {
          const line = this.voices?.lineOf(x.name);
          return [x.name.toLowerCase(), search.score(baseName(x.name)) + (line ? said(line) : 0)];
        }));
      }
      return { events, voice, media: files.filter(isMedia), capped, short: !seeds.length, before, rank };
    })();
    return this.found;
  }

  /**
   * With a search, the voice line folders come best first, by their best hit, so the best lines are on top (the
   * nightly run of 2026-12-24: Judy's q307 lines came after Base game's by name). Without, by name.
   */
  private async bestFirst<T>(items: T[], filesOf: (x: T) => GameFileInfo[]): Promise<T[]> {
    const { rank } = await this.results();
    if (!rank || !this.query.search) return items;
    const best = new Map(items.map((x) => [x, Math.max(0, ...filesOf(x).map((f) => rank.get(f.name.toLowerCase()) ?? 0))]));
    return [...items].sort((a, b) => best.get(b)! - best.get(a)!);
  }

  /** A search's voice line files in a folder: one list, best first, as the sound effects (grouping would hide the order). */
  private async rankedFiles(list: GameFileInfo[], folder: string): Promise<AssetNode[]> {
    const { rank } = await this.results();
    const score = (x: GameFileInfo) => rank?.get(x.name.toLowerCase()) ?? 0;
    const sorted = [...list].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
    const best = sorted.slice(0, Most).map((file): AssetNode => ({ kind: "file", file, inFilter: false }));
    return sorted.length > Most ? [...best, { kind: "note", id: `more:${folder}`, text: `The best ${Most} of ${sorted.length.toLocaleString("en-US")} hits: a filter, or another word, narrows them` }] : best;
  }

  /** The hit files under a folder of the voice lines (base\localization, a language, or a vo folder). */
  private async voiceHits(folder: string): Promise<GameFileInfo[]> {
    const p = folder.toLowerCase() + "\\";
    return (await this.results()).voice.filter((x) => x.name.toLowerCase().startsWith(p));
  }

  async getChildren(n?: AssetNode): Promise<AssetNode[]> {
    try {
      return await this.children(n);
    } catch (e) {
      return [{ kind: "note", id: `error:${n ? JSON.stringify(n).slice(0, 80) : "root"}`, text: (e as Error).message }];
    }
  }

  private async children(n?: AssetNode): Promise<AssetNode[]> {
    if (!n) return (["sfx", "voice", "media"] as Root[]).map((root) => ({ kind: "root", root }));
    const q = this.query;
    switch (n.kind) {
      case "root": {
        if (q.active) {
          const r = await this.results();
          if (n.root === "sfx") {
            if (!r.events.length) return [{ kind: "note", id: "none:sfx", text: q.emptyNote(r.before.events, "sound effect") ?? "No sound effect" }];
            // A search's hits come best first, in one list: grouping them by name would hide the order.
            if (q.search) {
              const best = r.events.slice(0, Most).map((event): AssetNode => ({ kind: "event", event }));
              return r.events.length > Most ? [...best, { kind: "note", id: "more:sfx", text: `The best ${Most} of ${r.events.length.toLocaleString("en-US")} hits: a filter, or another word, narrows them` }] : best;
            }
            return this.sfxLevel(r.events, "") ?? [];
          }
          if (r.short) return [{ kind: "note", id: `short:${n.root}`, text: "Type at least two letters to look through the files" }];
          // With a filter alone, the files counted before it come from a search for its own words, but the full lists
          // are never empty: so the filter is what emptied them.
          const filesBefore = (n: number) => (q.search ? n : 1);
          const capped: AssetNode[] = r.capped ? [{ kind: "note", id: `capped:${n.root}`, text: `A search stopped at ${SearchCap.toLocaleString("en-US")} files: a longer word, or a filter, shows the rest` }] : [];
          if (n.root === "media") {
            const out = this.fileLevel(r.media, "found:media", "", true);
            return out.length ? [...out, ...capped] : [{ kind: "note", id: "none:media", text: q.emptyNote(filesBefore(r.before.media), "music or streamed sound") ?? "None" }, ...capped];
          }
          const roots = (["base\\localization", "ep1\\localization"] as const).filter((p) => r.voice.some((x) => x.name.toLowerCase().startsWith(p)));
          if (!roots.length) return [{ kind: "note", id: "none:voice", text: q.emptyNote(filesBefore(r.before.voice), "voice line") ?? "None" }, ...capped];
          const ordered = await this.bestFirst([...roots], (p) => r.voice.filter((x) => x.name.toLowerCase().startsWith(p)));
          return [...ordered.map((p): AssetNode => ({ kind: "voiceRoot", path: p, label: p.startsWith("ep1") ? "Phantom Liberty" : "Base game" })), ...capped];
        }
        if (n.root === "sfx") return this.sfxLevel(await this.sfx(), "") ?? [];
        if (n.root === "media") {
          // The names of the events that play each file (A4 step 3): the bank index, made or checked once, and the game's event list.
          if (this.bank) await Promise.all([this.bank.ensure(), this.eventNames()]);
          return this.fileLevel(await this.files(MediaFolder), MediaFolder, "");
        }
        return [
          { kind: "voiceRoot", path: "base\\localization", label: "Base game" },
          { kind: "voiceRoot", path: "ep1\\localization", label: "Phantom Liberty" },
        ];
      }
      case "sfxGroup":
        return this.sfxLevel(q.active ? (await this.results()).events : await this.sfx(), n.prefix) ?? [];
      case "event":
        return n.event.sounds.map((soundHash, index) => ({ kind: "variation", event: n.event, soundHash, index }));
      case "voiceRoot": {
        if (q.active) {
          // The languages holding a hit, then their vo folders: the tree the view has without a query, narrowed.
          const hits = await this.voiceHits(n.path);
          const langs = await this.bestFirst([...new Set(hits.map((x) => x.name.split("\\")[2]))].sort(), (name) => hits.filter((x) => x.name.split("\\")[2] === name));
          return langs.map((name): AssetNode => ({ kind: "language", path: `${n.path}\\${name}`, name, files: hits.filter((x) => x.name.split("\\")[2] === name).length }));
        }
        const b = await this.bridge();
        const langs = (await b.tree(n.path)).folders;
        // Only the languages with voice lines installed (their vo folders).
        const withVoice = await Promise.all(
          langs.map(async (l) => {
            const vo = (await b.tree(l.path)).folders.filter((x) => isVoiceFolder(x.name));
            return vo.length ? ({ kind: "language", path: l.path, name: l.name, files: vo.reduce((s, x) => s + x.files, 0) } as AssetNode) : undefined;
          }),
        );
        const out = withVoice.filter((x): x is AssetNode => !!x);
        return out.length ? out : [{ kind: "note", id: `novoice:${n.path}`, text: "No voice lines installed here" }];
      }
      case "language":
        if (q.active) {
          const hits = await this.voiceHits(n.path);
          const vo = await this.bestFirst([...new Set(hits.map((x) => x.name.split("\\")[3]))].sort(), (name) => hits.filter((x) => x.name.split("\\")[3] === name));
          return vo.map((name): AssetNode => ({ kind: "folder", path: `${n.path}\\${name}`, name, files: hits.filter((x) => x.name.split("\\")[3] === name).length }));
        }
        return (await (await this.bridge()).tree(n.path)).folders.filter((x) => isVoiceFolder(x.name)).map((x) => ({ kind: "folder", path: x.path, name: x.name, files: x.files }));
      case "folder":
        if (q.active) {
          const here = (await this.voiceHits(n.path)).filter((x) => x.name.split("\\").length === n.path.split("\\").length + 1);
          return q.search ? this.rankedFiles(here, n.path) : this.fileLevel(here, `found:${n.path}`, "");
        }
        return this.fileLevel(await this.files(n.path), n.path, "");
      case "fileGroup": {
        if (n.folder.startsWith("found:")) {
          const where = n.folder.slice("found:".length);
          const list = where === "media" ? (await this.results()).media : (await this.voiceHits(where)).filter((x) => x.name.split("\\").length === where.split("\\").length + 1);
          return this.fileLevel(list, n.folder, n.prefix, where === "media");
        }
        return this.fileLevel(await this.files(n.folder), n.folder, n.prefix);
      }
      default:
        return [];
    }
  }

  private sfxLevel(all: SfxEvent[], prefix: string): AssetNode[] | undefined {
    if (!all.length) return undefined;
    const g = groupByParts(all, (e) => e.name, prefix, Most);
    return [...g.groups.map((x): AssetNode => ({ kind: "sfxGroup", prefix: x.prefix, count: x.count })), ...g.items.map((event): AssetNode => ({ kind: "event", event }))];
  }

  private fileLevel(all: GameFileInfo[], folder: string, prefix: string, inFilter = false): AssetNode[] {
    const g = groupByParts(all, (x) => baseName(x.name), prefix, Most);
    return [
      ...g.groups.map((x): AssetNode => ({ kind: "fileGroup", folder, prefix: x.prefix, count: x.count })),
      ...g.items.sort((a, b) => a.name.localeCompare(b.name)).map((file): AssetNode => ({ kind: "file", file, inFilter })),
    ];
  }

  getTreeItem(n: AssetNode): vscode.TreeItem {
    const C = vscode.TreeItemCollapsibleState;
    switch (n.kind) {
      case "root": {
        const label = { sfx: "Sound effects", voice: "Voice lines", media: "Music and streamed sounds" }[n.root];
        const item = new vscode.TreeItem(label, this.query.state(openKey(n)!));
        item.id = `root:${n.root}:${this.query.stamp}`;
        item.iconPath = new vscode.ThemeIcon({ sfx: "symbol-event", voice: "comment", media: "music" }[n.root]);
        item.tooltip = {
          sfx: "The game's sound effects by event (REDcode's sound index): each event's variations. A quest, scene or script plays an event by its name",
          voice: "Spoken lines (.wem), by language, for the languages installed. The game names them <speaker>_<quest>_f_<id> (m for male V)",
          media: "Wwise's streamed sounds (.wem in base\\sound\\soundbanks\\media), mostly music and long sounds, named by number",
        }[n.root];
        return item;
      }
      case "sfxGroup":
      case "fileGroup": {
        // The shared start of the names inside, in full; the count after it, which the view cuts first when narrow.
        const item = new vscode.TreeItem(n.prefix, this.query.state(openKey(n)!));
        item.id = `${n.kind}:${n.kind === "fileGroup" ? n.folder : ""}:${n.prefix}:${this.query.stamp}`;
        item.description = `${n.count.toLocaleString("en-US")} ${n.kind === "sfxGroup" ? "events" : "files"}`;
        item.tooltip = `${n.count.toLocaleString("en-US")} ${n.kind === "sfxGroup" ? "events" : "files"} whose names start with ${n.prefix}_`;
        item.iconPath = new vscode.ThemeIcon("folder");
        return item;
      }
      case "event": {
        const e = n.event;
        const item = new vscode.TreeItem(e.name, e.sounds.length > 1 ? this.query.state(openKey(n)!, C.Collapsed) : C.None);
        item.id = `event:${e.hash}:${this.query.stamp}`;
        item.description = `${e.sounds.length} variation${e.sounds.length === 1 ? "" : "s"}${e.named ? "" : " · no name"}`;
        item.tooltip = `${e.name}\nevent ${e.hash}${e.tags.length ? `\n${e.tags.join(", ")}` : ""}\nClick to hear it`;
        item.iconPath = new vscode.ThemeIcon("symbol-event");
        item.contextValue = e.named ? "edgewave.gameEvent" : "edgewave.gameEventUnnamed";
        item.command = { command: "edgewave.hearGameSound", title: "Hear", arguments: [n] };
        return item;
      }
      case "variation": {
        const item = new vscode.TreeItem(`Variation ${n.index + 1}`, C.None);
        item.id = `variation:${n.event.hash}:${n.soundHash}:${this.query.stamp}`;
        item.description = String(n.soundHash);
        item.tooltip = `Sound ${n.soundHash} of ${n.event.name}\nClick to hear it`;
        item.iconPath = new vscode.ThemeIcon("pulse");
        item.contextValue = "edgewave.gameSound";
        item.command = { command: "edgewave.hearGameSound", title: "Hear", arguments: [n] };
        return item;
      }
      case "voiceRoot": {
        const item = new vscode.TreeItem(n.label, this.query.state(openKey(n)!));
        item.id = `voiceRoot:${n.path}:${this.query.stamp}`;
        item.iconPath = new vscode.ThemeIcon("folder");
        return item;
      }
      case "language": {
        const item = new vscode.TreeItem(n.name, this.query.state(openKey(n)!));
        item.id = `language:${n.path}:${this.query.stamp}`;
        item.description = n.files === 1 ? "1 line" : `${n.files.toLocaleString("en-US")} lines`;
        item.iconPath = new vscode.ThemeIcon("globe");
        return item;
      }
      case "folder": {
        const item = new vscode.TreeItem(n.name, this.query.state(openKey(n)!));
        item.id = `folder:${n.path}:${this.query.stamp}`;
        item.description = n.files.toLocaleString("en-US");
        item.tooltip = n.path;
        item.iconPath = new vscode.ThemeIcon("folder");
        return item;
      }
      case "file": {
        const item = new vscode.TreeItem(baseName(n.file.name), C.None);
        item.id = `file:${n.file.name}:${this.query.stamp}`;
        // A voice line shows what it says, from the voice index when it has been read (A4 step 1).
        const line = this.voices?.lineOf(n.file.name);
        const said = line ? sayOf(line, n.file.name) : undefined;
        const size = n.file.size ? formatSize(n.file.size) : "";
        // A music or streamed file says which events play it, from the game's banks (A4 step 3), when the index is there.
        const media = this.mediaId(n.file.name);
        const playedBy = media !== undefined && this.bank && this.names ? this.bank.eventsOf(media).map((h) => this.names!.get(h) ?? `event ${h}`) : [];
        const by = playedBy.length ? `${playedBy.slice(0, 2).join(", ")}${playedBy.length > 2 ? ` +${playedBy.length - 2}` : ""}` : "";
        item.description = [said ? `“${said.length > 90 ? `${said.slice(0, 89)}…` : said}”` : by || size, n.inFilter ? folderOf(n.file.name) : ""].filter(Boolean).join(" · ");
        item.tooltip = [n.file.name, said && `“${said}”`, line && whereSaid(line), playedBy.length ? `Played by ${playedBy.slice(0, 12).join(", ")}${playedBy.length > 12 ? ` and ${playedBy.length - 12} more` : ""}` : "", n.file.size ? `${formatSize(n.file.size)} in ${n.file.archive}` : "", "Click to hear it"].filter(Boolean).join("\n");
        item.iconPath = new vscode.ThemeIcon(looksLikeVoice(n.file.name) ? "comment" : "pulse");
        item.contextValue = "edgewave.gameSound";
        item.command = { command: "edgewave.hearGameSound", title: "Hear", arguments: [n] };
        return item;
      }
      case "note": {
        const item = new vscode.TreeItem(n.text, C.None);
        item.id = `note:${n.id}`;
        item.iconPath = new vscode.ThemeIcon("info");
        return item;
      }
    }
  }

  // ---- the commands --------------------------------------------------------------------------------------

  async hear(n?: AssetNode): Promise<void> {
    try {
      if (n?.kind === "event") {
        const game = (await this.events.events().catch(() => [])).find((e) => e.hash === n.event.hash);
        const notes = game ? eventNotes(game, n.event.sounds.length) : [`${n.event.sounds.length} recordings. Each play picks one, as the game does.`];
        const why = await this.events.hear(n.event.name, n.event.sounds.map((s) => ({ ref: { soundHash: s, eventHash: n.event.hash }, label: String(s) })), notes);
        if (why) throw new Error(`REDcode could not read ${n.event.name}'s sounds: ${why} (each one is in EDGEwave's output)`);
      } else if (n?.kind === "variation") {
        const why = await this.events.hear(`${n.event.name} · ${n.soundHash}`, [{ ref: { soundHash: n.soundHash, eventHash: n.event.hash }, label: `Variation ${n.index + 1}` }], [`Sound ${n.soundHash}, variation ${n.index + 1} of ${n.event.sounds.length}: the raw recording, without the game's effects.`]);
        if (why) throw new Error(`REDcode could not read sound ${n.soundHash}: ${why}`);
      } else if (n?.kind === "file") {
        const line = this.voices?.lineOf(n.file.name);
        const said = line ? sayOf(line, n.file.name) : undefined;
        const notes = [...(said ? [`“${said}”`, whereSaid(line!)] : []), n.file.name, ...(n.file.size ? [`${formatSize(n.file.size)} in ${n.file.archive}.`] : [])];
        const why = await this.events.hear(baseName(n.file.name), [{ ref: { path: n.file.name }, label: baseName(n.file.name) }], notes);
        if (why) throw new Error(`REDcode could not read ${baseName(n.file.name)}: ${why}`);
      }
    } catch (e) {
      void vscode.window.showErrorMessage(`EDGEwave: ${(e as Error).message}`);
    }
  }

  /** ▶ on a sound: plays it at once with no tab (an event: one of its variations); again while it plays stops it. */
  async play(n?: AssetNode): Promise<void> {
    const refs =
      n?.kind === "event"
        ? n.event.sounds.map((s) => ({ ref: { soundHash: s, eventHash: n.event.hash }, label: String(s) }))
        : n?.kind === "variation"
          ? [{ ref: { soundHash: n.soundHash, eventHash: n.event.hash }, label: String(n.soundHash) }]
          : n?.kind === "file"
            ? [{ ref: { path: n.file.name }, label: baseName(n.file.name) }]
            : [];
    if (!n || !refs.length) return;
    const name = n.kind === "file" ? baseName(n.file.name) : n.kind === "event" || n.kind === "variation" ? n.event.name : "";
    try {
      const r = await this.events.playQuiet(n.kind === "file" ? n.file.name : `${n.kind}:${refs.map((x) => x.label).join()}`, refs);
      if (!r.ok) {
        const hear = "Open in the Hear Tab";
        if ((await vscode.window.showWarningMessage(`EDGEwave: ${r.reason}`, hear)) === hear) await this.hear(n);
      } else if ("stopped" in r) vscode.window.setStatusBarMessage(`EDGEwave: stopped ${name}`, 2000);
      else vscode.window.setStatusBarMessage(`EDGEwave: playing ${name}${r.variations > 1 ? ` (${r.played}, one of ${r.variations})` : ""}; ▶ again stops it`, 4000);
    } catch (e) {
      void vscode.window.showErrorMessage(`EDGEwave: ${(e as Error).message}`);
    }
  }

  /** Play in the Game: the event in the running game, through REDnode's editor channel, with the game's mix. */
  async playInGame(n?: AssetNode): Promise<void> {
    if (n?.kind !== "event" && n?.kind !== "variation") return;
    const r = await this.events.playInGame(n.event.name);
    if (r.ok) vscode.window.setStatusBarMessage(`EDGEwave: playing ${n.event.name} in the game; EDGEwave: Stop Sound stops it`, 4000);
    else void vscode.window.showWarningMessage(`EDGEwave: ${r.reason}`);
  }

  /** The sound a node names, as edgewave.openSound and a track take it. */
  private ref(n?: AssetNode): { ref: SoundRef; source: Source; voice: boolean } | undefined {
    if (n?.kind === "event" || n?.kind === "variation") {
      const soundHash = n.kind === "variation" ? n.soundHash : n.event.sounds[0];
      return { ref: { soundHash, eventHash: n.event.hash }, source: { kind: "sfx", soundHash, eventHash: n.event.hash, eventName: n.event.named ? n.event.name : undefined }, voice: false };
    }
    if (n?.kind === "file") return { ref: { path: n.file.name }, source: { kind: "game", path: n.file.name }, voice: looksLikeVoice(n.file.name) };
    return undefined;
  }

  async open(n?: AssetNode): Promise<void> {
    const r = this.ref(n);
    if (r) await vscode.commands.executeCommand("edgewave.openSound", r.ref);
  }

  async addToOpen(n?: AssetNode): Promise<void> {
    const r = this.ref(n);
    if (!r) return;
    try {
      const name = await this.editor.addToOpen(r.source, r.voice);
      if (name) vscode.window.setStatusBarMessage(`EDGEwave: added to ${name} as a new track`, 4000);
      else {
        const pick = await vscode.window.showInformationMessage("No sound is open in EDGEwave to add it to. Open it in EDGEwave on its own, or create a sound first.", "Open in EDGEwave", "Create a Sound");
        if (pick === "Open in EDGEwave") await this.open(n);
        else if (pick === "Create a Sound") await vscode.commands.executeCommand("edgewave.newSound");
      }
    } catch (e) {
      void vscode.window.showErrorMessage(`EDGEwave: ${(e as Error).message}`);
    }
  }

  async copyName(n?: AssetNode): Promise<void> {
    const text = n?.kind === "event" ? n.event.name : n?.kind === "variation" ? String(n.soundHash) : n?.kind === "file" ? n.file.name : undefined;
    if (!text) return;
    await vscode.env.clipboard.writeText(text);
    vscode.window.setStatusBarMessage(`EDGEwave: copied ${text}`, 3000);
  }

  askFilter(): Promise<void> {
    return this.query.askFilter();
  }

  /** The view's search, if one is on: Open Sound Search starts from it. */
  get searchText(): string | undefined {
    return this.query.search?.text;
  }

  askSearch(): Promise<void> {
    return this.query.askSearch("Finds by loose words, any of which may match: in a sound effect's name or its tags (katana, melee, door), in file names (judy, q307), and in what a voice line says (breathe). Filter then narrows the hits");
  }
}
