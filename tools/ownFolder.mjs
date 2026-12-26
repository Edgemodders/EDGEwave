// A script never clears a folder it did not make (the owner's word, 2026-12-26, for every EDGE tool, after the game
// folder was emptied on 2026-12-20). EDGEwave's scripts mark each folder they make with a file, OWN_MARK, and clear or
// delete a folder only when it carries that mark; a folder already there without it is refused, untouched. The game
// folder, its October copy and EDGEdeck's library are never given to them but as places to read.
import * as fs from "node:fs";
import * as path from "node:path";

export const OWN_MARK = ".edgewave-made";

/** Makes `dir` (and its parents) and marks it as this script's. A folder already there must carry the mark. */
export function makeOwn(dir, by = path.basename(process.argv[1] ?? "a script")) {
  if (fs.existsSync(dir) && !fs.existsSync(path.join(dir, OWN_MARK))) refuse(dir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, OWN_MARK), `Made by EDGEwave's ${by}: it may clear this folder. Delete the folder whenever you like.\n`);
  return dir;
}

/** Deletes `dir` when it is a marked folder of EDGEwave's scripts; nothing when it is not there; refuses any other. */
export function clearOwn(dir) {
  if (!fs.existsSync(dir)) return;
  if (!fs.existsSync(path.join(dir, OWN_MARK))) refuse(dir);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/** Deletes a file or folder inside a marked folder of EDGEwave's scripts (`root`); refuses anything outside one. */
export function clearInOwn(root, ...names) {
  if (!fs.existsSync(path.join(root, OWN_MARK))) refuse(root);
  for (const name of names) {
    const p = path.resolve(root, name);
    if (path.relative(root, p).startsWith("..") || p === path.resolve(root)) throw new Error(`${p} is not inside ${root}: left alone`);
    fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

function refuse(dir) {
  throw new Error(`${dir} is already there and was not made by EDGEwave's scripts (it has no ${OWN_MARK}), so it is left alone. If it is an old scratch folder of these scripts, delete it yourself and run again.`);
}
