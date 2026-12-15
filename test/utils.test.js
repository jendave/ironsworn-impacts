import { describe, expect, it } from "vitest";
import { coerceType, createUniqueId, getPath, hasPath, toCamelCase } from "../src/module/lib/utils.js";
import { EFFECT_SIZES, effectLayout, effectPosition } from "../src/module/lib/effect-layout.js";

describe("paths", () => {
	const data = { system: { debility: { wounded: false, shaken: true }, combatPosition: "" } };

	it("reads nested values", () => {
		expect(getPath(data, "system.debility.wounded")).toBe(false);
		expect(getPath(data, "system.combatPosition")).toBe("");
		expect(getPath(data, "system.missing.value")).toBeUndefined();
		expect(getPath(null, "a")).toBeUndefined();
		expect(getPath(data, "")).toBeUndefined();
	});

	it("detects present values, including falsy ones", () => {
		expect(hasPath(data, "system.debility.wounded")).toBe(true);
		expect(hasPath(data, "system.combatPosition")).toBe(true);
		expect(hasPath(data, "system.debility.cursed")).toBe(false);
		expect(hasPath(data, "system.combatPosition.length")).toBe(false);
		expect(hasPath(undefined, "a")).toBe(false);
	});
});

describe("coerceType", () => {
	it("coerces to the exemplar's type", () => {
		expect(coerceType("5", "number")).toBe(5);
		expect(coerceType(5, "string")).toBe("5");
		expect(coerceType("TRUE", "boolean")).toBe(true);
		expect(coerceType("false", "boolean")).toBe(false);
		expect(coerceType("maybe", "boolean")).toBe("maybe");
		expect(coerceType("x", "object")).toBe("x");
	});

	it("leaves null and undefined alone", () => {
		expect(coerceType(null, "string")).toBeNull();
		expect(coerceType(undefined, "boolean")).toBeUndefined();
	});
});

describe("ids and names", () => {
	it("creates ids that are not in use", () => {
		const ids = ["a", "b"];
		const candidates = ["a", "b", "c"];
		expect(createUniqueId(ids, () => candidates.shift())).toBe("c");
	});

	it("gives up after the given number of attempts", () => {
		expect(() => createUniqueId(["a"], () => "a", 3)).toThrow(/unique id/);
	});

	it("converts to camelCase", () => {
		expect(toCamelCase("remove-others")).toBe("removeOthers");
		expect(toCamelCase("mark-defeated", "-")).toBe("markDefeated");
		expect(toCamelCase("overlay")).toBe("overlay");
		expect(toCamelCase(undefined)).toBe("");
	});
});

describe("effect layout", () => {
	it("sizes icons by the effect size setting, matching core's 20px icons at scale 1", () => {
		expect(effectLayout("small", 1, 1)).toEqual({ size: 20, rows: 5 });
		expect(effectLayout("medium", 1, 1)).toEqual({ size: 25, rows: 4 });
		expect(effectLayout("xLarge", 1, 2)).toEqual({ size: 50, rows: 4 });
	});

	it("scales once with the grid (uiScale already includes the grid size) (regression)", () => {
		// A 200px grid has uiScale 2: icons double, and five small icons still fit a 1x1 token (5 × 40 = 200).
		const { size, rows } = effectLayout("small", 2, 1);
		expect(size).toBe(40);
		expect(size * rows).toBe(200);
		expect(effectLayout("small", 0.5, 1).size).toBe(10);
	});

	it("falls back to small for an unknown setting, and to scale 1 for an invalid scale", () => {
		expect(effectLayout("huge", 1, 1)).toEqual(effectLayout("small", 1, 1));
		expect(effectLayout(undefined, 1, 1)).toEqual(effectLayout("small", 1, 1));
		expect(effectLayout("small", undefined, 1).size).toBe(20);
		expect(effectLayout("small", 0, 1).size).toBe(20);
	});

	it("always has at least one row", () => {
		expect(effectLayout("small", 1, 0.1).rows).toBe(1);
	});

	it("fills columns top to bottom", () => {
		expect(effectPosition(0, 20, 3)).toEqual({ x: 0, y: 0 });
		expect(effectPosition(2, 20, 3)).toEqual({ x: 0, y: 40 });
		expect(effectPosition(3, 20, 3)).toEqual({ x: 20, y: 0 });
	});

	it("has the four sizes the setting offers", () => {
		expect(Object.keys(EFFECT_SIZES)).toEqual(["small", "medium", "large", "xLarge"]);
	});
});
