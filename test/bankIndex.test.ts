// A4 step 3: the bank index (src/bankIndex.ts), on a small graph shaped as REDbridge's sound.graph answers (its README,
// and a spike against game 2.51): a sound effect chosen at random, a music cue whose tracks are .wem files, a missing object.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBankIndex, chosenBy, chosenWords, eventsByMedia, wemPath, type SoundGraph } from "../src/bankIndex";

const graph: SoundGraph = {
  events: [
    { id: 1337780739, name: "w_melee_katana_equip", actions: [{ name: "play", target: 10, targetIsBus: false }, { name: "stop", target: 99 }], media: [539855809, 746693166, 843918980] },
    { id: 2322443880, actions: [{ name: "set switch", target: 5 }, { name: "play", target: 20, targetIsBus: false }], media: [189742427, 854154025] },
    { id: 2913248083, name: "ui_menu_value_up", actions: [{ name: "play", target: 30, targetIsBus: false }], media: [439494209] },
    { id: 16568584, name: "lcm_bodyfall", actions: [{ name: "play", target: 5067270 }], media: [], missing: [5067270] },
    { id: 7, name: "nothing_at_all", actions: [], media: [] },
  ],
  nodes: {
    "10": { id: 10, kind: "random or sequence container", children: [11, 12, 13] },
    "11": { id: 11, kind: "sound" }, "12": { id: 12, kind: "sound" }, "13": { id: 13, kind: "sound" },
    "20": { id: 20, kind: "music switch", children: [21, 22] },
    "21": { id: 21, kind: "music playlist", children: [23] }, "22": { id: 22, kind: "music playlist", children: [24] },
    "23": { id: 23, kind: "music segment", children: [25] }, "24": { id: 24, kind: "music segment", children: [26] },
    "25": { id: 25, kind: "music track" }, "26": { id: 26, kind: "music track" },
    "30": { id: 30, kind: "sound" },
  },
};
const media = ["base\\sound\\soundbanks\\media\\189742427.wem", "base\\sound\\soundbanks\\media\\854154025.wem", "base\\sound\\soundbanks\\media\\111.wem"];

test("buildBankIndex: each event's media, how one is chosen, and which media are .wem files", () => {
  const index = buildBankIndex(graph, media, "s1");
  assert.deepEqual(index.events["1337780739"], { m: [539855809, 746693166, 843918980], by: ["random"] });
  assert.deepEqual(index.events["2322443880"], { m: [189742427, 854154025], by: ["switch"] });
  assert.deepEqual(index.events["2913248083"], { m: [439494209] }, "one sound: nothing to choose");
  assert.deepEqual(index.events["16568584"], { m: [], missing: 1 });
  assert.equal(index.events["7"], undefined, "an event with nothing to play is left out");
  assert.deepEqual(index.wem, [189742427, 854154025], "only the .wem files an event reaches");
  assert.equal(index.stamp, "s1");
});

test("chosenBy follows the play targets down; a container with one child chooses nothing", () => {
  assert.deepEqual(chosenBy(graph, [10]), ["random"]);
  assert.deepEqual(chosenBy(graph, [20]), ["switch"]);
  assert.deepEqual(chosenBy({ events: [], nodes: { "1": { id: 1, kind: "switch container", children: [2] }, "2": { id: 2, kind: "sound" } } }, [1]), []);
  assert.deepEqual(chosenBy(graph, [404]), [], "a target no bank defines");
});

test("a sound to the events that play it, a media path, and the words", () => {
  const index = buildBankIndex(graph, media, "s1");
  assert.deepEqual(eventsByMedia(index).get(854154025), [2322443880]);
  assert.equal(wemPath(854154025), "base\\sound\\soundbanks\\media\\854154025.wem");
  assert.equal(chosenWords(index.events["1337780739"]), "Plays one of 3 sounds, chosen at random or in sequence");
  assert.equal(chosenWords(index.events["2322443880"]), "Plays one of 2 sounds, chosen by a switch or state");
  assert.equal(chosenWords(index.events["2913248083"]), "Plays one sound");
  assert.equal(chosenWords({ m: [1, 2] }), "Plays 2 sounds");
});
