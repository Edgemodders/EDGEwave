// The Sound Search page (src/soundSearchPanel.ts is its host, src/soundSearch.ts the search): a query box, what to look
// through, V's gender, the common values among the hits as buttons that add a term, one page of hits, and a details
// pane whose links search again. Its query, choices and page are kept in the tab's state.

import type { HitView } from "../src/soundSearch";
import { showHits } from "./hit";

declare function acquireVsCodeApi(): { postMessage(m: unknown): void; getState(): unknown; setState(s: unknown): void };
const vscode = acquireVsCodeApi();
showHits();
const send = (m: unknown) => vscode.postMessage(m);

type Kind = "all" | "line" | "event";
type Gender = "f" | "m";
interface Results {
  seq: number;
  q: string;
  total: number;
  page: number;
  pages: number;
  size?: number;
  hits: HitView[];
  facets: { field: string; values: { value: string; count: number }[] }[];
  unknown: string[];
  note?: string;
}
interface Saved {
  q: string;
  kind: Kind;
  gender: Gender;
  page: number;
}

const saved = (vscode.getState() as Saved | undefined) ?? { q: "", kind: "all", gender: "f", page: 1 };
const state: Saved & { results?: Results; selected: number; busy?: string; error?: string } = { ...saved, selected: 0 };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Partial<Record<string, string>> = {}, ...kids: (Node | string | undefined | false)[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) e.setAttribute(k, v);
  for (const k of kids) if (k) e.append(k);
  return e;
};
const button = (text: string, onClick: () => void, cls = "", title?: string) => {
  const b = el("button", { class: cls, type: "button", ...(title ? { title } : {}) }, text);
  b.onclick = onClick;
  return b;
};
const base = (p: string) => p.split("\\").pop() ?? p;

const app = document.getElementById("app")!;
const input = el("input", { type: "search", id: "q", placeholder: 'Words, "a phrase", speaker:judy quest:q307 tag:melee -word', "aria-label": "Search the game's sounds", spellcheck: "false" });
input.value = state.q;
// The search box is made once and never redrawn, so it keeps the focus (and the arrow keys work) after a search.
const controls = el("div", { class: "row" });
const bar = el("header", {}, el("div", { class: "row" }, input, button("Search", () => search(), "main")), controls);
const chips = el("div", { class: "chips" });
const list = el("div", { class: "list", role: "listbox", tabindex: "0", "aria-label": "Hits" });
const details = el("aside", { class: "details", "aria-live": "polite" });
const status = el("div", { class: "status", role: "status" });
const pager = el("div", { class: "pager" });
app.append(bar, chips, status, el("main", {}, list, details), pager);

function save(): void {
  vscode.setState({ q: state.q, kind: state.kind, gender: state.gender, page: state.page });
}

function search(page = 1): void {
  state.q = input.value.trim();
  state.page = page;
  state.selected = 0;
  state.error = undefined;
  save();
  if (!state.q) {
    state.results = undefined;
    render();
    return;
  }
  state.busy = "Searching…";
  render();
  send({ type: "search", q: state.q, kind: state.kind, gender: state.gender, page });
}

/** Searches again with one term: replaces the query (a link), or adds to it (a value button). */
function searchFor(term: string, add = false): void {
  const t = /\s/.test(term.split(":").slice(1).join(":")) ? term.replace(/:(.*)$/, ':"$1"') : term;
  input.value = add && input.value.trim() ? `${input.value.trim()} ${t}` : t;
  if (!add) state.kind = "all";
  search();
  // The link or button clicked is drawn again, so the focus goes back to the box: Down goes on into the hits.
  input.focus();
}

function renderBar(): void {
  const kinds: [Kind, string][] = [["all", "All"], ["line", "Voice lines"], ["event", "Sound events"]];
  const genders: [Gender, string][] = [["f", "Female V"], ["m", "Male V"]];
  const group = <T extends string>(label: string, items: [T, string][], now: T, set: (v: T) => void) =>
    el("div", { class: "seg", role: "group", "aria-label": label }, el("span", { class: "label" }, label), ...items.map(([v, text]) => {
      const b = button(text, () => {
        set(v);
        if (state.q) search(label === "V" ? state.page : 1);
        else render();
      }, v === now ? "on" : "");
      b.setAttribute("aria-pressed", String(v === now));
      return b;
    }));
  // The help keeps whether it is open across redraws.
  const open = controls.querySelector("details")?.open ?? false;
  const help = el("details", { class: "help", ...(open ? { open: "" } : {}) }, el("summary", {}, "How to search"), el("div", {},
    el("p", {}, "Every word must match: the start of a word said, a speaker, a quest, part of a scene's name; for an event, part of its name, a tag or its hash. ", el("code", {}, '"a phrase"'), " is said as typed; ", el("code", {}, "-word"), " leaves out what matches."),
    el("p", {}, "Fields: ", ...["speaker:judy", "quest:q307", "scene:q307_02", 'said:"come back"', "lang:en-us", "group:quest", "id:<line id>", "event:katana", "tag:melee", "hash:746693166", "music:yes", "kind:line", "sound:854154025", "object:katana", "object:*", "radio:att_rock", "radio:*"].flatMap((f) => [el("code", {}, f), " "])),
    el("p", {}, el("code", {}, "speaker:"), " and ", el("code", {}, "quest:"), " take the whole name (", el("code", {}, "speaker:v"), " is V alone); end it with * for its start (", el("code", {}, "speaker:jackie*"), ").")));
  controls.replaceChildren(group("Look in", kinds, state.kind, (v) => (state.kind = v)), group("V", genders, state.gender, (v) => (state.gender = v)), help);
}

function renderChips(): void {
  const r = state.results;
  const names: Record<string, string> = { speaker: "Speakers", quest: "Quests", tag: "Tags", object: "Things", radio: "Radio" };
  chips.replaceChildren(...(r?.facets ?? []).map((f) =>
    el("div", { class: "facet" }, el("span", { class: "label" }, names[f.field] ?? f.field), ...f.values.map((v) => button(`${v.value} ${v.count}`, () => searchFor(`${f.field}:${v.value}`, true), "chip", `Add ${f.field}:${v.value} to the search`))),
  ));
}

function row(h: HitView, i: number): HTMLElement {
  const r = el("div", { class: `hit ${h.kind}${i === state.selected ? " sel" : ""}`, role: "option", "aria-selected": String(i === state.selected), id: `hit-${i}` });
  if (h.kind === "line") r.append(el("span", { class: "kind" }, "line"), el("span", { class: "text" }, `“${h.text}”`), el("span", { class: "meta" }, [h.speaker, h.quest, h.scene].filter(Boolean).join(" · ")));
  else r.append(el("span", { class: "kind" }, h.music ? "music" : "event"), el("span", { class: "text" }, h.name), el("span", { class: "meta" }, [h.tags.join(", "), h.sounds.length ? `${h.sounds.length} recording${h.sounds.length === 1 ? "" : "s"}` : h.wem?.length ? `${h.wem.length} file${h.wem.length === 1 ? "" : "s"}` : "plays in the game"].filter(Boolean).join(" · ")));
  r.onclick = () => select(i);
  r.ondblclick = () => play(h);
  return r;
}

function select(i: number): void {
  state.selected = i;
  for (const [j, x] of [...list.children].entries()) {
    x.classList.toggle("sel", j === i);
    x.setAttribute("aria-selected", String(j === i));
  }
  list.setAttribute("aria-activedescendant", `hit-${i}`);
  list.children[i]?.scrollIntoView({ block: "nearest" });
  renderDetails();
}

function play(h: HitView): void {
  if (h.kind === "line") send({ type: "playLine", path: h.file });
  else send({ type: "playEvent", hash: h.hash });
}

function link(text: string, term: string): HTMLElement {
  const a = el("a", { href: "#", title: `Search ${term}` }, text);
  a.onclick = (e) => {
    e.preventDefault();
    searchFor(term);
  };
  return a;
}

function renderDetails(): void {
  const h = state.results?.hits[state.selected];
  if (!h) {
    details.replaceChildren();
    return;
  }
  const fact = (name: string, ...value: (Node | string | undefined | false)[]) => el("div", { class: "fact" }, el("span", { class: "label" }, name), el("span", {}, ...value));
  if (h.kind === "line") {
    const files = Object.entries(h.files) as [Gender, string][];
    details.replaceChildren(
      el("p", { class: "said" }, `“${h.text}”`),
      el("p", { class: "other", ...(h.otherV ? {} : { hidden: "" }) }, h.otherV ? `${state.gender === "f" ? "Male" : "Female"} V hears: “${h.otherV}”` : ""),
      el("div", { class: "actions" }, button("Play", () => play(h), "main"), button("Open in EDGEwave", () => send({ type: "openLine", path: h.file })), button("Copy Path", () => send({ type: "copy", text: h.file }))),
      fact("Speaker", h.speaker ? link(h.speaker, `speaker:${h.speaker}`) : "unknown"),
      fact("Quest", h.quest ? link(h.quest, `quest:${h.quest}`) : "none"),
      fact("Scene", link(h.scene, `scene:${h.scene}`), " ", el("span", { class: "dim" }, `(${h.group})`)),
      fact("Language", h.lang),
      fact("Line id", link(h.id, `id:${h.id}`)),
      ...files.map(([g, f]) => fact(files.length > 1 ? (g === "f" ? "Female V" : "Male V") : "File", el("span", { class: "mono" }, base(f)), " ", button("Play", () => send({ type: "playLine", path: f }), "small"))),
      // The same line recorded again: on a holocall, in a helmet, rewinded (vo_holocall, vo_helmet, vo_rewinded).
      ...(h.also ?? []).map((f) => fact(f.split("\\").slice(-2, -1)[0] ?? "Also", el("span", { class: "mono" }, base(f)), " ", button("Play", () => send({ type: "playLine", path: f }), "small"))),
    );
  } else {
    // A4 step 3: with the bank index, how the event chooses its sounds, and its .wem files (a music cue's tracks), played here.
    const wem = h.wem ?? [];
    const here = h.sounds.length > 0 || wem.length > 0;
    const idOf = (p: string) => Number(/(\d+)\.wem$/.exec(p)?.[1]);
    const parts: HTMLElement[] = [
      el("p", { class: "said mono" }, h.name),
      el("div", { class: "actions" },
        button(here ? "Play" : "Play in the Game", () => play(h), "main", here ? undefined : "No recording in the game's sound index or banks: the running game plays it, through REDnode"),
        here && !h.sounds.length ? button("Play in the Game", () => send({ type: "playGame", hash: h.hash }), "", "The running game plays it, with its own mixing, through REDnode") : undefined,
        here ? button("Open in EDGEwave", () => send({ type: "openEvent", hash: h.hash })) : undefined,
        button("Copy Name", () => send({ type: "copy", text: h.name }))),
      fact("Hash", el("span", { class: "mono" }, String(h.hash)), " ", button("Copy", () => send({ type: "copy", text: String(h.hash) }), "small")),
      fact("Tags", ...(h.tags.length ? h.tags.flatMap((t, i) => [i ? ", " : "", link(t, `tag:${t}`)]) : ["none"])),
    ];
    if (h.chosen) parts.push(fact("Sounds", h.chosen, h.mediaCount ? ` (the game's banks)` : ""));
    parts.push(fact("Recordings", h.sounds.length ? `${h.sounds.length}` : wem.length ? "none in the game's sound index; its files below" : "none in the game's sound index (music and most voice events live in Wwise's banks)"));
    parts.push(...h.sounds.slice(0, 24).map((s, i) => fact(`Variation ${i + 1}`, link(String(s), `sound:${s}`), " ", button("Play", () => send({ type: "playEvent", hash: h.hash, sound: s }), "small"), " ", button("Open", () => send({ type: "openEvent", hash: h.hash, sound: s }), "small"))));
    if (!h.sounds.length) parts.push(...wem.map((p, i) => fact(`File ${i + 1}`, link(base(p), `sound:${idOf(p)}`), " ", button("Play", () => send({ type: "playEvent", hash: h.hash, sound: idOf(p) }), "small"), " ", button("Open", () => send({ type: "openEvent", hash: h.hash, sound: idOf(p) }), "small"))));
    // A5: the things and radio stations that play it (the game's audio metadata); a name searches what else it plays.
    if (h.usedBy?.length) {
      parts.push(fact("Used by", `${h.usedCount} ${h.usedCount === 1 ? "thing" : "things"} of the game`, h.usedCount! > h.usedBy.length ? ` (the first ${h.usedBy.length})` : ""));
      // A long name may break after an underscore, not inside a word (EDGEweb's run, 2027-01-01).
      parts.push(...h.usedBy.map((u) => fact(u.kind === "radio station" ? "Radio" : "", link(u.name.replace(/_/g, "_\u200b"), u.kind === "radio station" ? `radio:${u.name.replace(/^radio_station_/, "")}` : `object:${u.name}`), u.shown?.length ? ` (${u.shown.join(", ")})` : "", " ", el("span", { class: "dim" }, u.kind === "radio station" ? "a track" : `${u.kind}: ${u.what}`))));
    }
    details.replaceChildren(...parts);
  }
}

function render(): void {
  renderBar();
  renderChips();
  const r = state.results;
  const notes: string[] = [];
  if (state.error) notes.push(state.error);
  if (state.busy) notes.push(state.busy);
  else if (!state.q) notes.push("Search the game's voice lines by what they say, who says them or their quest, and its sound events by name or tag.");
  else if (r) {
    if (r.note) notes.push(r.note);
    if (r.unknown.length) notes.push(`Not a field, so left out: ${r.unknown.join(", ")} (see How to search)`);
    if (!r.total) notes.push(`Nothing matches ${r.q}`);
  }
  status.textContent = notes.join(" · ");
  status.hidden = !notes.length;
  list.replaceChildren(...(state.busy ? [] : (r?.hits ?? []).map(row)));
  if (r && r.total && !state.busy) {
    const size = r.size ?? 50;
    const from = (r.page - 1) * size + 1;
    const prev = button("Previous", () => search(r.page - 1), "", "The page before");
    const next = button("Next", () => search(r.page + 1), "", "The next page");
    prev.disabled = r.page <= 1;
    next.disabled = r.page >= r.pages;
    pager.replaceChildren(prev, el("span", {}, `${from.toLocaleString("en-US")}–${(from + r.hits.length - 1).toLocaleString("en-US")} of ${r.total.toLocaleString("en-US")}`), next);
  } else pager.replaceChildren();
  renderDetails();
}

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter") search();
  if (e.key === "ArrowDown" && state.results?.hits.length) {
    e.preventDefault();
    list.focus();
    select(state.selected);
  }
});
list.addEventListener("keydown", (e) => {
  const n = state.results?.hits.length ?? 0;
  if (!n) return;
  if (e.key === "ArrowDown") select(Math.min(n - 1, state.selected + 1));
  else if (e.key === "ArrowUp") {
    if (state.selected === 0) input.focus();
    else select(state.selected - 1);
  } else if (e.key === "Enter") play(state.results!.hits[state.selected]);
  else return;
  e.preventDefault();
});

window.addEventListener("message", (e) => {
  const m = e.data as { type: string } & Partial<Results> & { text?: string; message?: string };
  if (m.type === "results") {
    state.busy = undefined;
    state.results = m as Results;
    state.page = m.page ?? 1;
    save();
    render();
    list.scrollTop = 0;
  } else if (m.type === "busy") {
    state.busy = m.text;
    render();
  } else if (m.type === "error") {
    state.busy = undefined;
    state.error = m.message;
    render();
  } else if (m.type === "query") {
    input.value = m.q ?? "";
    search();
  }
});

render();
if (state.q) search(state.page);
input.focus();
send({ type: "ready" });
