import { ConditionLab } from "./enhanced-conditions/condition-lab.js";
import { EnhancedConditions } from "./enhanced-conditions/enhanced-conditions.js";
import { prepareMap, selectActiveMap } from "./lib/conditions.js";
import { planTriggers, sameJSON, triggersFromDefaults } from "./lib/defaults.js";
import { effectLayout, effectPosition } from "./lib/effect-layout.js";
import { registerSettings } from "./settings.js";
import { Sidekick } from "./sidekick.js";
import { TrigglerForm } from "./triggler/triggler-form.js";
import { Triggler } from "./triggler/triggler.js";

const MODULE_ID = "ironsworn-impacts";
const TRIGGERS_PATH = "modules/ironsworn-impacts/config/foundry-ironsworn-triggers.json";

/**
 * Whether this client is the one GM that handles world-level work (one active GM per world)
 * @returns {boolean}
 */
function isActiveGM() {
	return game.users.activeGM?.isSelf ?? false;
}

/**
 * Bring an open app to the front, or open a new one
 * @param {string} id      The app id
 * @param {Function} App   The app class
 */
function openApp(id, App) {
	const existing = foundry.applications.instances.get(id);
	if (existing) existing.bringToFront();
	else new App().render(true);
}

/**
 * Lay out a token's status effect icons in a grid sized by the "effectSize" setting
 * Registered as a libWrapper OVERRIDE of Token#_refreshEffects.
 * @this {Token}
 */
function refreshEffects() {
	const { size, rows } = effectLayout(
		game.settings.get(MODULE_ID, "effectSize"),
		canvas.dimensions.uiScale ?? canvas.dimensions.size / 100,
		this.document.height
	);
	const bg = this.effects.bg.clear().beginFill(0x000000, 0.4)
		.lineStyle(1.0, 0x000000);
	let i = 0;
	for (const effect of this.effects.children) {
		if (effect === bg) continue;
		if (effect === this.effects.overlay) {
			const { width, height } = this.document.getSize();
			effect.width = effect.height = Math.min(width * 0.6, height * 0.6);
			effect.position = this.document.getCenterPoint({ x: 0, y: 0 });
			effect.anchor.set(0.5, 0.5);
		} else {
			const { x, y } = effectPosition(i, size, rows);
			effect.width = effect.height = size;
			effect.x = x;
			effect.y = y;
			bg.drawRoundedRect(x + 1, y + 1, size - 2, size - 2, 2);
			i++;
		}
	}
}

/* -------------------------------------------- */
/*                     Init                     */
/* -------------------------------------------- */

Hooks.once("i18nInit", () => {
	registerSettings();

	game.ironswornImpacts = EnhancedConditions;
	// Alias kept for macros written for Condition Lab & Triggler; the two modules can't be active together.
	game.clt = EnhancedConditions;
	ui.ironswornImpacts = {};

	Sidekick.loadTemplates();

	game.keybindings.register(MODULE_ID, "openConditionLab", {
		name: "IRONSWORN_IMPACTS.KEYBINDINGS.openConditionLab.name",
		onDown: () => openApp(ConditionLab.DEFAULT_OPTIONS.id, ConditionLab),
		restricted: true,
		precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL
	});
	game.keybindings.register(MODULE_ID, "openTriggler", {
		name: "IRONSWORN_IMPACTS.KEYBINDINGS.openTriggler.name",
		onDown: () => openApp(TrigglerForm.DEFAULT_OPTIONS.id, TrigglerForm),
		restricted: true,
		precedence: CONST.KEYBINDING_PRECEDENCE.NORMAL
	});

	if (game.settings.settings.has(`${MODULE_ID}.effectSize`)) {
		try {
			libWrapper.register(
				MODULE_ID,
				"foundry.canvas.placeables.Token.prototype._refreshEffects",
				refreshEffects,
				"OVERRIDE"
			);
		} catch(error) {
			console.warn("Ironsworn Impacts | Another module already lays out token effects; effect size is disabled.", error);
		}
	}
});

/* -------------------------------------------- */
/*                     Ready                    */
/* -------------------------------------------- */

Hooks.once("ready", async () => {
	const api = game.ironswornImpacts;
	api.CoreStatusEffects = [...CONFIG.statusEffects].map((effect) => foundry.utils.deepClone(effect));

	const [mapFile, triggersFile] = await Promise.all([
		EnhancedConditions._loadDefaultMapFile(),
		Sidekick.fetchJson(TRIGGERS_PATH)
	]);
	const defaultMap = mapFile?.system === game.system.id ? prepareMap(mapFile.map) : [];
	const storedMapType = game.settings.get(MODULE_ID, "conditionMapType");
	const storedMap = game.settings.get(MODULE_ID, "activeConditionMap");
	const { map, mapType } = selectActiveMap({ mapType: storedMapType, storedMap, defaultMap });

	api.conditions = map;
	EnhancedConditions._updateStatusEffects(map);

	if (!isActiveGM()) return;
	if (!defaultMap.length) {
		console.warn("Ironsworn Impacts | The default condition map could not be loaded; keeping the stored map.");
		return;
	}

	const defaultMaps = defaultMap.length ? { [game.system.id]: defaultMap } : {};
	if (!sameJSON(game.settings.get(MODULE_ID, "defaultConditionMaps"), defaultMaps)) {
		await game.settings.set(MODULE_ID, "defaultConditionMaps", defaultMaps);
	}
	if (mapType !== storedMapType) await game.settings.set(MODULE_ID, "conditionMapType", mapType);
	if (!sameJSON(map, storedMap)) await game.settings.set(MODULE_ID, "activeConditionMap", map);

	const versions = game.settings.get(MODULE_ID, "defaultsVersion") ?? {};
	if (triggersFile?.system === game.system.id) {
		const triggers = planTriggers({
			stored: game.settings.get(MODULE_ID, "storedTriggers"),
			defaults: triggersFromDefaults(triggersFile),
			defaultsVersion: triggersFile.version ?? 0,
			seededVersion: versions.triggers ?? null
		});
		if (triggers) await game.settings.set(MODULE_ID, "storedTriggers", triggers);
	}
	const newVersions = { map: mapFile?.version ?? 0, triggers: triggersFile?.version ?? 0 };
	if (!sameJSON(versions, newVersions)) await game.settings.set(MODULE_ID, "defaultsVersion", newVersions);

	// v14: condition effects created before this version default to CONDITIONAL and stay hidden; show them always.
	if (CONST.ACTIVE_EFFECT_SHOW_ICON !== undefined) {
		const actors = new Set(game.actors);
		for (const scene of game.scenes) {
			for (const token of scene.tokens) if (!token.actorLink && token.actor) actors.add(token.actor);
		}
		for (const actor of actors) {
			const updates = actor.effects
				.filter((e) => e.getFlag(MODULE_ID, "conditionId") && e.showIcon !== CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS)
				.map((e) => ({ _id: e.id, showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS }));
			if (updates.length) await actor.updateEmbeddedDocuments("ActiveEffect", updates);
		}
	}
});

/* -------------------------------------------- */
/*                   Documents                  */
/* -------------------------------------------- */

Hooks.on("updateActor", (actor, update, options, userId) => {
	// Only the client that made the change evaluates triggers, so each trigger runs once.
	if (game.userId !== userId) return;
	Triggler._processUpdate(actor, update, "system");
});

// One client (the active GM) runs condition options and macros, whoever created or deleted the effect.
Hooks.on("createActiveEffect", (effect) => {
	if (isActiveGM()) EnhancedConditions._processActiveEffectChange(effect, "create");
});

Hooks.on("deleteActiveEffect", (effect) => {
	if (isActiveGM()) EnhancedConditions._processActiveEffectChange(effect, "delete");
});

/* -------------------------------------------- */
/*                      UI                      */
/* -------------------------------------------- */

Hooks.on("renderSettingsConfig", (app, html) => {
	const trigglerMenu = html.querySelector(`button[data-key="${MODULE_ID}.trigglerMenu"]`);
	const exclamationMark = trigglerMenu?.children[0];
	if (!exclamationMark) return;
	exclamationMark.style.margin = "0 -6px";
	const rightChevron = document.createElement("i");
	rightChevron.classList.add("fas", "fa-angle-right");
	trigglerMenu.insertBefore(rightChevron, exclamationMark);
	const leftChevron = document.createElement("i");
	leftChevron.classList.add("fas", "fa-angle-left");
	exclamationMark.after(leftChevron);
});

Hooks.on("renderMacroConfig", (app, html) => {
	const macro = app.document;
	const typeGroup = html.querySelector("select[name='type']")?.closest(".form-group");
	if (!macro || !typeGroup) return;

	const select = foundry.applications.fields.createSelectInput({
		name: `flags.${MODULE_ID}.macroTrigger`,
		options: game.settings.get(MODULE_ID, "storedTriggers"),
		value: macro.getFlag(MODULE_ID, "macroTrigger"),
		blank: "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.MacroConfig.NoTriggerSet",
		localize: true,
		sort: true,
		valueAttr: "id",
		labelAttr: "text"
	});
	const label = document.createElement("label");
	label.textContent = game.i18n.localize("IRONSWORN_IMPACTS.Trigger");
	const wrapper = document.createElement("div");
	wrapper.classList.add("form-group");
	wrapper.append(label, select);
	typeGroup.after(wrapper);
});

Hooks.on("renderCombatTracker", (app, html) => {
	for (const element of html.querySelectorAll("img.token-effect")) {
		const src = element.getAttribute("src");
		const conditions = EnhancedConditions.getConditionsByIcon(src);
		const statusEffect = CONFIG.statusEffects.find((e) => e.img === src);
		if (conditions.length) element.dataset.tooltip = conditions[0];
		else if (statusEffect?.name) element.dataset.tooltip = game.i18n.localize(statusEffect.name);
	}
});
