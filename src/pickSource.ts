// The game sound lists: Add Sound's (a file, a game path or a sound effect, as a new track) and Add to
// Project's Pick a game sound to replace… (a sound effect only), both over REDcode's sound index.

import * as path from "node:path";
import * as vscode from "vscode";
import { SoundExtensions, type Source } from "./doc";
import { redcode } from "./redcode";

type SoundEvent = { hash: number; name: string | null; tags: string[]; sounds: number[] };
type Pick = vscode.QuickPickItem & { pick?: "file" | "path"; event?: SoundEvent };
export type SfxSource = Extract<Source, { kind: "sfx" }>;

/** The game's sound effect events as rows, named ones first by name; a warning row when REDcode cannot give them. */
async function sfxRows(): Promise<Pick[]> {
  try {
    const { events } = await (await redcode()).soundIndex();
    const named = events.filter((e) => e.name).sort((a, b) => a.name!.localeCompare(b.name!));
    const unnamed = events.filter((e) => !e.name);
    const row = (e: SoundEvent): Pick => ({
      label: e.name ?? `event ${e.hash}`,
      description: e.tags.join(", "),
      detail: `${e.sounds.length} variation${e.sounds.length === 1 ? "" : "s"}`,
      event: e,
    });
    return [...named.map(row), ...unnamed.map(row)];
  } catch (e) {
    return [{ label: `$(warning) ${(e as Error).message}` }];
  }
}

/** An event's sound, asking which variation when it has more than one; undefined when the modder cancels. */
async function variation(event: SoundEvent, note = ""): Promise<SfxSource | undefined> {
  let soundHash = event.sounds[0];
  if (soundHash === undefined) return undefined;
  if (event.sounds.length > 1) {
    const v = await vscode.window.showQuickPick(
      event.sounds.map((h, i) => ({ label: `Variation ${i + 1}`, description: String(h), hash: h })),
      { title: `${event.name ?? `event ${event.hash}`}: which variation?${note}` },
    );
    if (!v) return undefined;
    soundHash = v.hash;
  }
  return { kind: "sfx", soundHash, eventHash: event.hash, eventName: event.name ?? undefined };
}

/** A source for a new track, chosen by the modder; undefined when they cancel. */
export async function pickSource(docDir: string): Promise<Source | undefined> {
  const items = (async (): Promise<Pick[]> => [
    { label: "$(file) A sound file…", pick: "file", alwaysShow: true },
    { label: "$(archive) A game file by its path…", description: "such as a voice line .wem", pick: "path", alwaysShow: true },
    { label: "Sound effects", kind: vscode.QuickPickItemKind.Separator },
    ...(await sfxRows()),
  ])();
  const chosen = await vscode.window.showQuickPick(items, { title: "Add a sound as a new track", placeHolder: "Type a sound effect's event name or tag", matchOnDescription: true });
  if (!chosen) return undefined;
  if (chosen.pick === "file") {
    const pick = await vscode.window.showOpenDialog({ canSelectMany: false, defaultUri: vscode.Uri.file(docDir), filters: { Sounds: SoundExtensions }, title: "A sound file for the new track" });
    const file = pick?.[0]?.fsPath;
    if (!file) return undefined;
    const rel = path.relative(docDir, file);
    // Relative when it can be (the document moves with its project); absolute across drives.
    return { kind: "file", file: path.isAbsolute(rel) ? file : rel };
  }
  if (chosen.pick === "path") {
    const p = await vscode.window.showInputBox({ title: "A game file for the new track", prompt: "Its path in the archives, as REDcode's Game Assets shows it", placeHolder: "base\\localization\\en-us\\vo\\....wem" });
    return p?.trim() ? { kind: "game", path: p.trim().replace(/\//g, "\\") } : undefined;
  }
  return chosen.event ? variation(chosen.event) : undefined;
}

/** Add to Project > Pick a game sound to replace…: a game sound effect, the variation too; undefined when the modder cancels. */
export async function pickGameSfx(): Promise<SfxSource | undefined> {
  const chosen = await vscode.window.showQuickPick(sfxRows(), {
    title: "Add to Project: which game sound should the mix replace?",
    placeHolder: "Type a sound effect's event name or tag",
    matchOnDescription: true,
  });
  return chosen?.event ? variation(chosen.event, " (an override replaces only that one; REDmod replaces every variation)") : undefined;
}
