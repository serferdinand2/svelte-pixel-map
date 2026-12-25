<script lang="ts">
	import { PixelMap } from '#lib';

	const users = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540, IN: 480, BR: 455, CA: 390 };
</script>

<div class="map">
	<PixelMap data={users} label="Active users" scale="sqrt" legend />
</div>

<style>
	.map {
		/* light-dark() picks the first colour in a light scheme, the second in a dark one. */
		--spm-series-1: light-dark(#0f766e, #2dd4bf);
		--spm-land: light-dark(#e9e4da, #2e2a25);
		--spm-outline: light-dark(#7c2d12, #fdba74);
		--spm-tip-bg: light-dark(#7c2d12, #fdba74);
		--spm-tip-color: light-dark(#fff7ed, #431407);
		--spm-tip-radius: 0;
	}
</style>
