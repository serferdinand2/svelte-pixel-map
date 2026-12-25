# svelte-pixel-map

[![npm](https://img.shields.io/npm/v/svelte-pixel-map)](https://www.npmjs.com/package/svelte-pixel-map)
[![CI](https://img.shields.io/github/actions/workflow/status/serferdinand2/svelte-pixel-map/ci.yml?branch=main&label=CI)](https://github.com/serferdinand2/svelte-pixel-map/actions/workflows/ci.yml)
[![licence](https://img.shields.io/npm/l/svelte-pixel-map)](LICENSE)

A world map for Svelte 5, drawn as a grid of square pixels: countries tinted by your data, several series at once with hatching, and a hover state that works without JavaScript.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/world-dark.svg">
  <img alt="A world map made of small squares. The United States, Germany, the United Kingdom, India and Brazil are a strong blue, other countries paler, the rest grey." src="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/world-light.svg" width="900">
</picture>

**[Demo and playground](https://serferdinand2.github.io/svelte-pixel-map/)**

- Each country's pixels take a shade of your colour, set by its value: `linear`, `sqrt`, `log`, `quantile` or a scale of your own, in steps or as a continuous ramp.
- Two or three measures at once: the strongest tints a country, the others are drawn over it as hatching and cross-hatching.
- Hovering or focusing a country outlines it and shows a tooltip, with CSS alone. With JavaScript the tooltip follows the pointer, the arrow keys move between countries, and countries can be picked.
- `bounds` zooms in on a region.
- Square pixels or round dots, three grid resolutions, a legend, and theming with CSS custom properties, light and dark included.
- `renderSvg` writes the same map as a static SVG file.
- No map SDK, no tiles and no runtime dependencies: the grids are worked out in advance from Natural Earth and ship in the package.

The pictures in this README were drawn by the library itself, with `renderSvg` ([scripts/render-readme.ts](scripts/render-readme.ts)).

## Install

```sh
npm install svelte-pixel-map
```

It needs Svelte 5.

## Quick start

```svelte
<script lang="ts">
	import { PixelMap } from 'svelte-pixel-map';

	// A value per country, keyed by ISO 3166-1 alpha-2 code.
	const users = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540, IN: 480, BR: 455, CA: 390 };
</script>

<PixelMap data={users} label="Active users" color="#7c3aed" legend />
```

Each country's pixels are tinted by its value: the larger the value, the stronger the colour. Countries without a value stay grey. Codes can be in any case. By default the values are rounded to five strengths; `steps` changes that. `legend` adds the scale under the map, and pointing at a country shows its name and value.

## Several series and hatching

Pass `series` to show several measures at once, each in its own colour.

```svelte
<script lang="ts">
	import { PixelMap } from 'svelte-pixel-map';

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
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/series-dark.svg">
  <img alt="The same world map with three colours: blue for active users, orange for trial users, green for churned users. Countries with more than one are striped." src="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/series-light.svg" width="900">
</picture>

How to read it:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/hatching-dark.svg">
  <img alt="Three squares of four by four cells. The first is plain blue. The second is blue with orange strokes rising to the right. The third adds green strokes falling to the right, so the strokes cross." src="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/hatching-light.svg" width="400">
</picture>

- A country is tinted by the series that is strongest there, measured against that series' own range. On a tie, the earlier series wins.
- A second series with a value in the same country is drawn over the tint as strokes rising to the right (left above).
- A third is drawn as strokes falling to the right, so where all three meet the strokes cross (right above).
- A fourth series or more in one country shows in the tooltip but isn't drawn there.
- The tooltip and the accessible name list every value.

Series without a `color` take the palette's colours in order: up to eight, of which the first three stay apart for colour-blind readers in any pairing.

## Props

| Prop             | Type                                                   | Default                              | What it does                                                                                                                                                                                                                                                                          |
| ---------------- | ------------------------------------------------------ | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data`           | `CountryValues`                                        |                                      | One series, the short way: a value per country, keyed by ISO 3166-1 alpha-2 code in any case. A country left out, `null` or `NaN` has no data.                                                                                                                                        |
| `color`          | `string`                                               | palette                              | The colour of `data`. Any CSS colour, `light-dark()` included.                                                                                                                                                                                                                        |
| `label`          | `string`                                               | `''`                                 | What `data` measures, for the tooltip and the legend.                                                                                                                                                                                                                                 |
| `series`         | `Series[]`                                             |                                      | Several things measured at once, each with its own colour. Takes the place of `data`, `color` and `label`.                                                                                                                                                                            |
| `scale`          | `'linear' \| 'sqrt' \| 'log' \| 'quantile' \| ScaleFn` | `'linear'`                           | How a value becomes a strength of colour. `sqrt` lifts small values, `log` suits values that span orders of magnitude, `quantile` ranks them so each step holds as many countries. A function gets `(value, min, max)` and returns 0 to 1.                                            |
| `steps`          | `number`                                               | `5`                                  | How many strengths a series is drawn in. `1` only marks the countries that have a value; `0` is a continuous ramp.                                                                                                                                                                    |
| `floor`          | `number`                                               | `0.2`                                | The strength of the weakest value that is drawn at all, 0 to 0.95.                                                                                                                                                                                                                    |
| `grid`           | `PixelGrid`                                            | `world`                              | The map to draw. See [grids](#grids-and-resolutions).                                                                                                                                                                                                                                 |
| `remap`          | `Record<string, string>`                               |                                      | Draws one territory as part of another: `{ GL: 'DK' }` gives Greenland's cells to Denmark. Values given for the left-hand code are added to the right-hand one's.                                                                                                                     |
| `bounds`         | `readonly [number, number, number, number]`            |                                      | Draws only part of the map: `[west, south, east, north]` in degrees, the order of a GeoJSON bounding box. Cells outside are left out, and so is every country with no cell inside, its values included. The window snaps outward to whole cells and can't cross the grid's left edge. |
| `gap`            | `number`                                               | `0.14`                               | The space between cells, as a share of a cell, 0 to 0.9.                                                                                                                                                                                                                              |
| `shape`          | `'square' \| 'round'`                                  | `'square'`                           | Square pixels or round dots.                                                                                                                                                                                                                                                          |
| `interactive`    | `'all' \| 'data' \| 'none'`                            | `'all'`                              | Which countries answer to the pointer and the keyboard: every one, only those with a value, or none, which makes the map a still picture.                                                                                                                                             |
| `selectable`     | `boolean`                                              | `false`                              | Lets a click, Enter or Space pick a country that has a value.                                                                                                                                                                                                                         |
| `selected`       | `string \| null`                                       | `null`                               | The picked country's code. Bindable.                                                                                                                                                                                                                                                  |
| `legend`         | `boolean`                                              | `false`                              | Shows the legend under the map.                                                                                                                                                                                                                                                       |
| `mixedLabel`     | `string`                                               | `'Striped: another one is here too'` | The legend's line about hatching, shown with two or more series.                                                                                                                                                                                                                      |
| `title`          | `string`                                               | `'World map'`                        | The map's accessible name.                                                                                                                                                                                                                                                            |
| `onhover`        | `(country: CountryModel \| null) => void`              |                                      | Called with the country the pointer or the focus is on, and with `null` when it leaves.                                                                                                                                                                                               |
| `onselect`       | `(country: CountryModel \| null) => void`              |                                      | Called when a country is picked on the map, and with `null` when the pick is undone.                                                                                                                                                                                                  |
| `tooltip`        | `Snippet<[CountryModel, SeriesModel[]]>`               |                                      | Your own tooltip content.                                                                                                                                                                                                                                                             |
| other attributes | `HTMLAttributes<HTMLDivElement>`                       |                                      | Go on the root `<div>`: `class`, `style`, `id`, `data-*` and so on.                                                                                                                                                                                                                   |

Each entry of `series`:

| Field    | Type                        | Default                | What it does                                                                                    |
| -------- | --------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------- |
| `label`  | `string`                    | required               | Names the series in the tooltip and the legend.                                                 |
| `data`   | `CountryValues`             | required               | The value of each country. A country left out, `null` or `NaN` has no data.                     |
| `color`  | `string`                    | palette                | Any CSS colour. Left out, series _n_ takes `--spm-series-n`; a ninth series shares the first's. |
| `min`    | `number`                    | `0`                    | The value drawn as nothing. A country at or below it keeps its tooltip but gets no tint.        |
| `max`    | `number`                    | largest value in view  | The value drawn at full strength; larger values are drawn at full strength too.                 |
| `format` | `(value: number) => string` | `toLocaleString('en')` | How a value reads in the tooltip and the legend.                                                |

The types `PixelMapProps` and `PixelMapLegendProps` are exported for wrappers.

## Theming and dark mode

Every colour the map draws is a CSS custom property, which you can set on the map or on anything around it:

| Property                             | Default                        | What it colours                                                            |
| ------------------------------------ | ------------------------------ | -------------------------------------------------------------------------- |
| `--spm-land`                         | `light-dark(#e4e6ea, #2c3038)` | Cells of a country with nothing to show, and what every tint is mixed into |
| `--spm-outline`                      | `light-dark(#16181d, #f4f5f7)` | The outline of the country under the pointer or the focus, or picked       |
| `--spm-tip-bg`                       | `light-dark(#16181d, #f4f5f7)` | The tooltip's background                                                   |
| `--spm-tip-color`                    | `light-dark(#ffffff, #16181d)` | The tooltip's text                                                         |
| `--spm-tip-radius`                   | `4px`                          | The tooltip's corners                                                      |
| `--spm-tip-border`                   | `none`                         | The tooltip's border, as a CSS `border` value                              |
| `--spm-tip-font-size`                | `12px`                         | The tooltip's text size                                                    |
| `--spm-series-1` to `--spm-series-8` | the palette, as in `PALETTE`   | Series 1 to 8                                                              |

The defaults use `light-dark()`, so the map follows the `color-scheme` of the page around it. Set `color-scheme: light dark` on `:root` for it to follow the system, or `color-scheme: dark` on a wrapper to keep one map dark. Without a `color-scheme`, a page is light. A `color` given as a prop wins over `--spm-series-*`. `PixelMapLegend` reads `--spm-land` and `--spm-series-*` too.

```svelte
<script lang="ts">
	import { PixelMap } from 'svelte-pixel-map';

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
```

Set the properties on a wrapper of your own, as here: a `class` passed to `PixelMap` lands on its root, but your component's scoped styles don't reach it without `:global`.

## Grids and resolutions

Three grids ship. The default comes with the component; the other two are separate imports, so you only bundle the ones you use.

| Grid                                  | Cell | Cells     | For                      |
| ------------------------------------- | ---- | --------- | ------------------------ |
| `svelte-pixel-map/grids/world-coarse` | 3°   | 120 × 47  | A thumbnail or a sidebar |
| `world` from `svelte-pixel-map`       | 2°   | 180 × 70  | The default              |
| `svelte-pixel-map/grids/world-fine`   | 1°   | 360 × 140 | A map drawn large        |

All three are equirectangular, from 84°N down to 56°S (57°S for the coarse grid), with the left edge at 170°W. A country too small to win a cell by area is given one, so that it can still be seen and hovered; on the default grid such a cell is within a cell and a half of where the country is. The coarse grid is a sketch: there the smallest countries sit near their place, up to two cells off.

```svelte
<script lang="ts">
	import { PixelMap } from 'svelte-pixel-map';
	import worldFine from 'svelte-pixel-map/grids/world-fine';

	const users = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540 };
</script>

<PixelMap grid={worldFine} data={users} label="Active users" shape="round" gap={0.2} />
```

To load a grid only when it is needed, import it dynamically: `const { default: worldFine } = await import('svelte-pixel-map/grids/world-fine')`. The demo's playground does this.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/dots-dark.svg">
  <img alt="The world map drawn with round dots instead of squares, in purple." src="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/dots-light.svg" width="900">
</picture>

### A region

`bounds` draws only part of a grid: `[west, south, east, north]` in degrees. Countries with no cell inside are left out, their values too, so the strongest colour goes to the largest value in view.

```svelte
<script lang="ts">
	import { PixelMap } from 'svelte-pixel-map';

	// The United States is out of view, so it is left out of the scale too.
	const users = { DE: 920, GB: 760, FR: 610, RS: 540, ES: 350, IT: 330, US: 1840 };
</script>

<!-- [west, south, east, north], in degrees -->
<PixelMap data={users} label="Active users" bounds={[-12, 34, 46, 72]} legend />
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/europe-dark.svg">
  <img alt="Europe alone, drawn large in squares, with Germany, the United Kingdom and France in strong blue." src="https://raw.githubusercontent.com/serferdinand2/svelte-pixel-map/main/images/europe-light.svg" width="560">
</picture>

The window snaps outward to whole cells and can't cross the grid's left edge at 170°W. On the default grid that box is 29 × 19 cells; the fine grid gives a region drawn large more of them.

## Tooltips, selection and events

Give the map a `tooltip` snippet to replace the tooltip's content. It gets the country, with its `code`, `name`, and `values` by series index, and the series. It is drawn inside the map's tooltip box, which keeps its `--spm-tip-*` colours.

```svelte
<script lang="ts">
	import { PixelMap, type CountryModel } from 'svelte-pixel-map';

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
```

`selectable` turns each country with a value into a toggle button. Bind `selected` to read or set the picked code, or use `onselect` to get the whole country. Picking the same country again undoes the pick. `onselect` is called for picks made on the map, not when your own code sets `selected`.

```svelte
<script lang="ts">
	import { PixelMap, type CountryModel, type CountryValues } from 'svelte-pixel-map';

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
```

`onhover` is called with the country under the pointer or the focus, and with `null` when it leaves:

```svelte
<script lang="ts">
	import { PixelMap, type CountryModel } from 'svelte-pixel-map';

	const users = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540 };
	let hovered = $state<CountryModel | null>(null);
</script>

<PixelMap
	data={users}
	label="Active users"
	onhover={(country: CountryModel | null) => (hovered = country)}
/>
<p>{hovered ? hovered.label : 'Point at a country.'}</p>
```

## Works without JavaScript

The map is HTML and SVG, so a server-rendered or prerendered page shows it complete. Hovering a country outlines it and shows its tooltip with CSS alone, and every country with a value is a tab stop that shows its tooltip when it has focus.

When JavaScript runs, the component adds:

- a tooltip that follows the pointer; on a touch screen it stays at the country, where the finger doesn't cover it;
- one tab stop for the whole map, with the arrow keys, Home and End to move between the countries that have a value;
- picking a country with a click, Enter or Space, when `selectable` is set;
- the `onhover` and `onselect` callbacks.

That hover is why every country is drawn in a layer of its own, with its tooltip beside it. On the default grid a server-rendered map is about 146 KB of HTML, 10 KB gzipped. With `interactive="data"` only the countries that have a value get a layer (about 21 KB, 4 KB gzipped, for eight countries), and `interactive="none"` is a still picture of about 15 KB.

## Accessibility

- The map is a group named by `title`. Each country with a value is an image named by its values, such as "Serbia: Active 540, Trial 25". With `selectable` it is a toggle button instead, with `aria-pressed`.
- Countries without a value are hidden from screen readers and show their name on hover only.
- Tab reaches the map. The arrow keys move to the nearest country with a value in that direction, Home and End to the first and the last, and Enter or Space picks one. Focus draws the same outline and tooltip as hover.
- Tooltips are hidden from screen readers, since the country's accessible name already lists every value. A custom `tooltip` is for sighted readers only.
- Hatching tells series apart by more than hue. From the fourth series on, choose the colours yourself.
- In forced-colours mode, such as Windows high contrast, the tints give way to system colours: countries with data are drawn in `Highlight`, the rest in `CanvasText`, and the tooltip gets a border.
- With `prefers-reduced-motion`, colour changes are instant.
- A map with `interactive="none"` is a picture with only its title. Give the numbers in a table or in text next to it.

## Beyond the component

### `renderSvg`

`renderSvg` takes the options of `createMapModel` below (the map's props, with `grid` and `series` required) and returns a complete SVG file as a string. Its colours are real hex values, with no CSS, scripts or ids, so the file shows wherever SVG does: in an `<img>`, an email, a README or an old browser. Every colour you give it must be hex (`#rgb` or `#rrggbb`).

This SvelteKit endpoint is the one the demo site uses for its `map.svg`:

```ts
import { renderSvg, world } from 'svelte-pixel-map';

// Written to map.svg once, when the site is built.
export const prerender = true;

const users = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540, IN: 480, BR: 455, CA: 390 };

export function GET() {
	const svg = renderSvg({
		grid: world,
		series: [{ label: 'Active users', data: users, color: '#7c3aed' }],
		scale: 'sqrt',
		background: '#ffffff',
		width: 720,
		title: 'Active users by country'
	});
	return new Response(svg, { headers: { 'content-type': 'image/svg+xml' } });
}
```

Besides the map's options it takes `colors` (a colour per series that gives none; the palette's light colours by default), `land` (`#e4e6ea` by default), `background` (none by default), `width` in pixels (left out, the SVG scales to its container) and `title`. For a dark picture, pass `land: '#2c3038'` and `colors: PALETTE.map((c) => c.dark)`.

The package's main entry also exports the Svelte components, so it loads only where `.svelte` files can: SvelteKit, or any bundler set up for Svelte. Everything that isn't a component is also at `svelte-pixel-map/core`, which is plain JavaScript and loads anywhere, a Node script included:

```js
import { writeFileSync } from 'node:fs';
import { renderSvg } from 'svelte-pixel-map/core';
import world from 'svelte-pixel-map/grids/world';

writeFileSync(
	'map.svg',
	renderSvg({
		grid: world,
		series: [{ label: 'Active users', data: { US: 1840, DE: 920, RS: 540 } }],
		width: 720
	})
);
```

`svelte-pixel-map/core` exports `createMapModel`, `renderSvg`, `countryAt`, `PALETTE` and the types.

### `createMapModel` and `PixelMapLegend`

`createMapModel(options)` works out everything the map draws: each series' range and legend steps, and each country's cells, tint, hatching and label. The component and `renderSvg` both draw from it, and you can draw your own way from it too. It throws a `TypeError` for a missing grid, an unknown scale or a `bounds` that isn't four numbers.

`PixelMapLegend` is the legend on its own, for a page that puts it somewhere other than under the map. Give it the series of a model made with the map's options:

```svelte
<script lang="ts">
	import { PixelMap, PixelMapLegend, createMapModel, world, type Series } from 'svelte-pixel-map';

	const series: Series[] = [
		{ label: 'Active', data: { US: 1840, DE: 920, GB: 760, RS: 540 } },
		{ label: 'Trial', data: { US: 420, IN: 610, BR: 380, DE: 100 } }
	];
	// The same options the map gets, so the legend matches it.
	const model = createMapModel({ grid: world, series, scale: 'sqrt' });
</script>

<PixelMap {series} scale="sqrt" />
<aside>
	<PixelMapLegend series={model.series} mixedLabel="Striped: both" />
</aside>
```

### `countryAt`

`countryAt(grid, longitude, latitude)` returns the code of the country whose cell holds a point, or `null` for sea. Longitude wraps. It reads the grid as it is, without `remap`.

```ts
import { countryAt, world } from 'svelte-pixel-map';

countryAt(world, 20.46, 44.82); // 'RS', Belgrade
countryAt(world, -30, 40); // null, the Atlantic
```

`PALETTE` holds the eight series colours as `{ light, dark }` hex pairs, and `world` is the default grid. Every type is exported too.

## Territories and `remap`

The grids name countries by ISO 3166-1 alpha-2 code. Some places have no code a dataset could name, so they are drawn this way:

| Place                           | On the map                                  |
| ------------------------------- | ------------------------------------------- |
| Kosovo                          | `XK`, the code in general use; ISO has none |
| Northern Cyprus                 | part of `CY`                                |
| Somaliland                      | part of `SO`                                |
| Siachen Glacier                 | part of `IN`, which administers it          |
| Ashmore and Cartier Islands     | part of `AU`, as ISO 3166 counts them       |
| Christmas Island, Cocos Islands | not drawn: far too small for a cell         |

Every independent country has at least one cell, and so do Kosovo, Taiwan, Palestine, Hong Kong, Macao, Puerto Rico and Greenland.

The library takes no position on borders. It draws what its source draws, and `remap` draws any territory as part of another, the way your data counts it: `remap={{ GL: 'DK' }}` draws Greenland as part of Denmark, and `remap={{ XK: 'RS' }}` draws Kosovo as part of Serbia. Values given for the left-hand code are added to the right-hand one's. A code remapped to one that isn't on the grid renames the territory instead.

## Browser support and Svelte version

The component's styles use CSS `color-mix()` and `light-dark()`. Both work in Chrome and Edge 123, Firefox 120 and Safari 17.5 on macOS and iOS, and later versions; `light-dark()` is the newer of the two (versions from MDN's browser compatibility data). Pictures from `renderSvg` use no CSS.

The component needs Svelte 5 (peer dependency `svelte@^5.0.0`) and uses runes. It doesn't need SvelteKit.

## What it isn't

It is not a pin map or a slippy map: for dotted maps with pins, look at [dotted-map](https://www.npmjs.com/package/dotted-map) or [dotted-world-map](https://www.npmjs.com/package/dotted-world-map).

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). The demo site lives in `src/routes`, the library in `src/lib`. The grids in `src/lib/grids` are generated by `npm run grids`, and the pictures in `images/` by `npm run readme:images`.

## Credits

- Country shapes and names: [Natural Earth](https://www.naturalearthdata.com/), public domain. This project spells out the few names Natural Earth abbreviates.
- Packaged for JavaScript by [visionscarto-world-atlas](https://github.com/visionscarto/world-atlas), BSD-3-Clause.
- [world-countries](https://github.com/mledoze/countries), ODbL-1.0, is used only while building the grids: to match each country to its two-letter code and to know which countries are independent. None of its text ships in the package.

## Licence

[MIT](LICENSE)
