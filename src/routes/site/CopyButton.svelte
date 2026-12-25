<script lang="ts">
	let { text, label = 'Copy' }: { text: string; label?: string } = $props();

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			return;
		}
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), 1600);
	}
</script>

<button type="button" class="copy" onclick={copy}>{copied ? 'Copied' : label}</button>
<span class="visually-hidden" role="status">{copied ? 'Copied to the clipboard' : ''}</span>

<style>
	.copy {
		min-width: 4.75rem;
		padding: 0.3rem 0.7rem;
		border: 1px solid var(--rule);
		border-radius: 6px;
		background: var(--paper);
		color: var(--ink);
		font: 500 0.8125rem/1.2 var(--sans);
		cursor: pointer;
	}

	.copy:hover {
		border-color: var(--muted);
	}
</style>
