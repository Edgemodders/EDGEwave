// The EDGE wiki's pages on EDGEwave, in an editor tab (EDGEwave #16, as REDcode and EDGEhack have it): a book button on
// each EDGEwave view opens that view's section, one on EDGEwave's editor tabs opens the page on what the tab shows, and
// EDGEwave: Open the Wiki opens EDGEwave's front page. Every book opens its page in a tab of the editor (the owner's word,
// 2026-12-22): the editor's integrated browser, whose tab has its own Open in External Browser; else VS Code's Simple
// Browser (the wiki allows being framed); else the system browser. The map from views and tabs to pages is in wikiPages.ts.

import * as vscode from "vscode";
import { WikiHome, WikiPages, wikiPageForTab } from "./wikiPages";

const WikiBase = "https://edgemodders.ai/wiki/";

/** Opens a wiki page (relative to the wiki's root) in an editor tab, or in the browser when that cannot be done. */
async function openWiki(page: string): Promise<void> {
  const url = WikiBase + page;
  for (const command of ["workbench.action.browser.open", "simpleBrowser.show"]) {
    try {
      await vscode.commands.executeCommand(command, url);
      return;
    } catch {
      // Not in this editor (an older VS Code, or EDGEkit in a browser): the next way.
    }
  }
  await vscode.env.openExternal(vscode.Uri.parse(url));
}

/** The active tab's view type, for its wiki page. */
function activeViewType(): string | undefined {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  if (input instanceof vscode.TabInputCustom) return input.viewType;
  if (input instanceof vscode.TabInputWebview) return input.viewType;
  return undefined;
}

export function registerWiki(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand("edgewave.wiki", () => openWiki(WikiHome)),
    // The book in the top side bar header, in EDGEkit only (its viewContainer/title menu, a proposed API it allows for the
    // EDGE tools): the front page, in a tab, as every book. The menu entry is only in the copy for EDGEkit
    // (tools/package-extension.mjs): in the source VS Code shows an error for it at every F5.
    vscode.commands.registerCommand("edgewave.openWiki", () => openWiki(WikiHome)),
    ...Object.entries(WikiPages).map(([view, page]) => vscode.commands.registerCommand(`edgewave.wiki.${view}`, () => openWiki(page))),
    vscode.commands.registerCommand("edgewave.wiki.editor", () => openWiki(wikiPageForTab(activeViewType()))),
  );
}
