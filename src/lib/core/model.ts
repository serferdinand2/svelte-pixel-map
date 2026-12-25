/**
 * Works out, once per set of options, everything a renderer draws: each series' domain and
 * legend, each country's cells, strengths, hatching and words, the cells that points fall in,
 * and the lines between countries.
 */

import type {
	CellShape,
	CountryModel,
	MapModel,
	MapOptions,
	MapPoint,
	Mark,
	PixelGrid,
	PlaceModel,
	SeriesModel
} from '../types.js';
import { DEFAULT_FLOOR, DEFAULT_GAP, DEFAULT_STEPS } from './constants.js';
import {
	anchorPercent,
	bordersPath,
	cellsPath,
	clipRuns,
	formatNumber,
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
	// A series with `points` is drawn cell by cell, unless `precision` asks for whole countries.
	const byCell = options.precision !== 'country';
	const pointed = options.series.map((input) => Array.isArray(input.points));
	const owner =
		options.borders === true || pointed.some(Boolean) ? ownerOf(territories, cols, rows) : null;

	/** Each series' value by country, and for a series drawn cell by cell, by cell as well. */
	const valuesBySeries: Map<string, number>[] = [];
	const cellsBySeries: (Map<number, number> | null)[] = [];
	/** The points that fell in each cell that is drawn as a place. */
	const pointsByCell = new Map<number, MapPoint[]>();
	options.series.forEach((input, i) => {
		if (!pointed[i] || !owner) {
			valuesBySeries.push(collectValues(input.data, territories));
			cellsBySeries.push(null);
			return;
		}
		const totals = new Map<string, number>();
		const cells = new Map<number, number>();
		for (const point of input.points!) {
			const value = point?.value ?? 1;
			if (!isValue(value)) continue;
			const index = cellOf(point, grid, view, owner, cols, rows);
			if (index < 0) continue;
			const k = owner[index];
			if (k !== 0) {
				const code = territories.codes[k - 1];
				totals.set(code, (totals.get(code) ?? 0) + value);
			}
			if (!byCell) continue;
			cells.set(index, (cells.get(index) ?? 0) + value);
			const here = pointsByCell.get(index);
			if (here) here.push(point);
			else pointsByCell.set(index, [point]);
		}
		valuesBySeries.push(totals);
		cellsBySeries.push(byCell ? cells : null);
	});

	const scales: Scale[] = [];
	const series: SeriesModel[] = options.series.map((input, index) => {
		// What the series is drawn by sets its range: its cells, or its countries.
		const values = cellsBySeries[index] ?? valuesBySeries[index];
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
	/**
	 * How one piece of the map is drawn: a country, or the single cell of a place. `valueOf`
	 * gives each series' value there, and `tints` says whether that series colours this piece.
	 */
	const draw = (
		name: string,
		runs: readonly number[],
		valueOf: (series: number) => number | undefined,
		tints: (series: number) => boolean
	) => {
		const values: (number | null)[] = [];
		const marks: Mark[] = [];
		let words = '';
		for (let i = 0; i < series.length; i++) {
			const value = valueOf(i);
			if (value === undefined) {
				values.push(null);
				continue;
			}
			values.push(value);
			const { label, format } = series[i];
			words += (words ? ', ' : `${name}: `) + (label ? `${label} ${format(value)}` : format(value));
			if (!tints(i)) continue;
			const t = strength(scales[i].position(value), steps, floor);
			if (t > 0) marks.push({ series: i, t });
		}
		// Strongest first; on a tie, the earlier series.
		marks.sort((a, b) => b.t - a.t || a.series - b.series);
		const hatch = marks.slice(1, 3);
		const hatchD: [string, string] = [
			hatch[0] ? hatchPath(runs, 'rise', inset) : '',
			hatch[1] ? hatchPath(runs, 'fall', inset) : ''
		];
		return {
			d: cellsPath(runs),
			values,
			fill: marks[0] ?? null,
			hatch,
			hatchD,
			label: words || name
		};
	};

	const countries = territories.codes.map((code): CountryModel => {
		const { name, runs, anchor } = territories.byCode.get(code)!;
		return {
			code,
			name,
			anchor: anchorPercent(anchor, cols, rows),
			// A series drawn cell by cell still says its total here, and leaves the tint to its cells.
			...draw(
				name,
				runs,
				(i) => valuesBySeries[i].get(code),
				(i) => cellsBySeries[i] === null
			)
		};
	});

	const places = [...pointsByCell.keys()]
		.sort((a, b) => a - b)
		.map((index): PlaceModel => {
			const col = index % cols;
			const row = (index - col) / cols;
			const k = owner![index];
			const code = k === 0 ? null : territories.codes[k - 1];
			const points = pointsByCell.get(index)!;
			const name =
				labelsOf(points) ||
				(code === null
					? coordinates(grid, (view ? view.col : 0) + col, (view ? view.row : 0) + row)
					: territories.byCode.get(code)!.name);
			return {
				key: `${col}:${row}`,
				col,
				row,
				code,
				name,
				points,
				anchor: anchorPercent([col, row], cols, rows),
				...draw(
					name,
					[row, col, 1],
					(i) => cellsBySeries[i]?.get(index),
					() => true
				)
			};
		});

	return {
		cols,
		rows,
		gap,
		shape,
		series,
		countries,
		places,
		borders: options.borders === true && owner ? bordersPath(owner, cols, rows) : ''
	};
}

/** Each cell's country, row by row: its place in `codes` plus one, or 0 for sea. */
function ownerOf(territories: Territories, cols: number, rows: number): Uint16Array {
	const owner = new Uint16Array(cols * rows);
	territories.codes.forEach((code, k) => {
		const { runs } = territories.byCode.get(code)!;
		for (let i = 0; i + 2 < runs.length; i += 3) {
			const start = runs[i] * cols + runs[i + 1];
			owner.fill(k + 1, start, start + runs[i + 2]);
		}
	});
	return owner;
}

/**
 * The cell a point is drawn in, as `row * cols + col` of what is drawn, or -1 when the point
 * is outside it or isn't two numbers. A point whose own cell is sea goes to the nearest land
 * cell touching it, if there is one: a town on the coast whose cell went to the water.
 */
function cellOf(
	point: MapPoint,
	grid: PixelGrid,
	view: Window | null,
	owner: Uint16Array,
	cols: number,
	rows: number
): number {
	if (!isValue(point?.lon) || !isValue(point?.lat)) return -1;
	const x = ((((point.lon - grid.west) % 360) + 360) % 360) / grid.step - (view ? view.col : 0);
	const y = (grid.north - point.lat) / grid.step - (view ? view.row : 0);
	if (!(x >= 0 && x < cols && y >= 0 && y < rows)) return -1;
	const col = Math.floor(x);
	const row = Math.floor(y);
	let best = row * cols + col;
	if (owner[best] !== 0) return best;
	let least = Infinity;
	for (let r = Math.max(0, row - 1); r <= Math.min(rows - 1, row + 1); r++) {
		for (let c = Math.max(0, col - 1); c <= Math.min(cols - 1, col + 1); c++) {
			if (owner[r * cols + c] === 0) continue;
			const distance = (c + 0.5 - x) ** 2 + (r + 0.5 - y) ** 2;
			if (distance < least) {
				least = distance;
				best = r * cols + c;
			}
		}
	}
	return best;
}

/**
 * The labels of the points in one cell, without repeats, the largest total first (the earlier
 * on a tie) and three at most: `Belgrade, Zemun`, or `A, B, C and 2 more`. Empty without labels.
 */
function labelsOf(points: readonly MapPoint[]): string {
	const totals = new Map<string, number>();
	for (const point of points) {
		const label = typeof point.label === 'string' ? point.label.trim() : '';
		if (label) totals.set(label, (totals.get(label) ?? 0) + (point.value ?? 1));
	}
	const labels = [...totals.keys()].sort((a, b) => totals.get(b)! - totals.get(a)!);
	const shown = labels.slice(0, 3).join(', ');
	return labels.length > 3 ? `${shown} and ${labels.length - 3} more` : shown;
}

/** The middle of a cell of the grid in words: `44.5°N 20.5°E`. */
function coordinates(grid: PixelGrid, col: number, row: number): string {
	const latitude = grid.north - (row + 0.5) * grid.step;
	const longitude = ((((grid.west + (col + 0.5) * grid.step + 180) % 360) + 360) % 360) - 180;
	const side = (value: number, positive: string, negative: string) =>
		`${formatNumber(Math.abs(value), 1)}°${value < 0 ? negative : positive}`;
	return `${side(latitude, 'N', 'S')} ${side(longitude, 'E', 'W')}`;
}

/** How many cells across and down a grid is drawn, with or without `bounds`. */
export function sizeOf(
	grid: PixelGrid,
	bounds?: MapOptions['bounds']
): { cols: number; rows: number } {
	const view = windowOf(grid, bounds);
	return { cols: view?.cols ?? grid.cols, rows: view?.rows ?? grid.rows };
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
