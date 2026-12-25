<!--
	Three radios. Without JavaScript the layout's `:has()` rules follow the checked one; with it,
	the choice is kept in localStorage and set on <html> (app.html restores it before first paint).
-->
<script lang="ts">
	import { onMount } from 'svelte';

	type Theme = 'auto' | 'light' | 'dark';

	const KEY = 'spm-demo-theme';
	const OPTIONS: { value: Theme; label: string }[] = [
		{ value: 'auto', label: 'Auto' },
		{ value: 'light', label: 'Light' },
		{ value: 'dark', label: 'Dark' }
	];

	let theme = $state<Theme>('auto');

	onMount(() => {
		const stored = document.documentElement.dataset.theme;
		if (stored === 'light' || stored === 'dark') theme = stored;
	});

	function choose(next: Theme) {
		theme = next;
		const root = document.documentElement;
		try {
			if (next === 'auto') localStorage.removeItem(KEY);
			else localStorage.setItem(KEY, next);
		} catch {
			// Storage refused: the choice lasts until the page is left.
		}
		if (next === 'auto') delete root.dataset.theme;
		else root.dataset.theme = next;
	}
</script>

<fieldset class="theme">
	<legend class="visually-hidden">Colour scheme</legend>
	{#each OPTIONS as option (option.value)}
		<label>
			<input
				type="radio"
				name="spm-theme"
				value={option.value}
				checked={theme === option.value}
				onchange={() => choose(option.value)}
			/>
			<span>{option.label}</span>
		</label>
	{/each}
</fieldset>

<style>
	fieldset {
		display: flex;
		gap: 2px;
		margin: 0;
		padding: 2px;
		border: 0;
		border-radius: 8px;
		background: var(--well);
	}

	label {
		position: relative;
	}

	input {
		position: absolute;
		inset: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}

	span {
		display: block;
		padding: 0.25rem 0.55rem;
		border-radius: 6px;
		color: var(--muted);
		font-size: 0.8125rem;
		line-height: 1.3;
	}

	label:hover span {
		color: var(--ink);
	}

	input:checked + span {
		background: var(--paper);
		box-shadow: 0 0 0 1px var(--rule);
		color: var(--ink);
		font-weight: 600;
	}

	input:focus-visible + span {
		outline: 2px solid var(--accent);
		outline-offset: 1px;
	}
</style>
