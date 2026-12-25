import type { PixelGrid } from '../../src/lib/types.js';

/**
 * A made-up 8 by 4 map for tests, so they don't depend on the generated world:
 *
 *        col 0 1 2 3 4 5 6 7
 *   row 0    A A A . . B B .
 *   row 1    A A . . . B B B
 *   row 2    . A . C . . B .
 *   row 3    . . . . . . . D
 *
 * AA has 6 cells in 3 runs, BB 6 cells in 3 runs, CC and DD one cell each (DD forced).
 */
export const fixtureGrid: PixelGrid = {
	cols: 8,
	rows: 4,
	step: 10,
	west: -40,
	north: 20,
	countries: {
		AA: { name: 'Aland', runs: [0, 0, 3, 1, 0, 2, 2, 1, 1], anchor: [1, 1] },
		BB: { name: 'Bland', runs: [0, 5, 2, 1, 5, 3, 2, 6, 1], anchor: [6, 1] },
		CC: { name: 'Cland', runs: [2, 3, 1], anchor: [3, 2] },
		DD: { name: 'Dland', runs: [3, 7, 1], anchor: [7, 3], forced: true }
	}
};

/**
 * The same map with cells half the size: every cell becomes four. For the zoom, which draws a
 * finer grid at each level.
 */
export function refine(grid: PixelGrid): PixelGrid {
	const countries: PixelGrid['countries'] = {};
	for (const [code, country] of Object.entries(grid.countries)) {
		const runs: number[] = [];
		for (let i = 0; i < country.runs.length; i += 3) {
			const [row, col, length] = country.runs.slice(i, i + 3);
			runs.push(row * 2, col * 2, length * 2, row * 2 + 1, col * 2, length * 2);
		}
		countries[code] = {
			...country,
			runs,
			anchor: [country.anchor[0] * 2, country.anchor[1] * 2]
		};
	}
	return { ...grid, cols: grid.cols * 2, rows: grid.rows * 2, step: grid.step / 2, countries };
}
