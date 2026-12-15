import { EnhancedConditions } from "../enhanced-conditions/enhanced-conditions.js";
import { OPERATORS, constructTriggerString, matchingTriggers, prepareTrigger } from "../lib/triggers.js";

/**
 * Evaluates the stored triggers against actor updates and applies or removes the mapped conditions
 */
export class Triggler {
	static OPERATORS = OPERATORS;

	/**
	 * Parse an imported triggers JSON file
	 * @param {object} json            The parsed file ({ system, triggers })
	 * @param {object[]} [existing]    Triggers already stored; imported triggers with the same id are skipped
	 * @returns {object[]}
	 */
	static triggersFromJson(json, existing = []) {
		if (json?.system && json.system !== game.system.id) {
			ui.notifications.warn(game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.MapMismatch"));
		}
		const triggers = [];
		for (const trigger of json?.triggers ?? []) {
			const prepared = prepareTrigger(trigger, [...existing, ...triggers]);
			if (prepared) triggers.push(prepared);
			else console.warn("Ironsworn Impacts | Skipped an invalid or duplicate trigger", trigger);
		}
		return triggers;
	}

	/**
	 * Build the display text of a trigger
	 * @param {object} parts The trigger data
	 * @returns {string}
	 */
	static _constructString(parts) {
		return constructTriggerString(parts);
	}

	/**
	 * Apply and remove the conditions mapped to a trigger, and run the macros linked to it
	 * @param {object} trigger The trigger
	 * @param {Actor} actor    The actor the update was for
	 */
	static async _executeTrigger(trigger, actor) {
		const conditionMap = game.settings.get("ironsworn-impacts", "activeConditionMap") ?? [];
		const applyNames = conditionMap.filter((m) => m.applyTrigger === trigger.id).map((c) => c.name);
		const removeNames = conditionMap.filter((m) => m.removeTrigger === trigger.id).map((c) => c.name);
		const macros = game.macros.contents.filter((m) => m.getFlag("ironsworn-impacts", "macroTrigger") === trigger.id);

		if (applyNames.length) await EnhancedConditions.addCondition(applyNames, actor, { warn: false });
		if (removeNames.length) await EnhancedConditions.removeCondition(removeNames, actor, { warn: false });

		const token = actor.token ?? actor.getActiveTokens?.(true, true)?.[0] ?? null;
		for (const macro of macros) await macro.execute({ actor, token, impactActor: actor });
	}

	/**
	 * Evaluate the stored triggers for an actor update
	 * @param {Actor} actor         The updated actor
	 * @param {object} update       The update data
	 * @param {string} entryPoint   The update data prefix the simple triggers start from, e.g. "system"
	 */
	static async _processUpdate(actor, update, entryPoint) {
		if (!actor || !update) return;
		const triggers = game.settings.get("ironsworn-impacts", "storedTriggers") ?? [];
		const matched = matchingTriggers(
			triggers,
			{ update, entity: actor, hasPlayerOwner: actor.hasPlayerOwner, entryPoint },
			(trigger, error) => console.warn(`Ironsworn Impacts | Trigger "${trigger?.text ?? trigger?.id}" failed`, error)
		);
		for (const trigger of matched) await Triggler._executeTrigger(trigger, actor);
	}
}
