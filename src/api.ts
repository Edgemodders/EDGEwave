// EDGEwave's API for other EDGE tools, returned from activate() (EDGEwave #5 and #7, agreed with EDGEquest
// 2026-10-23 and 24). Other extensions copy these interfaces and never import EDGEwave's code, as EDGEwave
// does with REDcode's. Documented in docs/api.md.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { EventMatch, EventQuery } from "./events";
import { redcode } from "./redcode";
import type { CustomSoundResult } from "./customSound";
import type { PlayResult, SoundEvents } from "./soundEvents";
import { checkLines, type VoiceLine, type VoiceRecord, type Voices } from "./voice";
import { wwiseSetting, type VoiceLines } from "./voiceLines";
import { makeTakeWem } from "./voiceWem";
import type { LineSpeaker, SpeakLineRequest } from "./speakLineHost";
import type { SpokenLine } from "./speakLine";
import type { TakeWem } from "./voiceWem";

export interface EDGEwaveApi {
  readonly apiVersion: 1;
  readonly version: string;
  /** Opens Voice Lines on these lines (adding them to the quest's open panel); resolves with voice.json when the panel closes. */
  voiceLines(o: { quest: string; lines: VoiceLine[]; voices?: Voices; archiveDir?: string; project?: string }): Promise<VoiceRecord>;
  /** The quest's voice.json, or undefined when nothing is voiced yet. */
  voiceStatus(quest: string, project?: string): Promise<VoiceRecord | undefined>;
  /** The project's own named sounds first (project set), then the game's sound events matching a query (the game's own list, 2.31: every event named). */
  soundEvents(o: EventQuery): Promise<EventMatch[]>;
  /**
   * Plays an event's sound effect recordings, or a project sound's WAV, in EDGEwave's Hear tab, or says why it
   * cannot. With show false, one recording plays at once with no tab (Windows), stopping the one playing (#8).
   * A music cue, or an event with no recordings, plays in the running game through REDnode 0.43's editor
   * channel (where "game"); with inGame true any event does, the project's own after Pack and Install too.
   */
  playEvent(o: { name: string; project?: string; show?: boolean; inGame?: boolean }): Promise<PlayResult>;
  /** Stops the sound playEvent is playing with show false, and the one it started in the game, if any. */
  stopSound(): Promise<void>;
  /**
   * Makes the quiet player and the events list ready, so the next playEvent with show false starts at once (#19,
   * EDGEdirector's preview). Plays and shows nothing; safe to call again. Since EDGEwave 0.6.0: check that it is a function.
   */
  warmUp(): Promise<void>;
  /**
   * Fetches and decodes what a quiet playEvent of this name would play (every variation), so its first play starts at
   * once (#19, EDGEdirector's preview). Plays and shows nothing; safe to call again. ok when a quiet play in the editor
   * would work; an event with no recording answers ok false, where "game". Since EDGEwave 0.6.0: check that it is a function.
   */
  prepareEvent(o: { name: string; project?: string }): Promise<{ ok: boolean; reason?: string; where?: "archive" | "project" | "game"; variations?: number }>;
  /** A sound made in EDGEwave as a new event a quest can post: a REDmod custom sound, edgewave_<name>. */
  customSound(o: { project?: string; wav: string | Uint8Array; name: string; kind?: "sfx" | "music" }): Promise<(CustomSoundResult & { note: string }) | { reason: string }>;
  /**
   * Speaks one line through ElevenLabs with when each character is spoken (EDGEwave #13, EDGEfab's Lip Sync).
   * No project needed: the take is kept in EDGEwave's folder (or outDir), its timings beside it, and the same
   * line again is that take, free, until take is "new". The modder's key, a one-time allow per tool (by), and the
   * character's voice (picked or cloned once) are EDGEwave's; any failure is a reason in plain words.
   */
  speakLine(o: SpeakLineRequest): Promise<SpokenLine | { reason: string }>;
  /**
   * One take as a .wem for the game (EDGEwave #17, REDcode's made lines), through the modder's own Wwise as Voice
   * Lines makes a quest's: free, nothing sent. take is the .wav or the .timings.json speakLine gave; the file goes
   * to gamePath under the project's source/archive, replacing one there. Without Wwise, the reason in plain words.
   * Since EDGEwave 0.5.0: check that it is a function.
   */
  wemOf(o: { take: string; gamePath: string; project?: string; by?: string }): Promise<TakeWem | { reason: string }>;
}

/** The project's folder: given, REDcode's open project, or the workspace folder that has source/. */
async function projectDir(given?: string): Promise<string> {
  if (given) return given;
  const p = (await redcode().catch(() => undefined))?.project();
  if (p) return p.dir;
  const ws = vscode.workspace.workspaceFolders?.find((f) => fs.existsSync(path.join(f.uri.fsPath, "source")));
  if (ws) return ws.uri.fsPath;
  throw new Error("EDGEwave: no project. Open the WolvenKit project in REDcode, or pass its folder as project.");
}

export function makeApi(version: string, voiceLines: VoiceLines, events: SoundEvents, speaker: LineSpeaker, log: (l: string) => void): EDGEwaveApi {
  return {
    apiVersion: 1,
    version,
    async voiceLines(o) {
      if (!o?.quest) throw new Error("EDGEwave: voiceLines needs the quest's id");
      const lines = checkLines(o.lines);
      return voiceLines.open({ projectDir: await projectDir(o.project), quest: o.quest, lines, voices: o.voices, archiveDir: o.archiveDir, focus: lines.length === 1 ? [lines[0].id] : undefined });
    },
    async voiceStatus(quest, project) {
      return voiceLines.status(await projectDir(project), quest);
    },
    soundEvents: async (o) => events.search({ ...o, project: o?.project ?? (await projectDir().catch(() => undefined)) }),
    playEvent: async (o) => events.play(o.name, o.project ?? (await projectDir().catch(() => undefined)), o.show !== false, o.inGame === true),
    stopSound: () => events.stop(),
    warmUp: () => events.warmUp(),
    prepareEvent: async (o) => events.prepare(o.name, o.project ?? (await projectDir().catch(() => undefined))),
    customSound: (o) => events.custom(o),
    speakLine: (o) => speaker.speak(o),
    async wemOf(o) {
      try {
        const r = await makeTakeWem({ take: o?.take, gamePath: o?.gamePath, projectDir: await projectDir(o?.project), configured: wwiseSetting(), log });
        log(`${o.by ?? "Another tool"}: ${r.gamePath} made from ${o.take}`);
        return r;
      } catch (e) {
        const reason = (e as Error).message;
        log(`${o?.by ?? "Another tool"}: no .wem: ${reason}`);
        return { reason };
      }
    },
  };
}
