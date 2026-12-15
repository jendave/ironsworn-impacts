import { coerceType, createUniqueId, toCamelCase } from "./lib/utils.js";

/**
 * Helpers that need Foundry (ids, templates). The pure helpers live in lib/utils.js.
 */
export class Sidekick {
	/**
	 * Coerce a value into the type of an exemplar value
	 * @param {*} value     The value
	 * @param {string} type The target `typeof` type
	 * @returns {*}
	 */
	static coerceType(value, type) {
		return coerceType(value, type);
	}

	/**
	 * Create a random id that is not in a list of existing ids
	 * @param {string[]} [existingIds] Ids already in use
	 * @returns {string}
	 */
	static createId(existingIds = []) {
		return createUniqueId(existingIds, () => foundry.utils.randomID(16));
	}

	/**
	 * Fetch a JSON file shipped with the module
	 * @param {string} path The path, relative to the Foundry data root
	 * @returns {Promise<object|null>} The parsed file, or null when it is missing or invalid
	 */
	static async fetchJson(path) {
		try {
			const response = await fetch(foundry.utils.getRoute(path));
			if (!response.ok) return null;
			const json = await response.json();
			return json instanceof Object ? json : null;
		} catch(error) {
			console.warn(`Ironsworn Impacts | Could not load ${path}`, error);
			return null;
		}
	}

	/**
	 * Load the Handlebars partials
	 */
	static async loadTemplates() {
		await foundry.applications.handlebars.loadTemplates([
			"modules/ironsworn-impacts/templates/partials/condition-lab-row.hbs",
			"modules/ironsworn-impacts/templates/partials/triggler-icon.hbs"
		]);
	}

	/**
	 * Convert a delimited string to camelCase
	 * @param {string} text      The text
	 * @param {string} delimiter The delimiter
	 * @returns {string}
	 */
	static toCamelCase(text, delimiter) {
		return toCamelCase(text, delimiter);
	}
}
