// The bank index on the VS Code side (src/bankIndex.ts): kept in EDGEwave's folder, made the first time something asks
// for it, with a notice, and made again when the game's sound archives change. It needs a REDbridge with sound.graph
// (REDbridge #33, after its 0.25.0) through REDcode's bridge request (REDcode #69); without one it stays off and says why
// once in the output.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { buildBankIndex, eventsByMedia, MediaFolder, readBankIndex, writeBankIndex, type BankEvent, type BankIndex, type SoundGraph } from "./bankIndex";
import { redcode } from "./redcode";

type Log = (line: string) => void;

export class BankIndexHost {
  private index?: BankIndex;
  private byMedia?: Map<number, number[]>;
  private wem?: Set<number>;
  private building?: Promise<BankIndex | undefined>;
  private told = false;
  /** The REDbridge that answered it has no sound.graph: not asked again while it runs. */
  private noBanks?: object;

  constructor(private readonly log: Log) {
    this.index = readBankIndex();
  }

  /** The index as it is on disk, without building it. */
  known(): BankIndex | undefined {
    return this.index;
  }

  /** An event's sounds, by its Wwise id (the FNV-1 hash of its name). */
  event(hash: number): BankEvent | undefined {
    return this.index?.events[String(hash)];
  }

  /** Whether a media id is a .wem file in the media folder (playable as a voice line is). */
  isWem(media: number): boolean {
    if (!this.index) return false;
    this.wem ??= new Set(this.index.wem);
    return this.wem.has(media);
  }

  /** The events that play a media id. */
  eventsOf(media: number): number[] {
    if (!this.index) return [];
    this.byMedia ??= eventsByMedia(this.index);
    return this.byMedia.get(media) ?? [];
  }

  /** The index, made or made again first when the sound archives changed. Undefined, said once, when it cannot be read. */
  ensure(): Promise<BankIndex | undefined> {
    this.building ??= this.make().finally(() => (this.building = undefined));
    return this.building;
  }

  private async make(): Promise<BankIndex | undefined> {
    try {
      const api = await redcode();
      const bridge = api.bridge();
      if (!bridge) throw new Error("REDcode's REDbridge is not running");
      if (typeof bridge.request !== "function") throw new Error("this REDcode's bridge has no request (REDcode 0.10.11 or later has it)");
      const stamp = this.stamp(api.gamePath());
      if (this.index?.stamp === stamp) return this.index;
      // A REDbridge without the bank methods is asked once, with a small call and no notice, then left alone.
      if (this.noBanks === bridge) return this.index;
      try {
        await bridge.request("sound.graph", { events: ["edgewave_probe"] });
      } catch (e) {
        this.noBanks = bridge;
        throw e;
      }
      const temp = path.join(os.tmpdir(), `edgewave-graph-${process.pid}.json`);
      try {
        const index = await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: "EDGEwave: reading the game's sound banks (once for each game version)" },
          async (p) => {
            p.report({ message: "which sounds each event plays" });
            await bridge.request!("sound.graph", { outFile: temp });
            const graph = JSON.parse(fs.readFileSync(temp, "utf8")) as SoundGraph;
            p.report({ message: "the music and streamed files" });
            const files = (await bridge.tree(MediaFolder)).files.map((f) => f.name);
            return buildBankIndex(graph, files, stamp);
          },
        );
        writeBankIndex(index);
        this.index = index;
        this.byMedia = this.wem = undefined;
        this.log(`Bank index: ${Object.keys(index.events).length.toLocaleString("en-US")} events with their sounds, ${index.wem.length.toLocaleString("en-US")} .wem files`);
        return index;
      } finally {
        fs.rmSync(temp, { force: true });
      }
    } catch (e) {
      const why = (e as Error).message;
      if (!this.told) this.log(`Bank index: off for now (${/unknown method|not found|method/i.test(why) ? "this REDbridge cannot read sound banks: REDbridge 0.26.0 can, once REDcode bundles it, or set redcode.bridgePath to it" : why})`);
      this.told = true;
      return this.index;
    }
  }

  /** The game's sound archives (audio_*.archive in archive\pc\content and ep1), each with its size and time. */
  private stamp(game: string | undefined): string {
    const parts: string[] = [];
    for (const dir of ["content", "ep1"]) {
      const folder = path.join(game ?? "", "archive", "pc", dir);
      let names: string[] = [];
      try {
        names = fs.readdirSync(folder).filter((n) => /^audio_.*\.archive$/i.test(n)).sort();
      } catch {
        // No such folder (no Phantom Liberty).
      }
      for (const n of names) {
        const s = fs.statSync(path.join(folder, n));
        parts.push(`${dir}/${n}:${s.size}@${Math.round(s.mtimeMs)}`);
      }
    }
    return parts.join(";");
  }
}
