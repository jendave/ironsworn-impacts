import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";

const foundryGlobals = {
	ActiveEffect: "readonly",
	Actor: "readonly",
	canvas: "readonly",
	CONFIG: "readonly",
	CONST: "readonly",
	foundry: "readonly",
	fromUuid: "readonly",
	game: "readonly",
	Hooks: "readonly",
	libWrapper: "readonly",
	TokenDocument: "readonly",
	ui: "readonly"
};

export default defineConfig([
	{ ignores: ["dist/**", "node_modules/**", "coverage/**", "foundry/**"] },
	{
		files: ["**/*.js", "**/*.mjs"],
		plugins: { js },
		extends: ["js/recommended"],
		languageOptions: { ecmaVersion: 2024, sourceType: "module" },
		rules: {
			"max-len": ["error", { code: 120, ignoreUrls: true, ignoreStrings: true, ignoreTemplateLiterals: true }],
			"no-unused-vars": ["error", { args: "none" }],
			"prefer-const": "error",
			"no-var": "error",
			eqeqeq: ["error", "smart"],
			quotes: ["error", "double", { avoidEscape: true }],
			semi: ["error", "always"],
			indent: ["error", "tab", { SwitchCase: 1 }],
			"comma-dangle": ["error", "never"],
			"eol-last": ["error", "always"],
			"no-trailing-spaces": "error",
			"padded-blocks": ["error", "never"]
		}
	},
	{
		files: ["src/**/*.js"],
		languageOptions: { globals: { ...globals.browser, ...foundryGlobals } }
	},
	{
		files: ["script/**/*.mjs", "*.config.js"],
		languageOptions: { globals: globals.node }
	},
	{
		files: ["test/**/*.js"],
		languageOptions: { globals: { ...globals.node, ...foundryGlobals } }
	}
]);
