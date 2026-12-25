<!-- How to read a country with one, two and three series, drawn by the component on a 4 × 4 grid. -->
<script lang="ts">
	import { PixelMap, type PixelGrid, type Series } from '#lib';

	const grid: PixelGrid = {
		cols: 4,
		rows: 4,
		step: 1,
		west: 0,
		north: 4,
		countries: {
			AA: { name: 'A country', runs: [0, 0, 4, 1, 0, 4, 2, 0, 4, 3, 0, 4], anchor: [1, 1] }
		}
	};

	const LABELS = ['Active', 'Trial', 'Churned'];
	const series = (count: number): Series[] =>
		LABELS.slice(0, count).map((label, i) => ({ label, data: { AA: 10 - i * 3 }, max: 10 }));

	const KEYS = [
		{ count: 1, text: 'One series: the country is tinted.' },
		{ count: 2, text: 'Two: the stronger one tints it, the other adds strokes rising right.' },
		{ count: 3, text: 'Three: the third adds strokes falling right, so the two cross.' }
	];
</script>

<ul class="key">
	{#each KEYS as key (key.count)}
		<li>
			<div class="swatch" aria-hidden="true">
				<PixelMap {grid} series={series(key.count)} steps={0} gap={0.1} interactive="none" />
			</div>
			<span>{key.text}</span>
		</li>
	{/each}
</ul>

<style>
	.key {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		gap: 0.5rem;
		align-content: start;
		color: var(--muted);
		font-size: 0.8125rem;
		line-height: 1.4;
	}

	.swatch {
		width: 4.5rem;
	}
</style>
