// A4 step 1: the voice lines with their subtitles (src/voIndex.ts), on records shaped as WolvenKit's JSON has them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { compileSearch } from "../src/assetTree";
import { buildVoIndex, joinLines, languages, lineScorer, sceneFiles, searchLines, speakerAndQuest, subtitleText, voiceMap, linesByWem, type VoIndex } from "../src/voIndex";

const res = (p: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags: "Soft" });
const doc = (entries: unknown[]) => ({ Data: { RootChunk: { $type: "JsonResource", root: { HandleId: "0", Data: { $type: "x", entries } } } } });
const vomap = doc([
  { $type: "locVoLineEntry", femaleResPath: res("base\\localization\\en-us\\vo\\judy_q307_f_2e6b759be83bc000.wem"), maleResPath: res("base\\localization\\en-us\\vo\\judy_q307_f_2e6b759be83bc000.wem"), stringId: "11" },
  { $type: "locVoLineEntry", femaleResPath: res("base\\localization\\en-us\\vo\\v_q307_f_19b34720d962a000.wem"), maleResPath: res("base\\localization\\en-us\\vo\\v_q307_m_19b34720d962a000.wem"), stringId: "12" },
]);
const list = doc([{ subtitleFile: res("base\\localization\\en-us\\subtitles\\quest\\q307\\q307_02_dive.json"), subtitleGroup: { $value: "quest" } }]);
const scene = doc([
  { femaleVariant: "Hold your breath, V.", maleVariant: "", stringId: "11" },
  { femaleVariant: "Ready when you are.", maleVariant: "Ready, choom.", stringId: "12" },
  { femaleVariant: "A line with no voice.", maleVariant: "", stringId: "13" },
]);

test("languages: English, and the game's subtitle language when it is another", () => {
  const settings = (v: string) => JSON.stringify({ data: [{ group_name: "/language", options: [{ name: "VoiceOver", value: "en-us" }, { name: "Subtitles", value: v }] }] });
  assert.deepEqual(languages(settings("en-us")), ["en-us"]);
  assert.deepEqual(languages(settings("de-de")), ["en-us", "de-de"]);
  assert.deepEqual(languages("not json"), ["en-us"]);
  assert.deepEqual(languages(undefined), ["en-us"]);
});

test("speakerAndQuest from a voice line's file name", () => {
  assert.deepEqual(speakerAndQuest("base\\localization\\en-us\\vo\\aaron_waines_mq306_m_0123456789abcdef.wem"), { speaker: "aaron_waines", quest: "mq306" });
  assert.deepEqual(speakerAndQuest("x.wem"), {});
  // Street lines: the part before the gender is not a quest (the nightly run's Quests buttons held fat, 40, 01, default).
  assert.deepEqual(speakerAndQuest("vo\\ncpd_low_f_06_bra_40_fat_f_19e050df6769e004.wem"), { speaker: "ncpd_low_f_06_bra_40_fat" });
  assert.deepEqual(speakerAndQuest("vo\\civ_mid_m_default_f_19e050df6769e004.wem"), { speaker: "civ_mid_m_default" });
  assert.deepEqual(speakerAndQuest("vo\\judy_sq027_f_19e050df6769e004.wem"), { speaker: "judy", quest: "sq027" });
  assert.deepEqual(speakerAndQuest("vo\\v_ep1_f_19e050df6769e004.wem"), { speaker: "v", quest: "ep1" });
});

test("joinLines: a line is its .wem files and its words, joined by the id; lines with no voice are left out", () => {
  const vo = voiceMap(doc(vomap.Data.RootChunk.root.Data.entries).Data.RootChunk.root.Data.entries as Record<string, unknown>[]);
  assert.equal(vo.get("11")?.m, undefined, "the same file for both is one");
  const files = sceneFiles(list.Data.RootChunk.root.Data.entries as Record<string, unknown>[]);
  const lines = joinLines("en-us", vo, files.map((f) => ({ ...f, entries: scene.Data.RootChunk.root.Data.entries as Record<string, unknown>[] })));
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[1], { id: "12", lang: "en-us", f: "base\\localization\\en-us\\vo\\v_q307_f_19b34720d962a000.wem", m: "base\\localization\\en-us\\vo\\v_q307_m_19b34720d962a000.wem", text: "Ready when you are.", textM: "Ready, choom.", scene: "q307_02_dive", group: "quest", speaker: "v", quest: "q307" });
});

test("buildVoIndex through a stand-in bridge, then searchLines and linesByWem", async () => {
  const bridge = {
    search: async (q: string) => ({ total: 1, items: [{ name: /voiceovermap/.test(q) ? "base\\localization\\en-us\\voiceovermap.json" : /subtitles\.json/.test(q) ? "base\\localization\\en-us\\subtitles\\subtitles.json" : "x" }] }),
    toJson: async (p: string) => ({ json: /voiceovermap/.test(p) ? vomap : /subtitles\.json$/.test(p) ? list : JSON.stringify(scene) }),
  };
  const notes: string[] = [];
  const index: VoIndex = await buildVoIndex(bridge, ["en-us"], "s1", (t) => notes.push(t));
  assert.equal(index.lines.length, 2);
  assert.ok(notes.some((n) => /subtitles/.test(n)));
  assert.deepEqual(searchLines(index, compileSearch("breath")!).map((l) => l.id), ["11"]);
  assert.deepEqual(searchLines(index, compileSearch("judy")!).map((l) => l.id), ["11"], "by the speaker");
  assert.deepEqual(searchLines(index, compileSearch("choom ready")!).map((l) => l.id), ["12"], "male V's words count");
  assert.equal(linesByWem(index).get("base\\localization\\en-us\\vo\\v_q307_m_19b34720d962a000.wem")?.id, "12");
});

test("buildVoIndex: a holocall map's recording of a line is kept on the line (also), the main map's files first", async () => {
  const holo = doc([{ $type: "locVoLineEntry", femaleResPath: res("base\\localization\\en-us\\vo_holocall\\judy_q307_f_2e6b759be83bc000.wem"), maleResPath: res("base\\localization\\en-us\\vo_holocall\\judy_q307_f_2e6b759be83bc000.wem"), stringId: "11" }]);
  const bridge = {
    // The holocall map listed first, as a search may list it: the main map still gives the line's own files.
    search: async (q: string) => ({ total: 2, items: /voiceovermap/.test(q) ? [{ name: "base\\localization\\en-us\\voiceovermap_holocall.json" }, { name: "base\\localization\\en-us\\voiceovermap.json" }] : [{ name: /subtitles\.json/.test(q) ? "base\\localization\\en-us\\subtitles\\subtitles.json" : "x" }] }),
    toJson: async (p: string) => ({ json: /voiceovermap_holocall/.test(p) ? holo : /voiceovermap/.test(p) ? vomap : /subtitles\.json$/.test(p) ? list : JSON.stringify(scene) }),
  };
  const index = await buildVoIndex(bridge, ["en-us"], "s1");
  const judy = index.lines.find((l) => l.id === "11")!;
  assert.equal(judy.f, "base\\localization\\en-us\\vo\\judy_q307_f_2e6b759be83bc000.wem");
  assert.deepEqual(judy.also, ["base\\localization\\en-us\\vo_holocall\\judy_q307_f_2e6b759be83bc000.wem"]);
  assert.equal(linesByWem(index).get("base\\localization\\en-us\\vo_holocall\\judy_q307_f_2e6b759be83bc000.wem")?.id, "11", "a holocall row shows the line's words");
});

test("subtitleText: the words the player reads, without the game's markup (shapes from 2.51's English subtitles)", () => {
  assert.equal(subtitleText(`<mothertongue l="rus" m="Spasibo." b="Yes, yes. " a=""/>`), "Yes, yes. Spasibo.");
  assert.equal(subtitleText(`<mothertongue l="rus" m="Blyaaa" b="" a=", I hope we get there first."/>`), "Blyaaa, I hope we get there first.");
  assert.equal(subtitleText(`<kiroshi l="fra" o="Oh là... Qu'est-ce qui se passe ?" t="Whoa... What's going on?" b="" a=""/>`), "Whoa... What's going on?");
  assert.equal(
    subtitleText(`<mothertongue l="mex" m="mamá" b="You raise a glass to your " a=", your <Rich color=\\"MainColors.ActiveBlue\\">hermana</>. But \\"this\\" – no."/>`),
    `You raise a glass to your mamá, your hermana. But "this" – no.`,
  );
  assert.equal(subtitleText("Plain words, [...] kept."), "Plain words, [...] kept.");
});

test("lineScorer: the speaker and the quest count as much as a word said, so judy q307 puts Judy's q307 lines first", () => {
  const score = lineScorer(compileSearch("judy q307")!);
  const line = (speaker: string, quest: string) => ({ id: "1", lang: "en-us", text: "Hey.", scene: `${quest}_01`, group: "quest", speaker, quest });
  assert.ok(score(line("judy", "q307")) > score(line("civ_mid_m_01", "q307")));
  assert.equal(score(line("panam", "q101")), 0);
});
