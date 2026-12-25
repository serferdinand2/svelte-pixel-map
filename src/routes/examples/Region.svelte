<script lang="ts">
	import { PixelMap } from '#lib';

	// The United States is out of view, so it is left out of the scale too.
	const users = { DE: 920, GB: 760, FR: 610, RS: 540, ES: 350, IT: 330, US: 1840 };
</script>

<!-- [west, south, east, north], in degrees -->
<PixelMap data={users} label="Active users" bounds={[-12, 34, 46, 72]} legend />
