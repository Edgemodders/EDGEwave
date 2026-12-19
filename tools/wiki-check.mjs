// The wiki buttons' pages (src/wikiPages.ts): every page and heading they can open, fetched from the live wiki. Run it
// when the wiki's EDGEwave pages change, and before a release:
//   npm run check:wiki
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/wikiPages.ts", import.meta.url), "utf8");
const pages = [...new Set([...src.matchAll(/"(edgewave\/[a-z-]+\.html(?:#[a-z0-9-]+)?)"/g)].map((m) => m[1]))];
const html = new Map();
let failed = 0;
for (const p of pages) {
  const [file, anchor] = p.split("#");
  if (!html.has(file)) {
    const r = await fetch(`https://edgemodders.ai/wiki/${file}`).catch(() => undefined);
    html.set(file, r?.ok ? await r.text() : undefined);
  }
  const text = html.get(file);
  const problem = text === undefined ? "the page did not load" : anchor && !text.includes(`id="${anchor}"`) ? "no such heading" : "";
  if (problem) failed++;
  console.log(`${problem ? "FAIL" : "ok  "} ${p}${problem ? `: ${problem}` : ""}`);
}
if (!pages.length) failed++;
console.log(failed ? `${failed || "no pages:"} failed` : `${pages.length} pages and headings found`);
process.exit(failed ? 1 : 0);
