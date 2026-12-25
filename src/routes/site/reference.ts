/**
 * The reference tables, transcribed from the library's source: `PixelMapProps` in
 * PixelMap.svelte, `Series` in types.ts, the `<style>` of both components, and index.ts.
 * Text in backticks is shown as code.
 */

export interface Row {
	name: string;
	type: string;
	default: string;
	description: string;
}

export const PROPS: Row[] = [
	{
		name: 'data',
		type: 'CountryValues',
		default: '',
		description:
			'One series, the short way: a value per country, keyed by ISO 3166-1 alpha-2 code in any case. A country left out, `null` or `NaN` has no data.'
	},
	{
		name: 'points',
		type: 'MapPoint[]',
		default: '',
		description:
			'One series of places, in place of `data`: `{ lon, lat, value?, label? }` each. A point lights up the one cell it falls in; points in one cell are added together. A point without a `value` counts as 1.'
	},
	{
		name: 'color',
		type: 'string',
		default: 'palette',
		description: 'The colour of `data`. Any CSS colour.'
	},
	{
		name: 'label',
		type: 'string',
		default: "`''`",
		description: 'What `data` measures, for the tooltip and the legend.'
	},
	{
		name: 'series',
		type: 'Series[]',
		default: '',
		description:
			'Several things measured at once, each with its own colour. Takes the place of `data`, `color` and `label`. See the series fields below.'
	},
	{
		name: 'scale',
		type: "'linear' | 'sqrt' | 'log' | 'quantile' | ScaleFn",
		default: "`'linear'`",
		description:
			'How a value becomes a strength of colour. `sqrt` lifts small values, `log` suits values that span orders of magnitude, `quantile` ranks them so each step holds as many countries. A function gets `(value, min, max)` and returns 0 to 1.'
	},
	{
		name: 'steps',
		type: 'number',
		default: '`5`',
		description:
			'How many strengths a series is drawn in. `1` only marks the countries that have a value; `0` is a continuous ramp.'
	},
	{
		name: 'floor',
		type: 'number',
		default: '`0.2`',
		description: 'The strength of the weakest value that is drawn at all, 0 to 0.95.'
	},
	{
		name: 'grid',
		type: 'PixelGrid',
		default: '`world`',
		description: 'The map to draw. See the grids below.'
	},
	{
		name: 'remap',
		type: 'Record<string, string>',
		default: '',
		description:
			"Draws one territory as part of another: `{ GL: 'DK' }` gives Greenland's cells to Denmark. Values given for the left-hand code are added to the right-hand one's."
	},
	{
		name: 'bounds',
		type: 'readonly [number, number, number, number]',
		default: '',
		description:
			"Draws only part of the map: `[west, south, east, north]` in degrees, the order of a GeoJSON bounding box. Cells outside are left out, and so is every country with no cell inside, its values included. The window snaps outward to whole cells and can't cross the grid's own left edge. Anything but four numbers throws a `TypeError`."
	},
	{
		name: 'gap',
		type: 'number',
		default: '`0.14`',
		description: 'The space between cells, as a share of a cell, 0 to 0.9.'
	},
	{
		name: 'shape',
		type: "'square' | 'round'",
		default: "`'square'`",
		description: 'Square pixels or round dots.'
	},
	{
		name: 'precision',
		type: "'cell' | 'country'",
		default: "`'cell'`",
		description:
			'How `points` are drawn: `cell` lights up only the cells they fall in; `country` adds them up and tints whole countries, as `data` would.'
	},
	{
		name: 'borders',
		type: 'boolean',
		default: '`false`',
		description: 'Draws a line wherever two countries meet. The coast gets none.'
	},
	{
		name: 'zoomable',
		type: 'boolean',
		default: '`false`',
		description:
			'Adds a zoom control. With `detail`, each level draws a finer grid: more cells, not larger ones. Without, the same cells are drawn larger: 1×, 2×, 4× and 8×. Zoomed in, the map scrolls inside its own box, without JavaScript too. With it, the wheel (or a pinch on a trackpad) zooms on the spot under the pointer, and a mouse drags the map. A page that never runs Svelte gets both from `enhance`, in `svelte-pixel-map/enhance`.'
	},
	{
		name: 'wheel',
		type: "'zoom' | 'ctrl' | 'none'",
		default: "`'zoom'`",
		description:
			'What the wheel does over a zoomable map. `zoom` changes level on the spot under the pointer, when the wheel starts over the map: a scroll of the page that passes over it goes on. `ctrl` zooms only with Ctrl or ⌘ held, and `none` leaves the wheel alone.'
	},
	{
		name: 'detail',
		type: 'PixelGrid[]',
		default: '',
		description:
			'Finer grids to zoom into, with `zoomable`. Each is a zoom level, drawn so that a cell keeps its size on screen: `[worldFine, worldFiner]` under the default grid gives 1×, 2× and 4×. A grid that is no finer than `grid` is left out.'
	},
	{
		name: 'staticDetail',
		type: 'boolean',
		default: '`false`',
		description:
			'Writes every level of `detail` into the HTML, so that zooming changes grid on a page that never runs JavaScript. The HTML grows with each level; without it, such a page draws the first grid larger.'
	},
	{
		name: 'zoom',
		type: 'number',
		default: '`1`',
		description: 'The zoom: that of a level, or the nearest to it. Bindable.'
	},
	{
		name: 'interactive',
		type: "'all' | 'data' | 'none'",
		default: "`'all'`",
		description:
			'Which countries answer to the pointer and the keyboard: every one, only those with a value, or none, which makes the map a still picture.'
	},
	{
		name: 'selectable',
		type: 'boolean',
		default: '`false`',
		description: 'Lets a click, Enter or Space pick a country that has a value.'
	},
	{
		name: 'selected',
		type: 'string | null',
		default: '`null`',
		description: "The picked country's code. Bindable: `bind:selected`."
	},
	{
		name: 'legend',
		type: 'boolean',
		default: '`false`',
		description: 'Shows the legend under the map.'
	},
	{
		name: 'mixedLabel',
		type: 'string',
		default: "`'Striped: another one is here too'`",
		description: "The legend's line about hatching, shown with two or more series."
	},
	{
		name: 'title',
		type: 'string',
		default: "`'World map'`",
		description: "The map's accessible name."
	},
	{
		name: 'onhover',
		type: '(country: CountryModel | null) => void',
		default: '',
		description:
			'Called with the country the pointer or the focus is on, and with `null` when it leaves.'
	},
	{
		name: 'onselect',
		type: '(country: CountryModel | null) => void',
		default: '',
		description: 'Called when a country is picked, and with `null` when the pick is undone.'
	},
	{
		name: 'tooltip',
		type: 'Snippet<[CountryModel, SeriesModel[]]>',
		default: '',
		description:
			"Your own tooltip content. Gets the country and the series. Screen readers don't read it: they read the country's label, which lists every value."
	},
	{
		name: 'placeTooltip',
		type: 'Snippet<[PlaceModel, SeriesModel[]]>',
		default: '',
		description:
			'Your own tooltip for a place: a cell that points fall in. Gets the place, with its `name`, `values`, `code` and the `points` that fell in it, and the series.'
	},
	{
		name: 'other attributes',
		type: 'HTMLAttributes<HTMLDivElement>',
		default: '',
		description:
			'Go on the root `<div>`: `class`, `style`, `id`, `data-*` and so on. `role` and `aria-label` are set by the map.'
	}
];

export const SERIES_FIELDS: Row[] = [
	{
		name: 'label',
		type: 'string',
		default: 'required',
		description: 'Names the series in the tooltip and the legend.'
	},
	{
		name: 'data',
		type: 'CountryValues',
		default: '',
		description:
			'The value of each country. A country left out, `null` or `NaN` has no data. Give this or `points`.'
	},
	{
		name: 'points',
		type: 'MapPoint[]',
		default: '',
		description:
			'Values at places, in place of `data`: `{ lon, lat, value?, label? }` each. Drawn cell by cell, or by country with `precision="country"`.'
	},
	{
		name: 'color',
		type: 'string',
		default: 'palette',
		description:
			"Any CSS colour. Left out, series 1 takes `--spm-series-1`, series 2 `--spm-series-2`, and so on; a ninth series shares the first's."
	},
	{
		name: 'min',
		type: 'number',
		default: '`0`',
		description:
			'The value drawn as nothing. A country at or below it keeps its tooltip but gets no tint.'
	},
	{
		name: 'max',
		type: 'number',
		default: 'largest value in view',
		description:
			'The value drawn at full strength. Larger values are drawn at full strength too. Set it to compare maps.'
	},
	{
		name: 'format',
		type: '(value: number) => string',
		default: "`toLocaleString('en')`",
		description: 'How a value reads in the tooltip and the legend.'
	}
];

export interface CssRow {
	name: string;
	default: string;
	description: string;
}

export const CSS_PROPS: CssRow[] = [
	{
		name: '--spm-land',
		default: 'light-dark(#e4e6ea, #2c3038)',
		description: 'Cells of a country with nothing to show, and what every tint is mixed into.'
	},
	{
		name: '--spm-outline',
		default: 'light-dark(#16181d, #f4f5f7)',
		description: 'The outline of the country under the pointer or the focus, or picked.'
	},
	{
		name: '--spm-border',
		default: 'light-dark(#6b7280, #8b93a1)',
		description: 'The lines between countries, with `borders`.'
	},
	{
		name: '--spm-border-width',
		default: '0.2',
		description: 'How wide those lines are, as a share of a cell.'
	},
	{
		name: '--spm-tip-bg',
		default: 'light-dark(#16181d, #f4f5f7)',
		description: "The tooltip's background."
	},
	{
		name: '--spm-tip-color',
		default: 'light-dark(#ffffff, #16181d)',
		description: "The tooltip's text."
	},
	{
		name: '--spm-tip-radius',
		default: '4px',
		description: "The tooltip's corners."
	},
	{
		name: '--spm-tip-border',
		default: 'none',
		description: "The tooltip's border."
	},
	{
		name: '--spm-tip-font-size',
		default: '12px',
		description: "The tooltip's text size."
	},
	{
		name: '--spm-series-1',
		default: 'light-dark(#257de0, #338ced)',
		description: 'The first series. The legend reads these too, and `--spm-land`.'
	},
	{ name: '--spm-series-2', default: 'light-dark(#f47230, #e76624)', description: '' },
	{ name: '--spm-series-3', default: 'light-dark(#00b894, #00a888)', description: '' },
	{ name: '--spm-series-4', default: 'light-dark(#f2a600, #d28e05)', description: '' },
	{ name: '--spm-series-5', default: 'light-dark(#ee7fac, #e24d8b)', description: '' },
	{ name: '--spm-series-6', default: 'light-dark(#008a17, #0aac23)', description: '' },
	{ name: '--spm-series-7', default: 'light-dark(#6a4ce2, #9887ef)', description: '' },
	{
		name: '--spm-series-8',
		default: 'light-dark(#ec4647, #eb6263)',
		description: 'The eighth series.'
	}
];

export interface ExportRow {
	name: string;
	signature: string;
	description: string;
}

export const EXPORTS: ExportRow[] = [
	{
		name: 'PixelMap',
		signature: 'component',
		description: 'The map. Props above.'
	},
	{
		name: 'PixelMapLegend',
		signature: 'component: series: SeriesModel[], mixedLabel?: string',
		description:
			'The legend on its own, for a page that puts it somewhere else. Give it `createMapModel(…).series`. Other attributes go on its `<div>`.'
	},
	{
		name: 'createMapModel',
		signature: '(options: MapOptions) => MapModel',
		description:
			'Works out everything the map draws: each series’ range and legend, each country’s cells, tint, hatching and label. Both renderers draw from it. Throws a `TypeError` for a missing grid or an unknown scale.'
	},
	{
		name: 'renderSvg',
		signature: '(options: RenderSvgOptions) => string',
		description:
			'The map as a self-contained SVG file with real hex colours: no CSS, scripts or ids. Takes `MapOptions` plus `colors`, `land`, `background`, `width` and `title`; every colour must be hex.'
	},
	{
		name: 'countryAt',
		signature: '(grid: PixelGrid, longitude: number, latitude: number) => string | null',
		description:
			'The code of the country whose cell holds a point, or `null` for sea. Longitude wraps. It reads the grid as it is, without `remap`.'
	},
	{
		name: 'PALETTE',
		signature: 'readonly { light: string; dark: string }[]',
		description:
			'The eight default series colours, as the hex values of `--spm-series-1` to `-8`. Use them with `renderSvg` for a dark picture.'
	},
	{
		name: 'world',
		signature: 'PixelGrid',
		description: 'The default grid, 2° a cell.'
	},
	{
		name: 'svelte-pixel-map/core',
		signature: 'entry point',
		description:
			'`createMapModel`, `renderSvg`, `countryAt`, `PALETTE` and the types, without the components: plain JavaScript, for a Node script or a server that isn’t Svelte.'
	},
	{
		name: 'types',
		signature:
			'PixelMapProps, PixelMapLegendProps, PixelGrid, GridCountry, CountryValues, MapPoint, Series, ScaleType, ScaleFn, CellShape, Precision, MapOptions, MapModel, SeriesModel, LegendStop, Mark, CountryModel, PlaceModel, RenderSvgOptions',
		description: 'Every type the functions and props use.'
	}
];

/** `text` split at backticks: every second part is code. */
export function parts(text: string): { code: boolean; text: string }[] {
	return text
		.split('`')
		.map((part, i) => ({ code: i % 2 === 1, text: part }))
		.filter((part) => part.text !== '');
}
