// A5: the audio metadata index (src/metaIndex.ts), on entries shaped as the game's cooked_metadata.audio_metadata reads
// through REDcode's cr2w.toJson (a spike against game 2.51, 2026-12-31): a melee weapon with its sounds per action and
// per hit type, a radio station with its tracks, and a name that is not an event. Then Sound Search's object: and radio:.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMetaIndex, eventsIn, kindWords, shownNames, stationWords, usesWithNames } from "../src/metaIndex";
import { facets, hitView, parseQuery, roleWords, searchSounds, type EventItem } from "../src/soundSearch";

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

// A5's extras (2027-01-02): a weapon's settings group names the entries that play (as wea_set_achilles names
// wea_pla_achilles), and TweakDB gives the names the player sees (Items.Preset_Achilles_*: audioName wea_set_achilles).
test("a group gets the events of the entries it names; TweakDB's shown names find it with object:", () => {
  const player = { $type: "audioPlayerWeaponSettings", name: cname("wea_pla_achilles"), fire: { $type: "audioWeaponEvent", event: cname("w_gun_achilles_fire") } };
  const group = { $type: "audioWeaponSettingsGroup", name: cname("wea_set_achilles"), playerSettings: cname("wea_pla_achilles"), npcSettings: cname("None") };
  // Two entries under one name (a katana's configuration and its variations) are both kept.
  const variations = { $type: "audioMeleeWeaponVariations", name: cname("audio_melee_metadata_katana"), playerWeaponConfigurationName: cname("wea_pla_achilles") };
  const isEvt = (n: string) => n === "w_gun_achilles_fire" || isEvent(n);
  const names = shownNames([
    { flats: { displayName: { key: "LocKey#3605", text: "M-179e Achilles" }, audioName: "wea_set_achilles", audioWeaponConfiguration: "None" } },
    { flats: { displayName: { key: "LocKey#40571", text: "Widow Maker" }, audioName: "wea_set_achilles" } },
    { flats: { displayName: { key: "LocKey#0", text: null }, audioName: "wea_set_nothing" } },
  ]);
  assert.deepEqual(names, { wea_set_achilles: ["M-179e Achilles", "Widow Maker"] });
  const index = buildMetaIndex([json([katana, variations, player, group])], isEvt, "s", names);
  assert.equal(index.version, 2);
  assert.deepEqual(index.uses["w_gun_achilles_fire"].map((u) => [u.o, u.r]), [["audio_melee_metadata_katana", "playerWeaponConfigurationName fire"], ["wea_pla_achilles", "fire"], ["wea_set_achilles", "playerSettings fire"]]);
  assert.deepEqual(index.uses["w_melee_katana_equip"].map((u) => u.o), ["audio_melee_metadata_katana"], "the configuration's events stay with its name");
  const used = usesWithNames(index, "w_gun_achilles_fire")!;
  assert.deepEqual(used.find((u) => u.o === "wea_set_achilles")!.s, ["M-179e Achilles", "Widow Maker"]);
  const data = { lines: [], events: [{ name: "w_gun_achilles_fire", hash: 9, tags: [], sounds: [], music: false, used }] };
  assert.equal(searchSounds(data, parseQuery('object:"widow maker"')).length, 1);
  const v = hitView(searchSounds(data, parseQuery("object:achilles"))[0], "f");
  if (v.kind === "event") assert.deepEqual(v.usedBy?.find((u) => u.name === "wea_set_achilles")?.shown, ["M-179e Achilles", "Widow Maker"]);
});

test("browsing: radio:* and object:* list them all, and the buttons name the most common things and stations", () => {
  const index = buildMetaIndex([json([katana, station])], isEvent, "s");
  const item = (name: string, hash: number): EventItem => ({ name, hash, tags: [], sounds: [], music: false, used: index.uses[name] });
  const data = { lines: [], events: [item("w_melee_katana_equip", 1), item("w_melee_katana_impact_block", 2), item("mus_radio_01_att_rock_chippin_in", 3), item("ui_menu_value_up", 4)] };
  const names = (q: string) => searchSounds(data, parseQuery(q)).map((h) => (h.kind === "event" ? h.event.name : "")).sort();
  assert.deepEqual(names("radio:*"), ["mus_radio_01_att_rock_chippin_in"]);
  assert.deepEqual(names("object:*"), ["w_melee_katana_equip", "w_melee_katana_impact_block"]);
  const f = facets(searchSounds(data, parseQuery("object:*")).concat(searchSounds(data, parseQuery("radio:*"))), parseQuery(""));
  assert.deepEqual(f.find((x) => x.field === "object")?.values, [{ value: "audio_melee_metadata_katana", count: 2 }]);
  assert.deepEqual(f.find((x) => x.field === "radio")?.values, [{ value: "01_att_rock", count: 1 }]);
});

test("after EDGEweb's run (2027-01-02): every station gets a button, and a sound many things share comes after a thing's own", () => {
  const stations = Array.from({ length: 18 }, (_, i) => ({ $type: "audioRadioStationMetadata", name: cname(`radio_station_${String(i + 1).padStart(2, "0")}_s`), speaker: "Stanley", tracks: [cname(`mus_radio_t${i}`)] }));
  const index = buildMetaIndex([json(stations)], () => false, "s");
  const events: EventItem[] = stations.map((_, i) => ({ name: `mus_radio_t${i}`, hash: i, tags: [], sounds: [], music: true, used: index.uses[`mus_radio_t${i}`] }));
  const f = facets(searchSounds({ lines: [], events }, parseQuery("radio:*")), parseQuery("radio:*"));
  assert.equal(f.find((x) => x.field === "radio")?.values.length, 18);
  const many = Array.from({ length: 20 }, (_, i) => ({ o: `thing_${i}`, k: "npc weapon settings", r: "melee" }));
  const own: EventItem = { name: "w_gun_achilles_fire", hash: 1, tags: [], sounds: [], music: false, used: [{ o: "wea_set_achilles", k: "weapon settings group", r: "fire", s: ["Widow Maker"] }] };
  const shared: EventItem = { name: "w_gun_npc_melee_hit", hash: 2, tags: [], sounds: [], music: false, used: [...many, { o: "wea_set_achilles", k: "weapon settings group", r: "melee", s: ["Widow Maker"] }] };
  assert.deepEqual(searchSounds({ lines: [], events: [shared, own] }, parseQuery('object:"widow maker"')).map((h) => (h.kind === "event" ? h.event.name : "")), ["w_gun_achilles_fire", "w_gun_npc_melee_hit"]);
});
