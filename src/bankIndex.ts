// A4 step 3 (the owner's plan of 2026-12-22, yes to building it 2026-12-30): which sounds each of the game's sound events
// plays, from its Wwise sound banks. REDbridge reads the banks with its own GPL code (sound.graph, REDbridge #33); EDGEwave
// gets its JSON answer and keeps a compact index in its folder (bank-index.json), made again when the game's sound archives
// change. No VS Code imports, so the MCP server reads it too.
//
// What the index holds, from sound.graph with no events (every event; 23,529 on 2.51, answered in 2.6 s):
//   events  by Wwise id: the media ids its play actions reach (whatever the switches say), and how one is chosen
//   wem     the media ids that are .wem files in base\sound\soundbanks\media (a music cue's tracks are), which REDcode
//           plays as it plays a voice line; a sound effect's media are its Opus pack entries, REDcode's sound index
// Switch and parameter values are Wwise ids (FNV-1 of names EDGEwave does not have), so a switch is said, not named.

import * as fs from "node:fs";
import * as path from "node:path";
import { edgewaveHome } from "./events";

export const MediaFolder = "base\\sound\\soundbanks\\media";

/** How an event picks among its sounds: a switch or state, at random or in sequence, a game parameter (blend), or not at all. */
export type Chosen = "switch" | "random" | "blend";

export interface BankEvent {
  /** The media ids its play actions reach. */
  m: number[];
  /** How one of them is chosen, each way the graph passes through. */
  by?: Chosen[];
  /** Objects it plays that no bank defines. */
  missing?: number;
}

export interface BankIndex {
  edgewave: "bank-index";
  version: 1;
  /** What it was built from: the sound archives' names, sizes and times. */
  stamp: string;
  events: Record<string, BankEvent>;
  /** Media ids that are .wem files in the media folder. */
  wem: number[];
}

/** sound.graph's answer, as much as the index reads (REDbridge's README, Sound banks). */
export interface SoundGraph {
  events: { id: number; name?: string; actions?: { name?: string; target?: number; targetIsBus?: boolean }[]; media?: number[]; missing?: number[] }[];
  nodes: Record<string, { id: number; kind?: string; children?: number[]; switch?: unknown; layers?: unknown }>;
}

const WAYS: Record<string, Chosen> = { "switch container": "switch", "music switch": "switch", "random or sequence container": "random", "blend container": "blend" };

/** How an event chooses: the kinds of container met on the way from its play actions' targets down to its sounds. */
export function chosenBy(graph: SoundGraph, targets: number[]): Chosen[] {
  const seen = new Set<number>(), ways = new Set<Chosen>();
  const walk = (id: number, depth: number) => {
    if (seen.has(id) || depth > 64) return;
    seen.add(id);
    const n = graph.nodes[String(id)];
    if (!n) return;
    const way = n.kind ? WAYS[n.kind] : undefined;
    // A container with one child chooses nothing.
    if (way && (n.children?.length ?? 0) > 1) ways.add(way);
    for (const c of n.children ?? []) walk(c, depth + 1);
  };
  for (const t of targets) walk(t, 0);
  return [...ways].sort();
}

/** The index from sound.graph's answer and the media folder's .wem file names. */
export function buildBankIndex(graph: SoundGraph, wemFiles: string[], stamp: string): BankIndex {
  const wemIds = new Set(wemFiles.map((f) => Number(/(\d+)\.wem$/i.exec(f)?.[1])).filter((n) => Number.isFinite(n) && n > 0));
  const events: Record<string, BankEvent> = {};
  const reached = new Set<number>();
  for (const e of graph.events) {
    const m = [...new Set(e.media ?? [])];
    if (!m.length && !e.missing?.length) continue;
    const targets = (e.actions ?? []).filter((a) => a.name === "play" && a.target && !a.targetIsBus).map((a) => a.target!);
    const by = chosenBy(graph, targets);
    events[String(e.id)] = { m, ...(by.length ? { by } : {}), ...(e.missing?.length ? { missing: e.missing.length } : {}) };
    for (const id of m) reached.add(id);
  }
  return { edgewave: "bank-index", version: 1, stamp, events, wem: [...wemIds].filter((id) => reached.has(id)).sort((a, b) => a - b) };
}

/** The events that play each media id: the index read the other way (a sound to its events, D in docs/design.md). */
export function eventsByMedia(index: BankIndex): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const [id, e] of Object.entries(index.events)) for (const m of e.m) out.set(m, [...(out.get(m) ?? []), Number(id)]);
  return out;
}

/** A media id's game path, when it is a .wem file in the media folder; else undefined (an Opus pack entry). */
export const wemPath = (id: number) => `${MediaFolder}\\${id}.wem`;

/** How an event chooses, in words, for a details pane and a tooltip. */
export function chosenWords(e: BankEvent): string {
  const n = e.m.length;
  if (n <= 1) return n ? "Plays one sound" : "Plays nothing the banks define";
  const how = { switch: "by a switch or state", random: "at random or in sequence", blend: "by a game parameter (mixed)" } as const;
  const ways = (e.by ?? []).map((b) => how[b]);
  return ways.length ? `Plays one of ${n.toLocaleString("en-US")} sounds, chosen ${ways.join(", then ")}` : `Plays ${n.toLocaleString("en-US")} sounds`;
}

export const bankIndexFile = () => path.join(edgewaveHome(), "bank-index.json");

export function readBankIndex(file = bankIndexFile()): BankIndex | undefined {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8")) as BankIndex;
    return j.edgewave === "bank-index" && j.version === 1 && j.events && Array.isArray(j.wem) ? j : undefined;
  } catch {
    return undefined;
  }
}

export function writeBankIndex(index: BankIndex, file = bankIndexFile()): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(index));
  fs.renameSync(temp, file);
}
