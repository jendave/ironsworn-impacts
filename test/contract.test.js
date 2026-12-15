/**
 * Checks the bundled defaults, packs, translations and templates against each other and against a snapshot of the
 * Ironsworn system's data model (test/fixtures/ironsworn-model.json, refreshed with `npm run snapshot:ironsworn`).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { validate } from "../script/build.mjs";
import { triggerComparison } from "../src/module/lib/triggers.js";
import {
	DEFAULT_MAP,
	DEFAULT_TRIGGERS,
	MANIFEST,
	MODEL,
	flatten,
	listFiles,
	packDocuments,
	readJSON
} from "./helpers.js";

const packPath = (name) => MANIFEST.packs.find((p) => p.name === name).path.split("/").pop();
const uuidsOf = (packName, type) => new Set(packDocuments(packPath(packName))
	.filter((d) => d._key?.startsWith(`!${type.toLowerCase()}s!`) || d.type === undefined || d.command !== undefined
		|| d.pages !== undefined)
	.map((d) => `Compendium.${MANIFEST.id}.${packName}.${type}.${d._id}`));

describe("build validation", () => {
	it("finds no problems in the source", async () => {
		expect(await validate()).toEqual([]);
	});
});

describe("default condition map", () => {
	const triggerIds = new Set(DEFAULT_TRIGGERS.triggers.map((t) => t.id));
	const macroUuids = uuidsOf("ironswornimpactsmacros", "Macro");
	const entryUuids = uuidsOf("ironswornimpactsentries", "JournalEntry");

	it("targets the Ironsworn system and is versioned", () => {
		expect(DEFAULT_MAP.system).toBe("foundry-ironsworn");
		expect(DEFAULT_TRIGGERS.system).toBe("foundry-ironsworn");
		expect(Number.isInteger(DEFAULT_MAP.version)).toBe(true);
		expect(Number.isInteger(DEFAULT_TRIGGERS.version)).toBe(true);
	});

	it("has unique condition ids, and every condition has apply and remove triggers", () => {
		const ids = DEFAULT_MAP.map.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(DEFAULT_MAP.map.filter((c) => !c.applyTrigger || !c.removeTrigger).map((c) => c.id)).toEqual([]);
	});

	it("links only to triggers that exist", () => {
		const missing = DEFAULT_MAP.map.flatMap((c) => [c.applyTrigger, c.removeTrigger])
			.filter((id) => id && !triggerIds.has(id));
		expect(missing).toEqual([]);
	});

	it("links only to macros and journal entries in the module's packs", () => {
		const macros = DEFAULT_MAP.map.flatMap((c) => (c.macros ?? []).map((m) => m.id));
		expect(macros.filter((id) => !macroUuids.has(id))).toEqual([]);
		const references = DEFAULT_MAP.map.flatMap((c) => (c.reference ?? "").split(" ").filter(Boolean));
		expect(references.filter((uuid) => !entryUuids.has(uuid))).toEqual([]);
	});

	it("uses only options the module supports", () => {
		const options = new Set(DEFAULT_MAP.map.flatMap((c) => Object.keys(c.options ?? {})));
		expect([...options].sort()).toEqual(["markDefeated", "overlay", "removeOthers"]);
	});

	it("uses images that ship with the module", () => {
		const files = new Set(listFiles("src/assets").map((f) => `modules/${MANIFEST.id}/${f.replace(/^src\//, "")}`));
		expect(DEFAULT_MAP.map.filter((c) => c.img.startsWith("modules/") && !files.has(c.img)).map((c) => c.id))
			.toEqual([]);
	});
});

describe("default triggers", () => {
	it("compare real actor fields with valid values", () => {
		const debility = new Set(MODEL.debility.character);
		for (const trigger of DEFAULT_TRIGGERS.triggers) {
			const { path1, value } = triggerComparison(trigger, "system");
			const [, group, key] = path1.split(".");
			if (group === "debility") {
				expect(debility.has(key), trigger.text).toBe(true);
				expect(["true", "false"], trigger.text).toContain(String(value));
			} else {
				expect(path1, trigger.text).toBe("system.combatPosition");
				expect(MODEL.combatPositions, trigger.text).toContain(value);
			}
		}
	});

	it("have unique ids and up-to-date display text", () => {
		const ids = DEFAULT_TRIGGERS.triggers.map((t) => t.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const trigger of DEFAULT_TRIGGERS.triggers) expect(trigger.text, trigger.id).not.toMatch(/\.\s|<>/);
	});
});

describe("macro pack", () => {
	const macros = packDocuments(packPath("ironswornimpactsmacros")).filter((d) => d.command);

	it("sets only real debilities and combat positions", () => {
		for (const macro of macros) {
			const field = /const statusField = "(\w+)"/.exec(macro.command)?.[1];
			const position = /const positionDesired = "(\w+)"/.exec(macro.command)?.[1];
			if (field) expect(MODEL.debility.character, macro.name).toContain(field);
			else expect(MODEL.combatPositions, macro.name).toContain(position);
		}
	});

	it("act on the actor Ironsworn Impacts passes in (regression)", () => {
		for (const macro of macros) expect(macro.command, macro.name).toContain("scope.impactActor");
	});

	it("are script macros that parse", () => {
		const AsyncFunction = (async () => {}).constructor;
		for (const macro of macros) {
			expect(macro.type, macro.name).toBe("script");
			expect(() => new AsyncFunction("speaker", "actor", "token", "character", "scope", macro.command), macro.name)
				.not.toThrow();
		}
	});
});

describe("translations", () => {
	const keys = flatten(readJSON("src/lang/en.json"));
	const code = listFiles("src").filter((f) => /\.(js|hbs|html)$/.test(f))
		.map((f) => readFileSync(f, "utf8"))
		.join("\n");
	const used = new Set(code.match(/IRONSWORN_IMPACTS\.[\w.]*\w/g));
	const dynamicPrefixes = ["IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ConditionLab.SortAnchorTitle"];

	it("every key used exists", () => {
		expect([...used].filter((k) => !(k in keys) && !dynamicPrefixes.includes(k))).toEqual([]);
	});

	it("every dynamic key exists", () => {
		for (const suffix of ["asc", "desc", "unsorted"]) expect(keys).toHaveProperty([`${dynamicPrefixes[0]}.${suffix}`]);
	});

	it("every key is used", () => {
		const unused = Object.keys(keys).filter((k) => !used.has(k) && !dynamicPrefixes.some((p) => k.startsWith(p)));
		expect(unused).toEqual([]);
	});

	it("uses the module's own namespace, not Condition Lab & Triggler's", () => {
		expect(Object.keys(readJSON("src/lang/en.json"))).toEqual(["IRONSWORN_IMPACTS"]);
		expect(code).not.toMatch(/\bCLT\.|game\.clt\.|ui\.clt|cub-/);
	});
});

describe("manifest", () => {
	it("conflicts with Condition Lab & Triggler and requires libWrapper", () => {
		expect(MANIFEST.relationships.conflicts.map((r) => r.id)).toContain("condition-lab-triggler");
		expect(MANIFEST.relationships.requires.map((r) => r.id)).toContain("lib-wrapper");
	});

	it("supports the system version the snapshot was taken from", () => {
		const [system] = MANIFEST.relationships.systems;
		const toParts = (v) => v.split(".").map(Number);
		const [a, b, c = 0] = toParts(system.compatibility.minimum);
		const [x, y, z = 0] = toParts(MODEL.system);
		expect(x * 1e6 + y * 1e3 + z).toBeGreaterThanOrEqual(a * 1e6 + b * 1e3 + c);
	});
});
