import { describe, expect, it } from 'vitest';
import { formatHex, mixHex, normalizeHex, parseHex } from '../../src/lib/core/color.js';

describe('parseHex', () => {
	it('reads #rrggbb', () => {
		expect(parseHex('#257de0')).toEqual([0x25, 0x7d, 0xe0]);
		expect(parseHex('#000000')).toEqual([0, 0, 0]);
		expect(parseHex('#ffffff')).toEqual([255, 255, 255]);
	});

	it('reads #rgb by doubling each digit', () => {
		expect(parseHex('#f80')).toEqual([0xff, 0x88, 0x00]);
	});

	it('reads either case', () => {
		expect(parseHex('#E4E6EA')).toEqual(parseHex('#e4e6ea'));
		expect(parseHex('#Fa0')).toEqual([0xff, 0xaa, 0x00]);
	});

	it('throws a TypeError that quotes anything else and asks for hex', () => {
		for (const value of [
			'red',
			'#ff',
			'#ffff',
			'#fffffff',
			'#gggggg',
			'257de0',
			' #257de0',
			'rgb(0, 0, 0)',
			'var(--x)',
			''
		]) {
			expect(() => parseHex(value)).toThrow(TypeError);
			expect(() => parseHex(value)).toThrow(`"${value}"`);
			expect(() => parseHex(value)).toThrow(/hex/);
		}
	});

	it('throws a TypeError for a value that is not a string', () => {
		expect(() => parseHex(undefined as unknown as string)).toThrow(TypeError);
		expect(() => parseHex(0x257de0 as unknown as string)).toThrow(TypeError);
	});
});

describe('formatHex', () => {
	it('writes lower-case #rrggbb, rounding and clamping each channel', () => {
		expect(formatHex([37, 125, 224])).toBe('#257de0');
		expect(formatHex([0, 5, 255])).toBe('#0005ff');
		expect(formatHex([-4, 127.6, 300])).toBe('#0080ff');
	});
});

describe('normalizeHex', () => {
	it('writes any hex colour as lower-case #rrggbb', () => {
		expect(normalizeHex('#FFF')).toBe('#ffffff');
		expect(normalizeHex('#257DE0')).toBe('#257de0');
	});

	it('throws like parseHex', () => {
		expect(() => normalizeHex('blue')).toThrow(TypeError);
	});
});

describe('mixHex', () => {
	it('gives the two colours exactly at 0 and 1, written as lower-case #rrggbb', () => {
		expect(mixHex('#E4E6EA', '#257de0', 0)).toBe('#e4e6ea');
		expect(mixHex('#e4e6ea', '#257DE0', 1)).toBe('#257de0');
		expect(mixHex('#fff', '#000', 0)).toBe('#ffffff');
	});

	it('clamps t to 0..1, and reads NaN as 0', () => {
		expect(mixHex('#e4e6ea', '#257de0', -2)).toBe('#e4e6ea');
		expect(mixHex('#e4e6ea', '#257de0', 7)).toBe('#257de0');
		expect(mixHex('#e4e6ea', '#257de0', NaN)).toBe('#e4e6ea');
	});

	it('mixes in OKLab: white and black meet at #636363, as CSS color-mix(in oklab) does', () => {
		expect(mixHex('#ffffff', '#000000', 0.5)).toBe('#636363');
	});

	it('matches what Chrome draws for color-mix(in oklab, to t, from)', () => {
		// Read back from a canvas filled with `color-mix(in oklab, ${to} ${t * 100}%, ${from})`.
		const chrome: [string, string, number, string][] = [
			['#e4e6ea', '#257de0', 0.4, '#9cbee9'],
			['#e4e6ea', '#257de0', 0.8, '#5393e4'],
			['#e4e6ea', '#f47230', 0.4, '#f0bba6'],
			['#e4e6ea', '#00b894', 0.8, '#57c2a5'],
			['#1d1f23', '#338ced', 0.4, '#2b486d'],
			['#ffffff', '#000000', 0.8, '#161616'],
			['#ff0000', '#0000ff', 0.4, '#a3528e'],
			['#ff0000', '#0000ff', 0.8, '#4441db']
		];
		for (const [from, to, t, expected] of chrome) expect(mixHex(from, to, t)).toBe(expected);
	});

	it('mixes a colour with itself into itself', () => {
		for (const t of [0.1, 0.33, 0.5, 0.9]) {
			expect(mixHex('#257de0', '#257de0', t)).toBe('#257de0');
			expect(mixHex('#f47230', '#f47230', t)).toBe('#f47230');
		}
	});

	it('mixes the same from either end, give or take one in a channel', () => {
		for (const t of [0.2, 0.4, 0.6, 0.8]) {
			const there = parseHex(mixHex('#e4e6ea', '#00b894', t));
			const back = parseHex(mixHex('#00b894', '#e4e6ea', 1 - t));
			for (let i = 0; i < 3; i++) expect(Math.abs(there[i] - back[i])).toBeLessThanOrEqual(1);
		}
	});

	it('steps from the land towards the series colour as t grows', () => {
		const blue = [0.2, 0.4, 0.6, 0.8, 1].map((t) => parseHex(mixHex('#e4e6ea', '#257de0', t)));
		for (let i = 1; i < blue.length; i++) {
			// Red falls and blue holds up: the tint deepens towards #257de0 at every step.
			expect(blue[i][0]).toBeLessThan(blue[i - 1][0]);
			expect(blue[i][2]).toBeGreaterThanOrEqual(0xe0);
		}
	});

	it('throws for a colour that is not hex', () => {
		expect(() => mixHex('red', '#000', 0.5)).toThrow(TypeError);
		expect(() => mixHex('#000', 'hsl(0 0% 0%)', 0)).toThrow(TypeError);
	});
});
