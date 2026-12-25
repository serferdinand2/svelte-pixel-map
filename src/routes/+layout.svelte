<script lang="ts">
	import { asset } from '$app/paths';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={asset('favicon.svg')} type="image/svg+xml" />
</svelte:head>

{@render children()}

<style>
	/* The page's own colours. Like the map's, each pairs a light and a dark value. */
	:global(:root) {
		color-scheme: light dark;

		--paper: light-dark(#fcfcfd, #17191e);
		--ink: light-dark(#16181d, #eceef2);
		--muted: light-dark(#585e69, #a3aab6);
		--rule: light-dark(#e3e6eb, #2c3038);
		--well: light-dark(#f1f3f6, #1f2228);
		--accent: light-dark(#1a66c4, #78b1f7);

		--sans:
			system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', 'Noto Sans', Arial, sans-serif;
		--mono: ui-monospace, 'SF Mono', 'Cascadia Code', 'Roboto Mono', Menlo, Consolas, monospace;
	}

	/* The theme switch: its radios work without JavaScript, data-theme is what JavaScript sets. */
	:global(:root:has(input[name='spm-theme'][value='light']:checked)),
	:global(:root[data-theme='light']) {
		color-scheme: light;
	}

	:global(:root:has(input[name='spm-theme'][value='dark']:checked)),
	:global(:root[data-theme='dark']) {
		color-scheme: dark;
	}

	:global(html) {
		scroll-padding-top: 1.5rem;
		-webkit-text-size-adjust: 100%;
		text-size-adjust: 100%;
	}

	@media (prefers-reduced-motion: no-preference) {
		:global(html) {
			scroll-behavior: smooth;
		}
	}

	:global(body) {
		margin: 0;
		background: var(--paper);
		color: var(--ink);
		font-family: var(--sans);
		font-size: 1rem;
		line-height: 1.6;
	}

	:global(*, *::before, *::after) {
		box-sizing: border-box;
	}

	:global(a) {
		color: var(--accent);
		text-underline-offset: 0.2em;
	}

	:global(code) {
		font-family: var(--mono);
		font-size: 0.875em;
	}

	:global(:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	:global(.visually-hidden) {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
		border: 0;
	}
</style>
