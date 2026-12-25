// A4 step 1: the game's voice lines with their subtitles, so a search finds a line by what it says (the owner's plan,
// 2026-12-22). Built on the player's PC from the player's game, through REDcode's REDbridge, never from SoundDB's data:
//   <base|ep1>\localization\<lang>\voiceovermap*.json   a line's id (stringId) to its .wem, female and male
//   <base|ep1>\localization\<lang>\subtitles\subtitles.json   the scene files, each with its group (quest, open_world...)
//   each scene file                                     a line's id to its words, female and male
// Joined by the id. The languages: English, and the game's own subtitle language (UserSettings.json, /language).
// Kept in EDGEwave's folder (voice-index.json) and built again when the game's version changes. No VS Code imports.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { ViewSearch } from "./assetTree";
import { edgewaveHome } from "./events";

/** One voice line: its id, its .wem files, its words, where it is said. */
export interface VoLine {
  /** The line's id, a decimal string (the game's stringId). */
  id: string;
  lang: string;
  /** Female V's (or the only) .wem, and male V's when it differs. */
  f?: string;
  m?: string;
  text: string;
  /** Male V's words, when they differ. */
  textM?: string;
  /** The scene file's name, such as q306_02_terminal_recon. */
  scene: string;
  /** Its group: quest, open_world, media, overlays_quest... */
  group: string;
  /** The speaker and the quest, from the .wem's name (judy_q307_f_<id>). */
  speaker?: string;
  quest?: string;
  /** The same line's other recordings: its holocall, helmet or rewinded .wem (their maps share the line's id). */
  also?: string[];
}

export interface VoIndex {
  edgewave: "voice-index";
  /**
   * 2 since the words lost the game's markup (subtitleText); 3 since a line keeps its other recordings (also) and only
   * a quest's id is a quest. An index of an older version is built again.
   */
  version: 3;
  /** What the index was built from: the game version, the languages, the files' count. */
  stamp: string;
  langs: string[];
  lines: VoLine[];
}

export const voIndexFile = () => path.join(edgewaveHome(), "voice-index.json");

/** The game's own settings file, which names its languages. */
export const userSettingsFile = () => path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "CD Projekt Red", "Cyberpunk 2077", "UserSettings.json");

/** The subtitle language in the game's UserSettings.json (group /language, Subtitles), or undefined. */
export function subtitleLanguage(text: string): string | undefined {
  try {
    const j = JSON.parse(text) as { data?: { group_name?: string; options?: { name?: string; value?: unknown }[] }[] };
    for (const g of j.data ?? []) if (g.group_name === "/language") for (const o of g.options ?? []) if (o.name === "Subtitles" && typeof o.value === "string") return o.value;
  } catch {
    // Not the file we know.
  }
  return undefined;
}

/** English, then the game's subtitle language when it is another. */
export function languages(settingsText: string | undefined): string[] {
  const own = settingsText ? subtitleLanguage(settingsText) : undefined;
  return [...new Set(["en-us", ...(own && /^[a-z]{2}-[a-z]{2}$/i.test(own) ? [own.toLowerCase()] : [])])];
}

/** The speaker and quest in a voice line's file name: judy_q307_f_2e6b759be83bc000.wem, aaron_waines_mq306_m_... */
export function speakerAndQuest(wem: string): { speaker?: string; quest?: string } {
  const m = /^(.+)_([a-z0-9]+)_[fm]_[0-9a-f]{16}\.wem$/i.exec(wem.split(/[\\/]/).pop() ?? "");
  if (!m) return {};
  // Only a quest's id is a quest (q307, sq027, mq041, ep1...: 2.51 has no other kind): in street lines the part before
  // the gender is something else (ncpd_low_f_06_bra_40_fat, civ_mid_m_default), so it stays in the speaker's name.
  const [speaker, quest] = [m[1].toLowerCase(), m[2].toLowerCase()];
  return isQuestId(quest) ? { speaker, quest } : { speaker: `${speaker}_${quest}` };
}

/** A quest's id as the game's file names have it: q, sq, mq or ep and digits (q000, sq027, mq041, ep1). */
export const isQuestId = (s: string) => /^(q|sq|mq|ep)\d+[a-z0-9]*$/.test(s);

/** A depot path in WolvenKit's JSON ({ DepotPath: { $value } }), or undefined. */
const depot = (x: unknown): string | undefined => {
  const v = (x as { DepotPath?: { $value?: unknown } } | undefined)?.DepotPath?.$value;
  return typeof v === "string" && v ? v : undefined;
};

/** A JSON resource's entries (voice-over maps, subtitle maps and scene files all have them). */
export function entriesOf(json: unknown): Record<string, unknown>[] {
  const j = typeof json === "string" ? (JSON.parse(json) as unknown) : json;
  const root = (j as { Data?: { RootChunk?: { root?: { Data?: { entries?: unknown } } } } } | undefined)?.Data?.RootChunk?.root?.Data;
  return Array.isArray(root?.entries) ? (root.entries as Record<string, unknown>[]) : [];
}

/** A voice-over map's lines: id to the female and male .wem. */
export function voiceMap(entries: Record<string, unknown>[]): Map<string, { f?: string; m?: string }> {
  const out = new Map<string, { f?: string; m?: string }>();
  for (const e of entries) {
    const id = typeof e.stringId === "string" ? e.stringId : undefined;
    const f = depot(e.femaleResPath), m = depot(e.maleResPath);
    if (id && (f || m)) out.set(id, { f: f ?? m, m: m && m !== f ? m : undefined });
  }
  return out;
}

/** A subtitle map's scene files, with their group. */
export function sceneFiles(entries: Record<string, unknown>[]): { file: string; group: string }[] {
  return entries.flatMap((e) => {
    const file = depot(e.subtitleFile);
    const group = (e.subtitleGroup as { $value?: unknown } | undefined)?.$value;
    return file ? [{ file, group: typeof group === "string" ? group : "" }] : [];
  });
}

/**
 * A subtitle's words as the player reads them, without the game's markup (seen in 2.51's English subtitles):
 * `<mothertongue l="rus" m="Spasibo." b="Yes, yes. " a=""/>`, a word kept in the speaker's language, gives b + m + a;
 * `<kiroshi l="fra" o="..." t="..." b="" a=""/>`, a line the Kiroshi optics translate, gives b + t (the translation)
 * + a; `<Rich color="...">hermana</>`, a coloured word, its words only. Inside an attribute a quote is `\"`.
 */
export function subtitleText(s: string): string {
  const Q = "\u0001";
  const rich = (x: string) => x.replace(/<Rich\b[^>]*>/g, "").replace(/<\/>/g, "");
  const out = s.replace(/\\"/g, Q).replace(/<(mothertongue|kiroshi)\b(?:[^"/>]|"[^"]*")*\/?>/g, (tag, kind: string) => {
    const get = (n: string) => new RegExp(`\\s${n}="([^"]*)"`).exec(tag)?.[1] ?? "";
    return `${get("b")}${kind === "kiroshi" ? get("t") || get("o") : get("m")}${get("a")}`;
  });
  return rich(out.replaceAll(Q, '"')).trim();
}

/** Joins a language's voice-over maps and its scene files' lines into voice lines: only lines with a .wem. */
export function joinLines(lang: string, vo: Map<string, { f?: string; m?: string; also?: string[] }>, scenes: { file: string; group: string; entries: Record<string, unknown>[] }[]): VoLine[] {
  const out: VoLine[] = [];
  const seen = new Set<string>();
  for (const s of scenes) {
    const scene = (s.file.split(/[\\/]/).pop() ?? s.file).replace(/\.json$/i, "");
    for (const e of s.entries) {
      const id = typeof e.stringId === "string" ? e.stringId : undefined;
      const files = id ? vo.get(id) : undefined;
      if (!id || !files || seen.has(id)) continue;
      seen.add(id);
      const fem = typeof e.femaleVariant === "string" ? subtitleText(e.femaleVariant) : "";
      const mal = typeof e.maleVariant === "string" ? subtitleText(e.maleVariant) : "";
      const text = fem || mal;
      if (!text) continue;
      out.push({ id, lang, ...files, text, ...(mal && fem && mal !== fem ? { textM: mal } : {}), scene, group: s.group, ...speakerAndQuest(files.f ?? files.m ?? "") });
    }
  }
  return out;
}

/** Words only, lower case, for comparing what is said with what was typed. */
const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * The lines a search finds, best first. The whole phrase in what is said comes first. Then each word counts 3 when it
 * starts a word of the line, or is its speaker or its quest (judy, q307), and 1 when it is only in the scene's name.
 */
export function searchLines(index: VoIndex, search: ViewSearch, most = 2000): VoLine[] {
  const score = lineScorer(search);
  const scored: { l: VoLine; n: number }[] = [];
  for (const l of index.lines) {
    const n = score(l);
    if (n > 0) scored.push({ l, n });
  }
  return scored.sort((a, b) => b.n - a.n || a.l.text.length - b.l.text.length).slice(0, most).map((x) => x.l);
}

/** How well a line matches a search (searchLines' order): 0 when it does not. */
export function lineScorer(search: ViewSearch): (l: VoLine) => number {
  const phrase = plain(search.text);
  const words = search.words.map(plain).filter(Boolean);
  return (l) => {
    const said = ` ${plain(`${l.text} ${l.textM ?? ""}`)} `;
    let n = words.length > 1 && said.includes(` ${phrase} `) ? 10 : 0;
    // The speaker counts a little more than a word said: judy puts Judy's own lines before those that name her.
    for (const w of words) n += w === l.speaker ? 4 : said.includes(` ${w}`) || w === l.quest ? 3 : l.scene.toLowerCase().includes(w) || l.speaker?.includes(w) ? 1 : 0;
    return n;
  };
}

/** Lines by their .wem path, lower case, for a file row's words. */
export function linesByWem(index: VoIndex): Map<string, VoLine> {
  const out = new Map<string, VoLine>();
  for (const l of index.lines) for (const w of [l.f, l.m, ...(l.also ?? [])]) if (w && !out.has(w.toLowerCase())) out.set(w.toLowerCase(), l);
  return out;
}

/** What REDcode's bridge gives that the build needs (BridgeClient's search and toJson). */
export interface VoBridge {
  search(query: string, limit?: number): Promise<{ total: number; items: { name: string }[] }>;
  toJson(path: string, outFile?: string): Promise<{ json?: unknown }>;
}

/**
 * Builds the index from the game, through the bridge: each language's voice-over maps and scene files. `stamp`
 * names the game version, so a later build is skipped while it is the same.
 */
export async function buildVoIndex(bridge: VoBridge, langs: string[], stamp: string, progress?: (text: string) => void): Promise<VoIndex> {
  const lines: VoLine[] = [];
  for (const lang of langs) {
    progress?.(`${lang}: the voice-over maps`);
    const vo = new Map<string, { f?: string; m?: string; also?: string[] }>();
    // The main maps first (voiceovermap.json, _1), then the holocall, helmet and rewinded ones, whose lines share the main
    // maps' ids: a line's own files come from the main maps, the others are kept as its other recordings.
    const special = (n: string) => (/voiceovermap_(holocall|helmet|rewinded)/i.test(n) ? 1 : 0);
    const maps = (await bridge.search(`localization\\${lang}\\voiceovermap`, 200)).items.map((x) => x.name).filter((n) => /\.json$/i.test(n)).sort((a, b) => special(a) - special(b) || a.localeCompare(b));
    for (const p of maps)
      for (const [id, files] of voiceMap(entriesOf((await bridge.toJson(p)).json))) {
        const had = vo.get(id);
        if (!had) vo.set(id, files);
        else {
          const more = [files.f, files.m].filter((x): x is string => !!x && x !== had.f && x !== had.m && !had.also?.includes(x));
          if (more.length) had.also = [...(had.also ?? []), ...more];
        }
      }
    const lists = (await bridge.search(`localization\\${lang}\\subtitles\\subtitles.json`, 20)).items.map((x) => x.name);
    const files = (await Promise.all(lists.map(async (p) => sceneFiles(entriesOf((await bridge.toJson(p)).json))))).flat();
    const scenes: { file: string; group: string; entries: Record<string, unknown>[] }[] = [];
    for (let i = 0; i < files.length; i++) {
      if (i % 200 === 0) progress?.(`${lang}: the subtitles, ${i.toLocaleString("en-US")} of ${files.length.toLocaleString("en-US")} scenes`);
      try {
        scenes.push({ ...files[i], entries: entriesOf((await bridge.toJson(files[i].file)).json) });
      } catch {
        // A scene file the bridge cannot read: its lines are left out.
      }
    }
    lines.push(...joinLines(lang, vo, scenes));
  }
  return { edgewave: "voice-index", version: 3, stamp, langs, lines };
}

export function readVoIndex(file = voIndexFile()): VoIndex | undefined {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8")) as VoIndex;
    return j.edgewave === "voice-index" && j.version === 3 && Array.isArray(j.lines) ? j : undefined;
  } catch {
    return undefined;
  }
}

export function writeVoIndex(index: VoIndex, file = voIndexFile()): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(index));
  fs.renameSync(temp, file);
}
