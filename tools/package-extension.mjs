// Packages EDGEwave with vsce, with the book in EDGEkit's side bar header put in.
//   node tools/package-extension.mjs [more arguments for vsce package, such as --out <file>]
// That header's menu, viewContainer/title, is a proposed one that only EDGEkit offers (its product.json allows it). In
// the source, VS Code shows an error for it at every F5, and an installed copy has it on its Runtime Status page, so the
// entry is not in package.json: it is written there for the packaging alone, and the file is put back byte for byte,
// also when vsce fails. This is the copy for EDGEkit: its local builds (npm run package, EDGEkit's extensions.json) and
// Open VSX, where it gets its extensions. The Publish workflow packages the Marketplace's, GitHub's and Nexus's copy
// with vsce itself, without the entry. As REDcode's tools/package-extension.mjs (REDcode ca5ec7a).
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

const repo = path.resolve(import.meta.dirname, "..");
/** The command in EDGEwave's header: the wiki's front page. */
const HeaderBook = "edgewave.openWiki";

const manifest = path.join(repo, "package.json");
const source = fs.readFileSync(manifest);

let status = 1;
try {
  const pkg = JSON.parse(source.toString("utf8"));
  const c = pkg.contributes;
  if (!c.commands.some((x) => x.command === HeaderBook)) throw new Error(`package.json has no command ${HeaderBook}`);
  const container = c.viewsContainers.activitybar[0].id;
  c.menus = { ...c.menus, "viewContainer/title": [{ command: HeaderBook, when: `viewContainer == workbench.view.extension.${container}`, group: "navigation" }] };
  fs.writeFileSync(manifest, JSON.stringify(pkg, null, 2) + "\n");
  const vsce = path.join(repo, "node_modules", "@vscode", "vsce", "vsce");
  const args = ["package", "--no-dependencies", "--readme-path", "README.marketplace.md", ...process.argv.slice(2)];
  status = spawnSync(process.execPath, [vsce, ...args], { cwd: repo, stdio: "inherit" }).status ?? 1;
} finally {
  fs.writeFileSync(manifest, source);
}
process.exit(status);
