import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import PixelMapLegend from '../../src/lib/PixelMapLegend.svelte';
import { createMapModel } from '../../src/lib/core/model.js';
import { fixtureGrid } from '../fixtures/grid.js';

const model = (series: Parameters<typeof createMapModel>[0]['series'], steps = 5) =>
	createMapModel({ grid: fixtureGrid, series, steps });

describe('PixelMapLegend', () => {
	test('draws one swatch per step', async () => {
		const { series } = model([{ label: 'Users', data: { AA: 10, BB: 5 } }], 4);
		const screen = await render(PixelMapLegend, { props: { series } });
		expect(screen.container.querySelectorAll('.spm-swatch')).toHaveLength(4);
	});

	test('shows the series label and both ends formatted with its format', async () => {
		const { series } = model([
			{ label: 'Revenue', data: { AA: 10, BB: 5 }, format: (v) => `$${v}` }
		]);
		const screen = await render(PixelMapLegend, { props: { series } });
		await expect.element(screen.getByText('Revenue')).toBeVisible();
		const ends = [...screen.container.querySelectorAll('.spm-legend-end')].map(
			(e) => e.textContent
		);
		expect(ends).toEqual([`$${series[0].min}`, '$10']);
	});

	test('shows no ends when the series has no data', async () => {
		const { series } = model([{ label: 'Empty', data: {} }]);
		const screen = await render(PixelMapLegend, { props: { series } });
		expect(screen.container.querySelectorAll('.spm-legend-end')).toHaveLength(0);
	});

	test('a swatch titles the values it covers', async () => {
		const { series } = model([{ label: 'Users', data: { AA: 10 } }], 1);
		const screen = await render(PixelMapLegend, { props: { series } });
		const swatch = screen.container.querySelector('.spm-swatch');
		expect(swatch?.getAttribute('title')).toBeTruthy();
	});

	test('one series has no hatching line', async () => {
		const { series } = model([{ label: 'A', data: { AA: 1 } }]);
		const screen = await render(PixelMapLegend, { props: { series } });
		expect(screen.container.querySelector('.spm-mixed')).toBeNull();
	});

	test('several series get a ramp each and the default hatching line', async () => {
		const { series } = model([
			{ label: 'A', data: { AA: 1 } },
			{ label: 'B', data: { BB: 1 } }
		]);
		const screen = await render(PixelMapLegend, { props: { series } });
		expect(screen.container.querySelectorAll('.spm-ramp')).toHaveLength(2);
		await expect.element(screen.getByText('Striped: another one is here too')).toBeVisible();
	});

	test('mixedLabel overrides the hatching line', async () => {
		const { series } = model([
			{ label: 'A', data: { AA: 1 } },
			{ label: 'B', data: { BB: 1 } }
		]);
		const screen = await render(PixelMapLegend, { props: { series, mixedLabel: 'Both here' } });
		await expect.element(screen.getByText('Both here')).toBeVisible();
	});

	test('class and other attributes land on the root', async () => {
		const { series } = model([{ label: 'A', data: { AA: 1 } }]);
		const screen = await render(PixelMapLegend, {
			props: { series, class: 'mine', 'data-x': '1' }
		});
		const root = screen.container.querySelector('.spm-legend');
		expect(root?.classList.contains('mine')).toBe(true);
		expect(root?.getAttribute('data-x')).toBe('1');
	});

	test('a series colour is written onto the root', async () => {
		const { series } = model([{ label: 'A', data: { AA: 1 }, color: '#ff0000' }]);
		const screen = await render(PixelMapLegend, { props: { series } });
		const root = screen.container.querySelector<HTMLElement>('.spm-legend');
		expect(root?.style.getPropertyValue('--spm-series-1')).toBe('#ff0000');
	});
});
