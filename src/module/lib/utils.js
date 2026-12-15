/**
 * Small pure helpers shared across the module. Nothing here touches Foundry globals.
 */

/**
 * Read a dot-separated path from an object
 * @param {object} object  The object to read
 * @param {string} path    The path, e.g. "system.debility.wounded"
 * @returns {*}            The value, or undefined when any part is missing
 */
export function getPath(object, path) {
	if (!path) return undefined;
	let current = object;
	for (const key of String(path).split(".")) {
		if (current === null || current === undefined) return undefined;
		current = current[key];
	}
	return current;
}

/**
 * Whether an object has a value at a dot-separated path (own or inherited)
 * @param {object} object The object to check
 * @param {string} path   The path
 * @returns {boolean}
 */
export function hasPath(object, path) {
	if (!path) return false;
	let current = object;
	for (const key of String(path).split(".")) {
		if (current === null || typeof current !== "object" || !(key in current)) return false;
		current = current[key];
	}
	return true;
}

/**
 * Coerce a value into the type of an exemplar value
 * @param {*} value      The value to coerce (usually a string from a form)
 * @param {string} type  The target `typeof` type
 * @returns {*}          The coerced value
 */
export function coerceType(value, type) {
	if (value === null || value === undefined) return value;
	switch (type) {
		case "number":
			return Number(value);
		case "string":
			return String(value);
		case "boolean": {
			const text = String(value).toLowerCase();
			if (text === "true") return true;
			if (text === "false") return false;
			return value;
		}
		default:
			return value;
	}
}

/**
 * Create an id that is not in a list of existing ids
 * @param {string[]} existingIds          Ids already in use
 * @param {() => string} randomId         Generates a candidate id
 * @param {number} [iterations]           Attempts before giving up
 * @returns {string}
 */
export function createUniqueId(existingIds, randomId, iterations = 10000) {
	const used = new Set(existingIds ?? []);
	for (let attempt = 0; attempt < iterations; attempt++) {
		const id = randomId();
		if (!used.has(id)) return id;
	}
	throw new Error(`Ironsworn Impacts | Could not create a unique id in ${iterations} attempts.`);
}

/**
 * Convert a delimited string to camelCase, e.g. "remove-others" → "removeOthers"
 * @param {string} text      The text
 * @param {string} delimiter The word delimiter
 * @returns {string}
 */
export function toCamelCase(text, delimiter = "-") {
	return String(text ?? "")
		.split(delimiter)
		.map((part, index) => {
			const lower = part.toLowerCase();
			return index === 0 ? lower : lower.charAt(0).toUpperCase() + lower.slice(1);
		})
		.join("");
}
