/**
 * Layout maths for the status effect icons drawn on tokens.
 */

export const EFFECT_SIZES = {
	small: { multiplier: 2, divisor: 5 },
	medium: { multiplier: 2.5, divisor: 4 },
	large: { multiplier: 3.3, divisor: 3 },
	xLarge: { multiplier: 5, divisor: 2 }
};

/**
 * Icon size and icons per column for a token
 * The size follows canvas.dimensions.uiScale, which is the grid size / 100 times the user's UI scale (Foundry v13
 * and v14). "small" matches core's own 20px icons on a 100px grid.
 * @param {string} sizeKey       The "effectSize" setting (small, medium, large, xLarge)
 * @param {number} uiScale       canvas.dimensions.uiScale
 * @param {number} tokenHeight   The token's height in grid units
 * @returns {{size: number, rows: number}}
 */
export function effectLayout(sizeKey, uiScale, tokenHeight) {
	const { multiplier, divisor } = EFFECT_SIZES[sizeKey] ?? EFFECT_SIZES.small;
	const scale = Number.isFinite(uiScale) && uiScale > 0 ? uiScale : 1;
	return {
		size: 10 * multiplier * scale,
		rows: Math.max(1, Math.floor(tokenHeight * divisor))
	};
}

/**
 * Position of the nth icon in the grid of icons
 * @param {number} index The icon index
 * @param {number} size  The icon size
 * @param {number} rows  Icons per column
 * @returns {{x: number, y: number}}
 */
export function effectPosition(index, size, rows) {
	return { x: Math.floor(index / rows) * size, y: (index % rows) * size };
}
