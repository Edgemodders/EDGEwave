// A5: the audio metadata index (src/metaIndex.ts), on entries shaped as the game's cooked_metadata.audio_metadata reads
// through REDcode's cr2w.toJson (a spike against game 2.51, 2026-12-31): a melee weapon with its sounds per action and
// per hit type, a radio station with its tracks, and a name that is not an event. Then Sound Search's object: and radio:.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMetaIndex, eventsIn, kindWords, stationWords } from "../src/metaIndex";
import { hitView, parseQuery, roleWords, searchSounds, type EventItem } from "../src/soundSearch";

const cname = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const melee = (e: string, extra: object = {}) => ({ $type: "audioMeleeEvent", event: cname(e), params: [{ $type: "audioAudSimpleParameter", name: cname("RTPC_w_melee_volume"), value: 1 }], ...extra });
const katana = {
  $type: "audioMeleeWeaponConfiguration",
  name: cname("audio_melee_metadata_katana"),
  equipSound: { $type: "audioMeleeSound", events: [melee("w_melee_katana_equip")] },
  blockSound: { $type: "audioMeleeSound", events: [melee("w_melee_katana_impact_block")] },
  meleeSoundsByHitPerMaterialType: {
    HandleId: "2400",
    Data: { $type: "audioMeleeHitTypeMeleeSoundDictionary", entries: [{ $type: "audioMeleeHitTypeMeleeSoundDictionaryItem", key: "Cut", name: cname("None"), value: { $type: "audioMeleeSound", events: [melee("w_melee_katana_impact_basic")] } }] },
  },
};
const station = { $type: "audioRadioStationMetadata", blips: [], name: cname("radio_station_01_att_rock"), speaker: "MaximumMike", tracks: [cname("mus_radio_01_att_rock_chippin_in"), cname("mus_radio_01_att_rock_black_dog")] };
const json = (entries: object[]) => ({ Data: { RootChunk: { $type: "audioCookedMetadataResource", entries: entries.map((Data, i) => ({ HandleId: String(i), Data })) } } });
const events = new Set(["w_melee_katana_equip", "w_melee_katana_impact_block", "w_melee_katana_impact_basic", "mus_radio_01_att_rock_chippin_in"]);
const isEvent = (n: string) => events.has(n.toLowerCase());

test("an entry's events, each with what it is for; a name that is not an event is left out", () => {
  assert.deepEqual(eventsIn(katana, isEvent), [
    { event: "w_melee_katana_equip", role: "equipSound" },
    { event: "w_melee_katana_impact_block", role: "blockSound" },
    { event: "w_melee_katana_impact_basic", role: "meleeSoundsByHitPerMaterialType Cut" },
  ]);
  assert.equal(kindWords("audioMeleeWeaponConfiguration"), "melee weapon configuration");
  assert.equal(roleWords("meleeSoundsByHitPerMaterialType Cut"), "melee sounds by hit per material type, cut");
});

test("the index: events to the things that use them, and the radio stations with every track", () => {
  const index = buildMetaIndex([json([katana, station])], isEvent, "s");
  assert.deepEqual(index.uses["w_melee_katana_equip"], [{ o: "audio_melee_metadata_katana", k: "melee weapon configuration", r: "equipSound" }]);
  assert.deepEqual(index.uses["mus_radio_01_att_rock_chippin_in"], [{ o: "radio_station_01_att_rock", k: "radio station", r: "track" }]);
  // A station's tracks are kept whole, even one the event list does not know.
  assert.deepEqual(index.radios, [{ name: "radio_station_01_att_rock", dj: "MaximumMike", tracks: ["mus_radio_01_att_rock_chippin_in", "mus_radio_01_att_rock_black_dog"] }]);
  assert.equal(stationWords("radio_station_01_att_rock"), "att rock");
});

test("Sound Search: object: finds a thing's events, radio: a station's tracks, and details list who uses an event", () => {
  const index = buildMetaIndex([json([katana, station])], isEvent, "s");
  const item = (name: string, hash: number): EventItem => ({ name, hash, tags: [], sounds: [], music: name.startsWith("mus_"), used: index.uses[name] });
  const data = { lines: [], events: [item("w_melee_katana_equip", 1), item("w_melee_katana_impact_basic", 2), item("mus_radio_01_att_rock_chippin_in", 3), item("ui_menu_value_up", 4)] };
  assert.deepEqual(searchSounds(data, parseQuery("object:katana")).map((h) => (h.kind === "event" ? h.event.name : "")).sort(), ["w_melee_katana_equip", "w_melee_katana_impact_basic"]);
  assert.deepEqual(searchSounds(data, parseQuery('radio:"att rock"')).map((h) => (h.kind === "event" ? h.event.name : "")), ["mus_radio_01_att_rock_chippin_in"]);
  assert.equal(searchSounds(data, parseQuery("object:att_rock")).length, 0, "a station is radio:, not object:");
  const v = hitView(searchSounds(data, parseQuery("object:katana equip"))[0], "f");
  assert.equal(v.kind, "event");
  if (v.kind === "event") assert.deepEqual([v.usedBy, v.usedCount], [[{ name: "audio_melee_metadata_katana", kind: "melee weapon configuration", what: "equip sound" }], 1]);
});
