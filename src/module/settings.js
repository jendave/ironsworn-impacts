import { ConditionLab } from "./enhanced-conditions/condition-lab.js";
import { EnhancedConditions } from "./enhanced-conditions/enhanced-conditions.js";
import { TrigglerForm } from "./triggler/triggler-form.js";

/**
 * Registers the module's settings.
 */
export function registerSettings() {
	/* -------------------------------------------- */
	/*            Setting Configuration             */
	/* -------------------------------------------- */

	game.settings.register("ironsworn-impacts", "removeDefaultEffects", {
		name: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.RemoveDefaultEffectsN",
		hint: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.RemoveDefaultEffectsH",
		scope: "world",
		type: Boolean,
		config: true,
		default: true,
		onChange: () => {
			EnhancedConditions._updateStatusEffects();
		}
	});

	game.settings.register("ironsworn-impacts", "showSortDirectionDialog", {
		name: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.ShowSortDirectionDialogN",
		hint: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.ShowSortDirectionDialogH",
		scope: "world",
		type: Boolean,
		config: true,
		default: true
	});



	/* -------------------------------------------- */
	/*              EnhancedConditions              */
	/* -------------------------------------------- */

	game.settings.registerMenu("ironsworn-impacts", "enchantedConditionsMenu", {
		name: "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.Title",
		label: "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.Title",
		hint: "IRONSWORN_IMPACTS.ENHANCED_CONDITIONS.Lab.Hint",
		icon: "fas fa-flask",
		type: ConditionLab,
		restricted: true
	});


	game.settings.register("ironsworn-impacts", "conditionMapType", {
		name: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.MapTypeN",
		hint: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.MapTypeH",
		scope: "world",
		type: String,
		default: "",
		choices: {
			default: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.MapType.Choices.default",
			custom: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.MapType.Choices.custom",
			other: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.MapType.Choices.other"
		},
		config: false,
		apiOnly: true
	});

	game.settings.register("ironsworn-impacts", "defaultConditionMaps", {
		name: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.DefaultMapsN",
		hint: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.DefaultMapsH",
		scope: "world",
		type: Object,
		default: {},
		config: false
	});

	game.settings.register("ironsworn-impacts", "activeConditionMap", {
		name: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.ActiveConditionMapN",
		hint: "IRONSWORN_IMPACTS.SETTINGS.EnhancedConditions.ActiveConditionMapH",
		scope: "world",
		type: Object,
		default: [],
		onChange: (conditionMap) => {
			EnhancedConditions._updateStatusEffects(conditionMap);

			if (game.ironswornImpacts) game.ironswornImpacts.conditions = conditionMap;
		}
	});

	/* -------------------------------------------- */
	/*                 TokenUtility                 */
	/* -------------------------------------------- */

	if (!game.modules.get("status-halo")?.active && !game.modules.get("illandril-token-hud-scale")?.active) {
		game.settings.register("ironsworn-impacts", "effectSize", {
			name: "IRONSWORN_IMPACTS.SETTINGS.TokenUtility.TokenEffectSizeN",
			hint: "IRONSWORN_IMPACTS.SETTINGS.TokenUtility.TokenEffectSizeH",
			default: "medium",
			scope: "client",
			type: String,
			choices: {
				small: "IRONSWORN_IMPACTS.SETTINGS.TokenUtility.TokenEffectSize.choices.small",
				medium: "IRONSWORN_IMPACTS.SETTINGS.TokenUtility.TokenEffectSize.choices.medium",
				large: "IRONSWORN_IMPACTS.SETTINGS.TokenUtility.TokenEffectSize.choices.large",
				xLarge: "IRONSWORN_IMPACTS.SETTINGS.TokenUtility.TokenEffectSize.choices.xLarge"
			},
			config: true,
			onChange: () => {
				canvas.draw();
			}
		});
	}

	/* -------------------------------------------- */
	/*                    Triggler                  */
	/* -------------------------------------------- */

	game.settings.registerMenu("ironsworn-impacts", "trigglerMenu", {
		name: "IRONSWORN_IMPACTS.SETTINGS.Triggler.TriggersN",
		label: "IRONSWORN_IMPACTS.SETTINGS.Triggler.TriggersN",
		hint: "IRONSWORN_IMPACTS.SETTINGS.Triggler.TriggersH",
		icon: "fas fa-exclamation",
		type: TrigglerForm,
		restricted: true
	});

	game.settings.register("ironsworn-impacts", "storedTriggers", {
		name: "IRONSWORN_IMPACTS.SETTINGS.Triggler.TriggersN",
		hint: "IRONSWORN_IMPACTS.SETTINGS.Triggler.TriggersH",
		scope: "world",
		type: Object,
		default: []
	});

	game.settings.register("ironsworn-impacts", "defaultsVersion", {
		scope: "world",
		type: Object,
		default: {},
		config: false
	});
}
