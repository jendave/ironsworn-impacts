import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const root = process.cwd();

/**
 * Parse a JSON file relative to the repository root
 * @param {string} file The path
 * @returns {*}
 */
export function readJSON(file) {
	return JSON.parse(readFileSync(path.join(root, file), "utf8"));
}

/**
 * Flatten nested translation objects into dotted keys
 * @param {object} object The object
 * @param {string} [prefix]
 * @param {object} [out]
 * @returns {object}
 */
export function flatten(object, prefix = "", out = {}) {
	for (const [key, value] of Object.entries(object)) {
		if (value && typeof value === "object") flatten(value, `${prefix}${key}.`, out);
		else out[`${prefix}${key}`] = value;
	}
	return out;
}

/**
 * Every file under a directory, relative to the repository root
 * @param {string} dir The directory
 * @returns {string[]}
 */
export function listFiles(dir) {
	return readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => path.relative(root, path.join(entry.parentPath ?? entry.path, entry.name)));
}

/**
 * The documents in a compendium pack source directory
 * @param {string} pack The directory name under json-packs/
 * @returns {object[]}
 */
export function packDocuments(pack) {
	return listFiles(`json-packs/${pack}`).filter((f) => f.endsWith(".json")).map((f) => readJSON(f));
}

export const MODEL = readJSON("test/fixtures/ironsworn-model.json");
export const DEFAULT_MAP = readJSON("src/config/foundry-ironsworn-impacts.json");
export const DEFAULT_TRIGGERS = readJSON("src/config/foundry-ironsworn-triggers.json");
export const MANIFEST = readJSON("src/module.json");
