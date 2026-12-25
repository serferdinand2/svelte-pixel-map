<script lang="ts">
	import { PixelMap, type MapPoint } from '#lib';
	import worldFine from '#lib/grids/world-fine.js';
	import worldFiner from '#lib/grids/world-finer.js';
	import worldFinest from '#lib/grids/world-finest.js';

	// A value at a place: each point lights up the one cell it falls in.
	const users: MapPoint[] = [
		{ lon: -0.13, lat: 51.51, value: 540, label: 'London' },
		{ lon: 2.35, lat: 48.86, value: 410, label: 'Paris' },
		{ lon: 13.4, lat: 52.52, value: 380, label: 'Berlin' },
		{ lon: 20.46, lat: 44.82, value: 390, label: 'Belgrade' },
		{ lon: 19.83, lat: 45.27, value: 150, label: 'Novi Sad' },
		{ lon: 21.01, lat: 52.23, value: 270, label: 'Warsaw' },
		{ lon: 12.5, lat: 41.9, value: 170, label: 'Rome' },
		{ lon: -3.7, lat: 40.42, value: 210, label: 'Madrid' },
		{ lon: 18.07, lat: 59.33, value: 180, label: 'Stockholm' },
		{ lon: 28.98, lat: 41.01, value: 150, label: 'Istanbul' }
	];
</script>

<!-- Each zoom level draws the next finer grid: more cells, and each place more exactly. -->
<PixelMap
	grid={worldFine}
	detail={[worldFiner, worldFinest]}
	bounds={[-12, 34, 46, 72]}
	points={users}
	label="Active users"
	scale="sqrt"
	borders
	zoomable
	legend
/>
