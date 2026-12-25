<script lang="ts">
	import { PixelMap, type CountryModel } from '#lib';

	const users = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540, IN: 480, BR: 455, CA: 390 };
	const total = Object.values(users).reduce((sum, n) => sum + n, 0);

	function share(value: number | null) {
		if (value === null) return 'No active users yet';
		return `${Math.round((value / total) * 100)}% of all active users`;
	}
</script>

<PixelMap data={users} label="Active users" scale="sqrt">
	{#snippet tooltip(country: CountryModel)}
		<strong>{country.name}</strong>
		<span>{share(country.values[0])}</span>
	{/snippet}
</PixelMap>
