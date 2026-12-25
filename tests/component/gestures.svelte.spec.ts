import { describe, expect, onTestFinished, test } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import PixelMap from '../../src/lib/PixelMap.svelte';
import { enhance, enhanceScript } from '../../src/lib/enhance.js';
import { fixtureGrid as grid, refine } from '../fixtures/grid.js';
import page from '../fixtures/static-zoom.html?raw';

/** The 8 × 4 fixture at 5° and at 2.5° a cell. */
const finer = refine(grid);
const finest = refine(finer);

/** A point of an element, by shares of its width and height. */
function pointIn(el: Element, fx: number, fy: number) {
	const box = el.getBoundingClientRect();
	return { x: box.left + fx * box.width, y: box.top + fy * box.height };
}

/** Turns the wheel over `target`: up, a negative `deltaY`, zooms in. */
function turn(
	target: Element,
	at: { x: number; y: number },
	deltaY: number,
	init: WheelEventInit = {}
) {
	const event = new WheelEvent('wheel', {
		deltaY,
		clientX: at.x,
		clientY: at.y,
		bubbles: true,
		cancelable: true,
		...init
	});
	target.dispatchEvent(event);
	return event;
}

/** Long enough for a gesture to be over, and for the wheel's rest after a change of level. */
const pause = () => new Promise((done) => setTimeout(done, 280));

/** The map that shows in a frame, and how much of it a point of the page is across. */
const shownIn = (frame: Element) =>
	[...frame.children].find(
		(el): el is HTMLElement =>
			el instanceof HTMLElement && el.classList.contains('spm-map') && el.offsetWidth > 0
	)!;
const across = (frame: Element, at: { x: number; y: number }) => {
	const box = shownIn(frame).getBoundingClientRect();
	return { fx: (at.x - box.left) / box.width, fy: (at.y - box.top) / box.height };
};
const columns = (frame: Element) =>
	Number(shownIn(frame).querySelector('svg')!.getAttribute('viewBox')!.split(' ')[2]);

describe('the wheel and the drag, once the page runs', () => {
	type Screen = Awaited<ReturnType<typeof render>>;
	const frameOf = (screen: Screen) => screen.container.querySelector<HTMLElement>('.spm-frame')!;
	const checked = (screen: Screen) =>
		screen.container.querySelector<HTMLInputElement>('.spm-zi:checked')?.value;
	const props = { grid, detail: [finer, finest], zoomable: true };

	test('the wheel zooms in on the spot under the pointer, onto a finer grid', async () => {
		const screen = await render(PixelMap, { props });
		const frame = frameOf(screen);
		const at = pointIn(frame, 0.25, 0.75);
		const event = turn(frame, at, -100);
		expect(event.defaultPrevented).toBe(true);
		await expect.poll(() => columns(frame)).toBe(16);
		expect(checked(screen)).toBe('2');
		await expect.poll(() => across(frame, at).fx).toBeCloseTo(0.25, 1);
		expect(across(frame, at).fy).toBeCloseTo(0.75, 1);

		await pause();
		turn(frame, at, -100);
		await expect.poll(() => columns(frame)).toBe(32);
		await expect.poll(() => across(frame, at).fx).toBeCloseTo(0.25, 1);
	});

	test('one turn of the wheel is one level, however much of it arrives', async () => {
		const screen = await render(PixelMap, { props });
		const frame = frameOf(screen);
		const at = pointIn(frame, 0.5, 0.5);
		for (let i = 0; i < 6; i++) turn(frame, at, -100);
		await expect.poll(() => checked(screen)).toBe('2');
		await pause();
		expect(checked(screen)).toBe('2');
	});

	test('small turns add up to a level', async () => {
		const screen = await render(PixelMap, { props });
		const frame = frameOf(screen);
		const at = pointIn(frame, 0.5, 0.5);
		turn(frame, at, -20);
		turn(frame, at, -20);
		expect(checked(screen)).toBe('1');
		turn(frame, at, -20);
		await expect.poll(() => checked(screen)).toBe('2');
	});

	test('the wheel zooms back out, and all the way out it scrolls the page', async () => {
		const screen = await render(PixelMap, { props: { ...props, zoom: 2 } });
		const frame = frameOf(screen);
		const at = pointIn(frame, 0.5, 0.5);
		expect(turn(frame, at, 100).defaultPrevented).toBe(true);
		await expect.poll(() => checked(screen)).toBe('1');
		// What is left of the same turn doesn't spill over into the page.
		expect(turn(frame, at, 100).defaultPrevented).toBe(true);

		await pause();
		expect(turn(frame, at, 100).defaultPrevented).toBe(false);
		expect(checked(screen)).toBe('1');
	});

	test('at the last level the wheel stops there', async () => {
		const screen = await render(PixelMap, { props: { ...props, zoom: 4 } });
		const frame = frameOf(screen);
		expect(turn(frame, pointIn(frame, 0.5, 0.5), -100).defaultPrevented).toBe(true);
		await pause();
		expect(checked(screen)).toBe('4');
	});

	test('a scroll that began outside the map goes on over it', async () => {
		const screen = await render(PixelMap, { props });
		const frame = frameOf(screen);
		turn(document.body, { x: 1, y: 1 }, -100);
		const event = turn(frame, pointIn(frame, 0.5, 0.5), -100);
		expect(event.defaultPrevented).toBe(false);
		await pause();
		expect(checked(screen)).toBe('1');
	});

	test('a sideways wheel is the frame`s to scroll', async () => {
		const screen = await render(PixelMap, { props: { ...props, zoom: 2 } });
		const frame = frameOf(screen);
		const event = turn(frame, pointIn(frame, 0.5, 0.5), -10, { deltaX: 100 });
		expect(event.defaultPrevented).toBe(false);
		expect(checked(screen)).toBe('2');
	});

	test('with `wheel="ctrl"` only Ctrl or ⌘ and the wheel zoom', async () => {
		const screen = await render(PixelMap, { props: { ...props, wheel: 'ctrl' } });
		const frame = frameOf(screen);
		const at = pointIn(frame, 0.5, 0.5);
		expect(turn(frame, at, -100).defaultPrevented).toBe(false);
		expect(checked(screen)).toBe('1');
		await pause();
		expect(turn(frame, at, -100, { ctrlKey: true }).defaultPrevented).toBe(true);
		await expect.poll(() => checked(screen)).toBe('2');
		await pause();
		turn(frame, at, -100, { metaKey: true });
		await expect.poll(() => checked(screen)).toBe('4');
	});

	test('with `wheel="none"` the wheel is left alone', async () => {
		const screen = await render(PixelMap, { props: { ...props, wheel: 'none' } });
		const frame = frameOf(screen);
		const event = turn(frame, pointIn(frame, 0.5, 0.5), -100, { ctrlKey: true });
		expect(event.defaultPrevented).toBe(false);
		await pause();
		expect(checked(screen)).toBe('1');
	});

	test('a map with one grid zooms with the wheel too', async () => {
		const screen = await render(PixelMap, { props: { grid, zoomable: true } });
		const frame = frameOf(screen);
		turn(frame, pointIn(frame, 0.5, 0.5), -100);
		await expect.poll(() => checked(screen)).toBe('2');
		expect(columns(frame)).toBe(8);
	});

	test('a mouse drags the zoomed map', async () => {
		const screen = await render(PixelMap, { props: { ...props, zoom: 2 } });
		const frame = frameOf(screen);
		await expect.poll(() => frame.scrollLeft).toBeGreaterThan(0);
		const from = { left: frame.scrollLeft, top: frame.scrollTop };
		await userEvent.dragAndDrop(frame, frame, {
			sourcePosition: { x: 200, y: 100 },
			targetPosition: { x: 120, y: 60 }
		});
		expect(frame.scrollLeft - from.left).toBeCloseTo(80, 0);
		expect(frame.scrollTop - from.top).toBeCloseTo(40, 0);
		expect(frame.classList.contains('spm-dragging')).toBe(false);
	});

	test('there is nothing to drag before zooming in', async () => {
		const screen = await render(PixelMap, { props });
		const frame = frameOf(screen);
		await userEvent.dragAndDrop(frame, frame, {
			sourcePosition: { x: 200, y: 100 },
			targetPosition: { x: 120, y: 60 }
		});
		expect(frame.scrollLeft).toBe(0);
	});
});

describe('`enhance`, on a page that never runs Svelte', () => {
	/** The server's own HTML for a map with a grid per level, put in the page as it is. */
	async function staticMap() {
		// Mounting the component puts its styles in the page; the server's HTML borrows them.
		const mounted = await render(PixelMap, { props: { grid } });
		const scope = [...mounted.container.querySelector('.spm')!.classList].find((name) =>
			/^(svelte|s)-/.test(name)
		)!;
		const host = document.createElement('div');
		host.innerHTML = page.replace(/\bsvelte-[a-z0-9]+\b/g, scope);
		document.body.append(host);
		onTestFinished(() => host.remove());
		const frame = host.querySelector<HTMLElement>('.spm-frame')!;
		const level = () =>
			[...host.querySelectorAll<HTMLInputElement>('.spm-zi')].findIndex((radio) => radio.checked);
		return { host, frame, level };
	}

	test('the server`s page holds a grid per level and shows the first', async () => {
		const { host, frame, level } = await staticMap();
		expect(host.querySelector('.spm')?.classList.contains('spm-static')).toBe(true);
		expect(frame.querySelectorAll(':scope > .spm-map')).toHaveLength(3);
		expect(level()).toBe(0);
		expect(columns(frame)).toBe(8);
	});

	test('without it the wheel does nothing', async () => {
		const { frame, level } = await staticMap();
		expect(turn(frame, pointIn(frame, 0.5, 0.5), -100).defaultPrevented).toBe(false);
		expect(level()).toBe(0);
	});

	test('the wheel changes level and grid, on the spot under the pointer', async () => {
		const { host, frame, level } = await staticMap();
		onTestFinished(enhance(host));
		const at = pointIn(frame, 0.25, 0.75);
		expect(turn(frame, at, -100).defaultPrevented).toBe(true);
		expect(level()).toBe(1);
		expect(columns(frame)).toBe(16);
		expect(across(frame, at).fx).toBeCloseTo(0.25, 1);
		expect(across(frame, at).fy).toBeCloseTo(0.75, 1);

		await pause();
		turn(frame, at, -100);
		expect(level()).toBe(2);
		expect(columns(frame)).toBe(32);
		expect(across(frame, at).fx).toBeCloseTo(0.25, 1);

		await pause();
		turn(frame, at, 100);
		expect(level()).toBe(1);
		expect(columns(frame)).toBe(16);
	});

	test('a mouse drags the zoomed map', async () => {
		const { host, frame } = await staticMap();
		onTestFinished(enhance(host));
		await userEvent.click(host.querySelector('.spm-zl-1')!);
		await expect.poll(() => frame.scrollLeft).toBeGreaterThan(0);
		const from = { left: frame.scrollLeft, top: frame.scrollTop };
		await userEvent.dragAndDrop(frame, frame, {
			sourcePosition: { x: 200, y: 100 },
			targetPosition: { x: 120, y: 60 }
		});
		expect(frame.scrollLeft - from.left).toBeCloseTo(80, 0);
		expect(frame.scrollTop - from.top).toBeCloseTo(40, 0);
	});

	test('a button keeps in the middle what was in the middle', async () => {
		const { host, frame } = await staticMap();
		onTestFinished(enhance(host));
		turn(frame, pointIn(frame, 0.2, 0.3), -100);
		const middle = () => across(frame, pointIn(frame, 0.5, 0.5));
		const before = middle();
		expect(before.fx).not.toBeCloseTo(0.5, 1);
		await userEvent.click(host.querySelector('.spm-zl-2')!);
		expect(columns(frame)).toBe(32);
		expect(middle().fx).toBeCloseTo(before.fx, 1);
		expect(middle().fy).toBeCloseTo(before.fy, 1);
	});

	test('the frame says when only Ctrl and the wheel zoom', async () => {
		const { host, frame, level } = await staticMap();
		frame.setAttribute('data-spm-wheel', 'ctrl');
		onTestFinished(enhance(host));
		const at = pointIn(frame, 0.5, 0.5);
		expect(turn(frame, at, -100).defaultPrevented).toBe(false);
		expect(level()).toBe(0);
		await pause();
		turn(frame, at, -100, { ctrlKey: true });
		expect(level()).toBe(1);
	});

	test('what it returns undoes it, and it can be given twice', async () => {
		const { host, frame, level } = await staticMap();
		const off = enhance(host);
		enhance(host)();
		off();
		expect(turn(frame, pointIn(frame, 0.5, 0.5), -100).defaultPrevented).toBe(false);
		expect(level()).toBe(0);
	});

	test('as a script in the page, it does the same', async () => {
		const { host, frame, level } = await staticMap();
		const script = document.createElement('script');
		script.textContent = enhanceScript;
		host.append(script);
		const at = pointIn(frame, 0.25, 0.5);
		expect(turn(frame, at, -100).defaultPrevented).toBe(true);
		expect(level()).toBe(1);
		expect(columns(frame)).toBe(16);
		expect(across(frame, at).fx).toBeCloseTo(0.25, 1);
	});
});
