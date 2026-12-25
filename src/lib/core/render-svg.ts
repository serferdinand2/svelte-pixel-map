/**
 * The map as a self-contained SVG file, for places the component can't go: a README, an email,
 * an `<img>`, a server that doesn't run Svelte. Real colours in presentation attributes only: no
 * styles, CSS variables, scripts or ids.
 */

import type { RenderSvgOptions } from '../types.js';
import { mixHex, normalizeHex } from './color.js';
import { BORDER_WIDTH, CELL_DASH, HATCH_WIDTH, PALETTE } from './constants.js';
import { formatNumber } from './geometry.js';
import { createMapModel } from './model.js';

/** The cells of a country with nothing to show, when the caller gives no `land`. */
export const DEFAULT_LAND = '#e4e6ea';

/** The lines between countries, when the caller gives no `border`. */
export const DEFAULT_BORDER = '#6b7280';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

/** `text` made safe for XML text and double-quoted attribute values. */
export function escapeXml(text: string): string {
	return text.replace(/[&<>"]/g, (character) => ENTITIES[character]);
}

/**
 * The map as a complete SVG document. Countries drawn in the same colour share one `<path>`, as
 * do hatch strokes of the same colour and opacity, so a typical file stays small. The cells of
 * places come after the countries, then the borders, then the hatching. Every colour
 * must be hex (`#rgb` or `#rrggbb`); anything else throws a `TypeError`, as do the errors of
 * `createMapModel` and a `width` that isn't a positive number.
 */
export function renderSvg(options: RenderSvgOptions): string {
	const model = createMapModel(options);
	const land = normalizeHex(options.land ?? DEFAULT_LAND);
	const background = options.background == null ? null : normalizeHex(options.background);
	const colors = model.series.map((series, i) =>
		normalizeHex(series.color ?? options.colors?.[i] ?? PALETTE[i % PALETTE.length].light)
	);

	// Path data by colour (and, for hatching, opacity), in the order each first appears.
	const cells = new Map<string, string>();
	// The cells of places are drawn after every country, over the land they stand on.
	const placeCells = new Map<string, string>();
	const hatches = new Map<string, { color: string; opacity: string; d: string }>();
	for (const piece of [...model.countries, ...model.places]) {
		const { fill } = piece;
		const isPlace = 'key' in piece;
		if (!isPlace || fill) {
			const color = fill ? mixHex(land, colors[fill.series], fill.t) : land;
			const into = isPlace ? placeCells : cells;
			into.set(color, (into.get(color) ?? '') + piece.d);
		}

		piece.hatch.forEach((mark, k) => {
			const d = piece.hatchD[k];
			if (!d) return;
			const color = colors[mark.series];
			const opacity = formatNumber(0.55 + 0.45 * mark.t);
			const key = `${color} ${opacity}`;
			const group = hatches.get(key);
			if (group) group.d += d;
			else hatches.set(key, { color, opacity, d });
		});
	}

	const { cols, rows } = model;
	let root = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols} ${rows}" role="img"`;
	if (options.width !== undefined) {
		const { width } = options;
		if (!(typeof width === 'number' && Number.isFinite(width) && width > 0)) {
			throw new TypeError(`renderSvg: \`width\` must be a positive number, not ${String(width)}`);
		}
		root += ` width="${formatNumber(width)}" height="${Math.round((width * rows) / cols)}"`;
	}
	const title = typeof options.title === 'string' && options.title !== '' ? options.title : null;
	if (title !== null) root += ` aria-label="${escapeXml(title)}"`;

	const lines = [`${root}>`];
	if (title !== null) lines.push(`<title>${escapeXml(title)}</title>`);
	if (background !== null) {
		lines.push(`<rect width="${cols}" height="${rows}" fill="${background}"/>`);
	}

	const cellWidth = formatNumber(1 - model.gap, 4);
	const linecap = model.shape === 'round' ? 'round' : 'square';
	for (const [color, d] of [...cells, ...placeCells]) {
		if (!d) continue;
		lines.push(
			`<path fill="none" stroke="${color}" stroke-width="${cellWidth}" stroke-dasharray="${CELL_DASH}" stroke-linecap="${linecap}" d="${d}"/>`
		);
	}
	if (model.borders) {
		const border = normalizeHex(options.border ?? DEFAULT_BORDER);
		lines.push(
			`<path fill="none" stroke="${border}" stroke-width="${BORDER_WIDTH}" stroke-linecap="square" d="${model.borders}"/>`
		);
	}
	for (const { color, opacity, d } of hatches.values()) {
		lines.push(
			`<path fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${HATCH_WIDTH}" stroke-linecap="butt" d="${d}"/>`
		);
	}
	lines.push('</svg>');
	return lines.join('\n');
}
