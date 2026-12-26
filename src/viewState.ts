// What a side bar view says about its Filter and Search (the owner's word, 2026-12-26, for every EDGE tool, in EDGEweb's
// CLAUDE.md): the full state, both at once, on a line above the rows (TreeView.message, which wraps in a narrow side
// bar), and a short word in the header too (TreeView.description). Shaped as REDcode's (viewSearchFilter.ts). Pure.

/** The line above the rows: Search: "katana" · Filter: "equip"; undefined with neither on. */
export function stateLine(search?: string, filter?: string): string | undefined {
  const parts = [search !== undefined && `Search: "${search}"`, filter !== undefined && `Filter: "${filter}"`].filter((p): p is string => !!p);
  return parts.length ? parts.join(" · ") : undefined;
}

/** The short word in the header: searched, filtered, or both. */
export function stateWord(search?: string, filter?: string): string | undefined {
  const parts = [search !== undefined && "searched", filter !== undefined && "filtered"].filter((p): p is string => !!p);
  return parts.length ? parts.join(", ") : undefined;
}
