// Which folder rows of a side bar view are open, as the modder left them, through Filter and Search (src/viewQuery.ts).
// Pure, for the unit tests. The owner's rules: VS Code forgets a row's state once a query hides it, so the view keeps
// it (EDGEfx's finding, 2026-12-21); and a row folded by hand while a query is on stays as left: "folded stays folded,
// in every tool" (2026-12-25), also after the query is cleared.

export type FoldState = "open" | "folded" | "default";

export class Folds {
  /** Rows open when no query is on. */
  private readonly open = new Set<string>();
  /** Rows folded by hand while a query is on: folded under the query, though a query opens its rows. */
  private readonly folded = new Set<string>();

  /** The modder opened or folded a row; `active`: a query is on. */
  toggled(key: string, opened: boolean, active: boolean): void {
    if (opened) {
      // Opened by hand, under a query or not: open once no query is on, as left.
      this.folded.delete(key);
      this.open.add(key);
    } else {
      if (active) this.folded.add(key);
      // Folded, with or without a query: folded once no query is on (EDGEweb's reading of f06fdf9, 2026-12-25).
      this.open.delete(key);
    }
  }

  /** A row's state: under a query, folded if folded by hand, else the query's own (default); without, as left. */
  state(key: string, active: boolean): FoldState {
    if (active) return this.folded.has(key) ? "folded" : "default";
    return this.open.has(key) ? "open" : "folded";
  }

  /**
   * No query is on any more: the next query opens its rows afresh (step 6b). The owner's rule for every tool,
   * 2026-12-25: a row folded while filtering stays folded through changed words and Clear, until a new filter finds
   * something inside it.
   */
  queryCleared(): void {
    this.folded.clear();
  }
}
