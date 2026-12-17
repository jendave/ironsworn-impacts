#!/usr/bin/env node
/**
 * Build the module code into dist/. Compendium packs are compiled afterwards by script/build-packs.
 *
 * The module ships native ES modules that Foundry loads directly, so there is no bundling step.
 * The build validates the source, then stages it with the top-level docs:
 *
 *   - src/module.json parses, has the required fields and every file it references exists
 *   - every pack in module.json has a JSON source directory in json-packs/, and every pack folder names real packs
 *   - relationship compatibility entries are objects, as Foundry's manifest schema expects
 *   - every relative import in src/ resolves to a file
 *   - JSON files in src/ parse
 *   - no template has a <form> root (the apps render into their own <form>; a nested form submits nothing)
 *   - no pack source carries a user id from the world it was exported from (`ownership` beyond `default`, or
 *     `_stats.lastModifiedBy`)
 *
 * Usage: node script/build.mjs [--watch]
 */
import { cp, mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import { watch } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const dist = path.join(root, "dist");
const packSources = path.join(root, "json-packs");
const DOCS = ["README.md", "CHANGELOG.md", "LICENSE"];
const IGNORED = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

/**
 * Whether a file or directory exists
 * @param {string} file The path
 * @returns {Promise<boolean>}
 */
async function exists(file) {
	try {
		await stat(file);
		return true;
	} catch {
		return false;
	}
}

/**
 * Every file under a directory
 * @param {string} dir The directory
 * @returns {Promise<string[]>}
 */
async function listFiles(dir) {
	const entries = await readdir(dir, { withFileTypes: true, recursive: true });
	return entries
		.filter((entry) => entry.isFile() && !IGNORED.has(entry.name))
		.map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));
}

/**
 * Parse a JSON file, recording a problem when it is invalid
 * @param {string} file     The file
 * @param {string[]} errors Problems found so far
 * @returns {Promise<object|null>}
 */
async function readJSON(file, errors) {
	try {
		return JSON.parse(await readFile(file, "utf8"));
	} catch(error) {
		errors.push(`${path.relative(root, file)}: invalid JSON (${error.message})`);
		return null;
	}
}

/**
 * Validate the manifest
 * @param {object} manifest The parsed module.json
 * @param {string[]} errors Problems found so far
 */
async function validateManifest(manifest, errors) {
	for (const field of ["id", "title", "version", "compatibility", "esmodules"]) {
		if (!manifest[field]) errors.push(`module.json: missing "${field}"`);
	}
	const referenced = [
		...(manifest.esmodules ?? []),
		...(manifest.scripts ?? []),
		...(manifest.styles ?? []),
		...(manifest.languages ?? []).map((lang) => lang.path)
	];
	for (const file of referenced) {
		if (!(await exists(path.join(src, file)))) errors.push(`module.json references missing file "${file}"`);
	}

	const packNames = new Set();
	for (const pack of manifest.packs ?? []) {
		packNames.add(pack.name);
		const source = path.join(packSources, path.basename(pack.path ?? ""));
		if (!(await exists(source))) errors.push(`module.json pack "${pack.name}" has no source in json-packs/`);
	}
	for (const folder of manifest.packFolders ?? []) {
		for (const name of folder.packs ?? []) {
			if (!packNames.has(name)) errors.push(`module.json pack folder "${folder.name}" lists unknown pack "${name}"`);
		}
	}

	for (const [kind, relations] of Object.entries(manifest.relationships ?? {})) {
		for (const relation of Array.isArray(relations) ? relations : []) {
			const { compatibility } = relation;
			if (compatibility !== undefined && (typeof compatibility !== "object" || Array.isArray(compatibility))) {
				errors.push(`module.json: relationships.${kind} "${relation.id}" compatibility must be an object`);
			}
		}
	}
}

/**
 * Record any user id a pack document carries from the world it was exported from, in it or anything embedded in it
 * @param {unknown} node    A parsed document, or part of one
 * @param {string} where    The file, for messages
 * @param {string[]} errors Problems found so far
 */
function checkPersonalIds(node, where, errors) {
	if (Array.isArray(node)) {
		for (const child of node) checkPersonalIds(child, where, errors);
		return;
	}
	if (!node || typeof node !== "object") return;
	const users = Object.keys(node.ownership ?? {}).filter((key) => key !== "default");
	if (users.length) errors.push(`${where}: ownership names user ${users.join(", ")}; keep only "default"`);
	if (node._stats?.lastModifiedBy) errors.push(`${where}: _stats.lastModifiedBy is ${node._stats.lastModifiedBy}`);
	for (const value of Object.values(node)) checkPersonalIds(value, where, errors);
}

/**
 * Validate the source tree
 * @returns {Promise<string[]>} Human-readable problems; empty when the source is valid
 */
export async function validate() {
	const errors = [];
	const manifest = await readJSON(path.join(src, "module.json"), errors);
	if (manifest) await validateManifest(manifest, errors);

	const files = await listFiles(src);
	for (const file of files.filter((f) => f.endsWith(".json"))) await readJSON(file, errors);

	// `import x from "./a.js"`, `export * from "./a.js"`, `import "./a.js"` and `import("./a.js")`.
	const importPattern = /(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\s*\(?\s*['"](\.[^'"]+)['"]/g;
	for (const file of files.filter((f) => f.endsWith(".js"))) {
		const code = await readFile(file, "utf8");
		for (const match of code.matchAll(importPattern)) {
			const target = path.resolve(path.dirname(file), match[1] ?? match[2]);
			if (!(await exists(target))) {
				errors.push(`${path.relative(root, file)}: import "${match[1] ?? match[2]}" does not exist`);
			}
		}
	}

	for (const file of files.filter((f) => /\.(hbs|html)$/.test(f) && !f.endsWith("import-conditions.html"))) {
		const html = (await readFile(file, "utf8")).trimStart();
		if (/^<form[\s>]/i.test(html)) {
			errors.push(`${path.relative(root, file)}: root element is <form>; use <div> (the app is already a form)`);
		}
	}

	if (await exists(packSources)) {
		for (const file of (await listFiles(packSources)).filter((f) => f.endsWith(".json"))) {
			const doc = await readJSON(file, errors);
			if (doc) checkPersonalIds(doc, path.relative(root, file), errors);
		}
	}

	return errors;
}

/**
 * Validate and stage the module code into dist/ (packs are left to script/build-packs)
 * @returns {Promise<void>}
 */
export async function build() {
	const errors = await validate();
	if (errors.length) throw new Error(`Build failed:\n  - ${errors.join("\n  - ")}`);

	await mkdir(dist, { recursive: true });
	for (const entry of await readdir(dist)) {
		if (entry !== "packs") await rm(path.join(dist, entry), { recursive: true, force: true });
	}
	await cp(src, dist, { recursive: true, filter: (source) => !IGNORED.has(path.basename(source)) });
	for (const doc of DOCS) {
		const file = path.join(root, doc);
		if (await exists(file)) await cp(file, path.join(dist, doc));
	}
}

/**
 * Run one build and report the result
 * @returns {Promise<boolean>}
 */
async function runBuild() {
	const started = Date.now();
	try {
		await build();
		console.log(`Built dist/ in ${Date.now() - started}ms`);
		return true;
	} catch(error) {
		console.error(error.message);
		return false;
	}
}

async function main() {
	const ok = await runBuild();
	if (!process.argv.includes("--watch")) process.exit(ok ? 0 : 1);

	console.log("Watching src/ for changes...");
	let pending = null;
	watch(src, { recursive: true }, () => {
		clearTimeout(pending);
		pending = setTimeout(runBuild, 100);
	});
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
