<script lang="ts">
	import {
		createMapModel,
		PixelMap,
		PALETTE,
		world,
		type CellShape,
		type CountryModel,
		type PixelGrid,
		type Precision,
		type ScaleType
	} from '#lib';
	import Code from './Code.svelte';
	import Segmented from './Segmented.svelte';
	import {
		finerThan,
		loadGrid,
		mapProps,
		playgroundCode,
		REGIONS,
		round,
		SERIES,
		type GridName,
		type Interactive,
		type RegionName,
		type Settings,
		type Source
	} from './playground';

	let count = $state(2);
	let colours = $state<(string | null)[]>([null, null, null]);
	let scale = $state<ScaleType>('sqrt');
	let steps = $state(5);
	let gap = $state(0.14);
	let shape = $state<CellShape>('square');
	let gridName = $state<GridName>('default');
	let region = $state<RegionName>('world');
	let interactive = $state<Interactive>('all');
	let legend = $state(true);
	let selectable = $state(false);
	let source = $state<Source>('countries');
	let precision = $state<Precision>('cell');
	let borders = $state(false);
	let zoomable = $state(false);

	let selected = $state<string | null>(null);
	let hovered = $state<CountryModel | null>(null);
	let width = $state(0);

	const settings: Settings = $derived({
		count,
		colours,
		scale,
		steps,
		gap,
		shape,
		grid: gridName,
		region,
		interactive,
		legend,
		selectable,
		source,
		precision,
		borders,
		zoomable
	});
	const props = $derived(mapProps(settings));
	const code = $derived(playgroundCode(settings));

	let grids = $state.raw<Partial<Record<GridName, PixelGrid>>>({ default: world });
	let loading = $state(false);
	let failed = $state(false);

	/** Fetches the grids that aren't here yet: the one picked, and with zoom every finer one. */
	function fetchGrids(names: GridName[]) {
		const missing = names.filter(
			(name): name is Exclude<GridName, 'default'> => name !== 'default' && !grids[name]
		);
		if (!missing.length) return;
		loading = true;
		failed = false;
		Promise.all(missing.map((name) => loadGrid(name)))
			.then((loaded) => {
				const next = { ...grids };
				missing.forEach((name, index) => (next[name] = loaded[index]));
				grids = next;
			})
			.catch(() => (failed = true))
			.finally(() => (loading = false));
	}

	function chooseGrid(name: GridName) {
		gridName = name;
		fetchGrids(zoomable ? [name, ...finerThan(name)] : [name]);
	}

	function toggleZoom() {
		if (zoomable) fetchGrids(finerThan(gridName));
	}

	const grid = $derived(grids[gridName] ?? world);
	/** With zoom, each finer grid is a level: zooming in draws more cells, not larger ones. */
	const detail = $derived(
		zoomable ? finerThan(gridName).flatMap((name) => grids[name] ?? []) : undefined
	);
	const regionOptions = (Object.keys(REGIONS) as RegionName[]).map((value) => ({
		value,
		label: REGIONS[value].label
	}));
	// With a region, fewer cells are drawn: the model says how many.
	const drawn = $derived(
		props.bounds ? createMapModel({ grid, series: [], bounds: props.bounds }) : grid
	);
	const cell = $derived(width ? round(width / drawn.cols) : null);

	function setColour(index: number, value: string | null) {
		colours[index] = value;
	}

	function toggleSelectable() {
		if (!selectable) selected = null;
	}
</script>

<div class="playground">
	<div class="stage">
		<!-- A tall region is held to most of the screen's height. -->
		<div
			class="map"
			bind:clientWidth={width}
			style:max-width="calc(75svh * {drawn.cols} / {drawn.rows})"
		>
			<PixelMap
				{...props}
				{grid}
				{detail}
				bind:selected
				title="Playground map"
				onhover={(country: CountryModel | null) => (hovered = country)}
			/>
		</div>
		<dl class="status">
			<div>
				<dt>Pointing at</dt>
				<dd>{hovered?.name ?? 'nothing'}</dd>
			</div>
			{#if selectable}
				<div>
					<dt>Selected</dt>
					<dd>{selected ?? 'none'}</dd>
				</div>
			{/if}
			{#if cell}
				<div>
					<dt>One cell</dt>
					<dd>{cell} px</dd>
				</div>
			{/if}
		</dl>
		<p class="loading" role="status">
			{#if loading}
				Loading the grid…
			{:else if failed}
				The grid didn't load. Check the connection and pick it again.
			{/if}
		</p>
		<p class="narrow">
			On a narrow screen a cell is only a few pixels wide. A region or the coarse grid is easier to
			read here, and the map fills more of the screen with the phone turned sideways.
		</p>
	</div>

	<div class="controls">
		<Segmented
			legend="Series"
			name="pg-count"
			options={[
				{ value: 1, label: 'One' },
				{ value: 2, label: 'Two' },
				{ value: 3, label: 'Three' }
			]}
			bind:value={count}
		/>
		<ul class="series" aria-label="Series colours">
			{#each SERIES.slice(0, count) as s, i (s.name)}
				<li>
					<label>
						<input
							type="color"
							bind:value={() => colours[i] ?? PALETTE[i].light, (value) => setColour(i, value)}
						/>
						<span>{s.label}</span>
					</label>
					{#if colours[i]}
						<button type="button" class="reset" onclick={() => setColour(i, null)}>
							Use the palette's
						</button>
					{:else}
						<span class="hint">Palette colour</span>
					{/if}
				</li>
			{/each}
		</ul>

		<Segmented
			legend="Values"
			name="pg-source"
			options={[
				{ value: 'countries', label: 'Per country' },
				{ value: 'places', label: 'Per place' }
			]}
			bind:value={source}
		/>
		{#if source === 'places'}
			<Segmented
				legend="Precision"
				name="pg-precision"
				options={[
					{ value: 'cell', label: 'Their cells' },
					{ value: 'country', label: 'Whole countries' }
				]}
				bind:value={precision}
			/>
		{/if}

		<Segmented
			legend="Scale"
			name="pg-scale"
			options={[
				{ value: 'linear', label: 'Linear' },
				{ value: 'sqrt', label: 'Sqrt' },
				{ value: 'log', label: 'Log' },
				{ value: 'quantile', label: 'Quantile' }
			]}
			bind:value={scale}
		/>

		<label class="range">
			<span class="name">Steps</span>
			<output>{steps === 0 ? '0, continuous' : steps === 1 ? '1, marks only' : steps}</output>
			<input type="range" min="0" max="9" step="1" bind:value={steps} />
		</label>

		<label class="range">
			<span class="name">Gap</span>
			<output>{round(gap)}</output>
			<input type="range" min="0" max="0.5" step="0.02" bind:value={gap} />
		</label>

		<Segmented
			legend="Cells"
			name="pg-shape"
			options={[
				{ value: 'square', label: 'Square' },
				{ value: 'round', label: 'Round' }
			]}
			bind:value={shape}
		/>

		<Segmented
			legend="Grid"
			name="pg-grid"
			options={[
				{ value: 'coarse', label: 'Coarse, 3°' },
				{ value: 'default', label: 'Default, 2°' },
				{ value: 'fine', label: 'Fine, 1°' },
				{ value: 'finer', label: 'Finer, 0.5°' },
				{ value: 'finest', label: 'Finest, 0.25°' }
			]}
			bind:value={() => gridName, chooseGrid}
		/>

		<Segmented legend="Region" name="pg-region" options={regionOptions} bind:value={region} />

		<Segmented
			legend="Interactive countries"
			name="pg-interactive"
			options={[
				{ value: 'all', label: 'All' },
				{ value: 'data', label: 'With data' },
				{ value: 'none', label: 'None' }
			]}
			bind:value={interactive}
		/>

		<div class="checks">
			<label><input type="checkbox" bind:checked={legend} /> Legend</label>
			<label><input type="checkbox" bind:checked={borders} /> Borders</label>
			<label>
				<input type="checkbox" bind:checked={zoomable} onchange={toggleZoom} /> Zoom
			</label>
			<label>
				<input type="checkbox" bind:checked={selectable} onchange={toggleSelectable} />
				Selectable
			</label>
		</div>
	</div>

	<div class="code">
		<Code {code} file="Map.svelte" />
	</div>
</div>

<style>
	.playground {
		display: grid;
		grid-template-areas: 'stage' 'controls' 'code';
		gap: 1.5rem;
	}

	@media (min-width: 60rem) {
		.playground {
			grid-template-columns: 16.5rem minmax(0, 1fr);
			grid-template-areas: 'controls stage' 'controls code';
			align-items: start;
			gap: 1.75rem 2.5rem;
		}
	}

	.stage {
		grid-area: stage;
		min-width: 0;
	}

	.controls {
		grid-area: controls;
		display: grid;
		gap: 1.25rem;
	}

	.code {
		grid-area: code;
		min-width: 0;
	}

	.status {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.5rem;
		min-height: 1.5em;
		margin: 0.75rem 0 0;
		color: var(--muted);
		font-size: 0.875rem;
	}

	.status div {
		display: flex;
		gap: 0.4rem;
	}

	.status dt::after {
		content: ':';
	}

	.status dd {
		margin: 0;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	.loading {
		margin: 0.25rem 0 0;
		color: var(--muted);
		font-size: 0.875rem;
	}

	.loading:empty {
		display: none;
	}

	.narrow {
		display: none;
		margin: 0.75rem 0 0;
		color: var(--muted);
		font-size: 0.875rem;
	}

	@media (max-width: 40rem) {
		.narrow {
			display: block;
		}
	}

	.series {
		display: grid;
		gap: 0.5rem;
		margin: -0.5rem 0 0;
		padding: 0;
		list-style: none;
	}

	.series li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		font-size: 0.875rem;
	}

	.series label {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	input[type='color'] {
		width: 2.25rem;
		height: 1.75rem;
		padding: 2px;
		border: 1px solid var(--rule);
		border-radius: 6px;
		background: var(--paper);
		cursor: pointer;
	}

	.hint {
		color: var(--muted);
		font-size: 0.8125rem;
	}

	.reset {
		padding: 0;
		border: 0;
		background: none;
		color: var(--accent);
		font: inherit;
		font-size: 0.8125rem;
		text-decoration: underline;
		text-underline-offset: 0.2em;
		cursor: pointer;
	}

	.range {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.35rem;
		font-size: 0.875rem;
	}

	.range .name {
		font-weight: 600;
	}

	.range output {
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}

	.range input {
		grid-column: 1 / -1;
		width: 100%;
		margin: 0;
		accent-color: var(--accent);
	}

	.checks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.5rem;
		font-size: 0.875rem;
	}

	.checks label {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		cursor: pointer;
	}

	.checks input {
		width: 1rem;
		height: 1rem;
		margin: 0;
		accent-color: var(--accent);
	}
</style>
