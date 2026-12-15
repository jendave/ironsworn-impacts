/**
 * Pure condition-map logic: preparing maps, turning conditions into status effects, and the Condition Lab's form
 * handling. The EnhancedConditions and ConditionLab classes wire these to Foundry.
 */

/**
 * Status effects kept even when the module replaces the core status effects. Core features depend on them: the
 * combat tracker's "Toggle Defeated" applies CONFIG.specialStatusEffects.DEFEATED ("dead").
 */
export const REQUIRED_CORE_EFFECTS = ["dead"];

/**
 * Validate a condition map: drop entries without a name or id and make sure every entry has options
 * @param {object[]} conditionMap The map
 * @returns {object[]}            A new, prepared map
 */
export function prepareMap(conditionMap) {
	if (!Array.isArray(conditionMap)) return [];
	return conditionMap
		.filter((c) => c?.name && c?.id)
		.map((c) => ({ ...c, options: c.options ?? {} }));
}

/**
 * Convert conditions into status effect definitions for CONFIG.statusEffects
 * @param {object[]|object} conditionMap One condition or a list
 * @param {object} [options]
 * @param {boolean} [options.systemChanges] Put effect changes under `system.changes` (Foundry v14) instead of
 *                                          `changes` (Foundry v13)
 * @returns {object[]}
 */
export function toStatusEffects(conditionMap, { systemChanges = false } = {}) {
	const conditions = Array.isArray(conditionMap) ? conditionMap : [conditionMap];
	return conditions.filter((c) => c?.id).map((c, index) => {
		const { activeEffect, duration, img, name, options, id } = c;
		const changes = activeEffect?.system?.changes ?? activeEffect?.changes ?? [];
		return {
			id,
			statuses: [id],
			name,
			img,
			order: index,
			...(systemChanges ? { system: { changes } } : { changes }),
			description: activeEffect?.description ?? "",
			duration: duration ?? activeEffect?.duration ?? {},
			flags: {
				...activeEffect?.flags,
				core: { ...activeEffect?.flags?.core, overlay: options?.overlay ?? false },
				"ironsworn-impacts": { conditionId: id }
			}
		};
	});
}

/**
 * Combine the core status effects with the condition status effects. Conditions win over core effects with the
 * same id, and ids are unique (Foundry v14's statusEffects proxy rejects duplicates).
 * @param {object[]} coreEffects      The core status effects
 * @param {object[]} conditionEffects The condition status effects
 * @param {object} options
 * @param {boolean} options.removeDefaults Replace the core effects, keeping only {@link REQUIRED_CORE_EFFECTS}
 * @returns {object[]}
 */
export function mergeStatusEffects(coreEffects, conditionEffects, { removeDefaults }) {
	const conditionIds = new Set(conditionEffects.map((e) => e.id));
	const core = (coreEffects ?? []).filter((e) => e?.id && !conditionIds.has(e.id)
		&& (!removeDefaults || REQUIRED_CORE_EFFECTS.includes(e.id)));
	const seen = new Set();
	return [...core, ...conditionEffects].filter((e) => e.id && !seen.has(e.id) && seen.add(e.id));
}

/**
 * Choose the active condition map at startup
 * "default" (or an unset map type) always follows the module's default map, so updated defaults reach existing
 * worlds. Custom and imported maps are kept as stored.
 * @param {object} state
 * @param {string} state.mapType       The stored map type ("", "default", "custom", "other")
 * @param {object[]} state.storedMap   The stored active map
 * @param {object[]} state.defaultMap  The module's default map
 * @returns {{map: object[], mapType: string}}
 */
export function selectActiveMap({ mapType, storedMap, defaultMap }) {
	const stored = Array.isArray(storedMap) ? storedMap : [];
	const defaults = Array.isArray(defaultMap) ? defaultMap : [];
	// Without defaults (the file failed to load) keep whatever is stored rather than clearing it.
	if (!defaults.length) return { map: stored, mapType: mapType || "default" };
	if (!mapType || mapType === "default") return { map: defaults, mapType: "default" };
	if (!stored.length) return { map: defaults, mapType: "default" };
	return { map: stored, mapType };
}

const EDITABLE_PROPERTIES = ["activeEffect", "applyTrigger", "removeTrigger", "macros", "options"];

/**
 * Build a condition map from the Condition Lab's form fields
 * Rows are numbered by their position on screen (`id-N`, `condition-N`, `icon-path-N`, `reference-item-N`).
 * Settings edited in the other dialogs (effect, triggers, macros, options) come from the existing map by id.
 * @param {object} formData       Field name → value
 * @param {object[]} existingMap  The map the rows were rendered from
 * @returns {object[]}
 */
export function mapFromFormData(formData, existingMap = []) {
	const rows = new Map();
	for (const [field, value] of Object.entries(formData ?? {})) {
		const match = /^(id|condition|icon-path|reference-item)-(\d+)$/.exec(field);
		if (!match) continue;
		const index = Number(match[2]);
		if (!rows.has(index)) rows.set(index, {});
		rows.get(index)[match[1]] = value;
	}

	return [...rows.keys()].sort((a, b) => a - b).map((index) => {
		const row = rows.get(index);
		const id = row.id ?? null;
		const existing = id ? existingMap.find((c) => c.id === id) : null;
		const kept = Object.fromEntries(EDITABLE_PROPERTIES.map((key) => [key, existing?.[key] ?? null]));
		return {
			id,
			name: row.condition,
			img: row["icon-path"],
			reference: row["reference-item"],
			...kept,
			options: kept.options ?? {}
		};
	});
}

/**
 * Sort conditions by name without changing the original list
 * @param {object[]} map           The map
 * @param {string} [direction]     "asc" (default) or "desc"
 * @returns {object[]}
 */
export function sortByName(map, direction = "asc") {
	const sorted = [...map].sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
	return direction === "desc" ? sorted.reverse() : sorted;
}

/**
 * Mark conditions whose name doesn't contain the filter text as hidden
 * @param {object[]} map    The map
 * @param {string} filter   The filter text
 * @returns {object[]}
 */
export function filterByName(map, filter) {
	const text = String(filter ?? "").toLowerCase();
	return map.map((c) => ({ ...c, hidden: !String(c.name ?? "").toLowerCase().includes(text) }));
}

/**
 * Names of the conditions that use an image
 * @param {object[]} map  The map
 * @param {string} path   The image path, with or without a leading slash or URL encoding
 * @returns {string[]}
 */
export function conditionNamesByImg(map, path) {
	if (!Array.isArray(map) || !path) return [];
	const normalize = (value) => {
		let text = String(value ?? "");
		try {
			text = decodeURIComponent(text);
		} catch {
			// Keep the raw value when it isn't valid URL encoding.
		}
		return text.replace(/^\/+/, "");
	};
	const wanted = normalize(path);
	return map.filter((c) => c.img && (normalize(c.img) === wanted || wanted.endsWith(`/${normalize(c.img)}`)))
		.map((c) => c.name);
}

/**
 * Update one condition in a map
 * @param {object[]} map        The map
 * @param {string} id           The condition id
 * @param {object} changes      Properties to set
 * @returns {object[]|null}     The new map, or null when the condition isn't in it
 */
export function updateCondition(map, id, changes) {
	const index = (map ?? []).findIndex((c) => c.id === id);
	if (index < 0) return null;
	const updated = [...map];
	updated[index] = { ...updated[index], ...changes };
	return updated;
}
