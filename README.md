# Ironsworn Impacts

![GitHub all releases](https://img.shields.io/github/downloads/jendave/ironsworn-impacts/total)
[![Latest Version](https://img.shields.io/github/v/release/jendave/ironsworn-impacts?display_name=tag&sort=semver&label=Latest%20Version)](https://github.com/jendave/ironsworn-impacts/releases/latest)
![Foundry Version](https://img.shields.io/endpoint?url=https://foundryshields.com/version?url=https%3A%2F%2Fraw.githubusercontent.com%2Fjendave%2Fironsworn-impacts%2Fmain%2Fsrc%2Fmodule.json)
[![License](https://img.shields.io/github/license/jendave/ironsworn-impacts)](LICENSE)

## About

* The `Ironsworn Impacts` FoundryVTT module enables [Ironsworn and Ironsworn: Starforged](https://tomkinpress.com/) impacts and combat positions to be displayed on the character's token.
* The `Ironsworn Impacts` module is compatible with [Token Action HUD Ironsworn](https://foundryvtt.com/packages/token-action-hud-ironsworn).
  * Impacts and combat positions will be displayed in the HUD itself.

## Features

### Impacts and Triggers

![Screenshot](https://github.com/jendave/ironsworn-impacts/blob/main/docs/impacts-screenshot.jpg?raw=true)

* The `Ironsworn Impacts` module enables [Ironsworn and Ironsworn: Starforged](https://tomkinpress.com/) impacts and combat positions to be displayed on the character's token.
* Impacts and Combat Positions only are displayed on the Status Effects palette by default.
* Impacts and Combat Positions can be applied automatically via a set of triggers.
* Run a macro when they are applied/removed.
* Create your own impacts and link them to Journal entries with further info.
* The `Ironsworn Impacts` module is compatible with [Token Action HUD Ironsworn](https://foundryvtt.com/packages/token-action-hud-ironsworn). Impacts and combat positions will be displayed in the HUD itself.

## Usage

* **Mark an impact or set a combat position on the character sheet.** A trigger adds the matching status icon to the character's tokens. Clearing it removes the icon.
* **Toggle an impact from the token's Status Effects palette.** The impact is marked or cleared on the character sheet too. Players can do this for their own characters; a GM must be logged in.
* **Run the compendium macros** (`Ironsworn Impacts Macros`) from the hotbar to apply or remove an impact or combat position on the selected tokens.
* The `Ironsworn Impacts Entries` compendium describes each impact. Each status icon links to its entry in the Condition Lab.

### Condition Lab and Triggers (GM)

* Open the **Condition Lab** with the `Ironsworn Impacts` button in `Configure Settings` → `Ironsworn Impacts`, or with a keybinding (`Configure Controls`). Change icons, names, journal references, effects, options and macros, or add your own impacts.
  * The **System - Default** map always follows the module's defaults, so it picks up updates in new versions. Changing a condition switches the map to **System - Custom**, which is kept as you saved it.
  * `Restore Defaults` goes back to the module's map.
* Open the **Impact Triggers** editor with the `Impact Triggers` button on the same settings page, or with a keybinding, to change when impacts are applied. Simple triggers watch an actor field, for example `debility.wounded = true`. Advanced triggers take any actor property path.
* Both the Condition Lab and the triggers can be exported to and imported from JSON.

### Settings

| Setting | What it does |
| --- | --- |
| Remove Default Status Effects | Shows only impacts and combat positions in the Status Effects palette. Foundry's "Defeated" status is always kept, for the combat tracker. |
| Token Effect Icon Size | The size of status icons on tokens (per user). Hidden when another module that resizes token effects is active. |

### Macro API

`game.ironswornImpacts` (also available as `game.clt`, for macros written for Condition Lab & Triggler):

```js
game.ironswornImpacts.addCondition("Wounded", game.actors.getName("Kira"));
game.ironswornImpacts.removeCondition("Wounded");          // the selected tokens
game.ironswornImpacts.hasCondition(["Shaken", "Wounded"]);
game.ironswornImpacts.getConditions();
```

## Compatibility

| Requirement | Version |
| --- | --- |
| Foundry VTT | 13 – 14 |
| [Ironsworn & Starforged Game System](https://foundryvtt.com/packages/foundry-ironsworn) | 1.28.5 and higher (verified with 1.28) |
| [libWrapper](https://foundryvtt.com/packages/lib-wrapper) | Required |

`Ironsworn Impacts` replaces [Condition Lab & Triggler](https://foundryvtt.com/packages/condition-lab-triggler) for Ironsworn games. The two modules can't be enabled together.

### Dependencies

* [libWrapper](https://foundryvtt.com/packages/lib-wrapper).

## Support

For questions, feature requests or bug reports, please open an [issue](https://github.com/jendave/ironsworn-impacts/issues).

[Pull requests](https://github.com/jendave/ironsworn-impacts/pulls) are welcome. Please include a reason for the request or create an issue before starting one. See [CONTRIBUTING.md](CONTRIBUTING.md) for the development setup.

## Contact

* [Ironsworn/Starforged Discord Server - FoundryVTT Channel](https://discord.com/channels/437120373436186625/867434336201605160) (jendave)
* [FoundryVTT Discord Server - Module Discussion Channel](https://discord.com/channels/170995199584108546/513918036919713802) (jendave)
* [VOID Affiliate Network Discord Server - Game Hacks Channel](https://discord.com/channels/1222986351272787990/1222986351792619687) (jendave)
* [GitHub Repository](https://github.com/jendave/ironsworn-impacts)
* [Itch.io](https://jendave.itch.io/)

## Credits

Module by David Hudson and licensed for use under the [GNU GPL license v3](https://opensource.org/license/gpl-3-0).

This project is a fork of [Condition Lab & Triggler](https://foundryvtt.com/packages/condition-lab-triggler) and [Combat Utility Belt](https://foundryvtt.com/packages/combat-utility-belt).

## Resources

Many great Ironsworn and Starforged Resources can be found at the links below.

* [Awesome Ironsworn](https://github.com/Billiam/awesome-ironsworn)
* [Starforged 2022 Jam](https://itch.io/jam/starforged-2022-jam)
* [Starforged 2023 Jam](https://itch.io/jam/starforged-2023-jam)
* [Starforged: Ancient Connections Jam](https://itch.io/jam/starforged-ancient-connections/entries)
* [Ironsworn Jam 1](https://itch.io/jam/ironsworn-jam-1/entries)
* [Coalitions of Ironsworn and Starforged Jam](https://itch.io/jam/coalitions-of-ironsworn-and-starforged)
* [Elsewhere](https://itch.io/jam/ironsworn-elsewhere/entries)

## Acknowledgements

Created for the incredible [Ironsworn and Ironsworn: Starforged](https://tomkinpress.com/) family of games.

Many thanks to Ben Straub for his fantastic [Ironsworn & Starforged Game System](https://foundryvtt.com/packages/foundry-ironsworn).

Many thanks to graygeist (Discord) for the idea of using the [Condition Lab & Triggler](https://foundryvtt.com/packages/condition-lab-triggler) module for the Impact and Combat Position token conditions.

## FoundryVTT Modules and Other Resources

Please check out my other modules and resources for Ironsworn, Ironsworn: Starforged and other systems.

### [FoundryVTT](https://foundryvtt.com/community/david-hudson/packages) Modules

* [Starforged Custom Compendiums](https://foundryvtt.com/packages/starforged-custom-oracles)
* [Starsmith Compendiums for Ironsworn: Starforged](https://foundryvtt.com/packages/starsmith-expanded-oracles)
* [Ironsmith Expanded Oracles for Ironsworn](https://foundryvtt.com/packages/ironsmith-expanded-oracles)
* [Augmented Reality Cyberpunk City Kit](https://foundryvtt.com/packages/augmented-reality-foundry)
* [Token Note Hover](https://github.com/jendave/token-note-hover)
* [Token Action HUD Ironsworn](https://foundryvtt.com/packages/token-action-hud-ironsworn)
* [VOID 1680 AM for FoundryVTT](https://foundryvtt.com/packages/void-1680-am)
* [Ancient Wonders](https://foundryvtt.com/packages/ancient-wonders)
* [Starforged Adventures](https://foundryvtt.com/packages/rise-and-shining-star)
* [Roll Table Importer](https://foundryvtt.com/packages/roll-table-importer)
* [Ironsworn Impacts](https://foundryvtt.com/packages/ironsworn-impacts)

### [Itch.io](https://jendave.itch.io/) Resources

* [The City on the Breeze - Cyberpunk-inspired Oracle arrays](https://jendave.itch.io/the-city-on-the-breeze)
* [I'll Be Home for Life Day! - Star Wars Life Day Oracle](https://jendave.itch.io/ill-be-home-for-life-day)
* [Critical Success Oracles](https://jendave.itch.io/critical-success-oracles)
* [I Owe My Soul to the Company Planet Oracles](https://jendave.itch.io/i-owe-my-soul-to-the-company-planet)
* [Creature Rank Generator](https://jendave.itch.io/creature-rank-generator)
