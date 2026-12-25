/**
 * Hex colours, and mixing two of them the way CSS `color-mix(in oklab, …)` does, so a static
 * file shows the same tints as the component.
 */

type Rgb = [number, number, number];

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/**
 * A `#rgb` or `#rrggbb` colour, in any case, as red, green and blue from 0 to 255. Anything else
 * throws a `TypeError`.
 */
export function parseHex(value: string): [number, number, number] {
	if (typeof value !== 'string' || !HEX.test(value)) {
		throw new TypeError(
			`svelte-pixel-map: "${String(value)}" is not a hex colour; a hex colour (#rgb or #rrggbb) is required here`
		);
	}
	const digits =
		value.length === 4
			? value[1] + value[1] + value[2] + value[2] + value[3] + value[3]
			: value.slice(1);
	const n = parseInt(digits, 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Red, green and blue from 0 to 255 (rounded and clamped) as lower-case `#rrggbb`. */
export function formatHex(rgb: readonly [number, number, number]): string {
	let hex = '#';
	for (const channel of rgb) {
		hex += Math.round(Math.min(255, Math.max(0, channel)))
			.toString(16)
			.padStart(2, '0');
	}
	return hex;
}

/** A hex colour in its one written form, lower-case `#rrggbb`. Throws like `parseHex`. */
export function normalizeHex(value: string): string {
	return formatHex(parseHex(value));
}

/**
 * The colour `t` of the way from `from` to `to`, mixed in OKLab, as lower-case `#rrggbb`. `t` is
 * held to 0..1 (`NaN` counts as 0), and 0 and 1 give the two colours exactly.
 */
export function mixHex(from: string, to: string, t: number): string {
	const start = parseHex(from);
	const end = parseHex(to);
	const amount = Number.isNaN(t) ? 0 : Math.min(1, Math.max(0, t));
	if (amount === 0) return formatHex(start);
	if (amount === 1) return formatHex(end);

	const a = toOklab(start);
	const b = toOklab(end);
	return formatHex(
		fromOklab([
			a[0] + (b[0] - a[0]) * amount,
			a[1] + (b[1] - a[1]) * amount,
			a[2] + (b[2] - a[2]) * amount
		])
	);
}

/** An sRGB channel (0 to 255) as linear light (0 to 1). */
function toLinear(channel: number): number {
	const c = channel / 255;
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Linear light as an sRGB channel, 0 to 255, clipped to the gamut. */
function fromLinear(value: number): number {
	const c = Math.min(1, Math.max(0, value));
	return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
}

/** sRGB to OKLab, with Björn Ottosson's matrices (the ones CSS Color 4 uses). */
function toOklab([red, green, blue]: Rgb): Rgb {
	const r = toLinear(red);
	const g = toLinear(green);
	const b = toLinear(blue);
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
	];
}

/** OKLab back to sRGB channels, 0 to 255, unrounded. */
function fromOklab([lightness, a, b]: Rgb): Rgb {
	const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [
		fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
		fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
		fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
	];
}
