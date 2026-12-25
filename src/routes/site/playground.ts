/**
 * The playground's settings, and the code a visitor would write to get the same map. The map on
 * the page and the code beside it are both made from one `Settings`, so they can't disagree.
 */
import type { CellShape, CountryValues, PixelGrid, ScaleType, Series } from '#lib';
import { active, churned, trial } from '../sample-data';

export type GridName = 'coarse' | 'default' | 'fine';
export type Interactive = 'all' | 'data' | 'none';
export type RegionName = 'world' | 'europe' | 'africa' | 'southAmerica';
type Bounds = [west: number, south: number, east: number, north: number];

/** The regions the playground offers, as `bounds`: west, south, east, north in degrees. */
export const REGIONS: Record<RegionName, { label: string; bounds: Bounds | null }> = {
	world: { label: 'World', bounds: null },
	europe: { label: 'Europe', bounds: [-12, 34, 46, 72] },
	africa: { label: 'Africa', bounds: [-20, -36, 54, 38] },
	southAmerica: { label: 'South America', bounds: [-84, -56, -32, 14] }
};

export interface Settings {
	/** How many series are shown, from the start of `SERIES`. */
	count: number;
	/** A colour per series, or null for the palette's own. */
	colours: (string | null)[];
	scale: ScaleType;
	steps: number;
	gap: number;
	shape: CellShape;
	grid: GridName;
	region: RegionName;
	interactive: Interactive;
	legend: boolean;
	selectable: boolean;
}

export const SERIES: { name: string; label: string; data: CountryValues }[] = [
	{ name: 'active', label: 'Active', data: active },
	{ name: 'trial', label: 'Trial', data: trial },
	{ name: 'churned', label: 'Churned', data: churned }
];

/** What the component does when a prop is left out. */
const DEFAULTS = {
	scale: 'linear',
	steps: 5,
	gap: 0.14,
	shape: 'square',
	interactive: 'all'
} as const;

/** How each grid is imported, by the name a visitor would give it. */
export const GRID_IMPORTS: Record<GridName, { name: string; from: string } | null> = {
	coarse: { name: 'worldCoarse', from: 'svelte-pixel-map/grids/world-coarse' },
	default: null,
	fine: { name: 'worldFine', from: 'svelte-pixel-map/grids/world-fine' }
};

/** A number as written in code: two decimals at most, so a slider's 0.30000000000000004 is 0.3. */
export function round(value: number): number {
	return Math.round(value * 100) / 100;
}

/** The props of `PixelMap` the playground sets, apart from the grid. */
export interface MapProps {
	data?: CountryValues;
	label?: string;
	color?: string;
	series?: Series[];
	bounds?: Bounds;
	scale: ScaleType;
	steps: number;
	gap: number;
	shape: CellShape;
	interactive: Interactive;
	legend: boolean;
	selectable: boolean;
}

/** The 2° grid comes with the component; the other two are fetched the first time they're picked. */
export async function loadGrid(name: 'coarse' | 'fine'): Promise<PixelGrid> {
	const module =
		name === 'coarse'
			? await import('#lib/grids/world-coarse.js')
			: await import('#lib/grids/world-fine.js');
	return module.default;
}

export function mapProps(settings: Settings): MapProps {
	const shown = SERIES.slice(0, settings.count);
	const props: MapProps = {
		scale: settings.scale,
		steps: settings.steps,
		gap: round(settings.gap),
		shape: settings.shape,
		interactive: settings.interactive,
		legend: settings.legend,
		selectable: settings.selectable
	};
	const { bounds } = REGIONS[settings.region];
	if (bounds) props.bounds = bounds;
	if (shown.length === 1) {
		props.data = shown[0].data;
		props.label = shown[0].label;
		if (settings.colours[0]) props.color = settings.colours[0];
	} else {
		props.series = shown.map((s, i) => ({
			label: s.label,
			data: s.data,
			...(settings.colours[i] ? { color: settings.colours[i] } : {})
		}));
	}
	return props;
}

/** The first few values of a series, as an object literal. */
function sample(data: CountryValues, count = 5): string {
	const pairs = Object.entries(data)
		.slice(0, count)
		.map(([code, value]) => `${code}: ${String(value)}`);
	return `{ ${pairs.join(', ')} }`;
}

/** The Svelte component a visitor would write for these settings. */
export function playgroundCode(settings: Settings): string {
	const shown = SERIES.slice(0, settings.count);
	const grid = GRID_IMPORTS[settings.grid];

	const script = [`\timport { PixelMap } from 'svelte-pixel-map';`];
	if (grid) script.push(`\timport ${grid.name} from '${grid.from}';`);
	script.push('', '\t// A value per country, keyed by ISO 3166-1 alpha-2 code.');
	for (const s of shown) script.push(`\tconst ${s.name} = ${sample(s.data)};`);
	if (settings.selectable) script.push('', '\tlet selected = $state<string | null>(null);');

	const attrs: string[] = [];
	if (shown.length === 1) {
		attrs.push(`data={${shown[0].name}}`, `label="${shown[0].label}"`);
		if (settings.colours[0]) attrs.push(`color="${settings.colours[0]}"`);
	} else {
		const rows = shown.map((s, i) => {
			const colour = settings.colours[i] ? `, color: '${settings.colours[i]}'` : '';
			return `\t\t{ label: '${s.label}', data: ${s.name}${colour} }`;
		});
		attrs.push(`series={[\n${rows.join(',\n')}\n\t]}`);
	}
	if (settings.scale !== DEFAULTS.scale) attrs.push(`scale="${settings.scale}"`);
	if (settings.steps !== DEFAULTS.steps) attrs.push(`steps={${settings.steps}}`);
	if (round(settings.gap) !== DEFAULTS.gap) attrs.push(`gap={${round(settings.gap)}}`);
	if (settings.shape !== DEFAULTS.shape) attrs.push(`shape="${settings.shape}"`);
	if (grid) attrs.push(`grid={${grid.name}}`);
	const { bounds } = REGIONS[settings.region];
	if (bounds) attrs.push(`bounds={[${bounds.join(', ')}]}`);
	if (settings.interactive !== DEFAULTS.interactive) {
		attrs.push(`interactive="${settings.interactive}"`);
	}
	if (settings.legend) attrs.push('legend');
	if (settings.selectable) attrs.push('selectable', 'bind:selected');

	return [
		'<script lang="ts">',
		...script,
		'</script>',
		'',
		`<PixelMap\n${attrs.map((a) => `\t${a}`).join('\n')}\n/>`,
		''
	].join('\n');
}
