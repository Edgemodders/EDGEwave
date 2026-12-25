// A side bar view's Filter and Search, as every EDGE tool has them (the owner's rule, 2026-12-20, in EDGEweb's
// CLAUDE.md): Search decides what is in the view, Filter narrows whatever it shows, the full list or the search's
// hits. Both stay on until cleared, each with its own Clear, and both show in the view's header. Clearing one keeps
// the other. The matching itself is src/assetTree.ts's (compileFilter, compileSearch).

import * as vscode from "vscode";
import { compileFilter, compileSearch, type AssetFilter, type ViewSearch } from "./assetTree";

export class ViewQuery {
  filter?: AssetFilter;
  search?: ViewSearch;
  private view?: vscode.TreeView<unknown>;
  /**
   * The rows open while no query is on, by a key that does not change with the query. VS Code forgets a row's state
   * once a filter or a search has hidden it, so the view gives it back (EDGEfx's finding, 2026-12-21).
   */
  private readonly open = new Set<string>();
  /**
   * The rows folded by hand while a query is on: they stay folded when the query changes, in every EDGE tool (the
   * owner's answer, 2026-12-25: "It stays as I left it: folded stays folded"). Forgotten once no query is on.
   */
  private readonly folded = new Set<string>();

  /**
   * `key`: the view's short name, for its context keys (edgewave.<key>Filtered, edgewave.<key>Searched), which show
   * the Clear buttons. `what`: what the view lists, for the input boxes ("the game's sounds").
   */
  constructor(
    private readonly key: string,
    private readonly what: string,
    private readonly changed: () => void,
  ) {}

  /** `keyOf`: a folder row's key, the same with or without a query; undefined for a row with no state to keep. */
  attach(view: vscode.TreeView<unknown>, keyOf?: (element: unknown) => string | undefined): vscode.TreeView<unknown> {
    this.view = view;
    if (keyOf) {
      const keep = (e: { element: unknown }, opened: boolean) => {
        const key = keyOf(e.element);
        if (!key) return;
        if (this.active) opened ? this.folded.delete(key) : this.folded.add(key);
        else opened ? this.open.add(key) : this.open.delete(key);
      };
      view.onDidExpandElement((e) => keep(e, true));
      view.onDidCollapseElement((e) => keep(e, false));
    }
    this.show();
    return view;
  }

  /** A folder row's state: open while a query is on (or `whenActive`) unless folded by hand then, else as the modder left it. */
  state(key: string, whenActive = vscode.TreeItemCollapsibleState.Expanded): vscode.TreeItemCollapsibleState {
    if (this.active) return this.folded.has(key) ? vscode.TreeItemCollapsibleState.Collapsed : whenActive;
    return this.open.has(key) ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
  }

  /** Something in the view to narrow or to find: a filter or a search is on. */
  get active(): boolean {
    return !!(this.filter || this.search);
  }

  /** For tree item ids: a change of the query makes new items, so a narrowed tree opens afresh. */
  get stamp(): string {
    return `${this.search?.text ?? ""}|${this.filter?.pattern ?? ""}`;
  }

  setFilter(pattern: string | undefined): void {
    this.filter = pattern ? compileFilter(pattern) : undefined;
    this.show();
    this.changed();
  }

  setSearch(text: string | undefined): void {
    this.search = text ? compileSearch(text) : undefined;
    this.show();
    this.changed();
  }

  async askFilter(): Promise<void> {
    const v = await vscode.window.showInputBox({
      title: `Filter ${this.what}`,
      prompt: "Narrows what the view shows. Words that must all be in the name or path, in any order (judy q307), or a pattern with * and ? (*_q307_f_*)",
      value: this.filter?.pattern ?? "",
    });
    if (v !== undefined) this.setFilter(v.trim() || undefined);
  }

  async askSearch(hint: string): Promise<void> {
    const v = await vscode.window.showInputBox({ title: `Search ${this.what}`, prompt: hint, value: this.search?.text ?? "" });
    if (v !== undefined) this.setSearch(v.trim() || undefined);
  }

  /**
   * The note for an empty list, saying which emptied it. `hits`: how many rows the search (or the full list) had
   * before the filter; `none`: what the list holds, such as "sound effect".
   */
  emptyNote(hits: number, none: string): string | undefined {
    const s = this.search?.text, f = this.filter?.pattern;
    if (s && !hits) return `No ${none} matches the search “${s}”`;
    if (f && s) return `The filter “${f}” hides all ${hits} of the search's hits`;
    // An empty list with nothing in it to hide: the filter did not empty it.
    if (f && !hits) return undefined;
    if (f) return `The filter “${f}” hides every ${none} here`;
    return undefined;
  }

  private show(): void {
    if (!this.active) this.folded.clear();
    // edgewave.<key>Filtered also picks the funnel: filled while a filter is on (the EDGE tools' rule, 2026-12-25).
    void vscode.commands.executeCommand("setContext", `edgewave.${this.key}Filtered`, !!this.filter);
    void vscode.commands.executeCommand("setContext", `edgewave.${this.key}Searched`, !!this.search);
    if (this.view) this.view.description = [this.search && `search: ${this.search.text}`, this.filter && `filter: ${this.filter.pattern}`].filter(Boolean).join(" · ") || undefined;
  }
}
