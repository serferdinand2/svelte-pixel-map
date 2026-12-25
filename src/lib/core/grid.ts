/**
 * Small questions asked of a grid: which cell holds a point, which country owns it, how many
 * cells a country has.
 */
import type { GridCountry, PixelGrid } from '../types.js';

/** Per grid: each cell's country, as an index into `codes` plus one (0 for sea). */
interface Lookup {
	codes: string[];
	owner: Uint16Array;
}

const lookups = new WeakMap<PixelGrid, Lookup>();

function lookup(grid: PixelGrid): Lookup {
	let found = lookups.get(grid);
	if (!found) {
		const codes = Object.keys(grid.countries);
		const owner = new Uint16Array(grid.cols * grid.rows);
		codes.forEach((code, k) => {
			const { runs } = grid.countries[code];
			for (let i = 0; i + 2 < runs.length; i += 3) {
				const start = runs[i] * grid.cols + runs[i + 1];
				owner.fill(k + 1, start, start + runs[i + 2]);
			}
		});
		found = { codes, owner };
		lookups.set(grid, found);
	}
	return found;
}

/** The index of the cell holding a point (`row * cols + col`), or -1 outside the grid. */
function cellIndex(grid: PixelGrid, longitude: number, latitude: number): number {
	const row = Math.floor((grid.north - latitude) / grid.step);
	if (!(row >= 0 && row < grid.rows)) return -1;
	const east = (((longitude - grid.west) % 360) + 360) % 360;
	const col = Math.floor(east / grid.step);
	if (!(col >= 0 && col < grid.cols)) return -1;
	return row * grid.cols + col;
}

/**
 * The cell that holds a point, as `[col, row]`, or null when the point is outside the grid.
 * Longitude wraps, so 190 is the same as -170; a latitude on a row's boundary belongs to the row
 * below it, and the grid's southern edge is outside it.
 *
 * @example cellAt(world, 2.35, 48.86) // Paris: [86, 17]
 */
export function cellAt(
	grid: PixelGrid,
	longitude: number,
	latitude: number
): [col: number, row: number] | null {
	const i = cellIndex(grid, longitude, latitude);
	return i < 0 ? null : [i % grid.cols, Math.floor(i / grid.cols)];
}

/**
 * The code of the country whose cell holds a point, or null for sea and for a point outside
 * the grid. Longitude wraps. The first call for a grid builds a lookup of its cells, kept for
 * as long as the grid is; later calls allocate nothing.
 *
 * @example countryAt(world, 2.35, 48.86) // 'FR'
 */
export function countryAt(grid: PixelGrid, longitude: number, latitude: number): string | null {
	const i = cellIndex(grid, longitude, latitude);
	if (i < 0) return null;
	const { codes, owner } = lookup(grid);
	const k = owner[i];
	return k === 0 ? null : codes[k - 1];
}

/** How many cells a country has: the sum of its runs' lengths. */
export function cellCount(country: GridCountry): number {
	let n = 0;
	for (let i = 2; i < country.runs.length; i += 3) n += country.runs[i];
	return n;
}
