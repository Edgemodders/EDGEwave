<p align="center">
  <img src="docs/assets/brand/banner.png" alt="EDGEwave: edit, mix and re-voice Cyberpunk 2077's sounds, and put them into your mod, inside the editor. A sound studio that builds on REDcode and reads the game with REDbridge." width="100%">
</p>

<p align="center">
  <a href="https://edgemodders.github.io/EDGEwave/"><img src="docs/assets/brand/badges/docs.svg" alt="docs: read the docs"></a>
  <img src="docs/assets/brand/badges/status.svg" alt="status: 0.8.0 preview">
  <a href="https://github.com/Edgemodders/REDcode"><img src="docs/assets/brand/badges/redcode.svg" alt="builds on: REDcode"></a>
  <a href="https://github.com/Edgemodders/REDbridge"><img src="docs/assets/brand/badges/redbridge.svg" alt="reads with: REDbridge"></a>
  <a href="LICENSE"><img src="docs/assets/brand/badges/license.svg" alt="license: MIT"></a>
</p>

The sound studio for Cyberpunk 2077 modding, as a VS Code extension. Part of the EDGE platform, beside [REDcode](https://github.com/Edgemodders/REDcode).

**[Read the docs](https://edgemodders.github.io/EDGEwave/)** &middot; [Design](https://edgemodders.github.io/EDGEwave/design.html) &middot; [Changelog](CHANGELOG.md)

> [!NOTE]
> **Status: 0.8.0 preview released on 2027-01-02**, with A1 Edit, A2 Mix, A3 Into the game, V1 Voice tools, A4 Index, A5 objects and radios, Game Assets, the Desk, Project and Library views, Character Voices, EDGEwave Voice for REDnode, sound events, an API and MCP server, and Voice Lines for [EDGEquest](https://github.com/Edgemodders/EDGEquest). New in this release: Sound Search finds **weapons by the name you see in the game** (`object:"widow maker"`), lists a gun's sounds, and browses every thing and radio station (`object:*`, `radio:*`). New in 0.7.0: Sound Search finds **the sounds of the game's things** (`object:katana`, every event a weapon, vehicle or door plays) and **a radio station's tracks** (`radio:att_rock`), and an event's details say which things and stations play it; REDcode's **Open In...** on a game `.wem` offers Open in EDGEwave. New in 0.6.0: **Sound Search**, one tab over the game's voice lines and sound events (`speaker:judy`, `quest:q307`, `tag:melee`); Game Assets' **Search** finds voice lines by what they say and sound effects by name or tag; **Filter** on every view; and, once REDbridge reads the game's sound banks, which sounds each event plays. Voice Lines makes `.wem` files for the game through your own Wwise. The game's own audio goes to ElevenLabs only after you confirm that you have the right to send it. Open a sound from REDcode, edit it, mix it with other sounds and effects, and put it into your mod: override a sound effect, or replace or silence an event with REDmod. Generate Sound, Speak Line and Re-Voice through ElevenLabs, with your own key. Install it from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=edgemodders.edgewave) or [Open VSX](https://open-vsx.org/extension/edgemodders/edgewave) (0.5.0 there for now), which add REDcode with it, from the [GitHub release](https://github.com/Edgemodders/EDGEwave/releases/tag/v0.8.0), or from [Nexus Mods](https://www.nexusmods.com/cyberpunk2077/mods/35493) ([changelog](CHANGELOG.md)).

REDcode finds and plays a game sound; **Open in EDGEwave** takes it into the studio. There you will edit it, layer and mix it with effects, and put the result into the mod you are making in REDcode, to add or override a game sound. Through ElevenLabs, with your own key: **Generate Sound** from a prompt, **Speak Line** in a voice, and **Re-Voice** a line into another voice; **Translate** is planned. Later, EDGEwave will index all of the game's audio from your own install and search it: sound effects, voice-over with its subtitles, music and radio, with what plays each sound and why.

| Part of EDGE | Role for EDGEwave |
|---|---|
| [REDbridge](https://github.com/Edgemodders/REDbridge) | Reads the game's archives, sound banks and Opus packs, and converts audio |
| [REDcode](https://github.com/Edgemodders/REDcode) | Owns the mod project that sounds go into; finds and plays game sounds and opens them in EDGEwave |
| [REDnode](https://github.com/Edgemodders/REDnode) | Plays sounds in the running game: a REDnode package's own sounds (its Sound API, which **As a REDnode sound** writes for), and the game's own events |

EDGEwave's search is a clean-room implementation inspired by [Cyberpunk 2077 SoundDB](https://gitlab.com/cp2077-sounddb/frontend) by Zhincore: it uses none of SoundDB's code or data, only what its public documentation describes. See the design for the rule.

## Repository layout

| Path | Contents |
|---|---|
| `src/` | The extension |
| `webview/`, `media/` | The editor page, and its CSS |
| `test/` | Unit tests (`npm test`) |
| `docs/` | The documentation site |
| `nexus/` | The Nexus Mods page's source |
| `tools/smoke/` | The smoke test (`npm run smoke`) |
| `tools/vsix-test.mjs`, `tools/nexus-zip.mjs` | The packaged test and the Nexus zip, for a [release](https://edgemodders.github.io/EDGEwave/release.html) |
| `tools/brand/` | Makes the banner, social preview, icon and badges (`.\tools\brand\render.ps1`) |
| `README.marketplace.md` | The extension's page on the Marketplace and Open VSX (this README is the repo's) |

## Build

```powershell
npm install
npm run build
```

[Dev setup](https://edgemodders.github.io/EDGEwave/dev-setup.html) has the details.

## License

MIT. EDGEwave never contains game files or data extracted from the game.
