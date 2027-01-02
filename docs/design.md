# EDGEwave design

Status: **draft 2, 2026-10-14.** A1 Edit, A2 Mix, A3 Into the game and V1 Voice tools are done and released in 0.1.0 (2026-10-20): see [A1 Edit](a1-edit.html), [A2 Mix](a2-mix.html), [A3 Into the game](a3-game.html) and [V1 Voice tools](voice-tools.html). V2 Voice a quest is built, hand test pending: see [V2 Voice a quest](voice-lines.html) and [API and MCP](api.html).

EDGEwave is the sound studio of the EDGE platform: a VS Code extension where a Cyberpunk 2077 modder edits, mixes and re-voices sounds and puts them into a mod. It works beside [REDcode](https://github.com/Edgemodders/REDcode), which owns the mod project and the quick lookup of game sounds, and reads the game through REDbridge.

What changed from draft 1: REDcode shipped a game sound browser and an audio player (its C5 V2) on 2026-10-14, the day draft 1 was written. So the lookup moved to REDcode, and EDGEwave became the studio, built first; the deep search index comes after it.

## Goals

Asked for by the owner on 2026-10-14:

| Goal | Notes |
|---|---|
| A sound studio for modders | Edit, layer and mix sounds, with effects, and render the result |
| Open any sound from REDcode | REDcode finds and plays a sound; one button opens it in EDGEwave |
| Put the result into the mod | Override a game sound or add a new one, packed by REDcode |
| Voice tools through AI services | **Translate** a voice line to another language; **Re-Voice** a line, keeping the words and the delivery but changing the gender or style of the voice. Defined later; stub buttons for now |
| Quick search of game sounds | To add a sound as a clip in the studio |
| Later: index and search all of the game's audio | The part [SoundDB](https://gitlab.com/cp2077-sounddb/frontend) does: events, banks, switches, voice-over with subtitles, objects, radio |

## REDcode and EDGEwave

Decided by the owner on 2026-10-14 (option A): EDGEwave builds on REDcode and does not repeat it.

| | REDcode (lookup) | EDGEwave (studio) |
|---|---|---|
| Find a sound | **Browse Game Sounds**: the sound effects by event, filter by name, tag or hash | Quick search to add a clip; the full index later (A4) |
| Listen | The player for one sound (waveform, seek, loop, Save) | Playback in the editor, with the edits and the mix |
| Change a sound | Nothing: **Open in EDGEwave** | Edit, mix, effects, voice tools, render |
| Into the mod | Pack, install | Writes the render into the project in the layout the game loads (see "Into the game"), then calls REDcode's pack |

How they connect:

| Direction | How | Built by |
|---|---|---|
| REDcode to EDGEwave | **Open in EDGEwave** in REDcode's sound browser and player runs the command `edgewave.openSound` with a reference to the sound (below). If EDGEwave is not installed, the button offers to install it. A command, so REDcode never imports EDGEwave's code | REDcode, built (its issue #4, REDcode 0.9.0) |
| EDGEwave to REDcode | EDGEwave lists `edgemodders.redcode-cyberpunk` (REDcode's id since 0.8.2) in `extensionDependencies` and uses an API that REDcode exports from `activate()`, as REDcode uses EDGEdeck's `EDGEdeckApi`: the bridge, the sound effect index, a sound as audio bytes, the open project, import and pack. Contract: REDcode's `docs/api.md` (`REDcodeApi` version 1) | REDcode, built (its issue #4, REDcode 0.9.0) |

Both were changes in REDcode, requested in its issue #4 and built by REDcode's session (2026-10-15).

A sound reference, as `edgewave.openSound` takes it (a proposal):

| Kind | Fields | Example |
|---|---|---|
| Game file | `path` | A voice line, `base\localization\en-us\vo\...wem` |
| Sound effect | `soundHash`, optionally `eventHash` | A variation of an event in `sfx_container.opusinfo` |
| Project file | `uri` | A `.wem`, `.opus`, `.wav`, `.ogg`, `.mp3` or `.flac` in the project |

## How the game stores audio

Settled by REDcode's C5 V2 against the game (REDcode `docs/design/view.md`), except where marked.

| Piece | Where | Read today by |
|---|---|---|
| Voice lines and some music, `.wem` with readable paths | `lang_en_voice.archive` (most), `audio_1_general.archive` | REDbridge's `project.export` writes Ogg Vorbis in about 0.1 s |
| Sound effects: 73,139 sounds in 1,879 `.opuspak` files | `audio_2_soundbanks.archive`, indexed by `sfx_container.opusinfo` | REDcode: each sound is a RIFF header and a plain Ogg Opus stream |
| Event names | The index groups sounds under event hashes (Wwise's FNV-1 of the lower-case name) | REDbridge 0.7.2 `sound.events`, WolvenKit's list for game 1.6: 14,476 of 20,569 groups named |
| Wwise sound banks, 202 `.bnk` | `audio_2_soundbanks.archive` | Nothing yet. They hold events and the sounds they act on, with switches (`game_language:en`), parameters (`veh_speed`) and delays |
| Subtitles and scenes | Localization JSON per actor, with female and male variants; scene files tie lines to voice files | REDcode's CR2W editor opens the files; no search over them yet |
| TweakDB | Objects (weapons, vehicles) refer to audio metadata and events; radio stations list their events and tracks | REDbridge's planned `tweakdb` methods (its issues #3 and #4) |

## The studio

Source markers: O, asked for by the owner. E, what being part of EDGE adds. D, from SoundDB's documentation (the search side, under "The index" below).

### The sound document

An edit or a mix is saved as a sound document: JSON that names its sources and lists the edits, never the audio itself. The audio is fetched again through REDcode when the document opens, so the document holds no game data and is safe to commit to a mod's repository. Rendering writes the result as a WAV.

| Item | Proposal |
|---|---|
| File | `<name>.edgewave`, a VS Code custom editor (the extension's name is a proposal) |
| Sources | Sound references as above, plus files the modder adds |
| Where, for an override | Beside the render in `source/raw`, named after what it replaces. How the render becomes a game file depends on the kind of sound; see "Into the game" |
| Where, for a new sound | Any folder in the project |

### Features

| Group | Feature | Source |
|---|---|---|
| Edit | Waveform with zoom, selection and seek; trim, cut, splice | O |
| Edit | Fade in and out, gain, normalize, mono and stereo, resample | O |
| Edit | Loop points, for sounds the game loops | O |
| Edit | Undo and redo through VS Code; the edits are non-destructive | E |
| Mix | Tracks, each a clip with offset, gain and pan; a checkbox for each, in the mix or not (it was mute and solo until 2026-10-19) | O |
| Mix | Add a clip by a quick search of the game's sounds (REDcode's index) or from a file | O |
| Effects | EQ and filters, pitch and speed, reverb, distortion | O |
| Effects | Presets modders reach for: radio, holocall, PA speaker, muffled through a wall | O |
| Voice | **Generate Sound**, **Speak Line** and **Re-Voice** through ElevenLabs (V1); **Translate** a stub for now (below) | O |
| Render | To WAV in the project; to the game's formats in A3 | O |

### How it is built

| Part | Choice |
|---|---|
| Editor | A VS Code custom editor with a webview, like REDcode's player |
| Audio | The browser's Web Audio API in the webview: playback of the mix as it is edited, and `OfflineAudioContext` to render. Filters, EQ, reverb (our own impulse responses) and distortion are built-in nodes |
| Decoding | REDcode supplies each source as Ogg Vorbis or WAV, which the webview decodes with `decodeAudioData`. **Opus does not decode in VS Code's webview** by either browser path (spike below), so REDcode (since 0.8.0) decodes Opus in the extension with opus-decoder (MIT, libopus in WebAssembly) and sends 16-bit WAV. EDGEwave takes that WAV through REDcode's API and needs no decoder of its own |
| Encoding | WAV only, written in plain TypeScript. Opus encoding is decided in A3. Candidates: WebCodecs' `AudioEncoder`, which encodes Opus in VS Code's webview (spike below; EDGEwave would write the Ogg pages), or `opusenc.exe` from opus-tools, which REDbridge already ships through WolvenKit's Modkit |
| Pitch without speed | Changing pitch and speed apart needs a time-stretch algorithm beyond Web Audio's built-in nodes; to choose in A2 |

### Into the game

Found on 2026-10-15 in WolvenKit's source (REDbridge's `external/WolvenKit`):

| Kind | How a modded sound gets in | Status |
|---|---|---|
| Sound effect, in an `.opuspak` | A WAV named after the sound's hash, encoded with `opusenc.exe` into a copy of the pack and a new `sfx_container.opusinfo` in the mod. REDbridge 0.9.0's `sound.importWavs` does it (over WolvenKit's `OpusTools`, REDbridge #6), and REDcode's Import calls it. Mods made this way do not combine: each carries the one shared index | Built in A3; untested in the game |
| An audio event, by name | REDmod custom sounds: the WAV in the mod's `customSounds` folder and an entry in its `info.json`, which the game plays for the event (or skips). Works beside other mods; drops the event's own Wwise logic | Built in A3; REDcode's pack must carry it (REDcode #8) |
| Voice line or music, a `.wem` | Modders re-encode with Wwise (unverified details); nothing here makes a `.wem` | No route yet |
| A sound played by code, beside the game's | A REDnode package's own sound: the WAV in its folder and its `rednode-app.json`'s `sounds`; its code calls `audio.play` (REDnode's Sound API, S1) | Built 2026-10-21 ([EDGEwave #2](https://github.com/Edgemodders/EDGEwave/issues/2)). A2's effect objects are a contract with REDnode's S3 |

Updated on 2026-10-16; the routes, the research and its sources are on [A3 Into the game](a3-game.html).

### Spike: decoding and encoding in VS Code's webview

Run on 2026-10-15 with a game voice line (Ogg Vorbis, exported by REDbridge) and a game sound effect (Ogg Opus, from `sfx_container_1829.opuspak`), in a webview of VS Code 1.142.0 (Electron 43.7.7, Chromium 150), with headless Chrome 154 as the control. No game data was kept.

| Check | VS Code 1.142 | Chrome 154 |
|---|---|---|
| `decodeAudioData`, Ogg Vorbis | Decodes | Decodes |
| `decodeAudioData`, Ogg Opus | `EncodingError` | Decodes |
| WebCodecs `AudioDecoder`, the game's Opus | `isConfigSupported` says yes, then `configure` fails: "Unsupported configuration" | Decodes |
| WebCodecs, Opus encoded in the same page and decoded back | `configure` fails the same way | Decodes |
| WebCodecs `AudioEncoder`, Opus | Encodes (one second of tone: 51 packets) | Not checked |
| WebCodecs `AudioEncoder`, Vorbis, FLAC, MP3 | Not supported | Not checked |
| `MediaRecorder` | WebM Opus only | Not checked |

So VS Code's build cannot decode Opus in a webview at all. The owner's retest of REDcode's player found the same on 2026-10-15, and REDcode 0.8.0 decodes Opus in the extension instead (see "How it is built").

## Voice tools

Asked for by the owner on 2026-10-14; defined on 2026-10-18 as three tools through [ElevenLabs](https://elevenlabs.io), with the modder's own API key, built as phase V1 ([V1 Voice tools](voice-tools.html)):

| Button | What it does |
|---|---|
| **Generate Sound…** | A sound effect from a text prompt, as a new track |
| **Speak Line…** | Text spoken in one of the modder's ElevenLabs voices, with previews, or in the selected voice line's voice (an instant clone) |
| **Re-Voice…** | On a voice line: the same words and delivery in another voice, by a described change (gender, age, emotion: a remix of the line's clone) or into a picked voice (speech-to-speech) |
| **Translate** | The same line spoken in another language. Still a stub, to be defined |

The owner's choices (2026-10-18): the key in VS Code's secret storage; cloning allowed behind a one-time consent check, since a game line's voice is a real voice actor's; these names; built before the first release.

## The index

The SoundDB part, after the studio. SoundDB's frontend and its extractor have no license file (checked 2026-10-14), which reserves every right by default; its backend is GPL-3.0. So this part is a clean-room implementation:

- EDGEwave never reads, copies or ports SoundDB's source code (frontend, extractor or backend).
- It never uses SoundDB's data files or its API. Its index is built on the player's machine from the player's game, as the rest of EDGE works. (Nor does the EDGE rule allow game data in a repository.)
- The spec below comes only from SoundDB's public documentation: the frontend's README and About page with its search guide, the extractor's README, the public API reference (endpoint and field names, as a description of the features), and screenshots. Each item is marked D.
- Zhincore's bachelor thesis on SoundDB describes the game's audio data. It is documentation and may be read for how the game's audio is organised; it is not a source of code. **Not yet read.**

The studio has no SoundDB counterpart, so the rule does not reach it.

| Feature | Source |
|---|---|
| Five collections: **sounds**, **events**, **objects** (TweakDB items with audio), **radios**, **subtitles** (voice-over lines) | D |
| Free text with the common fields searched by default; field terms (`event:q307_...`, `music:true`, `actor:Nancy`) | D |
| Operators: AND (`+`, the default), OR, NOT (`-`), IN a list, prefix (`"Cyberp"*`), boost (`^`) | D |
| Helper buttons below the search box: the most common values of a field, one click adds or removes the term | D |
| Filters for kind and V's gender | D, O |
| Paging, and a long-scroll mode | D |
| Fields of a sound: hash, music, stream type, delay, opus pack, generator, file name, defining bank, embedding bank, events (all, or per action such as `events.PLAY`), event tags, switches needed, parameters that control it | D |
| Fields of an event: hash, name, stopped by, tags, sounds it plays, switches it sets, radio and track | D |
| Fields of an object: tweak id, display name, audio metadata id, events | D |
| Fields of a radio: tweak id, name, event, tracks | D |
| Fields of a subtitle: id, path, scene, actor, addressee, context, expression, female and male lines, voice-over file, the language a line is spoken in | D |
| A details view per item, with links: event to sounds, sound to events, line to scene | D, O |
| The path of nodes that leads from an event to a sound | D (on SoundDB's to-do list) |
| Copy a hash or name; favorites | D |
| Open any result in the studio | E |
| Find a sound from a file open in the editor: an event name under the cursor in a script or `.ent` | E |

**The plan agreed with the owner (2026-12-22)**, in three steps, each tested before the next:

| Step | Builds | Status |
|---|---|---|
| **1. Voice lines with their words** | `src/voIndex.ts` and `src/voIndexHost.ts`: each language's voice-over maps (`<base\|ep1>\localization\<lang>\voiceovermap*.json`, a line's `stringId` to its female and male `.wem`) joined with its scene files (listed in `<base\|ep1>\localization\<lang>\subtitles\subtitles.json`, each a line's `stringId` to its `femaleVariant` and `maleVariant`), all read through REDcode's REDbridge (`archive.search`, `cr2w.toJson`). Languages: English, plus the game's own subtitle language (`UserSettings.json`, group `/language`, `Subtitles`). Kept in `%LOCALAPPDATA%\EDGEwave\voice-index.json`, made again when the archives holding them change. Game Assets' **Search** finds voice lines by what they say, the speaker or the quest; a voice line's row and its Hear tab show its words, speaker, quest and scene | Built 2026-12-22. On the owner's game (2.51, English): 81,509 lines (quest 50,465, open world 28,857, media 2,187), built in 19 s, 24 MB; every line's speaker read from its file name; 20,043 of V's lines with a female and a male file |
| **2. A search page** | A Sound Search tab: field terms (`speaker:judy`, `quest:q307`, `music:yes`), V's gender, paging, a details panel with links (event to sounds, line to scene); the MCP tools get the same search | Built 2026-12-24: `src/soundSearch.ts` (pure: `parseQuery`, `searchSounds`, `facets`, `hitView`, `pageOf`; words AND, `"a phrase"`, `-word`, fields `speaker quest scene said lang group id event tag hash music kind`; a field it does not know is left out and named), `src/soundSearchPanel.ts` and `webview/soundSearch.ts` (the tab: **Open Sound Search** in Game Assets' **...** menu and the palette, starting from Game Assets' search; Look in All, Voice lines or Sound events; Female or Male V, which picks a line's take and words; the most common speakers, quests and tags among the hits as buttons that add a term; 50 hits a page; a details pane: Play, Open in EDGEwave, Copy, and links that search the speaker, quest, scene, line id or a tag; an event's variations, or Play in the Game for one with no recording), MCP `sound_search`. The events are REDcode's sound effects with the game's event list, so music cues are there by name and tag (`music:yes`), played by the running game; which sounds an event plays waits on step 3. Checked over MCP with the real data: `judy q307` 42 lines in 0.9 s (the first search prepares the lines), later searches 24 to 155 ms. Unit tests in `test/soundSearch.test.ts`. After its first run by script (2026-12-24): `speaker:` and `quest:` take the whole name, `*` its start; a START cue before its STOP; only a quest's id is a quest; a line keeps its holocall, helmet and rewinded recordings (`also`, index version 3). Not done yet: OR and boost operators (SoundDB has them), prefix beyond `speaker:` and `quest:`; favorites |
| **3. Banks** | What links an event to the sounds it plays, with the switches and parameters that choose them, from the game's `.bnk` files | Waits on [REDbridge #33](https://github.com/Edgemodders/REDbridge/issues/33) (`sound.banks`, `sound.graph`, `sound.bankObjects`), agreed in shape with REDbridge's session 2026-12-22; REDbridge reads the banks with its own GPL code, EDGEwave gets only JSON answers. **Built on REDbridge's main (7c73bc2), not released**; REDcode 0.10.20 bundles REDbridge 0.25.0, without it. **Spike (2026-12-30, read only, a REDbridge Release build of main 456859e against the owner's game 2.51; nothing kept in the repo):** `sound.banks` 4.8 s, 204 banks; `sound.graph` for every event 2.6 s into a file, 23,529 events and 132,363 nodes, 35 MB. A sound effect's media are its Opus pack entries, which REDcode's sound index already serves (`w_melee_katana_equip`: 539855809, 746693166, 843918980). **A music cue's media are `.wem` files in `base\sound\soundbanks\media\`** (`mus_q307_coma_START`: a set switch, then a music switch over 2 playlists, 4 segments, 4 tracks, each track's source a streamed `<id>.wem` there, 0.3 to 1.5 MB), which REDcode plays as Ogg like a voice line. **The plan (the owner's yes, 2026-12-30; built the same day, `src/bankIndex.ts`, `src/bankIndexHost.ts`; REDcode #69 named `request` in its API the same day, ad2a763, on the client since REDcode 0.10.11):** (a) a bank index in EDGEwave's folder (`bank-index.json`, from `sound.graph` with no events, rebuilt when the game's archives change, as the voice index); (b) Sound Search: an event's details list its sounds by switch value, and a music cue or any event with no Opus recording gets **Play** in the Hear tab from its `.wem` media, not only Play in the Game; (c) Game Assets' Music rows (`media\<id>.wem`, today nameless ids) say which events play them, and search finds them by an event's name; (d) a sound's details link back to the events that play it (SoundDB's sound to events, D); (e) MCP `sound_search` the same. Switch and parameter values are Wwise ids EDGEwave has no names for, so the details say how a sound is chosen (a switch or state, at random or in sequence, a game parameter), not which value. Shipping waits on REDbridge's release with the bank methods (REDcode then bundles it); until then it runs with `redcode.bridgePath` set to a REDbridge built from main, and is off otherwise |

The index is built once per game version on the player's machine, in EDGEwave's storage, then searched offline. REDbridge reads the banks (new `sound.*` methods, agreed with REDbridge's session); EDGEwave indexes the records. About 90,000 sounds and events suggests an in-memory JavaScript index (MiniSearch or FlexSearch, MIT) with no native code; a spike with the real data decides. A small parser turns the query syntax into the engine's terms.

**A4 is done (2026-12-30):** each step's test passed, step 3's by EDGEweb's run on b0a61c9 ([Tests](testing.html#the-sound-banks-a4-step-3)).

### A5 plan (the owner's yes, 2026-12-31)

A5 was "subtitles and scenes; TweakDB objects and radios; V's gender filter". A4 already built the subtitles, the scenes, V's gender and finding a line by its words (A5's test as written). What is left is SoundDB's two other collections, **objects** and **radios** (D):

| Step | Builds | Known, and not |
|---|---|---|
| **1. Objects** | Sound Search's collection **Objects**: each weapon, vehicle and other item with an audio entry, by name (`object:katana`), with the events it plays; an event's details link to the objects that play it | TweakDB has the link from an item to its audio entry by name: `Items.Preset_Katana_Default` has `audioWeaponConfiguration` `audio_melee_metadata_katana` (read 2026-12-30 through REDcode's TweakDB). The entries themselves, with their events, are not in TweakDB: likely in `base\sound\metadata\cooked_metadata.audio_metadata` (2.7 MB, `audio_1_general.archive`) and `ep1\...` (0.5 MB); **unverified** what it holds and whether REDbridge's `cr2w.toJson` reads it whole |
| **2. Radios** | A collection **Radios**: the 16 stations (`RadioStation.*` in TweakDB: name, index, icon) with their tracks and events; a track plays in the Hear tab | The stations are in TweakDB; their track lists are not (**unverified** where: the audio metadata above, or the banks through `sound.graph`) |

A spike first, read only: read the two `.audio_metadata` files through REDcode's bridge and look for the katana's entry and a station's tracks. If REDbridge cannot read them, a request to REDbridge's session, as #33 was. Nothing here needs a paid service.

**Spike (2026-12-31, read only, REDcode's `cr2w` reading of `base\sound\metadata\cooked_metadata.audio_metadata` from the owner's game 2.51; nothing kept in the repo):** it reads whole (2.7 MB, 39 MB as JSON), an `audioCookedMetadataResource` with 3,458 entries by name, so **no REDbridge request is needed**. The entries an item or a station names are there: `audio_melee_metadata_katana` is an `audioMeleeWeaponConfiguration` with its events per action (`equipSound` `w_melee_katana_equip`, `blockSound` `w_melee_katana_impact_block`, a hit's events per hit type, each with its volume parameter); 18 `audioRadioStationMetadata` entries name a station (`radio_station_01_att_rock`), its DJ (`speaker` `MaximumMike`) and its tracks as event names (`mus_radio_01_att_rock_chippin_in`, 15 for that station). Other kinds an object can name: `audioVehicleMetadata` 179, `audioPlayerWeaponSettings` 71, `audioNpcWeaponSettings` 73, `audioDoorsSettings` 103, `audioEntityMetadata` 89 and more. Not checked yet: the `ep1` file, how TweakDB names a station's entry (`RadioStation.AttRock` against `radio_station_01_att_rock`, by its index or a name rule), and which events of a radio track have recordings EDGEwave can play. The `ep1` file (0.5 MB, 393 entries, checked the same day) has no stations; its entries are scenes, NPC foley, emitters, entities and weapons. TweakDB's 16 stations match the metadata's by name, not by index (`AttRock` is `att_rock`, index 13 against `01`); HKGN has no plain match (unverified).

**Built (2027-01-01, the first cut of both steps, so smaller than the table above):** rather than two new collections, each event carries the things that use it (`src/metaIndex.ts` pure: `buildMetaIndex`, `eventsIn`, which takes every name in an entry that is one of the game's events, with the field path that says what for; `src/metaIndexHost.ts`: both metadata files through REDcode's `cr2w.toJson`, `meta-index.json`, rebuilt when their archives change). Sound Search gets `object:` (part of an audio entry's name: `object:katana`) and `radio:` (a station: `radio:att_rock`), and an event's details a **Used by** list (radio stations first, 24 at most, each with its kind and what for) whose names search again; MCP `sound_search` the same (`usedBy`, `usedCount`). On the owner's game (2.51): 8,130 of 23,530 events used by 2,426 named things and 18 stations, built in 0.9 s, 2.4 MB; the katana's entry names 19 events; a radio track also shows where else it plays (`radio_playlist_afterlife_default`, a guitar shop's speakers). Not built then: TweakDB's item names (a weapon's shown name beside its audio entry), a track played from a station's list, the Objects and Radios browse lists.

**A5's extras (the owner's "continue with your suggestions", 2027-01-02).** 1, built the same day: a weapon's names as the player sees them. TweakDB's `WeaponItem` records name their audio entry in `audioName` (guns: `Items.Preset_Achilles_Default` `wea_set_achilles`) or `audioWeaponConfiguration` (melee: `audio_melee_metadata_katana`); `tweakdb.records` with `displayName` resolved gives "M-179e Achilles", "Widow Maker" (`shownNames`, at most 12 per entry, kept in `meta-index.json` version 2 as `names`). A gun's `audioWeaponSettingsGroup` plays nothing itself: it names `wea_pla_achilles` and `wea_npc_achilles`, so the index now follows a name that is another entry's (two levels, only for an entry with no events of its own), and keeps every entry under a shared name (a katana's configuration and its variations). On game 2.51 `wea_set_achilles` gets 14 events, `wea_set_unity` 26; all 8,130 used events stay. `object:` matches the shown names too; **Used by** shows them in brackets. Vehicles name no audio entry in TweakDB (their `audioResourceName` is None), so they keep the metadata's names. 2, built the same day: browsing in Sound Search, not a new Game Assets group (one would have to follow its Search and Filter rules): `object:*` and `radio:*` list every thing's events and every station's tracks, and the facet buttons add the most common things (`object:`, the audio entry's name) and stations (`radio:`, without `radio_station_`). 3, a station's tracks played in order in the editor, waits: a radio track is a music event, so the editor can play it only from the bank index's `.wem` files (A4 step 3), which needs REDcode to bundle REDbridge 0.26.0; whether radio tracks reach `.wem` files there is unverified (no bank index on the dev PC, 2027-01-02). Until then Play in the Game plays a track in the running game.

## Architecture

| Part | Role |
|---|---|
| **EDGEwave** (this repository, TypeScript) | The studio (custom editor, Web Audio), `edgewave.openSound`, later the index and its browser, and MCP tools |
| **REDcode** | Owns the mod project; finds and plays game sounds; supplies sources and imports and packs renders, through its exported API |
| **REDbridge** (GPL-3.0, its own program) | Reads the game for REDcode and EDGEwave. Has `sound.events` and `project.export`/`import`; later the bank methods for the index. New methods only by agreement with REDbridge's session |
| **REDnode** | Plays the game's own events in the running game (`game.audio.play`, tested); a package's own sounds through its [Sound API](https://edgemodders.github.io/REDnode/sound.html) (`audio.play`, S1, since REDnode 0.24.1), which Add to Project's REDnode route writes for; swaps an archive with sound paks into the running game (`archives.reload`, since REDnode 0.26.8) |

## Phases

| Phase | Builds | Test proves |
|---|---|---|
| **A0 Scaffold** | The repository: extension skeleton, docs site, this design | Done |
| **A1 Edit** | The REDcode request (Open in EDGEwave, REDcode's API); `edgewave.openSound`; the sound document and its editor with the edit features; render to WAV; the Translate and Re-Voice stub buttons | A game voice line opened from REDcode's browser, trimmed and faded, renders to a WAV in the project |
| **A2 Mix** | Tracks, effects and presets; quick search to add game sounds as clips | Two game sounds layered with the radio preset render to one WAV |
| **A3 Into the game** | Add to Project: overriding a sound effect in its `.opuspak` (REDbridge 0.9.0 `sound.importWavs` through REDcode's Import); REDmod custom sounds for an event, or a silence; voice lines researched, no route yet. No Opus encoder of EDGEwave's own was needed: REDbridge encodes | An edited sound plays in the game after REDcode packs the mod |
| **V1 Voice tools** | Generate Sound, Speak Line and Re-Voice through ElevenLabs: the client, the key in secret storage, the clone consent, the forms with previews, the `made` record | A generated sound, a spoken line and a re-voiced game line, each a track that renders |
| **V2 Voice a quest** | For EDGEquest ([EDGEwave #5](https://github.com/Edgemodders/EDGEwave/issues/5), [#7](https://github.com/Edgemodders/EDGEwave/issues/7)): the contract, the Voice Lines panel, the exported API, `edgewave-mcp`, sound events and new events; then the `.wem` route through the modder's own Wwise ([V2 Voice a quest](voice-lines.html)) | A quest's lines from EDGEquest are voiced and play in the game as voice lines |
| **A4 Index** | REDbridge bank methods; the index; the query language; search with fields, filters and paging; details with links | A search for an event name finds its sounds, switches and parameters |
| **A5 Voices and objects** | Subtitles and scenes; TweakDB objects and radios; V's gender filter (subtitles, scenes and V's gender came with A4; objects and radios are left, [plan](#a5-plan-the-owners-yes-2026-12-31)) | A line of dialogue is found by its text and opened in the studio (passes since A4); an item's sounds and a station's tracks are found and played |
| **A6 EDGE** | MCP tools for agents; play an event in the running game through REDnode; a REDnode package's own sounds (the Add to Project route is built, EDGEwave #2; effects that change in the game wait for REDnode's S3) | An agent finds and edits a sound; an event plays in the running game from EDGEwave |

## Research

| Before | Question | How to find out |
|---|---|---|
| Later | A time-stretch algorithm (pitch without speed) with a clear license: Signalsmith Stretch (MIT, unverified) is a candidate. Deferred from A2 by the owner on 2026-10-16; A2's Rate changes pitch and speed together | Public libraries |
| A3 test | Whether the game plays an override, and which WAV formats REDmod's deploy accepts (EDGEwave writes 48 kHz, 16-bit) | The A3 hand test |
| Later | Voice lines: a `.wem` through the modder's own Wwise install (its command line), or REDnode's Sound API | Wwise's documentation; REDnode's S1 |
| A4 | How events, sounds and switches are laid out in banks; whether WolvenKit reads banks; wwiser's license | Wwise's public documentation, Zhincore's thesis, WolvenKit's code, the data through REDbridge |
| A4 | The search engine | A spike with the real index size |
