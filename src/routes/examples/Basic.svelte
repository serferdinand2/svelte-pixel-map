<script lang="ts">
	import { PixelMap } from '#lib';

	// A value per country, keyed by ISO 3166-1 alpha-2 code.
	const users = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540, IN: 480, BR: 455, CA: 390 };
</script>

<PixelMap data={users} label="Active users" color="#7c3aed" legend />
