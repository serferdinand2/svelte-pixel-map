import { describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import PixelMap from '../../src/lib/PixelMap.svelte';
import type { MapPoint, PixelGrid } from '../../src/lib/types.js';
import { fixtureGrid as grid, refine } from '../fixtures/grid.js';

type Screen = Awaited<ReturnType<typeof render>>;

// 35°W, 15°N is the fixture's cell at column 0, row 0 (Aland); 15°E, 5°N is column 5, row 1 (Bland).
const points: MapPoint[] = [
	{ lon: -35, lat: 15, value: 3, label: 'Port' },
	{ lon: 15, lat: 5, value: 10, label: 'Bay' }
];

/** The middle of a cell of the 8 × 4 fixture, on the page. */
function cellPoint(screen: Screen, col: number, row: number) {
	const box = screen.container.querySelector('.spm-map')!.getBoundingClientRect();
	return {
		x: box.left + ((col + 0.5) / 8) * box.width,
		y: box.top + ((row + 0.5) / 4) * box.height
	};
}
const visible = (el: Element | null) =>
	el ? getComputedStyle(el).visibility === 'visible' : false;

describe('places', () => {
	test('draws a layer for each cell that points fall in, over the countries', async () => {
		const screen = await render(PixelMap, { props: { grid, points, label: 'Users' } });
		const places = [...screen.container.querySelectorAll<HTMLElement>('.spm-place')];
		expect(places.map((el) => el.dataset.place)).toEqual(['0:0', '5:1']);
		expect(places[0].querySelector('.spm-cells')?.getAttribute('d')).toBe('M0.5 0.5h0.01');
		expect(places[0].querySelector('.spm-cells')?.classList.contains('spm-fill')).toBe(true);
		// The countries keep their land colour, and say the total.
		const aland = screen.container.querySelector('[data-code="AA"]')!;
		expect(aland.querySelector('.spm-cells')?.classList.contains('spm-fill')).toBe(false);
		expect(aland.getAttribute('aria-label')).toBe('Aland: Users 3');
	});

	test('pointing at a place shows the place, not its country', async () => {
		const screen = await render(PixelMap, { props: { grid, points, label: 'Users' } });
		await userEvent.pointer({ coords: cellPoint(screen, 0, 0) });
		const tip = screen.container.querySelector('[data-place="0:0"] .spm-tip');
		await expect.poll(() => visible(tip)).toBe(true);
		expect(tip?.textContent).toContain('Port');
		expect(tip?.textContent).toContain('3');
		expect(visible(screen.container.querySelector('[data-code="AA"] .spm-tip'))).toBe(false);
		// One cell over, it is Aland again.
		await userEvent.pointer({ coords: cellPoint(screen, 1, 0) });
		await expect
			.poll(() => visible(screen.container.querySelector('[data-code="AA"] .spm-tip')))
			.toBe(true);
	});

	test('with precision `country` there are no places and the country is tinted', async () => {
		const screen = await render(PixelMap, {
			props: { grid, points, label: 'Users', precision: 'country' }
		});
		expect(screen.container.querySelectorAll('.spm-place')).toHaveLength(0);
		const cells = screen.container.querySelector('[data-code="AA"] .spm-cells');
		expect(cells?.classList.contains('spm-fill')).toBe(true);
		await screen.rerender({ precision: 'cell' });
		await expect.poll(() => screen.container.querySelectorAll('.spm-place').length).toBe(2);
	});

	test('a still map draws the places in its one picture', async () => {
		const screen = await render(PixelMap, {
			props: { grid, points, label: 'Users', interactive: 'none' }
		});
		expect(screen.container.querySelectorAll('.spm-place')).toHaveLength(0);
		const filled = screen.container.querySelectorAll('.spm-still .spm-fill');
		expect([...filled].map((path) => path.getAttribute('d'))).toEqual([
			'M0.5 0.5h0.01',
			'M5.5 1.5h0.01'
		]);
	});
});

describe('borders', () => {
	const touching: PixelGrid = {
		cols: 3,
		rows: 2,
		step: 10,
		west: 0,
		north: 20,
		countries: {
			AA: { name: 'Aland', runs: [0, 0, 2, 1, 0, 1], anchor: [0, 0] },
			BB: { name: 'Bland', runs: [0, 2, 1, 1, 2, 1], anchor: [2, 0] },
			CC: { name: 'Cland', runs: [1, 1, 1], anchor: [1, 1] }
		}
	};

	test('draws the lines between countries only when asked', async () => {
		const screen = await render(PixelMap, { props: { grid: touching } });
		expect(screen.container.querySelector('.spm-borders')).toBeNull();
		await screen.rerender({ borders: true });
		await expect
			.poll(() => screen.container.querySelector('.spm-borders path')?.getAttribute('d'))
			.toBe('M1 1v1M2 0v2M1 1h1');
		const path = screen.container.querySelector('.spm-borders path')!;
		expect(getComputedStyle(path).stroke).not.toBe('none');
	});
});

describe('zoom', () => {
	const frameOf = (screen: Screen) => screen.container.querySelector<HTMLElement>('.spm-frame')!;
	const mapOf = (screen: Screen) => screen.container.querySelector<HTMLElement>('.spm-map')!;
	const checked = (screen: Screen) =>
		screen.container.querySelector<HTMLInputElement>('.spm-zi:checked')?.value;
	const labels = (screen: Screen) =>
		[...screen.container.querySelectorAll('.spm-zl')].map((el) => el.textContent);
	const viewBox = (screen: Screen) => mapOf(screen).querySelector('svg')?.getAttribute('viewBox');
	/** The 8 × 4 fixture at 5° and at 2.5° a cell. */
	const finer = refine(grid);
	const finest = refine(finer);

	test('has no control unless asked for', async () => {
		const screen = await render(PixelMap, { props: { grid, detail: [finer] } });
		expect(screen.container.querySelector('.spm-zi')).toBeNull();
		expect(screen.container.querySelector('.spm-zoom')).toBeNull();
		expect(viewBox(screen)).toBe('0 0 8 4');
	});

	describe('with finer grids', () => {
		test('each level draws the next grid: more cells, of the same size', async () => {
			const screen = await render(PixelMap, {
				props: { grid, detail: [finest, finer], zoomable: true }
			});
			expect(labels(screen)).toEqual(['1×', '2×', '4×']);
			expect(viewBox(screen)).toBe('0 0 8 4');
			const frame = frameOf(screen).getBoundingClientRect();
			const cell = () => mapOf(screen).offsetWidth / Number(viewBox(screen)!.split(' ')[2]);
			const atFirst = cell();

			await userEvent.click(screen.container.querySelector('.spm-zl-1')!);
			await expect.poll(() => viewBox(screen)).toBe('0 0 16 8');
			expect(checked(screen)).toBe('2');
			expect(mapOf(screen).offsetWidth).toBeCloseTo(frame.width * 2, 0);
			expect(cell()).toBeCloseTo(atFirst, 1);

			await userEvent.click(screen.container.querySelector('.spm-zl-2')!);
			await expect.poll(() => viewBox(screen)).toBe('0 0 32 16');
			expect(mapOf(screen).offsetWidth).toBeCloseTo(frame.width * 4, 0);
			expect(cell()).toBeCloseTo(atFirst, 1);
			// The frame kept its size, and only the grid in use is in the page.
			expect(frameOf(screen).getBoundingClientRect().height).toBeCloseTo(frame.height, 0);
			expect(screen.container.querySelectorAll('.spm-map')).toHaveLength(1);
		});

		test('a place is drawn more exactly at each level', async () => {
			// 31°W, 11°N: the first cell at 10°, the second across and down at 5°.
			const screen = await render(PixelMap, {
				props: {
					grid,
					detail: [finer],
					zoomable: true,
					points: [{ lon: -31, lat: 11, label: 'Port' }]
				}
			});
			const place = () => screen.container.querySelector<HTMLElement>('.spm-place')?.dataset.place;
			expect(place()).toBe('0:0');
			await screen.rerender({ zoom: 2 });
			await expect.poll(place).toBe('1:1');
			expect(screen.container.querySelector('.spm-place .spm-cells')?.getAttribute('d')).toBe(
				'M1.5 1.5h0.01'
			);
		});

		test('a country stays picked from one level to the next', async () => {
			const screen = await render(PixelMap, {
				props: {
					grid,
					detail: [finer],
					zoomable: true,
					data: { AA: 4 },
					selectable: true,
					selected: 'AA'
				}
			});
			await screen.rerender({ zoom: 2 });
			await expect.poll(() => viewBox(screen)).toBe('0 0 16 8');
			expect(
				screen.container.querySelector('[data-code="AA"]')?.classList.contains('spm-selected')
			).toBe(true);
		});

		test('leaves out a grid that is no finer, and one given twice', async () => {
			const screen = await render(PixelMap, {
				props: { grid: finer, detail: [grid, finer, finest, finest], zoomable: true }
			});
			expect(labels(screen)).toEqual(['1×', '2×']);
		});

		test('a zoom between two levels takes the nearest', async () => {
			const screen = await render(PixelMap, {
				props: { grid, detail: [finer, finest], zoomable: true, zoom: 3.4 }
			});
			expect(checked(screen)).toBe('4');
			expect(viewBox(screen)).toBe('0 0 32 16');
		});
	});

	describe('with one grid', () => {
		test('the levels draw the same cells larger, inside a frame that keeps its size', async () => {
			const screen = await render(PixelMap, { props: { grid, zoomable: true } });
			expect(labels(screen)).toEqual(['1×', '2×', '4×', '8×']);
			expect(checked(screen)).toBe('1');
			const before = frameOf(screen).getBoundingClientRect();
			expect(mapOf(screen).offsetWidth).toBeCloseTo(before.width, 0);

			await userEvent.click(screen.container.querySelector('.spm-zl-1')!);
			await expect.poll(() => checked(screen)).toBe('2');
			const after = frameOf(screen).getBoundingClientRect();
			expect(after.width).toBeCloseTo(before.width, 0);
			expect(after.height).toBeCloseTo(before.height, 0);
			expect(mapOf(screen).offsetWidth).toBeCloseTo(before.width * 2, 0);
			expect(viewBox(screen)).toBe('0 0 8 4');
			expect(getComputedStyle(frameOf(screen)).overflowX).toBe('auto');
		});
	});

	test('a float beside the map leaves the frame as wide zoomed in as out', async () => {
		const screen = await render(PixelMap, { props: { grid, detail: [finer], zoomable: true } });
		const float = document.createElement('div');
		float.style.cssText = 'float: left; width: 60px; height: 120px';
		screen.container.prepend(float);
		const frame = frameOf(screen);
		const before = frame.getBoundingClientRect().width;
		await userEvent.click(screen.container.querySelector('.spm-zl-1')!);
		await expect.poll(() => viewBox(screen)).toBe('0 0 16 8');
		expect(frame.getBoundingClientRect().width).toBeCloseTo(before, 0);
		expect(mapOf(screen).offsetWidth).toBeCloseTo(before * 2, 0);
	});

	test('keeps the middle in the middle when the level changes', async () => {
		const screen = await render(PixelMap, {
			props: { grid, detail: [finer, finest], zoomable: true }
		});
		await userEvent.click(screen.container.querySelector('.spm-zl-2')!);
		const frame = frameOf(screen);
		await expect
			.poll(() => Math.round(frame.scrollLeft + frame.clientWidth / 2))
			.toBe(Math.round(frame.scrollWidth / 2));
		expect(
			Math.abs(frame.scrollTop + frame.clientHeight / 2 - frame.scrollHeight / 2)
		).toBeLessThan(2);
	});

	test('follows `zoom` from outside', async () => {
		const screen = await render(PixelMap, { props: { grid, zoomable: true, zoom: 4 } });
		expect(checked(screen)).toBe('4');
		await screen.rerender({ zoom: 7 });
		await expect.poll(() => checked(screen)).toBe('8');
		await screen.rerender({ zoom: 1 });
		await expect.poll(() => checked(screen)).toBe('1');
		expect(mapOf(screen).offsetWidth).toBeCloseTo(frameOf(screen).clientWidth, 0);
	});

	test('the radios are named and can be reached with the keyboard', async () => {
		const screen = await render(PixelMap, { props: { grid, zoomable: true } });
		const radios = [...screen.container.querySelectorAll<HTMLInputElement>('.spm-zi')];
		expect(radios.map((radio) => radio.getAttribute('aria-label'))).toEqual([
			'Zoom 1×',
			'Zoom 2×',
			'Zoom 4×',
			'Zoom 8×'
		]);
		expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
		radios[0].focus();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(() => checked(screen)).toBe('2');
	});

	test('the legend follows the level', async () => {
		// Two points share a cell at 10° and part at 5°: the largest cell holds less.
		const screen = await render(PixelMap, {
			props: {
				grid,
				detail: [finer],
				zoomable: true,
				legend: true,
				label: 'Users',
				points: [
					{ lon: -39, lat: 19, value: 3 },
					{ lon: -31, lat: 11, value: 2 }
				]
			}
		});
		const legend = () => screen.container.querySelector('.spm-legend')?.textContent ?? '';
		expect(legend()).toContain('5');
		await screen.rerender({ zoom: 2 });
		await expect.poll(legend).toContain('3');
		expect(screen.container.querySelectorAll('.spm-legend')).toHaveLength(1);
	});

	test('two maps on a page zoom apart', async () => {
		const first = await render(PixelMap, { props: { grid, zoomable: true } });
		const second = await render(PixelMap, { props: { grid, zoomable: true } });
		await userEvent.click(first.container.querySelector('.spm-zl-1')!);
		await expect.poll(() => checked(first)).toBe('2');
		expect(checked(second)).toBe('1');
	});
});
