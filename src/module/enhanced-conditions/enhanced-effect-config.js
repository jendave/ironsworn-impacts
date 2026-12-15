/**
 * Edits the active effect of a condition in the Condition Lab
 * The effect is not a real document: submitting stores the data in the Lab's (unsaved) map.
 */
export default class EnhancedEffectConfig extends foundry.applications.sheets.ActiveEffectConfig {
	get title() {
		const reference = this.document.name ? ` ${game.i18n.localize(this.document.name)}` : "";
		return `${game.i18n.localize(this.document.constructor.metadata.label)}${reference}`;
	}

	/**
	 * Store the submitted effect data on the condition instead of updating a document
	 * @override
	 * @param {Event} _event
	 * @param {HTMLFormElement} _form
	 * @param {object} submitData The effect data
	 */
	async _processSubmitData(_event, _form, submitData) {
		const conditionId = this.document.getFlag("ironsworn-impacts", "conditionId");
		const lab = ui.ironswornImpacts?.conditionLab;
		const condition = conditionId ? lab?.map?.find((c) => c.id === conditionId) : null;
		if (!condition) return;

		condition.activeEffect = condition.activeEffect
			? foundry.utils.mergeObject(condition.activeEffect, submitData, { inplace: false })
			: submitData;

		this.document.updateSource(submitData);
		if (this.rendered) await this.render();
		lab.map = lab.updatedMap;
		lab.render();
	}
}
