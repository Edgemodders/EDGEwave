<p align="center">
  <img src="docs/assets/brand/banner.png" alt="EDGEwave: edit, mix and re-voice Cyberpunk 2077's sounds, and put them into your mod, inside the editor." width="100%">
</p>

# EDGEwave

**[Docs](https://edgemodders.github.io/EDGEwave/)** · [Repo](https://github.com/Edgemodders/EDGEwave) · [Issues](https://github.com/Edgemodders/EDGEwave/issues) · [Changelog](https://github.com/Edgemodders/EDGEwave/blob/main/CHANGELOG.md)

EDGEwave is a sound studio for Cyberpunk 2077 modding, inside VS Code. Open one of the game's sounds, edit it, mix it with other sounds and effects, and put the result into your mod. It can also make new sounds and voice lines through ElevenLabs, with your own key.

EDGEwave builds on [REDcode for Cyberpunk 2077](https://marketplace.visualstudio.com/items?itemName=edgemodders.redcode-cyberpunk), which finds and plays the game's sounds and owns the mod project. Installing EDGEwave installs REDcode with it.

> **Preview.** Everything here is tested by hand, in the game where it applies. New features land in small updates. Please report problems on [GitHub](https://github.com/Edgemodders/EDGEwave/issues).

**What you need**
- Windows, and Cyberpunk 2077 (Steam, GOG or Epic).
- REDcode 0.10.3 or later, set up with its REDbridge (REDcode offers to download it); 0.10.16 or later to keep the ElevenLabs key in REDcode's Keys, shared by every EDGE tool.
- VS Code 1.90 or later.
- For the voice tools only: an [ElevenLabs](https://elevenlabs.io) account and API key. Each use spends your ElevenLabs credits.

## Getting started

1. In REDcode, open or create a mod project.
2. Find a sound: REDcode's **Browse Game Sounds**, play one, and click **Open in EDGEwave**. Or right-click a `.wav` or `.ogg` file > **Open Sound in EDGEwave…**. Or find one in EDGEwave's own **Game Assets** view (the game's sound effects, voice lines and music only): click to hear it, add it to the open sound, or open it. Or start from nothing: **Create a Sound** (the + in EDGEwave's Desk or Project view), then drop sound files on it (hold Shift as you drop), or use Add Sound, Generate Sound or Speak Line.
3. EDGEwave saves a `.edgewave` document next to the sound in your project and opens it in its editor. The document holds your edits, not audio, so the game's sound is never changed on disk.
4. Edit and mix. **Render WAV** writes the mix as a WAV file.
5. **Add to Project…** puts the mix into the project, then **Pack** (REDcode's) builds the mod.

The **EDGEwave** icon in the activity bar lists your sound documents: the project's, and the ones you opened lately. The book button on each view, and on the editor's tab, opens the [wiki](https://edgemodders.ai/wiki/edgewave/) at the right page.

## The editor

| Part | What it does |
|---|---|
| **Clip** | The selected track's waveform. Select, zoom, play and loop. Trim, Cut, Copy, Paste, Silence, Fade in and out (three curves), Apply gain, Normalize, Mono or Stereo. Every edit is listed and can be removed; Ctrl+Z undoes |
| **Mix** | Several sounds on one timeline. **Add Sound** adds a game sound effect, a game file by its path, or a sound file. Drag a clip sideways to move it in time, a lane up or down to reorder. A checkbox per lane puts the track in the mix or leaves it out; right-click a lane for **Only This Track** and **All Tracks** |
| **Track** | Level, Pan, Rate (pitch and speed together) and Start, for the selected track |
| **Effects** | Per track and on the master: EQ, Low-pass, High-pass, Band-pass, Reverb, Distortion, Compressor. Presets: **Radio**, **Holocall**, **PA speaker**, **Muffled through a wall** |
| **Render** | A 16-bit WAV at the rate you pick, reverb tails included |

Drag the bar between the Track bar and the Clip bar to give the lanes more room.

Drop sound files from the desktop or the Explorer on the editor, holding Shift: on the lanes, each becomes a new track; on the clip, the first replaces the selected track's sound.

## Into the game

**Add to Project…** asks where the mix goes. First, **A new sound for this project…**: name it, and quests, scenes and scripts play it by that name (a REDmod custom sound); EDGEwave's Project view lists the project's sounds, and other EDGE tools offer them. Then every game sound effect on a track, the tracks in the mix first:

| Route | What it does | Beside other mods |
|---|---|---|
| **Override sound `<hash>`** | Replaces that one sound (one variation of its event), through REDcode's Import | No: the last mod loaded wins |
| **Replace the event, every variation, with REDmod** | A REDmod custom sound: the game plays your mix for that audio event | Yes |
| **Silence the event, every variation, with REDmod** | The game plays silence for that event | Yes |
| **Pick a game sound to replace…** | Any sound effect from the game's list, then one of the three routes above for it; the sound is kept as a track out of the mix | As the route |
| **Replace a game event by name…** | For a game event you name | Yes |
| **In a REDnode package, for its code to play…** | Only that REDnode package's code plays it | Yes |

What goes in is the mix of the checked tracks; what it replaces is the row you pick. So a generated sound can replace a game sound left out of the mix, or one you pick from the game's list. For the REDmod routes, turn on REDcode's `redcode.pack.redmod` setting, and start the game with REDcode's **Run Game** so REDmod deploys.

A mix cannot replace one of the game's voice lines (`.wem`) yet, but a REDmod custom sound can play it for an event. A quest's own lines can go in: **Voice Lines**, opened from [EDGEquest](https://github.com/Edgemodders/EDGEquest), makes each take a `.wem` through your own Wwise 2023.1.14 (free). Playing them in the game also needs an EDGEquest release later than 0.1.1, which adds them to the game's voice-over ([how](https://edgemodders.github.io/EDGEwave/voice-lines.html#the-wem-step)).

## Voice tools (ElevenLabs)

| Button | What it makes |
|---|---|
| **Generate Sound…** | A sound effect from a description, with a length, Loop, and how closely to follow the prompt. Takes are kept in the dialog until you add one |
| **Speak Line…** | A line spoken in one of your ElevenLabs voices, or in the voice of a line in the mix, picked in its Line menu |
| **Re-Voice…** | A line's words (picked in its Line menu), timing and delivery in another voice: describe the change (such as `female, calm`) or pick one of your voices |

**EDGEwave Voice for REDnode** lets other REDnode mods speak lines of text on demand in a voice you set up; **EDGEwave: Voices for REDnode…** installs it in the game ([how](https://edgemodders.github.io/EDGEwave/rednode-voice.html)).

Set your key with **EDGEwave: Set ElevenLabs API Key**, or in REDcode's **Keys** view: every EDGE tool shares it (with an older REDcode, EDGEwave keeps it in VS Code's secret storage). Before Speak Line in a line's voice, Re-Voice or a character's voice clone sends any of the game's audio to ElevenLabs, EDGEwave asks you to confirm that you have the right to send it; Cancel sends nothing. **EDGEwave: ElevenLabs Voices Made by EDGEwave…** lists the voices EDGEwave made in your account, for deletion.

**Translate** is planned.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `edgewave.elevenlabs.sampleRate` | 48000 | The rate the voice tools ask for. If your plan refuses it, EDGEwave uses 24000 from then on |
| `edgewave.elevenlabs.speechModel` | ElevenLabs' default | The model Speak Line starts with |
| `edgewave.elevenlabs.voiceChangerModel` | `eleven_multilingual_sts_v2` | The model Re-Voice starts with |
| `edgewave.elevenlabs.baseUrl` | `https://api.elevenlabs.io` | ElevenLabs' server, for data residency |

## License

MIT. EDGEwave contains no game files and nothing extracted from the game: it reads your own install through REDcode.
