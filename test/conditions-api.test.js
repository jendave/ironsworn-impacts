/**
 * Runs EnhancedConditions and Triggler against small stand-ins for Foundry's globals.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MAP, DEFAULT_TRIGGERS } from "./helpers.js";

class FakeEffect {
	constructor(data, parent) {
		this.id = data._id ?? `e-${Math.random().toString(36).slice(2, 8)}`;
		this.flags = data.flags ?? {};
		this.statuses = new Set(data.statuses ?? []);
		this.parent = parent;
	}

	getFlag(scope, key) {
		return this.flags?.[scope]?.[key];
	}
}

class FakeActor {
	constructor(name, { hasPlayerOwner = true } = {}) {
		this.id = name;
		this.name = name;
		this.hasPlayerOwner = hasPlayerOwner;
		this.system = { debility: {}, combatPosition: "none" };
		this._effects = [];
		this.updates = [];
	}

	get effects() {
		return { contents: [...this._effects], size: this._effects.length };
	}

	async createEmbeddedDocuments(type, data) {
		const created = data.map((d) => new FakeEffect(d, this));
		this._effects.push(...created);
		return created;
	}

	async updateEmbeddedDocuments(type, data) {
		this.updates.push(...data);
	}

	async deleteEmbeddedDocuments(type, ids) {
		this._effects = this._effects.filter((e) => !ids.includes(e.id));
	}

	getActiveTokens() {
		return [];
	}
}

let settings;

function installGlobals() {
	settings = new Map([
		["ironsworn-impacts.activeConditionMap", structuredClone(DEFAULT_MAP.map)],
		["ironsworn-impacts.removeDefaultEffects", true],
		["ironsworn-impacts.storedTriggers", structuredClone(DEFAULT_TRIGGERS.triggers)]
	]);
	vi.stubGlobal("Actor", FakeActor);
	vi.stubGlobal("ActiveEffect", FakeEffect);
	vi.stubGlobal("TokenDocument", class {});
	vi.stubGlobal("foundry", {
		canvas: { placeables: { Token: class {} } },
		utils: { deepClone: (v) => structuredClone(v), Collection: Map }
	});
	vi.stubGlobal("CONST", {});
	vi.stubGlobal("canvas", { tokens: { controlled: [] } });
	vi.stubGlobal("ui", { notifications: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } });
	vi.stubGlobal("game", {
		settings: { get: (scope, key) => settings.get(`${scope}.${key}`) },
		i18n: { localize: (key) => key },
		user: { character: null },
		release: { generation: 13 },
		system: { id: "foundry-ironsworn" },
		macros: { contents: [], get: () => null },
		combat: null,
		ironswornImpacts: { CoreStatusEffects: [] }
	});
	vi.spyOn(console, "log").mockImplementation(() => {});
}

describe("EnhancedConditions", () => {
	let EnhancedConditions;
	beforeEach(async () => {
		installGlobals();
		({ EnhancedConditions } = await import("../src/module/enhanced-conditions/enhanced-conditions.js"));
	});

	it("adds a condition once and tags its effect", async () => {
		const actor = new FakeActor("Kira");
		await EnhancedConditions.addCondition("Wounded", actor);
		await EnhancedConditions.addCondition("Wounded", actor);
		expect(actor._effects).toHaveLength(1);
		expect(actor._effects[0].getFlag("ironsworn-impacts", "conditionId")).toBe("wounded");
		expect(EnhancedConditions.hasCondition("Wounded", actor)).toBe(true);
	});

	it("replaces existing effects by _id when asked to (regression)", async () => {
		const actor = new FakeActor("Kira");
		await EnhancedConditions.addCondition("Wounded", actor);
		await EnhancedConditions.addCondition("Wounded", actor, { allowDuplicates: true, replaceExisting: true });
		expect(actor.updates).toHaveLength(1);
		expect(actor.updates[0]._id).toBe(actor._effects[0].id);
	});

	it("removes a condition from every entity, even when one lacks it (regression)", async () => {
		const a = new FakeActor("A");
		const b = new FakeActor("B");
		const c = new FakeActor("C");
		await EnhancedConditions.addCondition("Shaken", [a, c]);
		await EnhancedConditions.removeCondition("Shaken", [a, b, c], { warn: false });
		expect(a._effects).toHaveLength(0);
		expect(c._effects).toHaveLength(0);
	});

	it("reports unknown conditions and entities without throwing", async () => {
		await EnhancedConditions.addCondition("Nope", new FakeActor("A"));
		expect(ui.notifications.error).toHaveBeenCalled();
		await expect(EnhancedConditions.removeCondition("Shaken", [{ not: "an actor" }])).resolves.toBeUndefined();
		expect(EnhancedConditions.hasCondition("Shaken", [{}], { warn: false })).toBe(false);
	});

	it("runs a condition's macros with the actor that changed (regression)", async () => {
		const actor = new FakeActor("Kira");
		const execute = vi.fn();
		vi.stubGlobal("fromUuid", vi.fn(async () => ({ execute })));
		const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{
			flags: { "ironsworn-impacts": { conditionId: "wounded" } }
		}]);
		await EnhancedConditions._processActiveEffectChange(effect, "create");
		expect(fromUuid).toHaveBeenCalledWith(expect.stringContaining("Macro.2GbNeQtkPSToTWh2"));
		expect(execute).toHaveBeenCalledWith({ actor, impactActor: actor });
	});

	it("does nothing for effects that aren't conditions", async () => {
		const actor = new FakeActor("Kira");
		vi.stubGlobal("fromUuid", vi.fn());
		const [effect] = await actor.createEmbeddedDocuments("ActiveEffect", [{ statuses: ["dead"] }]);
		await EnhancedConditions._processActiveEffectChange(effect, "create");
		expect(fromUuid).not.toHaveBeenCalled();
	});

	it("marks every matching combatant defeated in one update (regression)", async () => {
		const tokens = [{ id: "t1" }, { id: "t2" }, { id: "t3" }];
		const updateEmbeddedDocuments = vi.fn();
		game.combat = {
			combatants: { contents: [{ id: "c1", tokenId: "t1", defeated: false }, { id: "c3", tokenId: "t3", defeated: false }] },
			updateEmbeddedDocuments
		};
		const actor = new FakeActor("Kira");
		actor.getActiveTokens = () => tokens;
		await EnhancedConditions._toggleDefeated(actor, { markDefeated: true });
		expect(updateEmbeddedDocuments).toHaveBeenCalledWith("Combatant", [
			{ _id: "c1", defeated: true },
			{ _id: "c3", defeated: true }
		]);
	});
});

describe("Triggler", () => {
	let Triggler;
	beforeEach(async () => {
		installGlobals();
		({ Triggler } = await import("../src/module/triggler/triggler.js"));
	});

	it("applies the mapped condition when a debility is marked on the sheet", async () => {
		const actor = new FakeActor("Kira");
		await Triggler._processUpdate(actor, { system: { debility: { wounded: true } } }, "system");
		expect(actor._effects.map((e) => e.getFlag("ironsworn-impacts", "conditionId"))).toEqual(["wounded"]);

		await Triggler._processUpdate(actor, { system: { debility: { wounded: false } } }, "system");
		expect(actor._effects).toHaveLength(0);
	});

	it("switches combat positions", async () => {
		const actor = new FakeActor("Kira");
		await Triggler._processUpdate(actor, { system: { combatPosition: "inControl" } }, "system");
		const ids = () => actor._effects.map((e) => e.getFlag("ironsworn-impacts", "conditionId"));
		expect(ids()).toEqual(["incontrol"]);
		await Triggler._processUpdate(actor, { system: { combatPosition: "inABadSpot" } }, "system");
		expect(ids()).toEqual(["inabaddspot"]);
	});

	it("keeps evaluating after a malformed stored trigger (regression)", async () => {
		settings.set("ironsworn-impacts.storedTriggers", [
			{ id: "bad", triggerType: "simple", category: "debility", attribute: "wounded", operator: "eq", value: null },
			...DEFAULT_TRIGGERS.triggers
		]);
		const actor = new FakeActor("Kira");
		await Triggler._processUpdate(actor, { system: { debility: { shaken: true } } }, "system");
		expect(actor._effects.map((e) => e.getFlag("ironsworn-impacts", "conditionId"))).toEqual(["shaken"]);
	});

	it("imports triggers, skipping duplicates and warning about other systems", () => {
		const imported = Triggler.triggersFromJson(
			{ system: "dnd5e", triggers: [DEFAULT_TRIGGERS.triggers[0], DEFAULT_TRIGGERS.triggers[0]] }
		);
		expect(imported).toHaveLength(1);
		expect(ui.notifications.warn).toHaveBeenCalled();
	});
});
