# Contributing

Thank you for helping with svelte-pixel-map. This project follows the [code of conduct](CODE_OF_CONDUCT.md).

## Prerequisites

- Node 24
- npm

## Set up

```sh
git clone https://github.com/serferdinand2/svelte-pixel-map.git
cd svelte-pixel-map
npm ci
npx playwright install --with-deps chromium
```

The Playwright step installs the browser that the component tests use.

## Run the demo site

```sh
npm run dev
```

The demo site lives in `src/routes`. The library itself lives in `src/lib`.

## Before you open a pull request

Run all four checks. CI runs the same ones.

```sh
npm run lint
npm run check
npm test
npm run build
```

Run `npm run format` to fix Prettier complaints. Add a line under Unreleased in `CHANGELOG.md` for any change a user would notice.

## Tests

Tests live under `tests/`, never next to the source. Vitest runs two projects:

- `tests/unit/*.spec.ts` runs in Node. Use it for logic that needs no DOM.
- `tests/component/*.svelte.spec.ts` runs in Chromium through Playwright. Use it for anything that renders a component.

## Map data

The files in `src/lib/grids/` are generated from Natural Earth data by `npm run grids`. They are committed, so users never run the generator. Never edit them by hand. To change the map, change the generator in `scripts/` and run it again, then commit the result with the change.

## Releases

A release is a push to `main` that changes the version. A maintainer cuts one:

```sh
npm version <patch|minor>
git push
```

Every push to `main` runs the release workflow. It runs the checks, and when the version in `package.json` is not on npm yet, it publishes that version, tags the commit and creates a GitHub release. A push that leaves the version alone publishes nothing.
