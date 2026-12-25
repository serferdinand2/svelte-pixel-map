<script lang="ts">
	import { PixelMap } from '#lib';

	const active = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540, IN: 480, BR: 455, JP: 170 };
	const trial = { US: 420, IN: 610, BR: 380, ID: 260, NG: 240, MX: 190, DE: 100, GB: 90 };
	const churned = { US: 310, RU: 280, CN: 190, BR: 170, IN: 160, GB: 120, DE: 110, JP: 65 };
</script>

<PixelMap
	series={[
		{ label: 'Active', data: active },
		{ label: 'Trial', data: trial },
		{ label: 'Churned', data: churned }
	]}
	scale="sqrt"
	legend
/>
