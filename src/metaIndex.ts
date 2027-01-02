// A5: the game's things and their sounds, from its cooked audio metadata (base and ep1
// `sound\metadata\cooked_metadata.audio_metadata`, read as WolvenKit JSON through REDcode's bridge). Each entry there is
// named (a weapon's `audio_melee_metadata_katana`, a vehicle's, a door's, a radio station's) and names the events it plays,
// each in a field that says when (`equipSound`, `blockSound`, a hit type). The index turns that around: for each event,
// the things that use it and for what; and each radio station with its DJ and tracks. Pure: no VS Code, no REDcode.
// Built from the player's own game only (docs/design.md, A5 plan; SoundDB's objects and radios, D).

import * as fs from "node:fs";
import * as path from "node:path";
import { edgewaveHome } from "./events";

export const MetadataFiles = ["base\\sound\\metadata\\cooked_metadata.audio_metadata", "ep1\\sound\\metadata\\cooked_metadata.audio_metadata"];

/** One thing that uses an event: its name in the metadata, its kind in words, and what for (the field's name). */
export interface MetaUse {
  o: string;
  k: string;
  r: string;
}

export interface Radio {
  name: string;
  dj: string;
  tracks: string[];
}

export interface MetaIndex {
  edgewave: "meta-index";
  version: 2;
  stamp: string;
  /** By the event's name in lower case. */
  uses: Record<string, MetaUse[]>;
  radios: Radio[];
  /** An audio entry's names as the player sees them, from TweakDB's weapons (audioName, audioWeaponConfiguration): wea_set_achilles -> M-179e Achilles, Widow Maker. */
  names?: Record<string, string[]>;
}

const value = (x: unknown): unknown => (x && typeof x === "object" && "$value" in x ? (x as { $value: unknown }).$value : x);

/** audioMeleeWeaponConfiguration -> "melee weapon configuration". */
export function kindWords(type: string): string {
  return type.replace(/^audio/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").toLowerCase().trim();
}

/** Field names that only hold the structure, not what an event is for. */
const Structure = new Set(["Data", "HandleId", "entries", "events", "event", "value", "values", "params", "Elements", "items", "item"]);

/** The entries of one metadata file's JSON (RootChunk.entries, each a handle or the object itself). */
export function entriesOf(json: unknown): Record<string, unknown>[] {
  const root = (json as { Data?: { RootChunk?: { entries?: unknown[] } } })?.Data?.RootChunk;
  return (root?.entries ?? []).map((e) => ((e as { Data?: unknown })?.Data ?? e) as Record<string, unknown>).filter((e) => e && typeof e === "object");
}

/** Every event an entry names, with the field path that says what for (the last two meaningful names, or a dictionary key). */
export function eventsIn(entry: unknown, isEvent: (name: string) => boolean): { event: string; role: string }[] {
  const out: { event: string; role: string }[] = [];
  const seen = new Set<string>();
  const walk = (x: unknown, roles: string[]): void => {
    if (Array.isArray(x)) {
      for (const y of x) walk(y, roles);
      return;
    }
    if (!x || typeof x !== "object") return;
    const o = x as Record<string, unknown>;
    if (o.$type === "CName") {
      const v = value(o);
      if (typeof v === "string" && v !== "None" && isEvent(v)) {
        const role = roles.slice(-2).join(" ") || "sound";
        const key = `${v.toLowerCase()}|${role}`;
        if (!seen.has(key)) (seen.add(key), out.push({ event: v, role }));
      }
      return;
    }
    // A dictionary item names what it is for by its key (a hit type: Cut, Stab).
    const key = typeof o.key === "string" ? o.key : typeof value(o.key) === "string" ? (value(o.key) as string) : undefined;
    const here = key && key !== "None" ? [...roles, key] : roles;
    for (const [k, y] of Object.entries(o)) {
      if (k === "$type" || k === "name" || k === "key" || k === "$storage") continue;
      walk(y, Structure.has(k) ? here : [...here, k]);
    }
  };
  walk(entry, []);
  return out;
}

/** The index from the metadata files' JSON, base first. isEvent says which names are the game's events. */
export function buildMetaIndex(files: unknown[], isEvent: (name: string) => boolean, stamp: string, names?: Record<string, string[]>): MetaIndex {
  const uses: Record<string, MetaUse[]> = {};
  const radios: Radio[] = [];
  const add = (event: string, use: MetaUse) => {
    const list = (uses[event.toLowerCase()] ??= []);
    if (!list.some((u) => u.o === use.o && u.r === use.r)) list.push(use);
  };
  // Several entries may share a name (a katana's configuration and its variations): each is kept.
  const entries: { name: string; type: string; e: Record<string, unknown>; own: { event: string; role: string }[] }[] = [];
  const byName = new Map<string, typeof entries>();
  for (const json of files) {
    for (const e of entriesOf(json)) {
      const name = value(e.name);
      if (typeof name !== "string" || !name || name === "None") continue;
      const type = typeof e.$type === "string" ? e.$type : "";
      const entry = { name, type, e, own: type === "audioRadioStationMetadata" ? [] : eventsIn(e, isEvent) };
      entries.push(entry);
      byName.set(name, [...(byName.get(name) ?? []), entry]);
    }
  }
  // A group names other entries (a weapon's audioWeaponSettingsGroup: playerSettings wea_pla_achilles, npcSettings
  // wea_npc_achilles) and plays nothing itself: it gets their events, each role after the field that names them.
  const through = (entry: (typeof entries)[number], depth: number, seen: Set<string>): { event: string; role: string }[] => {
    if (entry.own.length || depth === 0) return entry.own;
    const out: { event: string; role: string }[] = [];
    for (const { event: ref, role: field } of eventsIn(entry.e, (n) => byName.has(n) && !seen.has(n))) {
      for (const other of byName.get(ref)!) for (const x of through(other, depth - 1, new Set([...seen, ref]))) out.push({ event: x.event, role: `${field} ${x.role}` });
    }
    return out;
  };
  for (const entry of entries) {
    const { name, type, e } = entry;
    if (type === "audioRadioStationMetadata") {
      const tracks = (Array.isArray(e.tracks) ? e.tracks : []).map(value).filter((t): t is string => typeof t === "string" && t !== "None");
      radios.push({ name, dj: typeof e.speaker === "string" ? e.speaker : String(value(e.speaker) ?? ""), tracks });
      for (const t of tracks) add(t, { o: name, k: "radio station", r: "track" });
      continue;
    }
    const kind = kindWords(type);
    for (const { event, role } of through(entry, 2, new Set([name]))) add(event, { o: name, k: kind, r: role });
  }
  return { edgewave: "meta-index", version: 2, stamp, uses, radios, ...(names ? { names } : {}) };
}

/** TweakDB's records, as tweakdb.records answers them with these flats, to each audio entry's shown names. */
export const TweakFlats = ["displayName", "audioName", "audioWeaponConfiguration"];
export function shownNames(records: { flats?: Record<string, unknown> }[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const r of records) {
    const f = r.flats ?? {};
    const shown = (f.displayName as { text?: string } | undefined)?.text?.trim();
    if (!shown) continue;
    for (const k of ["audioName", "audioWeaponConfiguration"]) {
      const a = f[k];
      if (typeof a !== "string" || !a || a === "None") continue;
      const list = (out[a] ??= []);
      if (!list.includes(shown) && list.length < 12) list.push(shown);
    }
  }
  return out;
}

/** An event's users with each one's shown names (s, at most 4), for the search and the details. */
export function usesWithNames(index: MetaIndex, event: string): (MetaUse & { s?: string[] })[] | undefined {
  const uses = index.uses[event.toLowerCase()];
  if (!uses || !index.names) return uses;
  return uses.map((u) => (index.names![u.o] ? { ...u, s: index.names![u.o].slice(0, 4) } : u));
}

/** A radio station's name in words: radio_station_01_att_rock -> "att rock". */
export const stationWords = (name: string) => name.replace(/^radio_station_(\d+_)?/, "").replace(/_/g, " ");

export const metaIndexFile = () => path.join(edgewaveHome(), "meta-index.json");

export function readMetaIndex(file = metaIndexFile()): MetaIndex | undefined {
  try {
    const j = JSON.parse(fs.readFileSync(file, "utf8")) as MetaIndex;
    return j.edgewave === "meta-index" && j.version === 2 && j.uses && Array.isArray(j.radios) ? j : undefined;
  } catch {
    return undefined;
  }
}

export function writeMetaIndex(index: MetaIndex, file = metaIndexFile()): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(index));
  fs.renameSync(temp, file);
}
