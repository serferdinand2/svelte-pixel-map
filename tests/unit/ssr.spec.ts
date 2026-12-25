import { describe, expect, test } from 'vitest';
import { render } from 'svelte/server';
import PixelMap from '../../src/lib/PixelMap.svelte';
import { fixtureGrid as grid, refine } from '../fixtures/grid.js';

const html = (props: Record<string, unknown>) => render(PixelMap, { props }).body;

const props = {
	grid,
	title: 'Users',
	legend: true,
	series: [
		{ label: 'Active', data: { AA: 12, BB: 3, CC: 7 } },
		{ label: 'Total', data: { AA: 40, BB: 9 } }
	]
};

describe('server-side rendering', () => {
	test('renders to a string with no DOM', () => {
		expect(typeof document).toBe('undefined');
		const out = html(props);
		expect(out).toContain('class="spm ');
		expect(out).toContain('role="group"');
		expect(out).toContain('aria-label="Users"');
	});

	test('has a layer per country', () => {
		const out = html(props);
		for (const code of ['AA', 'BB', 'CC', 'DD']) {
			expect(out).toContain(`data-code="${code}"`);
		}
		expect(out.match(/class="spm-country/g)).toHaveLength(4);
	});

	test('writes the tooltips into the markup', () => {
		const out = html(props);
		expect(out).toContain('Aland');
		expect(out).toContain('Active');
		expect(out).toContain('Total');
		expect(out).toContain('>12<');
		expect(out).toContain('>40<');
		expect(out).toContain('Dland');
	});

	test('every country with a value is a tab stop, without JavaScript', () => {
		const out = html(props);
		expect(out.match(/tabindex="0"/g)).toHaveLength(3);
		expect(out.match(/tabindex="-1"/g)).toBeNull();
		const dd = out.match(/<div[^>]*data-code="DD"[^>]*>/)![0];
		expect(dd).not.toContain('tabindex');
		expect(dd).toContain('aria-hidden="true"');
	});

	test('names each country with its values', () => {
		const out = html(props);
		expect(out).toContain('aria-label="Aland: Active 12, Total 40"');
	});

	test('draws hatching and the legend', () => {
		const out = html(props);
		expect(out).toContain('spm-hatch');
		expect(out).toContain('spm-legend');
		expect(out).toContain('Striped: another one is here too');
	});

	test('renders the interactive modes', () => {
		const still = html({ ...props, interactive: 'none' });
		expect(still).not.toContain('spm-country');
		expect(still).toContain('spm-still');
		expect(still).not.toContain('tabindex');
		const data = html({ ...props, interactive: 'data' });
		expect(data.match(/class="spm-country/g)).toHaveLength(3);
	});

	test('a selectable map renders its countries as buttons', () => {
		const out = html({ ...props, selectable: true, selected: 'AA' });
		expect(out).toContain('role="button"');
		expect(out).toContain('aria-pressed="true"');
	});

	test('leaks no undefined or [object Object]', () => {
		for (const p of [
			props,
			{ grid },
			{ grid, data: { AA: 1 } },
			{ ...props, interactive: 'none' },
			{ ...props, legend: false, selectable: true }
		]) {
			const out = html(p);
			expect(out).not.toContain('undefined');
			expect(out).not.toContain('[object Object]');
			expect(out).not.toContain('NaN');
		}
	});

	test('the same props give the same markup twice', () => {
		expect(html(props)).toBe(html(props));
	});

	test('renders the real world grid', () => {
		const out = html({ data: { US: 5, DE: 3 } });
		expect(out).toContain('data-code="US"');
		expect(out).toContain('World map');
	});

	describe('zoom, on a page that may never run', () => {
		const finer = refine(grid);
		const finest = refine(finer);
		/** The level classes of each map in the page, without the class Svelte scopes styles by. */
		const maps = (out: string) =>
			[...out.matchAll(/class="spm-map ([^"]*)"/g)].map((m) =>
				m[1].replace(/\bsvelte-\S+/g, '').trim()
			);
		/** The size of each grid drawn: the layers of a map all say it, the legend's keys don't. */
		const boxes = (out: string) => [
			...new Set(
				[...out.matchAll(/viewBox="([^"]+)" preserveAspectRatio="none"/g)].map((m) => m[1])
			)
		];
		const zoomed = { ...props, zoomable: true, detail: [finer, finest] };

		test('writes a radio and a label per level, and how wide each draws the map', () => {
			const out = html(zoomed);
			expect(out.match(/type="radio"/g)).toHaveLength(3);
			expect(out).toMatch(/class="spm-zi spm-zi-0[^>]*checked/);
			expect(out).toContain('aria-label="Zoom 4×"');
			expect(out).toContain('--_z1: 2; --_z2: 4;');
		});

		test('draws one grid, at every level, unless asked for them all', () => {
			const out = html(zoomed);
			expect(maps(out)).toEqual(['spm-at-0 spm-at-1 spm-at-2']);
			expect(boxes(out)).toEqual(['0 0 8 4']);
		});

		test('with `staticDetail`, writes every level`s grid and its legend, each at its own level', () => {
			const out = html({ ...zoomed, staticDetail: true });
			expect(maps(out)).toEqual(['spm-at-0', 'spm-at-1', 'spm-at-2']);
			expect(boxes(out)).toEqual(['0 0 8 4', '0 0 16 8', '0 0 32 16']);
			expect(out.match(/class="spm-legend[^"]*spm-at-\d/g)).toHaveLength(3);
			expect(out.match(/data-code="AA"/g)).toHaveLength(3);
		});

		test('starts at the level `zoom` names', () => {
			const out = html({ ...zoomed, zoom: 2 });
			expect(out).toMatch(/class="spm-zi spm-zi-1[^>]*checked/);
			expect(boxes(out)).toEqual(['0 0 16 8']);
		});

		test('`staticDetail` changes nothing without finer grids', () => {
			const out = html({ ...props, zoomable: true, staticDetail: true });
			expect(maps(out)).toEqual(['spm-at-0 spm-at-1 spm-at-2 spm-at-3']);
		});

		test('a map that does not zoom has no radios and no level classes', () => {
			const out = html(props);
			expect(out).not.toContain('type="radio"');
			expect(maps(out)).toEqual(['spm-at-0']);
		});
	});
});
