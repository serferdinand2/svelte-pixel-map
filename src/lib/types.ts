/**
 * The contracts every part of the library shares: the grid a map is drawn from, the data a
 * caller passes in, and the model both renderers (the Svelte component and `renderSvg`) draw.
 */

// ---------------------------------------------------------------- the grid

/** A map rasterised to square cells, each belonging to one country. */
export interface PixelGrid {
	/** Cells across. */
	cols: number;
	/** Cells down. */
	rows: number;
	/** Degrees of longitude, and of latitude, one cell covers. */
	step: number;
	/** Longitude of the grid's left edge, in degrees. */
	west: number;
	/** Latitude of the grid's top edge, in degrees. */
	north: number;
	/**
	 * Every country with at least one cell, keyed by its ISO 3166-1 alpha-2 code in capitals
	 * (`XK` for Kosovo, which has none).
	 */
	countries: Record<string, GridCountry>;
}

export interface GridCountry {
	/** The country's short name in English. */
	name: string;
	/**
	 * The country's cells as horizontal runs, three numbers each: `row, col, length`. Rows count
	 * from the top and columns from the left, both from 0. Runs are sorted by row, then column,
	 * and no two runs of one grid overlap.
	 */
	runs: number[];
	/**
	 * The cell a label or tooltip points at, as `[col, row]`: a cell of the country's largest
	 * connected piece, near that piece's middle.
	 */
	anchor: [number, number];
	/**
	 * Set when the country is too small to win a cell by area and was given one so that it can
	 * still be seen and hovered.
	 */
	forced?: true;
}

// ---------------------------------------------------------------- the data

/** A value per country, keyed by ISO 3166-1 alpha-2 code (any case). */
export type CountryValues = Record<string, number | null | undefined>;

/** A value at a place on the map, such as a city. */
export interface MapPoint {
	/** Longitude in degrees, east positive. It wraps, so 190 is the same as -170. */
	lon: number;
	/** Latitude in degrees, north positive. */
	lat: number;
	/** Defaults to 1, so that points without a value are counted. */
	value?: number;
	/** Names the place in its tooltip: `Belgrade`. */
	label?: string;
}

/** One thing being measured: its own colour, its own values. */
export interface Series {
	/** Names the series in the tooltip and the legend. */
	label: string;
	/** The value of each country. A country left out, `null` or `NaN` has no data. */
	data?: CountryValues;
	/**
	 * Values at places, in place of `data`: each point lights up the one cell it falls in, and
	 * points in one cell are added together. See `MapOptions.precision`.
	 */
	points?: readonly MapPoint[];
	/** Any CSS colour. Left out, the series takes the next colour of the palette. */
	color?: string;
	/** The value drawn as nothing. Defaults to 0. */
	min?: number;
	/**
	 * The value drawn at full strength. Defaults to the largest value on the map: the largest
	 * country's, or with `points` the largest cell's.
	 */
	max?: number;
	/** How a value reads in the tooltip and the legend. Defaults to `toLocaleString('en')`. */
	format?: (value: number) => string;
}

/**
 * How a series' `points` are drawn: `cell` lights up only the cell each point falls in;
 * `country` adds them up by country and tints the whole country, as `data` would.
 */
export type Precision = 'cell' | 'country';

/**
 * How a value becomes a strength between 0 and 1:
 * - `linear`: in proportion to the value;
 * - `sqrt`: by its square root, which lifts small values (good for counts);
 * - `log`: by its logarithm, for values that span orders of magnitude;
 * - `quantile`: by its rank among the series' values, so each step holds as many countries.
 */
export type ScaleType = 'linear' | 'sqrt' | 'log' | 'quantile';

/** A scale of your own: returns 0 to 1 for a value between `min` and `max`. */
export type ScaleFn = (value: number, min: number, max: number) => number;

/** The shape of one cell. */
export type CellShape = 'square' | 'round';

export interface MapOptions {
	grid: PixelGrid;
	series: Series[];
	/** Defaults to `linear`. */
	scale?: ScaleType | ScaleFn;
	/**
	 * How many strengths a series is drawn in. 1 only marks the countries that have a value;
	 * 0 draws a continuous ramp. Defaults to 5.
	 */
	steps?: number;
	/** The strength of the weakest value that is drawn at all, 0 to 1. Defaults to 0.2. */
	floor?: number;
	/**
	 * Draws one territory as part of another: `{ XK: 'RS' }` gives Kosovo's cells to Serbia.
	 * Values given for the left-hand code are added to the right-hand one's.
	 */
	remap?: Record<string, string>;
	/**
	 * Draws only part of the map: `[west, south, east, north]` in degrees, the order of a
	 * GeoJSON bounding box. Cells outside are left out, and so is every country with no cell
	 * inside, its values included. The window snaps outward to whole cells and can't cross the
	 * grid's own left edge.
	 */
	bounds?: readonly [number, number, number, number];
	/** The space between two cells, as a share of a cell: 0 to 0.9. Defaults to 0.14. */
	gap?: number;
	/** Defaults to `square`. */
	shape?: CellShape;
	/** How `points` are drawn. Defaults to `cell`. */
	precision?: Precision;
	/** Draws a line wherever two countries meet. Defaults to false. */
	borders?: boolean;
}

// ---------------------------------------------------------------- the model

/** Everything a renderer needs, worked out once from the options. */
export interface MapModel {
	/** How many cells across and down are drawn: the grid's, or the window's with `bounds`. */
	cols: number;
	rows: number;
	gap: number;
	shape: CellShape;
	series: SeriesModel[];
	/** Every country drawn (after `remap` and `bounds`), in the grid's own order of codes. */
	countries: CountryModel[];
	/**
	 * Every cell that points fall in, row by row from the top left: drawn over the countries.
	 * Empty unless a series has `points` and `precision` is `cell`.
	 */
	places: PlaceModel[];
	/**
	 * The lines where two countries meet, as one SVG path in cell units; an empty string
	 * without `borders`.
	 */
	borders: string;
}

export interface SeriesModel {
	index: number;
	label: string;
	/** The colour the caller gave, or null to take the palette's. */
	color: string | null;
	/** The domain in use: `min` is drawn as nothing, `max` at full strength. */
	min: number;
	max: number;
	/** True when at least one country on the grid has a value above `min`. */
	hasData: boolean;
	/** The legend's swatches, weakest first: one per step, or five samples of a continuous ramp. */
	stops: LegendStop[];
	format: (value: number) => string;
}

export interface LegendStop {
	/** The strength the swatch is drawn at, as in `CountryModel.fill.t`. */
	t: number;
	/** The values this step covers, or null when a scale of the caller's own can't be inverted. */
	from: number | null;
	to: number | null;
}

/** A series' share in how one country is drawn. */
export interface Mark {
	/** Index into `MapModel.series`. */
	series: number;
	/** Strength, above 0 and at most 1: the share of the series' colour over the land's. */
	t: number;
}

export interface CountryModel {
	/** ISO 3166-1 alpha-2, in capitals. */
	code: string;
	name: string;
	/** The country's cells as one SVG path, in cell units (see `cellsPath`). */
	d: string;
	/** Where a tooltip points, as percentages of the map's width and height. */
	anchor: { x: number; y: number };
	/** The value of each series here, by series index; null where a series has none. */
	values: (number | null)[];
	/**
	 * The series that tints the country's cells: the one with the strongest value here, the
	 * earlier series on a tie. Null when no series has a value above its `min`.
	 */
	fill: Mark | null;
	/**
	 * The other series with a value here, strongest first, two at most. The first is drawn as
	 * strokes rising to the right (hatching), the second as strokes falling to the right, which
	 * together cross-hatch.
	 */
	hatch: Mark[];
	/** The stroke paths for `hatch[0]` and `hatch[1]`; an empty string where there is none. */
	hatchD: [string, string];
	/** The country in words: `Serbia: Active 12, Inactive 3`, or only its name without data. */
	label: string;
}

/** One cell that points fall in. It is drawn like a country of a single cell. */
export interface PlaceModel {
	/** `col:row`: unique on the map. */
	key: string;
	/** The cell, counted from the top left of what is drawn. */
	col: number;
	row: number;
	/** The country the cell belongs to, or null for a cell in the sea. */
	code: string | null;
	/**
	 * The labels of the points here, the largest first, three at most: `Belgrade, Zemun`.
	 * Without labels, the country's name, or the cell's coordinates in the sea.
	 */
	name: string;
	/** The points that fell in the cell, series by series, in the order they were given. */
	points: MapPoint[];
	/** The cell as an SVG path, in cell units. */
	d: string;
	/** Where a tooltip points, as percentages of the map's width and height. */
	anchor: { x: number; y: number };
	/** The sum of each series' points here, by series index; null where a series has none. */
	values: (number | null)[];
	/** As in `CountryModel`: the series that tints the cell, and the ones hatched over it. */
	fill: Mark | null;
	hatch: Mark[];
	hatchD: [string, string];
	/** The place in words: `Belgrade: Active 12`. */
	label: string;
}

// ---------------------------------------------------------------- the static renderer

/** `renderSvg` writes real colours into the file, so these must be hex (`#rgb` or `#rrggbb`). */
export interface RenderSvgOptions extends MapOptions {
	/** A colour per series that gives none. Defaults to the library's palette. */
	colors?: string[];
	/** Cells of a country with nothing to show. Defaults to `#e4e6ea`. */
	land?: string;
	/** The lines `borders` draws. Defaults to `#6b7280`. */
	border?: string;
	/** Painted behind the map; null leaves it transparent. Defaults to null. */
	background?: string | null;
	/** The `width` attribute, in pixels; the height follows the grid. Left out, the SVG scales. */
	width?: number;
	/** An accessible name, written as the SVG's `<title>`. */
	title?: string;
}
