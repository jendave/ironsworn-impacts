# Changelog

[Ironsworn Impacts](https://foundryvtt.com/packages/ironsworn-impacts)

## [2.0.1](https://github.com/jendave/ironsworn-impacts/releases/tag/2.0.0) (2026-12-17)

* Removed the exporting user's id from the ownership and last-modified fields of every compendium entry. The build now rejects them.

## [2.0.0](https://github.com/jendave/ironsworn-impacts/releases/tag/2.0.0) (2026-12-14)

* **Breaking:** the macro API is now `game.ironswornImpacts`. `game.clt` still works for existing macros.
* **Breaking:** cannot be enabled together with [Condition Lab & Triggler](https://foundryvtt.com/packages/condition-lab-triggler).
* Fixed saving in the Impact Triggers editor and in the Macro, Trigger and Option dialogs of the Condition Lab. They saved nothing (or wiped the condition's macros and options).
* Fixed saving triggers for a condition deleting its macros.
* Fixed toggling an impact from the token's Status Effects palette not updating the character sheet when a player did it.
* Fixed the impact macros changing the selected token instead of the actor whose impact changed.
* Fixed Condition Lab changes being lost on reload when the map type was "System - Default". Changing a condition now switches the map to "System - Custom".
* Fixed saving the Condition Lab while sorted attaching triggers, macros and icons to the wrong conditions, and removing the wrong row.
* Fixed choosing a condition icon in the Condition Lab.
* Fixed "Toggle Defeated" in the combat tracker failing when "Remove Default Status Effects" is on.
* Fixed editing a trigger creating a duplicate, deleting a trigger sometimes deleting a different one, and one bad trigger stopping all the others.
* Fixed players' clients trying to change world settings on load.
* Fixed condition names in combat tracker tooltips.
* Fixed condition icons staying hidden on unlinked tokens in Foundry v14.
* Fixed status effect changes set in the Condition Lab being dropped in Foundry v14.
* Default impacts and triggers now update in existing worlds when the module updates. Triggers you add are kept, and deleted ones no longer come back on reload.
  * On the first load after upgrading, the default triggers are restored once: default triggers you deleted come back and edits to them are replaced. Your own triggers are not touched.
* The token effect size option no longer breaks token rendering when another module also changes token effects.
* Development: replaced Gulp and Rollup with a validating build script, moved to ESLint 10 and husky 9, and added a Vitest suite and a CI workflow. Releases run the lint and tests before packaging.

## [1.1.1](https://github.com/jendave/ironsworn-impacts/blob/main/CHANGELOG.md) (2026-07-04)

* Cleanup build files.

## [1.1.0](https://github.com/jendave/ironsworn-impacts/blob/main/CHANGELOG.md) (2026-07-04)

* Revamp compendiums and put entries into JSON files.
* Revamp build process to create compendiums from JSON instead of using LevelDB packs.

## [1.0.1](https://github.com/jendave/ironsworn-impacts/blob/main/CHANGELOG.md) (2026-05-02)

* Set [libWrapper](https://foundryvtt.com/packages/lib-wrapper) as a dependency rather than a shim.

## [1.0.0](https://github.com/jendave/ironsworn-impacts/blob/main/CHANGELOG.md) (2026-04-29)

* Initial release. The module was forked from [Condition Lab & Triggler](https://github.com/mclemente/fvtt-condition-lab-triggler) to provide system-specific support for Ironsworn and Starforged. Also, v13 support was updated and v14 support was added.
