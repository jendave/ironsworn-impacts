import { saveConditionChanges } from "./save-condition.js";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/**
 * Enhanced Condition Trigger Config Application
 */
export default class EnhancedConditionTriggerConfig extends HandlebarsApplicationMixin(ApplicationV2) {
	constructor(object, options = {}) {
		super(options);
		this.object = object ?? {};
	}

	static DEFAULT_OPTIONS = {
		id: "ironsworn-impacts-enhanced-condition-trigger-config",
		window: { title: "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.TriggerConfig.Title" },
		position: { width: 500, height: "auto" },
		classes: ["sheet"],
		form: {
			handler: EnhancedConditionTriggerConfig.#onSubmit,
			submitOnChange: false,
			closeOnSubmit: false
		},
		tag: "form"
	};

	static PARTS = {
		form: {
			template: "modules/ironsworn-impacts/templates/enhanced-condition-trigger-config.hbs"
		}
	};

	async _prepareContext(_options) {
		return {
			condition: this.object,
			applyTriggerId: this.object.applyTrigger,
			removeTriggerId: this.object.removeTrigger,
			triggerChoices: game.settings.get("ironsworn-impacts", "storedTriggers") ?? []
		};
	}

	static async #onSubmit(_event, _form, formData) {
		const data = formData.object;
		const changes = {
			applyTrigger: data["trigger-select-apply"] || null,
			removeTrigger: data["trigger-select-remove"] || null
		};
		Object.assign(this.object, changes);
		if (await saveConditionChanges(this.object.id, changes)) await this.close();
	}
}
