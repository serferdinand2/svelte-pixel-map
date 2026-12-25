<script lang="ts" generics="T extends string | number">
	let {
		legend,
		name,
		options,
		value = $bindable()
	}: {
		legend: string;
		name: string;
		options: { value: T; label: string }[];
		value: T;
	} = $props();
</script>

<fieldset class="segmented">
	<legend>{legend}</legend>
	<div class="options">
		{#each options as option (option.value)}
			<label>
				<input type="radio" {name} value={option.value} bind:group={value} />
				<span>{option.label}</span>
			</label>
		{/each}
	</div>
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}

	legend {
		margin-bottom: 0.4rem;
		padding: 0;
		font-size: 0.875rem;
		font-weight: 600;
	}

	.options {
		display: flex;
		flex-wrap: wrap;
		gap: 2px;
		padding: 2px;
		border-radius: 8px;
		background: var(--well);
	}

	label {
		position: relative;
		flex: 1 1 auto;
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
		padding: 0.4rem 0.6rem;
		border-radius: 6px;
		color: var(--muted);
		font-size: 0.8125rem;
		line-height: 1.2;
		text-align: center;
		white-space: nowrap;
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
