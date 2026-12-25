import { describe, expect, it } from 'vitest';
import { createMapModel, defaultFormat } from '../../src/lib/core/model.js';
import { cellsPath, hatchInset, hatchPath } from '../../src/lib/core/geometry.js';
import { DEFAULT_FLOOR, DEFAULT_GAP, DEFAULT_STEPS } from '../../src/lib/core/constants.js';
import type { CountryModel, MapModel, MapOptions, Series } from '../../src/lib/types.js';
import { fixtureGrid } from '../fixtures/grid.js';

const grid = fixtureGrid;

const active: Series = { label: 'Active', data: { AA: 10, BB: 5, CC: 2 } };
const inactive: Series = { label: 'Inactive', data: { AA: 3, BB: 8 } };

function build(options: Partial<MapOptions> = {}): MapModel {
	return createMapModel({ grid, series: [active, inactive], ...options });
}

function country(model: MapModel, code: string): CountryModel {
	const found = model.countries.find((c) => c.code === code);
	if (!found) throw new Error(`${code} is not on the map`);
	return found;
}

describe('createMapModel: options', () => {
	it('passes the grid`s size through, with the default gap and shape', () => {
		const model = build();
		expect(model.cols).toBe(8);
		expect(model.rows).toBe(4);
		expect(model.gap).toBe(DEFAULT_GAP);
		expect(model.shape).toBe('square');
	});

	it('draws in DEFAULT_STEPS steps from DEFAULT_FLOOR on a linear scale by default', () => {
		const { stops } = build().series[0];
		expect(stops).toHaveLength(DEFAULT_STEPS);
		expect(stops[0].t).toBe(DEFAULT_FLOOR);
		// Linear: 0..10 in five equal steps.
		expect(stops[0].to).toBe(2);
	});

	it('rounds steps, and treats a negative number as 0 (a continuous ramp)', () => {
		expect(build({ steps: 2.6 }).series[0].stops).toHaveLength(3);
		expect(build({ steps: 2.4 }).series[0].stops).toHaveLength(2);
		const ramp = build({ steps: -3 });
		expect(ramp.series[0].stops).toHaveLength(5);
		expect(ramp.series[0].stops[2].from).toBe(ramp.series[0].stops[2].to);
	});

	it('clamps floor to 0..0.95', () => {
		expect(build({ floor: 2 }).series[0].stops[0].t).toBe(0.95);
		expect(build({ floor: -1 }).series[0].stops[0].t).toBe(0);
		expect(build({ floor: 0.5 }).series[0].stops[0].t).toBe(0.5);
	});

	it('clamps gap to 0..0.9', () => {
		expect(build({ gap: 2 }).gap).toBe(0.9);
		expect(build({ gap: -1 }).gap).toBe(0);
		expect(build({ gap: 0.3 }).gap).toBe(0.3);
	});

	it('falls back to the defaults for numbers that are not finite', () => {
		const model = build({ steps: NaN, floor: Infinity, gap: NaN });
		expect(model.gap).toBe(DEFAULT_GAP);
		expect(model.series[0].stops).toHaveLength(DEFAULT_STEPS);
		expect(model.series[0].stops[0].t).toBe(DEFAULT_FLOOR);
	});

	it('takes round cells', () => {
		expect(build({ shape: 'round' }).shape).toBe('round');
	});

	it('throws a TypeError naming `grid` when there is none', () => {
		expect(() => createMapModel({ series: [] } as unknown as MapOptions)).toThrow(TypeError);
		expect(() => createMapModel({ series: [] } as unknown as MapOptions)).toThrow(/`grid`/);
		expect(() => createMapModel(undefined as unknown as MapOptions)).toThrow(/`grid`/);
	});

	it('throws a TypeError naming `series` when it is not an array', () => {
		const options = { grid, series: active } as unknown as MapOptions;
		expect(() => createMapModel(options)).toThrow(TypeError);
		expect(() => createMapModel(options)).toThrow(/`series`/);
	});

	it('throws a TypeError naming `scale` for an unknown one', () => {
		const options = { grid, series: [], scale: 'pow' } as unknown as MapOptions;
		expect(() => createMapModel(options)).toThrow(TypeError);
		expect(() => createMapModel(options)).toThrow(/`scale`.*"pow"/);
	});

	it('never changes the caller`s grid or data', () => {
		const ownGrid = structuredClone(grid);
		const series: Series[] = [
			{ label: 'One', data: { aa: 1, XX: 4, CC: 2 } },
			{ label: 'Two', data: { BB: 3 } }
		];
		const before = { grid: structuredClone(ownGrid), series: structuredClone(series) };
		const remap = { CC: 'aa', DD: 'ZZ' };
		createMapModel({ grid: ownGrid, series, remap });
		expect(ownGrid).toEqual(before.grid);
		expect(series).toEqual(before.series);
		expect(remap).toEqual({ CC: 'aa', DD: 'ZZ' });
	});

	it('builds a map with no series at all', () => {
		const model = createMapModel({ grid, series: [] });
		expect(model.series).toEqual([]);
		expect(model.countries.map((c) => [c.fill, c.label])).toEqual([
			[null, 'Aland'],
			[null, 'Bland'],
			[null, 'Cland'],
			[null, 'Dland']
		]);
	});
});

describe('createMapModel: countries', () => {
	it('lists every country in the grid`s own order', () => {
		expect(build().countries.map((c) => c.code)).toEqual(['AA', 'BB', 'CC', 'DD']);
	});

	it('draws each country`s cells as cellsPath of its runs', () => {
		const model = build();
		for (const c of model.countries) {
			expect(c.d).toBe(cellsPath(grid.countries[c.code].runs));
			expect(c.name).toBe(grid.countries[c.code].name);
		}
	});

	it('points the anchor at the middle of its cell, in percent', () => {
		expect(country(build(), 'AA').anchor).toEqual({ x: 18.75, y: 37.5 });
		expect(country(build(), 'DD').anchor).toEqual({ x: 93.75, y: 87.5 });
	});

	it('gives each series` value by index, null where it has none', () => {
		const model = build();
		expect(country(model, 'AA').values).toEqual([10, 3]);
		expect(country(model, 'CC').values).toEqual([2, null]);
		expect(country(model, 'DD').values).toEqual([null, null]);
	});

	it('reads codes in any case', () => {
		const model = createMapModel({ grid, series: [{ label: '', data: { aa: 4, Bb: 2 } }] });
		expect(country(model, 'AA').values).toEqual([4]);
		expect(country(model, 'BB').values).toEqual([2]);
	});

	it('adds up values given under codes that differ only in case', () => {
		const model = createMapModel({ grid, series: [{ label: '', data: { aa: 4, AA: 2 } }] });
		expect(country(model, 'AA').values).toEqual([6]);
	});

	it('treats null, undefined, NaN and infinities as no data', () => {
		const model = createMapModel({
			grid,
			series: [{ label: 'X', data: { AA: null, BB: undefined, CC: NaN, DD: Infinity } }]
		});
		expect(model.countries.map((c) => c.values[0])).toEqual([null, null, null, null]);
		expect(model.countries.map((c) => c.label)).toEqual(['Aland', 'Bland', 'Cland', 'Dland']);
		expect(model.series[0].hasData).toBe(false);
	});

	describe('strengths', () => {
		it('tints a country with its strongest series and hatches it with the next', () => {
			const model = build();
			// Active: 0..10, Inactive: 0..8, five steps from 0.2.
			const aa = country(model, 'AA');
			expect(aa.fill).toEqual({ series: 0, t: 1 });
			expect(aa.hatch).toEqual([{ series: 1, t: 0.4 }]);
			const bb = country(model, 'BB');
			expect(bb.fill).toEqual({ series: 1, t: 1 });
			expect(bb.hatch).toHaveLength(1);
			expect(bb.hatch[0].series).toBe(0);
			expect(bb.hatch[0].t).toBeCloseTo(0.6, 12);
			const cc = country(model, 'CC');
			expect(cc.fill?.series).toBe(0);
			expect(cc.fill?.t).toBeCloseTo(0.2, 12);
			expect(cc.hatch).toEqual([]);
		});

		it('leaves a country with no value above min untinted', () => {
			const dd = country(build(), 'DD');
			expect(dd.fill).toBeNull();
			expect(dd.hatch).toEqual([]);
			expect(dd.hatchD).toEqual(['', '']);
		});

		it('gives a tie to the earlier series', () => {
			const model = createMapModel({
				grid,
				series: [
					{ label: 'A', data: { AA: 4, BB: 2 } },
					{ label: 'B', data: { AA: 4, BB: 2 } }
				]
			});
			expect(country(model, 'AA').fill?.series).toBe(0);
			expect(country(model, 'AA').hatch.map((m) => m.series)).toEqual([1]);
			expect(country(model, 'BB').fill?.series).toBe(0);
		});

		it('hatches only the second and third strongest of four series', () => {
			const model = createMapModel({
				grid,
				steps: 0,
				series: [
					{ label: 'A', data: { AA: 1, BB: 10 }, max: 10 },
					{ label: 'B', data: { AA: 4 }, max: 10 },
					{ label: 'C', data: { AA: 9 }, max: 10 },
					{ label: 'D', data: { AA: 6 }, max: 10 }
				]
			});
			const aa = country(model, 'AA');
			expect(aa.fill?.series).toBe(2);
			expect(aa.hatch.map((m) => m.series)).toEqual([3, 1]);
			const inset = hatchInset(DEFAULT_GAP, 'square');
			expect(aa.hatchD).toEqual([
				hatchPath(grid.countries.AA.runs, 'rise', inset),
				hatchPath(grid.countries.AA.runs, 'fall', inset)
			]);
		});

		it('hatches a second series rising, and leaves the falling strokes empty', () => {
			const aa = country(build(), 'AA');
			expect(aa.hatchD[0]).toBe(
				hatchPath(grid.countries.AA.runs, 'rise', hatchInset(DEFAULT_GAP, 'square'))
			);
			expect(aa.hatchD[0]).not.toBe('');
			expect(aa.hatchD[1]).toBe('');
		});

		it('keeps hatch strokes inside round dots for round cells', () => {
			const aa = country(build({ shape: 'round', gap: 0.2 }), 'AA');
			expect(aa.hatchD[0]).toBe(
				hatchPath(grid.countries.AA.runs, 'rise', hatchInset(0.2, 'round'))
			);
		});

		it('counts zero as a value that draws nothing', () => {
			const model = createMapModel({ grid, series: [{ label: 'A', data: { AA: 0, BB: 4 } }] });
			const aa = country(model, 'AA');
			expect(aa.values).toEqual([0]);
			expect(aa.fill).toBeNull();
			expect(aa.label).toBe('Aland: A 0');
		});

		it('draws nothing at or below a series` own min', () => {
			const model = createMapModel({
				grid,
				series: [{ label: 'A', data: { AA: 5, BB: 3, CC: 9 }, min: 5 }]
			});
			expect(country(model, 'AA').fill).toBeNull();
			expect(country(model, 'BB').fill).toBeNull();
			expect(country(model, 'CC').fill).toEqual({ series: 0, t: 1 });
		});

		it('draws a value above max at full strength', () => {
			const model = createMapModel({ grid, series: [{ label: 'A', data: { AA: 50 }, max: 10 }] });
			expect(country(model, 'AA').fill).toEqual({ series: 0, t: 1 });
			expect(model.series[0].max).toBe(10);
		});

		it('draws every value at full strength with one step', () => {
			const model = build({ steps: 1 });
			expect(model.countries.map((c) => c.fill?.t ?? 0)).toEqual([1, 1, 1, 0]);
		});

		it('draws a continuous ramp with no steps', () => {
			const model = build({ steps: 0, floor: 0 });
			expect(country(model, 'BB').hatch[0].t).toBe(0.5);
			expect(country(model, 'CC').fill?.t).toBe(0.2);
		});

		it('ranks values on a quantile scale, repeated values sharing a rank', () => {
			const model = createMapModel({
				grid,
				scale: 'quantile',
				steps: 2,
				series: [{ label: 'A', data: { AA: 5, BB: 5, CC: 100 } }]
			});
			// Two distinct values: 5 at 1/2 (the first level), 100 at 1 (the second).
			expect(model.countries.map((c) => c.fill?.t ?? 0)).toEqual([0.2, 0.2, 1, 0]);
			expect(model.series[0].stops).toEqual([
				{ t: 0.2, from: 5, to: 5 },
				{ t: 1, from: 100, to: 100 }
			]);
		});

		it('passes a caller`s scale the value, min and max, and draws nothing where it returns NaN', () => {
			const calls: number[][] = [];
			const model = createMapModel({
				grid,
				steps: 0,
				floor: 0,
				scale: (value, min, max) => {
					calls.push([value, min, max]);
					return value === 5 ? NaN : 0.25;
				},
				series: [{ label: 'A', data: { AA: 10, BB: 5 } }]
			});
			expect(calls).toEqual([
				[10, 0, 10],
				[5, 0, 10]
			]);
			expect(country(model, 'AA').fill).toEqual({ series: 0, t: 0.25 });
			expect(country(model, 'BB').fill).toBeNull();
			expect(country(model, 'BB').values).toEqual([5]);
		});

		it('draws nothing of a series whose max is not above its min', () => {
			const model = createMapModel({
				grid,
				series: [{ label: 'A', data: { AA: 10, BB: 5 }, min: 2, max: 2 }]
			});
			expect(model.countries.every((c) => c.fill === null)).toBe(true);
			expect(model.series[0].hasData).toBe(true);
		});
	});

	describe('label', () => {
		it('names the country and every series with a value', () => {
			const model = build();
			expect(country(model, 'AA').label).toBe('Aland: Active 10, Inactive 3');
			expect(country(model, 'CC').label).toBe('Cland: Active 2');
		});

		it('is the name alone without data', () => {
			expect(country(build(), 'DD').label).toBe('Dland');
		});

		it('gives only the value for a series without a label', () => {
			const model = createMapModel({ grid, series: [{ label: '', data: { AA: 12 } }] });
			expect(country(model, 'AA').label).toBe('Aland: 12');
		});

		it('leaves out a series without a value, keeping the others in order', () => {
			const model = createMapModel({
				grid,
				series: [
					{ label: 'A', data: { BB: 1 } },
					{ label: 'B', data: { AA: 2 } },
					{ label: 'C', data: { AA: 3 } }
				]
			});
			expect(country(model, 'AA').label).toBe('Aland: B 2, C 3');
		});

		it('writes values with toLocaleString(`en`) by default', () => {
			const model = createMapModel({ grid, series: [{ label: 'Users', data: { AA: 1234567.5 } }] });
			expect(country(model, 'AA').label).toBe('Aland: Users 1,234,567.5');
		});

		it('writes values with a series` own format', () => {
			const model = createMapModel({
				grid,
				series: [{ label: 'Share', data: { AA: 0.25 }, format: (v) => `${v * 100}%` }]
			});
			expect(country(model, 'AA').label).toBe('Aland: Share 25%');
		});
	});
});

describe('createMapModel: series', () => {
	it('describes each series', () => {
		const [first, second] = build().series;
		expect(first).toMatchObject({
			index: 0,
			label: 'Active',
			color: null,
			min: 0,
			max: 10,
			hasData: true
		});
		expect(first.format).toBe(defaultFormat);
		expect(second.index).toBe(1);
		expect(second.max).toBe(8);
	});

	it('keeps the caller`s colour, min, max and format', () => {
		const format = (v: number) => `${v}!`;
		const [series] = createMapModel({
			grid,
			series: [{ label: 'A', data: { AA: 1 }, color: '#ff0000', min: -5, max: 50, format }]
		}).series;
		expect(series).toMatchObject({ color: '#ff0000', min: -5, max: 50 });
		expect(series.format).toBe(format);
	});

	it('takes max from the largest value on the map, ignoring codes not on it', () => {
		const [series] = createMapModel({
			grid,
			series: [{ label: 'A', data: { AA: 4, BB: 7, XX: 1000, zz: 500 } }]
		}).series;
		expect(series.max).toBe(7);
		expect(series.stops.at(-1)?.to).toBe(7);
	});

	it('has no data when no country on the map has a value above min', () => {
		const offMap = createMapModel({ grid, series: [{ label: 'A', data: { XX: 5 } }] });
		expect(offMap.series[0].hasData).toBe(false);
		expect(offMap.countries.every((c) => c.values[0] === null)).toBe(true);
		const zeros = createMapModel({ grid, series: [{ label: 'A', data: { AA: 0, BB: 0 } }] });
		expect(zeros.series[0].hasData).toBe(false);
		expect(zeros.series[0].max).toBe(0);
	});

	it('gives a series without any value on the map max = min and null legend values', () => {
		const [series] = createMapModel({ grid, series: [{ label: 'A', data: {} }] }).series;
		expect(series.max).toBe(series.min);
		expect(series.stops).toHaveLength(DEFAULT_STEPS);
		expect(series.stops.every((s) => s.from === null && s.to === null)).toBe(true);
	});

	it('keeps a legend for a series with a caller`s max but no data', () => {
		const [series] = createMapModel({ grid, series: [{ label: 'A', data: {}, max: 50 }] }).series;
		expect(series.hasData).toBe(false);
		expect(series.stops[0]).toMatchObject({ from: 0, to: 10 });
	});
});

describe('createMapModel: remap', () => {
	it('gives a country`s cells to a country on the map, which keeps its name and anchor', () => {
		const model = createMapModel({ grid, series: [], remap: { CC: 'AA' } });
		expect(model.countries.map((c) => c.code)).toEqual(['AA', 'BB', 'DD']);
		const aa = country(model, 'AA');
		expect(aa.name).toBe('Aland');
		expect(aa.anchor).toEqual({ x: 18.75, y: 37.5 });
		expect(aa.d).toBe(cellsPath([0, 0, 3, 1, 0, 2, 2, 1, 1, 2, 3, 1]));
	});

	it('adds the remapped code`s values to its target`s', () => {
		const model = createMapModel({
			grid,
			series: [
				{ label: 'A', data: { AA: 1, CC: 2 } },
				{ label: 'B', data: { CC: 5 } },
				{ label: 'C', data: { AA: 7, CC: null } }
			],
			remap: { CC: 'AA' }
		});
		expect(country(model, 'AA').values).toEqual([3, 5, 7]);
		expect(model.series[0].max).toBe(3);
	});

	it('renames a country to a code not on the map, in place, keeping its name and anchor', () => {
		const model = createMapModel({
			grid,
			series: [{ label: 'A', data: { BB: 4, zz: 1 } }],
			remap: { BB: 'ZZ' }
		});
		expect(model.countries.map((c) => c.code)).toEqual(['AA', 'ZZ', 'CC', 'DD']);
		const zz = country(model, 'ZZ');
		expect(zz.name).toBe('Bland');
		expect(zz.anchor).toEqual({ x: 81.25, y: 37.5 });
		expect(zz.d).toBe(cellsPath(grid.countries.BB.runs));
		// Values under either code reach the renamed country.
		expect(zz.values).toEqual([5]);
	});

	it('reads remap codes in any case', () => {
		const model = createMapModel({
			grid,
			series: [{ label: 'A', data: { cc: 2 } }],
			remap: { cc: 'aa' }
		});
		expect(model.countries.map((c) => c.code)).toEqual(['AA', 'BB', 'DD']);
		expect(country(model, 'AA').values).toEqual([2]);
	});

	it('ignores a pair whose left-hand code is not on the map, or that points at itself', () => {
		const model = createMapModel({
			grid,
			series: [{ label: 'A', data: { XX: 9, AA: 1 } }],
			remap: { XX: 'AA', BB: 'bb' }
		});
		expect(model.countries.map((c) => c.code)).toEqual(['AA', 'BB', 'CC', 'DD']);
		expect(country(model, 'AA').values).toEqual([1]);
		expect(country(model, 'BB').d).toBe(cellsPath(grid.countries.BB.runs));
	});

	it('applies pairs in order, each against the map the earlier ones left', () => {
		// CC goes into DD, then DD (now with CC's cell) into AA.
		const model = createMapModel({
			grid,
			series: [{ label: 'A', data: { CC: 1, DD: 2, AA: 4 } }],
			remap: { CC: 'DD', DD: 'AA' }
		});
		expect(model.countries.map((c) => c.code)).toEqual(['AA', 'BB']);
		expect(country(model, 'AA').values).toEqual([7]);
		expect(country(model, 'AA').d).toBe(cellsPath([0, 0, 3, 1, 0, 2, 2, 1, 1, 2, 3, 1, 3, 7, 1]));
		// The other order: AA into DD first, after which CC still goes into DD.
		const reversed = createMapModel({ grid, series: [], remap: { AA: 'DD', CC: 'DD' } });
		expect(reversed.countries.map((c) => c.code)).toEqual(['BB', 'DD']);
		expect(country(reversed, 'DD').name).toBe('Dland');
	});

	it('does nothing for a pair whose left-hand code an earlier pair took off the map', () => {
		const model = createMapModel({ grid, series: [], remap: { CC: 'AA', cc: 'BB' } });
		expect(country(model, 'BB').d).toBe(cellsPath(grid.countries.BB.runs));
	});

	it('hatches a merged country over all its cells', () => {
		const model = createMapModel({
			grid,
			series: [
				{ label: 'A', data: { AA: 10 } },
				{ label: 'B', data: { CC: 10 } }
			],
			remap: { CC: 'AA' }
		});
		const aa = country(model, 'AA');
		expect(aa.hatchD[0]).toBe(
			hatchPath([0, 0, 3, 1, 0, 2, 2, 1, 1, 2, 3, 1], 'rise', hatchInset(DEFAULT_GAP, 'square'))
		);
	});
});
