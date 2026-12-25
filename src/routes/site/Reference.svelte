<script lang="ts">
	import { CSS_PROPS, EXPORTS, PROPS, SERIES_FIELDS, parts, type Row } from './reference';

	interface GridFacts {
		path: string;
		use: string;
		step: number;
		cols: number;
		rows: number;
		west: number;
		north: number;
		south: number;
		countries: number;
		forced: number;
	}

	let { grids }: { grids: GridFacts[] } = $props();

	const degrees = (value: number, positive: string, negative: string) =>
		`${Math.abs(value)}°${value < 0 ? negative : positive}`;
</script>

{#snippet rich(text: string)}
	{#each parts(text) as part, i (i)}
		{#if part.code}<code>{part.text}</code>{:else}{part.text}{/if}
	{/each}
{/snippet}

{#snippet rows(list: Row[])}
	<table>
		<thead>
			<tr>
				<th scope="col">Name</th>
				<th scope="col">Type</th>
				<th scope="col">Default</th>
				<th scope="col">What it does</th>
			</tr>
		</thead>
		<tbody>
			{#each list as row (row.name)}
				<tr>
					<th scope="row" data-label="Name">
						{#if row.name.includes(' ')}{row.name}{:else}<code>{row.name}</code>{/if}
					</th>
					<td data-label="Type"><code class="type">{row.type}</code></td>
					<td data-label="Default">{@render rich(row.default || '–')}</td>
					<td data-label="What it does">{@render rich(row.description)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/snippet}

<h3 id="props">PixelMap props</h3>
{@render rows(PROPS)}

<h3 id="series-fields">Series fields</h3>
<p>Each entry of <code>series</code>.</p>
{@render rows(SERIES_FIELDS)}

<h3 id="css">CSS custom properties</h3>
<p>
	Set them on the map or on anything around it. Each default pairs a light and a dark colour through <code>
		light-dark()
	</code>, so the map follows the <code>color-scheme</code> it sits in. A <code>color</code> given
	as a prop wins over <code>--spm-series-*</code>.
</p>
<table>
	<thead>
		<tr>
			<th scope="col">Property</th>
			<th scope="col">Default</th>
			<th scope="col">What it colours</th>
		</tr>
	</thead>
	<tbody>
		{#each CSS_PROPS as row (row.name)}
			<tr>
				<th scope="row" data-label="Property"><code>{row.name}</code></th>
				<td data-label="Default"><code class="type">{row.default}</code></td>
				<td data-label="What it colours">{@render rich(row.description || 'The next series.')}</td>
			</tr>
		{/each}
	</tbody>
</table>

<h3 id="exports">Exports</h3>
<p>Everything comes from <code>svelte-pixel-map</code>, except the two extra grids.</p>
<table>
	<thead>
		<tr>
			<th scope="col">Export</th>
			<th scope="col">Signature</th>
			<th scope="col">What it is</th>
		</tr>
	</thead>
	<tbody>
		{#each EXPORTS as row (row.name)}
			<tr>
				<th scope="row" data-label="Export">
					{#if row.name === 'types'}Types{:else}<code>{row.name}</code>{/if}
				</th>
				<td data-label="Signature"><code class="type">{row.signature}</code></td>
				<td data-label="What it is">{@render rich(row.description)}</td>
			</tr>
		{/each}
	</tbody>
</table>

<h3 id="grids">Grids</h3>
<p>
	All three are equirectangular: square cells of a fixed number of degrees. The left edge is at
	{degrees(grids[0].west, 'E', 'W')}, which keeps Russia's far east on the right. Antarctica is
	south of every grid. Import a grid and pass it as <code>grid</code>.
</p>
<table>
	<thead>
		<tr>
			<th scope="col">Import</th>
			<th scope="col">Cell</th>
			<th scope="col">Cells</th>
			<th scope="col">Covers</th>
			<th scope="col">Countries</th>
			<th scope="col">For</th>
		</tr>
	</thead>
	<tbody>
		{#each grids as grid (grid.path)}
			<tr>
				<th scope="row" data-label="Import"><code>{grid.path}</code></th>
				<td data-label="Cell">{grid.step}°</td>
				<td data-label="Cells">{grid.cols} × {grid.rows}</td>
				<td data-label="Covers">
					{degrees(grid.north, 'N', 'S')} to {degrees(grid.south, 'N', 'S')}
				</td>
				<td data-label="Countries">{grid.countries}, {grid.forced} given one cell</td>
				<td data-label="For">{@render rich(grid.use)}</td>
			</tr>
		{/each}
	</tbody>
</table>
<p class="note">
	The counts are read from the grid files when this page is built. A country too small to win a cell
	by area is given one, so that it can still be seen and hovered. The coarse grid is a sketch: there
	the smallest countries sit near their place, up to two cells off.
</p>

<style>
	h3 {
		margin: 2.75rem 0 0.75rem;
		font-size: 1.25rem;
		font-weight: 650;
		letter-spacing: -0.01em;
	}

	h3:first-child {
		margin-top: 0;
	}

	p {
		max-width: 44rem;
		margin: 0 0 1rem;
	}

	.note {
		margin-top: 0.75rem;
		color: var(--muted);
		font-size: 0.875rem;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.875rem;
		line-height: 1.5;
	}

	th,
	td {
		padding: 0.6rem 1rem 0.6rem 0;
		border-bottom: 1px solid var(--rule);
		text-align: left;
		vertical-align: top;
	}

	thead th {
		padding-top: 0;
		color: var(--muted);
		font-weight: 600;
		white-space: nowrap;
	}

	tbody th {
		font-weight: 400;
		white-space: nowrap;
	}

	tbody th code {
		font-weight: 600;
	}

	code {
		font-size: 0.8125rem;
	}

	.type {
		color: var(--muted);
		overflow-wrap: anywhere;
	}

	td:last-child {
		min-width: 16rem;
	}

	/* On a narrow screen each row becomes a block, each cell named by its column. */
	@media (max-width: 44rem) {
		table,
		tbody,
		tr,
		th,
		td {
			display: block;
		}

		thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		tr {
			padding: 0.75rem 0;
			border-bottom: 1px solid var(--rule);
		}

		th,
		td {
			padding: 0.1rem 0;
			border: 0;
		}

		tbody th {
			white-space: normal;
		}

		td:last-child {
			min-width: 0;
		}

		td::before {
			content: attr(data-label) ': ';
			color: var(--muted);
		}
	}
</style>
