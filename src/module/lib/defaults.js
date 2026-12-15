/**
 * Decide how the module's bundled defaults (src/config/*.json) are applied to a world.
 */
import { mergeDefaultTriggers, prepareTrigger } from "./triggers.js";

/**
 * Prepare the triggers from a defaults file
 * @param {object} json The parsed triggers file ({ system, version, triggers })
 * @returns {object[]}
 */
export function triggersFromDefaults(json) {
	const triggers = [];
	for (const trigger of json?.triggers ?? []) {
		const prepared = prepareTrigger(trigger, triggers);
		if (prepared) triggers.push(prepared);
	}
	return triggers;
}

/**
 * Work out whether the stored triggers need the module's default triggers
 * - A world that was never seeded gets the defaults.
 * - A world seeded from an older defaults version gets the new defaults merged in (custom triggers are kept).
 * - Otherwise nothing changes, so a GM who deleted triggers doesn't get them back on reload.
 * @param {object} state
 * @param {object[]} state.stored          The stored triggers
 * @param {object[]} state.defaults        The default triggers
 * @param {number} state.defaultsVersion   The version of the defaults file
 * @param {number|null} state.seededVersion The defaults version last applied to this world, or null
 * @returns {object[]|null}                 The triggers to store, or null to leave them as they are
 */
export function planTriggers({ stored, defaults, defaultsVersion, seededVersion }) {
	const current = Array.isArray(stored) ? stored : [];
	if (seededVersion === null || seededVersion === undefined) {
		return current.length ? mergeDefaultTriggers(current, defaults) : structuredClone(defaults);
	}
	if (Number(seededVersion) < Number(defaultsVersion)) return mergeDefaultTriggers(current, defaults);
	return null;
}

/**
 * Whether two JSON-compatible values are equal
 * @param {*} a
 * @param {*} b
 * @returns {boolean}
 */
export function sameJSON(a, b) {
	return JSON.stringify(a) === JSON.stringify(b);
}
