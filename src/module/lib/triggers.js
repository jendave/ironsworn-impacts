/**
 * Pure trigger logic: building trigger labels, deciding whether a trigger fires for an update, and editing the
 * stored trigger list. The Triggler class wires these to Foundry.
 */
import { coerceType, getPath, hasPath } from "./utils.js";

export const OPERATORS = {
	eq: "=",
	ne: "≠",
	lt: "<",
	lteq: "≤",
	gt: ">",
	gteq: "≥"
};

/**
 * Build the display text of a trigger
 * @param {object} parts The trigger data
 * @returns {string}     The text, or "" when the trigger type is unknown
 */
export function constructTriggerString(parts) {
	const pcOnly = parts.pcOnly ? " (PCs Only)" : "";
	const npcOnly = parts.npcOnly ? " (NPCs Only)" : "";
	const notZero = parts.notZero ? " (Not 0)" : "";
	const flags = `${pcOnly}${npcOnly}${notZero}`;
	const triggerType = parts.triggerType ?? "simple";

	if (triggerType === "simple") {
		const path = [parts.category, parts.attribute, parts.property1].filter(Boolean).join(".");
		const property2 = parts.property2
			? ` ${[parts.category, parts.attribute, parts.property2].filter(Boolean).join(".")}`
			: "";
		return `${path} ${OPERATORS[parts.operator] ?? ""} ${parts.value ?? ""}${property2}${flags}`;
	}
	if (triggerType === "advanced") {
		const property = parts.advancedActorProperty ?? parts.advancedProperty;
		const second = parts.advancedActorProperty2 ?? parts.advancedProperty2;
		const property2 = second ? ` ${second}` : "";
		return `${property} ${OPERATORS[parts.advancedOperator] ?? ""} ${parts.advancedValue ?? ""}`
			+ `${property2}${flags}`;
	}
	return "";
}

/**
 * The update paths, operator and value a trigger compares
 * @param {object} trigger    The trigger
 * @param {string} entryPoint The prefix of the update data, e.g. "system"
 * @returns {{path1: string, path2: string, operator: string, value: *}}
 */
export function triggerComparison(trigger, entryPoint = "") {
	if ((trigger.triggerType ?? "simple") === "advanced") {
		return {
			path1: trigger.advancedActorProperty,
			path2: trigger.advancedActorProperty2,
			operator: trigger.advancedOperator,
			value: trigger.advancedValue
		};
	}
	const base = [entryPoint, trigger.category, trigger.attribute].filter(Boolean).join(".");
	return {
		path1: [base, trigger.property1].filter(Boolean).join("."),
		path2: trigger.property2 ? `${base}.${trigger.property2}` : base,
		operator: trigger.operator,
		value: trigger.value
	};
}

/**
 * Compare an updated value with a trigger value
 * @param {string} operator     Operator key (eq, ne, lt, lteq, gt, gteq)
 * @param {*} updateValue       The value from the update
 * @param {*} triggerValue      The value from the trigger
 * @param {number} [compareTo]  For percentage triggers, the value the percentage is taken of
 * @param {boolean} [isPercent] Whether the trigger value is a percentage
 * @returns {boolean}
 */
export function compareValues(operator, updateValue, triggerValue, compareTo, isPercent = false) {
	const target = isPercent ? Number(compareTo) * (Number(triggerValue) / 100) : triggerValue;
	switch (operator) {
		case "eq": return updateValue === target;
		case "ne": return updateValue !== target;
		case "lt": return updateValue < target;
		case "lteq": return updateValue <= target;
		case "gt": return updateValue > target;
		case "gteq": return updateValue >= target;
		default: return false;
	}
}

/**
 * Whether a trigger fires for an update
 * @param {object} trigger                 The trigger
 * @param {object} context
 * @param {object} context.update          The update data (as passed to the updateActor hook)
 * @param {object} context.entity          The updated document, for the second comparison property
 * @param {boolean} context.hasPlayerOwner Whether the document has a player owner
 * @param {string} [context.entryPoint]    The update data prefix, e.g. "system"
 * @returns {boolean}
 */
export function triggerMatches(trigger, { update, entity, hasPlayerOwner, entryPoint = "" }) {
	if (!trigger || !update) return false;
	if ((trigger.pcOnly && !hasPlayerOwner) || (trigger.npcOnly && hasPlayerOwner)) return false;

	const { path1, path2, operator, value } = triggerComparison(trigger, entryPoint);
	if (!path1 || !hasPath(update, path1)) return false;

	const updateValue = getPath(update, path1);
	if (updateValue === 0 && trigger.notZero) return false;

	const text = value === null || value === undefined ? "" : String(value);
	const isPercent = text.endsWith("%");
	const triggerValue = isPercent ? Number(text.slice(0, -1)) : coerceType(value, typeof updateValue);
	const compareTo = isPercent ? getPath(entity, path2) : undefined;
	return compareValues(operator, updateValue, triggerValue, compareTo, isPercent);
}

/**
 * The triggers that fire for an update. A malformed trigger is reported and skipped; it never stops the others.
 * @param {object[]} triggers                  The stored triggers
 * @param {object} context                     See {@link triggerMatches}
 * @param {(trigger: object, error: Error) => void} [onError] Called for a trigger that throws
 * @returns {object[]}
 */
export function matchingTriggers(triggers, context, onError = () => {}) {
	const matched = [];
	for (const trigger of triggers ?? []) {
		try {
			if (triggerMatches(trigger, context)) matched.push(trigger);
		} catch(error) {
			onError(trigger, error);
		}
	}
	return matched;
}

/**
 * Validate an imported trigger and add its display text
 * @param {object} trigger           The trigger from JSON
 * @param {object[]} existing        Triggers already stored
 * @returns {object|null}            The prepared trigger, or null when it is invalid or its id is taken
 */
export function prepareTrigger(trigger, existing = []) {
	if (!trigger || typeof trigger !== "object") return null;
	const triggerType = trigger.triggerType ?? "simple";
	if (triggerType === "advanced" && !String(trigger.advancedName ?? "").length) return null;
	const text = triggerType === "simple" ? constructTriggerString(trigger) : trigger.advancedName;
	if (!text?.trim()) return null;
	if (trigger.id && existing.some((t) => t.id === trigger.id)) return null;
	return { ...structuredClone(trigger), id: trigger.id ?? null, text };
}

/**
 * Remove a trigger by id
 * @param {object[]} triggers The stored triggers
 * @param {string} id         The trigger id
 * @returns {object[]|null}   The new list, or null when no trigger has that id
 */
export function removeTrigger(triggers, id) {
	const index = (triggers ?? []).findIndex((t) => t.id === id);
	if (index < 0) return null;
	return triggers.filter((_, i) => i !== index);
}

/**
 * Add a trigger, or update the trigger with the same id
 * @param {object[]} triggers        The stored triggers
 * @param {string|null} id           The id of the trigger being edited, if any
 * @param {object} data              The trigger data from the form
 * @param {() => string} createId    Creates an id for a new trigger
 * @returns {{triggers: object[], trigger: object, isNew: boolean}}
 */
export function upsertTrigger(triggers, id, data, createId) {
	const list = structuredClone(triggers ?? []);
	const text = (data.triggerType ?? "simple") === "simple" ? constructTriggerString(data) : data.advancedName;
	const index = id ? list.findIndex((t) => t.id === id) : -1;
	if (index >= 0) {
		const trigger = { ...list[index], ...structuredClone(data), id: list[index].id, text };
		list[index] = trigger;
		return { triggers: list, trigger, isNew: false };
	}
	const trigger = { ...structuredClone(data), id: createId(), text };
	list.push(trigger);
	return { triggers: list, trigger, isNew: true };
}

/**
 * Bring a stored trigger list up to date with the module's default triggers. Defaults replace stored triggers with
 * the same id and are added when missing; triggers the user created are kept.
 * @param {object[]} stored   The stored triggers
 * @param {object[]} defaults The default triggers
 * @returns {object[]}
 */
export function mergeDefaultTriggers(stored, defaults) {
	const defaultIds = new Set(defaults.map((t) => t.id));
	return [...structuredClone(defaults), ...structuredClone((stored ?? []).filter((t) => !defaultIds.has(t.id)))];
}
