import { describe, expect, it } from 'vitest';
import {
	clamp,
	createScale,
	isScale,
	isValue,
	legendStops,
	levelStrength,
	stepLevel,
	strength
} from '../../src/lib/core/scale.js';

describe('isValue', () => {
	it('counts finite numbers, zero and negatives included, as data', () => {
		expect(isValue(0)).toBe(true);
		expect(isValue(-3.5)).toBe(true);
		expect(isValue(1e12)).toBe(true);
	});

	it('counts null, undefined, NaN, infinities and non-numbers as no data', () => {
		for (const value of [null, undefined, NaN, Infinity, -Infinity, '3', {}]) {
			expect(isValue(value)).toBe(false);
		}
	});
});

describe('isScale', () => {
	it('knows the four scales by name, and any function', () => {
		for (const kind of ['linear', 'sqrt', 'log', 'quantile']) expect(isScale(kind)).toBe(true);
		expect(isScale(() => 0.5)).toBe(true);
	});

	it('refuses anything else', () => {
		for (const kind of ['Linear', 'pow', '', null, undefined, 3]) expect(isScale(kind)).toBe(false);
	});
});

describe('clamp', () => {
	it('holds a value between two bounds', () => {
		expect(clamp(-1, 0, 1)).toBe(0);
		expect(clamp(2, 0, 1)).toBe(1);
		expect(clamp(0.3, 0, 1)).toBe(0.3);
	});
});

describe('position', () => {
	it('is in proportion to the value on a linear scale', () => {
		const scale = createScale('linear', [], 0, 200);
		expect(scale.position(50)).toBe(0.25);
		expect(scale.position(200)).toBe(1);
	});

	it('measures from min, not from zero', () => {
		const scale = createScale('linear', [], 10, 30);
		expect(scale.position(20)).toBe(0.5);
	});

	it('is the square root of the linear position on a sqrt scale', () => {
		const scale = createScale('sqrt', [], 0, 100);
		expect(scale.position(25)).toBe(0.5);
		expect(scale.position(1)).toBeCloseTo(0.1, 12);
	});

	it('is log1p(v - min) / log1p(max - min) on a log scale', () => {
		const scale = createScale('log', [], 0, 999);
		expect(scale.position(999)).toBe(1);
		expect(scale.position(9)).toBeCloseTo(Math.log1p(9) / Math.log1p(999), 12);
		expect(createScale('log', [], 5, 15).position(6)).toBeCloseTo(Math.log1p(1) / Math.log1p(10));
	});

	it('draws nothing at or below min', () => {
		for (const kind of ['linear', 'sqrt', 'log', 'quantile'] as const) {
			const scale = createScale(kind, [1, 2, 3], 1, 3);
			expect(scale.position(1)).toBeNaN();
			expect(scale.position(0)).toBeNaN();
			expect(scale.position(-5)).toBeNaN();
		}
	});

	it('is 1 above max, on every scale', () => {
		for (const kind of ['linear', 'sqrt', 'log', 'quantile'] as const) {
			expect(createScale(kind, [5, 10], 0, 10).position(50)).toBe(1);
		}
		expect(createScale(() => 0.2, [], 0, 10).position(11)).toBe(1);
	});

	it('draws nothing when max is not above min', () => {
		expect(createScale('linear', [], 5, 5).position(6)).toBeNaN();
		expect(createScale('linear', [], 5, 2).position(6)).toBeNaN();
		expect(createScale('quantile', [6, 7], 5, 5).position(6)).toBeNaN();
	});

	it('draws nothing for NaN', () => {
		expect(createScale('linear', [], 0, 1).position(NaN)).toBeNaN();
	});

	describe('a scale of the caller`s own', () => {
		it('is called with the value, min and max', () => {
			const calls: number[][] = [];
			const scale = createScale(
				(value, min, max) => {
					calls.push([value, min, max]);
					return 0.3;
				},
				[],
				2,
				12
			);
			expect(scale.position(4)).toBe(0.3);
			expect(calls).toEqual([[4, 2, 12]]);
		});

		it('is clamped to 0..1', () => {
			expect(createScale(() => 7, [], 0, 10).position(5)).toBe(1);
			expect(createScale(() => -2, [], 0, 10).position(5)).toBe(0);
		});

		it('draws nothing where it returns NaN', () => {
			expect(createScale(() => NaN, [], 0, 10).position(5)).toBeNaN();
		});

		it('is not called for values at or below min, nor above max', () => {
			let called = 0;
			const scale = createScale(
				() => {
					called++;
					return 0.5;
				},
				[],
				0,
				10
			);
			scale.position(0);
			scale.position(-1);
			scale.position(11);
			expect(called).toBe(0);
		});
	});

	describe('quantile', () => {
		it('ranks the distinct values above min: the i-th of n is at (i + 1) / n', () => {
			const scale = createScale('quantile', [40, 10, 30, 20], 0, 40);
			expect(scale.ranks).toEqual([10, 20, 30, 40]);
			expect([10, 20, 30, 40].map((v) => scale.position(v))).toEqual([0.25, 0.5, 0.75, 1]);
		});

		it('counts repeated values once', () => {
			const scale = createScale('quantile', [5, 5, 5, 10, 10, 20], 0, 20);
			expect(scale.ranks).toEqual([5, 10, 20]);
			expect(scale.position(5)).toBeCloseTo(1 / 3, 12);
			expect(scale.position(10)).toBeCloseTo(2 / 3, 12);
			expect(scale.position(20)).toBe(1);
		});

		it('leaves out values at or below min', () => {
			expect(createScale('quantile', [-1, 0, 0, 3, 6], 0, 6).ranks).toEqual([3, 6]);
		});

		it('gives a value between two ranks the lower one`s position', () => {
			const scale = createScale('quantile', [10, 20, 30, 40], 0, 40);
			expect(scale.position(25)).toBe(0.5);
		});

		it('gives a value above every rank (and not above max) position 1', () => {
			expect(createScale('quantile', [10, 20], 0, 100).position(50)).toBe(1);
		});

		it('gives a value above min but below every rank position 0', () => {
			expect(createScale('quantile', [10, 20], 0, 20).position(5)).toBe(0);
		});

		it('counts values above max as max', () => {
			const scale = createScale('quantile', [10, 20, 150, 200], 0, 100);
			expect(scale.ranks).toEqual([10, 20, 100]);
			expect(scale.position(20)).toBeCloseTo(2 / 3, 12);
		});

		it('draws nothing without any values', () => {
			expect(createScale('quantile', [], 0, 10).position(5)).toBeNaN();
		});
	});
});

describe('invert', () => {
	it('turns positions back into values on the named scales', () => {
		for (const kind of ['linear', 'sqrt', 'log'] as const) {
			const scale = createScale(kind, [], 3, 503);
			for (const value of [4, 10, 77, 250, 500]) {
				expect(scale.invert(scale.position(value))).toBeCloseTo(value, 6);
			}
		}
	});

	it('gives min and max exactly at 0 and 1', () => {
		for (const kind of ['linear', 'sqrt', 'log'] as const) {
			const scale = createScale(kind, [], 0.1, 0.7);
			expect(scale.invert(0)).toBe(0.1);
			expect(scale.invert(1)).toBe(0.7);
		}
	});

	it('drops floating-point noise from interior values', () => {
		expect(createScale('linear', [], 0, 10).invert(0.7)).toBe(7);
		expect(createScale('sqrt', [], 0, 10).invert(0.6)).toBe(3.6);
	});

	it('gives, on quantile, the smallest rank at or above the position', () => {
		const scale = createScale('quantile', [10, 20, 30, 40], 0, 40);
		expect(scale.invert(0)).toBe(10);
		expect(scale.invert(0.25)).toBe(10);
		expect(scale.invert(0.3)).toBe(20);
		expect(scale.invert(1)).toBe(40);
	});

	it('is null for a caller`s function, an empty domain or quantile without values', () => {
		expect(createScale(() => 0.5, [], 0, 10).invert(0.5)).toBeNull();
		expect(createScale('linear', [], 5, 5).invert(0.5)).toBeNull();
		expect(createScale('quantile', [], 0, 10).invert(0.5)).toBeNull();
	});
});

describe('strength', () => {
	it('rounds a position up to one of `steps` levels, from floor to 1', () => {
		const t = [0.01, 0.2, 0.21, 0.4, 0.5, 0.79, 0.8, 0.81, 1].map((x) => strength(x, 5, 0.2));
		expect(t[0]).toBeCloseTo(0.2, 12);
		expect(t[1]).toBeCloseTo(0.2, 12);
		expect(t[2]).toBeCloseTo(0.4, 12);
		expect(t[3]).toBeCloseTo(0.4, 12);
		expect(t[4]).toBeCloseTo(0.6, 12);
		expect(t[5]).toBeCloseTo(0.8, 12);
		expect(t[6]).toBeCloseTo(0.8, 12);
		expect(t[7]).toBeCloseTo(1, 12);
		expect(t[8]).toBe(1);
	});

	it('keeps a position at the top of a level in that level, despite floating-point error', () => {
		// 0.1 * 3 is 0.30000000000000004, which a plain ceil would push into the fourth level.
		expect(stepLevel(0.1 * 3, 10)).toBe(3);
		expect(stepLevel(0.6, 5)).toBe(3);
	});

	it('draws the smallest position above min at the first level', () => {
		expect(stepLevel(0, 5)).toBe(1);
		expect(strength(0, 5, 0.2)).toBeCloseTo(0.2, 12);
		expect(strength(1e-12, 4, 0.3)).toBeCloseTo(0.3, 12);
	});

	it('draws every value at full strength with one step', () => {
		expect(strength(0.01, 1, 0.2)).toBe(1);
		expect(strength(1, 1, 0.2)).toBe(1);
		expect(levelStrength(1, 1, 0.5)).toBe(1);
	});

	it('is a continuous ramp from floor to 1 with no steps', () => {
		expect(strength(0, 0, 0.2)).toBeCloseTo(0.2, 12);
		expect(strength(0.5, 0, 0.2)).toBeCloseTo(0.6, 12);
		expect(strength(0.37, 0, 0)).toBeCloseTo(0.37, 12);
		expect(strength(1, 0, 0.2)).toBe(1);
	});

	it('is 0 for NaN, the position of a value that draws nothing', () => {
		expect(strength(NaN, 5, 0.2)).toBe(0);
		expect(strength(NaN, 0, 0.2)).toBe(0);
	});

	it('spreads the levels evenly from floor to 1', () => {
		expect([1, 2, 3].map((level) => levelStrength(level, 3, 0.4))).toEqual([0.4, 0.7, 1]);
	});
});

describe('legendStops', () => {
	it('gives one stop per level, weakest first, covering min to max', () => {
		const stops = legendStops(createScale('linear', [], 0, 100), 5, 0.2);
		expect(stops.map((s) => [s.from, s.to])).toEqual([
			[0, 20],
			[20, 40],
			[40, 60],
			[60, 80],
			[80, 100]
		]);
		expect(stops.map((s) => s.t)).toEqual([1, 2, 3, 4, 5].map((l) => levelStrength(l, 5, 0.2)));
		expect(stops[0].t).toBeCloseTo(0.2, 12);
		expect(stops[4].t).toBe(1);
	});

	it('starts the first stop at min and ends the last at max on every named scale', () => {
		for (const kind of ['linear', 'sqrt', 'log'] as const) {
			const stops = legendStops(createScale(kind, [], 7, 1007), 4, 0.2);
			expect(stops[0].from).toBe(7);
			expect(stops[3].to).toBe(1007);
			// One stop ends where the next begins.
			for (let i = 1; i < stops.length; i++) expect(stops[i].from).toBe(stops[i - 1].to);
		}
	});

	it('inverts each level`s bounds on sqrt and log scales', () => {
		const sqrt = legendStops(createScale('sqrt', [], 0, 100), 2, 0.2);
		expect(sqrt.map((s) => [s.from, s.to])).toEqual([
			[0, 25],
			[25, 100]
		]);
		const log = legendStops(createScale('log', [], 0, 99), 2, 0.2);
		expect(log[0].to).toBeCloseTo(9, 9);
	});

	it('covers the whole domain in a single stop with one step', () => {
		expect(legendStops(createScale('linear', [], 2, 9), 1, 0.2)).toEqual([
			{ t: 1, from: 2, to: 9 }
		]);
	});

	it('gives, on quantile, the smallest and largest values that land in each level', () => {
		const ranks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
		const stops = legendStops(createScale('quantile', ranks, 0, 10), 5, 0.2);
		expect(stops.map((s) => [s.from, s.to])).toEqual([
			[1, 2],
			[3, 4],
			[5, 6],
			[7, 8],
			[9, 10]
		]);
	});

	it('leaves a quantile level that no value lands in at null, null', () => {
		const stops = legendStops(createScale('quantile', [5, 5, 10], 0, 10), 5, 0.2);
		// 5 sits at 1/2 (level 3), 10 at 1 (level 5).
		expect(stops.map((s) => [s.from, s.to])).toEqual([
			[null, null],
			[null, null],
			[5, 5],
			[null, null],
			[10, 10]
		]);
	});

	it('gives null, null for every level of a caller`s function', () => {
		const stops = legendStops(
			createScale(() => 0.5, [], 0, 10),
			3,
			0.2
		);
		expect(stops.map((s) => [s.from, s.to])).toEqual([
			[null, null],
			[null, null],
			[null, null]
		]);
		expect(stops[2].t).toBe(1);
	});

	it('gives null bounds when the domain is empty, keeping the strengths', () => {
		const stops = legendStops(createScale('linear', [], 0, 0), 2, 0.2);
		expect(stops).toEqual([
			{ t: 0.2, from: null, to: null },
			{ t: 1, from: null, to: null }
		]);
	});

	describe('a continuous ramp (no steps)', () => {
		it('samples five points, each at a single value', () => {
			const stops = legendStops(createScale('linear', [], 0, 100), 0, 0.2);
			expect(stops.map((s) => s.t)).toEqual(
				[0, 0.25, 0.5, 0.75, 1].map((x) => strength(x, 0, 0.2))
			);
			expect(stops.map((s) => [s.from, s.to])).toEqual([
				[0, 0],
				[25, 25],
				[50, 50],
				[75, 75],
				[100, 100]
			]);
		});

		it('gives, on quantile, the value at each sampled rank', () => {
			const stops = legendStops(createScale('quantile', [10, 20, 30, 40], 0, 40), 0, 0);
			expect(stops.map((s) => s.from)).toEqual([10, 10, 20, 30, 40]);
			expect(stops.map((s) => s.t)).toEqual([0, 0.25, 0.5, 0.75, 1]);
		});

		it('gives null values for a caller`s function', () => {
			const stops = legendStops(
				createScale(() => 0.5, [], 0, 10),
				0,
				0.2
			);
			expect(stops).toHaveLength(5);
			for (const stop of stops) {
				expect(stop.from).toBeNull();
				expect(stop.to).toBeNull();
			}
		});
	});
});
