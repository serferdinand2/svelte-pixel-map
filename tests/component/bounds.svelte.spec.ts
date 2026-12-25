import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import PixelMap from '../../src/lib/PixelMap.svelte';
import { fixtureGrid as grid } from '../fixtures/grid.js';

describe('bounds', () => {
	test('draws only the countries in the window, in a picture of the window`s shape', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: { AA: 1, BB: 2 }, bounds: [10, -10, 40, 20] }
		});
		const map = screen.container.querySelector<HTMLElement>('.spm-map')!;
		const layers = [...map.querySelectorAll<HTMLElement>('.spm-country')];
		expect(layers.map((el) => el.dataset.code)).toEqual(['BB']);
		expect(map.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 3 3');
		const box = map.getBoundingClientRect();
		expect(box.width / box.height).toBeCloseTo(1, 1);
	});

	test('follows a change of window', async () => {
		const screen = await render(PixelMap, { props: { grid, data: { AA: 1, BB: 2 } } });
		const count = () => screen.container.querySelectorAll('.spm-country').length;
		expect(count()).toBe(4);
		await screen.rerender({ bounds: [-40, -20, 0, 20] });
		await expect.poll(count).toBe(2);
	});
});
