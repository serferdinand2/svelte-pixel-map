<script lang="ts">
	import { PixelMap, type CountryModel, type CountryValues } from '#lib';

	const users: CountryValues = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540, IN: 480 };

	let selected = $state<string | null>(null);
	let name = $state('');

	function onselect(country: CountryModel | null) {
		name = country?.name ?? '';
	}

	function clear() {
		selected = null;
		name = '';
	}
</script>

<PixelMap data={users} label="Active users" selectable bind:selected {onselect} />

<p>
	{#if selected}
		{name} ({selected}): {users[selected]} active users
	{:else}
		Click a country, or press Tab and then Enter.
	{/if}
</p>
<button type="button" onclick={clear} disabled={!selected}>Clear</button>
