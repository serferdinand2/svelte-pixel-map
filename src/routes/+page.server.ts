import type { PixelGrid } from '#lib';
import world from '#lib/grids/world.js';
import coarse from '#lib/grids/world-coarse.js';
import fine from '#lib/grids/world-fine.js';
import finer from '#lib/grids/world-finer.js';
import finest from '#lib/grids/world-finest.js';
import type { PageServerLoad } from './$types';

/** Facts about each grid, read from the grids themselves when the page is built. */
function describe(grid: PixelGrid, path: string, use: string) {
	const countries = Object.values(grid.countries);
	return {
		path,
		use,
		step: grid.step,
		cols: grid.cols,
		rows: grid.rows,
		west: grid.west,
		north: grid.north,
		south: grid.north - grid.rows * grid.step,
		countries: countries.length,
		forced: countries.filter((country) => country.forced).length
	};
}

export const load: PageServerLoad = () => ({
	grids: [
		describe(coarse, 'svelte-pixel-map/grids/world-coarse', 'A thumbnail or a sidebar.'),
		describe(world, 'svelte-pixel-map', 'The default, as `world`.'),
		describe(fine, 'svelte-pixel-map/grids/world-fine', 'A map drawn large.'),
		describe(finer, 'svelte-pixel-map/grids/world-finer', 'A region drawn large, or a zoom level.'),
		describe(finest, 'svelte-pixel-map/grids/world-finest', 'The deepest zoom level.')
	]
});
