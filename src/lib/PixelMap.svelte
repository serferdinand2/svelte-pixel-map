<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type {
		CellShape,
		CountryModel,
		CountryValues,
		PixelGrid,
		ScaleFn,
		ScaleType,
		Series,
		SeriesModel
	} from './types.js';

	export interface PixelMapProps extends Omit<
		HTMLAttributes<HTMLDivElement>,
		'color' | 'title' | 'onselect'
	> {
		/** One series, the short way: a value per country, keyed by ISO 3166-1 alpha-2 code. */
		data?: CountryValues;
		/** The colour of `data`. Any CSS colour. */
		color?: string;
		/** What `data` measures, for the tooltip and the legend. */
		label?: string;
		/** Several things measured at once, each with its own colour. Takes the place of `data`. */
		series?: Series[];
		/** How a value becomes a strength of colour. Defaults to `linear`. */
		scale?: ScaleType | ScaleFn;
		/** How many strengths: 1 only marks countries, 0 is a continuous ramp. Defaults to 5. */
		steps?: number;
		/** The strength of the weakest value drawn, 0 to 1. Defaults to 0.2. */
		floor?: number;
		/** The map to draw. Defaults to the world at 2° a cell. */
		grid?: PixelGrid;
		/** Draws one territory as part of another: `{ XK: 'RS' }`. */
		remap?: Record<string, string>;
		/** Draws only part of the map: `[west, south, east, north]` in degrees. */
		bounds?: readonly [number, number, number, number];
		/** The space between cells, as a share of a cell. Defaults to 0.14. */
		gap?: number;
		/** Square pixels or round dots. Defaults to `square`. */
		shape?: CellShape;
		/**
		 * Which countries answer to the pointer and the keyboard: every one, only those with a
		 * value, or none (a still picture). Defaults to `all`.
		 */
		interactive?: 'all' | 'data' | 'none';
		/** Lets a click, Enter or Space pick a country: see `selected` and `onselect`. */
		selectable?: boolean;
		/** The picked country's code, or null. Bindable. */
		selected?: string | null;
		/** Shows the legend under the map. */
		legend?: boolean;
		/** The legend's line about hatching, shown with two or more series. */
		mixedLabel?: string;
		/** The map's accessible name. Defaults to `World map`. */
		title?: string;
		/** Called with the country the pointer or the focus is on, and with null when it leaves. */
		onhover?: (country: CountryModel | null) => void;
		/** Called when a country is picked, and with null when the pick is undone. */
		onselect?: (country: CountryModel | null) => void;
		/** Your own tooltip. Gets the country and the series. */
		tooltip?: Snippet<[CountryModel, SeriesModel[]]>;
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { CELL_DASH, HATCH_WIDTH, PALETTE } from './core/constants.js';
	import { createMapModel } from './core/model.js';
	import world from './grids/world.js';
	import PixelMapLegend from './PixelMapLegend.svelte';

	let {
		data,
		color,
		label = '',
		series,
		scale = 'linear',
		steps,
		floor,
		grid = world,
		remap,
		bounds,
		gap,
		shape = 'square',
		interactive = 'all',
		selectable = false,
		selected = $bindable(null),
		legend = false,
		mixedLabel,
		title = 'World map',
		onhover,
		onselect,
		tooltip,
		class: className = '',
		style = '',
		...rest
	}: PixelMapProps = $props();

	const shown = $derived<Series[]>(series ?? (data ? [{ label, data, color }] : []));
	const model = $derived(
		createMapModel({ grid, series: shown, scale, steps, floor, remap, bounds, gap, shape })
	);

	/** The palette has eight colours; a ninth series shares the first's. */
	const slot = (index: number) => (index % PALETTE.length) + 1;
	const percent = (t: number) => `${Math.round(t * 1000) / 10}%`;
	const hasValue = (country: CountryModel) => country.values.some((v) => v !== null);
	const marked = (country: CountryModel) => country.fill !== null || country.hatch.length > 0;

	/** Countries drawn each in a layer of their own, so CSS alone can light one up. */
	const live = $derived(
		interactive === 'none'
			? []
			: interactive === 'data'
				? model.countries.filter(hasValue)
				: model.countries
	);
	/** The rest share one layer: the unmarked as a single path, the marked one by one. */
	const still = $derived(
		interactive === 'all'
			? []
			: interactive === 'data'
				? model.countries.filter((c) => !hasValue(c))
				: model.countries
	);
	const stillLand = $derived(
		still
			.filter((c) => !marked(c))
			.map((c) => c.d)
			.join('')
	);
	const stillMarked = $derived(still.filter(marked));

	/** A colour given as a prop is written onto the root, where the palette's would be read. */
	const colours = $derived(
		model.series
			.filter((s) => s.color)
			.map((s) => `--spm-series-${slot(s.index)}: ${s.color};`)
			.join(' ')
	);

	// ------------------------------------------------------------ pointer

	let map = $state<HTMLDivElement>();
	/** Where the pointer is over a country, in percent of the map: the tooltip follows it. */
	let pointer = $state<{ code: string; x: number; y: number } | null>(null);

	function follow(event: PointerEvent, country: CountryModel) {
		// A finger covers what it points at, so a touch keeps the tooltip on the country.
		if (event.pointerType === 'touch' || !map) return;
		const box = map.getBoundingClientRect();
		if (!box.width || !box.height) return;
		pointer = {
			code: country.code,
			x: ((event.clientX - box.left) / box.width) * 100,
			y: ((event.clientY - box.top) / box.height) * 100
		};
	}

	function leave(country: CountryModel) {
		if (pointer?.code === country.code) pointer = null;
		onhover?.(null);
	}

	const tipAt = (country: CountryModel) =>
		pointer?.code === country.code ? pointer : country.anchor;

	/** Near an edge the tooltip opens inwards, so it is never cut off by the map's own box. */
	const tipSide = (at: { x: number; y: number }) =>
		`${at.x < 20 ? 'spm-tip-start' : at.x > 80 ? 'spm-tip-end' : ''} ${at.y < 24 ? 'spm-tip-below' : ''}`;

	// ------------------------------------------------------------ keyboard

	/**
	 * Without JavaScript every country with a value is a tab stop. Once the page runs, the map
	 * is one tab stop and the arrow keys move between those countries.
	 */
	let running = $state(false);
	onMount(() => {
		running = true;
	});

	/** What the tooltip lists: each series that has a value here. */
	const valuesOf = (country: CountryModel) =>
		model.series.flatMap((s) => {
			const value = country.values[s.index];
			return value === null ? [] : [{ series: s, value }];
		});

	const stops = $derived(live.filter(hasValue));
	let current = $state<string | null>(null);
	const tabStop = $derived(
		stops.some((c) => c.code === current) ? current : (stops[0]?.code ?? null)
	);

	const ARROWS: Record<string, [number, number]> = {
		ArrowRight: [1, 0],
		ArrowLeft: [-1, 0],
		ArrowDown: [0, 1],
		ArrowUp: [0, -1]
	};

	/** The nearest country with a value in the arrow's direction, preferring one straight ahead. */
	function neighbour(from: CountryModel, [dx, dy]: [number, number]) {
		let best: CountryModel | null = null;
		let bestCost = Infinity;
		for (const candidate of stops) {
			if (candidate === from) continue;
			// Percentages of a box about twice as wide as tall: halve x to compare like with like.
			const x = (candidate.anchor.x - from.anchor.x) * 2;
			const y = candidate.anchor.y - from.anchor.y;
			const ahead = x * dx + y * dy;
			if (ahead <= 0) continue;
			const aside = Math.abs(x * dy) + Math.abs(y * dx);
			const cost = ahead + aside * 2;
			if (cost < bestCost) {
				bestCost = cost;
				best = candidate;
			}
		}
		return best;
	}

	function pick(country: CountryModel) {
		if (!selectable) return;
		selected = selected === country.code ? null : country.code;
		onselect?.(selected ? country : null);
	}

	function keydown(event: KeyboardEvent, country: CountryModel) {
		if (event.key === 'Enter' || event.key === ' ') {
			if (!selectable) return;
			event.preventDefault();
			pick(country);
			return;
		}
		const arrow = ARROWS[event.key];
		const to = arrow
			? neighbour(country, arrow)
			: event.key === 'Home'
				? stops[0]
				: event.key === 'End'
					? stops[stops.length - 1]
					: null;
		if (!to || to === country) return;
		event.preventDefault();
		current = to.code;
		map?.querySelector<HTMLElement>(`[data-code="${to.code}"]`)?.focus();
	}
</script>

{#snippet paths(country: CountryModel)}
	<path
		class="spm-cells {country.fill ? `spm-fill spm-s${slot(country.fill.series)}` : ''}"
		d={country.d}
		stroke-width={1 - model.gap}
		stroke-dasharray={CELL_DASH}
		style:--_t={country.fill ? percent(country.fill.t) : null}
	/>
	{#each country.hatch as mark, i (mark.series)}
		<path
			class="spm-hatch spm-s{slot(mark.series)}"
			d={country.hatchD[i]}
			stroke-width={HATCH_WIDTH}
			stroke-opacity={Math.round((0.55 + 0.45 * mark.t) * 100) / 100}
		/>
	{/each}
{/snippet}

{#snippet tip(country: CountryModel, at: { x: number; y: number })}
	<span class="spm-tip {tipSide(at)}" aria-hidden="true" style:left="{at.x}%" style:top="{at.y}%">
		{#if tooltip}
			{@render tooltip(country, model.series)}
		{:else}
			<strong class="spm-tip-name">{country.name}</strong>
			{#each valuesOf(country) as row (row.series.index)}
				<span class="spm-tip-row">
					{#if model.series.length > 1 || row.series.label}
						<i class="spm-key spm-s{slot(row.series.index)}"></i>
						<span class="spm-tip-label">{row.series.label}</span>
					{/if}
					<b>{row.series.format(row.value)}</b>
				</span>
			{/each}
		{/if}
	</span>
{/snippet}

<!-- A country with a value is a tab stop that shows its tooltip, as the pointer does. -->
{#snippet valued(country: CountryModel)}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="spm-country {selected === country.code ? 'spm-selected' : ''}"
		data-code={country.code}
		role={selectable ? 'button' : 'img'}
		aria-label={country.label}
		aria-pressed={selectable ? selected === country.code : undefined}
		tabindex={!running || tabStop === country.code ? 0 : -1}
		onpointerenter={() => onhover?.(country)}
		onpointermove={(event) => follow(event, country)}
		onpointerleave={() => leave(country)}
		onfocus={() => {
			current = country.code;
			onhover?.(country);
		}}
		onblur={() => onhover?.(null)}
		onclick={() => pick(country)}
		onkeydown={(event) => keydown(event, country)}
	>
		{@render layer(country)}
		{@render tip(country, tipAt(country))}
	</div>
{/snippet}

<!-- One without is only named on hover: nothing for a keyboard or a screen reader to stop at. -->
{#snippet unvalued(country: CountryModel)}
	<div
		class="spm-country"
		data-code={country.code}
		aria-hidden="true"
		onpointerenter={() => onhover?.(country)}
		onpointermove={(event) => follow(event, country)}
		onpointerleave={() => leave(country)}
	>
		{@render layer(country)}
		{@render tip(country, tipAt(country))}
	</div>
{/snippet}

{#snippet layer(country: CountryModel)}
	<svg
		viewBox="0 0 {model.cols} {model.rows}"
		preserveAspectRatio="none"
		aria-hidden="true"
		focusable="false"
	>
		<path class="spm-hit" d={country.d} />
		{@render paths(country)}
	</svg>
{/snippet}

<div
	role="group"
	aria-label={title}
	{...rest}
	class="spm {model.shape === 'round' ? 'spm-round' : ''} {className}"
	style="{colours} {style}"
>
	<div class="spm-map" bind:this={map} style:aspect-ratio="{model.cols} / {model.rows}">
		{#if still.length}
			<svg
				class="spm-still"
				viewBox="0 0 {model.cols} {model.rows}"
				preserveAspectRatio="none"
				aria-hidden="true"
				focusable="false"
			>
				{#if stillLand}
					<path
						class="spm-cells"
						d={stillLand}
						stroke-width={1 - model.gap}
						stroke-dasharray={CELL_DASH}
					/>
				{/if}
				{#each stillMarked as country (country.code)}
					{@render paths(country)}
				{/each}
			</svg>
		{/if}

		{#each live as country (country.code)}
			{#if hasValue(country)}
				{@render valued(country)}
			{:else}
				{@render unvalued(country)}
			{/if}
		{/each}
	</div>

	{#if legend}
		<PixelMapLegend series={model.series} {mixedLabel} />
	{/if}
</div>

<style>
	.spm {
		/* What a page may set, on the map or on anything around it, and what it gets if it doesn't. */
		--_land: var(--spm-land, light-dark(#e4e6ea, #2c3038));
		--_outline: var(--spm-outline, light-dark(#16181d, #f4f5f7));
		--_tip-bg: var(--spm-tip-bg, light-dark(#16181d, #f4f5f7));
		--_tip-color: var(--spm-tip-color, light-dark(#ffffff, #16181d));
		--_s1: var(--spm-series-1, light-dark(#257de0, #338ced));
		--_s2: var(--spm-series-2, light-dark(#f47230, #e76624));
		--_s3: var(--spm-series-3, light-dark(#00b894, #00a888));
		--_s4: var(--spm-series-4, light-dark(#f2a600, #d28e05));
		--_s5: var(--spm-series-5, light-dark(#ee7fac, #e24d8b));
		--_s6: var(--spm-series-6, light-dark(#008a17, #0aac23));
		--_s7: var(--spm-series-7, light-dark(#6a4ce2, #9887ef));
		--_s8: var(--spm-series-8, light-dark(#ec4647, #eb6263));

		display: block;
	}

	.spm-map {
		position: relative;
		/* Tooltips stack above every country, and not above the page around the map. */
		isolation: isolate;
		width: 100%;
	}

	svg {
		position: absolute;
		inset: 0;
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
		/* Only a country's own cells take the pointer: the layers all cover the whole map. */
		pointer-events: none;
	}

	path {
		fill: none;
	}

	.spm-s1 {
		--_c: var(--_s1);
	}
	.spm-s2 {
		--_c: var(--_s2);
	}
	.spm-s3 {
		--_c: var(--_s3);
	}
	.spm-s4 {
		--_c: var(--_s4);
	}
	.spm-s5 {
		--_c: var(--_s5);
	}
	.spm-s6 {
		--_c: var(--_s6);
	}
	.spm-s7 {
		--_c: var(--_s7);
	}
	.spm-s8 {
		--_c: var(--_s8);
	}

	/* Each dash of the path is one cell: see core/constants.ts. */
	.spm-cells {
		stroke: var(--_land);
		stroke-linecap: square;
	}

	.spm-round .spm-cells {
		stroke-linecap: round;
	}

	.spm-fill {
		stroke: color-mix(in oklab, var(--_c) var(--_t), var(--_land));
	}

	.spm-hatch {
		stroke: var(--_c);
		stroke-linecap: butt;
	}

	/* The same path with no gaps and nothing painted: where the pointer counts as on the country. */
	.spm-hit {
		stroke: transparent;
		stroke-width: 1;
		stroke-linecap: square;
		pointer-events: stroke;
	}

	.spm-country {
		outline: none;
	}

	/* The country under the pointer or the focus: its gaps close, and it gets an outline. */
	.spm-country:hover > svg,
	.spm-country:focus-visible > svg,
	.spm-selected > svg {
		z-index: 1;
	}

	.spm-country:hover .spm-hit,
	.spm-country:focus-visible .spm-hit,
	.spm-selected .spm-hit {
		stroke: var(--_outline);
		stroke-width: 1.6;
	}

	.spm-country:hover .spm-cells,
	.spm-country:focus-visible .spm-cells,
	.spm-selected .spm-cells {
		stroke-width: 1;
		stroke-dasharray: none;
		stroke-linecap: square;
	}

	.spm-country[role='button'] .spm-hit {
		cursor: pointer;
	}

	.spm-tip {
		position: absolute;
		z-index: 2;
		display: grid;
		gap: 2px;
		padding: 6px 9px;
		border: var(--spm-tip-border, none);
		border-radius: var(--spm-tip-radius, 4px);
		background: var(--_tip-bg);
		color: var(--_tip-color);
		font-size: var(--spm-tip-font-size, 12px);
		line-height: 1.35;
		white-space: nowrap;
		text-align: left;
		transform: translate(-50%, calc(-100% - 12px));
		visibility: hidden;
		pointer-events: none;
	}

	.spm-tip-start {
		transform: translate(-12px, calc(-100% - 12px));
	}

	.spm-tip-end {
		transform: translate(calc(-100% + 12px), calc(-100% - 12px));
	}

	.spm-tip-below {
		transform: translate(-50%, 16px);
	}

	.spm-tip-below.spm-tip-start {
		transform: translate(-12px, 16px);
	}

	.spm-tip-below.spm-tip-end {
		transform: translate(calc(-100% + 12px), 16px);
	}

	.spm-country:hover .spm-tip,
	.spm-country:focus-visible .spm-tip {
		visibility: visible;
	}

	.spm-tip-name {
		font-weight: 600;
	}

	.spm-tip-row {
		display: flex;
		align-items: center;
		gap: 6px;
		font-variant-numeric: tabular-nums;
	}

	.spm-tip-row b {
		margin-left: auto;
		padding-left: 10px;
		font-weight: 600;
	}

	.spm-key {
		flex: none;
		width: 8px;
		height: 8px;
		background: var(--_c);
	}

	@media (prefers-reduced-motion: no-preference) {
		.spm-cells {
			transition: stroke 0.25s ease;
		}
	}

	/* Forced colours drop the tints; the outline and the tooltip still say which country. */
	@media (forced-colors: active) {
		.spm-cells {
			stroke: CanvasText;
		}

		.spm-fill {
			stroke: Highlight;
		}

		.spm-tip {
			border: 1px solid CanvasText;
		}
	}
</style>
