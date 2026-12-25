/**
 * Turns a country's cells into SVG path data, in cell units: the cell at row `r`, column `c`
 * covers `c..c+1` across and `r..r+1` down. See `constants.ts` for how the paths are stroked.
 */

import type { CellShape } from '../types.js';
import { HATCH_INSET, RUN_OVERSHOOT } from './constants.js';

/**
 * Writes a number for path data or an attribute: rounded to `decimals` places, with no trailing
 * zeros and never `-0` (`3`, `0.5`, `2.01`).
 */
export function formatNumber(value: number, decimals = 2): string {
	const factor = 10 ** decimals;
	const rounded = Math.round(value * factor) / factor;
	return String(rounded === 0 ? 0 : rounded);
}

/**
 * The cells of `runs` (`row, col, length` triples) as one path: a horizontal line per run,
 * through the middle of its cells, from the first cell's middle to just past the last one's
 * (`RUN_OVERSHOOT`), so that the cell dash pattern puts one dash on every cell.
 */
export function cellsPath(runs: readonly number[]): string {
	let d = '';
	for (let i = 0; i + 2 < runs.length; i += 3) {
		const row = runs[i];
		const col = runs[i + 1];
		const length = runs[i + 2];
		d += `M${formatNumber(col + 0.5)} ${formatNumber(row + 0.5)}h${formatNumber(length - 1 + RUN_OVERSHOOT)}`;
	}
	return d;
}

/**
 * One diagonal stroke per cell of `runs`, kept `inset` away from the cell's edges: `rise` runs
 * from the bottom left to the top right, `fall` from the top left to the bottom right, and the
 * two together cross-hatch. Empty when `inset` leaves no room for a stroke (0.5 or more).
 */
export function hatchPath(
	runs: readonly number[],
	direction: 'rise' | 'fall',
	inset: number
): string {
	const size = 1 - 2 * inset;
	const s = formatNumber(size);
	if (!(size > 0) || s === '0') return '';
	const stroke = direction === 'rise' ? `l${s} -${s}` : `l${s} ${s}`;
	const startY = direction === 'rise' ? 1 - inset : inset;
	let d = '';
	for (let i = 0; i + 2 < runs.length; i += 3) {
		const y = formatNumber(runs[i] + startY);
		const col = runs[i + 1];
		const length = runs[i + 2];
		for (let k = 0; k < length; k++) d += `M${formatNumber(col + k + inset)} ${y}${stroke}`;
	}
	return d;
}

/**
 * How far a hatch stroke's ends sit from its cell's edges, so the stroke stays on the drawn
 * cell: inside the square for `square` cells (`gap / 2 + HATCH_INSET`), and inside the dot of
 * radius `(1 - gap) / 2` for `round` ones, measured along the diagonal. At most 0.5, where the
 * cell is too small to hold a stroke and `hatchPath` draws none.
 */
export function hatchInset(gap: number, shape: CellShape): number {
	const inset =
		shape === 'round' ? 0.5 - ((1 - gap) / 2 - HATCH_INSET) * Math.SQRT1_2 : gap / 2 + HATCH_INSET;
	return Math.min(inset, 0.5);
}

/**
 * Both lists of runs as one, sorted by row and then column, with runs of one row that touch
 * (or overlap) joined into a single run. Neither input is changed.
 */
export function mergeRuns(a: readonly number[], b: readonly number[]): number[] {
	const runs: [number, number, number][] = [];
	for (const list of [a, b]) {
		for (let i = 0; i + 2 < list.length; i += 3) runs.push([list[i], list[i + 1], list[i + 2]]);
	}
	runs.sort((x, y) => x[0] - y[0] || x[1] - y[1]);

	const merged: number[] = [];
	for (const [row, col, length] of runs) {
		const last = merged.length - 3;
		if (last >= 0 && merged[last] === row && merged[last + 1] + merged[last + 2] >= col) {
			merged[last + 2] = Math.max(merged[last + 2], col + length - merged[last + 1]);
		} else {
			merged.push(row, col, length);
		}
	}
	return merged;
}

/**
 * The part of the runs inside a window of cells, from `col0`, `row0` up to but not including
 * `col1`, `row1`, moved so that the window's top left cell is 0, 0. The input is not changed.
 */
export function clipRuns(
	runs: readonly number[],
	col0: number,
	row0: number,
	col1: number,
	row1: number
): number[] {
	const clipped: number[] = [];
	for (let i = 0; i + 2 < runs.length; i += 3) {
		const row = runs[i];
		if (row < row0 || row >= row1) continue;
		const from = Math.max(runs[i + 1], col0);
		const to = Math.min(runs[i + 1] + runs[i + 2], col1);
		if (to > from) clipped.push(row - row0, from - col0, to - from);
	}
	return clipped;
}

/**
 * The lines between cells of different countries, as one path in cell units. `owner` holds a
 * number per cell, row by row: 0 for sea, anything else names the cell's country. A line runs
 * along the edge two cells share when both are land and their numbers differ; lines that
 * continue each other are one segment. The coast gets no line.
 */
export function bordersPath(owner: ArrayLike<number>, cols: number, rows: number): string {
	let d = '';
	// Upright lines: the edge between column c - 1 and column c.
	for (let c = 1; c < cols; c++) {
		let from = -1;
		for (let r = 0; r <= rows; r++) {
			const a = r < rows ? owner[r * cols + c - 1] : 0;
			const b = r < rows ? owner[r * cols + c] : 0;
			const border = a !== 0 && b !== 0 && a !== b;
			if (border && from < 0) from = r;
			if (!border && from >= 0) {
				d += `M${c} ${from}v${r - from}`;
				from = -1;
			}
		}
	}
	// Level lines: the edge between row r - 1 and row r.
	for (let r = 1; r < rows; r++) {
		let from = -1;
		for (let c = 0; c <= cols; c++) {
			const a = c < cols ? owner[(r - 1) * cols + c] : 0;
			const b = c < cols ? owner[r * cols + c] : 0;
			const border = a !== 0 && b !== 0 && a !== b;
			if (border && from < 0) from = c;
			if (!border && from >= 0) {
				d += `M${from} ${r}h${c - from}`;
				from = -1;
			}
		}
	}
	return d;
}

/** The cell of the runs nearest `[col, row]`, the first in the runs' order on a tie. */
export function nearestCell(
	runs: readonly number[],
	col: number,
	row: number
): [number, number] | null {
	let best: [number, number] | null = null;
	let least = Infinity;
	for (let i = 0; i + 2 < runs.length; i += 3) {
		// The run's cell nearest the column: the column itself when the run spans it.
		const c = Math.min(Math.max(col, runs[i + 1]), runs[i + 1] + runs[i + 2] - 1);
		const distance = (c - col) ** 2 + (runs[i] - row) ** 2;
		if (distance < least) {
			least = distance;
			best = [c, runs[i]];
		}
	}
	return best;
}

/**
 * The middle of the cell `anchor` (`[col, row]`) as percentages of the map's width and height,
 * rounded to two decimals: where a tooltip points.
 */
export function anchorPercent(
	anchor: readonly [number, number],
	cols: number,
	rows: number
): { x: number; y: number } {
	return {
		x: Math.round(((anchor[0] + 0.5) / cols) * 10000) / 100,
		y: Math.round(((anchor[1] + 0.5) / rows) * 10000) / 100
	};
}
