import { describe, expect, it } from 'vitest';
import { bordersPath } from '../../src/lib/core/geometry.js';
import { createMapModel } from '../../src/lib/core/model.js';
import { DEFAULT_BORDER, renderSvg } from '../../src/lib/core/render-svg.js';
import type { MapOptions, MapPoint, PixelGrid } from '../../src/lib/types.js';
import { fixtureGrid as grid } from '../fixtures/grid.js';

// The fixture is 8 × 4 cells of 10°, from 40°W, 20°N: column k starts at 40°W + 10k°, row k at
// 20°N − 10k°. So 35°W, 15°N is the cell at column 0, row 0, one of Aland's.
const inAA: MapPoint = { lon: -35, lat: 15, value: 3, label: 'Port' };
const alsoInAA: MapPoint = { lon: -33, lat: 12, value: 2, label: 'Quay' };
const inBB: MapPoint = { lon: 15, lat: 5, value: 10, label: 'Bay' };

function build(points: readonly MapPoint[], more: Partial<MapOptions> = {}) {
	return createMapModel({ grid, series: [{ label: 'Users', points }], ...more });
}
const country = (model: ReturnType<typeof build>, code: string) =>
	model.countries.find((c) => c.code === code)!;

/** Three countries that touch: Aland around Cland, Bland down the right side. */
const touching: PixelGrid = {
	cols: 3,
	rows: 2,
	step: 10,
	west: 0,
	north: 20,
	countries: {
		AA: { name: 'Aland', runs: [0, 0, 2, 1, 0, 1], anchor: [0, 0] },
		BB: { name: 'Bland', runs: [0, 2, 1, 1, 2, 1], anchor: [2, 0] },
		CC: { name: 'Cland', runs: [1, 1, 1], anchor: [1, 1] }
	}
};

describe('points', () => {
	it('lights up the cell a point falls in, and only that cell', () => {
		const model = build([inAA, inBB]);
		expect(model.places.map((p) => p.key)).toEqual(['0:0', '5:1']);
		const [port, bay] = model.places;
		expect(port).toMatchObject({ col: 0, row: 0, code: 'AA', name: 'Port', values: [3] });
		expect(port.d).toBe('M0.5 0.5h0.01');
		expect(port.label).toBe('Port: Users 3');
		expect(bay.fill).toEqual({ series: 0, t: 1 });
		expect(port.fill!.t).toBeLessThan(1);
		// The country says its total, and is not tinted.
		expect(country(model, 'AA')).toMatchObject({ values: [3], fill: null });
		expect(country(model, 'AA').label).toBe('Aland: Users 3');
		expect(country(model, 'CC').values).toEqual([null]);
	});

	it('adds up the points of one cell and names them, the largest first', () => {
		const model = build([alsoInAA, inAA]);
		expect(model.places).toHaveLength(1);
		expect(model.places[0]).toMatchObject({ name: 'Port, Quay', values: [5] });
		expect(model.places[0].points).toEqual([alsoInAA, inAA]);
		expect(country(model, 'AA').values).toEqual([5]);
	});

	it('names at most three, and says how many more', () => {
		const five = ['a', 'b', 'c', 'd', 'e'].map((label) => ({ ...inAA, value: 1, label }));
		expect(build(five).places[0].name).toBe('a, b, c and 2 more');
	});

	it('counts a point without a value as 1, and names an unlabelled place by its country', () => {
		const model = build([
			{ lon: -35, lat: 15 },
			{ lon: -35, lat: 15 }
		]);
		expect(model.places[0]).toMatchObject({ name: 'Aland', values: [2] });
	});

	it('takes the range from the largest cell, not the largest country', () => {
		// Aland holds 5 in two cells; Bland holds 4 in one.
		const model = build([inAA, { ...alsoInAA, lon: -25 }, { ...inBB, value: 4 }]);
		expect(model.series[0]).toMatchObject({ min: 0, max: 4, hasData: true });
		expect(model.places.find((p) => p.code === 'BB')!.fill!.t).toBe(1);
	});

	it('moves a point in the sea to the land cell beside it', () => {
		// Column 4, row 0 is sea; Bland's cell at column 5 touches it.
		const model = build([{ lon: 5, lat: 15, label: 'Pier' }]);
		expect(model.places[0]).toMatchObject({ col: 5, row: 0, code: 'BB' });
	});

	it('keeps a point far out at sea where it is, named by its coordinates', () => {
		const lonely: PixelGrid = {
			cols: 5,
			rows: 1,
			step: 10,
			west: 0,
			north: 10,
			countries: { AA: { name: 'Aland', runs: [0, 0, 1], anchor: [0, 0] } }
		};
		const model = createMapModel({
			grid: lonely,
			series: [{ label: '', points: [{ lon: 35, lat: 5, value: 2 }] }]
		});
		expect(model.places[0]).toMatchObject({ col: 3, code: null, name: '5°N 35°E', values: [2] });
		expect(model.countries[0].values).toEqual([null]);
	});

	it('leaves out points off the map and points that are not numbers', () => {
		const bad = [
			{ lon: -35, lat: 80 },
			{ lon: Number.NaN, lat: 15 },
			{ lon: -35, lat: 15, value: Number.NaN },
			{ lat: 15 } as unknown as MapPoint
		];
		const model = build(bad);
		expect(model.places).toEqual([]);
		expect(model.series[0].hasData).toBe(false);
	});

	it('wraps longitude', () => {
		expect(build([{ ...inAA, lon: -35 + 360 }]).places[0].key).toBe('0:0');
	});

	it('follows `bounds`: cells count from the window, and points outside it are left out', () => {
		const model = build([inAA, inBB], { bounds: [10, -10, 40, 20] });
		expect(model.places.map((p) => p.key)).toEqual(['0:1']);
		expect(model.places[0].anchor).toEqual({ x: 16.67, y: 50 });
		expect(model.series[0].max).toBe(10);
	});

	it('follows `remap`: a place belongs to the country its cell was given to', () => {
		const model = build([{ lon: -5, lat: -5, value: 4 }], { remap: { CC: 'AA' } });
		expect(model.places[0]).toMatchObject({ code: 'AA', name: 'Aland' });
		expect(country(model, 'AA').values).toEqual([4]);
	});

	it('with precision `country`, tints whole countries and draws no places', () => {
		const model = build([inAA, alsoInAA, inBB], { precision: 'country' });
		expect(model.places).toEqual([]);
		expect(country(model, 'AA')).toMatchObject({ values: [5] });
		expect(country(model, 'AA').fill).not.toBeNull();
		expect(country(model, 'BB').fill).toEqual({ series: 0, t: 1 });
		expect(model.series[0].max).toBe(10);
	});

	it('draws a series of countries and a series of places together', () => {
		const model = createMapModel({
			grid,
			series: [
				{ label: 'Plan', data: { AA: 1, BB: 2 } },
				{ label: 'Users', points: [inAA] }
			]
		});
		expect(country(model, 'AA')).toMatchObject({ values: [1, 3], hatch: [] });
		expect(country(model, 'AA').fill!.series).toBe(0);
		expect(model.places[0]).toMatchObject({ values: [null, 3], fill: { series: 1, t: 1 } });
	});

	it('hatches a place where two series of points meet', () => {
		const model = createMapModel({
			grid,
			series: [
				{ label: 'Active', points: [inAA] },
				{ label: 'Trial', points: [{ ...inAA, value: 1 }, inBB] }
			]
		});
		const place = model.places[0];
		expect(place.fill!.series).toBe(0);
		expect(place.hatch.map((mark) => mark.series)).toEqual([1]);
		expect(place.hatchD[0]).toMatch(/^M/);
		expect(place.label).toBe('Port: Active 3, Trial 1');
	});

	it('keeps a place whose value draws nothing, without a tint', () => {
		const model = build([{ ...inAA, value: 0 }]);
		expect(model.places[0]).toMatchObject({ values: [0], fill: null });
	});

	it('changes neither the points nor the grid', () => {
		const points = Object.freeze([Object.freeze({ ...inAA })]);
		expect(() => build(points)).not.toThrow();
	});
});

describe('bordersPath', () => {
	it('draws the edge two countries share, joined into the longest lines', () => {
		//   A A B
		//   A C B
		expect(bordersPath([1, 1, 2, 1, 3, 2], 3, 2)).toBe('M1 1v1M2 0v2M1 1h1');
	});

	it('draws nothing along the coast or inside a country', () => {
		expect(bordersPath([1, 1, 0, 2, 2, 0], 3, 2)).toBe('M0 1h2');
		expect(bordersPath([1, 0, 2, 0, 0, 0], 3, 2)).toBe('');
		expect(bordersPath([1, 1, 1, 1], 2, 2)).toBe('');
	});
});

describe('borders', () => {
	it('is empty unless asked for', () => {
		expect(createMapModel({ grid: touching, series: [] }).borders).toBe('');
	});

	it('follows the countries as they are drawn', () => {
		const model = createMapModel({ grid: touching, series: [], borders: true });
		expect(model.borders).toBe('M1 1v1M2 0v2M1 1h1');
	});

	it('drops the line between a territory and the country `remap` gives it to', () => {
		const model = createMapModel({
			grid: touching,
			series: [],
			borders: true,
			remap: { CC: 'AA' }
		});
		expect(model.borders).toBe('M2 0v2');
	});

	it('is cut to `bounds`', () => {
		const model = createMapModel({
			grid: touching,
			series: [],
			borders: true,
			bounds: [0, 0, 20, 20]
		});
		expect(model.borders).toBe('M1 1v1M1 1h1');
	});

	it('has none where no two countries touch', () => {
		expect(createMapModel({ grid, series: [], borders: true }).borders).toBe('');
	});
});

describe('renderSvg with places and borders', () => {
	it('draws a place over its country, then the borders', () => {
		const svg = renderSvg({
			grid: touching,
			series: [{ label: 'Users', points: [{ lon: 5, lat: 15 }], color: '#ff0000' }],
			borders: true
		});
		const lines = svg.split('\n');
		const land = lines.findIndex((line) => line.includes('stroke="#e4e6ea"'));
		const place = lines.findIndex((line) => line.includes('stroke="#ff0000"'));
		const border = lines.findIndex((line) => line.includes(`stroke="${DEFAULT_BORDER}"`));
		expect(land).toBeGreaterThan(0);
		expect(place).toBeGreaterThan(land);
		expect(border).toBeGreaterThan(place);
		expect(lines[place]).toContain('d="M0.5 0.5h0.01"');
		expect(lines[border]).toContain(
			'stroke-width="0.2" stroke-linecap="square" d="M1 1v1M2 0v2M1 1h1"'
		);
	});

	it('takes a colour for the borders, which must be hex', () => {
		const options = { grid: touching, series: [], borders: true };
		expect(renderSvg({ ...options, border: '#123' })).toContain('stroke="#112233"');
		expect(() => renderSvg({ ...options, border: 'red' })).toThrow(TypeError);
	});

	it('writes no border path without `borders`', () => {
		expect(renderSvg({ grid: touching, series: [] })).not.toContain(DEFAULT_BORDER);
	});
});
