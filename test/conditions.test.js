import { describe, expect, it } from "vitest";
import {
	REQUIRED_CORE_EFFECTS,
	conditionNamesByImg,
	filterByName,
	mapFromFormData,
	mergeStatusEffects,
	prepareMap,
	selectActiveMap,
	sortByName,
	toStatusEffects,
	updateCondition
} from "../src/module/lib/conditions.js";

const map = [
	{ id: "wounded", name: "Wounded", img: "modules/ironsworn-impacts/assets/bleeding-wound.svg",
		macros: [{ id: "m1", type: "apply" }], applyTrigger: "t1", options: { overlay: false } },
	{ id: "shaken", name: "Shaken", img: "modules/ironsworn-impacts/assets/despair.svg", options: {} },
	{ id: "cursed", name: "Cursed", img: "modules/ironsworn-impacts/assets/cursed-star.svg", options: { overlay: true } }
];

describe("prepareMap", () => {
	it("drops entries without a name or id and fills in options", () => {
		expect(prepareMap([{ id: "a", name: "A" }, { id: "b" }, { name: "C" }, null])).toEqual([
			{ id: "a", name: "A", options: {} }
		]);
		expect(prepareMap(undefined)).toEqual([]);
	});

	it("does not change the input", () => {
		const input = [{ id: "a", name: "A" }];
		prepareMap(input);
		expect(input[0].options).toBeUndefined();
	});
});

describe("toStatusEffects", () => {
	it("converts conditions to status effects tagged with their condition id", () => {
		const [effect] = toStatusEffects(map[2]);
		expect(effect).toMatchObject({
			id: "cursed",
			statuses: ["cursed"],
			name: "Cursed",
			img: map[2].img,
			changes: [],
			flags: { core: { overlay: true }, "ironsworn-impacts": { conditionId: "cursed" } }
		});
		expect(Object.getOwnPropertyDescriptor(effect, "icon")).toBeUndefined();
	});

	it("puts effect changes under system.changes for Foundry v14", () => {
		const changes = [{ key: "system.momentum.max", mode: 2, value: "-1" }];
		const [v13] = toStatusEffects({ ...map[0], activeEffect: { changes } });
		const [v14] = toStatusEffects({ ...map[0], activeEffect: { system: { changes } } }, { systemChanges: true });
		expect(v13.changes).toEqual(changes);
		expect(v14.system.changes).toEqual(changes);
		expect(v14.changes).toBeUndefined();
	});

	it("skips conditions without an id", () => {
		expect(toStatusEffects([{ name: "x" }])).toEqual([]);
	});
});

describe("mergeStatusEffects", () => {
	const core = [{ id: "dead", name: "Dead" }, { id: "blind", name: "Blind" }, { id: "wounded", name: "Core wound" }];
	const conditions = toStatusEffects(map);

	it("keeps the defeated status when replacing the core effects", () => {
		const merged = mergeStatusEffects(core, conditions, { removeDefaults: true });
		expect(merged.map((e) => e.id)).toEqual(["dead", "wounded", "shaken", "cursed"]);
		expect(REQUIRED_CORE_EFFECTS).toContain("dead");
	});

	it("lets conditions win over core effects with the same id", () => {
		const merged = mergeStatusEffects(core, conditions, { removeDefaults: false });
		expect(merged.map((e) => e.id)).toEqual(["dead", "blind", "wounded", "shaken", "cursed"]);
		expect(merged.find((e) => e.id === "wounded").name).toBe("Wounded");
	});

	it("never returns duplicate ids", () => {
		const merged = mergeStatusEffects(core, [...conditions, ...conditions], { removeDefaults: false });
		expect(new Set(merged.map((e) => e.id)).size).toBe(merged.length);
	});
});

describe("selectActiveMap", () => {
	const defaults = map;
	const custom = [{ id: "x", name: "X" }];

	it("always follows the default map in default mode, so updates reach existing worlds", () => {
		expect(selectActiveMap({ mapType: "default", storedMap: custom, defaultMap: defaults }))
			.toEqual({ map: defaults, mapType: "default" });
	});

	it("uses the defaults for a new world", () => {
		expect(selectActiveMap({ mapType: "", storedMap: [], defaultMap: defaults }))
			.toEqual({ map: defaults, mapType: "default" });
	});

	it("keeps custom and imported maps", () => {
		expect(selectActiveMap({ mapType: "custom", storedMap: custom, defaultMap: defaults }))
			.toEqual({ map: custom, mapType: "custom" });
		expect(selectActiveMap({ mapType: "other", storedMap: custom, defaultMap: defaults }).map).toBe(custom);
	});

	it("keeps the stored map when the defaults could not be loaded (regression)", () => {
		expect(selectActiveMap({ mapType: "default", storedMap: custom, defaultMap: [] }))
			.toEqual({ map: custom, mapType: "default" });
		expect(selectActiveMap({ mapType: "", storedMap: [], defaultMap: undefined }).map).toEqual([]);
	});

	it("falls back to the defaults when a custom map is empty", () => {
		expect(selectActiveMap({ mapType: "custom", storedMap: [], defaultMap: defaults }).mapType).toBe("default");
	});
});

describe("mapFromFormData", () => {
	it("builds rows from the numbered fields and keeps settings from other dialogs", () => {
		const form = {
			"id-0": "wounded", "condition-0": "Wounded!", "icon-path-0": "a.svg", "reference-item-0": "",
			"id-1": "shaken", "condition-1": "Shaken", "icon-path-1": "b.svg", "reference-item-1": "ref",
			"filter-list": "", "map-type": "custom"
		};
		const result = mapFromFormData(form, map);
		expect(result.map((c) => [c.id, c.name, c.img])).toEqual([["wounded", "Wounded!", "a.svg"], ["shaken", "Shaken", "b.svg"]]);
		expect(result[0]).toMatchObject({ macros: [{ id: "m1", type: "apply" }], applyTrigger: "t1" });
		expect(result[1].reference).toBe("ref");
	});

	it("orders rows by number, even past 9", () => {
		const form = {};
		for (let i = 11; i >= 0; i--) Object.assign(form, { [`id-${i}`]: `c${i}`, [`condition-${i}`]: `C${i}` });
		expect(mapFromFormData(form, []).map((c) => c.id)).toEqual(Array.from({ length: 12 }, (_, i) => `c${i}`));
	});

	it("pairs each row with its own id when the Lab is sorted (regression)", () => {
		// The Lab shows the map sorted descending; rows are numbered in that order and ids must follow it.
		const displayed = sortByName(map, "desc");
		const form = {};
		displayed.forEach((c, i) => Object.assign(form, { [`id-${i}`]: c.id, [`condition-${i}`]: c.name, [`icon-path-${i}`]: c.img }));
		for (const condition of mapFromFormData(form, map)) {
			const original = map.find((c) => c.id === condition.id);
			expect(condition.name).toBe(original.name);
			expect(condition.img).toBe(original.img);
			expect(condition.macros ?? null).toEqual(original.macros ?? null);
		}
	});
});

describe("sorting, filtering and lookups", () => {
	it("sorts without changing the original", () => {
		expect(sortByName(map).map((c) => c.name)).toEqual(["Cursed", "Shaken", "Wounded"]);
		expect(sortByName(map, "desc").map((c) => c.name)).toEqual(["Wounded", "Shaken", "Cursed"]);
		expect(map.map((c) => c.name)).toEqual(["Wounded", "Shaken", "Cursed"]);
	});

	it("hides conditions that don't match the filter", () => {
		expect(filterByName(map, "SHA").map((c) => c.hidden)).toEqual([true, false, true]);
		expect(filterByName(map, "").every((c) => !c.hidden)).toBe(true);
	});

	it("finds conditions by image path, from a URL path or a plain path", () => {
		expect(conditionNamesByImg(map, "/modules/ironsworn-impacts/assets/despair.svg")).toEqual(["Shaken"]);
		expect(conditionNamesByImg(map, "modules/ironsworn-impacts/assets/despair.svg")).toEqual(["Shaken"]);
		expect(conditionNamesByImg(map, "/prefix/modules/ironsworn-impacts/assets/cursed-star.svg")).toEqual(["Cursed"]);
		expect(conditionNamesByImg(map, "%E0%A4%A")).toEqual([]);
		expect(conditionNamesByImg(null, "x")).toEqual([]);
	});

	it("updates one condition without changing the others", () => {
		const updated = updateCondition(map, "shaken", { options: { overlay: true } });
		expect(updated[1].options).toEqual({ overlay: true });
		expect(updated[0]).toBe(map[0]);
		expect(map[1].options).toEqual({});
		expect(updateCondition(map, "missing", {})).toBeNull();
	});
});
