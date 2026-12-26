/**
 * Builds the world grids the library ships, from Natural Earth's 50m countries.
 *
 *   node scripts/build-grid.ts                    writes src/lib/grids/world-coarse.ts, world.ts
 *                                                 and world-fine.ts
 *   node scripts/build-grid.ts --preview world    prints that grid as text instead, a character
 *                                                 a cell (`--legend` adds what each one is)
 *
 * The grids are equirectangular: square cells of `step` degrees, the left edge at 170°W so that
 * Russia's far east stays on the right, longitudes wrapping round. How a cell is decided:
 *
 * 1. Coverage. Each row of cells is crossed by `sub` lines of latitude, and along each line the
 *    stretch inside every polygon is measured exactly, so a cell's coverage by a country is the
 *    share of the cell it covers (exact across, sampled `sub` times down). The same lines,
 *    sampled `sub` times across each cell, keep which polygon is where, for the checks below.
 * 2. Majority. A cell goes to the country covering most of it (the first code in alphabetical
 *    order on an exact tie) when its land reaches LAND_SHARE, or COAST_SHARE where it isn't
 *    part of a narrow sea: so coasts, capes and islands fatten a little and narrow seas stay
 *    open.
 * 3. Rescue. A country with fewer cells than its land adds up to (rounded), or with none, takes
 *    the cells it covers most, while it covers at least RESCUE_SHARE of them, from the sea or
 *    from a neighbour that can spare them. Smallest countries first. Then a country still with
 *    none takes the one cell it covers most, when it has a foothold there (FOOTHOLD_SHARE) and
 *    the cell's country is a small one holding more cells than its land is worth.
 * 4. Bridges. Sea that land really runs through, joining two pieces of the map that are
 *    otherwise apart (Panama to Colombia), becomes land. Then a country cut in two where its
 *    own land is unbroken (Vietnam's waist) takes the cells that rejoin it, if they can be
 *    spared.
 * 5. Forcing. A country that must be on the map (every independent country, and the
 *    territories in ALSO_REQUIRED) and still has no cell gets exactly one, marked `forced`: the
 *    cell nearest its centre that is sea or belongs to a country keeping more than SPARE_ABOVE
 *    others, preferring one that splits no country. Largest countries first.
 * 6. Anchor. The cell of the country's largest piece nearest that piece's centroid.
 *
 * "Can spare a cell" (steps 3 and 4): the cell is sea, or it isn't forced, taking it doesn't
 * split its country, and that country keeps more than SPARE_ABOVE others. In step 3 a country
 * with no cell at all may also take one from a smaller neighbour that would still have as many
 * cells as its land adds up to (rounded, and never none): Serbia, which the majority gives
 * three cells for land worth two, gives Kosovo the cell Kosovo is in. A speck that covers no
 * real share of any cell (step 5) never takes a small neighbour's. A foothold is between the
 * two: on the default grid the majority gives Israel both cells Palestine lies in, for land
 * worth half a cell, and step 5 could only put Palestine on one of Egypt's. So Palestine takes
 * the one it covers most and Israel keeps the other. For a foothold the neighbour must still
 * hold its land's worth of cells with nothing rounded in its favour: Honduras, with two cells
 * on the coarse grid for land worth barely more than one, keeps the one El Salvador is in.
 *
 * Before any of that, REDRAWN moves land the source file draws as part of the country holding
 * it to the country it belongs to: the Golan Heights, from Israel's shape to Syria's.
 *
 * Names are Natural Earth's own (public domain), spelled out where it abbreviates (NAMES).
 * `world-countries` only helps decide: which alpha-2 code an alpha-3 code is, which countries
 * are independent, and roughly where and how large each is. None of its text is copied.
 *
 * Every step runs in a fixed order, so the output is the same, byte for byte, on every run.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';
import countries from 'world-countries';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { GridCountry, PixelGrid } from '../src/lib/types.ts';

// ---------------------------------------------------------------- decisions

/**
 * Features of the 50m file whose `a3` is not a country's ISO 3166-1 alpha-3 code in
 * `world-countries`, and what becomes of each: the alpha-2 code its land is drawn as, or null
 * to drop it. A feature missing from here with no ISO code stops the build, so a new release of
 * the data can't slip one in unseen. No code is ever invented: XK is the user-assigned code in
 * universal use for Kosovo.
 */
const FEATURE_CODES: Record<string, string | null> = {
	// Kosovo: no ISO 3166-1 code; XK is the one its data is keyed by.
	XKX: 'XK',
	// Northern Cyprus: recognised only by Turkey. Its people's data is named as Cyprus.
	CYN: 'CY',
	// Somaliland: unrecognised; its data is named as Somalia.
	SOL: 'SO',
	// Siachen Glacier: held by India since 1984, claimed by Pakistan. Folded into India, which
	// administers it, so the Karakoram has no hole in it.
	KAS: 'IN',
	// Ashmore and Cartier Islands: uninhabited reefs that ISO 3166 counts as part of Australia.
	ATC: 'AU',
	// Indian Ocean Territories: Christmas Island (CX) and the Cocos Islands (CC), about 150 km²
	// together, a hundredth of the smallest cell. Neither is required and neither could win a
	// cell, so the feature is dropped rather than split between the two codes.
	IOA: null,
	// Antarctica: south of every grid's southern edge.
	ATA: null
};

/**
 * Land the 50m file draws as part of the country that holds it, drawn here as the country it
 * belongs to. `within` is a convex outline, longitude then latitude, anticlockwise: whatever of
 * `from`'s shapes lies inside it is cut out of them and becomes a shape of `to`'s.
 */
const REDRAWN: { from: string; to: string; within: [number, number][] }[] = [
	{
		// The Golan Heights: Syrian territory, held by Israel since 1967 and annexed in 1981,
		// which the UN Security Council declared void (resolution 497). Natural Earth draws who
		// holds a place, so the file has them inside Israel. The first six points follow the 1949
		// armistice line to about a kilometre: east of Dan and of the Hula valley, down the
		// Jordan to the Sea of Galilee, along its eastern shore and on to the Yarmouk. The other
		// sides lie well clear of Israel's shape.
		from: 'IL',
		to: 'SY',
		within: [
			[35.7, 33.45],
			[35.672, 33.3],
			[35.63, 33.01],
			[35.63, 32.89],
			[35.645, 32.7],
			[35.66, 32.6],
			[36.2, 32.6],
			[36.2, 33.45]
		]
	}
];

/** Territories that must have a cell besides every country `world-countries` calls independent. */
const ALSO_REQUIRED = ['XK', 'TW', 'PS', 'HK', 'MO', 'PR', 'GL'];

/**
 * Names the map uses in place of Natural Earth's: its abbreviations spelled out, a few names
 * brought up to date, and countries the 50m file has no shape for. Every other name is the
 * source file's own.
 */
const NAMES: Record<string, string> = {
	AG: 'Antigua and Barbuda',
	AX: 'Åland Islands',
	BA: 'Bosnia and Herzegovina',
	BL: 'Saint Barthélemy',
	CD: 'DR Congo',
	CF: 'Central African Republic',
	CG: 'Republic of the Congo',
	CK: 'Cook Islands',
	DO: 'Dominican Republic',
	EH: 'Western Sahara',
	FK: 'Falkland Islands',
	FO: 'Faroe Islands',
	GQ: 'Equatorial Guinea',
	GS: 'South Georgia and the South Sandwich Islands',
	HM: 'Heard Island and McDonald Islands',
	IO: 'British Indian Ocean Territory',
	KN: 'Saint Kitts and Nevis',
	KY: 'Cayman Islands',
	MF: 'Saint Martin',
	MH: 'Marshall Islands',
	MP: 'Northern Mariana Islands',
	PF: 'French Polynesia',
	PM: 'Saint Pierre and Miquelon',
	PN: 'Pitcairn Islands',
	SB: 'Solomon Islands',
	SS: 'South Sudan',
	ST: 'São Tomé and Príncipe',
	SZ: 'Eswatini',
	TC: 'Turks and Caicos Islands',
	TF: 'French Southern and Antarctic Lands',
	TR: 'Türkiye',
	US: 'United States',
	VA: 'Vatican City',
	VC: 'Saint Vincent and the Grenadines',
	VG: 'British Virgin Islands',
	VI: 'U.S. Virgin Islands',
	WF: 'Wallis and Futuna',
	XK: 'Kosovo'
};

/** The share of a cell land must cover for the cell to be land. */
const LAND_SHARE = 0.45;

/**
 * A cell with less land is still land when its land reaches this share, unless it is part of a
 * narrow sea: land on two opposite sides (each neighbour at least COAST_SHARE land) and water
 * running through the cell between them, from one of its other sides to the other (the Red
 * Sea, the Adriatic, the Irish Sea).
 */
const COAST_SHARE = 0.25;

/**
 * The least share of a cell a country must cover to take it in the rescue. Below it the country
 * is a speck in that cell rather than a strip of it, and is left to be forced.
 */
const RESCUE_SHARE = 0.2;

/**
 * The least share of a cell that is a foothold in it and not a speck: enough for a country with
 * no cell to take the cell it covers most from a small neighbour holding more than its land.
 */
const FOOTHOLD_SHARE = 0.05;

/**
 * The least land a sea cell must have to be part of a bridge. Low, since a bridge is only made
 * where the land is shown to run through.
 */
const BRIDGE_SHARE = 0.03;

/**
 * A country keeping more than this many cells can always give one up. A smaller one gives up
 * only what it holds beyond its land's worth, and only to a country that has no cell.
 */
const SPARE_ABOVE = 4;

// ---------------------------------------------------------------- the grids

export interface GridSpec {
	/** The file's name in src/lib/grids, without `.ts`. */
	name: string;
	step: number;
	cols: number;
	rows: number;
	west: number;
	north: number;
	/** Lines of latitude measured per row of cells, and samples kept per cell along each. */
	sub: number;
	/** Said in the file's header. */
	note: string;
}

export const SPECS: GridSpec[] = [
	{
		name: 'world-coarse',
		step: 3,
		cols: 120,
		rows: 47,
		west: -170,
		north: 84,
		sub: 12,
		note: '3° cells: small, for a thumbnail or a sidebar.'
	},
	{
		name: 'world',
		step: 2,
		cols: 180,
		rows: 70,
		west: -170,
		north: 84,
		sub: 12,
		note: '2° cells: the default.'
	},
	{
		name: 'world-fine',
		step: 1,
		cols: 360,
		rows: 140,
		west: -170,
		north: 84,
		sub: 8,
		note: '1° cells: detailed, for a map drawn large.'
	},
	{
		name: 'world-finer',
		step: 0.5,
		cols: 720,
		rows: 280,
		west: -170,
		north: 84,
		sub: 6,
		note: '0.5° cells: for a region drawn large with `bounds`, or to zoom into.'
	},
	{
		name: 'world-finest',
		step: 0.25,
		cols: 1440,
		rows: 560,
		west: -170,
		north: 84,
		sub: 4,
		note: '0.25° cells: the most detail there is, for the deepest zoom level.'
	}
];

// ---------------------------------------------------------------- the data

/** One polygon of the source file, ready to measure. */
export interface Polygon {
	code: string;
	/** Exterior ring first, then holes, each `x0, y0, x1, y1, …`, closed, longitudes unwrapped. */
	rings: Float64Array[];
	/** The exterior ring's planar area (square degrees) and centroid. */
	area: number;
	x: number;
	y: number;
	/** Polygons sharing a border (of any country) share a landmass; an island has its own. */
	landmass: number;
}

interface CountryInfo {
	/** Empty when neither NAMES nor the source file names the code: the build stops if it's drawn. */
	name: string;
	required: boolean;
	/** Latitude, longitude: where `world-countries` puts the country. */
	latlng: [number, number] | null;
	/** Square kilometres. */
	area: number;
}

type FeatureProps = { name: string; a3: string };

const require = createRequire(import.meta.url);

function readJson(id: string): unknown {
	return JSON.parse(readFileSync(require.resolve(id), 'utf8'));
}

/** Natural Earth's name for each alpha-2 code that has a feature of its own in the 50m file. */
function sourceNames(): Map<string, string> {
	const topology = readJson('visionscarto-world-atlas/world/50m.json') as Topology<{
		countries: GeometryCollection<FeatureProps>;
	}>;
	const byA3 = new Map(countries.map((c) => [c.cca3, c.cca2]));
	const names = new Map<string, string>();
	for (const f of feature(topology, topology.objects.countries).features) {
		const code = byA3.get(f.properties.a3);
		if (code) names.set(code, f.properties.name);
	}
	return names;
}

/** What the map knows of each code: its name and whether it must have a cell. */
export function countryInfo(): Map<string, CountryInfo> {
	const info = new Map<string, CountryInfo>();
	const natural = sourceNames();
	for (const c of countries) {
		info.set(c.cca2, {
			name: NAMES[c.cca2] ?? natural.get(c.cca2) ?? '',
			required: c.independent === true || ALSO_REQUIRED.includes(c.cca2),
			latlng: c.latlng.length === 2 ? [c.latlng[0], c.latlng[1]] : null,
			area: c.area
		});
	}
	return info;
}

/**
 * Unwraps a ring's longitudes so that it never jumps by more than 180°, then shifts it by 360°
 * if it reaches west of 180°W, so that a ring crossing the antimeridian (Chukotka, Fiji) stays
 * in one piece and every ring lies between 180°W and 540°E.
 */
function flatRing(ring: number[][]): Float64Array {
	const out = new Float64Array(ring.length * 2);
	let prev = ring[0][0];
	let min = Infinity;
	for (let i = 0; i < ring.length; i++) {
		let x = ring[i][0];
		while (x - prev > 180) x -= 360;
		while (x - prev < -180) x += 360;
		out[i * 2] = x;
		out[i * 2 + 1] = ring[i][1];
		prev = x;
		if (x < min) min = x;
	}
	if (min < -180) for (let i = 0; i < out.length; i += 2) out[i] += 360;
	return out;
}

function areaAndCentroid(ring: Float64Array): { area: number; x: number; y: number } {
	let a = 0;
	let cx = 0;
	let cy = 0;
	for (let i = 0; i + 3 < ring.length; i += 2) {
		const f = ring[i] * ring[i + 3] - ring[i + 2] * ring[i + 1];
		a += f;
		cx += (ring[i] + ring[i + 2]) * f;
		cy += (ring[i + 1] + ring[i + 3]) * f;
	}
	if (a === 0) return { area: 0, x: ring[0], y: ring[1] };
	return { area: Math.abs(a / 2), x: cx / (3 * a), y: cy / (3 * a) };
}

/**
 * The part of a closed ring inside a convex outline (anticlockwise), as a closed ring, or null
 * when there is none: Sutherland and Hodgman's clipping, one side of the outline at a time.
 */
function clipToConvex(ring: Float64Array, outline: [number, number][]): Float64Array | null {
	let points: [number, number][] = [];
	for (let i = 0; i + 3 < ring.length; i += 2) points.push([ring[i], ring[i + 1]]);
	outline.forEach((a, k) => {
		const b = outline[(k + 1) % outline.length];
		/** Positive to the left of the side from `a` to `b`, which is inside. */
		const side = (p: [number, number]) =>
			(b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
		const kept: [number, number][] = [];
		points.forEach((cur, i) => {
			const prev = points[(i + points.length - 1) % points.length];
			const sp = side(prev);
			const sc = side(cur);
			if (sp >= 0 !== sc >= 0) {
				const t = sp / (sp - sc);
				kept.push([prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]);
			}
			if (sc >= 0) kept.push(cur);
		});
		points = kept;
	});
	if (points.length < 3) return null;
	const out = new Float64Array((points.length + 1) * 2);
	[...points, points[0]].forEach(([x, y], i) => {
		out[i * 2] = x;
		out[i * 2 + 1] = y;
	});
	return areaAndCentroid(out).area > 0 ? out : null;
}

/**
 * The source file's polygons, each with the alpha-2 code it is drawn as, in the file's order,
 * then the pieces REDRAWN cuts out of them.
 */
export function loadSources(): Polygon[] {
	const topology = readJson('visionscarto-world-atlas/world/50m.json') as Topology<{
		countries: GeometryCollection<FeatureProps>;
	}>;
	const byA3 = new Map(countries.map((c) => [c.cca3, c.cca2]));
	const geometries = topology.objects.countries.geometries;
	const features = feature(topology, topology.objects.countries).features;
	const polygons: Polygon[] = [];
	const arcsOf: number[][] = [];
	features.forEach((f, k) => {
		const a3 = f.properties.a3;
		const code = a3 in FEATURE_CODES ? FEATURE_CODES[a3] : byA3.get(a3);
		if (code === undefined) {
			throw new Error(`${a3} (${f.properties.name}) has no ISO code: decide in FEATURE_CODES`);
		}
		if (code === null) return;
		const g = f.geometry;
		const t = geometries[k];
		const coords =
			g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
		const arcs = t.type === 'Polygon' ? [t.arcs] : t.type === 'MultiPolygon' ? t.arcs : [];
		coords.forEach((polygon, p) => {
			const rings = polygon.map(flatRing);
			polygons.push({ code, rings, ...areaAndCentroid(rings[0]), landmass: -1 });
			arcsOf.push(arcs[p].flat().map((a) => (a < 0 ? ~a : a)));
		});
	});

	// Redrawn land leaves the shape that has it, as a hole, and becomes a shape of its own, on
	// the same landmass.
	for (const { from, to, within } of REDRAWN) {
		const sources = polygons.length;
		for (let p = 0; p < sources; p++) {
			const polygon = polygons[p];
			if (polygon.code !== from) continue;
			const piece = clipToConvex(polygon.rings[0], within);
			if (!piece) continue;
			if (polygon.rings.length > 1) throw new Error(`${from} has holes: cut them out of ${to} too`);
			polygon.rings.push(piece);
			polygons.push({ code: to, rings: [piece], ...areaAndCentroid(piece), landmass: -1 });
			arcsOf.push(arcsOf[p]);
		}
	}

	// Polygons that share an arc share a border, so they are one landmass.
	const parent = polygons.map((_, i) => i);
	const root = (i: number): number => {
		while (parent[i] !== i) i = parent[i] = parent[parent[i]];
		return i;
	};
	const firstUser = new Map<number, number>();
	arcsOf.forEach((arcs, p) => {
		for (const a of arcs) {
			const q = firstUser.get(a);
			if (q === undefined) firstUser.set(a, p);
			else parent[root(p)] = root(q);
		}
	});
	polygons.forEach((polygon, i) => (polygon.landmass = root(i)));
	return polygons;
}

// ---------------------------------------------------------------- 1. coverage

interface Coverage {
	/** Every code with land on the grid or that must have a cell, sorted. */
	codes: string[];
	/** Per cell (`row * cols + col`): code index to the share of the cell it covers. */
	cells: (Map<number, number> | undefined)[];
	/**
	 * `sub × sub` samples per cell, row by row across the whole grid (`cols * sub` wide): the
	 * index of the polygon at that point, plus one, or 0 for sea.
	 */
	samples: Int32Array;
	/** Per polygon: its code's index. */
	polygonCode: Int32Array;
}

export function measure(spec: GridSpec, polygons: Polygon[], extra: string[] = []): Coverage {
	const { step, cols, rows, west, north, sub } = spec;
	const codes = [...new Set([...polygons.map((p) => p.code), ...extra])].sort();
	const codeIndex = new Map(codes.map((c, i) => [c, i]));
	const polygonCode = Int32Array.from(polygons, (p) => codeIndex.get(p.code) as number);

	// Every edge, bucketed by the rows of cells it reaches.
	const edgePolygon: number[] = [];
	const edgeXY: number[] = [];
	const buckets: number[][] = Array.from({ length: rows }, () => []);
	polygons.forEach((polygon, p) => {
		for (const ring of polygon.rings) {
			for (let i = 0; i + 3 < ring.length; i += 2) {
				const y0 = ring[i + 1];
				const y1 = ring[i + 3];
				if (y0 === y1) continue;
				const top = Math.floor((north - Math.max(y0, y1)) / step);
				const bottom = Math.floor((north - Math.min(y0, y1)) / step);
				if (bottom < 0 || top >= rows) continue;
				const e = edgePolygon.length;
				edgePolygon.push(p);
				edgeXY.push(ring[i], y0, ring[i + 2], y1);
				for (let r = Math.max(top, 0); r <= Math.min(bottom, rows - 1); r++) buckets[r].push(e);
			}
		}
	});

	const width = cols * sub;
	const samples = new Int32Array(rows * sub * width);
	const cells = new Array<Map<number, number> | undefined>(cols * rows);
	const crossings: number[][] = polygons.map(() => []);
	for (let r = 0; r < rows; r++) {
		const rowShare = new Map<number, Float64Array>();
		for (let k = 0; k < sub; k++) {
			const y = north - (r + (k + 0.5) / sub) * step;
			const touched = new Set<number>();
			for (const e of buckets[r]) {
				const y0 = edgeXY[e * 4 + 1];
				const y1 = edgeXY[e * 4 + 3];
				if (y0 > y === y1 > y) continue;
				const x0 = edgeXY[e * 4];
				const x1 = edgeXY[e * 4 + 2];
				const p = edgePolygon[e];
				crossings[p].push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
				touched.add(p);
			}
			const line = (r * sub + k) * width;
			for (const p of [...touched].sort((a, b) => a - b)) {
				const xs = crossings[p].sort((a, b) => a - b);
				const ci = polygonCode[p];
				let share = rowShare.get(ci);
				if (!share) rowShare.set(ci, (share = new Float64Array(cols)));
				for (let i = 0; i + 1 < xs.length; i += 2) {
					const ua = (xs[i] - west) / step;
					const ub = (xs[i + 1] - west) / step;
					addSpan(share, cols, ua, ub, 1 / sub);
					fillSpan(samples, line, width, ua * sub, ub * sub, p + 1);
				}
				crossings[p] = [];
			}
		}
		for (const ci of [...rowShare.keys()].sort((a, b) => a - b)) {
			const share = rowShare.get(ci) as Float64Array;
			for (let c = 0; c < cols; c++) {
				if (share[c] <= 1e-9) continue;
				const i = r * cols + c;
				let cell = cells[i];
				if (!cell) cells[i] = cell = new Map();
				cell.set(ci, Math.min(share[c], 1));
			}
		}
	}
	return { codes, cells, samples, polygonCode };
}

/** Adds the stretch from column `ua` to `ub` (fractional, unwrapped) to a row's shares. */
function addSpan(share: Float64Array, cols: number, ua: number, ub: number, weight: number) {
	for (const shift of [-cols, 0, cols]) {
		const lo = Math.max(ua + shift, 0);
		const hi = Math.min(ub + shift, cols);
		for (let c = Math.floor(lo); c < hi; c++) {
			share[c] += (Math.min(hi, c + 1) - Math.max(lo, c)) * weight;
		}
	}
}

/** Marks the samples whose middle lies between `ua` and `ub` (in samples, unwrapped). */
function fillSpan(
	samples: Int32Array,
	line: number,
	width: number,
	ua: number,
	ub: number,
	v: number
) {
	for (const shift of [-width, 0, width]) {
		const lo = Math.max(ua + shift, 0);
		const hi = Math.min(ub + shift, width);
		for (let j = Math.ceil(lo - 0.5); j + 0.5 < hi; j++) samples[line + j] = v;
	}
}

// ---------------------------------------------------------------- 2–5. who owns a cell

/** Everything the steps share while they decide the owners. */
interface Board {
	spec: GridSpec;
	cover: Coverage;
	polygons: Polygon[];
	/** Per cell: code index, or -1 for sea. */
	owner: Int32Array;
	/** Per code: cells owned. */
	count: Int32Array;
	/** Per code: the cells its land adds up to. */
	area: Float64Array;
	/** Cells no later step may take. */
	locked: Uint8Array;
	forced: Set<number>;
}

function landOf(cell: Map<number, number> | undefined): number {
	let land = 0;
	if (cell) for (const v of cell.values()) land += v;
	return land;
}

/** The code covering most of a cell, the first in order on a tie; -1 for none. */
function largest(cell: Map<number, number> | undefined): number {
	let best = -1;
	let bestShare = 0;
	if (cell) {
		for (const [ci, v] of cell) {
			if (v > bestShare || (v === bestShare && ci < best)) {
				best = ci;
				bestShare = v;
			}
		}
	}
	return best;
}

function setOwner(b: Board, cell: number, ci: number) {
	const old = b.owner[cell];
	if (old >= 0) b.count[old]--;
	b.owner[cell] = ci;
	if (ci >= 0) b.count[ci]++;
}

/** A cell's four neighbours. The grid's left and right edges don't meet. */
function neighbours(spec: GridSpec, i: number): number[] {
	const { cols, rows } = spec;
	const r = Math.floor(i / cols);
	const c = i % cols;
	const out: number[] = [];
	if (r > 0) out.push(i - cols);
	if (c > 0) out.push(i - 1);
	if (c < cols - 1) out.push(i + 1);
	if (r < rows - 1) out.push(i + cols);
	return out;
}

/** True when taking `cell` from its country would split one of the country's pieces. */
function wouldCut(b: Board, cell: number): boolean {
	const d = b.owner[cell];
	const ns = neighbours(b.spec, cell).filter((n) => b.owner[n] === d);
	if (ns.length < 2) return false;
	const seen = new Set([cell, ns[0]]);
	const stack = [ns[0]];
	let left = ns.length - 1;
	while (stack.length && left > 0) {
		const i = stack.pop() as number;
		for (const n of neighbours(b.spec, i)) {
			if (b.owner[n] !== d || seen.has(n)) continue;
			seen.add(n);
			stack.push(n);
			if (ns.includes(n)) left--;
		}
	}
	return left > 0;
}

/**
 * True when the cell is sea, or its country can give it up (see the top of the file). `surplus`
 * also lets a small country give up what it holds beyond its land's worth.
 */
function canSpare(b: Board, cell: number, surplus = false): boolean {
	const d = b.owner[cell];
	if (d < 0) return true;
	if (b.locked[cell]) return false;
	const keeps = b.count[d] - 1;
	const enough = surplus && keeps >= Math.max(1, Math.round(b.area[d]));
	return (keeps >= SPARE_ABOVE || enough) && !wouldCut(b, cell);
}

/** Step 2: see the top of the file. */
function majority(b: Board) {
	const { cols, rows } = b.spec;
	const land = b.cover.cells.map(landOf);
	const landish = (r: number, c: number) =>
		r >= 0 && r < rows && c >= 0 && c < cols && land[r * cols + c] >= COAST_SHARE;
	land.forEach((share, i) => {
		if (share < COAST_SHARE) return;
		const r = Math.floor(i / cols);
		const c = i % cols;
		const narrowSea =
			(landish(r - 1, c) && landish(r + 1, c) && waterCrosses(b, i, 'w', 'e')) ||
			(landish(r, c - 1) && landish(r, c + 1) && waterCrosses(b, i, 'n', 's'));
		if (share >= LAND_SHARE || !narrowSea) setOwner(b, i, largest(b.cover.cells[i]));
	});
}

/** A side of a cell. */
type Side = 'n' | 's' | 'w' | 'e';

/** True when, among the samples, sea runs through `cell` from side `a` to side `z`. */
function waterCrosses(b: Board, cell: number, a: Side, z: Side): boolean {
	const { cols, sub } = b.spec;
	const width = cols * sub;
	const r0 = Math.floor(cell / cols) * sub;
	const c0 = (cell % cols) * sub;
	const wet = (k: number) =>
		b.cover.samples[(r0 + Math.floor(k / sub)) * width + c0 + (k % sub)] === 0;
	const side = (s: Side) =>
		Array.from({ length: sub }, (_, k) =>
			s === 'n' ? k : s === 's' ? (sub - 1) * sub + k : s === 'w' ? k * sub : k * sub + sub - 1
		).filter(wet);
	const goal = new Set(side(z));
	const seen = new Uint8Array(sub * sub);
	const stack = side(a);
	for (const k of stack) seen[k] = 1;
	while (stack.length) {
		const k = stack.pop() as number;
		if (goal.has(k)) return true;
		const r = Math.floor(k / sub);
		const c = k % sub;
		for (const n of [
			r > 0 ? k - sub : -1,
			r < sub - 1 ? k + sub : -1,
			c > 0 ? k - 1 : -1,
			c < sub - 1 ? k + 1 : -1
		]) {
			if (n < 0 || seen[n] || !wet(n)) continue;
			seen[n] = 1;
			stack.push(n);
		}
	}
	return false;
}

/** Step 3: see the top of the file. */
function rescue(b: Board) {
	const { cells } = b.cover;
	const best: [number, number][][] = b.cover.codes.map(() => []);
	/** Per code: the cell it covers most, and that share. */
	const home: ([number, number] | null)[] = b.cover.codes.map(() => null);
	cells.forEach((cell, i) => {
		if (!cell) return;
		for (const [ci, v] of cell) {
			if (v >= RESCUE_SHARE) best[ci].push([i, v]);
			const most = home[ci];
			if (!most || v > most[1]) home[ci] = [i, v];
		}
	});
	const order = b.cover.codes.map((_, ci) => ci).sort((x, y) => b.area[x] - b.area[y] || x - y);
	for (const ci of order) {
		const candidates = best[ci].sort((x, y) => y[1] - x[1] || x[0] - y[0]);
		let quota = Math.round(b.area[ci]);
		if (b.count[ci] === 0 && candidates.length) quota = Math.max(quota, 1);
		for (const [cell] of candidates) {
			if (b.count[ci] >= quota) break;
			if (b.owner[cell] === ci || !canSpare(b, cell, b.count[ci] === 0)) continue;
			setOwner(b, cell, ci);
		}
	}
	// Footholds come after every strip has been settled, so none goes before a stronger claim.
	for (const ci of order) {
		const most = home[ci];
		if (b.count[ci] > 0 || !most || most[1] < FOOTHOLD_SHARE) continue;
		if (holdsBeyondItsLand(b, most[0])) setOwner(b, most[0], ci);
	}
}

/**
 * True when the cell belongs to a country too small for step 5 to ask (it keeps no more than
 * SPARE_ABOVE others) that would still hold its land's worth of cells without this one, not
 * rounded in its favour, and wouldn't be split.
 */
function holdsBeyondItsLand(b: Board, cell: number): boolean {
	const d = b.owner[cell];
	if (d < 0 || b.locked[cell]) return false;
	const keeps = b.count[d] - 1;
	return keeps >= 1 && keeps < SPARE_ABOVE && keeps >= b.area[d] && !wouldCut(b, cell);
}

/**
 * True when one unbroken stretch of land runs, among the samples, from cell `from` through the
 * cells of `via` (and only them) into cell `to`. `key` says which polygons count as one stretch:
 * samples join only when their keys are equal, and a key below 0 is not land for this purpose.
 */
function landPath(
	b: Board,
	from: number,
	via: number[],
	to: number,
	key: (polygon: number) => number
): boolean {
	const { cols, rows, sub } = b.spec;
	const width = cols * sub;
	const height = rows * sub;
	const { samples } = b.cover;
	const cellOf = (s: number) => Math.floor(s / width / sub) * cols + Math.floor((s % width) / sub);
	const keyAt = (s: number) => (samples[s] === 0 ? -1 : key(samples[s] - 1));
	const around = (s: number) => {
		const R = Math.floor(s / width);
		const C = s % width;
		const out: number[] = [];
		if (R > 0) out.push(s - width);
		if (R < height - 1) out.push(s + width);
		if (C > 0) out.push(s - 1);
		if (C < width - 1) out.push(s + 1);
		return out;
	};
	const inside = new Set(via);
	const seen = new Set<number>();
	const stack: number[] = [];
	for (const cell of via) {
		const R0 = Math.floor(cell / cols) * sub;
		const C0 = (cell % cols) * sub;
		for (let R = R0; R < R0 + sub; R++) {
			for (let C = C0; C < C0 + sub; C++) {
				const s = R * width + C;
				const k = keyAt(s);
				if (k >= 0 && around(s).some((n) => cellOf(n) === from && keyAt(n) === k)) {
					seen.add(s);
					stack.push(s);
				}
			}
		}
	}
	while (stack.length) {
		const s = stack.pop() as number;
		const k = keyAt(s);
		for (const n of around(s)) {
			if (keyAt(n) !== k) continue;
			const cell = cellOf(n);
			if (cell === to) return true;
			if (inside.has(cell) && !seen.has(n)) {
				seen.add(n);
				stack.push(n);
			}
		}
	}
	return false;
}

/**
 * Stretches of up to three connected cells that pass `candidate` and would join two cells that
 * pass `owned` but are `apart`, with the pair they would join. Single cells come first, then
 * pairs, then threes, each in cell order.
 */
function gaps(
	b: Board,
	candidate: (cell: number) => boolean,
	owned: (cell: number) => boolean,
	apart: (x: number, y: number) => boolean
): { via: number[]; from: number; to: number }[] {
	const { spec } = b;
	const out: { via: number[]; from: number; to: number }[] = [];
	const ok = new Set([...b.owner.keys()].filter(candidate));
	let regions = [...ok].map((x) => [x]);
	for (let size = 1; size <= 3; size++) {
		for (const via of regions) {
			const ends = [...new Set(via.flatMap((v) => neighbours(spec, v)))]
				.filter((n) => !via.includes(n) && owned(n))
				.sort((p, q) => p - q);
			for (let i = 0; i < ends.length; i++) {
				for (let j = i + 1; j < ends.length; j++) {
					if (apart(ends[i], ends[j])) out.push({ via, from: ends[i], to: ends[j] });
				}
			}
		}
		// Every connected set one cell larger, each once, in order.
		const larger = new Map<string, number[]>();
		for (const via of regions) {
			for (const v of via) {
				for (const n of neighbours(spec, v)) {
					if (!ok.has(n) || via.includes(n)) continue;
					const next = [...via, n].sort((p, q) => p - q);
					larger.set(next.join(), next);
				}
			}
		}
		regions = [...larger.values()].sort((p, q) => {
			for (let k = 0; k < p.length; k++) if (p[k] !== q[k]) return p[k] - q[k];
			return 0;
		});
	}
	return out;
}

/**
 * Sea that land really runs through, joining pieces of the map that are otherwise apart
 * (Panama to Colombia), becomes land: one cell, or up to three where the land weaves between
 * cells.
 */
function bridgeLand(b: Board) {
	const { spec, owner, polygons } = b;
	const parent = Int32Array.from(owner, (_, i) => i);
	const root = (i: number): number => {
		while (parent[i] !== i) i = parent[i] = parent[parent[i]];
		return i;
	};
	const join = (i: number) => {
		for (const n of neighbours(spec, i)) if (owner[n] >= 0) parent[root(n)] = root(i);
	};
	owner.forEach((o, i) => o >= 0 && join(i));
	const land = b.cover.cells.map(landOf);
	for (let changed = true; changed;) {
		changed = false;
		const found = gaps(
			b,
			(i) => owner[i] < 0 && land[i] >= BRIDGE_SHARE,
			(i) => owner[i] >= 0,
			(x, y) => root(x) !== root(y)
		);
		for (const { via, from, to } of found) {
			if (root(from) === root(to) || via.some((v) => owner[v] >= 0)) continue;
			if (!landPath(b, from, via, to, (p) => polygons[p].landmass)) continue;
			for (const v of via) {
				setOwner(b, v, largest(b.cover.cells[v]));
				join(v);
			}
			changed = true;
		}
	}
}

/**
 * A country split where its own land is unbroken takes the cells, up to three, that rejoin it
 * (Chile, where Argentina won a cell of its strip), when they can be spared: first only from
 * the sea, for every country, then from its neighbours too, so that one country doesn't take
 * from another a cell that the other needed to rejoin itself.
 */
function rejoin(b: Board, seaOnly: boolean) {
	const { spec, owner, cover } = b;
	for (let ci = 0; ci < cover.codes.length; ci++) {
		for (let round = 0; round < 50 && b.count[ci] > 1; round++) {
			const pieceOf = new Int32Array(owner.length).fill(-1);
			const ps = pieces(spec, cellsOf(b, ci));
			if (ps.length < 2) break;
			ps.forEach((piece, k) => piece.forEach((i) => (pieceOf[i] = k)));
			const found = gaps(
				b,
				(i) => (seaOnly ? owner[i] < 0 : owner[i] !== ci) && (cover.cells[i]?.get(ci) ?? 0) > 0,
				(i) => owner[i] === ci,
				(x, y) => pieceOf[x] !== pieceOf[y]
			);
			let took = false;
			for (const { via, from, to } of found) {
				if (!landPath(b, from, via, to, (p) => (cover.polygonCode[p] === ci ? 0 : -1))) continue;
				const before = via.map((v) => owner[v]);
				let spared = true;
				for (const v of via) {
					if (!canSpare(b, v)) {
						spared = false;
						break;
					}
					setOwner(b, v, ci);
				}
				if (spared) {
					took = true;
					break;
				}
				via.forEach((v, k) => setOwner(b, v, before[k]));
			}
			if (!took) break;
		}
	}
}

function cellsOf(b: Board, ci: number): number[] {
	const out: number[] = [];
	b.owner.forEach((o, i) => o === ci && out.push(i));
	return out;
}

/**
 * Where a country to be forced is: the centroid of its polygon nearest to where
 * `world-countries` puts it (so Kiribati is in the Gilberts, not the Line Islands), or of its
 * largest polygon when that is unknown.
 */
function centreOf(b: Board, code: string, info: CountryInfo | undefined): [number, number] {
	const own = b.polygons.filter((p) => p.code === code);
	const ll = info?.latlng;
	if (!own.length) {
		if (!ll) throw new Error(`nowhere to put ${code}`);
		return [ll[1], ll[0]];
	}
	const far = (p: Polygon) => {
		if (!ll) return -p.area;
		const dx = Math.abs(((((p.x - ll[1]) % 360) + 540) % 360) - 180);
		return dx * dx + (p.y - ll[0]) ** 2;
	};
	const near = own.reduce((p, q) => (far(q) < far(p) ? q : p));
	return [near.x, near.y];
}

/**
 * Gives each required country still without a cell exactly one, largest first: the cell whose
 * middle is nearest the country's centre, among those that are sea or whose country keeps more
 * than SPARE_ABOVE others and isn't forced itself, preferring (within two cells more) one that
 * splits no country. Distances are from the centre itself, not from the cell it falls in: a
 * country at the foot of its cell is nearer the cell below than the one above. Countries whose
 * own cell is free are placed before any that has to move.
 */
function force(b: Board, info: Map<string, CountryInfo>) {
	const { spec, cover } = b;
	const missing = cover.codes
		.map((code, ci) => ({ code, ci, info: info.get(code) }))
		.filter((c) => c.info?.required && b.count[c.ci] === 0)
		.sort((x, y) => (y.info?.area ?? 0) - (x.info?.area ?? 0) || (x.code < y.code ? -1 : 1));
	const eligible = (i: number) => {
		const d = b.owner[i];
		return d < 0 || (!b.locked[i] && !b.forced.has(d) && b.count[d] > SPARE_ABOVE);
	};
	const take = (cell: number, ci: number) => {
		setOwner(b, cell, ci);
		b.locked[cell] = 1;
		b.forced.add(ci);
	};
	/** Every cell, nearest the country's centre first, with its squared distance in cells. */
	const ranked = (code: string, about: CountryInfo | undefined) => {
		const [lon, lat] = centreOf(b, code, about);
		const x = ((((lon - spec.west) % 360) + 360) % 360) / spec.step;
		const y = (spec.north - lat) / spec.step;
		const cells: [number, number][] = [];
		for (let r = 0; r < spec.rows; r++) {
			for (let c = 0; c < spec.cols; c++) {
				const across = Math.abs(c + 0.5 - x);
				const dx = Math.min(across, spec.cols - across);
				cells.push([r * spec.cols + c, dx ** 2 + (r + 0.5 - y) ** 2]);
			}
		}
		return cells.sort((p, q) => p[1] - q[1] || p[0] - q[0]);
	};

	// First each country whose own cell is free takes it, so that one pushed out of its place
	// (Lebanon) can't land in another's (Cyprus).
	const displaced: { code: string; ci: number; cells: [number, number][] }[] = [];
	for (const { code, ci, info: about } of missing) {
		const cells = ranked(code, about);
		const home = cells[0][0];
		if (eligible(home) && (b.owner[home] < 0 || !wouldCut(b, home))) take(home, ci);
		else displaced.push({ code, ci, cells });
	}
	for (const { code, ci, cells } of displaced) {
		let first: [number, number] | null = null;
		let pick: number | null = null;
		for (const [i, dist] of cells) {
			if (first && dist > (Math.sqrt(first[1]) + 2) ** 2) break;
			if (!eligible(i)) continue;
			first ??= [i, dist];
			if (b.owner[i] < 0 || !wouldCut(b, i)) {
				pick = i;
				break;
			}
		}
		const cell = pick ?? first?.[0];
		if (cell === undefined) throw new Error(`no cell for ${code}`);
		take(cell, ci);
	}
}

function assign(
	spec: GridSpec,
	cover: Coverage,
	polygons: Polygon[],
	info: Map<string, CountryInfo>
) {
	const area = new Float64Array(cover.codes.length);
	for (const cell of cover.cells) if (cell) for (const [ci, v] of cell) area[ci] += v;
	const b: Board = {
		spec,
		cover,
		polygons,
		owner: new Int32Array(spec.cols * spec.rows).fill(-1),
		count: new Int32Array(cover.codes.length),
		area,
		locked: new Uint8Array(spec.cols * spec.rows),
		forced: new Set()
	};
	majority(b);
	rescue(b);
	bridgeLand(b);
	rejoin(b, true);
	rejoin(b, false);
	force(b, info);
	return b;
}

// ---------------------------------------------------------------- 6. the grid

/** The cells of one country, split into 4-connected pieces, largest first. */
function pieces(spec: GridSpec, cells: number[]): number[][] {
	const set = new Set(cells);
	const seen = new Set<number>();
	const out: number[][] = [];
	for (const start of cells) {
		if (seen.has(start)) continue;
		const piece: number[] = [];
		const stack = [start];
		seen.add(start);
		while (stack.length) {
			const i = stack.pop() as number;
			piece.push(i);
			for (const n of neighbours(spec, i)) {
				if (set.has(n) && !seen.has(n)) {
					seen.add(n);
					stack.push(n);
				}
			}
		}
		out.push(piece.sort((a, b) => a - b));
	}
	return out.sort((a, b) => b.length - a.length || a[0] - b[0]);
}

function anchorOf(spec: GridSpec, cells: number[]): [number, number] {
	const piece = pieces(spec, cells)[0];
	let sx = 0;
	let sy = 0;
	for (const i of piece) {
		sx += i % spec.cols;
		sy += Math.floor(i / spec.cols);
	}
	const mx = sx / piece.length;
	const my = sy / piece.length;
	let best = piece[0];
	let bestD = Infinity;
	for (const i of piece) {
		const d = ((i % spec.cols) - mx) ** 2 + (Math.floor(i / spec.cols) - my) ** 2;
		if (d < bestD - 1e-9) {
			best = i;
			bestD = d;
		}
	}
	return [best % spec.cols, Math.floor(best / spec.cols)];
}

function runsOf(spec: GridSpec, cells: number[]): number[] {
	const runs: number[] = [];
	const sorted = [...cells].sort((a, b) => a - b);
	for (let k = 0; k < sorted.length;) {
		const start = sorted[k];
		let end = start;
		while (
			k + 1 < sorted.length &&
			sorted[k + 1] === end + 1 &&
			Math.floor((end + 1) / spec.cols) === Math.floor(start / spec.cols)
		) {
			end = sorted[++k];
		}
		k++;
		runs.push(Math.floor(start / spec.cols), start % spec.cols, end - start + 1);
	}
	return runs;
}

/** Builds one grid. */
export function buildGrid(spec: GridSpec, polygons = loadSources()): PixelGrid {
	const info = countryInfo();
	const required = [...info].filter(([, c]) => c.required).map(([code]) => code);
	const cover = measure(spec, polygons, required);
	const b = assign(spec, cover, polygons, info);
	const out: Record<string, GridCountry> = {};
	cover.codes.forEach((code, ci) => {
		const cells = cellsOf(b, ci);
		if (!cells.length) return;
		const name = info.get(code)?.name;
		if (!name) throw new Error(`no name for ${code}`);
		const country: GridCountry = {
			name,
			runs: runsOf(spec, cells),
			anchor: anchorOf(spec, cells)
		};
		if (b.forced.has(ci)) country.forced = true;
		out[code] = country;
	});
	return {
		cols: spec.cols,
		rows: spec.rows,
		step: spec.step,
		west: spec.west,
		north: spec.north,
		countries: out
	};
}

// ---------------------------------------------------------------- output

function quote(s: string): string {
	return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/** The grid's module, as written to src/lib/grids. */
export function gridModule(spec: GridSpec, grid: PixelGrid): string {
	const south = grid.north - grid.rows * grid.step;
	const lines = Object.keys(grid.countries)
		.sort()
		.map((code) => {
			const c = grid.countries[code];
			const forced = c.forced ? ', forced: true' : '';
			return `\t\t${code}: { name: ${quote(c.name)}, runs: [${c.runs.join(',')}], anchor: [${c.anchor.join(',')}]${forced} }`;
		});
	return [
		'// Generated by scripts/build-grid.ts: do not edit, run `npm run grids`.',
		'// Shapes and names: Natural Earth (public domain), from visionscarto-world-atlas',
		'// (BSD-3-Clause).',
		`// ${spec.note} ${grid.cols} × ${grid.rows} cells from ${-grid.west}°W, ${grid.north}°N to ${south < 0 ? `${-south}°S` : `${south}°N`}.`,
		"import type { PixelGrid } from '../types.js';",
		'',
		'// prettier-ignore',
		'const grid: PixelGrid = {',
		`\tcols: ${grid.cols}, rows: ${grid.rows}, step: ${grid.step}, west: ${grid.west}, north: ${grid.north},`,
		'\tcountries: {',
		lines.join(',\n'),
		'\t}',
		'};',
		'',
		'export default grid;',
		''
	].join('\n');
}

// ---------------------------------------------------------------- preview

/**
 * The grid as text, a character a cell, `.` for sea. Each country gets a letter of its code
 * (or the other case, or a digit) that no country near it has, so borders show.
 */
export function preview(grid: PixelGrid, legend = false): string {
	const { cols, rows } = grid;
	const owner = new Array<string | null>(cols * rows).fill(null);
	const sizes = new Map<string, number>();
	for (const [code, c] of Object.entries(grid.countries)) {
		let n = 0;
		for (let i = 0; i < c.runs.length; i += 3) {
			for (let k = 0; k < c.runs[i + 2]; k++) owner[c.runs[i] * cols + c.runs[i + 1] + k] = code;
			n += c.runs[i + 2];
		}
		sizes.set(code, n);
	}
	const near = new Map<string, Set<string>>();
	owner.forEach((a, i) => {
		if (!a) return;
		const r = Math.floor(i / cols);
		const c = i % cols;
		for (let dr = -2; dr <= 2; dr++) {
			for (let dc = -2; dc <= 2; dc++) {
				const rr = r + dr;
				const cc = c + dc;
				if (rr < 0 || rr >= rows || cc < 0 || cc >= cols) continue;
				const z = owner[rr * cols + cc];
				if (!z || z === a) continue;
				if (!near.has(a)) near.set(a, new Set());
				near.get(a)?.add(z);
			}
		}
	});
	const char = new Map<string, string>();
	const order = [...sizes.keys()].sort(
		(a, z) => (sizes.get(z) ?? 0) - (sizes.get(a) ?? 0) || (a < z ? -1 : 1)
	);
	const spare = '0123456789#@$%&*+=?!~^ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
	for (const code of order) {
		const taken = new Set([...(near.get(code) ?? [])].map((n) => char.get(n)));
		const options = [code[0], code[1], code[0].toLowerCase(), code[1].toLowerCase(), ...spare];
		char.set(code, options.find((o) => !taken.has(o)) ?? '?');
	}
	const lines: string[] = [];
	for (let r = 0; r < rows; r++) {
		let line = '';
		for (let c = 0; c < cols; c++) {
			const code = owner[r * cols + c];
			line += code ? (char.get(code) ?? '?') : '.';
		}
		lines.push(line);
	}
	if (legend) {
		const entries = [...order].sort().map((code) => {
			return `${char.get(code)}=${code}${grid.countries[code].forced ? '*' : ''}`;
		});
		lines.push('', entries.join(' '));
	}
	return lines.join('\n');
}

// ---------------------------------------------------------------- main

function main(args: string[]) {
	const polygons = loadSources();
	const at = args.indexOf('--preview');
	if (at >= 0) {
		const spec = SPECS.find((s) => s.name === args[at + 1]);
		if (!spec) throw new Error(`--preview needs one of ${SPECS.map((s) => s.name).join(', ')}`);
		console.log(preview(buildGrid(spec, polygons), args.includes('--legend')));
		return;
	}
	for (const spec of SPECS) {
		const grid = buildGrid(spec, polygons);
		const file = new URL(`../src/lib/grids/${spec.name}.ts`, import.meta.url);
		writeFileSync(file, gridModule(spec, grid));
		console.log(`${spec.name}: ${Object.keys(grid.countries).length} countries`);
	}
}

if (import.meta.main) main(process.argv.slice(2));
