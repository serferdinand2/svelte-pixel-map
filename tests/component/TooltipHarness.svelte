<script lang="ts">
	import PixelMap from '../../src/lib/PixelMap.svelte';
	import type { CountryModel, CountryValues, PixelGrid } from '../../src/lib/types.js';

	let { grid, data }: { grid: PixelGrid; data: CountryValues } = $props();
</script>

<PixelMap {grid} {data}>
	{#snippet tooltip(country: CountryModel)}
		<em class="custom">Custom {country.code} {country.name}</em>
	{/snippet}
</PixelMap>
