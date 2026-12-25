// The wiki buttons (#16): each view and editor tab has its page, and package.json shows a button for each.
import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";
import { WikiHome, WikiPages, wikiPageForTab } from "../src/wikiPages";

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8")) as {
  contributes: {
    commands: { command: string; icon?: string }[];
    menus: Record<string, { command: string; when: string; group?: string }[]>;
    views: Record<string, { id: string }[]>;
    customEditors: { viewType: string }[];
  };
};

test("a tab's wiki page, with and without VS Code's prefix", () => {
  assert.equal(wikiPageForTab("edgewave.eventPreview"), "edgewave/finding.html#the-hear-tab");
  assert.equal(wikiPageForTab("mainThreadWebview-edgewave.voiceLines"), "edgewave/voice-lines.html#the-voice-lines-panel");
  for (const e of pkg.contributes.customEditors) assert.equal(wikiPageForTab(e.viewType), "edgewave/editing.html", e.viewType);
  assert.equal(wikiPageForTab("edgewave.other"), WikiHome);
  assert.equal(wikiPageForTab(undefined), WikiHome);
});

test("every EDGEwave view has its book button, kept out of the palette", () => {
  const { commands, menus, views } = pkg.contributes;
  const ids = Object.values(views).flat().map((v) => v.id).filter((id) => id.startsWith("edgewave."));
  assert.deepEqual(ids.map((id) => id.slice("edgewave.".length)).sort(), Object.keys(WikiPages).sort());
  for (const id of ids) {
    const command = `edgewave.wiki.${id.slice("edgewave.".length)}`;
    assert.equal(commands.find((c) => c.command === command)?.icon, "$(book)", command);
    assert.deepEqual(menus["view/title"].filter((m) => m.command === command), [{ command, when: `view == ${id}`, group: "navigation@9" }]);
    assert.equal(menus.commandPalette.find((m) => m.command === command)?.when, "false", command);
  }
  // Connect an Assistant is in the root view's ... menu, as in every EDGE tool with an MCP server.
  const connect = menus["view/title"].filter((m) => m.command === "edgewave.connectAssistant");
  assert.equal(connect.length, 1);
  assert.ok(connect[0].when === `view == ${ids[0]}` && !connect[0].group?.startsWith("navigation"));
  assert.equal(menus["editor/title"].filter((m) => m.command === "edgewave.wiki.editor").length, 1);
});

test("EDGEkit's side bar header book is put in when packaging, never in the source, where F5 shows an error for it", () => {
  const source = pkg as typeof pkg & { enabledApiProposals?: unknown; contributes: { viewsContainers: { activitybar: { id: string }[] } } };
  assert.ok(!("viewContainer/title" in source.contributes.menus), "take viewContainer/title out of package.json");
  assert.ok(!source.enabledApiProposals, "the Marketplace refuses enabledApiProposals");
  assert.ok(source.contributes.commands.some((c) => c.command === "edgewave.openWiki"));
  assert.equal(source.contributes.viewsContainers.activitybar[0].id, "edgewave");
  assert.match(fs.readFileSync("tools/package-extension.mjs", "utf8"), /HeaderBook = "edgewave\.openWiki"/);
  assert.match(JSON.parse(fs.readFileSync("package.json", "utf8")).scripts.package, /tools\/package-extension\.mjs/, "EDGEkit's builds call npm run package");
  const flow = fs.readFileSync(".github/workflows/publish.yml", "utf8");
  assert.match(flow, /vsce publish --packagePath "\$\{VSIX\}"/, "the Marketplace gets the plain copy");
  assert.match(flow, /ovsx publish "\$\{OPENVSX:-\$\{VSIX\}\}"/, "Open VSX gets EDGEkit's");
});
