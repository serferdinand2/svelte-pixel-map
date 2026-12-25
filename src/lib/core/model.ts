/**
 * Works out, once per set of options, everything a renderer draws: each series' domain and
 * legend, and each country's cells, strengths, hatching and words.
 */

import type {
	CellShape,
	CountryModel,
	MapModel,
	MapOptions,
	Mark,
	PixelGrid,
	SeriesModel
} from '../types.js';
import { DEFAULT_FLOOR, DEFAULT_GAP, DEFAULT_STEPS } from './constants.js';
import {
	anchorPercent,
	cellsPath,
	clipRuns,
	hatchInset,
	hatchPath,
	mergeRuns,
	nearestCell
} from './geometry.js';
import {
	clamp,
	createScale,
	isScale,
	isValue,
	legendStops,
	strength,
	type Scale
} from './scale.js';

/** How a value reads when its series gives no `format`: `1234.5` as `1,234.5`. */
export function defaultFormat(value: number): string {
	return value.toLocaleString('en');
}

/** A country as the model sees it once `remap` has run. */
interface Territory {
	name: string;
	runs: readonly number[];
	anchor: readonly [number, number];
}

/** The countries on the map after `remap`, and where each remapped code now points. */
interface Territories {
	/** The map's codes, in the grid's order. */
	codes: string[];
	byCode: Map<string, Territory>;
	/** A code `remap` took off the map, to the code its cells and values went to. */
	moved: Map<string, string>;
}

/** The cells `bounds` keeps: from `col`, `row`, `cols` across and `rows` down. */
interface Window {
	col: number;
	row: number;
	cols: number;
	rows: number;
}

/**
 * Builds the model both renderers draw from. Throws a `TypeError` for a missing `grid`, a
 * `series` that isn't an array, an unknown `scale` or a `bounds` that isn't four numbers.
 * Neither the grid nor the data is changed.
 */
export function createMapModel(options: MapOptions): MapModel {
	if (typeof options?.grid?.countries !== 'object' || options.grid.countries === null) {
		throw new TypeError('createMapModel: `grid` is required (a PixelGrid, such as `world`)');
	}
	if (!Array.isArray(options.series)) {
		throw new TypeError('createMapModel: `series` must be an array of series');
	}
	const scaleKind: unknown = options.scale ?? 'linear';
	if (!isScale(scaleKind)) {
		const given = typeof scaleKind === 'string' ? `"${scaleKind}"` : String(scaleKind);
		throw new TypeError(
			`createMapModel: \`scale\` must be 'linear', 'sqrt', 'log', 'quantile' or a function, not ${given}`
		);
	}

	const { grid } = options;
	const steps = Math.max(0, Math.round(finiteOr(options.steps, DEFAULT_STEPS)));
	const floor = clamp(finiteOr(options.floor, DEFAULT_FLOOR), 0, 0.95);
	const gap = clamp(finiteOr(options.gap, DEFAULT_GAP), 0, 0.9);
	const shape: CellShape = options.shape === 'round' ? 'round' : 'square';

	const territories = applyRemap(grid, options.remap);
	const view = windowOf(grid, options.bounds);
	if (view) crop(territories, view);
	const cols = view ? view.cols : grid.cols;
	const rows = view ? view.rows : grid.rows;
	const valuesBySeries = options.series.map((series) => collectValues(series.data, territories));

	const scales: Scale[] = [];
	const series: SeriesModel[] = options.series.map((input, index) => {
		const values = valuesBySeries[index];
		const min = finiteOr(input.min, 0);
		let largest = -Infinity;
		let hasData = false;
		for (const value of values.values()) {
			if (value > largest) largest = value;
			if (value > min) hasData = true;
		}
		const max = finiteOr(input.max, largest === -Infinity ? min : largest);
		const scale = createScale(scaleKind, values.values(), min, max);
		scales.push(scale);
		return {
			index,
			label: String(input.label ?? ''),
			color: typeof input.color === 'string' ? input.color : null,
			min,
			max,
			hasData,
			stops: legendStops(scale, steps, floor),
			format: typeof input.format === 'function' ? input.format : defaultFormat
		};
	});

	const inset = hatchInset(gap, shape);
	const countries = territories.codes.map((code): CountryModel => {
		const { name, runs, anchor } = territories.byCode.get(code)!;
		const values: (number | null)[] = [];
		const marks: Mark[] = [];
		let words = '';
		for (let i = 0; i < series.length; i++) {
			const value = valuesBySeries[i].get(code);
			if (value === undefined) {
				values.push(null);
				continue;
			}
			values.push(value);
			const { label, format } = series[i];
			words += (words ? ', ' : `${name}: `) + (label ? `${label} ${format(value)}` : format(value));
			const t = strength(scales[i].position(value), steps, floor);
			if (t > 0) marks.push({ series: i, t });
		}
		// Strongest first; on a tie, the earlier series.
		marks.sort((a, b) => b.t - a.t || a.series - b.series);
		const hatch = marks.slice(1, 3);
		return {
			code,
			name,
			d: cellsPath(runs),
			anchor: anchorPercent(anchor, cols, rows),
			values,
			fill: marks[0] ?? null,
			hatch,
			hatchD: [
				hatch[0] ? hatchPath(runs, 'rise', inset) : '',
				hatch[1] ? hatchPath(runs, 'fall', inset) : ''
			],
			label: words || name
		};
	});

	return { cols, rows, gap, shape, series, countries };
}

/**
 * The window of cells `bounds` asks for, snapped outward to whole cells and held inside the
 * grid, or null without `bounds`. It is never empty: a window off the grid keeps the nearest
 * row and column.
 */
function windowOf(grid: PixelGrid, bounds: MapOptions['bounds']): Window | null {
	if (bounds === undefined || bounds === null) return null;
	if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(isValue)) {
		throw new TypeError(
			'createMapModel: `bounds` must be four numbers, [west, south, east, north] in degrees'
		);
	}
	const [west, south, east, north] = bounds as readonly number[];
	// A hair inside each edge, so that a bound on a cell's edge doesn't take the next cell in.
	const hair = 1e-9;
	const col = clamp(Math.floor((west - grid.west) / grid.step + hair), 0, grid.cols - 1);
	const row = clamp(Math.floor((grid.north - north) / grid.step + hair), 0, grid.rows - 1);
	const colEnd = clamp(Math.ceil((east - grid.west) / grid.step - hair), col + 1, grid.cols);
	const rowEnd = clamp(Math.ceil((grid.north - south) / grid.step - hair), row + 1, grid.rows);
	return { col, row, cols: colEnd - col, rows: rowEnd - row };
}

/**
 * Cuts every country down to the window, in place: its cells move so that the window's corner
 * is 0, 0, its anchor follows (or goes to its nearest cell still drawn), and a country with no
 * cell inside leaves the map.
 */
function crop(territories: Territories, view: Window) {
	const kept: string[] = [];
	for (const code of territories.codes) {
		const { name, runs, anchor } = territories.byCode.get(code)!;
		const clipped = clipRuns(runs, view.col, view.row, view.col + view.cols, view.row + view.rows);
		const at = nearestCell(clipped, anchor[0] - view.col, anchor[1] - view.row);
		if (!at) {
			territories.byCode.delete(code);
			continue;
		}
		territories.byCode.set(code, { name, runs: clipped, anchor: at });
		kept.push(code);
	}
	territories.codes = kept;
}

/** `value` when it is a finite number, else `fallback`. */
function finiteOr(value: number | undefined, fallback: number): number {
	return isValue(value) ? value : fallback;
}

/**
 * Applies `remap` pair by pair, in its own order: a code on the map that points at another
 * country gives it its cells and leaves the map; one that points at a code not on the map is
 * renamed to it, in place. Pairs whose left-hand code isn't on the map, or that point at
 * themselves, do nothing.
 */
function applyRemap(grid: PixelGrid, remap: Record<string, string> | undefined): Territories {
	const codes = Object.keys(grid.countries);
	const byCode = new Map<string, Territory>();
	for (const code of codes) byCode.set(code, grid.countries[code]);
	const moved = new Map<string, string>();
	if (!remap) return { codes, byCode, moved };

	for (const [left, right] of Object.entries(remap)) {
		const from = left.toUpperCase();
		const to = String(right).toUpperCase();
		const source = byCode.get(from);
		if (!source || from === to) continue;

		const target = byCode.get(to);
		if (target) {
			byCode.set(to, {
				name: target.name,
				anchor: target.anchor,
				runs: mergeRuns(target.runs, source.runs)
			});
			codes.splice(codes.indexOf(from), 1);
		} else {
			byCode.set(to, source);
			codes[codes.indexOf(from)] = to;
		}
		byCode.delete(from);
		// Codes moved into `from` earlier follow it on.
		for (const [code, destination] of moved) if (destination === from) moved.set(code, to);
		moved.set(from, to);
	}
	return { codes, byCode, moved };
}

/**
 * A series' values by the map's codes: keys upper-cased, values of a remapped code (or of two
 * keys that differ only in case) added together, and keys not on the map left out.
 */
function collectValues(
	data: Record<string, number | null | undefined> | undefined,
	territories: Territories
): Map<string, number> {
	const values = new Map<string, number>();
	if (!data) return values;
	for (const key of Object.keys(data)) {
		const value = data[key];
		if (!isValue(value)) continue;
		const upper = key.toUpperCase();
		const code = territories.byCode.has(upper) ? upper : territories.moved.get(upper);
		// Not on the map, or moved to a country `bounds` leaves out.
		if (code === undefined || !territories.byCode.has(code)) continue;
		values.set(code, (values.get(code) ?? 0) + value);
	}
	return values;
}
