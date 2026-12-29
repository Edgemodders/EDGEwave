// Search and Filter in the side bar views (the EDGE tools' rule of 2026-12-20): Search takes loose words in names and
// tags, Filter the exact words typed; the Library's Filter keeps the folders on the way to a match; every view has a
// Filter and its Clear, Game Assets a Search too, with the rule's words, out of the palette.
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { compileFilter, compileSearch } from "../src/assetTree";
import { Folds } from "../src/folds";
import { stateLine, stateWord } from "../src/viewState";

test("the state: in full on a line above the rows, a short word in the header (the owner's word, 2026-12-26)", () => {
  assert.equal(stateLine("katana", "equip"), `Search: "katana" · Filter: "equip"`);
  assert.equal(stateLine(undefined, "judy q307"), `Filter: "judy q307"`);
  assert.equal(stateLine(), undefined);
  assert.equal(stateWord("katana", "equip"), "searched, filtered");
  assert.equal(stateWord("katana"), "searched");
  assert.equal(stateWord(), undefined);
});
import { libraryMatches } from "../src/library";

test("Folds: a row folded by hand under a filter stays folded, also after Clear; a new filter opens rows afresh", () => {
  const f = new Folds();
  f.toggled("voiceRoot:ep1", true, false); // opened before the filter
  assert.equal(f.state("voiceRoot:ep1", true), "default", "a filter opens its rows");
  f.toggled("voiceRoot:ep1", false, true); // folded by hand while the filter is on
  assert.equal(f.state("voiceRoot:ep1", true), "folded", "folded under the filter, as the filter changes");
  f.queryCleared(); // Clear
  assert.equal(f.state("voiceRoot:ep1", false), "folded", "still folded after Clear (the owner, 2026-12-25)");
  assert.equal(f.state("voiceRoot:ep1", true), "default", "the next filter opens it afresh (step 6b)");
  f.toggled("voiceRoot:base", true, true); // opened by hand under a query
  f.queryCleared();
  assert.equal(f.state("voiceRoot:base", false), "open", "opened under a query: open after Clear, as left");
  assert.equal(f.state("voiceRoot:other", false), "folded", "a row never opened is folded");
});

test("Search: any word, a part of the name or of a tag; the score counts the words found", () => {
  const s = compileSearch("  Katana, equip melee ")!;
  assert.deepEqual(s.words, ["katana", "equip", "melee"]);
  assert.equal(s.score("w_melee_katana_equip", []), 3);
  assert.equal(s.score("w_melee_katana_unequip", []), 3, "a part of a word counts: unequip has equip");
  assert.equal(s.score("w_gun_shot", ["Melee"]), 1, "a tag counts");
  assert.equal(s.score("amb_rain", ["Weather"]), 0);
  assert.equal(compileSearch("   "), undefined);
});

test("Filter: every word typed, in any order, in the name or path; it never matches what Search would", () => {
  const f = compileFilter("q307 judy")!;
  assert.ok(f.test("base\\localization\\en-us\\vo\\judy_q307_f_2e6b759be83bc000.wem"));
  assert.ok(!f.test("base\\localization\\en-us\\vo\\judy_q306_f_1.wem"));
  assert.ok(!compileFilter("melee")!.test("w_gun_shot"), "a tag is not in the name: Filter does not see it");
});

test("libraryMatches: a folder holds a matching sound at any depth, by its title or file name after its folders", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ew-libq-"));
  try {
    const item = (rel: string, title: string) => {
      const dir = path.join(root, ...rel.split("/"), `${title}.sound.asset`);
      fs.mkdirSync(path.join(dir, "source", "raw"), { recursive: true });
      fs.writeFileSync(path.join(dir, "asset.json"), JSON.stringify({ format: 1, id: title, name: title, kind: "sound", main: `source/raw/${title}.edgewave`, render: `source/raw/${title}.wav`, version: 1 }));
    };
    item("Sounds/Doors", "Front door");
    fs.mkdirSync(path.join(root, "Voice"), { recursive: true });
    fs.writeFileSync(path.join(root, "Voice", "hello.wav"), "");
    const has = (rel: string, words: string) => libraryMatches(root, rel, (r) => compileFilter(words)!.test(r));
    assert.equal(has("Sounds", "front"), true);
    assert.equal(has("Sounds", "doors front"), true, "a folder's name is part of the path");
    assert.equal(has("Sounds", "hello"), false);
    assert.equal(has("Voice", "hello"), true, "a plain sound file counts too");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("every view has Filter... and one Clear at a time, Game Assets Search... too; the Clears in the palette while they clear something", () => {
  const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")) as { contributes: { commands: { command: string; title: string; icon?: string }[]; menus: Record<string, { command: string; when?: string; group?: string }[]> } };
  const { commands, menus } = pkg.contributes;
  const want: [string, string, string][] = [];
  for (const [key, view] of [["desk", "edgewave.sounds"], ["project", "edgewave.project"], ["library", "edgewave.library"], ["gameAssets", "edgewave.gameAssets"]]) {
    // The funnel is filled while a filter is on (the EDGE tools' rule, 2026-12-25): a twin command in the same slot.
    want.push([`edgewave.${key}.filter`, "Filter...", `view == ${view} && !edgewave.${key}Filtered`], [`edgewave.${key}.filterOn`, "Filter...", `view == ${view} && edgewave.${key}Filtered`]);
    assert.equal(commands.find((c) => c.command === `edgewave.${key}.filter`)?.icon, "$(filter)");
    assert.equal(commands.find((c) => c.command === `edgewave.${key}.filterOn`)?.icon, "$(filter-filled)");
    want.push([`edgewave.${key}.clearFilter`, "Clear the Filter", `view == ${view} && edgewave.${key}Filtered`]);
  }
  // The magnifier is filled while a search is on (the EDGE tools' rule, 2026-12-28), from EDGEweb's font, which the VSIX carries.
  want.push(["edgewave.gameAssets.search", "Search...", "view == edgewave.gameAssets && !edgewave.gameAssetsSearched"], ["edgewave.gameAssets.searchOn", "Search...", "view == edgewave.gameAssets && edgewave.gameAssetsSearched"]);
  assert.equal(commands.find((c) => c.command === "edgewave.gameAssets.searchOn")?.icon, "$(edgewave-search-filled)");
  const icons = (JSON.parse(fs.readFileSync("package.json", "utf8")) as { contributes: { icons: Record<string, { default: { fontPath: string } }> } }).contributes.icons;
  assert.ok(fs.existsSync(icons["edgewave-search-filled"].default.fontPath), "the font is in the repo");
  assert.ok(!fs.readFileSync(".vscodeignore", "utf8").split(/\r?\n/).some((l) => /^media\b/.test(l.trim())), "the VSIX carries media/");
  want.push(["edgewave.gameAssets.clearSearch", "Clear the Search", "view == edgewave.gameAssets && edgewave.gameAssetsSearched && !edgewave.gameAssetsFiltered"]);
  for (const [command, title, when] of want) {
    assert.equal(commands.find((c) => c.command === command)?.title, title, command);
    const place = menus["view/title"].filter((m) => m.command === command);
    assert.equal(place.length, 1, command);
    assert.equal(place[0].when, when, command);
    assert.match(place[0].group ?? "", /^navigation@/, command);
    const clear = /clear/i.test(command);
    assert.equal(menus.commandPalette.find((m) => m.command === command)?.when, clear ? when.split(" && ")[1] : "false", command);
    if (clear) {
      assert.equal(commands.find((c) => c.command === command)?.icon, "$(clear-all)", command);
      assert.equal(place[0].group, "navigation@3", `${command}: one slot for the Clears`);
    }
  }
  assert.ok(!commands.some((c) => /^Find\b/.test(c.title) || c.title === "Filter the Game's Sounds"), "no third verb, no old title");
});
