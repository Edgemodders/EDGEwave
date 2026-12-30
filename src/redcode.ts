// REDcode, which EDGEwave builds on (extensionDependencies). Found at runtime and never imported:
// the interfaces below copy the contract of REDcodeApi version 1 (REDcode 0.9.0,
// extensions/redcode/src/api.ts there; https://edgemodders.github.io/REDcode/api.html).

import * as vscode from "vscode";

export const REDcodeId = "edgemodders.redcode-cyberpunk";

/** A sound: a game file by path, a sound effect by hash, or a file by URI. edgewave.openSound takes the same. */
export interface SoundRef {
  /** A game file, such as a voice line: base\localization\en-us\vo\....wem. */
  path?: string;
  /** A sound effect in the game's sfx_container.opusinfo, by its hash. */
  soundHash?: number;
  /** The event the sound effect belongs to, when known. */
  eventHash?: number;
  /** A file on disk or a redcode-game: URI, as a URI string. */
  uri?: string;
}

/** A sound as audio a webview can decode: WAV for anything that was Opus, Ogg Vorbis for a .wem. */
export interface SoundAudio {
  data: Uint8Array;
  mime: string;
  codec: string;
  channels?: number;
  sampleRate?: number;
  name: string;
}

export interface SoundEventInfo {
  hash: number;
  name: string | null;
  tags: string[];
  sounds: number[];
}

export interface ProjectRef {
  name: string;
  modName: string;
  file: string;
  dir: string;
  archive: string;
  raw: string;
  resources: string;
  packed: string;
}

/** A file in the game's archives, as REDbridge lists it. */
export interface GameFileInfo {
  hash: string;
  /** Its path in the archives, such as base\localization\en-us\vo\judy_q307_f_2e6b759be83bc000.wem. */
  name: string;
  size: number;
  archive: string;
}

/** keys.status's answer: access is allowed, denied (the modder said Don't Allow) or not asked yet. */
export interface KeyStatus {
  service: string;
  set: boolean;
  source: "env" | "file" | null;
  unreadable: boolean;
  access: "allowed" | "denied" | "unasked";
}

/**
 * The AI service keys every EDGE tool shares (REDcode issue #33, its `docs/api.md`, Keys). Since REDcode 0.10.16
 * (on its main until EDGEwave's pilot, EDGEwave #12, has run); an older REDcode has no keys. Needs REDbridge 0.18.0.
 */
export interface KeysApi {
  /** The key, or undefined when none is set, it cannot be read, or the modder said no; asks the modder the first time a caller reads a service. Throws when REDbridge is not running or is too old. */
  get(service: string, caller: string): Promise<string | undefined>;
  /** Asks for the key in a password box and saves it for every tool; undefined when the modder cancels. */
  ask(service: string, caller: string): Promise<string | undefined>;
  /**
   * Whether a key is set and whether caller may read it, asking nothing and never answering the key (REDcode
   * main f6c7cbf, unreleased: check typeof status === "function"). Tells "no key" from "the modder said no".
   */
  status?(service: string, caller: string): Promise<KeyStatus>;
  /** A service's key was set, replaced or removed, here or by another tool. */
  readonly onDidChange: vscode.Event<string>;
}

/** The part of REDcode's REDbridge client EDGEwave uses: its methods mirror REDbridge's JSON-RPC methods. */
export interface BridgeClient {
  /** cr2w.toJson: a game file as WolvenKit JSON, written to outFile. */
  toJson(path: string, outFile?: string): Promise<{ file?: string; bytes?: number; json?: unknown }>;
  /** archive.tree: one level of the archives' folders (with their files' counts, every level below) and the files in it; "" is the root. */
  tree(path?: string): Promise<{ path: string; folders: { name: string; path: string; files: number }[]; files: GameFileInfo[] }>;
  /** archive.search: files whose path holds the text, the first `limit` (at most 5,000) and how many there are. */
  search(query: string, limit?: number): Promise<{ total: number; items: GameFileInfo[] }>;
  /**
   * Any REDbridge method by name (REDcode #69, named in its API by ad2a763; on the client since REDcode 0.10.11). Rejects
   * for a method the running REDbridge does not have (sound.graph before REDbridge's release with #33), when REDbridge is
   * not running, and for keys.* (REDcodeApi.keys instead). Check that it is a function.
   */
  request?<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
}

export interface REDcodeApi {
  readonly apiVersion: 1;
  readonly version: string;
  /** REDcode's REDbridge client, or undefined when it is not running. EDGEwave uses only toJson (cr2w.toJson), for the game's event list. */
  bridge(): BridgeClient | undefined;
  gamePath(): string | undefined;
  project(): ProjectRef | undefined;
  readonly onDidChangeProject: vscode.Event<ProjectRef | undefined>;
  soundIndex(): Promise<{ count: number; events: SoundEventInfo[] }>;
  sound(ref: SoundRef): Promise<SoundAudio>;
  importFile(file: string): Promise<{ ok: boolean; written: string[] }>;
  pack(): Promise<{ packedDir: string; archive?: string; archiveFiles: number }>;
  /** The shared key store; absent before REDcode 0.10.16. */
  readonly keys?: KeysApi;
}

/** REDcode's API, activating REDcode if needed. Throws with a message for the user when it is missing or too old. */
export async function redcode(): Promise<REDcodeApi> {
  const ext = vscode.extensions.getExtension<Partial<REDcodeApi> | undefined>(REDcodeId);
  if (!ext) throw new Error("EDGEwave needs REDcode for Cyberpunk 2077 (edgemodders.redcode-cyberpunk). Install it from the Marketplace.");
  const api = ext.isActive ? ext.exports : await ext.activate();
  if (!api || api.apiVersion !== 1 || typeof api.sound !== "function") {
    const version = String((ext.packageJSON as { version?: string }).version ?? "unknown");
    throw new Error(`EDGEwave needs REDcode 0.9.0 or later, with its API version 1; REDcode ${version} is installed. Update REDcode.`);
  }
  return api as REDcodeApi;
}
