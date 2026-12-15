import { filterByName, mapFromFormData, sortByName, updateCondition } from "../lib/conditions.js";
import { Sidekick } from "../sidekick.js";
import EnhancedConditionMacroConfig from "./enhanced-condition-macro.js";
import EnhancedConditionOptionConfig from "./enhanced-condition-option.js";
import EnhancedConditionTriggerConfig from "./enhanced-condition-trigger.js";
import { EnhancedConditions } from "./enhanced-conditions.js";
import EnhancedEffectConfig from "./enhanced-effect-config.js";

const { HandlebarsApplicationMixin, ApplicationV2 } = foundry.applications.api;

/**
 * Form application for managing mapping of Conditions to Icons and JournalEntries
 */
export class ConditionLab extends HandlebarsApplicationMixin(ApplicationV2) {
	constructor(_object, options = {}) {
		super(options);
		game.ironswornImpacts.conditionLab = this;
		this.system = game.system.id;
		this.initialMapType = game.settings.get("ironsworn-impacts", "conditionMapType");
		this.mapType = null;
		this.initialMap = game.settings.get("ironsworn-impacts", "activeConditionMap");
		this.map = null;
		this.displayedMap = null;
		this.maps = game.settings.get("ironsworn-impacts", "defaultConditionMaps");
		this.filterValue = "";
		this.sortDirection = "";
	}

	static DEFAULT_OPTIONS = {
		id: "ironsworn-impacts-condition-lab",
		window: {
			title: "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.Title",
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
		position: { width: 780, height: 680 },
		classes: ["sheet", "condition-lab-form"],
		actions: {
			import: ConditionLab.#onImport,
			export: ConditionLab.#onExport
		},
		form: {
			handler: ConditionLab.#onSubmit,
			submitOnChange: false,
			closeOnSubmit: false
		},
		tag: "form"
	};

	static PARTS = {
		form: {
			template: "modules/ironsworn-impacts/templates/condition-lab.hbs",
			scrollable: ["ol.condition-lab"]
		}
	};

	/**
	 * Get updated map by combining existing in-memory map with current formdata
	 */
	get updatedMap() {
		const submitData = this._buildSubmitData();
		const mergedMap = this._processFormData(submitData);
		return EnhancedConditions._prepareMap(mergedMap);
	}

	/**
	 * Prepares context data for the template
	 */
	async _prepareContext(_options) {
		const sortDirection = this.sortDirection;
		const sortTitle = game.i18n.localize(
			`IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ConditionLab.SortAnchorTitle.${sortDirection ? sortDirection : "unsorted"}`
		);
		const filterTitle = game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ConditionLab.FilterInputTitle");
		const filterValue = this.filterValue;

		const mapTypeChoices = { ...game.settings.settings.get("ironsworn-impacts.conditionMapType").choices };

		this.mapType ||= this.initialMapType || "other";
		const conditionMap = (this.map ||= foundry.utils.duplicate(this.initialMap));
		const isDefault = this.mapType === "default";

		for (const condition of conditionMap) {
			condition.name = game.i18n.localize(condition.name ?? condition.label);
			condition.img ??= condition.icon;
			const existingEntry = this.initialMap.find((e) => e.id === condition.id) ?? null;
			condition.isNew = !existingEntry;
			condition.isChanged = condition.isNew || this._hasEntryChanged(condition, existingEntry);

			condition.options = condition.options ?? {};
			const uuids = condition.reference ? condition.reference.split(" ").filter(Boolean) : [];
			condition.enrichedReferences = await Promise.all(
				uuids.map(async (uuid) => {
					const parts = uuid.split(".");
					if (parts[0] === "Compendium" && parts.length >= 4) {
						const packId = `${parts[1]}.${parts[2]}`;
						const pack = game.packs.get(packId);
						if (pack && !pack.indexed) await pack.getIndex();
					}
					return {
						uuid,
						html: await foundry.applications.ux.TextEditor.implementation.enrichHTML(`@UUID[${uuid}]`, { documents: true })
					};
				})
			);

			condition.hidden = condition.hidden ?? false;
		}

		this.displayedMap = filterValue
			? this._filterMapByName(conditionMap, filterValue)
			: foundry.utils.duplicate(conditionMap);

		if (sortDirection) {
			this.displayedMap = this._sortMapByName(this.displayedMap, sortDirection);
		}

		const displayedMap = this.displayedMap;
		const conditionMapLength = displayedMap.length - 1;

		let unsavedMap = false;
		if (
			this.mapType !== this.initialMapType
			|| conditionMap?.length !== this.initialMap?.length
			|| conditionMap.some((c) => c.isNew || c.isChanged)
		) {
			unsavedMap = true;
		}

		const data = {
			sortTitle,
			sortDirection,
			filterTitle,
			filterValue,
			mapTypeChoices,
			mapType: this.mapType,
			conditionMap,
			displayedMap,
			conditionMapLength,
			isDefault,
			unsavedMap
		};
		return data;
	}

	_onRender(_context, _options) {
		const html = this.element;
		ui.ironswornImpacts.conditionLab = this;

		const find = (sel) => html.querySelectorAll(sel);
		const on = (sel, evt, fn) => find(sel).forEach((el) => el.addEventListener(evt, fn));

		find("input").forEach((el) => el.addEventListener("change", (e) => this._onChangeInputs(e)));
		on("select.map-type", "change", (e) => this._onChangeMapType(e));
		on("button.active-effect-config", "click", (e) => this._onClickActiveEffectConfig(e));
		on("a[name='add-row']", "click", (e) => this._onAddRow(e));
		on("a.remove-row", "click", (e) => this._onRemoveRow(e));
		on(".row-controls a.move-up, .row-controls a.move-down", "click", (e) => this._onChangeSortOrder(e));
		on("button.restore-defaults", "click", (e) => this._onRestoreDefaults(e));
		on("button[name='reset']", "click", (e) => this._onResetForm(e));
		on("input[name='filter-list']", "input", (e) => this._onChangeFilter(e));
		on("a.sort-list", "click", (e) => this._onClickSortButton(e));
		on("button.macro-config", "click", (e) => this._onClickMacroConfig(e));
		on("button.trigger-config", "click", (e) => this._onClickTriggerConfig(e));
		on("button.option-config", "click", (e) => this._onClickOptionConfig(e));
		on("a.remove-reference", "click", (e) => this._onRemoveReference(e));

		find("img[data-edit]").forEach((el) => el.addEventListener("click", this._onEditImage.bind(this)));

		// drag-drop
		find("div.text-entry.reference").forEach((el) => {
			el.addEventListener("dragover", (e) => e.preventDefault());
			el.addEventListener("drop", (e) => this._onDrop(e));
		});
	}

	/**
	 * Collect the form values, with each row's condition id
	 * Rows are numbered in the order they are shown (sorted and filtered), so ids come from the displayed map.
	 * @returns {object}
	 */
	_buildSubmitData() {
		// Read the ids from the rendered rows: their order is what the numbered fields follow, whatever the sort
		// and filter state of this.displayedMap.
		const rows = [...(this.element?.querySelectorAll?.("li.row[data-condition-id]") ?? [])];
		const ids = rows.length ? rows.map((row) => row.dataset.conditionId) : (this.displayedMap ?? this.map ?? [])
			.map((entry) => entry.id);
		const baseData = Object.fromEntries(ids.map((id, index) => [`id-${index}`, id]));

		// collect current form values
		const form = this.element?.querySelector ? this.element : null;
		if (!form) return baseData;
		const inputs = form.querySelectorAll("input, select, textarea");
		inputs.forEach((el) => {
			if (el.name) baseData[el.name] = el.type === "checkbox" ? el.checked : el.value;
		});
		return baseData;
	}

	/**
	 * Build a condition map from the form data
	 * @param {object} formData The form values
	 * @returns {object[]}
	 */
	_processFormData(formData) {
		return mapFromFormData(formData, this.map ?? game.settings.get("ironsworn-impacts", "activeConditionMap"));
	}

	/**
	 * Restore defaults for a mapping
	 */
	async _restoreDefaults() {
		const system = this.system;
		const defaultMaps = await EnhancedConditions._loadDefaultMaps();
		game.settings.set("ironsworn-impacts", "defaultConditionMaps", defaultMaps);
		const tempMap = this.mapType !== "other" && defaultMaps && defaultMaps[system] ? defaultMaps[system] : [];
		this.map = tempMap;
		this.render();
	}

	static async #onSubmit(_event, _form, formData) {
		const data = foundry.utils.expandObject(formData.object);
		const showDialogSetting = game.settings.get("ironsworn-impacts", "showSortDirectionDialog");

		if (this.sortDirection && showDialogSetting) {
			const checkboxText = game.i18n.localize(
				"IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ConditionLab.SortDirectionSave.CheckboxText"
			);
			await foundry.applications.api.DialogV2.confirm({
				window: {
					title: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ConditionLab.SortDirectionSave.Title")
				},
				content: `<p>${game.i18n.localize(
					"IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ConditionLab.SortDirectionSave.Content"
				)}</p><div class="form-group"><label class="dont-show-again-checkbox">${checkboxText}`
					+ "<input type=\"checkbox\" name=\"dont-show-again\"></label></div>",
				yes: {
					callback: (_event, _button, dialog) => {
						const checkbox = dialog.element.querySelector("input[name='dont-show-again']");
						if (checkbox?.checked) {
							game.settings.set("ironsworn-impacts", "showSortDirectionDialog", false);
						}
						this._processFormUpdate(data);
					}
				},
				no: { callback: () => {} }
			});
		} else {
			this._processFormUpdate(data);
		}
	}

	static async #onImport() {
		await this._importFromJSONDialog();
	}

	static #onExport() {
		this._exportToJSON();
	}

	/**
	 * Save the form
	 * In "default" mode the map is the module's default map: names and icons can't be edited there, and the config
	 * dialogs switch the map to "custom" when they change a condition, so nothing is silently reverted on reload.
	 * @param {object} formData The expanded form data
	 */
	async _processFormUpdate(formData) {
		const mapType = formData["map-type"] ?? this.mapType;
		const newMap = mapType === "default" ? EnhancedConditions.getDefaultMap() : this.updatedMap;
		await this._saveMapping(newMap, mapType);
	}

	/**
	 * Save changes to one condition made in a config dialog (effect, triggers, macros or options)
	 * Unsaved edits in the Lab are kept. A default map becomes a custom map, because default maps always follow the
	 * module's defaults.
	 * @param {string} conditionId The condition id
	 * @param {object} changes     The properties to change
	 * @returns {Promise<boolean>}  Whether the condition was found and saved
	 */
	async saveCondition(conditionId, changes) {
		const map = updateCondition(this.updatedMap, conditionId, changes)
			?? updateCondition(this.map ?? [], conditionId, changes);
		if (!map) return false;
		const mapType = this.mapType === "default" ? "custom" : this.mapType;
		await this._saveMapping(map, mapType);
		return true;
	}

	/**
	 * Saves a given map and option map type to storage
	 */
	async _saveMapping(newMap, mapType = this.mapType) {
		this.mapType = this.initialMapType = mapType;
		const preparedMap = EnhancedConditions._prepareMap(newMap);

		await game.settings.set("ironsworn-impacts", "conditionMapType", mapType);
		await game.settings.set("ironsworn-impacts", "activeConditionMap", preparedMap);

		this._finaliseSave(preparedMap);
	}

	/**
	 * Performs final steps after saving mapping
	 */
	async _finaliseSave(preparedMap) {
		this.map = this.initialMap = preparedMap;
		this.sortDirection = "";

		ui.notifications.info(game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.SaveSuccess"));
		this.render();
	}

	/**
	 * Exports the current map to JSON
	 */
	_exportToJSON() {
		const transient = new Set(["enrichedReference", "enrichedReferences", "isNew", "isChanged", "hidden"]);
		const raw = this.map ?? game.settings.get("ironsworn-impacts", "activeConditionMap");
		const map = foundry.utils.duplicate(raw).map((entry) => {
			for (const key of transient) delete entry[key];
			return entry;
		});
		const data = {
			system: game.system.id,
			map
		};

		const filename = `${game.system.id}-impacts.json`;
		foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "text/json", filename);
	}

	/**
	 * Initiates an import via a dialog
	 */
	async _importFromJSONDialog() {
		foundry.applications.api.DialogV2.wait({
			window: { title: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.ImportTitle") },
			content: await foundry.applications.handlebars.renderTemplate(
				"modules/ironsworn-impacts/templates/import-conditions.html",
				{
					notes: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.ImportNotes"),
					warning: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.ImportWarning")
				}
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

	/**
	 * Process a Condition Map Import
	 */
	async _processImport(html) {
		const form = html.querySelector ? html.querySelector("form") : html.find("form")[0];
		const fileInput = form.elements["data"] ?? form.data;

		if (!fileInput.files.length) {
			return ui.notifications.error(game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.Import.NoFile"));
		}

		const jsonFile = await foundry.utils.readTextFromFile(fileInput.files[0]);
		const json = JSON.parse(jsonFile);
		const map = EnhancedConditions.mapFromJson(json);

		if (!map || !map?.length) return;

		this.mapType = "other";
		this.map = map;
		this.render();
	}

	/* -------------------------------------------- */
	/*                Event Handlers                */
	/* -------------------------------------------- */

	async _onChangeInputs(event) {
		const name = event.target.name;
		if (name.startsWith("filter-list")) return;
		this.map = this.updatedMap;
		if (!this.map.length) return;
		if (name.startsWith("reference")) this._onChangeReferenceId(event);
		if (this._hasMapChanged()) return this.render();
	}

	_onChangeFilter(event) {
		const input = event.target;
		const inputValue = input?.value;
		this.filterValue = inputValue ?? "";
		const filtered = this._filterMapByName(this.map, this.filterValue);
		this.displayedMap = this.sortDirection ? this._sortMapByName(filtered, this.sortDirection) : filtered;
		this.displayedRowIds = this.displayedMap.filter((r) => !r.hidden).map((r) => r.id);

		const conditionRowEls = this.element.querySelectorAll("li.row");
		for (const el of conditionRowEls) {
			const conditionId = el.dataset.conditionId;
			if (this.displayedRowIds.includes(conditionId)) {
				el.classList.remove("hidden");
			} else {
				el.classList.add("hidden");
			}
		}
	}

	_filterMapByName(map, filter) {
		return filterByName(map, filter);
	}

	async _onChangeMapType(event) {
		event.preventDefault();
		const select = event.target;
		const newType = (this.mapType = select.options[select.selectedIndex].value);

		switch (newType) {
			case "default":
			case "custom": {
				const defaultMap = EnhancedConditions.getDefaultMap(this.system);
				this.map = defaultMap?.length ? EnhancedConditions._prepareMap(defaultMap) : [];
				break;
			}
			case "other": {
				this.map = this.initialMapType === "other" ? this.initialMap : [];
				break;
			}
			default:
				break;
		}

		this.render();
	}

	async _onClickActiveEffectConfig(event) {
		const li = event.currentTarget.closest("li");
		const conditionId = li ? li.dataset.conditionId : null;
		if (!conditionId) return;

		const conditions = this.map ?? game.settings.get("ironsworn-impacts", "activeConditionMap");
		const condition = conditions.length ? conditions.find((c) => c.id === conditionId) : null;
		if (!condition) return;

		const conditionEffect = condition.activeEffect ?? EnhancedConditions.getActiveEffects(condition)[0];
		if (!conditionEffect) return;

		if (!foundry.utils.hasProperty(conditionEffect, "flags.ironsworn-impacts.conditionId")) {
			foundry.utils.setProperty(conditionEffect, "flags.ironsworn-impacts.conditionId", conditionId);
		}

		delete conditionEffect.id;
		if (!conditionEffect.name) conditionEffect.name = condition.name;
		const effect = new ActiveEffect(conditionEffect, {
			parent: new CONFIG.Item.documentClass({ name: "Global", type: "base" })
		});
		effect.testUserPermission = () => true;

		new EnhancedEffectConfig({ document: effect }).render(true);
	}

	async _onChangeReferenceId(event) {
		event.preventDefault();
		this.map = this.updatedMap;
		this.render();
	}

	_onRemoveReference(event) {
		event.preventDefault();
		const anchor = event.currentTarget;
		const uuid = anchor.dataset.uuid;
		const row = anchor.dataset.row;
		const input = this.element.querySelector(`input[name="reference-item-${row}"]`);
		if (!input) return;
		const existing = input.value.split(" ").filter((u) => u && u !== uuid);
		input.value = existing.join(" ");
		input.dispatchEvent(new Event("change"));
	}

	_onAddRow(event) {
		event.preventDefault();

		const existingNewConditions = this.map.filter((m) => m.name.match(/^New Condition \d+$/));
		const newConditionIndex = existingNewConditions.length
			? Math.max(...existingNewConditions.map((m) => Number(m.name.match(/\d+$/g)[0]))) + 1
			: 1;
		const newConditionName = `New Condition ${newConditionIndex}`;
		this.map = this.updatedMap;

		const newMap = foundry.utils.duplicate(this.map);
		const exisitingIds = this.map.filter((c) => c.id).map((c) => c.id);

		newMap.push({
			id: Sidekick.createId(exisitingIds),
			name: newConditionName,
			img: "icons/svg/d20-black.svg",
			reference: "",
			options: {}
		});

		this.mapType = this.mapType === "default" ? "custom" : this.mapType;
		this.map = newMap;
		this.render();
	}

	_onRemoveRow(event) {
		event.preventDefault();
		this.map = this.updatedMap;
		const row = event.currentTarget.name.match(/\d+$/)[0];

		foundry.applications.api.DialogV2.confirm({
			window: { title: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.ConfirmDeleteTitle") },
			content: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.ConfirmDeleteContent"),
			yes: {
				icon: "fa fa-check",
				callback: async () => {
					const newMap = foundry.utils.deepClone(this.map);
					newMap.splice(row, 1);
					this.map = newMap;
					this.render();
				}
			},
			no: { icon: "fa fa-times" }
		});
	}

	_onChangeSortOrder(event) {
		event.preventDefault();
		const anchor = event.currentTarget;
		const liRow = anchor?.closest("li");
		const rowNumber = parseInt(liRow?.dataset.mappingRow);
		const type = anchor?.className;
		const newMap = foundry.utils.deepClone(this.map);
		const mappingRow = newMap?.splice(rowNumber, 1) ?? [];
		let newIndex = -1;

		switch (type) {
			case "move-up":
				newIndex = rowNumber - 1;
				break;
			case "move-down":
				newIndex = rowNumber + 1;
				break;
			default:
				break;
		}

		if (newIndex <= -1) return;

		newMap.splice(newIndex, 0, ...mappingRow);
		this.map = newMap;
		this.render();
	}

	_onClickSortButton(event) {
		switch (this.sortDirection) {
			case "": this.sortDirection = "asc"; break;
			case "asc": this.sortDirection = "desc"; break;
			case "desc": this.sortDirection = ""; break;
			default: break;
		}
		return this.render();
	}

	_sortMapByName(map, direction) {
		return sortByName(map, direction);
	}

	_onRestoreDefaults(event) {
		event.preventDefault();
		foundry.applications.api.DialogV2.confirm({
			window: { title: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.RestoreDefaultsTitle") },
			content: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.RestoreDefaultsContent"),
			yes: {
				icon: "fas fa-check",
				callback: () => { this._restoreDefaults(); }
			},
			no: { icon: "fas fa-times" }
		});
	}

	_onResetForm(event) {
		foundry.applications.api.DialogV2.confirm({
			window: { title: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.ResetFormTitle") },
			content: game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.ResetFormContent"),
			yes: {
				icon: "fa fa-check",
				callback: () => {
					this.map = this.initialMap;
					this.render();
				}
			},
			no: { icon: "fa fa-times" }
		});
	}

	async _onDrop(event) {
		event.preventDefault();
		const eventData = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
		const link = await foundry.applications.ux.TextEditor.implementation.getContentLink(eventData);
		if (link) {
			const targetInput = event.currentTarget.querySelector("input");
			const existing = targetInput.value ? targetInput.value.split(" ").filter(Boolean) : [];
			if (!existing.includes(eventData.uuid)) {
				existing.push(eventData.uuid);
				targetInput.value = existing.join(" ");
			}
			return targetInput.dispatchEvent(new Event("change"));
		}
		return ui.notifications.error(game.i18n.localize("IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.ConditionLab.BadReference"));
	}

	_onClickMacroConfig(event) {
		const rowLi = event.target.closest("li");
		const conditionId = rowLi ? rowLi.dataset.conditionId : null;
		if (!conditionId) return;
		const condition = this.map.find((c) => c.id === conditionId);
		new EnhancedConditionMacroConfig(condition).render(true);
	}

	_onClickTriggerConfig(event) {
		const rowLi = event.target.closest("li");
		const conditionId = rowLi ? rowLi.dataset.conditionId : null;
		if (!conditionId) return;
		const condition = this.map.find((c) => c.id === conditionId);
		new EnhancedConditionTriggerConfig(condition).render(true);
	}

	_onClickOptionConfig(event) {
		const rowLi = event.target.closest("li");
		const conditionId = rowLi ? rowLi.dataset.conditionId : null;
		if (!conditionId) return;
		const condition = this.map.find((c) => c.id === conditionId);
		const config = new EnhancedConditionOptionConfig(condition);
		config.parentApp = this;
		config.render(true);
	}

	_hasMapChanged() {
		let hasChanged = false;
		const conditionMap = this.updatedMap;

		conditionMap.forEach((entry, index) => {
			const existingEntry = this.initialMap.find((e) => e.id === entry.id) ?? null;
			entry.isNew = !existingEntry;
			entry.isChanged = entry.isNew || index !== this.initialMap?.indexOf(existingEntry);

			if (!entry.isChanged) {
				entry.isChanged = !foundry.utils.isEmpty(foundry.utils.diffObject(existingEntry, entry));
				hasChanged ||= entry.isChanged;
			}
		});

		return hasChanged;
	}

	_hasEntryChanged(entry, existingEntry) {
		const propsToCheck = ["name", "img", "options", "reference", "applyTrigger", "removeTrigger", "activeEffect"];
		return propsToCheck.some((p) => this._hasPropertyChanged(p, existingEntry, entry));
	}

	_hasPropertyChanged(propertyName, original, comparison) {
		const originalValue = original?.[propertyName];
		const comparisonValue = comparison?.[propertyName];
		return (originalValue && !comparisonValue)
			|| (original && JSON.stringify(originalValue) !== JSON.stringify(comparisonValue));
	}

	_onEditImage(event) {
		// The FilePicker callback runs after the click event, when event.currentTarget is already null.
		const img = event.currentTarget;
		const current = img.getAttribute("src");
		const fp = new foundry.applications.apps.FilePicker.implementation({
			current,
			type: "image",
			callback: (path) => {
				img.src = path;
				const iconPath = img.closest(".content1")?.querySelector(".icon-path");
				if (iconPath) iconPath.value = path;
				this.map = this.updatedMap;
				if (this._hasMapChanged()) this.render();
			},
			top: this.position.top + 40,
			left: this.position.left + 10
		});
		return fp.browse();
	}
}
