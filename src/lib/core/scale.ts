/**
 * Turns a series' values into strengths. A value first gets a position between 0 and 1 on the
 * series' scale; `steps` then rounds that position up to a level, and `floor` lifts the weakest
 * level so it can still be seen.
 */

import type { LegendStop, ScaleFn, ScaleType } from '../types.js';

/** The scales known by name. */
export const SCALE_TYPES: readonly ScaleType[] = ['linear', 'sqrt', 'log', 'quantile'];

/** Absorbs floating-point error where a position times a count should be a whole number. */
const EPSILON = 1e-9;

/** The positions a continuous ramp's legend samples. */
const RAMP_SAMPLES = [0, 0.25, 0.5, 0.75, 1];

/** A scale built for one series' domain and values. */
export interface Scale {
	/** The scale's name, or `custom` for a function of the caller's. */
	readonly kind: ScaleType | 'custom';
	/** The value drawn as nothing. */
	readonly min: number;
	/** The value drawn at full strength. */
	readonly max: number;
	/**
	 * For `quantile`, the distinct values above `min` (any above `max` counted as `max`), sorted
	 * ascending: the value at index `i` has position `(i + 1) / ranks.length`. Empty otherwise.
	 */
	readonly ranks: readonly number[];
	/**
	 * The value's position between 0 and 1, or `NaN` when it draws nothing: at or below `min`,
	 * not a number, a domain where `max <= min`, or a caller's function that returned `NaN`.
	 * A value above `max` is 1.
	 */
	position(value: number): number;
	/**
	 * The value at `position` (clamped to 0..1), or null when that can't be known: a caller's
	 * function, a domain where `max <= min`, or `quantile` without values.
	 */
	invert(position: number): number | null;
}

/** True for a value that counts as data: a finite number. */
export function isValue(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

/** True for a scale `createScale` accepts: one of `SCALE_TYPES` or a function. */
export function isScale(value: unknown): value is ScaleType | ScaleFn {
	return typeof value === 'function' || (SCALE_TYPES as readonly unknown[]).includes(value);
}

/** `value` held between `low` and `high`. */
export function clamp(value: number, low: number, high: number): number {
	return Math.min(high, Math.max(low, value));
}

/** Drops floating-point noise from a computed value (`3.5999999999999996` becomes `3.6`). */
function clean(value: number): number {
	return Number(value.toPrecision(12));
}

/**
 * Builds the scale for one series. `values` are the series' values on the map, in any order and
 * with repeats; only `quantile` reads them.
 */
export function createScale(
	kind: ScaleType | ScaleFn,
	values: Iterable<number>,
	min: number,
	max: number
): Scale {
	const empty = !(max > min);
	const range = max - min;

	let ranks: number[] = [];
	if (kind === 'quantile' && !empty) {
		const distinct = new Set<number>();
		for (const value of values) if (value > min) distinct.add(Math.min(value, max));
		ranks = [...distinct].sort((a, b) => a - b);
	}

	const raw = rawPosition(kind, ranks, min, max);

	return {
		kind: typeof kind === 'function' ? 'custom' : kind,
		min,
		max,
		ranks,
		position(value) {
			if (empty || !(value > min)) return NaN;
			if (value > max) return 1;
			const x = raw(value);
			return Number.isNaN(x) ? NaN : clamp(x, 0, 1);
		},
		invert(position) {
			if (empty || typeof kind === 'function') return null;
			const x = clamp(position, 0, 1);
			if (kind === 'quantile') {
				if (ranks.length === 0) return null;
				return ranks[clamp(Math.ceil(x * ranks.length - EPSILON) - 1, 0, ranks.length - 1)];
			}
			if (x === 0) return min;
			if (x === 1) return max;
			if (kind === 'sqrt') return clean(min + range * x * x);
			if (kind === 'log') return clean(min + Math.expm1(x * Math.log1p(range)));
			return clean(min + range * x);
		}
	};
}

/** The unclamped position of a value above `min` and at most `max`. */
function rawPosition(
	kind: ScaleType | ScaleFn,
	ranks: readonly number[],
	min: number,
	max: number
): (value: number) => number {
	const range = max - min;
	if (typeof kind === 'function') return (value) => Number(kind(value, min, max));
	if (kind === 'sqrt') return (value) => Math.sqrt((value - min) / range);
	if (kind === 'log') return (value) => Math.log1p(value - min) / Math.log1p(range);
	if (kind === 'quantile') {
		return (value) => {
			if (ranks.length === 0) return NaN;
			// The last rank at or below the value: between two ranks takes the lower one's place.
			let low = 0;
			let high = ranks.length;
			while (low < high) {
				const middle = (low + high) >>> 1;
				if (ranks[middle] <= value) low = middle + 1;
				else high = middle;
			}
			return low / ranks.length;
		};
	}
	return (value) => (value - min) / range;
}

/** The level, 1 to `steps`, that a position rounds up to. `steps` must be 1 or more. */
export function stepLevel(position: number, steps: number): number {
	return clamp(Math.ceil(position * steps - EPSILON), 1, steps);
}

/** The strength of `level` (1 to `steps`): `floor` for the first, 1 for the last. */
export function levelStrength(level: number, steps: number, floor: number): number {
	return steps === 1 ? 1 : floor + ((1 - floor) * (level - 1)) / (steps - 1);
}

/**
 * The strength a position is drawn at, 0 (nothing) to 1. `NaN` draws nothing; `steps` 0 is a
 * continuous ramp from `floor` to 1.
 */
export function strength(position: number, steps: number, floor: number): number {
	if (Number.isNaN(position)) return 0;
	if (steps === 0) return floor + (1 - floor) * position;
	return levelStrength(stepLevel(position, steps), steps, floor);
}

/**
 * The legend's swatches, weakest first. With `steps` of 1 or more, one per level with the
 * values it covers; with 0, five samples of the ramp, each at a single value.
 */
export function legendStops(scale: Scale, steps: number, floor: number): LegendStop[] {
	if (steps === 0) {
		return RAMP_SAMPLES.map((x) => {
			const value = scale.invert(x);
			return { t: floor + (1 - floor) * x, from: value, to: value };
		});
	}

	const stops: LegendStop[] = [];
	for (let level = 1; level <= steps; level++) {
		const t = levelStrength(level, steps, floor);
		if (scale.kind === 'quantile') {
			stops.push({ t, from: null, to: null });
		} else {
			stops.push({ t, from: scale.invert((level - 1) / steps), to: scale.invert(level / steps) });
		}
	}

	if (scale.kind === 'quantile') {
		// Ranks are ascending, so the first to land in a level is its smallest, the last its largest.
		scale.ranks.forEach((value, i) => {
			const stop = stops[stepLevel((i + 1) / scale.ranks.length, steps) - 1];
			if (stop.from === null) stop.from = value;
			stop.to = value;
		});
	}
	return stops;
}
