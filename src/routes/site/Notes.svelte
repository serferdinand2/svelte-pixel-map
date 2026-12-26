<div class="notes">
	<section aria-labelledby="no-js">
		<h3 id="no-js">Without JavaScript</h3>
		<p>
			The map is HTML and SVG, so a server-rendered or prerendered page shows it complete. Hovering
			a country lights it up and shows its tooltip with CSS alone, and every country with a value is
			a tab stop that shows its tooltip when it has focus.
		</p>
		<p>When JavaScript runs, the component adds:</p>
		<ul>
			<li>
				a tooltip that follows the pointer; on a touch screen it stays at the country, where the
				finger doesn't cover it;
			</li>
			<li>
				one tab stop for the whole map, with the arrow keys, Home and End to move between the
				countries that have a value;
			</li>
			<li>picking a country with a click, Enter or Space, when <code>selectable</code> is set;</li>
			<li>the <code>onhover</code> and <code>onselect</code> callbacks.</li>
		</ul>
	</section>

	<section aria-labelledby="a11y">
		<h3 id="a11y">Accessibility</h3>
		<ul>
			<li>
				The map is a group named by <code>title</code>. Each country with a value is an image named
				by its values, such as “Serbia: Active 540, Trial 25”. With
				<code>selectable</code> it is a toggle button instead, with <code>aria-pressed</code>.
			</li>
			<li>
				Countries without a value are hidden from screen readers and show their name on hover only.
			</li>
			<li>
				Tab reaches the map. The arrow keys move to the nearest country with a value in that
				direction, Home and End to the first and the last, and Enter or Space picks one. Focus draws
				the same outline and tooltip as hover.
			</li>
			<li>
				Tooltips are hidden from screen readers, since the country's accessible name already lists
				every value. A custom <code>tooltip</code> is for sighted readers only.
			</li>
			<li>
				The first three palette colours stay apart for colour-blind readers in any pairing, and
				hatching tells series apart by more than hue. From the fourth series on, choose the colours
				yourself.
			</li>
			<li>
				In forced-colours mode, such as Windows high contrast, the tints give way to system colours:
				countries with data are drawn in <code>Highlight</code>, the rest in
				<code>CanvasText</code>, and the tooltip gets a border.
			</li>
			<li>With <code>prefers-reduced-motion</code>, colour changes are instant.</li>
			<li>
				A map with <code>interactive="none"</code> is a picture with only its title. Give the numbers
				in a table or in text next to it.
			</li>
		</ul>
	</section>

	<section aria-labelledby="support">
		<h3 id="support">Browser support</h3>
		<p>
			The component's styles use CSS <code>color-mix()</code> and <code>light-dark()</code>. Both
			work in Chrome and Edge 123, Firefox 120, and Safari 17.5 on macOS and iOS, and later
			versions. <code>light-dark()</code> is the newer of the two. The versions come from MDN's browser
			compatibility data.
		</p>
		<p>
			A picture from <code>renderSvg</code> uses no CSS, so it shows wherever SVG does: in an email, a
			README or an old browser.
		</p>
		<p>
			The component needs Svelte 5 (the peer dependency is <code>svelte@^5.0.0</code>). It doesn't
			need SvelteKit.
		</p>
	</section>

	<section aria-labelledby="data">
		<h3 id="data">Map data and territories</h3>
		<p>
			The grids were worked out once from Natural Earth's 1:50m countries, shapes and names (public
			domain), as packaged by <code>visionscarto-world-atlas</code>. This project spells out the few
			names Natural Earth abbreviates. The <code>world-countries</code> data is used only while building
			the grids: it decides which two-letter code each country has and which countries are independent,
			and none of its text ships. The grids ship in the package, so nothing is fetched while the page
			runs.
		</p>
		<p>
			A cell goes to the country that covers most of it. A country too small to win a cell is given
			one, so every independent country can be seen and hovered, and so can Kosovo, Taiwan,
			Palestine, Hong Kong, Macao, Puerto Rico and Greenland. On the default grid such a cell is
			within a cell and a half of where the country is. Palestine (<code>PS</code>) is the West
			Bank, with East Jerusalem, and the Gaza Strip, and from the default grid down to the finest
			its cells are where it is.
		</p>
		<p>Some places have no ISO 3166-1 code that a dataset could name:</p>
		<table>
			<tbody>
				<tr>
					<th scope="row">Kosovo</th>
					<td><code>XK</code>, the code in general use; ISO 3166-1 has none</td>
				</tr>
				<tr>
					<th scope="row">Northern Cyprus</th>
					<td>drawn as part of <code>CY</code></td>
				</tr>
				<tr>
					<th scope="row">Somaliland</th>
					<td>drawn as part of <code>SO</code></td>
				</tr>
				<tr>
					<th scope="row">Siachen Glacier</th>
					<td>drawn as part of <code>IN</code>, which administers it</td>
				</tr>
				<tr>
					<th scope="row">Golan Heights</th>
					<td>
						drawn as part of <code>SY</code>, though the source draws them inside Israel, which
						holds them
					</td>
				</tr>
				<tr>
					<th scope="row">Ashmore and Cartier Islands</th>
					<td>drawn as part of <code>AU</code>, as ISO 3166 counts them</td>
				</tr>
				<tr>
					<th scope="row">Christmas Island, Cocos Islands</th>
					<td>not drawn: far too small for a cell</td>
				</tr>
			</tbody>
		</table>
		<p>
			The grids draw what their source draws, with one exception: the Golan Heights are Syria's, as
			the United Nations counts them. <code>remap</code> draws any territory as part of another, the way
			your data counts it.
		</p>
	</section>
</div>

<style>
	.notes {
		display: grid;
		gap: 2.5rem 3.5rem;
	}

	@media (min-width: 60rem) {
		.notes {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	section {
		max-width: 36rem;
	}

	h3 {
		margin: 0 0 0.75rem;
		font-size: 1.25rem;
		font-weight: 650;
		letter-spacing: -0.01em;
	}

	p {
		margin: 0 0 0.85rem;
	}

	ul {
		margin: 0 0 0.85rem;
		padding-left: 1.1rem;
	}

	li {
		margin-bottom: 0.4rem;
	}

	li::marker {
		color: var(--muted);
	}

	table {
		width: 100%;
		margin: 0 0 1rem;
		border-collapse: collapse;
		font-size: 0.875rem;
	}

	th,
	td {
		padding: 0.45rem 1rem 0.45rem 0;
		border-bottom: 1px solid var(--rule);
		text-align: left;
		vertical-align: top;
	}

	th {
		font-weight: 600;
	}
</style>
