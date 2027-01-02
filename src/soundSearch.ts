// A4 step 2 (the owner's plan, 2026-12-22): one search over the game's voice lines (src/voIndex.ts) and sound events
// (REDcode's sound index with the game's event list), for the Sound Search tab and the MCP tool sound_search. Pure:
// no VS Code imports, so the MCP server runs it too.
//
// The query (the field names after SoundDB's search guide, D in docs/design.md; the code is our own):
//   judy breathe          every word must match (AND); a word matches the start of a word said, a speaker, a quest,
//                         or part of a scene's name; for an event, part of its name, a tag or its hash
//   "wake up"             a phrase, said as typed
//   speaker:judy  quest:q307  scene:q307_02  said:"come back"  lang:en-us  group:quest  id:<stringId>
//                         (speaker and quest are the whole name: speaker:v is V alone; speaker:jackie* its start)
//   event:katana  tag:melee  hash:3432591218  music:yes  kind:line|event
//   sound:854154025       the events that play that sound (a media id: the bank index's, or an Opus recording's)
//   object:katana  radio:att_rock
//                         the events a thing of the game plays (a weapon, vehicle, door: part of its audio entry's
//                         name), and a radio station's tracks (A5, the game's audio metadata, src/metaIndex.ts)
//   -word  -speaker:v     NOT: leaves out what matches
// The hits come best first: a phrase said counts most, then a word said or a speaker or quest named, then a scene's.

/** A voice line as src/voIndex.ts keeps it (its VoLine), written out so the page's build needs no Node types. */
export interface VoLine {
  id: string;
  lang: string;
  f?: string;
  m?: string;
  text: string;
  textM?: string;
  scene: string;
  group: string;
  speaker?: string;
  quest?: string;
  also?: string[];
}

export interface EventItem {
  name: string;
  hash: number;
  tags: string[];
  /** The sound effect recordings REDcode's index has for it: none for music and events made in Wwise's banks. */
  sounds: number[];
  /** A music cue: its name starts mus_, or it has a music tag. */
  music: boolean;
  /** From the bank index (A4 step 3), when there is one: every media id it reaches, those that are .wem files, and how one is chosen, in words. */
  media?: number[];
  wem?: number[];
  chosen?: string;
  /** From the audio metadata (A5), when it is there: the things that play it and what for, such as a katana's equip. */
  used?: { o: string; k: string; r: string; s?: string[] }[];
}

export const Fields = ["speaker", "quest", "scene", "said", "lang", "group", "id", "event", "tag", "hash", "music", "kind", "sound", "object", "radio"] as const;

/** A field name in the metadata in words: meleeSoundsByHitPerMaterialType Cut -> "melee sounds by hit per material type, Cut". */
export const roleWords = (r: string) => r.split(" ").map((w) => w.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase()).join(", ");
export type Field = (typeof Fields)[number];

export interface Term {
  field?: Field;
  value: string;
  not: boolean;
}

export interface Parsed {
  terms: Term[];
  /** Field names the search does not know: their terms are left out (the page and the tool say so). */
  unknown: string[];
}

/** Words only, lower case. */
export const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function parseQuery(text: string): Parsed {
  const terms: Term[] = [];
  const unknown: string[] = [];
  for (const m of text.matchAll(/(-?)(?:([A-Za-z]+):)?(?:"([^"]*)"?|(\S+))/g)) {
    const not = m[1] === "-";
    const name = m[2]?.toLowerCase();
    const value = (m[3] ?? m[4] ?? "").trim();
    if (!value && !name) continue;
    const field = (Fields as readonly string[]).includes(name ?? "") ? (name as Field) : undefined;
    if (name && !field) unknown.push(name);
    else if (value && (field || plain(value))) terms.push({ field, value, not });
  }
  return { terms, unknown };
}

/** A line made ready to search once: its words, plain and padded with spaces. */
export interface PreparedLine {
  line: VoLine;
  said: string;
}

export const prepareLines = (lines: VoLine[]): PreparedLine[] => lines.map((line) => ({ line, said: ` ${plain(`${line.text} ${line.textM ?? ""}`)} ` }));

export const isMusic = (name: string, tags: string[]) => /^mus_/i.test(name) || tags.some((t) => /music/i.test(t));

const yes = (v: string) => /^(yes|true|1|y)$/i.test(v);

const exactOrPrefix = (have: string | undefined, v: string) => (!have ? 0 : v.endsWith("*") ? (have.startsWith(v.slice(0, -1)) ? 2 : 0) : have === v ? 3 : 0);

/** A cue that stops something sorts after the one that starts it: Play in the Game on a STOP cue starts nothing. */
const stops = (h: Hit) => (h.kind === "event" && /_stop$/i.test(h.event.name) ? 1 : 0);

/** A term's score on a line: above 0 when it matches. */
function lineTerm(p: PreparedLine, t: Term): number {
  const l = p.line;
  const v = t.value.toLowerCase();
  const words = plain(v);
  switch (t.field) {
    case undefined: {
      if (!words) return 0;
      // A name typed whole (q307_02_coma, judy_q307, victor_vector): its punctuation would split it into a spoken
      // phrase, so first it is looked for as it is in the speaker, the scene and the file names (EDGEweb's run, 2026-12-28).
      if (/[_\\./-]/.test(v) && !/\s/.test(v)) {
        if (l.speaker === v) return 4;
        if (l.scene.toLowerCase().includes(v)) return 3;
        if ([l.f, l.m, ...(l.also ?? [])].some((f) => f?.toLowerCase().includes(v))) return 2;
      }
      if (words.includes(" ")) return p.said.includes(` ${words} `) ? 10 : 0;
      // The speaker counts a little more than a word said: judy puts Judy's own lines before those that name her.
      if (words === l.speaker) return 4;
      if (p.said.includes(` ${words}`) || words === l.quest || words === l.id) return 3;
      return l.scene.toLowerCase().includes(words) || l.speaker?.includes(words) ? 1 : 0;
    }
    // Exactly the name (speaker:v is V alone), or its start with a * (speaker:jackie* finds jackie and jackie_welles).
    case "speaker":
      return exactOrPrefix(l.speaker, v);
    case "quest":
      return exactOrPrefix(l.quest, v);
    case "scene":
      return l.scene.toLowerCase().includes(v) ? 2 : 0;
    case "said":
      return words && p.said.includes(` ${words}`) ? 3 : 0;
    case "lang":
      return l.lang.toLowerCase() === v ? 1 : 0;
    case "group":
      return l.group.toLowerCase().startsWith(v) ? 1 : 0;
    case "id":
      return l.id === t.value ? 3 : 0;
    case "kind":
      return /^(line|lines|voice|vo)$/.test(v) ? 1 : 0;
    default:
      return 0;
  }
}

/** A term's score on an event: above 0 when it matches. */
function eventTerm(e: EventItem, t: Term): number {
  const v = t.value.toLowerCase();
  const name = e.name.toLowerCase();
  const tags = e.tags.map((x) => x.toLowerCase());
  switch (t.field) {
    case undefined:
      return name.includes(v) ? (name.startsWith(v) || name.includes(`_${v}`) ? 3 : 2) : tags.some((x) => x.startsWith(v)) ? 3 : String(e.hash) === v ? 3 : 0;
    case "event":
      return name.includes(v) ? 3 : 0;
    case "tag":
      return tags.some((x) => x === v) ? 3 : tags.some((x) => x.startsWith(v)) ? 2 : 0;
    case "hash":
      return String(e.hash) === v ? 3 : 0;
    case "music":
      return yes(v) === e.music ? 1 : 0;
    case "kind":
      return /^(event|events|sfx|sound|sounds)$/.test(v) ? 1 : 0;
    // sound:<media id>: the events that play that sound (the bank index; an Opus recording's id too).
    case "sound":
      return e.media?.includes(Number(v)) || e.sounds.includes(Number(v)) ? 3 : 0;
    // object:katana: the events a thing plays, by part of its audio entry's name (radio stations are radio:).
    // object:* every event a thing plays, to browse with the buttons of the most common things.
    case "object":
      if (v === "*") return e.used?.some((u) => u.k !== "radio station") ? 1 : 0;
    {
      // A sound many things share (an NPC melee hit used by 135) comes after the thing's own (EDGEweb's run, 2027-01-02).
      const shared = (e.used?.length ?? 0) > 12 ? 1 : 0;
      return e.used?.some((u) => u.k !== "radio station" && u.o.toLowerCase() === v) ? 4 - shared : e.used?.some((u) => u.k !== "radio station" && (u.o.toLowerCase().includes(v) || u.s?.some((n) => n.toLowerCase().includes(v)))) ? 3 - shared : 0;
    }
    // radio:att_rock or radio:"att rock": a station's tracks; radio:* every station's.
    case "radio": {
      if (v === "*") return e.used?.some((u) => u.k === "radio station") ? 1 : 0;
      const w = v.replace(/[\s_]+/g, "_");
      return e.used?.some((u) => u.k === "radio station" && u.o.toLowerCase().includes(w)) ? 3 : 0;
    }
    default:
      return 0;
  }
}

/** A line's words as V of one gender hears them, and its file for that V. */
export function lineFor(l: VoLine, gender: "f" | "m") {
  const male = gender === "m" && !!l.m;
  return { text: male && l.textM ? l.textM : l.text, file: male ? l.m! : (l.f ?? l.m!), other: l.textM && l.textM !== l.text ? (male ? l.text : l.textM) : undefined };
}

export type Hit = { kind: "line"; score: number; line: VoLine } | { kind: "event"; score: number; event: EventItem };

export interface SearchOptions {
  /** Only voice lines, only events, or both (the default). */
  kind?: "all" | "line" | "event";
}

/** Every hit of a query, best first. An empty query finds nothing. */
export function searchSounds(data: { lines: PreparedLine[]; events: EventItem[] }, parsed: Parsed, o: SearchOptions = {}): Hit[] {
  const { terms } = parsed;
  if (!terms.some((t) => !t.not)) return [];
  const score = <T>(item: T, one: (x: T, t: Term) => number): number => {
    let n = 0;
    for (const t of terms) {
      const s = one(item, t);
      if (t.not ? s > 0 : s <= 0) return 0;
      n += t.not ? 0 : s;
    }
    return n;
  };
  const hits: Hit[] = [];
  if (o.kind !== "event") for (const p of data.lines) {
    const n = score(p, lineTerm);
    if (n > 0) hits.push({ kind: "line", score: n, line: p.line });
  }
  if (o.kind !== "line") for (const e of data.events) {
    const n = score(e, eventTerm);
    if (n > 0) hits.push({ kind: "event", score: n, event: e });
  }
  const tie = (h: Hit) => (h.kind === "line" ? h.line.text : h.event.name);
  return hits.sort((a, b) => b.score - a.score || stops(a) - stops(b) || tie(a).length - tie(b).length || tie(a).localeCompare(tie(b)));
}

/** The most common values among the hits, for the page's buttons that add a term: speakers, quests and tags. */
export function facets(hits: Hit[], parsed: Parsed, most = 8): { field: Field; values: { value: string; count: number }[] }[] {
  const used = new Set(parsed.terms.filter((t) => t.field).map((t) => `${t.field}:${t.value.toLowerCase()}`));
  const count = (field: Field, values: (string | undefined)[][], top = most) => {
    const n = new Map<string, number>();
    for (const vs of values) for (const v of new Set(vs)) if (v && !used.has(`${field}:${v.toLowerCase()}`)) n.set(v, (n.get(v) ?? 0) + 1);
    return { field, values: [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top).map(([value, count]) => ({ value, count })) };
  };
  const lines = hits.flatMap((h) => (h.kind === "line" ? [h.line] : []));
  const events = hits.flatMap((h) => (h.kind === "event" ? [h.event] : []));
  // A5: the things and radio stations among the hits, to browse from any search (object:* and radio:* list them all);
  // every station (18 in the game) gets its button, not only the 8 with the most tracks (EDGEweb's run, 2027-01-02).
  const things = events.map((e) => (e.used ?? []).filter((u) => u.k !== "radio station").map((u) => u.o));
  const stations = events.map((e) => (e.used ?? []).filter((u) => u.k === "radio station").map((u) => u.o.replace(/^radio_station_/, "")));
  return [count("speaker", lines.map((l) => [l.speaker])), count("quest", lines.map((l) => [l.quest])), count("tag", events.map((e) => e.tags)), count("object", things), count("radio", stations, 24)].filter((f) => f.values.length);
}

/** A hit as the page and the MCP tool show it, for V of one gender. */
export function hitView(h: Hit, gender: "f" | "m") {
  if (h.kind === "event") {
    const e = h.event;
    return {
      kind: "event" as const, name: e.name, hash: e.hash, tags: e.tags, sounds: e.sounds, music: e.music,
      ...(e.chosen ? { chosen: e.chosen } : {}),
      ...(e.media?.length ? { mediaCount: e.media.length } : {}),
      ...(e.wem?.length ? { wem: e.wem.slice(0, 24).map((id) => `base\\sound\\soundbanks\\media\\${id}.wem`) } : {}),
      // A5: the things that play it, radio stations first, at most 24, each with what for.
      ...(e.used?.length
        ? { usedBy: [...e.used].sort((a, b) => Number(b.k === "radio station") - Number(a.k === "radio station")).slice(0, 24).map((u) => ({ name: u.o, kind: u.k, what: roleWords(u.r), ...(u.s ? { shown: u.s } : {}) })), usedCount: e.used.length }
        : {}),
    };
  }
  const l = h.line;
  const v = lineFor(l, gender);
  return {
    kind: "line" as const,
    id: l.id,
    text: v.text,
    ...(v.other ? { otherV: v.other } : {}),
    file: v.file,
    files: { ...(l.f ? { f: l.f } : {}), ...(l.m ? { m: l.m } : {}) },
    ...(l.also?.length ? { also: l.also } : {}),
    ...(l.speaker ? { speaker: l.speaker } : {}),
    ...(l.quest ? { quest: l.quest } : {}),
    scene: l.scene,
    group: l.group,
    lang: l.lang,
  };
}

export type HitView = ReturnType<typeof hitView>;

/** One page of hits (from 1), with the counts the page shows. */
export function pageOf<T>(hits: T[], page: number, size: number): { items: T[]; page: number; pages: number; total: number } {
  const pages = Math.max(1, Math.ceil(hits.length / size));
  const p = Math.min(Math.max(1, Math.floor(page) || 1), pages);
  return { items: hits.slice((p - 1) * size, p * size), page: p, pages, total: hits.length };
}
