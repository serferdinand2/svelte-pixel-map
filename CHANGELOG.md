# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-26

First release.

### Added

- `PixelMap`: a world map drawn as a grid of pixels, each country tinted by the strength of its value.
- Several series at once, each in its own colour. Where more than one has a value in a country, the strongest tints the pixels and the next two are drawn over it as hatching and cross-hatching.
- A hover and focus state for every country, with a tooltip, that works from CSS alone. With JavaScript the tooltip follows the pointer, the arrow keys move between countries, and a country can be picked (`selectable`, `bind:selected`, `onselect`).
- Scales (`linear`, `sqrt`, `log`, `quantile`, or your own function), `steps`, `floor`, `gap`, square or round cells, and `remap` to draw one territory as part of another.
- `bounds`, to draw only part of the world: Europe is `[-12, 34, 46, 72]`.
- `points`, values at places: each point lights up only the cell it falls in, with a tooltip of its own. `precision="country"` draws the same points as whole countries.
- `borders`, a line wherever two countries meet.
- `zoomable`, a zoom control. With `detail`, each level draws a finer grid, so zooming in gives more cells and places points more exactly; without, the same cells are drawn larger. It works without JavaScript, and `staticDetail` writes every level's grid into the HTML for a page that never runs any. With JavaScript the wheel zooms on the spot under the pointer and a mouse drags the zoomed map; `wheel` leaves the wheel to the page (`ctrl`, `none`). `bind:zoom` reads or sets the level.
- `svelte-pixel-map/enhance`: the wheel and the drag for a zoomable map on a page that never runs Svelte, as a function (`enhance`) and as the text of a script (`enhanceScript`).
- Five grids: the world at 2° a cell (the default), and `svelte-pixel-map/grids/world-coarse` (3°), `world-fine` (1°), `world-finer` (0.5°) and `world-finest` (0.25°). Every independent country has a cell, and so do Kosovo, Taiwan, Palestine, Hong Kong, Macao, Puerto Rico and Greenland. The Golan Heights are drawn as part of Syria.
- `PixelMapLegend`, `createMapModel`, `renderSvg` (the map as a self-contained SVG string), `countryAt` and `PALETTE`.
- `svelte-pixel-map/core`: everything but the two components, as plain JavaScript, for a Node script or a server that isn't Svelte.
- Colours and the tooltip's look through CSS custom properties, with light and dark defaults.

[Unreleased]: https://github.com/serferdinand2/svelte-pixel-map/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/serferdinand2/svelte-pixel-map/releases/tag/v0.1.0
