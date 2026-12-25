<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type {
		CellShape,
		CountryModel,
		CountryValues,
		MapModel,
		MapPoint,
		PixelGrid,
		PlaceModel,
		Precision,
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
		/**
		 * One series of places, the short way, in place of `data`: each point lights up the cell it
		 * falls in.
		 */
		points?: readonly MapPoint[];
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
		 * How `points` are drawn: `cell` lights up only the cells they fall in, `country` adds them
		 * up and tints whole countries. Defaults to `cell`.
		 */
		precision?: Precision;
		/** Draws a line wherever two countries meet. */
		borders?: boolean;
		/**
		 * Adds a zoom control. With `detail`, each level draws a finer grid: zooming in gives more
		 * cells, and places more exactly. Without, the same cells are drawn larger (1×, 2×, 4×, 8×).
		 * Zoomed in, the map scrolls inside its own box; with JavaScript it can be dragged, and Ctrl
		 * or ⌘ with the wheel zooms at the pointer.
		 */
		zoomable?: boolean;
		/**
		 * Finer grids to zoom into, with `zoomable`. Each is a zoom level, drawn so that a cell keeps
		 * its size on screen: `[worldFine, worldFiner]` under the default grid gives 1×, 2× and 4×.
		 */
		detail?: readonly PixelGrid[];
		/**
		 * Writes every level of `detail` into the page from the start, so that zooming changes grid
		 * on a page that never runs JavaScript. The HTML grows with each level. Without it, such a
		 * page draws the first grid larger until the page runs.
		 */
		staticDetail?: boolean;
		/** The zoom: that of a level, or the nearest to it. Bindable. */
		zoom?: number;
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
		/** Your own tooltip for a place: a cell that points fall in. Gets the place and the series. */
		placeTooltip?: Snippet<[PlaceModel, SeriesModel[]]>;
	}

	/** With one grid there is nothing finer to draw: zooming draws the same cells this much larger. */
	const MAGNIFY = [1, 2, 4, 8];
	/** How many zoom levels the control can have: its CSS names each one. */
	const MAX_LEVELS = 6;

	/** A country or a place: both are drawn from the same fields. */
	type Piece = CountryModel | PlaceModel;

	/** One grid as it is drawn: a map has one, or one per zoom level. */
	interface View {
		/** Which of the grids this is. */
		index: number;
		model: MapModel;
		/** The classes that say which zoom levels this view is drawn at. */
		at: string;
		/** Countries drawn each in a layer of their own, so CSS alone can light one up. */
		live: CountryModel[];
		/** The rest share one layer: the unmarked as a single path, the marked one by one. */
		stillLand: string;
		stillMarked: CountryModel[];
		/** Places answer to the pointer unless the map is a still picture. */
		livePlaces: PlaceModel[];
		stillPlaces: PlaceModel[];
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { CELL_DASH, HATCH_WIDTH, PALETTE } from './core/constants.js';
	import { createMapModel, sizeOf } from './core/model.js';
	import world from './grids/world.js';
	import PixelMapLegend from './PixelMapLegend.svelte';

	const uid = $props.id();

	let {
		data,
		points,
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
		precision = 'cell',
		borders = false,
		zoomable = false,
		detail,
		staticDetail = false,
		zoom = $bindable(1),
		interactive = 'all',
		selectable = false,
		selected = $bindable(null),
		legend = false,
		mixedLabel,
		title = 'World map',
		onhover,
		onselect,
		tooltip,
		placeTooltip,
		class: className = '',
		style = '',
		...rest
	}: PixelMapProps = $props();

	/** False on the server and until the page runs: see the keyboard, the zoom and the tooltips. */
	let running = $state(false);
	onMount(() => {
		running = true;
	});

	const shown = $derived<Series[]>(
		series ?? (data || points ? [{ label, data, points, color }] : [])
	);

	/** The palette has eight colours; a ninth series shares the first's. */
	const slot = (index: number) => (index % PALETTE.length) + 1;
	const percent = (t: number) => `${Math.round(t * 1000) / 10}%`;
	const hasValue = (country: CountryModel) => country.values.some((v) => v !== null);
	const marked = (piece: Piece) => piece.fill !== null || piece.hatch.length > 0;
	const isPlace = (piece: Piece): piece is PlaceModel => 'key' in piece;

	// ------------------------------------------------------------ levels

	/** The grids to draw: the map's own, then each finer one of `detail`, coarsest first. */
	const grids = $derived.by(() => {
		if (!zoomable || !detail?.length) return [grid];
		const finer = detail
			.filter((g, i) => g.step < grid.step && detail.findIndex((o) => o.step === g.step) === i)
			.sort((a, b) => b.step - a.step);
		return [grid, ...finer].slice(0, MAX_LEVELS);
	});

	/**
	 * The zoom levels. With finer grids, each is one of them, and its zoom is how much finer it
	 * is: the map grows by as much as its cells shrink, so a cell keeps its size on screen. With
	 * one grid, the levels draw it larger.
	 */
	const levels = $derived(
		grids.length > 1
			? grids.map((g, view) => ({ zoom: Math.round((grid.step / g.step) * 100) / 100, view }))
			: (zoomable ? MAGNIFY : [1]).map((z) => ({ zoom: z, view: 0 }))
	);

	/** The level in use: the one whose zoom is nearest to `zoom`. */
	const at = $derived(
		levels.reduce(
			(best, l, i) => (Math.abs(l.zoom - zoom) < Math.abs(levels[best].zoom - zoom) ? i : best),
			0
		)
	);

	/**
	 * Which grids are in the page. Once it runs, only the one in use. Before that, a page that
	 * asked for `staticDetail` holds them all, and CSS shows the checked level's.
	 */
	const drawn = $derived(
		!running && staticDetail ? grids.map((_, index) => index) : [levels[at].view]
	);

	function draw(index: number, alone: boolean): View {
		const model = createMapModel({
			grid: grids[index],
			series: shown,
			scale,
			steps,
			floor,
			remap,
			bounds,
			gap,
			shape,
			precision,
			borders
		});
		const live =
			interactive === 'none'
				? []
				: interactive === 'data'
					? model.countries.filter(hasValue)
					: model.countries;
		const still =
			interactive === 'all'
				? []
				: interactive === 'data'
					? model.countries.filter((c) => !hasValue(c))
					: model.countries;
		return {
			index,
			model,
			// The only grid in the page is drawn at every level; one of several at its own.
			at: levels
				.map((l, i) => (alone || l.view === index ? `spm-at-${i}` : ''))
				.filter(Boolean)
				.join(' '),
			live,
			stillLand: still
				.filter((c) => !marked(c))
				.map((c) => c.d)
				.join(''),
			stillMarked: still.filter(marked),
			livePlaces: interactive === 'none' ? [] : model.places,
			stillPlaces: interactive === 'none' ? model.places.filter(marked) : []
		};
	}

	const views = $derived(drawn.map((index) => draw(index, drawn.length === 1)));
	/** The view the pointer and the keyboard are on. */
	const active = $derived(views.find((v) => v.index === levels[at].view) ?? views[0]);
	const model = $derived(active.model);
	/** The frame keeps the shape of the map at its first level, whichever level shows. */
	const base = $derived(sizeOf(grid, bounds));

	/** A colour given as a prop is written onto the root, where the palette's would be read. */
	const colours = $derived(
		model.series
			.filter((s) => s.color)
			.map((s) => `--spm-series-${slot(s.index)}: ${s.color};`)
			.join(' ')
	);
	/** How wide the map is at each level, for the CSS that the checked radio switches. */
	const widths = $derived(
		levels
			.slice(1)
			.map((l, i) => `--_z${i + 1}: ${l.zoom};`)
			.join(' ')
	);
	const times = (z: number) => `${z}×`;

	// ------------------------------------------------------------ pointer

	let frame = $state<HTMLDivElement>();
	/** The map in use. Handlers only run once the page does, and then the frame holds just one. */
	const mapOf = () => frame?.querySelector<HTMLDivElement>(':scope > .spm-map') ?? null;

	/**
	 * Where the pointer is over a country or a place, in percent of the map: the tooltip follows
	 * it. `id` is the country's code, or a place's key after an `@`.
	 */
	let pointer = $state<{ id: string; x: number; y: number } | null>(null);
	const idOf = (piece: Piece) => (isPlace(piece) ? `@${piece.key}` : piece.code);

	function follow(event: PointerEvent, piece: Piece) {
		// A finger covers what it points at, so a touch keeps the tooltip on the country.
		const map = mapOf();
		if (event.pointerType === 'touch' || !map || dragging) return;
		const box = map.getBoundingClientRect();
		if (!box.width || !box.height) return;
		pointer = {
			id: idOf(piece),
			x: ((event.clientX - box.left) / box.width) * 100,
			y: ((event.clientY - box.top) / box.height) * 100
		};
	}

	function leave(piece: Piece) {
		if (pointer?.id === idOf(piece)) pointer = null;
		if (!isPlace(piece)) onhover?.(null);
	}

	const tipAt = (piece: Piece) => (pointer?.id === idOf(piece) ? pointer : piece.anchor);

	/** The part of the map that shows, in percent of the map: all of it unless zoomed in. */
	let seen = $state({ x: 0, y: 0, w: 100, h: 100 });

	/** Near an edge of what shows the tooltip opens inwards, so it is never cut off. */
	const tipSide = (spot: { x: number; y: number }) => {
		const x = ((spot.x - seen.x) / seen.w) * 100;
		const y = ((spot.y - seen.y) / seen.h) * 100;
		return `${x < 20 ? 'spm-tip-start' : x > 80 ? 'spm-tip-end' : ''} ${y < 24 ? 'spm-tip-below' : ''}`;
	};

	// ------------------------------------------------------------ zoom

	/**
	 * The zoom itself is CSS: the checked radio widens the map inside its frame, which then
	 * scrolls, and picks which grid shows. What follows makes it pleasant once the page runs: the
	 * same spot stays in view when the level changes, the map can be dragged, and Ctrl or ⌘ with
	 * the wheel zooms.
	 */

	/**
	 * The spot of the map to hold still through a change of level: `fx`, `fy` as shares of the
	 * map, and `ox`, `oy` where in the frame it sits. The middle of what shows, unless the wheel
	 * names the spot under the pointer.
	 */
	let hold = { fx: 0.5, fy: 0.5, ox: 0.5, oy: 0.5 };

	/** Reads what the frame shows. */
	function see() {
		const map = mapOf();
		if (!frame || !map) return;
		const width = map.offsetWidth;
		const height = map.offsetHeight;
		if (!width || !height) return;
		seen = {
			x: (frame.scrollLeft / width) * 100,
			y: (frame.scrollTop / height) * 100,
			w: Math.min(100, (frame.clientWidth / width) * 100),
			h: Math.min(100, (frame.clientHeight / height) * 100)
		};
		hold = {
			fx: (frame.scrollLeft + frame.clientWidth / 2) / width,
			fy: (frame.scrollTop + frame.clientHeight / 2) / height,
			ox: 0.5,
			oy: 0.5
		};
	}

	$effect(() => {
		// Runs after the level changed, whoever changed it: the map already has its new size.
		void at;
		const map = mapOf();
		if (!zoomable || !running || !frame || !map) return;
		frame.scrollLeft = hold.fx * map.offsetWidth - hold.ox * frame.clientWidth;
		frame.scrollTop = hold.fy * map.offsetHeight - hold.oy * frame.clientHeight;
		see();
	});

	let turned = 0;
	function wheel(event: WheelEvent) {
		// A plain wheel scrolls the page or the frame; a pinch on a trackpad arrives with Ctrl.
		const map = mapOf();
		if (!(event.ctrlKey || event.metaKey) || !frame || !map) return;
		event.preventDefault();
		turned += event.deltaY;
		if (Math.abs(turned) < 40) return;
		const next = levels[at + (turned < 0 ? 1 : -1)];
		turned = 0;
		if (!next) return;
		const box = map.getBoundingClientRect();
		const port = frame.getBoundingClientRect();
		hold = {
			fx: (event.clientX - box.left) / box.width,
			fy: (event.clientY - box.top) / box.height,
			ox: (event.clientX - port.left) / port.width,
			oy: (event.clientY - port.top) / port.height
		};
		zoom = next.zoom;
	}

	$effect(() => {
		if (!zoomable || !frame) return;
		const element = frame;
		// Not passive: the handler stops the browser's own zoom.
		element.addEventListener('wheel', wheel, { passive: false });
		const resized = new ResizeObserver(see);
		resized.observe(element);
		return () => {
			element.removeEventListener('wheel', wheel);
			resized.disconnect();
		};
	});

	/** A mouse drags the zoomed map; a finger scrolls it already. */
	let grip: { x: number; y: number; left: number; top: number } | null = null;
	let dragging = $state(false);
	/** True from a drag's first move until the next press: the click that ends it picks nothing. */
	let dragged = false;

	function press(event: PointerEvent) {
		dragged = false;
		if (at === 0 || event.pointerType !== 'mouse' || event.button !== 0 || !frame) return;
		grip = { x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop };
	}

	function drag(event: PointerEvent) {
		if (!grip || !frame) return;
		const dx = event.clientX - grip.x;
		const dy = event.clientY - grip.y;
		if (!dragging) {
			if (Math.hypot(dx, dy) < 4) return;
			dragging = true;
			dragged = true;
			pointer = null;
			frame.setPointerCapture(event.pointerId);
		}
		frame.scrollLeft = grip.left - dx;
		frame.scrollTop = grip.top - dy;
	}

	function release(event: PointerEvent) {
		if (dragging && frame?.hasPointerCapture(event.pointerId)) {
			frame.releasePointerCapture(event.pointerId);
		}
		grip = null;
		dragging = false;
	}

	/** Brings a country's anchor into view when the keyboard lands on it. */
	function reveal(spot: { x: number; y: number }) {
		const map = mapOf();
		if (at === 0 || !frame || !map) return;
		const x = (spot.x / 100) * map.offsetWidth;
		const y = (spot.y / 100) * map.offsetHeight;
		const margin = 48;
		if (x < frame.scrollLeft + margin || x > frame.scrollLeft + frame.clientWidth - margin) {
			frame.scrollLeft = x - frame.clientWidth / 2;
		}
		if (y < frame.scrollTop + margin || y > frame.scrollTop + frame.clientHeight - margin) {
			frame.scrollTop = y - frame.clientHeight / 2;
		}
	}

	// ------------------------------------------------------------ keyboard

	/**
	 * Without JavaScript every country with a value is a tab stop. Once the page runs, the map
	 * is one tab stop and the arrow keys move between those countries.
	 */

	/** What the tooltip lists: each series that has a value here. */
	const valuesOf = (piece: Piece, m: MapModel) =>
		m.series.flatMap((s) => {
			const value = piece.values[s.index];
			return value === null ? [] : [{ series: s, value }];
		});

	const stops = $derived(active.live.filter(hasValue));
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
		if (!selectable || dragged) return;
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
		mapOf()?.querySelector<HTMLElement>(`[data-code="${to.code}"]`)?.focus({ preventScroll: true });
	}
</script>

<!-- A place with nothing to tint draws no cell: the land under it already shows. -->
{#snippet paths(piece: Piece, m: MapModel)}
	{#if piece.fill || !isPlace(piece)}
		<path
			class="spm-cells {piece.fill ? `spm-fill spm-s${slot(piece.fill.series)}` : ''}"
			d={piece.d}
			stroke-width={1 - m.gap}
			stroke-dasharray={CELL_DASH}
			style:--_t={piece.fill ? percent(piece.fill.t) : null}
		/>
	{/if}
	{#each piece.hatch as mark, i (mark.series)}
		<path
			class="spm-hatch spm-s{slot(mark.series)}"
			d={piece.hatchD[i]}
			stroke-width={HATCH_WIDTH}
			stroke-opacity={Math.round((0.55 + 0.45 * mark.t) * 100) / 100}
		/>
	{/each}
{/snippet}

{#snippet tip(piece: Piece, spot: { x: number; y: number }, m: MapModel)}
	<span
		class="spm-tip {tipSide(spot)}"
		aria-hidden="true"
		style:left="{spot.x}%"
		style:top="{spot.y}%"
	>
		{#if isPlace(piece) && placeTooltip}
			{@render placeTooltip(piece, m.series)}
		{:else if !isPlace(piece) && tooltip}
			{@render tooltip(piece, m.series)}
		{:else}
			<strong class="spm-tip-name">{piece.name}</strong>
			{#each valuesOf(piece, m) as row (row.series.index)}
				<span class="spm-tip-row">
					{#if m.series.length > 1 || row.series.label}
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
{#snippet valued(country: CountryModel, m: MapModel)}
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
			reveal(country.anchor);
			onhover?.(country);
		}}
		onblur={() => onhover?.(null)}
		onclick={() => pick(country)}
		onkeydown={(event) => keydown(event, country)}
	>
		{@render layer(country, m)}
		{@render tip(country, tipAt(country), m)}
	</div>
{/snippet}

<!-- One without is only named on hover: nothing for a keyboard or a screen reader to stop at. -->
{#snippet unvalued(country: CountryModel, m: MapModel)}
	<div
		class="spm-country"
		data-code={country.code}
		aria-hidden="true"
		onpointerenter={() => onhover?.(country)}
		onpointermove={(event) => follow(event, country)}
		onpointerleave={() => leave(country)}
	>
		{@render layer(country, m)}
		{@render tip(country, tipAt(country), m)}
	</div>
{/snippet}

<!-- A place is a cell with its own tooltip, over its country, whose name already says the total. -->
{#snippet spot(place: PlaceModel, m: MapModel)}
	<div
		class="spm-country spm-place"
		data-place={place.key}
		aria-hidden="true"
		onpointermove={(event) => follow(event, place)}
		onpointerleave={() => leave(place)}
	>
		{@render layer(place, m)}
		{@render tip(place, tipAt(place), m)}
	</div>
{/snippet}

{#snippet layer(piece: Piece, m: MapModel)}
	<svg
		viewBox="0 0 {m.cols} {m.rows}"
		preserveAspectRatio="none"
		aria-hidden="true"
		focusable="false"
	>
		<path class="spm-hit" d={piece.d} />
		{@render paths(piece, m)}
	</svg>
{/snippet}

<!-- One grid, drawn. A map has one of these, or one per zoom level until the page runs. -->
{#snippet sheet(view: View, m: MapModel)}
	<div class="spm-map {view.at}" style:aspect-ratio="{m.cols} / {m.rows}">
		{#if view.stillLand || view.stillMarked.length || view.stillPlaces.length}
			<svg
				class="spm-still"
				viewBox="0 0 {m.cols} {m.rows}"
				preserveAspectRatio="none"
				aria-hidden="true"
				focusable="false"
			>
				{#if view.stillLand}
					<path
						class="spm-cells"
						d={view.stillLand}
						stroke-width={1 - m.gap}
						stroke-dasharray={CELL_DASH}
					/>
				{/if}
				{#each view.stillMarked as country (country.code)}
					{@render paths(country, m)}
				{/each}
				{#each view.stillPlaces as place (place.key)}
					{@render paths(place, m)}
				{/each}
			</svg>
		{/if}

		{#each view.live as country (country.code)}
			{#if hasValue(country)}
				{@render valued(country, m)}
			{:else}
				{@render unvalued(country, m)}
			{/if}
		{/each}

		{#if m.borders}
			<svg
				class="spm-borders"
				viewBox="0 0 {m.cols} {m.rows}"
				preserveAspectRatio="none"
				aria-hidden="true"
				focusable="false"
			>
				<path d={m.borders} />
			</svg>
		{/if}

		{#each view.livePlaces as place (place.key)}
			{@render spot(place, m)}
		{/each}
	</div>
{/snippet}

<div
	role="group"
	aria-label={title}
	{...rest}
	class="spm {model.shape === 'round' ? 'spm-round' : ''} {zoomable ? 'spm-zoomable' : ''} {running
		? ''
		: 'spm-static'} {className}"
	style="{colours} {widths} {style}"
>
	{#if zoomable}
		<!-- The radios come first, as siblings of the frame, so that CSS alone can zoom it. -->
		{#each levels as level, i (i)}
			<input
				class="spm-zi spm-zi-{i}"
				type="radio"
				name="{uid}-zoom"
				id="{uid}-zoom-{i}"
				value={level.zoom}
				checked={at === i}
				aria-label="Zoom {times(level.zoom)}"
				onchange={() => (zoom = level.zoom)}
			/>
		{/each}
		<div class="spm-zoom" aria-hidden="true">
			{#each levels as level, i (i)}
				<label class="spm-zl spm-zl-{i}" for="{uid}-zoom-{i}">{times(level.zoom)}</label>
			{/each}
		</div>
	{/if}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="spm-frame {dragging ? 'spm-dragging' : ''}"
		bind:this={frame}
		style:aspect-ratio={zoomable ? `${base.cols} / ${base.rows}` : null}
		onscroll={see}
		onpointerdown={press}
		onpointermove={drag}
		onpointerup={release}
		onpointercancel={release}
	>
		{#each views as view (view.index)}
			{@render sheet(view, view.model)}
		{/each}
	</div>

	{#if legend}
		{#each views as view (view.index)}
			<PixelMapLegend series={view.model.series} {mixedLabel} class={view.at} />
		{/each}
	{/if}
</div>

<style>
	.spm {
		/* What a page may set, on the map or on anything around it, and what it gets if it doesn't. */
		--_land: var(--spm-land, light-dark(#e4e6ea, #2c3038));
		--_outline: var(--spm-outline, light-dark(#16181d, #f4f5f7));
		--_border: var(--spm-border, light-dark(#6b7280, #8b93a1));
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
		/* As wide as its frame, times the zoom of the checked level. */
		width: calc(var(--_z, 1) * 100%);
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

	/* The lines between countries, in cell units like everything else. */
	.spm-borders path {
		stroke: var(--_border);
		stroke-width: var(--spm-border-width, 0.2);
		stroke-linecap: square;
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
	.spm-selected > svg,
	/* A place stays above its country when that country is the one lit up. */
	.spm-place > svg {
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

	/* ---------------------------------------------------------------- zoom */

	.spm-zoomable {
		position: relative;
	}

	/* The radios are there for the keyboard and for CSS; the labels are what is seen. */
	.spm-zi {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		border: 0;
		overflow: hidden;
		clip-path: inset(50%);
		appearance: none;
	}

	.spm-zoom {
		display: flex;
		justify-content: flex-end;
		gap: 2px;
		margin-bottom: 6px;
		font-size: var(--spm-tip-font-size, 12px);
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}

	.spm-zl {
		padding: 4px 7px;
		border-radius: var(--spm-tip-radius, 4px);
		cursor: pointer;
		user-select: none;
		opacity: 0.65;
	}

	.spm-zl:hover {
		opacity: 1;
	}

	.spm-zi-0:checked ~ .spm-zoom .spm-zl-0,
	.spm-zi-1:checked ~ .spm-zoom .spm-zl-1,
	.spm-zi-2:checked ~ .spm-zoom .spm-zl-2,
	.spm-zi-3:checked ~ .spm-zoom .spm-zl-3,
	.spm-zi-4:checked ~ .spm-zoom .spm-zl-4,
	.spm-zi-5:checked ~ .spm-zoom .spm-zl-5 {
		background: var(--_tip-bg);
		color: var(--_tip-color);
		opacity: 1;
	}

	.spm-zi-0:focus-visible ~ .spm-zoom .spm-zl-0,
	.spm-zi-1:focus-visible ~ .spm-zoom .spm-zl-1,
	.spm-zi-2:focus-visible ~ .spm-zoom .spm-zl-2,
	.spm-zi-3:focus-visible ~ .spm-zoom .spm-zl-3,
	.spm-zi-4:focus-visible ~ .spm-zoom .spm-zl-4,
	.spm-zi-5:focus-visible ~ .spm-zoom .spm-zl-5 {
		outline: 2px solid var(--_outline);
		outline-offset: 1px;
	}

	/* Zoomed in, the frame keeps the map's size at the first level and scrolls the map inside it. */
	:is(.spm-zi-1, .spm-zi-2, .spm-zi-3, .spm-zi-4, .spm-zi-5):checked ~ .spm-frame {
		overflow: auto;
		scrollbar-width: thin;
		cursor: grab;
		user-select: none;
	}

	/* Each level's zoom is written on the map as --_z1 to --_z5; the checked radio picks one. */
	.spm-zi-1:checked ~ .spm-frame {
		--_z: var(--_z1);
	}

	.spm-zi-2:checked ~ .spm-frame {
		--_z: var(--_z2);
	}

	.spm-zi-3:checked ~ .spm-frame {
		--_z: var(--_z3);
	}

	.spm-zi-4:checked ~ .spm-frame {
		--_z: var(--_z4);
	}

	.spm-zi-5:checked ~ .spm-frame {
		--_z: var(--_z5);
	}

	/*
	 * With a grid per level in the page, only the checked level's shows, and its legend with it.
	 * A grid that is alone in the page is drawn at every level, so nothing of it is hidden.
	 */
	.spm-zi-0:checked ~ .spm-frame > .spm-map:not(.spm-at-0),
	.spm-zi-0:checked ~ :global(.spm-legend:not(.spm-at-0)),
	.spm-zi-1:checked ~ .spm-frame > .spm-map:not(.spm-at-1),
	.spm-zi-1:checked ~ :global(.spm-legend:not(.spm-at-1)),
	.spm-zi-2:checked ~ .spm-frame > .spm-map:not(.spm-at-2),
	.spm-zi-2:checked ~ :global(.spm-legend:not(.spm-at-2)),
	.spm-zi-3:checked ~ .spm-frame > .spm-map:not(.spm-at-3),
	.spm-zi-3:checked ~ :global(.spm-legend:not(.spm-at-3)),
	.spm-zi-4:checked ~ .spm-frame > .spm-map:not(.spm-at-4),
	.spm-zi-4:checked ~ :global(.spm-legend:not(.spm-at-4)),
	.spm-zi-5:checked ~ .spm-frame > .spm-map:not(.spm-at-5),
	.spm-zi-5:checked ~ :global(.spm-legend:not(.spm-at-5)) {
		display: none;
	}

	.spm-frame.spm-dragging {
		cursor: grabbing;
	}

	/*
	 * Until the page runs, a tooltip can't follow the pointer, and zoomed in a large country's
	 * anchor is often out of view. So there it is pinned to the corner of what shows: each
	 * country's box covers the whole map, and its tooltip sticks inside the frame.
	 */
	.spm-static
		:is(.spm-zi-1, .spm-zi-2, .spm-zi-3, .spm-zi-4, .spm-zi-5):checked
		~ .spm-frame
		.spm-country {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.spm-static
		:is(.spm-zi-1, .spm-zi-2, .spm-zi-3, .spm-zi-4, .spm-zi-5):checked
		~ .spm-frame
		.spm-tip {
		position: sticky;
		left: 8px !important;
		top: 8px !important;
		width: max-content;
		transform: none;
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

		.spm-borders path {
			stroke: Canvas;
		}

		.spm-tip {
			border: 1px solid CanvasText;
		}
	}
</style>
