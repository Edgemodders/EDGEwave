// The audio metadata index on the VS Code side (src/metaIndex.ts, A5): kept in EDGEwave's folder, made the first time a
// search needs it, with a notice, and made again when the archives holding the metadata change. Read through REDcode's
// REDbridge (cr2w.toJson), which every REDbridge EDGEwave works with has.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { buildMetaIndex, MetadataFiles, readMetaIndex, writeMetaIndex, type MetaIndex, type MetaUse } from "./metaIndex";
import { redcode } from "./redcode";

type Log = (line: string) => void;

export class MetaIndexHost {
  private index?: MetaIndex;
  private building?: Promise<MetaIndex | undefined>;

  /** eventNames: the game's event names (src/soundEvents.ts), which tell an event from any other name in the metadata. */
  constructor(private readonly log: Log, private readonly eventNames: () => Promise<string[]>) {
    this.index = readMetaIndex();
  }

  known(): MetaIndex | undefined {
    return this.index;
  }

  /** The things that use an event, by its name. */
  usesOf(event: string): MetaUse[] | undefined {
    return this.index?.uses[event.toLowerCase()];
  }

  ensure(): Promise<MetaIndex | undefined> {
    this.building ??= this.make().finally(() => (this.building = undefined));
    return this.building;
  }

  private async make(): Promise<MetaIndex | undefined> {
    try {
      const api = await redcode();
      const bridge = api.bridge();
      if (!bridge) throw new Error("REDcode's REDbridge is not running");
      const present: string[] = [];
      const archives = new Set<string>();
      for (const f of MetadataFiles) {
        const hit = (await bridge.search(f, 5)).items.find((x) => x.name.toLowerCase() === f.toLowerCase());
        if (hit) (present.push(f), hit.archive && archives.add(hit.archive));
      }
      if (!present.length) throw new Error("the game's audio metadata was not found");
      const stamp = this.stamp([...archives], api.gamePath());
      if (this.index?.stamp === stamp) return this.index;
      const index = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: "EDGEwave: reading which sounds the game's things and radio stations play (once for each game version)" },
        async () => {
          const names = new Set((await this.eventNames()).map((n) => n.toLowerCase()));
          const jsons: unknown[] = [];
          for (const f of present) {
            const temp = path.join(os.tmpdir(), `edgewave-meta-${process.pid}-${jsons.length}.json`);
            try {
              await bridge.toJson(f, temp);
              jsons.push(JSON.parse(fs.readFileSync(temp, "utf8")));
            } finally {
              fs.rmSync(temp, { force: true });
            }
          }
          return buildMetaIndex(jsons, (n) => names.has(n.toLowerCase()), stamp);
        },
      );
      writeMetaIndex(index);
      this.index = index;
      this.log(`Metadata index: ${Object.keys(index.uses).length.toLocaleString("en-US")} events used by the game's things, ${index.radios.length} radio stations`);
      return index;
    } catch (e) {
      this.log(`Metadata index: ${(e as Error).message}`);
      return this.index;
    }
  }

  private stamp(archives: string[], game: string | undefined): string {
    const stat = (name: string) => {
      for (const dir of ["content", "ep1"]) {
        try {
          const s = fs.statSync(path.join(game ?? "", "archive", "pc", dir, path.basename(name)));
          return `${s.size}@${Math.round(s.mtimeMs)}`;
        } catch {
          // Not in this folder.
        }
      }
      return "?";
    };
    return archives.sort().map((a) => `${path.basename(a)}:${stat(a)}`).join(";");
  }
}
