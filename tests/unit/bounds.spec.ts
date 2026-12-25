import { describe, expect, it } from 'vitest';
import { cellsPath, clipRuns, nearestCell } from '../../src/lib/core/geometry.js';
import { createMapModel } from '../../src/lib/core/model.js';
import { renderSvg } from '../../src/lib/core/render-svg.js';
import world from '../../src/lib/grids/world.js';
import type { MapOptions } from '../../src/lib/types.js';
import { fixtureGrid as grid } from '../fixtures/grid.js';

// The fixture is 8 × 4 cells of 10°, from 40°W, 20°N: column k starts at 40°W + 10k°, row k at
// 20°N − 10k°.
const data = { AA: 2, BB: 50, CC: 1, DD: 7 };

function build(bounds: MapOptions['bounds'], more: Partial<MapOptions> = {}) {
	return createMapModel({ grid, series: [{ label: 'Users', data }], bounds, ...more });
}
const codes = (model: ReturnType<typeof build>) => model.countries.map((c) => c.code);
const one = (model: ReturnType<typeof build>, code: string) =>
	model.countries.find((c) => c.code === code)!;

describe('clipRuns', () => {
	it('keeps the cells inside the window and moves them to its corner', () => {
		expect(clipRuns([0, 5, 2, 1, 5, 3, 2, 6, 1], 5, 0, 8, 3)).toEqual([0, 0, 2, 1, 0, 3, 2, 1, 1]);
	});

	it('cuts a run the window only partly holds', () => {
		expect(clipRuns([0, 0, 3, 1, 0, 2, 2, 1, 1], 1, 0, 3, 2)).toEqual([0, 0, 2, 1, 0, 1]);
	});

	it('returns nothing for runs outside, and leaves its input alone', () => {
		const runs = [3, 7, 1];
		expect(clipRuns(runs, 0, 0, 4, 3)).toEqual([]);
		expect(runs).toEqual([3, 7, 1]);
	});
});

describe('nearestCell', () => {
	it('is the cell itself when the runs hold it', () => {
		expect(nearestCell([0, 0, 3, 1, 0, 2], 1, 1)).toEqual([1, 1]);
	});

	it('is the nearest cell otherwise, the first on a tie', () => {
		expect(nearestCell([0, 0, 3], 1, 1)).toEqual([1, 0]);
		expect(nearestCell([0, 0, 3], 7, 0)).toEqual([2, 0]);
		expect(nearestCell([0, 0, 1, 2, 0, 1], 0, 1)).toEqual([0, 0]);
	});

	it('is null when there are no runs', () => {
		expect(nearestCell([], 0, 0)).toBeNull();
	});
});

describe('createMapModel: bounds', () => {
	it('draws the whole grid without it', () => {
		const model = build(undefined);
		expect([model.cols, model.rows]).toEqual([8, 4]);
		expect(codes(model)).toEqual(['AA', 'BB', 'CC', 'DD']);
	});

	it('draws only the window, sized in its own cells', () => {
		const model = build([10, -10, 40, 20]);
		expect([model.cols, model.rows]).toEqual([3, 3]);
		expect(codes(model)).toEqual(['BB']);
		expect(one(model, 'BB').d).toBe(cellsPath([0, 0, 2, 1, 0, 3, 2, 1, 1]));
		expect(one(model, 'BB').anchor).toEqual({ x: 50, y: 50 });
	});

	it('leaves out the values of countries outside it', () => {
		const model = build([-40, -20, 0, 20]);
		expect(codes(model)).toEqual(['AA', 'CC']);
		// BB's 50 is not on the map, so AA's 2 is the most there is.
		expect(model.series[0].max).toBe(2);
		expect(one(model, 'AA').fill?.t).toBe(1);
	});

	it('cuts a country the window crosses, and moves its anchor to a cell still drawn', () => {
		const model = build([-40, 10, 40, 20]);
		expect([model.cols, model.rows]).toEqual([8, 1]);
		expect(codes(model)).toEqual(['AA', 'BB']);
		expect(one(model, 'AA').d).toBe(cellsPath([0, 0, 3]));
		expect(one(model, 'AA').anchor).toEqual({ x: 18.75, y: 50 });
		expect(one(model, 'BB').anchor).toEqual({ x: 81.25, y: 50 });
	});

	it('takes a bound on a cell`s edge as that edge, and snaps others outward', () => {
		for (const bounds of [
			[-30, 0, -10, 10],
			[-25, 1, -15, 9]
		] as const) {
			const model = build(bounds);
			expect([model.cols, model.rows], bounds.join()).toEqual([2, 1]);
			expect(codes(model)).toEqual(['AA']);
			expect(one(model, 'AA').d).toBe(cellsPath([0, 0, 1]));
		}
	});

	it('hatches the cells that are left, and only those', () => {
		const model = createMapModel({
			grid,
			bounds: [10, -10, 40, 20],
			series: [
				{ label: 'A', data: { BB: 4 } },
				{ label: 'B', data: { BB: 2 } }
			]
		});
		const whole = createMapModel({
			grid: {
				...grid,
				cols: 3,
				rows: 3,
				countries: {
					BB: { ...grid.countries.BB, runs: [0, 0, 2, 1, 0, 3, 2, 1, 1], anchor: [1, 1] }
				}
			},
			series: [
				{ label: 'A', data: { BB: 4 } },
				{ label: 'B', data: { BB: 2 } }
			]
		});
		expect(one(model, 'BB').hatchD).toEqual(whole.countries[0].hatchD);
		expect(one(model, 'BB').hatchD[0]).not.toBe('');
	});

	it('works with remap: a territory moved to a country outside the window goes with it', () => {
		const model = build([10, -20, 40, 20], { remap: { CC: 'AA', DD: 'BB' } });
		expect(codes(model)).toEqual(['BB']);
		// BB's own 50 and DD's 7; AA's 2 and CC's 1 are off the map.
		expect(one(model, 'BB').values).toEqual([57]);
		expect(model.series[0].max).toBe(57);
	});

	it('keeps one row and one column when the window is off the grid', () => {
		const model = build([100, 50, 120, 60]);
		expect([model.cols, model.rows]).toEqual([1, 1]);
		expect(codes(model)).toEqual([]);
	});

	it('refuses anything but four numbers', () => {
		for (const bad of [[1, 2, 3], [1, 2, 3, NaN], ['a', 0, 1, 2], 'europe', {}]) {
			expect(() => build(bad as unknown as MapOptions['bounds']), JSON.stringify(bad)).toThrow(
				TypeError
			);
		}
	});

	it('changes neither the grid nor its runs', () => {
		const before = JSON.stringify(grid);
		build([10, -10, 40, 20], { remap: { DD: 'BB' } });
		expect(JSON.stringify(grid)).toBe(before);
	});
});

describe('renderSvg: bounds', () => {
	it('sizes the picture to the window', () => {
		const svg = renderSvg({ grid, series: [{ label: 'Users', data }], bounds: [10, -10, 40, 20] });
		expect(svg.split('\n')[0]).toContain('viewBox="0 0 3 3"');
	});
});

describe('the world grid: Europe', () => {
	const europe = createMapModel({
		grid: world,
		series: [{ label: 'Users', data: { RS: 3, DE: 2, US: 900 } }],
		bounds: [-12, 34, 46, 72]
	});
	const on = new Set(europe.countries.map((c) => c.code));

	it('is 29 cells by 19 at 2° a cell', () => {
		expect([europe.cols, europe.rows]).toEqual([29, 19]);
	});

	it('has Europe`s countries and not the rest of the world`s', () => {
		for (const code of [
			'RS',
			'XK',
			'DE',
			'FR',
			'ES',
			'IT',
			'GB',
			'IE',
			'NO',
			'SE',
			'FI',
			'PL',
			'GR'
		]) {
			expect(on.has(code), code).toBe(true);
		}
		for (const code of ['US', 'BR', 'AU', 'JP', 'ZA', 'IN']) expect(on.has(code), code).toBe(false);
	});

	it('scales to the values in view', () => {
		expect(europe.series[0].max).toBe(3);
	});

	it('keeps every anchor inside the picture', () => {
		for (const c of europe.countries) {
			expect(c.anchor.x, c.code).toBeGreaterThan(0);
			expect(c.anchor.x, c.code).toBeLessThan(100);
			expect(c.anchor.y, c.code).toBeGreaterThan(0);
			expect(c.anchor.y, c.code).toBeLessThan(100);
		}
	});
});
