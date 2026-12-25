import { describe, expect, it } from 'vitest';
import { DEFAULT_LAND, escapeXml, renderSvg } from '../../src/lib/core/render-svg.js';
import { createMapModel } from '../../src/lib/core/model.js';
import { mixHex } from '../../src/lib/core/color.js';
import { PALETTE } from '../../src/lib/core/constants.js';
import type { RenderSvgOptions, Series } from '../../src/lib/types.js';
import { fixtureGrid } from '../fixtures/grid.js';

const grid = fixtureGrid;
const active: Series = { label: 'Active', data: { AA: 10, BB: 5, CC: 2 } };
const inactive: Series = { label: 'Inactive', data: { AA: 3, BB: 8 } };

const AA_D = 'M0.5 0.5h2.01M0.5 1.5h1.01M1.5 2.5h0.01';
const BB_D = 'M5.5 0.5h1.01M5.5 1.5h2.01M6.5 2.5h0.01';
const CC_D = 'M3.5 2.5h0.01';
const DD_D = 'M7.5 3.5h0.01';

/** The cell `<path>` for a colour, as renderSvg writes it with the default gap and shape. */
function cellPath(color: string, d: string): string {
	return `<path fill="none" stroke="${color}" stroke-width="0.86" stroke-dasharray="0.01 0.99" stroke-linecap="square" d="${d}"/>`;
}

/** Every `<path>` element of a document. */
function paths(svg: string): string[] {
	return svg.split('\n').filter((line) => line.startsWith('<path'));
}

function render(options: Partial<RenderSvgOptions> = {}): string {
	return renderSvg({ grid, series: [active, inactive], ...options });
}

describe('renderSvg', () => {
	it('writes a whole document: root, then one path per colour', () => {
		expect(renderSvg({ grid, series: [{ label: 'A', data: { CC: 1 } }] })).toBe(
			[
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 4" role="img">',
				cellPath('#e4e6ea', AA_D + BB_D + DD_D),
				cellPath('#257de0', CC_D),
				'</svg>'
			].join('\n')
		);
	});

	it('writes the same file every time for the same options', () => {
		expect(render()).toBe(render());
	});

	it('has no styles, CSS variables, scripts, ids or classes', () => {
		const svg = render({ title: 'Users', background: '#fff', width: 640 });
		expect(svg).not.toMatch(/<style|style=|var\(|<script|\sid=|\sclass=/);
	});

	it('leaves no whitespace at the end of a line or of the file', () => {
		const svg = render({ title: 'Users', background: '#fff' });
		for (const line of svg.split('\n')) expect(line).toBe(line.trimEnd());
		expect(svg).toBe(svg.trim());
	});

	describe('root', () => {
		it('scales to its container without a width', () => {
			const root = render().split('\n')[0];
			expect(root).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 4" role="img">');
		});

		it('takes a width, and a height in the grid`s proportions, rounded', () => {
			expect(render({ width: 800 })).toContain(' width="800" height="400"');
			expect(render({ width: 333 })).toContain(' width="333" height="167"');
		});

		it('throws a TypeError for a width that is not a positive number', () => {
			for (const width of [0, -10, NaN, Infinity]) {
				expect(() => render({ width })).toThrow(TypeError);
				expect(() => render({ width })).toThrow(/`width`/);
			}
		});

		it('names itself with aria-label and a first-child <title>', () => {
			const lines = render({ title: 'Active users' }).split('\n');
			expect(lines[0]).toBe(
				'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 4" role="img" aria-label="Active users">'
			);
			expect(lines[1]).toBe('<title>Active users</title>');
		});

		it('escapes the title in both places', () => {
			const svg = render({ title: 'Tom & Jerry <"cats"> > dogs' });
			const escaped = 'Tom &amp; Jerry &lt;&quot;cats&quot;&gt; &gt; dogs';
			expect(svg).toContain(`aria-label="${escaped}"`);
			expect(svg).toContain(`<title>${escaped}</title>`);
			expect(svg).not.toContain('Tom & Jerry');
		});

		it('writes no title for an empty one', () => {
			const svg = render({ title: '' });
			expect(svg).not.toContain('<title>');
			expect(svg).not.toContain('aria-label');
		});
	});

	describe('background', () => {
		it('is transparent by default and with null', () => {
			expect(render()).not.toContain('<rect');
			expect(render({ background: null })).not.toContain('<rect');
		});

		it('is a rect over the whole view box, before the cells', () => {
			const lines = render({ background: '#FFF' }).split('\n');
			expect(lines[1]).toBe('<rect width="8" height="4" fill="#ffffff"/>');
		});
	});

	describe('cells', () => {
		it('tints a country with mixHex(land, series colour, t), and leaves the rest land', () => {
			const model = createMapModel({ grid, series: [active, inactive] });
			const [aa, bb, cc] = model.countries;
			const blue = PALETTE[0].light;
			const orange = PALETTE[1].light;
			expect(paths(render()).slice(0, 4)).toEqual([
				cellPath(mixHex(DEFAULT_LAND, blue, aa.fill!.t), AA_D),
				cellPath(mixHex(DEFAULT_LAND, orange, bb.fill!.t), BB_D),
				cellPath(mixHex(DEFAULT_LAND, blue, cc.fill!.t), CC_D),
				cellPath(DEFAULT_LAND, DD_D)
			]);
		});

		it('takes the caller`s land colour', () => {
			const svg = renderSvg({ grid, series: [{ label: 'A', data: { CC: 1 } }], land: '#CCC' });
			expect(paths(svg)).toEqual([
				cellPath('#cccccc', AA_D + BB_D + DD_D),
				cellPath('#257de0', CC_D)
			]);
		});

		it('draws countries of the same colour as one path', () => {
			const svg = renderSvg({ grid, series: [{ label: 'A', data: { AA: 3, DD: 3, BB: 1 } }] });
			const ps = paths(svg);
			expect(ps).toHaveLength(3);
			expect(ps[0]).toBe(cellPath('#257de0', AA_D + DD_D));
			expect(ps.filter((p) => p.includes(CC_D))).toHaveLength(1);
		});

		it('draws an empty map as a single land path', () => {
			expect(paths(renderSvg({ grid, series: [] }))).toEqual([
				cellPath(DEFAULT_LAND, AA_D + BB_D + CC_D + DD_D)
			]);
		});

		it('strokes cells 1 - gap wide, with round caps for round cells', () => {
			const svg = render({ gap: 0.125, shape: 'round' });
			for (const p of paths(svg).slice(0, 4)) {
				expect(p).toContain('stroke-width="0.875"');
				expect(p).toContain('stroke-linecap="round"');
				expect(p).toContain('stroke-dasharray="0.01 0.99"');
			}
		});
	});

	describe('series colours', () => {
		it('takes a series` own colour first, then colors[i], then the palette', () => {
			const svg = renderSvg({
				grid,
				steps: 1,
				colors: ['#111111', '#222222'],
				series: [
					{ label: 'A', data: { AA: 1 }, color: '#AA0000' },
					{ label: 'B', data: { BB: 1 } },
					{ label: 'C', data: { CC: 1 } }
				]
			});
			expect(svg).toContain(cellPath('#aa0000', AA_D));
			expect(svg).toContain(cellPath('#222222', BB_D));
			expect(svg).toContain(cellPath(PALETTE[2].light, CC_D));
		});

		it('goes round the palette for more series than it has colours', () => {
			const series: Series[] = Array.from({ length: PALETTE.length + 1 }, (_, i) => ({
				label: String(i),
				data: i === PALETTE.length ? { CC: 1 } : {}
			}));
			expect(renderSvg({ grid, series })).toContain(cellPath(PALETTE[0].light, CC_D));
		});

		it('throws a TypeError for any colour in use that is not hex', () => {
			const one = [{ label: 'A', data: { AA: 1 } }];
			expect(() => renderSvg({ grid, series: [{ ...one[0], color: 'red' }] })).toThrow(TypeError);
			expect(() => renderSvg({ grid, series: one, colors: ['var(--blue)'] })).toThrow(
				/"var\(--blue\)"/
			);
			expect(() => renderSvg({ grid, series: one, land: 'white' })).toThrow(TypeError);
			expect(() => renderSvg({ grid, series: one, background: 'transparent' })).toThrow(TypeError);
		});

		it('checks a series` colour even when the series has no data', () => {
			expect(() => renderSvg({ grid, series: [{ label: 'A', data: {}, color: 'red' }] })).toThrow(
				TypeError
			);
		});
	});

	describe('hatching', () => {
		it('strokes each hatch in its series` colour, lighter for a weaker value', () => {
			const model = createMapModel({ grid, series: [active, inactive] });
			const [aa, bb] = model.countries;
			const hatches = paths(render()).slice(4);
			// AA: Inactive at 0.4 rising over Active; BB: Active at 0.6 rising over Inactive.
			expect(hatches).toEqual([
				`<path fill="none" stroke="${PALETTE[1].light}" stroke-opacity="0.73" stroke-width="0.2" stroke-linecap="butt" d="${aa.hatchD[0]}"/>`,
				`<path fill="none" stroke="${PALETTE[0].light}" stroke-opacity="0.82" stroke-width="0.2" stroke-linecap="butt" d="${bb.hatchD[0]}"/>`
			]);
		});

		it('draws rising and falling strokes for the second and third strongest', () => {
			const series: Series[] = [
				{ label: 'A', data: { AA: 10 } },
				{ label: 'B', data: { AA: 10 } },
				{ label: 'C', data: { AA: 10 } },
				{ label: 'D', data: { AA: 10 } }
			];
			const model = createMapModel({ grid, series });
			const aa = model.countries[0];
			const hatches = paths(renderSvg({ grid, series })).slice(2);
			expect(hatches).toEqual([
				`<path fill="none" stroke="${PALETTE[1].light}" stroke-opacity="1" stroke-width="0.2" stroke-linecap="butt" d="${aa.hatchD[0]}"/>`,
				`<path fill="none" stroke="${PALETTE[2].light}" stroke-opacity="1" stroke-width="0.2" stroke-linecap="butt" d="${aa.hatchD[1]}"/>`
			]);
			// The fourth series is not drawn here at all.
			expect(renderSvg({ grid, series })).not.toContain(PALETTE[3].light);
		});

		it('draws hatches of the same colour and opacity as one path', () => {
			const series: Series[] = [
				{ label: 'A', data: { AA: 10, BB: 10 } },
				{ label: 'B', data: { AA: 10, BB: 10 } }
			];
			const model = createMapModel({ grid, series });
			const [aa, bb] = model.countries;
			const hatches = paths(renderSvg({ grid, series })).filter((p) => p.includes('butt'));
			expect(hatches).toEqual([
				`<path fill="none" stroke="${PALETTE[1].light}" stroke-opacity="1" stroke-width="0.2" stroke-linecap="butt" d="${aa.hatchD[0]}${bb.hatchD[0]}"/>`
			]);
		});

		it('draws no hatching where the gap leaves no room for it', () => {
			const svg = render({ gap: 0.9 });
			expect(svg).not.toContain('butt');
		});
	});

	it('passes createMapModel`s errors on', () => {
		expect(() => renderSvg({ series: [] } as unknown as RenderSvgOptions)).toThrow(/`grid`/);
	});
});

describe('escapeXml', () => {
	it('escapes &, <, > and "', () => {
		expect(escapeXml('a & b < c > d "e"')).toBe('a &amp; b &lt; c &gt; d &quot;e&quot;');
	});

	it('escapes an ampersand that already looks like an entity', () => {
		expect(escapeXml('&amp;')).toBe('&amp;amp;');
	});
});
