import { saveConditionChanges } from "./save-condition.js";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/**
 * Enhanced Condition Macro Config Application
 */
export default class EnhancedConditionMacroConfig extends HandlebarsApplicationMixin(ApplicationV2) {
	constructor(object, options = {}) {
		super(options);
		this.object = object ?? {};
		this.object.macros = this.object.macros ?? [];
	}

	static DEFAULT_OPTIONS = {
		id: "ironsworn-impacts-enhanced-condition-macro-config",
		window: { title: "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.MacroConfig.Title" },
		position: { width: 400, height: "auto" },
		classes: ["sheet"],
		form: {
			handler: EnhancedConditionMacroConfig.#onSubmit,
			submitOnChange: false,
			closeOnSubmit: false
		},
		tag: "form"
	};

	static PARTS = {
		form: {
			template: "modules/ironsworn-impacts/templates/enhanced-condition-macro-config.hbs"
		}
	};

	async _prepareContext(_options) {
		const conditionMacros = this.object.macros;
		const applyMacroId = conditionMacros.find((m) => m.type === "apply")?.id;
		const removeMacroId = conditionMacros.find((m) => m.type === "remove")?.id;

		const worldMacros = (game.macros?.contents ?? [])
			.map((m) => ({ id: m.id, name: m.name }))
			.sort((a, b) => a.name.localeCompare(b.name));

		const compendiumMacros = [];
		for (const pack of game.packs) {
			if (pack.documentName !== "Macro") continue;
			if (!pack.indexed) await pack.getIndex();
			for (const entry of pack.index) {
				compendiumMacros.push({
					id: `Compendium.${pack.collection}.Macro.${entry._id}`,
					name: `[${pack.metadata.label}] ${entry.name}`
				});
			}
		}
		compendiumMacros.sort((a, b) => a.name.localeCompare(b.name));

		return {
			condition: this.object,
			applyMacroId,
			removeMacroId,
			macroChoices: [...worldMacros, ...compendiumMacros]
		};
	}

	static async #onSubmit(_event, _form, formData) {
		const macros = Object.entries(formData.object)
			.filter(([field, id]) => field.startsWith("macro-select-") && id)
			.map(([field, id]) => ({ id, type: field.replace("macro-select-", "") }));
		this.object.macros = macros;
		if (await saveConditionChanges(this.object.id, { macros })) await this.close();
	}
}
