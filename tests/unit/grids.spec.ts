import { readFileSync } from 'node:fs';
import countries from 'world-countries';
import { describe, expect, it } from 'vitest';
import {
	buildGrid,
	gridModule,
	loadSources,
	SPECS,
	type Polygon
} from '../../scripts/build-grid.js';
import { cellCount, countryAt } from '../../src/lib/core/grid.js';
import coarse from '../../src/lib/grids/world-coarse.js';
import fine from '../../src/lib/grids/world-fine.js';
import finer from '../../src/lib/grids/world-finer.js';
import finest from '../../src/lib/grids/world-finest.js';
import world from '../../src/lib/grids/world.js';
import type { PixelGrid } from '../../src/lib/types.js';

const GRIDS: [name: string, grid: PixelGrid, step: number, cols: number, rows: number][] = [
	['world-coarse', coarse, 3, 120, 47],
	['world', world, 2, 180, 70],
	['world-fine', fine, 1, 360, 140],
	['world-finer', finer, 0.5, 720, 280],
	['world-finest', finest, 0.25, 1440, 560]
];

/** Every code a country may have: ISO 3166-1 alpha-2, plus XK, all in world-countries. */
const KNOWN = new Set(countries.map((c) => c.cca2));

const REQUIRED = [
	...countries.filter((c) => c.independent).map((c) => c.cca2),
	'XK',
	'TW',
	'PS',
	'HK',
	'MO',
	'PR',
	'GL'
];

/** A country's cells, as `row * cols + col`. */
function cells(grid: PixelGrid, code: string): Set<number> {
	const out = new Set<number>();
	const { runs } = grid.countries[code];
	for (let i = 0; i < runs.length; i += 3) {
		for (let k = 0; k < runs[i + 2]; k++) out.add(runs[i] * grid.cols + runs[i + 1] + k);
	}
	return out;
}

/** The 4-connected pieces of a set of cells, largest first. */
function pieces(grid: PixelGrid, set: Set<number>): number[][] {
	const seen = new Set<number>();
	const out: number[][] = [];
	for (const start of set) {
		if (seen.has(start)) continue;
		const piece = [start];
		seen.add(start);
		for (let k = 0; k < piece.length; k++) {
			const i = piece[k];
			const c = i % grid.cols;
			for (const n of [
				i - grid.cols,
				i + grid.cols,
				c > 0 ? i - 1 : -1,
				c < grid.cols - 1 ? i + 1 : -1
			]) {
				if (set.has(n) && !seen.has(n)) {
					seen.add(n);
					piece.push(n);
				}
			}
		}
		out.push(piece);
	}
	return out.sort((a, b) => b.length - a.length);
}

/** The cell holding a point, as `row * cols + col`. */
function at(grid: PixelGrid, lon: number, lat: number): number {
	const row = Math.floor((grid.north - lat) / grid.step);
	const col = Math.floor(((((lon - grid.west) % 360) + 360) % 360) / grid.step);
	return row * grid.cols + col;
}

describe.each(GRIDS)('%s', (_, grid, step, cols, rows) => {
	const codes = Object.keys(grid.countries);

	it('has the size it says', () => {
		expect(grid).toMatchObject({ cols, rows, step, west: -170, north: 84 });
	});

	it('has well-formed runs, inside the grid, sorted, with no cell claimed twice', () => {
		const claimed = new Set<number>();
		for (const code of codes) {
			const { runs } = grid.countries[code];
			expect(runs.length % 3, code).toBe(0);
			expect(runs.length, code).toBeGreaterThan(0);
			let last = -1;
			for (let i = 0; i < runs.length; i += 3) {
				const [row, col, length] = runs.slice(i, i + 3);
				expect(Number.isInteger(row) && row >= 0 && row < rows, `${code} row ${row}`).toBe(true);
				expect(Number.isInteger(col) && col >= 0, `${code} col ${col}`).toBe(true);
				expect(Number.isInteger(length) && length >= 1, `${code} length`).toBe(true);
				expect(col + length, code).toBeLessThanOrEqual(cols);
				const start = row * cols + col;
				expect(start, `${code} runs sorted and apart`).toBeGreaterThan(last);
				last = start + length - 1;
				for (let k = 0; k < length; k++) {
					expect(claimed.has(start + k), `${code} cell ${start + k}`).toBe(false);
					claimed.add(start + k);
				}
			}
		}
	});

	it('anchors every country on one of its cells', () => {
		for (const code of codes) {
			const [col, row] = grid.countries[code].anchor;
			expect(cells(grid, code).has(row * cols + col), code).toBe(true);
		}
	});

	it('keys countries by ISO 3166-1 alpha-2 (or XK) and names them all', () => {
		for (const code of codes) {
			expect(code).toMatch(/^[A-Z]{2}$/);
			expect(KNOWN.has(code), code).toBe(true);
			expect(typeof grid.countries[code].name, code).toBe('string');
			expect(grid.countries[code].name.trim(), code).not.toBe('');
		}
		expect(grid.countries.XK?.name).toBe('Kosovo');
	});

	it('has every independent country and the required territories', () => {
		const missing = REQUIRED.filter((code) => !grid.countries[code]);
		expect(missing).toEqual([]);
	});

	it('folds the features without a code into the countries that hold them', () => {
		expect(grid.countries.CY).toBeDefined();
		expect(grid.countries.SO).toBeDefined();
		expect(grid.countries.AQ).toBeUndefined();
	});

	it('gives a forced country exactly one cell', () => {
		for (const code of codes) {
			if (grid.countries[code].forced) expect(cellCount(grid.countries[code]), code).toBe(1);
		}
	});

	it('keeps the oceans empty', () => {
		expect(countryAt(grid, -140, 0)).toBeNull(); // mid-Pacific
		expect(countryAt(grid, -30, 30)).toBeNull(); // mid-Atlantic
		expect(countryAt(grid, -20, -30)).toBeNull(); // South Atlantic
		expect(countryAt(grid, 80, -20)).toBeNull(); // Indian Ocean
	});

	it('puts capitals well inside their countries in their countries', () => {
		const capitals: [string, number, number][] = [
			['RU', 37.62, 55.75], // Moscow
			['BR', -47.88, -15.79], // Brasília
			['CN', 116.4, 39.9], // Beijing
			['AU', 149.13, -35.28], // Canberra
			['IN', 77.21, 28.61], // New Delhi
			['MX', -99.13, 19.43], // Mexico City
			['ES', -3.7, 40.42], // Madrid
			['CA', -75.7, 45.42], // Ottawa
			['US', -77.04, 38.91], // Washington
			['IR', 51.39, 35.69], // Tehran
			['SA', 46.72, 24.71], // Riyadh
			['UA', 30.52, 50.45], // Kyiv
			['KZ', 71.45, 51.17] // Astana
		];
		for (const [code, lon, lat] of capitals) expect(countryAt(grid, lon, lat), code).toBe(code);
	});

	it('joins Central America up from Mexico to Colombia', () => {
		const land = new Set<number>();
		for (const code of codes) for (const i of cells(grid, code)) land.add(i);
		const mexicoCity = at(grid, -99.13, 19.43);
		const bogota = at(grid, -74.07, 4.71);
		const piece = pieces(grid, land).find((p) => p.includes(mexicoCity));
		expect(piece?.includes(bogota)).toBe(true);
	});

	it('draws Chile without a gap in its rows', () => {
		const chileRows = new Set([...cells(grid, 'CL')].map((i) => Math.floor(i / cols)));
		const top = Math.min(...chileRows);
		const bottom = Math.max(...chileRows);
		expect(chileRows.size).toBe(bottom - top + 1);
		expect(bottom - top).toBeGreaterThan(30 / step);
	});

	it('anchors France in Europe and the United States in the lower 48', () => {
		const [fc, fr] = grid.countries.FR.anchor;
		expect(-170 + (fc + 0.5) * step).toBeGreaterThan(-6);
		expect(84 - (fr + 0.5) * step).toBeGreaterThan(41);
		const [uc, ur] = grid.countries.US.anchor;
		const usLon = -170 + (uc + 0.5) * step;
		const usLat = 84 - (ur + 0.5) * step;
		expect(usLon).toBeGreaterThan(-125);
		expect(usLat).toBeLessThan(49);
		expect(usLat).toBeGreaterThan(25);
	});
});

describe('world-fine', () => {
	it('puts a dozen capitals in their countries', () => {
		const capitals: [string, number, number][] = [
			['FR', 2.35, 48.86], // Paris
			['BR', -47.88, -15.79], // Brasília
			['AU', 149.13, -35.28], // Canberra
			['RU', 37.62, 55.75], // Moscow
			['CN', 116.4, 39.9], // Beijing
			['KE', 36.82, -1.29], // Nairobi
			['CA', -75.7, 45.42], // Ottawa
			['IN', 77.21, 28.61], // New Delhi
			['ES', -3.7, 40.42], // Madrid
			['EG', 31.24, 30.04], // Cairo
			['MX', -99.13, 19.43], // Mexico City
			['RS', 20.46, 44.79] // Belgrade
		];
		for (const [code, lon, lat] of capitals) expect(countryAt(fine, lon, lat), code).toBe(code);
	});

	it('draws Chile, Vietnam and Mexico each in one piece', () => {
		for (const code of ['CL', 'VN', 'MX']) {
			expect(pieces(fine, cells(fine, code)).length, code).toBe(1);
		}
	});
});

describe('world (the default)', () => {
	it('puts capitals in their countries', () => {
		const capitals: [string, number, number][] = [
			['FR', 2.35, 48.86], // Paris
			['KE', 36.82, -1.29], // Nairobi
			['EG', 31.24, 30.04], // Cairo
			['RS', 20.46, 44.79], // Belgrade
			['GB', -0.13, 51.5], // London
			['IE', -6.26, 53.35], // Dublin
			['IT', 12.5, 41.9], // Rome
			['JP', 139.69, 35.69], // Tokyo
			['KR', 127, 37.5], // Seoul
			['KP', 125.75, 39.03], // Pyongyang
			['CU', -82.4, 23.1], // Havana
			['IS', -21.9, 64.1], // Reykjavík
			['MG', 47.5, -18.9], // Antananarivo
			['PH', 121, 14.6], // Manila
			['VN', 105.8, 21], // Hanoi
			['NZ', 174.8, -41.3], // Wellington
			['CY', 33.36, 35.17] // Nicosia
		];
		for (const [code, lon, lat] of capitals) expect(countryAt(world, lon, lat), code).toBe(code);
	});

	it('keeps narrow seas and bays open', () => {
		const seas: [string, number, number][] = [
			['Red Sea', 38.5, 20],
			['Black Sea', 34, 43.2],
			['Caspian Sea', 51, 42],
			['Mediterranean', 18, 34],
			['Adriatic', 16, 42.5],
			['Persian Gulf', 53, 25],
			['Hudson Bay', -85, 60],
			['Baltic', 19.5, 57.5],
			['Gulf of Bothnia', 20.5, 62.5],
			['Irish Sea', -5, 54],
			['North Sea', 3, 56],
			['Sea of Japan', 134, 40],
			['Yellow Sea', 123, 36],
			['Gulf of Mexico', -90, 25],
			['Bay of Bengal', 88, 15]
		];
		for (const [sea, lon, lat] of seas) expect(countryAt(world, lon, lat), sea).toBeNull();
	});

	it('draws the countries a map is recognised by', () => {
		const least: Record<string, number> = {
			IT: 6,
			JP: 8,
			GB: 6,
			IE: 2,
			NZ: 6,
			NO: 15,
			VN: 5,
			KR: 2,
			KP: 2,
			CU: 3,
			IS: 3,
			MG: 8,
			LK: 1,
			ID: 20,
			PH: 4,
			MY: 4,
			CL: 15
		};
		for (const [code, n] of Object.entries(least)) {
			const country = world.countries[code];
			expect(country?.forced, code).toBeUndefined();
			expect(cellCount(country), code).toBeGreaterThanOrEqual(n);
		}
		for (const code of ['CL', 'VN', 'JP', 'CU', 'MG', 'IS', 'KR', 'KP']) {
			expect(pieces(world, cells(world, code)).length, code).toBe(1);
		}
	});

	it('keeps Great Britain and Ireland apart', () => {
		const britain = pieces(world, cells(world, 'GB'))[0];
		const ireland = cells(world, 'IE');
		const touching = britain.some((i) =>
			[i - 1, i + 1, i - 180, i + 180].some((n) => ireland.has(n))
		);
		expect(touching).toBe(false);
	});
});

describe('the smallest countries', () => {
	/** How far a forced country's one cell is from where the country is, in cells. */
	function astray(grid: PixelGrid, code: string): number {
		const [lat, lon] = countries.find((c) => c.cca2 === code)!.latlng;
		const [col, row] = grid.countries[code].anchor;
		const across = Math.abs(col + 0.5 - (lon - grid.west) / grid.step);
		return Math.hypot(
			Math.min(across, grid.cols - across),
			row + 0.5 - (grid.north - lat) / grid.step
		);
	}

	it('sit within a cell and a half of where they are on the default grid', () => {
		const forced = Object.keys(world.countries).filter((code) => world.countries[code].forced);
		expect(forced.length).toBeGreaterThan(20);
		for (const code of forced) expect(astray(world, code), code).toBeLessThan(1.5);
	});

	it('never stray more than two cells on the other grids', () => {
		for (const grid of [coarse, fine]) {
			for (const code of Object.keys(grid.countries)) {
				if (grid.countries[code].forced) expect(astray(grid, code), code).toBeLessThan(2);
			}
		}
	});

	it('stay within two degrees on the two finest grids', () => {
		for (const grid of [finer, finest]) {
			const forced = Object.keys(grid.countries).filter((code) => grid.countries[code].forced);
			expect(forced.length).toBeGreaterThan(10);
			for (const code of forced) expect(astray(grid, code) * grid.step, code).toBeLessThan(2);
		}
	});

	it('gives every Balkan capital to its own country on the two finest grids', () => {
		const capitals: [code: string, lon: number, lat: number][] = [
			['RS', 20.46, 44.82],
			['XK', 21.17, 42.66],
			['SI', 14.51, 46.06],
			['HR', 15.98, 45.81],
			['BA', 18.41, 43.86],
			['ME', 19.26, 42.44],
			['MK', 21.43, 42.0],
			['AL', 19.82, 41.33]
		];
		for (const grid of [finer, finest]) {
			for (const [code, lon, lat] of capitals) expect(countryAt(grid, lon, lat), code).toBe(code);
			for (const [code] of capitals) expect(grid.countries[code].forced, code).toBeUndefined();
		}
	});

	it('draws the Balkans in order on the default grid', () => {
		// Belgrade, Pristina, Ljubljana, Zagreb, Sarajevo, Podgorica, Skopje, Tirana.
		expect(countryAt(world, 20.46, 44.82)).toBe('RS');
		expect(countryAt(world, 21.17, 42.66)).toBe('XK');
		expect(world.countries.XK.forced).toBeUndefined();
		expect(cellCount(world.countries.RS)).toBe(2);
		// Slovenia has no cell of its own to win: it sits at the head of the Adriatic, beside
		// Croatia and under Austria, and not north of the Alps.
		const [siCol, siRow] = world.countries.SI.anchor;
		const [hrCol, hrRow] = world.countries.HR.anchor;
		expect([siCol, siRow]).toEqual([hrCol - 1, hrRow]);
		expect(countryAt(world, 18.4, 43.0)).toBe('ME');
		expect(countryAt(world, 21.43, 41.0)).toBe('MK');
		expect(countryAt(world, 19.82, 41.33)).toBe('AL');
	});
});

describe('Israel, Palestine and the Golan Heights', () => {
	/** The codes of the source shapes holding a point, a shape's holes left out. */
	function holders(polygons: Polygon[], lon: number, lat: number): string[] {
		const inside = (ring: Float64Array) => {
			let odd = false;
			for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
				const [xi, yi, xj, yj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
				if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) odd = !odd;
			}
			return odd;
		};
		return polygons
			.filter((p) => inside(p.rings[0]) && !p.rings.slice(1).some(inside))
			.map((p) => p.code);
	}

	it('draws the Golan Heights as Syria in the shapes the grids are built from', () => {
		const polygons = loadSources();
		// Katzrin, Majdal Shams, Merom Golan, Ramot: the source file has them in Israel's shape.
		for (const [lon, lat] of [
			[35.69, 32.99],
			[35.77, 33.27],
			[35.78, 33.13],
			[35.67, 32.85]
		]) {
			expect(holders(polygons, lon, lat), `${lon}, ${lat}`).toEqual(['SY']);
		}
		// Tiberias, Kiryat Shmona, Safed: west of the 1949 line, Israel as before.
		for (const [lon, lat] of [
			[35.53, 32.79],
			[35.57, 33.21],
			[35.5, 32.96]
		]) {
			expect(holders(polygons, lon, lat), `${lon}, ${lat}`).toEqual(['IL']);
		}
		// Ramallah, East Jerusalem, Gaza City: Palestine, as the source file has them.
		for (const [lon, lat] of [
			[35.2, 31.9],
			[35.24, 31.78],
			[34.45, 31.5]
		]) {
			expect(holders(polygons, lon, lat), `${lon}, ${lat}`).toEqual(['PS']);
		}
	});

	it('gives the Golan to Syria on the finest grid, and leaves Galilee with Israel', () => {
		// Merom Golan, then Tiberias.
		expect(countryAt(finest, 35.78, 33.13)).toBe('SY');
		expect(countryAt(finest, 35.53, 32.79)).toBe('IL');
	});

	it('draws Palestine on its own ground on every grid of 2° or finer', () => {
		for (const grid of [world, fine, finer, finest]) {
			// Ramallah.
			expect(countryAt(grid, 35.2, 31.9), `${grid.step}°`).toBe('PS');
			expect(grid.countries.PS.forced, `${grid.step}°`).toBeUndefined();
		}
		// On the default grid both cells Palestine lies in went to Israel, for land worth half a
		// cell, and Palestine was put on one of Egypt's. Israel keeps the northern one (Haifa).
		expect(countryAt(world, 34.99, 32.79)).toBe('IL');
		expect(cellCount(world.countries.IL)).toBe(1);
		expect(cellCount(world.countries.PS)).toBe(1);
	});
});

describe('the generator', () => {
	it('writes the files that are committed', () => {
		const polygons = loadSources();
		for (const spec of SPECS) {
			const file = new URL(`../../src/lib/grids/${spec.name}.ts`, import.meta.url);
			expect(gridModule(spec, buildGrid(spec, polygons)), spec.name).toBe(
				readFileSync(file, 'utf8')
			);
		}
	}, 30_000);
});
