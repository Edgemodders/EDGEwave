// Which page of the EDGE wiki covers which part of EDGEwave (EDGEwave #16, as REDcode and EDGEhack have it; no VS Code
// imports). Pages are relative to the wiki's root, https://edgemodders.ai/wiki/; anchors are the wiki's own heading
// ids. Check them on the live wiki with `npm run check:wiki` whenever the wiki's EDGEwave pages change.

/**
 * Each view's wiki page, by its id (`edgewave.<view>`; the Desk's id is still `sounds`). Each has a command
 * `edgewave.wiki.<view>` in package.json, shown on that view's title bar.
 */
export const WikiPages: Record<string, string> = {
  sounds: "edgewave/finding.html#the-desk",
  project: "edgewave/finding.html#the-project-view",
  library: "edgewave/finding.html#the-library-view",
  gameAssets: "edgewave/finding.html#browse-game-assets",
};

export const WikiHome = "edgewave/index.html";

/** Each editor tab's page, by its view type (the custom editor's or a panel's). */
const ByViewType: Record<string, string> = {
  "edgewave.sound": "edgewave/editing.html",
  "edgewave.eventPreview": "edgewave/finding.html#the-hear-tab",
  "edgewave.voiceLines": "edgewave/voice-lines.html#the-voice-lines-panel",
};

/**
 * The wiki page for an editor tab, by its view type (VS Code may prefix a panel's, as `mainThreadWebview-<type>`).
 * EDGEwave's front page for anything else.
 */
export function wikiPageForTab(viewType: string | undefined): string {
  const type = viewType?.replace(/^.*?(edgewave\.)/, "$1") ?? "";
  return ByViewType[type] ?? WikiHome;
}
