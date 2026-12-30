// A4 step 2: the Sound Search query (src/soundSearch.ts), on a few lines and events shaped as the real ones.
import assert from "node:assert/strict";
import { test } from "node:test";
import { facets, hitView, isMusic, pageOf, parseQuery, prepareLines, searchSounds, type EventItem } from "../src/soundSearch";
import type { VoLine } from "../src/soundSearch";

const vo = (n: string) => `ep1\\localization\\en-us\\vo\\${n}.wem`;
const lines: VoLine[] = [
  { id: "1", lang: "en-us", f: vo("judy_q307_f_2dc6f39bd03bc000"), text: "Wow, V... thought I'd never see you again.", scene: "q307_02_reunion", group: "quest", speaker: "judy", quest: "q307" },
  { id: "2", lang: "en-us", f: vo("judy_q307_f_2dc6cb36523bc000"), text: "V. Where you been, choom?", scene: "q307_02_reunion", group: "quest", speaker: "judy", quest: "q307" },
  { id: "3", lang: "en-us", f: vo("civ_mid_m_q307_f_1"), text: "Judy's waiting for you.", scene: "q307_01_street", group: "quest", speaker: "civ_mid_m", quest: "q307" },
  { id: "4", lang: "en-us", f: vo("v_q101_f_1"), m: vo("v_q101_m_1"), text: "Breathe, just breathe.", textM: "Breathe, choom, breathe.", scene: "q101_01_dive", group: "quest", speaker: "v", quest: "q101" },
  { id: "5", lang: "en-us", f: vo("panam_sq004_f_1"), text: "Wake up, V. We're here.", scene: "sq004_03_camp", group: "quest", speaker: "panam", quest: "sq004" },
];
const events: EventItem[] = [
  { name: "w_melee_katana_equip", hash: 746693166, tags: ["Melee", "Katana"], sounds: [1, 2, 3], music: false },
  { name: "mus_q307_reunion", hash: 12345, tags: ["music"], sounds: [], music: true },
];
const data = { lines: prepareLines(lines), events };
const ids = (q: string, kind?: "all" | "line" | "event") => searchSounds(data, parseQuery(q), { kind }).map((h) => (h.kind === "line" ? h.line.id : h.event.name));

test("parseQuery: words, phrases, fields, NOT, and names it does not know", () => {
  const p = parseQuery(`judy "wake up" speaker:judy said:"come back" -quest:q101 colour:red -`);
  assert.deepEqual(p.terms, [
    { field: undefined, value: "judy", not: false },
    { field: undefined, value: "wake up", not: false },
    { field: "speaker", value: "judy", not: false },
    { field: "said", value: "come back", not: false },
    { field: "quest", value: "q101", not: true },
  ]);
  assert.deepEqual(p.unknown, ["colour"], "a field it does not know is left out, and named");
  assert.deepEqual(ids("colour:red judy q307"), ids("judy q307"));
});

test("every word must match; the speaker and the quest count as words; best first", () => {
  assert.deepEqual(ids("judy q307"), ["2", "1", "3"], "Judy's own lines, then the line that names her (shorter text first on a tie)");
  assert.deepEqual(ids("speaker:judy quest:q307"), ["2", "1"]);
  assert.deepEqual(ids("judy -speaker:judy"), ["3"]);
  assert.deepEqual(ids(`"wake up"`), ["5"]);
  assert.deepEqual(ids("choom"), ["4", "2"], "V's male words count; a tie puts the shorter line first");
  assert.deepEqual(ids(""), []);
  assert.deepEqual(ids("-judy"), [], "NOT alone finds nothing");
});

test("a name typed whole, with its underscores, finds the speaker, the scene or the file (EDGEweb's run, 2026-12-28)", () => {
  assert.deepEqual(ids("q307_02_reunion").sort(), ["1", "2"], "a scene's name");
  assert.deepEqual(ids("judy_q307").sort(), ["1", "2"], "part of the file names");
  assert.deepEqual(ids("civ_mid_m"), ["3"], "a speaker");
  assert.deepEqual(ids(`"just breathe"`), ["4"], "a phrase is still a phrase");
});

test("speaker: and quest: take the whole name, or its start with *; a STOP cue comes after its START", () => {
  const more = { lines: prepareLines([...lines, { id: "6", lang: "en-us", f: vo("victor_vector_q101_f_1"), text: "Hey.", scene: "q101_ripper", group: "quest", speaker: "victor_vector", quest: "q101" }]), events: [...events, { name: "mus_q307_coma_STOP", hash: 2, tags: ["music"], sounds: [], music: true }, { name: "mus_q307_coma_START", hash: 3, tags: ["music"], sounds: [], music: true }] };
  const find = (q: string) => searchSounds(more, parseQuery(q)).map((h) => (h.kind === "line" ? h.line.id : h.event.name));
  assert.deepEqual(find("speaker:v"), ["4"], "V alone, not victor_vector (the nightly run's finding)");
  assert.deepEqual(find("speaker:v*").sort(), ["4", "6"]);
  assert.deepEqual(find("quest:q30*").sort(), ["1", "2", "3"]);
  assert.deepEqual(find("music:yes coma"), ["mus_q307_coma_START", "mus_q307_coma_STOP"]);
});

test("sound:<media id> finds the events that play it, from the bank index or an Opus recording; the hit carries its files (A4 step 3)", () => {
  const banked = { lines: [], events: [...events, { name: "mus_q307_coma_START", hash: 2322443880, tags: ["music"], sounds: [], music: true, media: [189742427, 854154025], wem: [189742427, 854154025], chosen: "Plays one of 2 sounds, chosen by a switch or state" }] };
  const found = searchSounds(banked, parseQuery("sound:854154025"));
  assert.deepEqual(found.map((h) => (h.kind === "event" ? h.event.name : "")), ["mus_q307_coma_START"]);
  assert.deepEqual(searchSounds(banked, parseQuery("sound:2")).map((h) => (h.kind === "event" ? h.event.name : "")), ["w_melee_katana_equip"], "an Opus recording's id");
  const v = hitView(found[0], "f");
  assert.ok(v.kind === "event" && v.chosen === "Plays one of 2 sounds, chosen by a switch or state" && v.mediaCount === 2);
  assert.ok(v.kind === "event" && v.wem?.[1] === "base\\sound\\soundbanks\\media\\854154025.wem");
});

test("events: by name, tag, hash, music; kind keeps one side", () => {
  assert.deepEqual(ids("katana"), ["w_melee_katana_equip"]);
  assert.deepEqual(ids("tag:melee"), ["w_melee_katana_equip"]);
  assert.deepEqual(ids("746693166"), ["w_melee_katana_equip"]);
  assert.deepEqual(ids("music:yes"), ["mus_q307_reunion"]);
  assert.deepEqual(ids("q307", "event"), ["mus_q307_reunion"]);
  assert.deepEqual(ids("q307", "line"), ["1", "2", "3"].sort((a, b) => ids("q307", "line").indexOf(a) - ids("q307", "line").indexOf(b)));
  assert.ok(isMusic("mus_q307_reunion", []) && isMusic("x", ["Quest music"]) && !isMusic("w_melee", ["Melee"]));
});

test("facets, the hit as shown for each V, and paging", () => {
  const p = parseQuery("q307");
  const hits = searchSounds(data, p);
  const f = facets(hits, p);
  assert.deepEqual(f.find((x) => x.field === "speaker")?.values, [{ value: "judy", count: 2 }, { value: "civ_mid_m", count: 1 }]);
  assert.deepEqual(facets(hits, parseQuery("q307 speaker:judy")).find((x) => x.field === "speaker")?.values, [{ value: "civ_mid_m", count: 1 }], "a value in the query is not offered again");
  const breathe = searchSounds(data, parseQuery("breathe"))[0];
  assert.deepEqual([hitView(breathe, "f"), hitView(breathe, "m")].map((v) => v.kind === "line" && [v.text, v.file.endsWith("_m_1.wem"), v.otherV]), [
    ["Breathe, just breathe.", false, "Breathe, choom, breathe."],
    ["Breathe, choom, breathe.", true, "Breathe, just breathe."],
  ]);
  assert.deepEqual(pageOf([1, 2, 3, 4, 5], 2, 2), { items: [3, 4], page: 2, pages: 3, total: 5 });
  assert.deepEqual(pageOf([1, 2], 9, 2).page, 1);
  assert.deepEqual(pageOf([], 1, 2), { items: [], page: 1, pages: 1, total: 0 });
});
