<script lang="ts" module>
	import type { HTMLAttributes } from 'svelte/elements';
	import type { LegendStop, SeriesModel } from './types.js';

	export interface PixelMapLegendProps extends HTMLAttributes<HTMLDivElement> {
		/** The series as the map worked them out: `createMapModel(...).series`. */
		series: SeriesModel[];
		/** The line about hatching, shown with two or more series. */
		mixedLabel?: string;
	}
</script>

<script lang="ts">
	import { PALETTE } from './core/constants.js';

	let {
		series,
		mixedLabel = 'Striped: another one is here too',
		class: className = '',
		style = '',
		...rest
	}: PixelMapLegendProps = $props();

	const slot = (index: number) => (index % PALETTE.length) + 1;
	const percent = (t: number) => `${Math.round(t * 1000) / 10}%`;

	/** A colour given as a prop, for a legend that stands apart from its map. */
	const colours = $derived(
		series
			.filter((s) => s.color)
			.map((s) => `--spm-series-${slot(s.index)}: ${s.color};`)
			.join(' ')
	);

	/** What a swatch covers, for whoever hovers it. */
	function range(s: SeriesModel, stop: LegendStop) {
		if (stop.from === null || stop.to === null) return undefined;
		return stop.from === stop.to
			? s.format(stop.from)
			: `${s.format(stop.from)} to ${s.format(stop.to)}`;
	}

	/** The hatching sample borrows the first series' colours: two, or three for the cross. */
	const mixed = $derived(series.length > 1 ? series.slice(0, 3) : null);
</script>

<div {...rest} class="spm-legend {className}" style="{colours} {style}">
	{#each series as s (s.index)}
		<div class="spm-legend-series">
			{#if s.label}<span class="spm-legend-label">{s.label}</span>{/if}
			{#if s.hasData}<span class="spm-legend-end">{s.format(s.min)}</span>{/if}
			<span class="spm-ramp" aria-hidden="true">
				{#each s.stops as stop, i (i)}
					<i
						class="spm-swatch spm-s{slot(s.index)}"
						style:--_t={percent(stop.t)}
						title={range(s, stop)}
					></i>
				{/each}
			</span>
			{#if s.hasData}<span class="spm-legend-end">{s.format(s.max)}</span>{/if}
		</div>
	{/each}
	{#if mixed}
		<div class="spm-legend-series">
			<svg class="spm-mixed" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
				<rect class="spm-s{slot(mixed[0].index)}" width="12" height="12" />
				<path class="spm-s{slot(mixed[1].index)}" d="M1 11L11 1" />
				{#if mixed[2]}<path class="spm-s{slot(mixed[2].index)}" d="M1 1L11 11" />{/if}
			</svg>
			<span class="spm-legend-label">{mixedLabel}</span>
		</div>
	{/if}
</div>

<style>
	.spm-legend {
		/* The same names the map reads, so a legend apart from its map follows the same theme. */
		--_land: var(--spm-land, light-dark(#e4e6ea, #2c3038));
		--_s1: var(--spm-series-1, light-dark(#257de0, #338ced));
		--_s2: var(--spm-series-2, light-dark(#f47230, #e76624));
		--_s3: var(--spm-series-3, light-dark(#00b894, #00a888));
		--_s4: var(--spm-series-4, light-dark(#f2a600, #d28e05));
		--_s5: var(--spm-series-5, light-dark(#ee7fac, #e24d8b));
		--_s6: var(--spm-series-6, light-dark(#008a17, #0aac23));
		--_s7: var(--spm-series-7, light-dark(#6a4ce2, #9887ef));
		--_s8: var(--spm-series-8, light-dark(#ec4647, #eb6263));

		display: flex;
		flex-wrap: wrap;
		gap: 6px 20px;
		margin-top: 10px;
		font-size: 12px;
		line-height: 1.35;
	}

	.spm-legend-series {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.spm-legend-label {
		font-weight: 600;
	}

	.spm-legend-end {
		font-variant-numeric: tabular-nums;
		opacity: 0.75;
	}

	.spm-ramp {
		display: flex;
		gap: 2px;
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

	.spm-swatch {
		width: 12px;
		height: 12px;
		background: color-mix(in oklab, var(--_c) var(--_t), var(--_land));
	}

	.spm-mixed {
		flex: none;
		width: 12px;
		height: 12px;
	}

	.spm-mixed rect {
		fill: color-mix(in oklab, var(--_c) 60%, var(--_land));
	}

	.spm-mixed path {
		fill: none;
		stroke: var(--_c);
		stroke-width: 2.4;
	}

	@media (forced-colors: active) {
		.spm-swatch {
			border: 1px solid CanvasText;
		}
	}
</style>
