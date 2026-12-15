import {
	conditionNamesByImg,
	mergeStatusEffects,
	prepareMap,
	toStatusEffects
} from "../lib/conditions.js";
import { Sidekick } from "../sidekick.js";

const MODULE_ID = "ironsworn-impacts";
const DEFAULT_MAP_PATH = "modules/ironsworn-impacts/config/foundry-ironsworn-impacts.json";

/**
 * Get the actor for an Actor, Token or TokenDocument
 * @param {Actor|Token|TokenDocument} entity The entity
 * @returns {Actor|null}
 */
function toActor(entity) {
	if (entity instanceof Actor) return entity;
	if (entity instanceof foundry.canvas.placeables.Token || entity instanceof TokenDocument) return entity.actor;
	return null;
}

/**
 * The entities to act on: the given ones, else the controlled tokens, else the user's character
 * @param {*} entities The entities passed to an API call
 * @returns {Array}
 */
function resolveEntities(entities) {
	if (!entities) {
		if (canvas?.tokens?.controlled.length) entities = canvas.tokens.controlled;
		else if (game.user.character) entities = game.user.character;
	}
	if (!entities) return [];
	return Array.isArray(entities) ? entities : [entities];
}

/**
 * Show an error notification (when warn is set) and log it
 * @param {boolean} warn    Whether to show a notification
 * @param {string} key      The translation key
 * @param {string} [detail] Extra text appended to the message
 */
function report(warn, key, detail = "") {
	const message = `${game.i18n.localize(key)}${detail ? ` ${detail}` : ""}`;
	if (warn) ui.notifications.error(message);
	console.log(`Ironsworn Impacts | ${message}`);
}

/**
 * Maps conditions (impacts and combat positions) to status effects, and applies them to actors
 */
export class EnhancedConditions {
	/* -------------------------------------------- */
	/*                    Workers                   */
	/* -------------------------------------------- */

	/**
	 * Run a condition's options and macros after its effect is created or deleted
	 * Called on one client only: the active GM's.
	 * @param {ActiveEffect} effect The effect
	 * @param {string} type         "create" or "delete"
	 */
	static async _processActiveEffectChange(effect, type = "create") {
		if (!(effect instanceof ActiveEffect)) return;
		const conditionId = effect.getFlag(MODULE_ID, "conditionId");
		if (!conditionId) return;

		const condition = EnhancedConditions.getConditionsMap().find((c) => c.id === conditionId);
		const actor = effect.parent instanceof Actor ? effect.parent : null;
		if (!condition || !actor) return;

		let macroType = null;
		if (type === "create") {
			macroType = "apply";
			if (condition.options?.removeOthers) {
				await EnhancedConditions._removeOtherConditions(actor, condition.id);
			}
			if (condition.options?.markDefeated) {
				await EnhancedConditions._toggleDefeated(actor, { markDefeated: true });
			}
		} else if (type === "delete") {
			macroType = "remove";
			if (condition.options?.markDefeated) {
				await EnhancedConditions._toggleDefeated(actor, { markDefeated: false });
			}
		}

		const macroIds = (condition.macros ?? []).filter((m) => m.type === macroType && m.id).map((m) => m.id);
		if (macroIds.length) await EnhancedConditions._processMacros(macroIds, actor);
	}

	/**
	 * Find the conditions with the given ids
	 * @param {string[]|string} effectIds One or more condition ids
	 * @returns {object[]|object|undefined} One condition, a list, or undefined when none match
	 */
	static lookupEntryMapping(effectIds) {
		const ids = Array.isArray(effectIds) ? effectIds : [effectIds];
		const entries = EnhancedConditions.getConditionsMap().filter((row) => ids.includes(row.id));
		if (!entries.length) return undefined;
		return entries.length > 1 ? entries : entries[0];
	}

	/**
	 * Mark the combatants of an actor's tokens as defeated (or not)
	 * @param {Actor|Token|Array} entities The entities
	 * @param {object} options
	 * @param {boolean} [options.markDefeated] The defeated state to set
	 */
	static async _toggleDefeated(entities, { markDefeated = true } = {}) {
		const combat = game.combat;
		if (!combat) return;

		const tokens = resolveEntities(entities).flatMap((e) => {
			if (e instanceof foundry.canvas.placeables.Token || e instanceof TokenDocument) return [e];
			if (e instanceof Actor) return e.getActiveTokens();
			return [];
		});

		const updates = [];
		for (const token of tokens) {
			for (const combatant of combat.combatants.contents) {
				if (combatant.tokenId === token.id && combatant.defeated !== markDefeated) {
					updates.push({ _id: combatant.id, defeated: markDefeated });
				}
			}
		}
		if (updates.length) await combat.updateEmbeddedDocuments("Combatant", updates);
	}

	/**
	 * Remove an actor's conditions other than the given one
	 * @param {Actor} entity       The actor
	 * @param {string} conditionId The condition to keep
	 */
	static async _removeOtherConditions(entity, conditionId) {
		const result = EnhancedConditions.getConditions(entity, { warn: false });
		const conditions = [result?.conditions ?? []].flat().filter(Boolean);
		const names = conditions.filter((c) => c.id !== conditionId).map((c) => c.name);
		if (names.length) await EnhancedConditions.removeCondition(names, entity, { warn: false });
	}

	/**
	 * Run macros for an actor
	 * The actor is passed as `actor` and as `scope.impactActor`, so the bundled macros know which actor changed.
	 * @param {string[]} macroIds World macro ids or compendium UUIDs
	 * @param {Actor} [actor]     The actor
	 */
	static async _processMacros(macroIds, actor = null) {
		const scope = actor ? { actor, impactActor: actor } : {};
		for (const macroId of macroIds) {
			const macro = macroId.startsWith("Compendium.") ? await fromUuid(macroId) : game.macros.get(macroId);
			if (!macro) {
				console.warn(`Ironsworn Impacts | Macro ${macroId} not found`);
				continue;
			}
			await macro.execute(scope);
		}
	}

	/* -------------------------------------------- */
	/*                    Helpers                   */
	/* -------------------------------------------- */

	/**
	 * Load the module's default condition map file
	 * @returns {Promise<object|null>} The parsed file ({ system, version, map }), or null
	 */
	static async _loadDefaultMapFile() {
		return Sidekick.fetchJson(DEFAULT_MAP_PATH);
	}

	/**
	 * The default condition maps, keyed by system id
	 * @returns {Promise<object>}
	 */
	static async _loadDefaultMaps() {
		const json = await EnhancedConditions._loadDefaultMapFile();
		return json?.map?.length ? { [json.system]: prepareMap(json.map) } : {};
	}

	/**
	 * Validate a condition map
	 * @param {object[]} conditionMap The map
	 * @returns {object[]}
	 */
	static _prepareMap(conditionMap) {
		return prepareMap(conditionMap);
	}

	/**
	 * The active conditions, plus the core status effects when they are kept
	 * @returns {object[]}
	 */
	static getConditionsMap() {
		const conditions = game.settings.get(MODULE_ID, "activeConditionMap") ?? [];
		if (game.settings.get(MODULE_ID, "removeDefaultEffects")) return conditions;
		return conditions.concat(game.ironswornImpacts?.CoreStatusEffects ?? []);
	}

	/**
	 * Find conditions by name
	 * @param {string[]|string} conditionName One or more names
	 * @returns {object[]|object|undefined}
	 */
	static _lookupConditionByName(conditionName) {
		if (!conditionName) return undefined;
		const names = Array.isArray(conditionName) ? conditionName : [conditionName];
		const conditions = EnhancedConditions.getConditionsMap().filter((c) => names.includes(c.name));
		if (!conditions.length) return undefined;
		return conditions.length > 1 ? conditions : conditions[0];
	}

	/**
	 * Replace CONFIG.statusEffects with the conditions (and the core effects that are kept)
	 * Mutates the existing list in place, the way Foundry v14's own (deprecated) CONFIG.statusEffects setter does.
	 * @param {object[]} [conditionMap] The map, or the stored active map
	 */
	static _updateStatusEffects(conditionMap) {
		const map = conditionMap ?? game.settings.get(MODULE_ID, "activeConditionMap") ?? [];
		const effects = mergeStatusEffects(
			game.ironswornImpacts?.CoreStatusEffects ?? [],
			EnhancedConditions._prepareStatusEffects(map),
			{ removeDefaults: game.settings.get(MODULE_ID, "removeDefaultEffects") }
		);
		CONFIG.statusEffects.length = 0;
		for (const effect of effects) CONFIG.statusEffects.push(effect);
	}

	/**
	 * Convert conditions into status effect definitions
	 * @param {object[]|object} conditionMap One condition or a list
	 * @returns {object[]}
	 */
	static _prepareStatusEffects(conditionMap) {
		return toStatusEffects(conditionMap, { systemChanges: (game.release?.generation ?? 13) >= 14 });
	}

	/**
	 * Prepare status effect data for creation on an actor
	 * @param {object[]} effects The effect data
	 * @returns {object[]}
	 */
	static _prepareActiveEffects(effects) {
		return effects.map((effect) => {
			const prepared = foundry.utils.deepClone(effect);
			// v14: effects default to CONDITIONAL (shown only while temporary); show condition icons always.
			if (CONST.ACTIVE_EFFECT_SHOW_ICON !== undefined) prepared.showIcon = CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS;
			return prepared;
		});
	}

	/**
	 * Names of the conditions that use an image
	 * @param {string} icon The image path
	 * @returns {string[]}
	 */
	static getConditionsByIcon(icon) {
		return conditionNamesByImg(game.settings.get(MODULE_ID, "activeConditionMap"), icon);
	}

	/**
	 * Parse an imported condition map file
	 * @param {object} json The parsed file ({ system, map })
	 * @returns {object[]}
	 */
	static mapFromJson(json) {
		if (json?.system !== game.system.id) {
			ui.notifications.warn(game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.MapMismatch"));
		}
		return prepareMap(json?.map);
	}

	/**
	 * The default condition map for the current system
	 * @param {object} [defaultMaps] Default maps keyed by system id; the stored ones when omitted
	 * @returns {object[]}
	 */
	static getDefaultMap(defaultMaps = null) {
		const maps = defaultMaps instanceof Object ? defaultMaps : game.settings.get(MODULE_ID, "defaultConditionMaps");
		const map = maps?.[game.system.id] ?? [];
		return map.length ? map : prepareMap(foundry.utils.deepClone(game.ironswornImpacts?.CoreStatusEffects ?? []));
	}

	/* -------------------------------------------- */
	/*                      API                     */
	/* -------------------------------------------- */

	/**
	 * Apply conditions
	 * @deprecated Use {@link EnhancedConditions.addCondition}
	 * @param {...any} params See addCondition
	 * @returns {Promise<void>}
	 */
	static async applyCondition(...params) {
		return EnhancedConditions.addCondition(...params);
	}

	/**
	 * Add one or more conditions to Actors or Tokens
	 * @param {string[]|string} conditionName   The condition name or names
	 * @param {Actor|Token|Array} [entities] The entities; defaults to the controlled tokens or the user's character
	 * @param {object} [options]
	 * @param {boolean} [options.allowDuplicates] Add the condition even when it is already active
	 * @param {boolean} [options.replaceExisting] With allowDuplicates, replace the existing effect instead
	 * @param {boolean} [options.warn]            Show notifications for errors
	 * @example
	 * game.ironswornImpacts.addCondition("Wounded", game.actors.getName("Kira"));
	 */
	static async addCondition(conditionName, entities = null, {
		allowDuplicates = false,
		replaceExisting = false,
		warn = true
	} = {}) {
		const targets = resolveEntities(entities);
		if (!targets.length) return report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ApplyCondition.Failed.NoToken");

		const found = EnhancedConditions._lookupConditionByName(conditionName);
		if (!found) {
			return report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ApplyCondition.Failed.NoCondition", conditionName);
		}
		const conditions = [found].flat();
		const effects = EnhancedConditions._prepareActiveEffects(EnhancedConditions.getActiveEffects(conditions));

		for (const entity of targets) {
			const actor = toActor(entity);
			if (!actor) continue;

			if (conditions.some((c) => c.options?.removeOthers)) {
				await EnhancedConditions.removeAllConditions(actor, { warn: false });
			}

			const existing = actor.effects.contents.filter((e) => e.getFlag(MODULE_ID, "conditionId"));
			const create = [];
			const update = [];
			for (const effect of effects) {
				const conditionId = effect.flags[MODULE_ID].conditionId;
				const matches = existing.filter((e) => e.getFlag(MODULE_ID, "conditionId") === conditionId);
				if (!matches.length || (allowDuplicates && !replaceExisting)) create.push(effect);
				else if (allowDuplicates && replaceExisting) {
					for (const match of matches) update.push({ ...effect, _id: match.id });
				}
			}

			if (create.length) await actor.createEmbeddedDocuments("ActiveEffect", create);
			if (update.length) await actor.updateEmbeddedDocuments("ActiveEffect", update);
		}
	}

	/**
	 * Get conditions from the map by name
	 * @param {string[]|string} conditionName The condition name or names
	 * @param {object} [options]
	 * @param {boolean} [options.warn] Show a notification when no name is given
	 * @returns {object[]|object|undefined}
	 */
	static getCondition(conditionName, { warn = false } = {}) {
		if (!conditionName) {
			report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.GetCondition.Failed.NoCondition");
			return undefined;
		}
		return EnhancedConditions._lookupConditionByName(conditionName);
	}

	/**
	 * The active conditions on one or more Actors or Tokens
	 * @param {Actor|Token|Array} [entities] The entities; defaults to the controlled tokens or the user's character
	 * @param {object} [options]
	 * @param {boolean} [options.warn] Show notifications
	 * @returns {object|object[]|null|undefined} `{ entity, conditions }` per entity with conditions
	 * @example
	 * game.ironswornImpacts.getConditions(game.actors.getName("Kira"));
	 */
	static getConditions(entities = null, { warn = true } = {}) {
		const targets = resolveEntities(entities);
		if (!targets.length) return report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.GetConditions.Failed.NoToken");

		const results = [];
		for (const entity of targets) {
			const ids = (toActor(entity)?.effects.contents ?? [])
				.map((e) => e.getFlag(MODULE_ID, "conditionId"))
				.filter(Boolean);
			if (!ids.length) continue;
			const conditions = EnhancedConditions.lookupEntryMapping(ids);
			if (conditions) results.push({ entity, conditions });
		}

		if (!results.length) {
			if (warn) {
				ui.notifications.info(game.i18n.localize(
					"IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.GetConditions.Failed.NoResults"
				));
			}
			return null;
		}
		return results.length > 1 ? results : results[0];
	}

	/**
	 * Status effect data for conditions
	 * @param {object[]|object} conditions The conditions
	 * @returns {object[]}
	 */
	static getActiveEffects(conditions) {
		return EnhancedConditions._prepareStatusEffects(conditions);
	}

	/**
	 * The condition effects on one or more Actors or Tokens
	 * @param {Actor|Token|Array} [entities] The entities; defaults to the controlled tokens or the user's character
	 * @param {object} [options]
	 * @param {boolean} [options.warn] Show notifications
	 * @returns {Collection|ActiveEffect[]|ActiveEffect|null|undefined}
	 */
	static getConditionEffects(entities = null, { warn = true } = {}) {
		const targets = resolveEntities(entities);
		if (!targets.length) {
			return report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.GetConditionEffects.Failed.NoEntity");
		}

		const results = new foundry.utils.Collection();
		for (const entity of targets) {
			const effects = (toActor(entity)?.effects.contents ?? [])
				.filter((e) => e.getFlag(MODULE_ID, "conditionId"));
			if (effects.length) results.set(entity.id, effects.length > 1 ? effects : effects[0]);
		}
		if (!results.size) return null;
		return results.size > 1 ? results : results.values().next().value;
	}

	/**
	 * Whether any of the entities has any of the conditions
	 * @param {string[]|string} conditionName The condition name or names
	 * @param {Actor|Token|Array} [entities] The entities; defaults to the controlled tokens or the user's character
	 * @param {object} [options]
	 * @param {boolean} [options.warn] Show notifications
	 * @returns {boolean}
	 */
	static hasCondition(conditionName, entities = null, { warn = true } = {}) {
		if (!conditionName) {
			report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.HasCondition.Failed.NoCondition");
			return false;
		}
		const targets = resolveEntities(entities);
		if (!targets.length) {
			report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.HasCondition.Failed.NoToken");
			return false;
		}
		const found = EnhancedConditions._lookupConditionByName(conditionName);
		if (!found) {
			report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.HasCondition.Failed.NoMapping");
			return false;
		}
		const ids = new Set([found].flat().map((c) => c.id));
		return targets.some((entity) => (toActor(entity)?.effects.contents ?? [])
			.some((e) => ids.has(e.getFlag(MODULE_ID, "conditionId"))));
	}

	/**
	 * Remove one or more conditions from Actors or Tokens
	 * Disabled and suppressed condition effects are removed too.
	 * @param {string[]|string} conditionName The condition name or names
	 * @param {Actor|Token|Array} [entities] The entities; defaults to the controlled tokens or the user's character
	 * @param {object} [options]
	 * @param {boolean} [options.warn] Show notifications
	 * @example
	 * game.ironswornImpacts.removeCondition("Wounded", game.actors.getName("Kira"));
	 */
	static async removeCondition(conditionName, entities = null, { warn = true } = {}) {
		const targets = resolveEntities(entities);
		if (!targets.length) return report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.RemoveCondition.Failed.NoToken");

		const found = EnhancedConditions._lookupConditionByName(conditionName);
		if (!found) {
			return report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.RemoveCondition.Failed.NoCondition", conditionName);
		}
		const ids = new Set([found].flat().map((c) => c.id));

		for (const entity of targets) {
			const actor = toActor(entity);
			if (!actor) continue;
			const toRemove = actor.effects.contents.filter((e) => ids.has(e.getFlag(MODULE_ID, "conditionId"))
				|| [...(e.statuses ?? [])].some((s) => ids.has(s)));
			if (!toRemove.length) {
				if (warn) {
					ui.notifications.warn(`${conditionName} ${game.i18n.localize(
						"IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.RemoveCondition.Failed.NotActive"
					)}`);
				}
				continue;
			}
			await actor.deleteEmbeddedDocuments("ActiveEffect", toRemove.map((e) => e.id));
		}
	}

	/**
	 * Remove all conditions from Actors or Tokens
	 * @param {Actor|Token|Array} [entities] The entities; defaults to the controlled tokens or the user's character
	 * @param {object} [options]
	 * @param {boolean} [options.warn] Show notifications
	 */
	static async removeAllConditions(entities = null, { warn = true } = {}) {
		const targets = resolveEntities(entities);
		if (!targets.length) return report(warn, "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.RemoveCondition.Failed.NoToken");

		for (const entity of targets) {
			const actor = toActor(entity);
			if (!actor) continue;
			const ids = actor.effects.contents.filter((e) => e.getFlag(MODULE_ID, "conditionId")).map((e) => e.id);
			if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
		}
	}
}
