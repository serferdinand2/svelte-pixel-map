import { describe, expect, it } from 'vitest';
import {
	anchorPercent,
	cellsPath,
	formatNumber,
	hatchInset,
	hatchPath,
	mergeRuns
} from '../../src/lib/core/geometry.js';
import { HATCH_INSET, HATCH_WIDTH } from '../../src/lib/core/constants.js';
import { fixtureGrid } from '../fixtures/grid.js';

const { AA, CC } = fixtureGrid.countries;

/** Every `M x y l dx dy` stroke of a hatch path, as numbers. */
function strokes(d: string): number[][] {
	return [...d.matchAll(/M(-?[\d.]+) (-?[\d.]+)l(-?[\d.]+) (-?[\d.]+)/g)].map((m) =>
		m.slice(1).map(Number)
	);
}

describe('formatNumber', () => {
	it('writes whole numbers without decimals', () => {
		expect(formatNumber(3)).toBe('3');
		expect(formatNumber(3.0)).toBe('3');
	});

	it('writes at most two decimals, with no trailing zeros', () => {
		expect(formatNumber(0.5)).toBe('0.5');
		expect(formatNumber(2.01)).toBe('2.01');
		expect(formatNumber(0.1 + 0.2)).toBe('0.3');
		expect(formatNumber(1.23456)).toBe('1.23');
		expect(formatNumber(1.236)).toBe('1.24');
	});

	it('never writes -0', () => {
		expect(formatNumber(-0)).toBe('0');
		expect(formatNumber(-0.001)).toBe('0');
	});

	it('takes another number of decimals when asked', () => {
		expect(formatNumber(0.875, 4)).toBe('0.875');
		expect(formatNumber(0.12345, 3)).toBe('0.123');
	});
});

describe('cellsPath', () => {
	it('draws one line per run, from the middle of its first cell to just past its last', () => {
		expect(cellsPath(AA.runs)).toBe('M0.5 0.5h2.01M0.5 1.5h1.01M1.5 2.5h0.01');
	});

	it('draws a single cell as a line only RUN_OVERSHOOT long', () => {
		expect(cellsPath(CC.runs)).toBe('M3.5 2.5h0.01');
	});

	it('is empty without runs', () => {
		expect(cellsPath([])).toBe('');
	});
});

describe('hatchPath', () => {
	it('draws a rising stroke per cell, from the bottom left to the top right', () => {
		expect(hatchPath(CC.runs, 'rise', 0.17)).toBe('M3.17 2.83l0.66 -0.66');
	});

	it('draws a falling stroke per cell, from the top left to the bottom right', () => {
		expect(hatchPath(CC.runs, 'fall', 0.17)).toBe('M3.17 2.17l0.66 0.66');
	});

	it('draws every cell of a run, and every run', () => {
		expect(hatchPath(AA.runs, 'rise', 0.25)).toBe(
			'M0.25 0.75l0.5 -0.5M1.25 0.75l0.5 -0.5M2.25 0.75l0.5 -0.5' +
				'M0.25 1.75l0.5 -0.5M1.25 1.75l0.5 -0.5' +
				'M1.25 2.75l0.5 -0.5'
		);
	});

	it('keeps every stroke inside its own cell', () => {
		for (const direction of ['rise', 'fall'] as const) {
			for (const [x, y, dx, dy] of strokes(hatchPath([5, 9, 4], direction, 0.17))) {
				const col = Math.floor(x);
				expect(x + dx).toBeLessThanOrEqual(col + 1);
				expect(Math.min(y, y + dy)).toBeGreaterThanOrEqual(5);
				expect(Math.max(y, y + dy)).toBeLessThanOrEqual(6);
			}
		}
	});

	it('draws nothing when the inset leaves no room for a stroke', () => {
		expect(hatchPath(AA.runs, 'rise', 0.5)).toBe('');
		expect(hatchPath(AA.runs, 'fall', 0.6)).toBe('');
		expect(hatchPath(AA.runs, 'rise', 0.499)).toBe('');
	});
});

describe('hatchInset', () => {
	it('keeps square cells` strokes HATCH_INSET inside the drawn square', () => {
		expect(hatchInset(0.14, 'square')).toBeCloseTo(0.07 + HATCH_INSET, 12);
		expect(hatchInset(0, 'square')).toBeCloseTo(HATCH_INSET, 12);
		expect(hatchInset(0.4, 'square')).toBeCloseTo(0.3, 12);
	});

	it('keeps round cells` strokes HATCH_INSET inside the dot, along the diagonal', () => {
		const radius = (1 - 0.14) / 2;
		expect(hatchInset(0.14, 'round')).toBeCloseTo(0.5 - (radius - HATCH_INSET) * Math.SQRT1_2, 12);
		expect(hatchInset(0, 'round')).toBeCloseTo(0.5 - 0.4 * Math.SQRT1_2, 12);
	});

	it('is at most 0.5, where a cell is too small for a stroke', () => {
		expect(hatchInset(0.9, 'square')).toBe(0.5);
		expect(hatchInset(0.9, 'round')).toBe(0.5);
		expect(hatchInset(0.8, 'round')).toBeCloseTo(0.5, 12);
	});

	it('leaves the written strokes, butt ends included, inside a round dot at any gap', () => {
		// Two decimals move a stroke's end by at most 0.01 of a cell; this checks that is enough.
		for (let gap = 0; gap < 0.8; gap += 0.01) {
			const radius = (1 - gap) / 2;
			const inset = hatchInset(gap, 'round');
			for (const direction of ['rise', 'fall'] as const) {
				for (const [x, y, dx, dy] of strokes(hatchPath([0, 0, 1], direction, inset))) {
					// The corners of a butt end sit HATCH_WIDTH / 2 either side of it, across the stroke.
					const length = Math.hypot(dx, dy);
					const nx = (-dy / length) * (HATCH_WIDTH / 2);
					const ny = (dx / length) * (HATCH_WIDTH / 2);
					for (const [px, py] of [
						[x, y],
						[x + dx, y + dy]
					]) {
						for (const side of [1, -1]) {
							const corner = Math.hypot(px + side * nx - 0.5, py + side * ny - 0.5);
							expect(corner).toBeLessThanOrEqual(radius + 1e-9);
						}
					}
				}
			}
		}
	});
});

describe('mergeRuns', () => {
	it('joins runs of one row that touch end to start', () => {
		expect(mergeRuns([0, 0, 3], [0, 3, 2])).toEqual([0, 0, 5]);
		expect(mergeRuns([0, 3, 2], [0, 0, 3])).toEqual([0, 0, 5]);
	});

	it('sorts by row, then column', () => {
		expect(mergeRuns([2, 1, 1, 0, 6, 1], [1, 0, 1, 0, 2, 1])).toEqual([
			0, 2, 1, 0, 6, 1, 1, 0, 1, 2, 1, 1
		]);
	});

	it('keeps runs apart that have a cell between them', () => {
		expect(mergeRuns([0, 0, 2], [0, 3, 1])).toEqual([0, 0, 2, 0, 3, 1]);
	});

	it('does not join runs of different rows', () => {
		expect(mergeRuns([0, 0, 2], [1, 2, 2])).toEqual([0, 0, 2, 1, 2, 2]);
	});

	it('joins a chain of touching runs, and overlapping ones, into one', () => {
		expect(mergeRuns([0, 0, 2, 0, 4, 2], [0, 2, 2])).toEqual([0, 0, 6]);
		expect(mergeRuns([0, 0, 4], [0, 1, 2])).toEqual([0, 0, 4]);
	});

	it('merges two whole countries without changing either', () => {
		const a = [...AA.runs];
		const c = [...CC.runs];
		expect(mergeRuns(a, c)).toEqual([0, 0, 3, 1, 0, 2, 2, 1, 1, 2, 3, 1]);
		expect(a).toEqual(AA.runs);
		expect(c).toEqual(CC.runs);
	});

	it('returns a new array even when one side is empty', () => {
		const merged = mergeRuns(AA.runs, []);
		expect(merged).toEqual(AA.runs);
		expect(merged).not.toBe(AA.runs);
	});
});

describe('anchorPercent', () => {
	it('puts the anchor at the middle of its cell, in percent of the map', () => {
		expect(anchorPercent([1, 1], 8, 4)).toEqual({ x: 18.75, y: 37.5 });
		expect(anchorPercent([7, 3], 8, 4)).toEqual({ x: 93.75, y: 87.5 });
	});

	it('rounds to two decimals', () => {
		expect(anchorPercent([0, 1], 3, 3)).toEqual({ x: 16.67, y: 50 });
	});
});
