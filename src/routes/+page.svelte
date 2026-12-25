<script lang="ts">
	import { resolve } from '$app/paths';
	import { PixelMap, world } from '#lib';
	import type { PageProps } from './$types';
	import { active } from './sample-data';
	import CopyButton from './site/CopyButton.svelte';
	import Example from './site/Example.svelte';
	import HatchKey from './site/HatchKey.svelte';
	import Notes from './site/Notes.svelte';
	import Playground from './site/Playground.svelte';
	import Reference from './site/Reference.svelte';
	import ThemeSwitch from './site/ThemeSwitch.svelte';
	import { published } from './site/published';

	import Basic from './examples/Basic.svelte';
	import basicSource from './examples/Basic.svelte?raw';
	import CustomTooltip from './examples/CustomTooltip.svelte';
	import customTooltipSource from './examples/CustomTooltip.svelte?raw';
	import Places from './examples/Places.svelte';
	import placesSource from './examples/Places.svelte?raw';
	import Region from './examples/Region.svelte';
	import regionSource from './examples/Region.svelte?raw';
	import Remap from './examples/Remap.svelte';
	import remapSource from './examples/Remap.svelte?raw';
	import Selection from './examples/Selection.svelte';
	import selectionSource from './examples/Selection.svelte?raw';
	import Theming from './examples/Theming.svelte';
	import themingSource from './examples/Theming.svelte?raw';
	import ThreeSeries from './examples/ThreeSeries.svelte';
	import threeSeriesSource from './examples/ThreeSeries.svelte?raw';
	import svgSource from './map.svg/+server.ts?raw';

	let { data }: PageProps = $props();

	const INSTALL = 'npm install svelte-pixel-map';
	const REPO = 'https://github.com/serferdinand2/svelte-pixel-map';
	const NPM = 'https://www.npmjs.com/package/svelte-pixel-map';
	const SVG_WIDTH = 720;

	type Preview = 'page' | 'light' | 'dark';
	const PREVIEWS: { value: Preview; label: string }[] = [
		{ value: 'page', label: 'As the page' },
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' }
	];
	let preview = $state<Preview>('page');
</script>

<svelte:head>
	<title>svelte-pixel-map: a pixel world map for Svelte</title>
	<meta
		name="description"
		content="A world map for Svelte 5, drawn as a grid of square pixels: countries tinted by your data, several series at once with hatching, and a hover state that works without JavaScript."
	/>
</svelte:head>

<a class="skip" href="#main">Skip to the content</a>

<header class="top">
	<div class="wrap top-row">
		<a class="mark" href={resolve('/')} aria-label="svelte-pixel-map, top of the page">
			<svg viewBox="0 0 11 11" aria-hidden="true" focusable="false">
				<rect x="0" y="0" width="3" height="3" class="b" />
				<rect x="4" y="0" width="3" height="3" />
				<rect x="8" y="0" width="3" height="3" class="g" />
				<rect x="0" y="4" width="3" height="3" />
				<rect x="4" y="4" width="3" height="3" class="b" />
				<rect x="8" y="4" width="3" height="3" />
				<rect x="0" y="8" width="3" height="3" class="g" />
				<rect x="4" y="8" width="3" height="3" />
				<rect x="8" y="8" width="3" height="3" class="b" />
			</svg>
			svelte-pixel-map
		</a>
		<nav aria-label="Site">
			<a href="#playground">Playground</a>
			<a href="#examples">Examples</a>
			<a href="#reference">Reference</a>
			<a href="#notes">Notes</a>
			<a class="out" href={REPO}>GitHub</a>
			<a href={NPM}>npm</a>
		</nav>
		<div class="theme">
			<ThemeSwitch />
		</div>
	</div>
</header>

<main id="main">
	<section class="hero wrap" aria-labelledby="title">
		<div class="intro">
			<h1 id="title">svelte-pixel-map</h1>
			<div class="pitch">
				<p class="lede">
					A world map for Svelte 5, drawn as a grid of square pixels. Give it a number per country
					and each country takes a shade of your colour. Watch two or three measures at once and the
					others are drawn over the strongest as hatching.
				</p>
				<div class="install">
					<code>{INSTALL}</code>
					<CopyButton text={INSTALL} />
				</div>
				<ul class="facts">
					<li>No map SDK, tiles or runtime dependencies</li>
					<li>Hover works without JavaScript</li>
					<li>MIT licence</li>
				</ul>
			</div>
		</div>

		<figure class="hero-map">
			<PixelMap
				data={active}
				label="Active users"
				scale="sqrt"
				legend
				title="Active users by country"
			/>
			<figcaption>
				Active users of a made-up app, on a square-root scale. Point at a country, or press Tab and
				then the arrow keys.
			</figcaption>
		</figure>
	</section>

	<section id="playground" class="band" aria-labelledby="playground-title">
		<div class="wrap">
			<div class="heading">
				<h2 id="playground-title">Playground</h2>
				<p>
					Change the settings and the map redraws. The code beside it gives the same map in your
					project.
				</p>
			</div>
			<Playground />
		</div>
	</section>

	<section id="examples" class="wrap" aria-labelledby="examples-title">
		<div class="heading">
			<h2 id="examples-title">Examples</h2>
			<p>Each example runs on this page, and its code is the code it runs.</p>
		</div>

		<Example id="basic" title="One series" code={published(basicSource)} file="Basic.svelte">
			<p>
				Pass <code>data</code>, a value per country keyed by its ISO 3166-1 alpha-2 code, and a
				<code>color</code>. Each country's pixels are tinted by its value: the larger the value, the
				stronger the colour. Countries without a value stay grey.
			</p>
			<p>
				<code>legend</code> adds the scale under the map. Values are rounded to five strengths by
				default;
				<code>steps</code> changes that.
			</p>
			{#snippet demo()}
				<Basic />
			{/snippet}
		</Example>

		<Example
			id="series"
			title="Two or three series"
			code={published(threeSeriesSource)}
			file="ThreeSeries.svelte"
		>
			<p>
				Pass <code>series</code> to show several measures at once, each in its own colour. A country is
				tinted by the series that is strongest there, measured against that series' own range.
			</p>
			<p>
				A second series with a value in the same country is drawn over the tint as strokes rising to
				the right, and a third as strokes falling to the right, so where all three meet the country
				is cross-hatched. The tooltip lists every value.
			</p>
			<HatchKey />
			{#snippet demo()}
				<ThreeSeries />
			{/snippet}
		</Example>

		<Example
			id="region"
			title="Draw one region"
			code={published(regionSource)}
			file="Region.svelte"
		>
			<p>
				<code>bounds</code> draws only part of the map: west, south, east and north in degrees, the order
				of a GeoJSON bounding box. The window snaps outward to whole cells and can't cross the grid's
				left edge at 170°W.
			</p>
			<p>
				Countries with no cell inside are left out, their values too, so the darkest colour goes to
				the largest value in view. For a region drawn large, the fine grid gives it more cells.
			</p>
			{#snippet demo()}
				<Region />
			{/snippet}
		</Example>

		<Example
			id="places"
			title="Places, borders and zoom"
			code={published(placesSource)}
			file="Places.svelte"
		>
			<p>
				Give <code>points</code> in place of <code>data</code> and each one lights up only the cell
				it falls in, so one town doesn't colour a whole country. Points in one cell are added
				together, and the cell's tooltip names them. <code>precision="country"</code> draws the same points
				as whole countries.
			</p>
			<p>
				<code>borders</code> draws a line wherever two countries meet. <code>zoomable</code> adds
				the control in the corner, and <code>detail</code> gives it finer grids to draw: Europe starts
				at 1° a cell, 2× draws it at half a degree and 4× at a quarter. A cell keeps its size on screen,
				so zooming in gives more cells, and each place a smaller one. The wheel zooms too, on the spot
				under the pointer, and a mouse drags the zoomed map.
			</p>
			{#snippet demo()}
				<Places />
			{/snippet}
		</Example>

		<Example
			id="tooltip"
			title="Your own tooltip"
			code={published(customTooltipSource)}
			file="CustomTooltip.svelte"
		>
			<p>
				Give the map a <code>tooltip</code> snippet. It gets the country, with its code, name and a
				value per series, and the series themselves. It is drawn inside the map's tooltip box, which
				keeps its colours from <code>--spm-tip-bg</code> and <code>--spm-tip-color</code>.
			</p>
			{#snippet demo()}
				<CustomTooltip />
			{/snippet}
		</Example>

		<Example
			id="selection"
			title="Picking a country"
			code={published(selectionSource)}
			file="Selection.svelte"
		>
			<p>
				<code>selectable</code> turns each country with a value into a toggle button. Bind
				<code>selected</code> to read or set the picked code, or use <code>onselect</code> to get the
				whole country. Picking the same country again undoes the pick.
			</p>
			<p>
				<code>onselect</code> is called for picks made on the map, not when your own code sets
				<code>selected</code>.
			</p>
			{#snippet demo()}
				<Selection />
			{/snippet}
		</Example>

		<Example
			id="theming"
			title="Colours and dark mode"
			code={published(themingSource)}
			file="Theming.svelte"
		>
			<p>
				Every colour the map draws is a CSS custom property, which you can set on the map or on
				anything around it. The defaults use <code>light-dark()</code>, so they follow the
				<code>color-scheme</code> of the page.
			</p>
			<p>
				Set <code>color-scheme: light dark</code> on <code>:root</code> for the map to follow the
				system, or <code>color-scheme: dark</code> on a wrapper to keep one map dark.
			</p>
			<p>
				A <code>color</code> prop wins over <code>--spm-series-*</code>. It takes any CSS colour,
				<code>light-dark()</code> included.
			</p>
			{#snippet demo()}
				<fieldset class="preview">
					<legend>Show this map</legend>
					{#each PREVIEWS as option (option.value)}
						<label>
							<input type="radio" name="preview" value={option.value} bind:group={preview} />
							{option.label}
						</label>
					{/each}
				</fieldset>
				<div class="scheme" style:color-scheme={preview === 'page' ? null : preview}>
					<Theming />
				</div>
			{/snippet}
		</Example>

		<Example
			id="remap"
			title="Territories, your way"
			code={published(remapSource)}
			file="Remap.svelte"
		>
			<p>
				Data sources don't all count places the same way. <code>remap</code> draws one territory as
				part of another: <code>{"{ GL: 'DK' }"}</code> gives Greenland's cells, and any value given
				for
				<code>GL</code>, to Denmark. Point at Greenland with the box ticked and unticked.
			</p>
			{#snippet demo()}
				<Remap />
			{/snippet}
		</Example>

		<Example
			id="svg"
			title="A static picture"
			code={published(svgSource)}
			file="map.svg/+server.ts"
		>
			<p>
				<code>renderSvg</code> takes the same options and returns an SVG file as a string, with real
				hex colours and no CSS: for an <code>&lt;img&gt;</code>, an email, a README or a server
				route. This site's <code>map.svg</code> is the endpoint beside it, written once when the site
				is built.
			</p>
			<p>
				For a dark picture, set <code>land</code> to <code>'#2c3038'</code>. Series without a colour
				of their own take <code>colors</code>, such as the dark half of <code>PALETTE</code>.
			</p>
			{#snippet demo()}
				<figure class="static">
					<img
						src={resolve('/map.svg')}
						alt="Active users by country, as an SVG file"
						width={SVG_WIDTH}
						height={Math.round((SVG_WIDTH * world.rows) / world.cols)}
					/>
					<figcaption><a href={resolve('/map.svg')}>Open map.svg</a></figcaption>
				</figure>
			{/snippet}
		</Example>
	</section>

	<section id="reference" class="band" aria-labelledby="reference-title">
		<div class="wrap">
			<div class="heading">
				<h2 id="reference-title">Reference</h2>
			</div>
			<Reference grids={data.grids} />
		</div>
	</section>

	<section id="notes" class="wrap" aria-labelledby="notes-title">
		<div class="heading">
			<h2 id="notes-title">Notes</h2>
		</div>
		<Notes />
	</section>
</main>

<footer class="foot">
	<div class="wrap">
		<p>
			svelte-pixel-map is open source under the MIT licence. Country shapes and names from
			<a href="https://www.naturalearthdata.com/">Natural Earth</a> (public domain), as packaged by
			<a href="https://github.com/visionscarto/world-atlas">visionscarto-world-atlas</a>. The grids
			are built with the help of
			<a href="https://github.com/mledoze/countries">world-countries</a>, none of whose text ships.
		</p>
		<p><a href={REPO}>Source, issues and changelog on GitHub</a></p>
	</div>
</footer>

<style>
	.wrap {
		width: min(100% - 2.5rem, 75rem);
		margin-inline: auto;
	}

	.skip {
		position: absolute;
		top: 0.5rem;
		left: 0.5rem;
		z-index: 10;
		padding: 0.5rem 0.75rem;
		border-radius: 6px;
		background: var(--ink);
		color: var(--paper);
		transform: translateY(-200%);
	}

	.skip:focus {
		transform: none;
	}

	/* ---------------------------------------------------------------- header */

	.top {
		border-bottom: 1px solid var(--rule);
	}

	.top-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 2rem;
		padding-block: 0.75rem;
	}

	.mark {
		display: inline-flex;
		align-items: center;
		gap: 0.55rem;
		color: var(--ink);
		font-weight: 650;
		letter-spacing: -0.01em;
		text-decoration: none;
	}

	.mark svg {
		width: 1.1rem;
		height: 1.1rem;
	}

	.mark rect {
		fill: var(--rule);
	}

	.mark .b {
		fill: light-dark(#257de0, #338ced);
	}

	.mark .g {
		fill: light-dark(#93bdf0, #24568d);
	}

	/* A phone gets the mark and the switch on one line, the links on the next. */
	nav {
		display: flex;
		flex-wrap: wrap;
		order: 3;
		gap: 0.25rem 1.1rem;
		width: 100%;
	}

	nav a {
		color: var(--muted);
		font-size: 0.9375rem;
		text-decoration: none;
	}

	nav a:hover {
		color: var(--ink);
	}

	.theme {
		margin-left: auto;
	}

	@media (min-width: 48rem) {
		nav {
			flex: 1;
			order: 0;
			gap: 0.25rem 1.25rem;
			width: auto;
		}

		nav .out {
			margin-left: auto;
		}

		.theme {
			margin-left: 0;
		}
	}

	/* ---------------------------------------------------------------- hero */

	.hero {
		padding-block: clamp(2.5rem, 6vw, 4.5rem) 1rem;
	}

	.intro {
		display: grid;
		gap: 1.25rem 3rem;
		align-items: end;
	}

	@media (min-width: 60rem) {
		.intro {
			grid-template-columns: auto minmax(0, 30rem);
			justify-content: space-between;
		}
	}

	h1 {
		margin: 0;
		font-size: clamp(2.4rem, 7vw, 4.5rem);
		font-weight: 750;
		letter-spacing: -0.045em;
		line-height: 0.95;
	}

	.lede {
		margin: 0 0 1.25rem;
		font-size: 1.125rem;
		line-height: 1.55;
	}

	.install {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		max-width: 26rem;
		padding: 0.45rem 0.5rem 0.45rem 1rem;
		border-radius: 8px;
		background: var(--well);
	}

	.install code {
		min-width: 0;
		overflow-x: auto;
		font-size: clamp(0.8125rem, 3.4vw, 0.9375rem);
		white-space: nowrap;
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.25rem;
		margin: 1rem 0 0;
		padding: 0;
		color: var(--muted);
		font-size: 0.875rem;
		list-style: none;
	}

	.hero-map {
		margin: clamp(2rem, 5vw, 3.5rem) 0 0;
	}

	.hero-map figcaption {
		max-width: 40rem;
		margin-top: 0.75rem;
		color: var(--muted);
		font-size: 0.875rem;
	}

	/* ---------------------------------------------------------------- sections */

	section[id] {
		scroll-margin-top: 1rem;
	}

	.band {
		margin-block: clamp(3rem, 7vw, 5rem);
		padding-block: clamp(2.5rem, 6vw, 4rem);
		background: light-dark(#f4f6f8, #1b1d22);
	}

	.heading {
		max-width: 40rem;
		margin-bottom: 2rem;
	}

	h2 {
		margin: 0 0 0.5rem;
		font-size: clamp(1.75rem, 3.5vw, 2.25rem);
		font-weight: 700;
		letter-spacing: -0.03em;
		line-height: 1.15;
	}

	.heading p {
		margin: 0;
		color: var(--muted);
		font-size: 1.0625rem;
	}

	#examples .heading {
		margin-bottom: 0.5rem;
	}

	#notes {
		margin-bottom: clamp(3rem, 7vw, 5rem);
	}

	/* ---------------------------------------------------------------- examples */

	.preview {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 1rem;
		margin: 0 0 0.75rem;
		padding: 0;
		border: 0;
	}

	.preview legend {
		float: left;
		margin-right: 0.25rem;
		padding: 0;
		color: var(--muted);
	}

	.preview label {
		margin: 0;
	}

	.scheme {
		padding: 1rem;
		border-radius: 8px;
		background: light-dark(#ffffff, #17191e);
		color: light-dark(#16181d, #eceef2);
		box-shadow: 0 0 0 1px var(--rule);
	}

	.static {
		margin: 0;
	}

	.static img {
		display: block;
		width: 100%;
		height: auto;
		border-radius: 8px;
		box-shadow: 0 0 0 1px var(--rule);
	}

	.static figcaption {
		margin-top: 0.5rem;
	}

	/* ---------------------------------------------------------------- footer */

	.foot {
		padding-block: 2rem 3rem;
		border-top: 1px solid var(--rule);
		color: var(--muted);
		font-size: 0.875rem;
	}

	.foot p {
		max-width: 44rem;
		margin: 0 0 0.5rem;
	}
</style>
