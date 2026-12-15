import { saveConditionChanges } from "./save-condition.js";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/** Options a condition can have, keyed by their form field name */
const OPTION_FIELDS = {
	overlay: "overlay",
	"remove-others": "removeOthers",
	"mark-defeated": "markDefeated"
};

/**
 * Edits a condition's options (overlay, remove others, mark defeated)
 */
export default class EnhancedConditionOptionConfig extends HandlebarsApplicationMixin(ApplicationV2) {
	constructor(object, options = {}) {
		super(options);
		this.object = object ?? {};
	}

	static DEFAULT_OPTIONS = {
		id: "ironsworn-impacts-enhanced-condition-option-config",
		window: { title: "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.OptionConfig.Title" },
		position: { width: 500, height: "auto" },
		classes: ["sheet"],
		form: {
			handler: EnhancedConditionOptionConfig.#onSubmit,
			submitOnChange: false,
			closeOnSubmit: false
		},
		tag: "form"
	};

	static PARTS = {
		form: {
			template: "modules/ironsworn-impacts/templates/enhanced-condition-option-config.hbs"
		}
	};

	_prepareContext(_options) {
		return { condition: this.object, optionData: this.object.options ?? {} };
	}

	static async #onSubmit(_event, _form, formData) {
		const options = Object.fromEntries(
			Object.entries(OPTION_FIELDS).map(([field, key]) => [key, Boolean(formData.object[field])])
		);
		this.object.options = options;
		if (await saveConditionChanges(this.object.id, { options })) await this.close();
	}
}
