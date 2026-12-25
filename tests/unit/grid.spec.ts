import { describe, expect, it } from 'vitest';
import { cellAt, cellCount, countryAt } from '../../src/lib/core/grid.js';
import world from '../../src/lib/grids/world.js';
import type { PixelGrid } from '../../src/lib/types.js';
import { fixtureGrid } from '../fixtures/grid.js';

// The fixture: 8 × 4 cells of 10°, from 40°W and 20°N.
//
//        col 0 1 2 3 4 5 6 7
//   row 0    A A A . . B B .
//   row 1    A A . . . B B B
//   row 2    . A . C . . B .
//   row 3    . . . . . . . D

describe('cellAt', () => {
	it('finds the cell that holds a point', () => {
		expect(cellAt(fixtureGrid, -35, 15)).toEqual([0, 0]);
		expect(cellAt(fixtureGrid, -5, -5)).toEqual([3, 2]);
		expect(cellAt(fixtureGrid, 35, -15)).toEqual([7, 3]);
	});

	it('puts a point on a boundary in the cell to its east and south', () => {
		expect(cellAt(fixtureGrid, -40, 20)).toEqual([0, 0]);
		expect(cellAt(fixtureGrid, -30, 10)).toEqual([1, 1]);
	});

	it('wraps longitude', () => {
		expect(cellAt(fixtureGrid, -35 + 360, 15)).toEqual([0, 0]);
		expect(cellAt(fixtureGrid, -35 - 720, 15)).toEqual([0, 0]);
		expect(cellAt(world, 190, 0)).toEqual(cellAt(world, -170, 0));
		expect(cellAt(world, 179, 0)).toEqual([174, 42]);
		expect(cellAt(world, -179, 0)).toEqual([175, 42]);
	});

	it('is null outside the grid', () => {
		expect(cellAt(fixtureGrid, 0, 20.5)).toBeNull();
		expect(cellAt(fixtureGrid, 0, -20)).toBeNull(); // the southern edge is outside
		expect(cellAt(fixtureGrid, 45, 0)).toBeNull(); // east of a grid narrower than the world
		expect(cellAt(world, 0, 85)).toBeNull();
		expect(cellAt(world, 0, -60)).toBeNull();
		expect(cellAt(world, Number.NaN, 0)).toBeNull();
		expect(cellAt(world, 0, Number.NaN)).toBeNull();
		expect(cellAt(world, Number.POSITIVE_INFINITY, 0)).toBeNull();
	});
});

describe('countryAt', () => {
	it('names the country whose cell holds a point', () => {
		expect(countryAt(fixtureGrid, -35, 15)).toBe('AA');
		expect(countryAt(fixtureGrid, -25, -5)).toBe('AA');
		expect(countryAt(fixtureGrid, 15, 5)).toBe('BB');
		expect(countryAt(fixtureGrid, -5, -5)).toBe('CC');
		expect(countryAt(fixtureGrid, 35, -15)).toBe('DD');
	});

	it('is null for sea and outside the grid', () => {
		expect(countryAt(fixtureGrid, 0, 15)).toBeNull();
		expect(countryAt(fixtureGrid, -35, -15)).toBeNull();
		expect(countryAt(fixtureGrid, 0, 30)).toBeNull();
		expect(countryAt(fixtureGrid, 45, 0)).toBeNull();
		expect(countryAt(fixtureGrid, Number.NaN, 0)).toBeNull();
	});

	it('wraps longitude', () => {
		expect(countryAt(fixtureGrid, 15 + 360, 5)).toBe('BB');
		expect(countryAt(world, 37.62 + 360, 55.75)).toBe('RU');
		expect(countryAt(world, 177, 66)).toBe('RU'); // Chukotka, west of the antimeridian
		expect(countryAt(world, -175, 66)).toBe('RU'); // and east of it
	});

	it('answers each grid from its own cells', () => {
		const other: PixelGrid = {
			...fixtureGrid,
			countries: { ZZ: { name: 'Zland', runs: [0, 0, 8], anchor: [0, 0] } }
		};
		expect(countryAt(fixtureGrid, 5, 15)).toBeNull();
		expect(countryAt(other, 5, 15)).toBe('ZZ');
		expect(countryAt(fixtureGrid, -35, 15)).toBe('AA');
		expect(countryAt(other, -35, 15)).toBe('ZZ');
	});

	it('agrees with the runs of every country of the world grid', () => {
		for (const [code, country] of Object.entries(world.countries)) {
			const { runs } = country;
			for (let i = 0; i < runs.length; i += 3) {
				for (let k = 0; k < runs[i + 2]; k++) {
					const lon = world.west + (runs[i + 1] + k + 0.5) * world.step;
					const lat = world.north - (runs[i] + 0.5) * world.step;
					if (countryAt(world, lon, lat) !== code) {
						expect.fail(`${code} at ${lon}, ${lat} is ${countryAt(world, lon, lat)}`);
					}
				}
			}
		}
		expect(countryAt(world, 2.35, 48.86)).toBe('FR');
	});
});

describe('cellCount', () => {
	it('adds up the lengths of the runs', () => {
		expect(cellCount(fixtureGrid.countries.AA)).toBe(6);
		expect(cellCount(fixtureGrid.countries.BB)).toBe(6);
		expect(cellCount(fixtureGrid.countries.DD)).toBe(1);
		expect(cellCount({ name: 'None', runs: [], anchor: [0, 0] })).toBe(0);
	});
});
