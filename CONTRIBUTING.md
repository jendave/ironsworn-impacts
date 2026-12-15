# Contributing

## Setup

Requires Node 22 or newer.

```sh
npm install          # also installs the husky pre-commit hook (lint-staged runs ESLint on staged files)
npm run check        # lint + tests + build, the same as CI
```

| Script | Purpose |
| --- | --- |
| `npm run build` | Validate and stage the code into `dist/`, then compile the compendium packs into `dist/packs/` |
| `npm run build:code` / `npm run build:watch` | Only the code step, once or on every change under `src/` |
| `npm run pack` / `npm run unpack` | Compile `json-packs/` into `dist/packs/`, or extract `dist/packs/` back into `json-packs/` |
| `npm test` / `npm run test:watch` | Run the Vitest suite |
| `npm run lint` / `npm run lint:fix` | ESLint |
| `npm run snapshot:ironsworn` | Refresh `test/fixtures/ironsworn-model.json` from a `../foundry-ironsworn` checkout |

There is no bundler. Foundry loads the native ES modules in `src/module/` directly. The build fails if:

- `module.json` references a missing file or pack source
- a relationship's `compatibility` is not an object
- a relative import doesn't resolve
- a JSON file is invalid
- a template's root element is a `<form>`

For local testing, symlink `dist/` into your Foundry `Data/modules/ironsworn-impacts` folder. Foundry keeps the compendium packs open while a world is running. Return to the setup screen before running `npm run build`, or the pack step stops with a lock error.

## Layout

```text
src/
  module.json
  module/
    ironsworn-impacts.js          Hooks: settings, API, keybindings, startup defaults, effect and actor hooks
    settings.js                   Setting registration
    sidekick.js                   Helpers that need Foundry (ids, JSON fetch, templates)
    lib/                          Pure logic, tested without Foundry
      conditions.js               Condition maps, status effects, Condition Lab form handling
      triggers.js                 Trigger text, matching and editing
      defaults.js                 How bundled defaults reach a world
      effect-layout.js            Token effect icon layout
      utils.js
    enhanced-conditions/          EnhancedConditions API, Condition Lab and its config dialogs
    triggler/                     Trigger evaluation and the Impact Triggers editor
  config/
    foundry-ironsworn-impacts.json    Default condition map (versioned)
    foundry-ironsworn-triggers.json   Default triggers (versioned)
  templates/  lang/  styles/  assets/
json-packs/                       Compendium sources (journal entries and macros)
test/                             Vitest suites; fixtures/ironsworn-model.json snapshots the system's actor model
```

## How impacts flow

1. **Sheet to token.** A user marks a debility or sets a combat position, so `updateActor` fires on that user's client. The Triggler matches the stored triggers and adds or removes the condition's effect.
2. **Token to sheet.** An effect is created or deleted, from the Status Effects palette or by a trigger. The active GM's client runs the condition's options and its apply or remove macro, passing the actor as `scope.impactActor`. The bundled macros then set the debility or position on that actor, and skip it when the value is already set.

## Conventions

- Only the active GM writes world settings or runs condition macros. Use `game.users.activeGM?.isSelf`.
- Apps render into their own `<form>` (`tag: "form"`). Templates must have a `<div>` root, or the form submits nothing.
- Translation keys live under `IRONSWORN_IMPACTS`. The contract tests fail on keys that are missing or unused.
- After changing the default map or triggers in `src/config/`, increase that file's `version`, so existing worlds pick up the change.

## After an Ironsworn system update

1. Pull `foundry-ironsworn` next to this repository and run `npm run snapshot:ironsworn`.
2. Run `npm test`. The contract tests report default triggers or macros that use a debility or combat position the system no longer has.
