import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import PixelMap from '../../src/lib/PixelMap.svelte';
import Harness from './Harness.svelte';
import TooltipHarness from './TooltipHarness.svelte';
import { fixtureGrid as grid } from '../fixtures/grid.js';
import type { CountryModel } from '../../src/lib/types.js';
import world from '../../src/lib/grids/world.js';

type Screen = Awaited<ReturnType<typeof render>>;

const country = (screen: Screen, code: string) =>
	screen.container.querySelector<HTMLElement>(`[data-code="${code}"]`)!;
const tip = (screen: Screen, code: string) =>
	country(screen, code).querySelector<HTMLElement>('.spm-tip')!;
/** The viewport point at the middle of a country's anchor cell: the cells' own paths have no visible box to click. */
function cellPoint(screen: Screen, code: string) {
	const box = screen.container.querySelector('.spm-map')!.getBoundingClientRect();
	const [col, row] = grid.countries[code].anchor;
	return {
		x: box.left + ((col + 0.5) / grid.cols) * box.width,
		y: box.top + ((row + 0.5) / grid.rows) * box.height
	};
}
const hover = (screen: Screen, code: string) =>
	userEvent.pointer({ coords: cellPoint(screen, code) });
const leaveMap = (screen: Screen) => {
	const box = screen.container.querySelector('.spm-map')!.getBoundingClientRect();
	return userEvent.pointer({ coords: { x: box.left + 2, y: box.bottom + 40 } });
};
const click = (screen: Screen, code: string) =>
	userEvent.pointer({ keys: '[MouseLeft]', coords: cellPoint(screen, code) });
/** `userEvent.tab()` first lands on the body in this setup; the key itself behaves. */
const tab = () => userEvent.keyboard('{Tab}');
const visibility = (el: Element) => getComputedStyle(el).visibility;
const root = (screen: Screen) => screen.container.querySelector<HTMLElement>('.spm')!;

/** Turns any computed CSS colour (rgb, oklab, ...) into one comparable `r,g,b,a` string. */
function pixel(css: string) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	ctx.fillStyle = css;
	ctx.fillRect(0, 0, 1, 1);
	return [...ctx.getImageData(0, 0, 1, 1).data].join(',');
}
const stroke = (el: Element) => getComputedStyle(el).stroke;
const fillPath = (screen: Screen, code: string) =>
	country(screen, code).querySelector<SVGPathElement>('.spm-fill')!;

const users = { AA: 10, BB: 5 };

describe('layers and accessibility', () => {
	test('draws one layer per country of the grid', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users } });
		const codes = [...screen.container.querySelectorAll('.spm-country')].map((c) =>
			c.getAttribute('data-code')
		);
		expect(codes.sort()).toEqual(['AA', 'BB', 'CC', 'DD']);
	});

	test('a country with a value is an image named with its values', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users, label: 'Users' } });
		const aa = country(screen, 'AA');
		expect(aa.getAttribute('role')).toBe('img');
		expect(aa.getAttribute('aria-label')).toBe('Aland: Users 10');
		expect(aa.getAttribute('aria-hidden')).toBeNull();
	});

	test('a country without a value is hidden from assistive technology', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users } });
		const cc = country(screen, 'CC');
		expect(cc.getAttribute('aria-hidden')).toBe('true');
		expect(cc.getAttribute('role')).toBeNull();
	});

	test('title names the map as a group, with a default', async () => {
		const named = await render(PixelMap, { props: { grid, data: users, title: 'Users' } });
		expect(root(named).getAttribute('role')).toBe('group');
		expect(root(named).getAttribute('aria-label')).toBe('Users');
		await named.unmount();
		const plain = await render(PixelMap, { props: { grid, data: users } });
		expect(root(plain).getAttribute('aria-label')).toBe('World map');
	});

	test('class and other attributes land on the root', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: users, class: 'mine', id: 'm', 'data-x': 'y', style: 'width: 300px' }
		});
		const el = root(screen);
		expect(el.classList.contains('mine')).toBe(true);
		expect(el.id).toBe('m');
		expect(el.getAttribute('data-x')).toBe('y');
		expect(el.style.width).toBe('300px');
	});

	test('draws the real world grid without data', async () => {
		const screen = await render(PixelMap, { props: {} });
		expect(screen.container.querySelectorAll('.spm-country').length).toBe(
			Object.keys(world.countries).length
		);
	});
});

describe('data and series', () => {
	test('the one-series shorthand fills countries with the strongest value stronger', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users, steps: 0 } });
		const t = (code: string) => parseFloat(fillPath(screen, code).style.getPropertyValue('--_t'));
		expect(t('AA')).toBeGreaterThan(t('BB'));
		expect(t('BB')).toBeGreaterThan(0);
		expect(fillPath(screen, 'AA').classList.contains('spm-s1')).toBe(true);
		expect(country(screen, 'CC').querySelector('.spm-fill')).toBeNull();
	});

	test('several series: the strongest one tints a country', async () => {
		const screen = await render(PixelMap, {
			props: {
				grid,
				series: [
					{ label: 'A', data: { AA: 10, BB: 2 } },
					{ label: 'B', data: { AA: 4, BB: 8 } }
				]
			}
		});
		expect(fillPath(screen, 'AA').classList.contains('spm-s1')).toBe(true);
		expect(fillPath(screen, 'BB').classList.contains('spm-s2')).toBe(true);
	});

	test('hatching exists only where several series have a value: one path for two, two for three', async () => {
		const screen = await render(PixelMap, {
			props: {
				grid,
				series: [
					{ label: 'A', data: { AA: 10, BB: 10, CC: 10 } },
					{ label: 'B', data: { AA: 6, BB: 6 } },
					{ label: 'C', data: { AA: 3 } }
				]
			}
		});
		const hatches = (code: string) => country(screen, code).querySelectorAll('.spm-hatch').length;
		expect(hatches('AA')).toBe(2);
		expect(hatches('BB')).toBe(1);
		expect(hatches('CC')).toBe(0);
		expect(hatches('DD')).toBe(0);
	});

	test('a single series never hatches', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users } });
		expect(screen.container.querySelectorAll('.spm-hatch')).toHaveLength(0);
	});

	test('a prop colour reaches the cells at full strength', async () => {
		const full = { grid, steps: 1, data: { AA: 1 } };
		const red = await render(PixelMap, { props: { ...full, color: '#ff0000' } });
		const redPixel = pixel(stroke(fillPath(red, 'AA')));
		expect(redPixel).toBe(pixel('#ff0000'));
		await red.unmount();
		const green = await render(PixelMap, { props: { ...full, color: '#00aa00' } });
		const greenPixel = pixel(stroke(fillPath(green, 'AA')));
		expect(greenPixel).toBe(pixel('#00aa00'));
		expect(greenPixel).not.toBe(redPixel);
	});

	test('series colours reach the cells and hatching', async () => {
		const screen = await render(PixelMap, {
			props: {
				grid,
				steps: 1,
				series: [
					{ label: 'A', data: { AA: 2 }, color: '#112233' },
					{ label: 'B', data: { AA: 1 }, color: '#aa5500' }
				]
			}
		});
		expect(pixel(stroke(fillPath(screen, 'AA')))).toBe(pixel('#112233'));
		const hatch = country(screen, 'AA').querySelector('.spm-hatch')!;
		expect(pixel(stroke(hatch))).toBe(pixel('#aa5500'));
	});

	test('changing data after mount updates the drawing', async () => {
		const screen = await render(PixelMap, { props: { grid, data: { AA: 1 } } });
		expect(country(screen, 'BB').getAttribute('aria-hidden')).toBe('true');
		await screen.rerender({ grid, data: { AA: 1, BB: 1 } });
		await expect.poll(() => country(screen, 'BB').getAttribute('role')).toBe('img');
		expect(country(screen, 'BB').getAttribute('aria-hidden')).toBeNull();
	});
});

describe('hovering', () => {
	test('a country shows its name and values while the pointer is on it, and hides them after', async () => {
		const screen = await render(PixelMap, {
			props: {
				grid,
				series: [
					{ label: 'Active', data: { CC: 12 } },
					{ label: 'Total', data: { CC: 40 } }
				]
			}
		});
		const t = tip(screen, 'CC');
		expect(visibility(t)).toBe('hidden');
		await hover(screen, 'CC');
		await expect.poll(() => visibility(t)).toBe('visible');
		expect(t.textContent).toContain('Cland');
		expect(t.textContent).toContain('Active');
		expect(t.textContent).toContain('12');
		expect(t.textContent).toContain('Total');
		expect(t.textContent).toContain('40');
		await leaveMap(screen);
		await expect.poll(() => visibility(t)).toBe('hidden');
	});

	test('onhover gets the country, then null', async () => {
		const onhover = vi.fn<(c: CountryModel | null) => void>();
		const screen = await render(PixelMap, { props: { grid, data: { CC: 3 }, onhover } });
		await hover(screen, 'CC');
		// The latest call, not the first: the pointer may have been resting on the map already.
		await expect.poll(() => onhover.mock.lastCall?.[0]?.code).toBe('CC');
		await leaveMap(screen);
		await expect.poll(() => onhover.mock.lastCall?.[0]).toBeNull();
	});

	test('a country without a value shows only its name', async () => {
		const screen = await render(PixelMap, { props: { grid, data: { AA: 1 }, label: 'Users' } });
		await hover(screen, 'CC');
		const t = tip(screen, 'CC');
		await expect.poll(() => visibility(t)).toBe('visible');
		expect(t.textContent?.trim()).toBe('Cland');
	});

	test('a tooltip snippet replaces the default content and receives the country', async () => {
		const screen = await render(TooltipHarness, { props: { grid, data: { CC: 3 } } });
		await hover(screen, 'CC');
		const t = tip(screen, 'CC');
		await expect.poll(() => visibility(t)).toBe('visible');
		expect(t.textContent?.trim()).toBe('Custom CC Cland');
		expect(t.querySelector('.spm-tip-name')).toBeNull();
	});

	test('the value is written with the series format', async () => {
		const screen = await render(PixelMap, {
			props: {
				grid,
				series: [{ label: 'Sales', data: { CC: 5 }, format: (v) => `$${v}` }]
			}
		});
		expect(tip(screen, 'CC').textContent).toContain('$5');
	});
});

describe('keyboard', () => {
	test('once mounted, exactly one country is in the tab order', async () => {
		const screen = await render(PixelMap, { props: { grid, data: { AA: 1, BB: 1, CC: 1 } } });
		await expect.poll(() => screen.container.querySelectorAll('[tabindex="0"]').length).toBe(1);
		expect(country(screen, 'AA').getAttribute('tabindex')).toBe('0');
		expect(country(screen, 'BB').getAttribute('tabindex')).toBe('-1');
	});

	test('countries without values are never focusable', async () => {
		const screen = await render(PixelMap, { props: { grid, data: { AA: 1 } } });
		expect(country(screen, 'BB').hasAttribute('tabindex')).toBe(false);
		await tab();
		expect(document.activeElement).toBe(country(screen, 'AA'));
		await tab();
		expect(document.activeElement).not.toBe(country(screen, 'BB'));
	});

	test('arrow keys move focus to a neighbour that has a value, skipping those without', async () => {
		const screen = await render(PixelMap, { props: { grid, data: { AA: 1, BB: 1, CC: 1 } } });
		await tab();
		expect(document.activeElement).toBe(country(screen, 'AA'));
		await userEvent.keyboard('{ArrowRight}');
		expect(document.activeElement).toBe(country(screen, 'CC'));
		await userEvent.keyboard('{ArrowRight}');
		expect(document.activeElement).toBe(country(screen, 'BB'));
		// nothing with a value above BB: focus stays
		await userEvent.keyboard('{ArrowUp}');
		expect(document.activeElement).toBe(country(screen, 'BB'));
		await userEvent.keyboard('{Home}');
		await userEvent.keyboard('{ArrowRight}');
		expect(document.activeElement).toBe(country(screen, 'CC'));
		await userEvent.keyboard('{ArrowLeft}');
		expect(document.activeElement).toBe(country(screen, 'AA'));
		// nothing further left: focus stays
		await userEvent.keyboard('{ArrowLeft}');
		expect(document.activeElement).toBe(country(screen, 'AA'));
	});

	test('Home and End go to the first and last country with a value', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: { AA: 1, BB: 1, CC: 1, DD: 1 } }
		});
		await tab();
		await userEvent.keyboard('{End}');
		expect(document.activeElement).toBe(country(screen, 'DD'));
		await userEvent.keyboard('{Home}');
		expect(document.activeElement).toBe(country(screen, 'AA'));
	});

	test('the roving tab stop follows focus', async () => {
		const screen = await render(PixelMap, { props: { grid, data: { AA: 1, CC: 1 } } });
		await tab();
		await userEvent.keyboard('{ArrowRight}');
		await expect.poll(() => country(screen, 'CC').getAttribute('tabindex')).toBe('0');
		expect(country(screen, 'AA').getAttribute('tabindex')).toBe('-1');
	});

	test('a focused country shows its tooltip and reports onhover', async () => {
		const onhover = vi.fn<(c: CountryModel | null) => void>();
		const screen = await render(PixelMap, { props: { grid, data: { AA: 4 }, onhover } });
		await tab();
		const t = tip(screen, 'AA');
		await expect.poll(() => visibility(t)).toBe('visible');
		expect(t.textContent).toContain('Aland');
		// Among the calls, not the first of them: a pointer left resting on the map by an earlier
		// test reports the country under it too.
		expect(onhover).toHaveBeenCalledWith(expect.objectContaining({ code: 'AA' }));
	});
});

describe('selecting', () => {
	test('without selectable a click does nothing and the role stays img', async () => {
		const onselect = vi.fn<(c: CountryModel | null) => void>();
		const screen = await render(PixelMap, { props: { grid, data: { CC: 1 }, onselect } });
		await click(screen, 'CC');
		expect(onselect).not.toHaveBeenCalled();
		expect(country(screen, 'CC').getAttribute('role')).toBe('img');
		expect(country(screen, 'CC').hasAttribute('aria-pressed')).toBe(false);
	});

	test('a click toggles the country, updates the binding and calls onselect', async () => {
		const onselect = vi.fn<(c: CountryModel | null) => void>();
		const screen = await render(Harness, { props: { grid, data: { CC: 1 }, onselect } });
		const cc = country(screen, 'CC');
		expect(cc.getAttribute('role')).toBe('button');
		expect(cc.getAttribute('aria-pressed')).toBe('false');
		await click(screen, 'CC');
		await expect.element(screen.getByTestId('selected')).toHaveTextContent('CC');
		expect(cc.getAttribute('aria-pressed')).toBe('true');
		expect(onselect.mock.lastCall?.[0]?.code).toBe('CC');
		await click(screen, 'CC');
		await expect.element(screen.getByTestId('selected')).toHaveTextContent('none');
		expect(cc.getAttribute('aria-pressed')).toBe('false');
		expect(onselect.mock.lastCall?.[0]).toBeNull();
	});

	test('Enter and Space toggle the focused country', async () => {
		const onselect = vi.fn<(c: CountryModel | null) => void>();
		const screen = await render(Harness, { props: { grid, data: { AA: 1 }, onselect } });
		await tab();
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByTestId('selected')).toHaveTextContent('AA');
		await userEvent.keyboard(' ');
		await expect.element(screen.getByTestId('selected')).toHaveTextContent('none');
		expect(onselect).toHaveBeenCalledTimes(2);
		expect(onselect.mock.calls[0][0]?.code).toBe('AA');
		expect(onselect.mock.calls[1][0]).toBeNull();
	});

	test('selecting another country replaces the selection', async () => {
		const screen = await render(Harness, { props: { grid, data: { AA: 1, CC: 1 } } });
		await click(screen, 'CC');
		await userEvent.keyboard('{ArrowLeft}');
		await userEvent.keyboard('{Enter}');
		await expect.element(screen.getByTestId('selected')).toHaveTextContent('AA');
		expect(country(screen, 'CC').getAttribute('aria-pressed')).toBe('false');
	});

	test('a preset selected shows as pressed and marked', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: { AA: 1 }, selectable: true, selected: 'AA' }
		});
		expect(country(screen, 'AA').getAttribute('aria-pressed')).toBe('true');
		expect(country(screen, 'AA').classList.contains('spm-selected')).toBe(true);
	});
});

describe('interactive', () => {
	test('data: only countries with a value get a layer; the rest are still drawn', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: { AA: 1 }, interactive: 'data' }
		});
		const codes = [...screen.container.querySelectorAll('.spm-country')].map((c) =>
			c.getAttribute('data-code')
		);
		expect(codes).toEqual(['AA']);
		const still = screen.container.querySelector('.spm-still')!;
		expect(still.querySelector('.spm-cells')).not.toBeNull();
	});

	test('data: a country with a value is still named and focusable', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: { AA: 1 }, interactive: 'data' }
		});
		await tab();
		expect(document.activeElement).toBe(country(screen, 'AA'));
	});

	test('none: no layers and no tab stops, everything is still drawn', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: { AA: 5, BB: 1 }, interactive: 'none' }
		});
		expect(screen.container.querySelectorAll('.spm-country')).toHaveLength(0);
		expect(screen.container.querySelectorAll('[tabindex]')).toHaveLength(0);
		const still = screen.container.querySelector('.spm-still')!;
		expect(still.querySelectorAll('.spm-fill')).toHaveLength(2);
		expect(still.querySelectorAll('.spm-cells').length).toBeGreaterThan(2);
	});

	test('all (default): no still layer', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users } });
		expect(screen.container.querySelector('.spm-still')).toBeNull();
	});
});

describe('options', () => {
	test('remap moves a territory to another code, with its values', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: { CC: 3, DD: 4 }, remap: { DD: 'CC' }, label: 'Users' }
		});
		expect(country(screen, 'DD')).toBeNull();
		expect(country(screen, 'CC').getAttribute('aria-label')).toBe('Cland: Users 7');
	});

	test('shape round makes the cells dots', async () => {
		const square = await render(PixelMap, { props: { grid, data: users } });
		expect(root(square).classList.contains('spm-round')).toBe(false);
		expect(getComputedStyle(fillPath(square, 'AA')).strokeLinecap).toBe('square');
		await square.unmount();
		const round = await render(PixelMap, { props: { grid, data: users, shape: 'round' } });
		expect(root(round).classList.contains('spm-round')).toBe(true);
		expect(getComputedStyle(fillPath(round, 'AA')).strokeLinecap).toBe('round');
	});

	test('gap sets the width of the cells', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users, gap: 0.5 } });
		expect(fillPath(screen, 'AA').getAttribute('stroke-width')).toBe('0.5');
	});

	test('steps rounds strengths: one step draws every value at full strength', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users, steps: 1 } });
		expect(fillPath(screen, 'AA').style.getPropertyValue('--_t')).toBe('100%');
		expect(fillPath(screen, 'BB').style.getPropertyValue('--_t')).toBe('100%');
	});

	test('scale changes how values become strength', async () => {
		const data = { AA: 100, BB: 10 };
		const lin = await render(PixelMap, { props: { grid, data, steps: 0, scale: 'linear' } });
		const linT = parseFloat(fillPath(lin, 'BB').style.getPropertyValue('--_t'));
		await lin.unmount();
		const sq = await render(PixelMap, { props: { grid, data, steps: 0, scale: 'sqrt' } });
		const sqT = parseFloat(fillPath(sq, 'BB').style.getPropertyValue('--_t'));
		expect(sqT).toBeGreaterThan(linT);
	});

	test('the viewBox follows the grid', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users } });
		expect(screen.container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 8 4');
	});
});

describe('legend', () => {
	test('is off by default', async () => {
		const screen = await render(PixelMap, { props: { grid, data: users } });
		expect(screen.container.querySelector('.spm-legend')).toBeNull();
	});

	test('shows a ramp with its ends for one series, and no hatching line', async () => {
		const screen = await render(PixelMap, {
			props: { grid, data: users, label: 'Users', legend: true }
		});
		expect(screen.container.querySelector('.spm-legend-label')?.textContent).toBe('Users');
		expect(screen.container.querySelectorAll('.spm-ramp')).toHaveLength(1);
		const ends = [...screen.container.querySelectorAll('.spm-legend-end')].map(
			(e) => e.textContent
		);
		expect(ends[1]).toBe('10');
		expect(screen.container.querySelector('.spm-mixed')).toBeNull();
	});

	test('shows a ramp per series and the hatching line with two or more', async () => {
		const screen = await render(PixelMap, {
			props: {
				grid,
				legend: true,
				mixedLabel: 'Hatched means both',
				series: [
					{ label: 'A', data: { AA: 1 } },
					{ label: 'B', data: { BB: 1 } }
				]
			}
		});
		expect(screen.container.querySelectorAll('.spm-ramp')).toHaveLength(2);
		await expect.element(screen.getByText('Hatched means both')).toBeVisible();
	});
});
