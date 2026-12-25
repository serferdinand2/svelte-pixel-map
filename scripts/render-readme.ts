/**
 * Draws the README's pictures with the library's own `renderSvg`, into images/:
 *
 *   node scripts/render-readme.ts
 *
 * Every picture is written twice, `-light.svg` and `-dark.svg`, for the README's `<picture>`
 * elements. Run it again whenever the grids or the renderer change.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import type { PixelGrid, RenderSvgOptions } from '../src/lib/types.ts';

// The library's source imports its siblings as `./name.js`, the way the built package will find
// them. Under plain Node those files are still `.ts`, so such an import is retried as `.ts`.
registerHooks({
	resolve(specifier, context, nextResolve) {
		try {
			return nextResolve(specifier, context);
		} catch (error) {
			if (specifier.startsWith('.') && specifier.endsWith('.js')) {
				return nextResolve(`${specifier.slice(0, -3)}.ts`, context);
			}
			throw error;
		}
	}
});

const { renderSvg } = await import('../src/lib/core/render-svg.ts');
const { PALETTE } = await import('../src/lib/core/constants.ts');
const { default: world } = await import('../src/lib/grids/world.ts');
const { default: worldFiner } = await import('../src/lib/grids/world-finer.ts');
const { active, trial, churned, cities } = await import('../src/routes/sample-data.ts');

const OUT = new URL('../images/', import.meta.url);

/** The component's own defaults for each scheme, as hex. */
const SCHEMES = {
	light: { land: '#e4e6ea', border: '#6b7280', colors: PALETTE.map((c) => c.light) },
	dark: { land: '#2c3038', border: '#8b93a1', colors: PALETTE.map((c) => c.dark) }
} as const;

/** Three made-up countries of 4 × 4 cells, two cells apart: one, two and three series. */
const keyGrid: PixelGrid = {
	cols: 16,
	rows: 4,
	step: 1,
	west: 0,
	north: 4,
	countries: {
		AA: { name: 'One series', runs: block(0), anchor: [1, 1] },
		BB: { name: 'Two series', runs: block(6), anchor: [7, 1] },
		CC: { name: 'Three series', runs: block(12), anchor: [13, 1] }
	}
};

function block(col: number): number[] {
	return [0, 1, 2, 3].flatMap((row) => [row, col, 4]);
}

const PICTURES: Record<string, Omit<RenderSvgOptions, 'land' | 'border' | 'colors'>> = {
	world: {
		grid: world,
		series: [{ label: 'Active users', data: active }],
		scale: 'sqrt',
		width: 900,
		title: 'A pixel world map: active users by country, one colour'
	},
	series: {
		grid: world,
		series: [
			{ label: 'Active', data: active },
			{ label: 'Trial', data: trial },
			{ label: 'Churned', data: churned }
		],
		scale: 'sqrt',
		width: 900,
		title: 'Three series on one map: active, trial and churned users, with hatching'
	},
	dots: {
		grid: world,
		series: [{ label: 'Active users', data: active }],
		scale: 'sqrt',
		shape: 'round',
		gap: 0.2,
		width: 900,
		title: 'The same map drawn with round dots'
	},
	europe: {
		grid: world,
		series: [{ label: 'Active users', data: active }],
		scale: 'sqrt',
		bounds: [-12, 34, 46, 72],
		width: 560,
		title: 'Europe alone, drawn with bounds: active users by country'
	},
	places: {
		grid: worldFiner,
		series: [
			{
				label: 'Active users',
				points: cities.map((city) => ({ lon: city.lon, lat: city.lat, value: city.active }))
			}
		],
		scale: 'sqrt',
		bounds: [-12, 34, 46, 72],
		borders: true,
		width: 720,
		title: 'Europe at half a degree a cell, with borders: only the cells of the cities are coloured'
	},
	hatching: {
		grid: keyGrid,
		series: [
			{ label: 'Active', data: { AA: 10, BB: 10, CC: 10 }, max: 10 },
			{ label: 'Trial', data: { BB: 7, CC: 7 }, max: 10 },
			{ label: 'Churned', data: { CC: 4 }, max: 10 }
		],
		steps: 0,
		gap: 0.1,
		width: 400,
		title:
			'How to read hatching: one series tints, a second adds rising strokes, a third falling ones'
	}
};

mkdirSync(OUT, { recursive: true });
for (const [name, options] of Object.entries(PICTURES)) {
	for (const [scheme, colours] of Object.entries(SCHEMES)) {
		const file = new URL(`${name}-${scheme}.svg`, OUT);
		const colors = name === 'dots' ? [colours.colors[6]] : [...colours.colors];
		writeFileSync(
			file,
			`${renderSvg({ ...options, land: colours.land, border: colours.border, colors })}\n`
		);
		console.log(`wrote images/${name}-${scheme}.svg`);
	}
}
