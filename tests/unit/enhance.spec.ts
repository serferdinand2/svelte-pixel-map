import { describe, expect, test } from 'vitest';
import { runInNewContext } from 'node:vm';
import { render } from 'svelte/server';
import PixelMap from '../../src/lib/PixelMap.svelte';
import { enhanceScript } from '../../src/lib/enhance.js';
import { fixtureGrid as grid, refine } from '../fixtures/grid.js';

const html = (props: Record<string, unknown>) => render(PixelMap, { props }).body;
const finer = refine(grid);

describe('enhanceScript', () => {
	test('is a script that stands alone', () => {
		// Run against a page with no maps: all it may reach for is the page itself.
		const asked: string[] = [];
		const page = {
			readyState: 'complete',
			querySelectorAll: (selector: string) => {
				asked.push(selector);
				return [];
			}
		};
		expect(() => {
			runInNewContext(enhanceScript, { document: page });
		}).not.toThrow();
		expect(asked).toEqual(['.spm-static.spm-zoomable']);
	});

	test('waits for a page that is still being read', () => {
		const waiting: string[] = [];
		const page = {
			readyState: 'loading',
			addEventListener: (type: string) => waiting.push(type),
			querySelectorAll: () => {
				throw new Error('too early');
			}
		};
		expect(() => {
			runInNewContext(enhanceScript, { document: page });
		}).not.toThrow();
		expect(waiting).toEqual(['DOMContentLoaded']);
	});

	test('can be written into a page as it is', () => {
		expect(enhanceScript.toLowerCase()).not.toContain('</script');
		expect(enhanceScript).not.toContain('<!--');
	});
});

describe('what the server writes for `enhance`', () => {
	test('the page the browser tests wire is the one the server writes', async () => {
		const out = html({
			grid,
			detail: [finer, refine(finer)],
			zoomable: true,
			staticDetail: true,
			legend: true,
			label: 'Users',
			data: { AA: 4, BB: 9 }
		});
		await expect(out).toMatchFileSnapshot('../fixtures/static-zoom.html');
	});

	test('says what the wheel does only when it isn`t the default', () => {
		expect(html({ grid, zoomable: true })).not.toContain('data-spm-wheel');
		expect(html({ grid, zoomable: true, wheel: 'ctrl' })).toContain('data-spm-wheel="ctrl"');
		expect(html({ grid, zoomable: true, wheel: 'none' })).toContain('data-spm-wheel="none"');
		expect(html({ grid, wheel: 'ctrl' })).not.toContain('data-spm-wheel');
	});
});
