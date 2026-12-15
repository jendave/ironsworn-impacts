import { describe, expect, it, vi } from "vitest";
import {
	compareValues,
	constructTriggerString,
	matchingTriggers,
	mergeDefaultTriggers,
	prepareTrigger,
	removeTrigger,
	triggerComparison,
	triggerMatches,
	upsertTrigger
} from "../src/module/lib/triggers.js";
import { planTriggers, triggersFromDefaults } from "../src/module/lib/defaults.js";
import { DEFAULT_TRIGGERS } from "./helpers.js";

const wounded = {
	id: "w1",
	triggerType: "simple",
	category: "debility",
	attribute: "wounded",
	property1: "",
	operator: "eq",
	value: "true",
	property2: ""
};

const inControl = {
	id: "p1",
	triggerType: "advanced",
	advancedName: "system.combatPosition = inControl",
	advancedActorProperty: "system.combatPosition",
	advancedOperator: "eq",
	advancedValue: "inControl"
};

const context = (update, extra = {}) => ({ update, entity: {}, hasPlayerOwner: true, entryPoint: "system", ...extra });

describe("constructTriggerString", () => {
	it("joins the simple trigger path without empty parts", () => {
		expect(constructTriggerString(wounded)).toBe("debility.wounded = true");
	});

	it("adds the filters", () => {
		expect(constructTriggerString({ ...wounded, pcOnly: true, notZero: true }))
			.toBe("debility.wounded = true (PCs Only) (Not 0)");
	});

	it("describes advanced triggers", () => {
		expect(constructTriggerString({ ...inControl, advancedOperator: "ne" })).toBe("system.combatPosition ≠ inControl");
	});

	it("returns nothing for unknown trigger types", () => {
		expect(constructTriggerString({ triggerType: "magic" })).toBe("");
	});
});

describe("triggerComparison", () => {
	it("prefixes simple triggers with the entry point", () => {
		expect(triggerComparison(wounded, "system")).toMatchObject({ path1: "system.debility.wounded", operator: "eq" });
	});

	it("uses the advanced actor property as-is, without changing the trigger", () => {
		const trigger = structuredClone(inControl);
		expect(triggerComparison(trigger, "system")).toEqual({
			path1: "system.combatPosition",
			path2: undefined,
			operator: "eq",
			value: "inControl"
		});
		expect(trigger).toEqual(inControl);
	});
});

describe("compareValues", () => {
	it.each([
		["eq", 3, 3, true], ["eq", 3, 4, false],
		["ne", 3, 4, true], ["lt", 2, 3, true], ["lteq", 3, 3, true],
		["gt", 4, 3, true], ["gteq", 3, 3, true], ["gteq", 2, 3, false],
		["bogus", 1, 1, false]
	])("%s %s %s → %s", (operator, a, b, expected) => {
		expect(compareValues(operator, a, b)).toBe(expected);
	});

	it("compares percentages of a second value", () => {
		expect(compareValues("lteq", 2, 50, 5, true)).toBe(true);
		expect(compareValues("lteq", 3, 50, 5, true)).toBe(false);
	});
});

describe("triggerMatches", () => {
	it("fires when the update sets the value", () => {
		expect(triggerMatches(wounded, context({ system: { debility: { wounded: true } } }))).toBe(true);
		expect(triggerMatches(wounded, context({ system: { debility: { wounded: false } } }))).toBe(false);
	});

	it("ignores updates that don't touch the property", () => {
		expect(triggerMatches(wounded, context({ system: { debility: { shaken: true } } }))).toBe(false);
		expect(triggerMatches(wounded, context({ name: "Kira" }))).toBe(false);
	});

	it("matches advanced triggers on the absolute path", () => {
		expect(triggerMatches(inControl, context({ system: { combatPosition: "inControl" } }))).toBe(true);
		expect(triggerMatches(inControl, context({ system: { combatPosition: "none" } }))).toBe(false);
	});

	it("respects PC-only, NPC-only and not-zero", () => {
		const update = { system: { debility: { wounded: true } } };
		expect(triggerMatches({ ...wounded, pcOnly: true }, context(update, { hasPlayerOwner: false }))).toBe(false);
		expect(triggerMatches({ ...wounded, npcOnly: true }, context(update, { hasPlayerOwner: true }))).toBe(false);
		const zero = { ...wounded, attribute: "health", operator: "lteq", value: "0", notZero: true };
		expect(triggerMatches(zero, context({ system: { debility: { health: 0 } } }))).toBe(false);
	});

	it("does not throw for triggers without a value", () => {
		expect(triggerMatches({ ...wounded, value: null }, context({ system: { debility: { wounded: true } } })))
			.toBe(false);
		expect(triggerMatches({ ...inControl, advancedValue: 5 }, context({ system: { combatPosition: 5 } })))
			.toBe(true);
	});
});

describe("matchingTriggers", () => {
	it("skips a trigger that throws and still evaluates the rest", () => {
		const broken = { get triggerType() { throw new Error("bad trigger"); } };
		const onError = vi.fn();
		const matched = matchingTriggers(
			[broken, wounded],
			context({ system: { debility: { wounded: true } } }),
			onError
		);
		expect(matched).toEqual([wounded]);
		expect(onError).toHaveBeenCalledWith(broken, expect.any(Error));
	});
});

describe("editing triggers", () => {
	const stored = [wounded, inControl];

	it("prepares imported triggers and rejects invalid or duplicate ones", () => {
		expect(prepareTrigger(wounded)).toMatchObject({ id: "w1", text: "debility.wounded = true" });
		expect(prepareTrigger({ ...inControl, advancedName: "" })).toBeNull();
		expect(prepareTrigger({ ...inControl, advancedName: undefined })).toBeNull();
		expect(prepareTrigger(wounded, stored)).toBeNull();
		expect(prepareTrigger(null)).toBeNull();
	});

	it("removes only the trigger with the id", () => {
		expect(removeTrigger(stored, "w1")).toEqual([inControl]);
		expect(stored).toHaveLength(2);
	});

	it("does not remove anything for an unknown id", () => {
		expect(removeTrigger(stored, "gone")).toBeNull();
	});

	it("updates an existing simple trigger instead of duplicating it", () => {
		const { triggers, trigger, isNew } = upsertTrigger(stored, "w1", { ...wounded, value: "false" }, () => "new");
		expect(isNew).toBe(false);
		expect(triggers).toHaveLength(2);
		expect(trigger).toMatchObject({ id: "w1", value: "false", text: "debility.wounded = false" });
		expect(stored[0].value).toBe("true");
	});

	it("adds a new trigger with a fresh id", () => {
		const { triggers, trigger, isNew } = upsertTrigger(stored, null, { ...wounded, attribute: "shaken" }, () => "n1");
		expect(isNew).toBe(true);
		expect(triggers).toHaveLength(3);
		expect(trigger).toMatchObject({ id: "n1", text: "debility.shaken = true" });
	});
});

describe("default triggers", () => {
	const defaults = triggersFromDefaults(DEFAULT_TRIGGERS);
	const custom = { ...wounded, id: "custom" };

	it("prepares every bundled trigger", () => {
		expect(defaults).toHaveLength(DEFAULT_TRIGGERS.triggers.length);
	});

	it("seeds a world that never had defaults", () => {
		expect(planTriggers({ stored: [], defaults, defaultsVersion: 2, seededVersion: null })).toEqual(defaults);
	});

	it("does not bring back triggers the GM deleted", () => {
		expect(planTriggers({ stored: [], defaults, defaultsVersion: 2, seededVersion: 2 })).toBeNull();
	});

	it("merges newer defaults and keeps custom triggers", () => {
		const changed = defaults.map((t, i) => (i === 0 ? { ...t, value: "old" } : t));
		const merged = planTriggers({ stored: [...changed, custom], defaults, defaultsVersion: 2, seededVersion: 1 });
		expect(merged).toHaveLength(defaults.length + 1);
		expect(merged[0]).toEqual(defaults[0]);
		expect(merged.at(-1)).toEqual(custom);
	});

	it("merges defaults into worlds seeded before defaults were versioned", () => {
		expect(planTriggers({ stored: [custom], defaults, defaultsVersion: 2, seededVersion: undefined }))
			.toEqual(mergeDefaultTriggers([custom], defaults));
	});
});
