# Changelog

All notable changes to this project are documented in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-25

First release.

### Added

- `PixelMap`: a world map drawn as a grid of pixels, each country tinted by the strength of its value.
- Several series at once, each in its own colour. Where more than one has a value in a country, the strongest tints the pixels and the next two are drawn over it as hatching and cross-hatching.
- A hover and focus state for every country, with a tooltip, that works from CSS alone. With JavaScript the tooltip follows the pointer, the arrow keys move between countries, and a country can be picked (`selectable`, `bind:selected`, `onselect`).
- Scales (`linear`, `sqrt`, `log`, `quantile`, or your own function), `steps`, `floor`, `gap`, square or round cells, and `remap` to draw one territory as part of another.
- `bounds`, to draw only part of the world: Europe is `[-12, 34, 46, 72]`.
- Three grids: the world at 2° a cell (the default), and `svelte-pixel-map/grids/world-coarse` (3°) and `svelte-pixel-map/grids/world-fine` (1°).
- `PixelMapLegend`, `createMapModel`, `renderSvg` (the map as a self-contained SVG string), `countryAt` and `PALETTE`.
- `svelte-pixel-map/core`: everything but the two components, as plain JavaScript, for a Node script or a server that isn't Svelte.
- Colours and the tooltip's look through CSS custom properties, with light and dark defaults.

[Unreleased]: https://github.com/serferdinand2/svelte-pixel-map/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/serferdinand2/svelte-pixel-map/releases/tag/v0.1.0
