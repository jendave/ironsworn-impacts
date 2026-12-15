#!/usr/bin/env node
/**
 * Refresh test/fixtures/ironsworn-model.json from a local checkout of the Ironsworn system (foundry-ironsworn).
 *
 * The fixture records the parts of the system's actor data model this module relies on, so the tests can check the
 * default condition map, triggers and macros without Foundry:
 *   - the system version the snapshot was taken from
 *   - the debility (impact) keys of character and starship actors
 *   - the character combat position choices
 *
 * Usage: node script/ironsworn-snapshot.mjs [path-to-foundry-ironsworn]   (default: ../foundry-ironsworn)
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const system = path.resolve(root, process.argv[2] ?? "../foundry-ironsworn");
const output = path.join(root, "test", "fixtures", "ironsworn-model.json");

/**
 * The body of the first `name: new ...SchemaField...({ ... })` or `name: new ...StringField({ ... })` in a file
 * @param {string} code The TypeScript source
 * @param {string} name The field name
 * @returns {string}
 */
function fieldBody(code, name) {
	const start = code.indexOf(`${name}: new `);
	if (start < 0) throw new Error(`Field "${name}" not found`);
	const open = code.indexOf("({", start);
	let depth = 0;
	for (let i = open + 1; i < code.length; i++) {
		if (code[i] === "{") depth++;
		if (code[i] === "}" && --depth === 0) return code.slice(open + 2, i);
	}
	throw new Error(`Field "${name}" is not closed`);
}

const impactKeys = (body) => [...body.matchAll(/^\s*(\w+): new ImpactField\(/gm)].map((m) => m[1]);

async function main() {
	const subtypes = path.join(system, "src", "module", "actor", "subtypes");
	const character = await readFile(path.join(subtypes, "character.ts"), "utf8");
	const starship = await readFile(path.join(subtypes, "starship.ts"), "utf8");
	const manifest = JSON.parse(await readFile(path.join(system, "system", "system.json"), "utf8"));

	const choices = fieldBody(character, "combatPosition");
	const combatPositions = [...choices.slice(choices.indexOf("choices:")).matchAll(/^\s*(\w+): '/gm)].map((m) => m[1]);

	const snapshot = {
		system: manifest.version,
		debility: {
			character: impactKeys(fieldBody(character, "debility")),
			starship: impactKeys(fieldBody(starship, "debility"))
		},
		combatPositions
	};
	await writeFile(output, `${JSON.stringify(snapshot, null, "\t")}\n`);
	console.log(`Wrote ${path.relative(root, output)} from foundry-ironsworn ${manifest.version}`);
}

main().catch((error) => {
	console.error(error.message);
	process.exit(1);
});
