# Changelog

What changed in each EDGEwave release, for modders. Each release takes its notes from its section here: the GitHub release (written by the Publish workflow), the Marketplace's and Open VSX's Changelog tab (this file, in the `.vsix`) and the version's changelog on the Nexus Mods page (pasted by hand).

How to keep it:

- With each change a modder would notice, add a line under **Unreleased**, in its group: **New**, **Changed**, **Fixed** or **Other**, in the commit that makes the change. One change per line. Leave out what only the tests see.
- Before a release, rename **Unreleased** to `## <version> (<date>)` and start a new empty **Unreleased** above it. The Publish workflow stops if the version has no section.
- Links are full URLs, since the same text goes to GitHub, the stores and Nexus.
- Under each version's heading, a short summary for Nexus in an HTML comment that GitHub and the stores hide: `<!-- nexus`, one plain line per change (`New: ...`, at most 120 characters, at most 13 lines, no markdown), `Full changelog: <link>` last, then `-->` (EDGErepo's README, Nexus changelogs). Nexus cannot edit a changelog once posted.
- `npm run release:notes` prints the GitHub notes; `npm run release:notes -- --nexus` prints the Nexus summary.

## Unreleased

## 0.8.0 (2027-01-02)

<!-- nexus
New: Sound Search finds a weapon by the name you see in the game, such as object:"widow maker"
New: A gun's sounds are listed too, and an event's details show the weapons' names beside the game's entry
New: Browse every thing and radio station: object:* and radio:*, with buttons for the most common ones
Changed: A sound many things share comes after a thing's own sounds when you search by object
Needs: REDcode 0.10.3 or later
Full changelog: https://github.com/Edgemodders/EDGEwave/blob/main/CHANGELOG.md
-->

**New**

- Sound Search's `object:` finds a weapon by the name you see in the game, such as `object:"widow maker"` or `object:achilles`, and **Used by** shows those names beside the game's audio entry. Guns now list their sounds too: a gun's entry only points at its player and NPC settings, and EDGEwave follows it there
- Browse the game's things and radio stations in Sound Search: `object:*` lists every event a thing plays and `radio:*` every station's tracks, and the buttons above the hits now include the most common **Things** and **Radio** stations, beside Speakers, Quests and Tags; every radio station gets its button. With `object:`, a sound many things share (such as an NPC's melee hit) comes after the thing's own sounds

## 0.7.0 (2027-01-01)

<!-- nexus
New: Sound Search finds a thing's sounds: object:katana lists every event a weapon, vehicle or door plays
New: radio:att_rock lists a radio station's tracks; an event's details say which things and stations play it
New: Open In... on a game .wem in REDcode (its next release) offers Open in EDGEwave
Fixed: When the sound banks cannot be read, the output says REDbridge 0.26.0 can, once REDcode bundles it
Needs: REDcode 0.10.3 or later
Full changelog: https://github.com/Edgemodders/EDGEwave/blob/main/CHANGELOG.md
-->

**New**

- Sound Search finds the sounds of the game's things: `object:katana` lists every event a weapon, vehicle, door or other thing plays, and `radio:att_rock` a radio station's tracks. An event's details say which things and stations play it and what for (such as a katana's equip sound, or a hit on flesh); a name there searches what else it plays. EDGEwave reads the game's audio metadata once for each game version. Assistants get the same through `sound_search`
- EDGEwave declares the game files it opens, `.wem` voice lines and music, so REDcode's **Open In...** on a game file (in its release after 0.10.20) and EDGEdb offer **Open in EDGEwave** (https://github.com/Edgemodders/EDGEwave/issues/20)

**Fixed**

- When REDcode's REDbridge cannot read the game's sound banks, the output now says that REDbridge 0.26.0 can, once REDcode bundles it

## 0.6.0 (2026-12-31)

<!-- nexus
New: Sound Search, one tab over the game's voice lines and sound events, with fields such as speaker:, quest: and tag:
New: Game Assets' Search finds voice lines by what they say, who says them or their quest
New: Game Assets' Search finds sound effects by name or tag, best first; every view has Filter
New: From the game's sound banks, once REDbridge reads them: an event's sounds, a music cue's tracks heard in the editor
Changed: Search and Filter work as in every EDGE tool: a filled icon while on, one Clear, the state above the rows
Changed: In EDGEkit, a book in EDGEwave's side bar header opens its wiki
Fixed: A click on a game sound plays it even where the Hear tab cannot start a sound by itself
Fixed: A voice line's holocall, helmet and rewinded recordings show its words too
Needs: REDcode 0.10.3 or later
Full changelog: https://github.com/Edgemodders/EDGEwave/blob/main/CHANGELOG.md
-->

**New**

- Every EDGEwave view has **Filter...** (the funnel) on its title bar: the Desk, the Project view and the Library now too. It narrows what the view shows to the rows whose name or path has every word you type, keeps the folders on the way, and stays on until **Clear the Filter**, after which the folders you had open are open again
- Game Assets' **Search...** finds voice lines by what they say, who says them or their quest, and a voice line shows its words, speaker, quest and scene in its row and in the Hear tab. The best lines come first, their folders too. EDGEwave reads the game's subtitles once for each game version (English, and your game's subtitle language), which takes about 20 seconds the first time
- **Sound Search** (Game Assets' **...** menu, or **EDGEwave: Open Sound Search**): one search over the game's voice lines and sound events, in a tab. Words, `"a phrase"`, `-word` and fields such as `speaker:judy`, `quest:q307`, `scene:`, `said:`, `tag:melee`, `music:yes`; voice lines, sound events or both; female or male V; the most common speakers, quests and tags as buttons that add a term; 50 hits a page; details with Play, Open in EDGEwave, Copy, and links that search the speaker, quest, scene or a tag. Assistants get the same search as `sound_search`
- From the game's sound banks, once REDbridge can read them (its release after 0.25.0): Sound Search says how an event chooses among its sounds and lists them; a music cue's tracks play in the Hear tab, with no game; `sound:<id>` finds the events that play a sound; Game Assets' Music files say which events play them, and Search finds them by an event's name
- Game Assets has **Search...** (the magnifier): loose words, any of which may match, in a sound effect's name or its tags (such as Melee or Katana) and in file names. The sound effects that match come best first, in one list. The hits stay in the view until **Clear the Search**, and Filter narrows them

**Changed**

- In EDGEkit, a book in EDGEwave's top side bar header opens EDGEwave's wiki front page (EDGEkit's next release; VS Code does not show it)
- Every wiki book opens its page in a tab of the editor's own browser, where there is one, with its Open in External Browser; else in VS Code's Simple Browser, as before
- Connect an Assistant: when Claude Code isn't installed, the message also offers **Show Log**, as in the other EDGE tools
- Connect an Assistant lists each assistant it finds, Claude Code and Codex, each with whether it is connected already, as in the other EDGE tools. When the EDGE plugin for Claude Code already brings EDGEwave, it says so and adds nothing; when both it and an entry of your own do, it warns that every tool runs twice and gives you the lines to remove yours
- Connect an Assistant also connects Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode: their Connect row writes EDGEwave's entry into the app's own settings file, after keeping a copy of the file beside it, and leaves every other entry as it was. Your ElevenLabs key goes in only if you say yes
- The funnel on a view's title bar is filled while a filter is on, as in every EDGE tool
- Game Assets' magnifier is filled while a search is on, as in every EDGE tool
- What a view's filter and search are shows on a line above its rows, such as `Search: "katana" · Filter: "equip"`, with a short word in the header, as in every EDGE tool
- Speak Line's and Re-Voice's voice list box is **Filter by name, gender, accent…**: it narrows the list
- A folder you fold while a filter or search is on stays folded when you change or clear the filter or search
- A view shows one Clear button, with one icon: with a search and a filter on, it clears the filter first, then the search. **EDGEwave: Clear the Search** in the command palette clears the search alone
- Game Assets' filter is **Filter...** now, as in every EDGE tool, and its matching voice lines keep their folders (game, language, vo folder). An empty list says whether the search or the filter emptied it

**Fixed**

- The Hear tab marks a Play button only while its sound really plays: in a new window that kept the first sound from playing, a take looked as if it was playing
- A click on a game sound plays it even in a window that keeps the Hear tab from starting a sound by itself: EDGEwave plays it then, as the row's ▶ does
- For other EDGE tools: `warmUp()` in EDGEwave's API makes the first sound played without a tab start at once, instead of a second or more late, and `prepareEvent()` fetches an event's sounds ahead, so a short clip is not cut before it is heard (https://github.com/Edgemodders/EDGEwave/issues/19)
- Sound Search finds a name typed whole with its underscores, such as `q307_02_coma`, `judy_q307` or `victor_vector`: the scene, the speaker or the file names
- A voice line's holocall, helmet and rewinded recordings show its words too (in Game Assets and the Hear tab); before, they showed only their size
- A street line's speaker keeps its whole name (such as `ncpd_low_f_06_bra_40_fat`): only a quest's id is read as the quest

## 0.5.0 (2026-12-20)

<!-- nexus
New: A book button on every view and on the editor's tab opens its wiki page beside your work
New: Add to Project: Pick a game sound to replace, any sound effect from the game's list, for any mix
Changed: New tracks go on top of the mix, selected and in view; the tab keeps the name of the mix's own sound
Changed: A render with no rate chosen takes the highest sample rate in the mix, and its menu now says so
Changed: REDnode packages that share a name show their id first in Add to Project
Changed: After an override, the message names REDcode's Pack and Play, which swaps the sound in the running game
Changed: The Project view's named sounds have Reveal in File Explorer too
Changed: Buttons turn yellow when you point at them, and flash on each click
Fixed: The Hear tab's Play button no longer looks as if it is playing after the sound has ended
Needs: REDcode 0.10.3 or later
Full changelog: https://github.com/Edgemodders/EDGEwave/blob/main/CHANGELOG.md
-->

**New**

- A book button on each EDGEwave view and on its editor tabs opens the wiki page on what you are looking at, in a tab beside your work. **EDGEwave: Open the Wiki** opens the front page (https://github.com/Edgemodders/EDGEwave/issues/16)
- Other EDGE tools and assistants can have EDGEwave make one spoken line a `.wem` for the game, through your own Wwise (`wemOf` in the API, `voice_take_wem` for assistants), for REDcode's made lines (https://github.com/Edgemodders/EDGEwave/issues/17)

**Changed**

- **Connect an Assistant (MCP)...** is in the Desk view's **...** menu too, as in the other EDGE tools
- Buttons in the sound editor, Voice Lines and the Hear tab answer as in the other EDGE tools: yellow when you point at one, and a short flash on every click

**Other**

- EDGEwave finds REDbridge under its Linux name too, for a Linux test of EDGEkit. Nothing is released for Linux yet (https://github.com/Edgemodders/EDGEwave/issues/18)

**Fixed**

- The Render pane's first Sample rate choice says what it does since 0.4.0, **The highest in the mix**. It still read As the first track
- The Hear tab's Play button no longer looks as if it is playing after the sound has ended

## 0.4.0 (2026-12-18)

<!-- nexus
New: Add to Project: Pick a game sound to replace, any sound effect from the game's list, for any mix
Changed: New tracks go on top of the mix, selected and in view; the tab keeps the name of the mix's own sound
Changed: A render with no rate chosen takes the highest sample rate in the mix
Changed: REDnode packages that share a name show their id first in Add to Project
Changed: After an override, the message names REDcode's Pack and Play, which swaps the sound in the running game
Changed: The Project view's named sounds have Reveal in File Explorer too
Needs: REDcode 0.10.3 or later
Full changelog: https://github.com/Edgemodders/EDGEwave/blob/main/CHANGELOG.md
-->

**New**

- Voice Lines makes each take a `.wem` for the game through your own Wwise 2023.1.14 (free, on your PC), in the mod's archive folder that EDGEquest names, with its game path in `voice.json` for EDGEquest's voice-over map. Made again when a take changes, a studio render included; without Wwise the panel says so and where to get it. The setting `edgewave.wwise.path` points at another Wwise, or `off`. With EDGEquest's voice-over map, the game plays the line in its voice with its subtitle (https://github.com/Edgemodders/EDGEwave/issues/5)
- The MCP tool `voice_lines` makes the `.wem` files too, and `voice_status` says how many takes have one
- Character Voices' picker (speakLine, REDcode's Lip Sync) can clone a character's voice from their game lines again, after asking whether you have the right to send the game's audio to ElevenLabs. Cancel sends nothing
- Add to Project has a row **Pick a game sound to replace…** on every mix: pick any sound effect from the game's list, then override it or replace its event. The sound is kept as a track out of the mix, so a sound of your own alone can take a game sound's place without adding that sound first

**Changed**

- In Add to Project's REDnode package list, packages that share a name show their id first, so they no longer read the same
- Add to Project's message after an override names REDcode's Pack and Play, the new name of Pack and Try, and no longer warns that it crashes the game: since REDcode 0.10.4 it swaps a sound archive through REDnode, which reloads the game's sound index. Pack and Install, then a restart, is still offered first (https://github.com/Edgemodders/EDGEwave/issues/10)
- Speak Line in a line's voice, Re-Voice and its remix work on the game's own audio again, once you confirm you have the right to send it to ElevenLabs. On a game line the dialogs say so as they open, and before anything is sent EDGEwave asks once per line in each window. Cancel sends nothing. EDGEwave informs and does not restrict, so a modder who has that right can use it. Your own recordings are not asked about
- A new track goes on top of the lanes, selected and in view: Add Sound, dropped files, Generate Sound, Speak Line, Re-Voice. The tab still names the mix's own sound, and a render with no rate chosen takes the highest rate among the tracks in the mix
- Re-Voice and Speak Line in a line's voice have a Line menu naming the line whose audio is sent, with what each line is (the game's audio, a Speak Line or Re-Voice take). It starts on the selected track
- The Project view's named sounds have **Reveal in File Explorer** on right-click, as its other rows do (Show the WAV, in VS Code's Explorer, stays)

**Fixed**

- A second Re-Voice could send the take the first one made, so the result had that take's words in its voice, not the line you meant: the dialog now sends the line its Line menu shows

## 0.3.0 (2026-11-22)

<!-- nexus
New: The Desk, a scratch space for sounds in progress, and the Library view, shared by every EDGE tool
New: A Project view with the project's mixes and sounds, and a play button on every mix
New: Character Voices: one voice per game character, designed from a description of them
New: Other tools can have EDGEwave speak a line with its timings, for lip sync
New: Voice Lines keeps each take's timings beside its WAV
Changed: Your ElevenLabs key is kept in REDcode's Keys, shared by every EDGE tool, and moves there by itself
Changed: The game's own audio is never sent to ElevenLabs
Changed: The Sounds view is now the Desk; a copied mix takes its sound files with it
Needs: REDcode 0.10.3 or later; 0.10.16 or later, with REDbridge 0.18.0, for the shared keys
Full changelog: https://github.com/Edgemodders/EDGEwave/blob/main/CHANGELOG.md
-->

**New**

- The **Desk**: EDGEwave's own scratch space for the sounds you are working on, kept across restarts until you move them to a project or add them to the Library. Its **+** makes a sound there; with no project open, Create a Sound and Open in EDGEwave on a game sound land there too, with no question about a folder. Each mix's right-click has **Move to Project…**, **Add to Library…**, **Rename…** and **Take Off the Desk…** ([how](https://edgemodders.github.io/EDGEwave/desk-library.html#the-desk)).
- The **Library** view: the EDGE Library's folders, shared by every EDGE tool, with the sounds in them. Add a Desk sound to it, then **Add to Project** copies it into any project, noted in the project's `source/library.json`; **Refresh from Library…** in the Project view brings in newer versions; **Edit on the Desk** takes a copy to change ([how](https://edgemodders.github.io/EDGEwave/desk-library.html#the-library), [the Library](https://edgemodders.ai/wiki/library.html)).
- A **▶** on every mix in the Desk and Project views plays its render at once, with no tab; a mix not rendered yet shows it greyed, **Render it first**. Project sounds and Library sounds have one too.
- **Copy to the Desk** on a project's mix, or a Recent one: a copy with its files, to change or add to the Library.
- Other tools can have EDGEwave speak one line with ElevenLabs' timings, when each letter is spoken, for lip sync (EDGEfab's Lip Sync tab): `speakLine` in the API and `voice_speak_line` for assistants. It needs no project, keeps each take with its timings, and plays a line spoken before again for free. EDGEwave asks you once before a tool first spends your credits ([#13](https://github.com/Edgemodders/EDGEwave/issues/13), [how](https://edgemodders.github.io/EDGEwave/api.html#speaking-a-line-with-timings)).
- **EDGEwave: Character Voices…**: one voice per game character (by its voice tag, such as `judy`) for every tool that speaks their lines. Pick one of your ElevenLabs voices, or **design a voice from a description** of the character: ElevenLabs makes a few voices, you click each to hear it, then **Keep** the one you want. A character's menu has **Hear It**, **Design Again from Its Description…** (your words, ready to change), **Pick Another Voice…**, **Reveal in File Explorer** (the lines spoken in it) and **Forget It**. Voice Lines offers each speaker's voice to it.
- Voice Lines keeps each take's timings beside its WAV (`<take>.timings.json`), at no extra cost, so a line voiced now can get lip sync later.

**Changed**

- Your ElevenLabs key is now kept in **REDcode's Keys**, shared by every EDGE tool: set it once there or in EDGEwave, and EDGEwave asks you once whether it may read it. A key EDGEwave kept before moves there by itself, once. Assistants connected with **Connect an Assistant** read it from there too, so their settings no longer hold it: connect again to take it out of an older entry. If you choose Don't Allow, EDGEwave says how to change that and does not ask you to type the key. Needs REDcode 0.10.16 or later, with REDbridge 0.18.0; with an older REDcode, EDGEwave keeps its own key as before ([#12](https://github.com/Edgemodders/EDGEwave/issues/12), [#14](https://github.com/Edgemodders/EDGEwave/issues/14)).
- EDGEwave no longer sends the game's audio to ElevenLabs: on a track that plays a game voice line or sound effect, Speak Line does not offer the line's voice and Re-Voice says why at once, its buttons off. Your own recordings and files work as before.
- The Sounds view is now the **Desk**, with Recent below the Desk's mixes. The project's mixes and **Project sounds** moved to a new **Project** view, whose **+** is Create a Sound in the Project.
- **Project sounds** reads the project's own files, so it lists an override of a game sound and a REDnode package's sounds wherever the mix that made them is kept. A click on any of them opens the Hear tab; the hover has ▶ and a button that opens the mix that made it.
- A copied mix stands alone: moving, adding to the Library or copying a mix takes in the sound files it used from other folders.

## 0.2.0 (2026-11-07)

**New**

- **Game Assets** in EDGEwave's activity bar: the game's sounds only, so there is no going to REDcode and back. Sound effects by event, voice lines by language and folder, music and streamed sounds; big folders grouped by name. Click to hear one; add it to the open sound, open it in EDGEwave, or copy its name. **Filter** takes words or `*` patterns, as REDcode's does ([how](https://edgemodders.github.io/EDGEwave/game-assets.html)).
- Game Assets: a **▶** on every sound plays it at once, without opening a tab; **▶** again while it plays stops it. An event plays one of its variations; a voice line's `.wem` is decoded from Ogg Vorbis in EDGEwave. Windows only for now.
- **Create a Sound** (the + in the Sounds view): a new, empty sound, saved by default in the project's `source/raw/edgewave/sounds`. Fill it with Add Sound, Generate Sound or Speak Line, or by dropping sound files on it.
- Drop sound files on the editor, holding Shift as you drop: on the lanes each becomes a new track; on the clip the first becomes the selected track's sound, its edits cleared. Files from the desktop are copied beside the sound, into `<name>.sounds`; files from VS Code's Explorer are used where they are.
- **A new sound for this project…**, first in Add to Project: name the mix (`edgewave_<name>` by default), and quests, scenes and scripts play it by that name, as a REDmod custom sound. Replaces nothing. Pick how it plays in plain words: a sound effect heard from where it plays, or the same everywhere (2D).
- **Project sounds** in the Sounds view: the project's named sounds, with their type and length. Click one to hear it; copy its name for a quest or a script.
- **Voice Lines** for a quest: EDGEquest hands over a quest's dialogue lines, and EDGEwave voices them through ElevenLabs, two takes for V (female and male) and one for anyone else, named as the game names voice files. Pick a voice per speaker, Generate All or one line, play each take, swap in a recording, go back to the previous take, or edit a take in the studio. Lines whose words changed show as changed and are voiced again; `eleven_v3` follows the lines' delivery tags such as `[softly]` ([#5](https://github.com/Edgemodders/EDGEwave/issues/5), [how](https://edgemodders.github.io/EDGEwave/voice-lines.html)).
- **EDGEwave Voice for REDnode**, a game mod: other REDnode mods speak lines of text on demand, such as an AI companion's replies, in a voice you set up, through ElevenLabs with your own key. Lines are cached, so a line spoken before plays at once without spending credits. **EDGEwave: Voices for REDnode…** installs it in the game and names your voices; it is also its own download on each GitHub release and on Nexus Mods ([how](https://edgemodders.github.io/EDGEwave/rednode-voice.html)).
- Sound events for quests: other tools search the game's own list of sound events (every event in 2.31 has its name), hear one, and make a sound into a new event a quest can post, as a REDmod custom sound ([#7](https://github.com/Edgemodders/EDGEwave/issues/7), [how](https://edgemodders.github.io/EDGEwave/api.html#sound-events)).
- Other tools' sound pickers (EDGEwave's `soundEvents`, the MCP server's `sound_events` with `project`) list the project's own sounds first, so EDGEquest offers them without typing a name ([how](https://edgemodders.github.io/EDGEwave/api.html#sound-events)).
- Music cues, and events with no recordings, play in the running game through REDnode 0.43 or later, with the game's own mix: from other tools' pickers (`playEvent`), and from Game Assets with right-click > **Play in the Game** for any event. Stop Sound stops them ([REDnode #17](https://github.com/Edgemodders/REDnode/issues/17), [how](https://edgemodders.github.io/EDGEwave/api.html#in-the-running-game)).
- Other tools' ▶ buttons play a sound at once, without opening EDGEwave's Hear tab: `playEvent` with `show: false` plays one of the event's recordings, and a second ▶ stops the first. **EDGEwave: Stop Sound** stops it. Windows only for now ([#8](https://github.com/Edgemodders/EDGEwave/issues/8), [how](https://edgemodders.github.io/EDGEwave/api.html#playing-with-no-tab)).
- An API for other EDGE extensions, and an MCP server for assistants such as Claude Code: voice a quest's lines, see which are voiced, list voices, search sound events, make a new event. **EDGEwave: Connect an Assistant (MCP)…** sets it up ([how](https://edgemodders.github.io/EDGEwave/api.html)).
- Add to Project: **As a REDnode sound**. A REDnode package plays the mix where its code calls `audio.play`, beside the game's sound, following the game's volume sliders. No REDmod and no `.wem`, so voice lines too. EDGEwave writes the WAV into a package's `sounds` folder and its `rednode-app.json`, or makes a new package, in the project or in the game folder, where REDnode plays it without a restart ([#2](https://github.com/Edgemodders/EDGEwave/issues/2), [how](https://edgemodders.github.io/EDGEwave/a3-game.html#as-a-rednode-sound)).

**Changed**

- Add to Project's other routes say what they do: **Replace a game event by name…** (was A REDmod custom sound for an event) and **In a REDnode package, for its code to play…** (was As a REDnode sound), now last.
- **Into the Game…** is now **Add to Project…**, as other EDGE tools name the same step. It works as before.
- The Sounds view's + is Create a Sound; Open Sound in EDGEwave… (a sound file from disk) is the folder button beside it.
- Remove takes the last track too, leaving an empty sound.
- Needs REDcode for Cyberpunk 2077 0.10.3 or later.
- Add to Project says how to hear the result: install the mod and restart the game, since a sound override hot-deployed into a running game crashes it, and REDmod deploys custom sounds at start. It offers **Pack and Install** beside **Pack** ([#4](https://github.com/Edgemodders/EDGEwave/issues/4)).

**Fixed**

- When a game sound cannot be heard, the message says why, with REDcode's own error, such as "No sound 746693166 in the game's sound effect index". It used to point to REDcode's output, which had nothing: the errors go to EDGEwave's output, where every one is still written.
- The Sounds view's **Project sounds** says how each came (a new sound, or a game event replaced or silenced) and also lists overrides of game sounds and sounds put in a REDnode package; a click opens their mix.
- Unsaved changes to a sound (such as a track added from Game Assets) were lost when the VS Code window reloaded, though the tab stayed marked unsaved. EDGEwave now puts them back, still unsaved until you save.
- When the ElevenLabs API key is missing or refused ("Invalid API key"), Generate Sound, Speak Line, Re-Voice and Voice Lines said so with no way to fix it there. They now show **Set ElevenLabs API Key…** and a link to where to make one, on the dialog's message line; the voices load again once it is set.
- Open Sound in EDGEwave… in REDcode's Project view shows on sound files only (`.wem`, `.wav`, `.ogg`, `.opus`, `.mp3`, `.flac`), not on every file such as an `.mlsetup` ([#6](https://github.com/Edgemodders/EDGEwave/issues/6)).

**Other**

- Each release now updates the [Nexus Mods page](https://www.nexusmods.com/cyberpunk2077/mods/35493) too: the extension as the main file, EDGEwave Voice for REDnode as an optional file, the changelog and the description.

## 0.1.0 (2026-10-20)

The first release, as a preview. Needs REDcode for Cyberpunk 2077 0.10.0 or later and VS Code 1.90 or later. Every part below passed its hand test, in the game where it applies ([Tests](https://edgemodders.github.io/EDGEwave/testing.html)).

**New**

- **Open a sound.** Open in EDGEwave from REDcode's sound browser or audio player, or Open Sound in EDGEwave… on a `.wav` or `.ogg` file. EDGEwave keeps a `.edgewave` document beside the sound in the project, with the edits and the mix, never the audio. The EDGEwave view lists the project's documents and the ones opened lately.
- **Edit** (A1): select, zoom, play and loop; Trim, Cut, Copy, Paste, Silence, Fade in and out with three curves, Apply gain, Normalize, Mono or Stereo. Each edit is listed and can be removed; undo and redo. Render WAV writes 16-bit WAV at the rate you pick.
- **Mix** (A2): tracks on one timeline, from game sound effects, game files by their path and sound files. A checkbox per lane puts a track in the mix; Only This Track and All Tracks in the lanes' menu. Drag a clip sideways to move it in time, a lane up or down to reorder it (or Move Up and Move Down). Level, Pan, Rate and Start per track. Effects per track and on the master: EQ, Low-pass, High-pass, Band-pass, Reverb, Distortion, Compressor; presets Radio, Holocall, PA speaker and Muffled through a wall. A splitter gives the lanes or the waveform more room.
- **Into the Game** (A3): override one sound effect by its hash (through REDcode's Import and REDbridge's `sound.importWavs`), or replace or silence an audio event, every variation, as a REDmod custom sound (`source/customSounds` and `info.json`, packed by REDcode with `redcode.pack.redmod`). The routes come from every game sound on a track, the tracks in the mix first; the last choice is marked. Verified in the game: an override, a REDmod replacement (48 kHz, 16-bit WAV) and a silence.
- **Voice tools** (V1), through ElevenLabs with your own key in VS Code's secret storage: Generate Sound, Speak Line (in an ElevenLabs voice or a game line's voice) and Re-Voice (by a description, or into one of your voices). Cloning a line's voice asks once first; clones are reused and listed for deletion. Translate is planned.
