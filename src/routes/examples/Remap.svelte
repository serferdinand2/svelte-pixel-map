<script lang="ts">
	import { PixelMap } from '#lib';

	// This data counts Greenland's users as Denmark's.
	const users = { DK: 410, NO: 260, SE: 520, FI: 140, IS: 30 };

	let merged = $state(true);
</script>

<label>
	<input type="checkbox" bind:checked={merged} />
	Draw Greenland as part of Denmark
</label>

<PixelMap
	data={users}
	label="Active users"
	scale="sqrt"
	remap={merged ? { GL: 'DK' } : undefined}
/>
