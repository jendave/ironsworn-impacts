import { removeTrigger, upsertTrigger } from "../lib/triggers.js";
import { Sidekick } from "../sidekick.js";
import { Triggler } from "./triggler.js";

/**
 * The keys of a value when it is a plain object (not an array, string or null)
 * @param {*} value The value
 * @returns {string[]}
 */
function objectKeys(value) {
	return value && typeof value === "object" && !Array.isArray(value) ? Object.keys(value) : [];
}

const toChoices = (keys) => Object.fromEntries(keys.map((key) => [key, key]));

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

export class TrigglerForm extends HandlebarsApplicationMixin(ApplicationV2) {
	constructor(object, options = {}) {
		super(options);
		this.data = object || {};
		this.parentApp = options.parent || null;
	}

	static DEFAULT_OPTIONS = {
		id: "ironsworn-impacts-triggler-form",
		window: {
			title: "IRONSWORN_IMPACTS.SETTINGS.Triggler.TriggersN",
			resizable: true,
			controls: [
				{
					action: "import",
					icon: "fas fa-file-import",
					label: "IRONSWORN_IMPACTS.WORDS.Import"
				},
				{
					action: "export",
					icon: "fas fa-file-export",
					label: "IRONSWORN_IMPACTS.WORDS.Export"
				}
			]
		},
		position: { width: 780, height: "auto" },
		classes: ["sheet", "triggler-form"],
		actions: {
			import: TrigglerForm.#onImport,
			export: TrigglerForm.#onExport
		},
		form: {
			handler: TrigglerForm.#onSubmit,
			submitOnChange: false,
			closeOnSubmit: false
		},
		tag: "form"
	};

	static PARTS = {
		form: {
			template: "modules/ironsworn-impacts/templates/triggler-form.html"
		}
	};

	async _prepareContext(options) {
		const id = this.data.id;
		const triggers = game.settings.get("ironsworn-impacts", "storedTriggers");

		if (this.noMerge) {
			this.noMerge = false;
		} else if (id && triggers) {
			const trigger = triggers.find((t) => t.id === id);
			if (trigger) foundry.utils.mergeObject(this.data, foundry.utils.deepClone(trigger));
		}

		const {
			triggerType = "simple",
			category = null,
			attribute = null,
			property1 = null,
			operator = null,
			value = null,
			property2 = null,
			advancedName = null,
			advancedActorProperty = null,
			advancedActorProperty2 = null,
			advancedOperator = null,
			advancedValue = null,
			pcOnly = null,
			npcOnly = null,
			notZero = null
		} = this.data || {};

		const isSimpleTrigger = triggerType === "simple";
		const isAdvancedTrigger = triggerType === "advanced";
		const model = TrigglerForm.actorModel();
		const categories = toChoices(objectKeys(model).sort());
		const attributes = category ? toChoices(objectKeys(model[category])) : {};
		const properties = category && attribute ? toChoices(objectKeys(model[category]?.[attribute])) : {};
		const operators = Triggler.OPERATORS;
		const triggerSelected = !!(id && triggers);

		return {
			id, triggerSelected, triggers, isSimpleTrigger, isAdvancedTrigger,
			category, categories, attribute, attributes, property1, properties,
			operator, operators, value, property2, advancedName,
			advancedActorProperty, advancedActorProperty2,
			advancedOperator, advancedValue, pcOnly, npcOnly, notZero
		};
	}

	/**
	 * The merged system data of every actor type, used to offer categories, attributes and properties
	 * Built once per session: creating the sample actors is not free.
	 * @returns {object}
	 */
	static actorModel() {
		if (TrigglerForm.#actorModel) return TrigglerForm.#actorModel;
		let model = {};
		const templateModel = game.model?.Actor ?? {};
		const usesTemplates = Object.values(templateModel).some((data) => objectKeys(data).length);
		if (usesTemplates) {
			for (const data of Object.values(templateModel)) model = foundry.utils.mergeObject(model, data);
		} else {
			for (const type of Object.keys(CONFIG.Actor.dataModels ?? {})) {
				try {
					const actor = new CONFIG.Actor.documentClass({ name: "Ironsworn Impacts", type });
					model = foundry.utils.mergeObject(model, actor.toObject().system);
				} catch(error) {
					console.warn(`Ironsworn Impacts | Could not read the ${type} actor model`, error);
				}
			}
		}
		TrigglerForm.#actorModel = model;
		return model;
	}

	static #actorModel = null;

	_onRender(context, options) {
		const html = this.element;
		this._originalTop = html.style.top;

		if (this._reposition && !this._repositioned) {
			this._repositioned = true;
			const scaledHeight = html.offsetHeight;
			const tarT = (window.innerHeight - scaledHeight) / 2;
			const maxT = Math.max(window.innerHeight - scaledHeight, 0);
			this.setPosition({ top: Math.clamp(tarT, 0, maxT) });
		}

		this.noMerge = true;

		html.querySelector("select[name='triggers']")?.addEventListener("change", (event) => {
			this.data = {};
			this.data.id = event.target.value;
			this.noMerge = false;
			this.render();
		});

		html.querySelector("a.delete")?.addEventListener("click", async () => {
			const updated = removeTrigger(game.settings.get("ironsworn-impacts", "storedTriggers"), this.data.id);
			if (updated) await game.settings.set("ironsworn-impacts", "storedTriggers", updated);
			this.data = {};
			this.render();
		});

		html.querySelector("select[name='category']")?.addEventListener("change", (event) => {
			this.data.category = event.target.value;
			this.data.attribute = null;
			this.data.property1 = null;
			this.data.property2 = null;
			this.data.operator = null;
			this.data.value = null;
			this.render();
		});

		html.querySelector("select[name='attribute']")?.addEventListener("change", (event) => {
			this.data.attribute = event.target.value;
			this.data.property1 = null;
			this.data.property2 = null;
			this.data.operator = null;
			this.data.value = null;
			this.render();
		});

		html.querySelector("select[name='property1']")?.addEventListener("change", (event) => {
			this.data.property1 = event.target.value;
			this.render();
		});
		html.querySelector("select[name='property2']")?.addEventListener("change", (event) => {
			this.data.property2 = event.target.value;
			this.render();
		});
		html.querySelector("select[name='operator']")?.addEventListener("change", (event) => {
			this.data.operator = event.target.value;
			this.render();
		});
		html.querySelector("input[name='value']")?.addEventListener("change", (event) => {
			this.data.value = event.target.value;
			this.render();
		});

		html.querySelectorAll("input[name='triggerType']").forEach((el) => {
			el.addEventListener("change", (event) => {
				this.data.triggerType = event.currentTarget.value;
				if (event.currentTarget.value === "advanced"
					&& this._originalTop === this.element.style.top
					&& !this._reposition) {
					this._reposition = true;
				}
				this.render();
			});
		});

		html.querySelector("input[name='advancedName']")?.addEventListener("change", (event) => {
			this.data.advancedName = event.target.value; this.render();
		});
		html.querySelector("input[name='advancedActorProperty']")?.addEventListener("change", (event) => {
			this.data.advancedActorProperty = event.target.value; this.render();
		});
		html.querySelector("input[name='advancedActorProperty2']")?.addEventListener("change", (event) => {
			this.data.advancedActorProperty2 = event.target.value; this.render();
		});
		html.querySelector("select[name='advancedOperator']")?.addEventListener("change", (event) => {
			this.data.advancedOperator = event.target.value; this.render();
		});
		html.querySelector("input[name='advancedValue']")?.addEventListener("change", (event) => {
			this.data.advancedValue = event.target.value; this.render();
		});

		html.querySelector("input[name='pcOnly']")?.addEventListener("click", (event) => {
			this.data.pcOnly = event.target.checked; this.render();
		});
		html.querySelector("input[name='npcOnly']")?.addEventListener("click", (event) => {
			this.data.npcOnly = event.target.checked; this.render();
		});
		html.querySelector("input[name='notZero']")?.addEventListener("click", (event) => {
			this.data.notZero = event.target.checked; this.render();
		});
	}

	static async #onSubmit(event, form, formData) {
		const data = foundry.utils.expandObject(formData.object);
		delete data.triggers;
		if (!data.category && !data.advancedActorProperty) return;

		if (data.triggerType === "advanced" && !data.advancedName?.length) {
			ui.notifications.warn(game.i18n.localize("IRONSWORN_IMPACTS.TRIGGLER.App.AdvancedTrigger.Name.Warning"));
			return;
		}

		const triggers = game.settings.get("ironsworn-impacts", "storedTriggers") ?? [];
		const { triggers: updated, trigger } = upsertTrigger(
			triggers,
			this.data.id,
			data,
			() => Sidekick.createId(triggers.map((t) => t.id))
		);
		if (!trigger.text?.trim()) return;

		await game.settings.set("ironsworn-impacts", "storedTriggers", updated);
		ui.notifications.info(game.i18n.localize("IRONSWORN_IMPACTS.TRIGGLER.App.SaveSuccessful"));
		this.data = foundry.utils.deepClone(trigger);
		this.render();
	}

	static async #onImport() {
		await this._importFromJSONDialog();
	}

	static #onExport() {
		this._exportToJSON();
	}

	_exportToJSON() {
		const triggers = foundry.utils.deepClone(game.settings.get("ironsworn-impacts", "storedTriggers"));
		const data = { system: game.system.id, triggers };
		const filename = `${game.system.id}-triggers.json`;
		foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "text/json", filename);
	}

	async _importFromJSONDialog() {
		foundry.applications.api.DialogV2.wait({
			window: { title: game.i18n.localize("IRONSWORN_IMPACTS.TRIGGLER.ImportTitle") },
			content: await foundry.applications.handlebars.renderTemplate(
				"modules/ironsworn-impacts/templates/import-conditions.html",
				{ notes: game.i18n.localize("IRONSWORN_IMPACTS.TRIGGLER.ImportNotes") }
			),
			buttons: [
				{
					action: "import",
					icon: "fas fa-file-import",
					label: game.i18n.localize("IRONSWORN_IMPACTS.WORDS.Import"),
					callback: (_event, _button, dialog) => {
						this._processImport(dialog.element);
					}
				},
				{
					action: "cancel",
					icon: "fas fa-times",
					label: game.i18n.localize("Cancel")
				}
			],
			default: "import"
		});
	}

	async _processImport(html) {
		const form = html.querySelector ? html.querySelector("form") : html.find("form")[0];
		const fileInput = form.elements["data"] ?? form.data;

		if (!fileInput.files.length) {
			return ui.notifications.error(game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.Import.NoFile"));
		}

		const jsonFile = await foundry.utils.readTextFromFile(fileInput.files[0]);
		const json = JSON.parse(jsonFile);
		const originalTriggers = game.settings.get("ironsworn-impacts", "storedTriggers") ?? [];
		const triggers = Triggler.triggersFromJson(json, originalTriggers);

		if (!triggers?.length) return;

		await game.settings.set("ironsworn-impacts", "storedTriggers", originalTriggers.concat(triggers));
		this.render();
	}
}
