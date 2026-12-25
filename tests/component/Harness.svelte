<script lang="ts">
	import PixelMap, { type PixelMapProps } from '../../src/lib/PixelMap.svelte';

	let { selected = $bindable(null), ...rest }: PixelMapProps = $props();
</script>

<PixelMap {...rest} bind:selected selectable />
<output data-testid="selected">{selected ?? 'none'}</output>
