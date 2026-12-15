import { updateCondition } from "../lib/conditions.js";

/**
 * Save changes to one condition from a config dialog (triggers, macros or options)
 * When the Condition Lab is open, the change goes through it so its unsaved edits are kept. Otherwise the stored map
 * is updated directly. A "default" map becomes "custom", because default maps always follow the module's defaults.
 * @param {string} conditionId The condition id
 * @param {object} changes     The properties to change
 * @returns {Promise<boolean>}  Whether the condition was found and saved
 */
export async function saveConditionChanges(conditionId, changes) {
	const lab = ui.ironswornImpacts?.conditionLab;
	if (lab?.rendered && await lab.saveCondition(conditionId, changes)) return true;

	const map = updateCondition(game.settings.get("ironsworn-impacts", "activeConditionMap"), conditionId, changes);
	if (!map) {
		ui.notifications.warn(game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ConditionNotFound"));
		return false;
	}
	if (game.settings.get("ironsworn-impacts", "conditionMapType") === "default") {
		await game.settings.set("ironsworn-impacts", "conditionMapType", "custom");
	}
	await game.settings.set("ironsworn-impacts", "activeConditionMap", map);
	return true;
}
