// A4 step 2: the Sound Search tab. One search over the game's voice lines and sound events (src/soundSearch.ts), with
// field terms, V's gender, paging and a details pane whose links search again (a line's speaker, quest or scene; an
// event's tags). Its page is webview/soundSearch.ts. The voice lines come from the voice index (src/voIndexHost.ts),
// the events from REDcode's sound index and the game's event list (Game Assets' list); playing and opening go through
// Game Assets, as its rows do.

import * as vscode from "vscode";
import { chosenWords, wemPath } from "./bankIndex";
import type { BankIndexHost } from "./bankIndexHost";
import type { MetaIndexHost } from "./metaIndexHost";
import type { AssetNode, GameAssets } from "./gameAssets";
import { facets, hitView, isMusic, pageOf, parseQuery, prepareLines, searchSounds, type EventItem, type PreparedLine } from "./soundSearch";
import type { SoundEvents } from "./soundEvents";
import type { VoIndex } from "./voIndex";
import type { VoiceIndex } from "./voIndexHost";

const PageSize = 50;

type FromPage =
  | { type: "ready" }
  | { type: "search"; q: string; kind: "all" | "line" | "event"; gender: "f" | "m"; page: number }
  | { type: "playLine"; path: string; title?: string }
  | { type: "openLine"; path: string }
  | { type: "playEvent"; hash: number; sound?: number }
  | { type: "openEvent"; hash: number; sound?: number }
  | { type: "playGame"; hash: number }
  | { type: "copy"; text: string };

export class SoundSearch {
  private panel?: vscode.WebviewPanel;
  private lines?: { index: VoIndex; prepared: PreparedLine[] };
  private events?: Promise<EventItem[]>;
  private pending?: string;
  private seq = 0;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly voices: VoiceIndex,
    private readonly assets: GameAssets,
    private readonly sounds: SoundEvents,
    private readonly log: (line: string) => void,
    private readonly bank: BankIndexHost,
    private readonly meta: MetaIndexHost,
  ) {}

  /** Opens the tab, or brings it forward; with a query, searches it. */
  show(query?: string): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Active);
      if (query) void this.panel.webview.postMessage({ type: "query", q: query });
      return;
    }
    this.pending = query;
    const media = vscode.Uri.joinPath(this.context.extensionUri, "media");
    const dist = vscode.Uri.joinPath(this.context.extensionUri, "dist");
    const panel = vscode.window.createWebviewPanel("edgewave.soundSearch", "Sound Search", vscode.ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [media, dist],
    });
    // A tab's icon is drawn as an image, so it cannot take the theme's colour: one for dark themes, one for light.
    panel.iconPath = { dark: vscode.Uri.joinPath(this.context.extensionUri, "images", "tab-dark.svg"), light: vscode.Uri.joinPath(this.context.extensionUri, "images", "tab-light.svg") };
    this.panel = panel;
    const nonce = Math.random().toString(36).slice(2);
    const css = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, "soundSearch.css"));
    const buttons = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, "buttons.css"));
    const js = panel.webview.asWebviewUri(vscode.Uri.joinPath(dist, "soundSearch.js"));
    panel.webview.html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${panel.webview.cspSource}; script-src 'nonce-${nonce}';">
<link rel="stylesheet" href="${css}"><link rel="stylesheet" href="${buttons}"></head>
<body><div id="app"></div><script nonce="${nonce}" src="${js}"></script></body></html>`;
    panel.webview.onDidReceiveMessage((m: FromPage) => this.handle(m).catch((e) => this.send({ type: "error", message: (e as Error).message })));
    panel.onDidDispose(() => (this.panel = undefined));
  }

  private send(m: unknown): void {
    void this.panel?.webview.postMessage(m);
  }

  private async handle(m: FromPage): Promise<void> {
    switch (m.type) {
      case "ready":
        if (this.pending) this.send({ type: "query", q: this.pending });
        this.pending = undefined;
        return;
      case "search":
        return this.search(m);
      case "playLine":
        return this.assets.hear(this.lineNode(m.path));
      case "openLine":
        return this.assets.open(this.lineNode(m.path));
      case "playEvent":
      case "openEvent": {
        const e = (await this.eventItems()).find((x) => x.hash === m.hash);
        if (!e) return;
        if (!e.sounds.length && e.wem?.length) {
          // No Opus recording, but .wem files in the media folder (a music cue's tracks; A4 step 3): heard here, as a voice line is.
          if (m.type === "openEvent") return this.assets.open(this.lineNode(wemPath(m.sound ?? e.wem[0])));
          const picked = m.sound !== undefined ? [m.sound] : e.wem;
          const why = await this.sounds.hear(e.name, picked.slice(0, 12).map((id) => ({ ref: { path: wemPath(id) }, label: String(id) })), [e.chosen ?? "", "From the game's sound banks: the files this event plays, without the game's mixing."].filter(Boolean));
          if (why) void vscode.window.showWarningMessage(`EDGEwave: REDcode could not read ${e.name}'s files: ${why}`);
          return;
        }
        if (!e.sounds.length) {
          // No recording in REDcode's index (music, and events made in Wwise's banks): the running game plays it.
          if (m.type === "openEvent") {
            void vscode.window.showInformationMessage(`EDGEwave: ${e.name} has no recording in the game's sound index to open (music and most voice events live in Wwise's banks).`);
            return;
          }
          const r = await this.sounds.play(e.name, undefined, true, true);
          if (!r.ok) void vscode.window.showWarningMessage(`EDGEwave: ${r.reason}`);
          else vscode.window.setStatusBarMessage(`EDGEwave: ${e.name} plays in the game`, 4000);
          return;
        }
        const event = { hash: e.hash, name: e.name, named: true, tags: e.tags, sounds: e.sounds };
        const i = m.sound === undefined ? -1 : e.sounds.indexOf(m.sound);
        const n: AssetNode = i >= 0 ? { kind: "variation", event, soundHash: e.sounds[i], index: i } : { kind: "event", event };
        return m.type === "playEvent" ? this.assets.hear(n) : this.assets.open(n);
      }
      case "playGame": {
        const e = (await this.eventItems()).find((x) => x.hash === m.hash);
        if (!e) return;
        const r = await this.sounds.play(e.name, undefined, true, true);
        if (!r.ok) void vscode.window.showWarningMessage(`EDGEwave: ${r.reason}`);
        else vscode.window.setStatusBarMessage(`EDGEwave: ${e.name} plays in the game`, 4000);
        return;
      }
      case "copy":
        await vscode.env.clipboard.writeText(m.text);
        vscode.window.setStatusBarMessage(`EDGEwave: copied ${m.text}`, 3000);
        return;
    }
  }

  private lineNode(path: string): AssetNode {
    return { kind: "file", file: { hash: "", name: path, size: 0, archive: "" }, inFilter: false };
  }

  /** The game's events: REDcode's sound effects with their recordings, then the game's list's other names. */
  private eventItems(): Promise<EventItem[]> {
    this.events ??= (async () => {
      const out = new Map<number, EventItem>();
      try {
        for (const e of await this.assets.soundEffects()) out.set(e.hash, { name: e.name, hash: e.hash, tags: e.tags, sounds: e.sounds, music: isMusic(e.name, e.tags) });
      } catch (err) {
        this.log(`Sound Search: REDcode's sound index: ${(err as Error).message}`);
      }
      for (const e of await this.sounds.events().catch(() => [])) {
        const had = out.get(e.hash);
        const tags = [...new Set([...(had?.tags ?? []), ...e.tags])];
        out.set(e.hash, { name: e.name, hash: e.hash, tags, sounds: had?.sounds ?? [], music: isMusic(e.name, tags) });
      }
      // A4 step 3: each event's sounds from the game's banks, when this REDbridge can read them (else as before).
      if ((await this.bank.ensure()) !== undefined)
        for (const item of out.values()) {
          const b = this.bank.event(item.hash);
          if (!b) continue;
          item.media = b.m;
          item.wem = b.m.filter((m) => this.bank.isWem(m));
          item.chosen = chosenWords(b);
        }
      // A5: the things and radio stations that play each event, from the game's audio metadata.
      if ((await this.meta.ensure()) !== undefined)
        for (const item of out.values()) {
          const used = this.meta.usesOf(item.name);
          if (used) item.used = used;
        }
      return [...out.values()];
    })().catch((e) => {
      this.events = undefined;
      throw e;
    });
    return this.events;
  }

  private async lineItems(): Promise<{ prepared: PreparedLine[]; note?: string }> {
    let index = this.voices.known();
    if (!index || !this.lines) {
      this.send({ type: "busy", text: "Reading the game's voice lines and subtitles…" });
      index = await this.voices.ensure();
    }
    if (!index) return { prepared: [], note: "No voice lines yet: open a REDcode project, so EDGEwave can read them from your game (once for each game version)." };
    if (this.lines?.index !== index) this.lines = { index, prepared: prepareLines(index.lines) };
    return { prepared: this.lines.prepared };
  }

  private async search(m: Extract<FromPage, { type: "search" }>): Promise<void> {
    const seq = ++this.seq;
    const parsed = parseQuery(m.q);
    if (!parsed.terms.length) {
      this.send({ type: "results", seq, q: m.q, total: 0, page: 1, pages: 1, hits: [], facets: [], unknown: [] });
      return;
    }
    const [lines, events] = await Promise.all([m.kind === "event" ? { prepared: [] } : this.lineItems(), m.kind === "line" ? [] : this.eventItems().catch(() => [])]);
    if (seq !== this.seq) return;
    const hits = searchSounds({ lines: lines.prepared, events }, parsed, { kind: m.kind });
    const p = pageOf(hits, m.page, PageSize);
    this.send({
      type: "results",
      seq,
      q: m.q,
      total: p.total,
      page: p.page,
      pages: p.pages,
      size: PageSize,
      hits: p.items.map((h) => hitView(h, m.gender)),
      facets: facets(hits, parsed),
      unknown: parsed.unknown,
      note: "note" in lines ? lines.note : undefined,
    });
  }
}
