<script lang="ts">
	import CopyButton from './CopyButton.svelte';

	let {
		code,
		file,
		copy = true
	}: {
		/** The text shown, as written. */
		code: string;
		/** Named in the bar above the code. */
		file: string;
		copy?: boolean;
	} = $props();

	const text = $derived(code.trimEnd());
</script>

<div class="code">
	<div class="bar">
		<span class="file">{file}</span>
		{#if copy}<CopyButton {text} />{/if}
	</div>
	<pre><code>{text}</code></pre>
</div>

<style>
	.code {
		min-width: 0;
		border-radius: 8px;
		background: var(--well);
	}

	.bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.45rem 0.5rem 0.45rem 1rem;
		border-bottom: 1px solid var(--rule);
	}

	.file {
		color: var(--muted);
		font: 0.8125rem/1.2 var(--mono);
	}

	pre {
		margin: 0;
		padding: 1rem;
		overflow-x: auto;
		font: 0.8125rem/1.65 var(--mono);
		tab-size: 2;
	}

	code {
		font: inherit;
	}
</style>
