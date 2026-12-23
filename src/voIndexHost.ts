// The voice lines' index on the VS Code side (src/voIndex.ts): kept in EDGEwave's folder, made the first time a search
// needs it, with a notice, and made again when the game's archives that hold the voice-over maps and subtitles change.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { redcode } from "./redcode";
import { buildVoIndex, languages, linesByWem, readVoIndex, userSettingsFile, writeVoIndex, type VoIndex, type VoLine } from "./voIndex";

type Log = (line: string) => void;

export class VoiceIndex {
  private index?: VoIndex;
  private wems?: Map<string, VoLine>;
  private building?: Promise<VoIndex | undefined>;

  constructor(private readonly log: Log) {
    this.index = readVoIndex();
  }

  /** The index as it is on disk, without building it: for a file row's words. */
  known(): VoIndex | undefined {
    return this.index;
  }

  /** A voice line by its .wem's game path, when the index is there. */
  lineOf(wem: string): VoLine | undefined {
    if (!this.index) return undefined;
    this.wems ??= linesByWem(this.index);
    return this.wems.get(wem.toLowerCase());
  }

  /** The index, made or made again first when the game's version changed. Undefined, with the reason logged, when it cannot be read. */
  ensure(): Promise<VoIndex | undefined> {
    this.building ??= this.make().finally(() => (this.building = undefined));
    return this.building;
  }

  private async make(): Promise<VoIndex | undefined> {
    try {
      const api = await redcode();
      const bridge = api.bridge();
      if (!bridge) throw new Error("REDcode's REDbridge is not running");
      let settings: string | undefined;
      try {
        settings = fs.readFileSync(userSettingsFile(), "utf8");
      } catch {
        // No settings file: English only.
      }
      const langs = languages(settings);
      const stamp = await this.stamp(bridge, langs, api.gamePath());
      if (this.index?.stamp === stamp) return this.index;
      const index = await vscode.window.withProgress(
        { location: vscode.ProgressLocation.Notification, title: "EDGEwave: reading the game's voice lines and subtitles (once for each game version)" },
        (p) => buildVoIndex(bridge, langs, stamp, (text) => p.report({ message: text })),
      );
      writeVoIndex(index);
      this.index = index;
      this.wems = undefined;
      this.log(`Voice index: ${index.lines.length.toLocaleString("en-US")} lines with subtitles (${langs.join(", ")})`);
      return index;
    } catch (e) {
      this.log(`Voice index: ${(e as Error).message}`);
      return this.index;
    }
  }

  /** The archives that hold the languages' maps and subtitles, each with its size and time on disk. */
  private async stamp(bridge: NonNullable<ReturnType<Awaited<ReturnType<typeof redcode>>["bridge"]>>, langs: string[], game: string | undefined): Promise<string> {
    const archives = new Set<string>();
    for (const lang of langs) {
      for (const q of [`localization\\${lang}\\voiceovermap`, `localization\\${lang}\\subtitles\\subtitles.json`]) for (const x of (await bridge.search(q, 50)).items) if (x.archive) archives.add(x.archive);
    }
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
    return `${langs.join(",")}|${[...archives].sort().map((a) => `${path.basename(a)}:${stat(a)}`).join(";")}`;
  }
}
