<script lang="ts">
	import type { Snippet } from 'svelte';
	import Code from './Code.svelte';

	let {
		id,
		title,
		code,
		file,
		children,
		demo
	}: {
		id: string;
		title: string;
		code: string;
		file: string;
		/** What the example shows, in a few sentences. */
		children: Snippet;
		/** The example running. */
		demo: Snippet;
	} = $props();
</script>

<article class="example" {id} aria-labelledby="{id}-title">
	<div class="text">
		<h3 id="{id}-title"><a href="#{id}">{title}</a></h3>
		{@render children()}
	</div>
	<div class="demo">
		{@render demo()}
	</div>
	<div class="source">
		<Code {code} {file} />
	</div>
</article>

<style>
	.example {
		display: grid;
		grid-template-areas: 'text' 'demo' 'source';
		gap: 1.25rem;
		padding-block: 2.5rem;
		border-top: 1px solid var(--rule);
	}

	@media (min-width: 60rem) {
		.example {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			grid-template-areas: 'text demo' 'source source';
			align-items: start;
			gap: 1.75rem 3rem;
		}
	}

	.text {
		grid-area: text;
		max-width: 34rem;
	}

	.text :global(p) {
		margin: 0 0 0.75rem;
	}

	h3 {
		margin: 0 0 0.6rem;
		font-size: 1.25rem;
		font-weight: 650;
		letter-spacing: -0.01em;
		line-height: 1.3;
	}

	h3 a {
		color: inherit;
		text-decoration: none;
	}

	h3 a:hover {
		text-decoration: underline;
	}

	.demo {
		grid-area: demo;
		min-width: 0;
		font-size: 0.875rem;
	}

	.demo :global(p) {
		margin: 0.75rem 0 0.5rem;
	}

	.demo :global(label) {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		margin-bottom: 0.75rem;
		cursor: pointer;
	}

	.demo :global(input[type='checkbox']) {
		width: 1rem;
		height: 1rem;
		margin: 0;
		accent-color: var(--accent);
	}

	.demo :global(button) {
		padding: 0.35rem 0.8rem;
		border: 1px solid var(--rule);
		border-radius: 6px;
		background: var(--paper);
		color: var(--ink);
		font: inherit;
		cursor: pointer;
	}

	.demo :global(button:disabled) {
		color: var(--muted);
		cursor: default;
	}

	.source {
		grid-area: source;
		min-width: 0;
	}
</style>
