<script lang="ts">
	import { enhance } from '$app/forms';
	import { oneTap } from '$lib/actions/oneTap';
	import { pullToRefresh } from '$lib/actions/pullToRefresh';
	import ResolutionBar from '$lib/components/ResolutionBar.svelte';
	import { statusColor } from '$lib/resolutionColors';
	import { YEAR_DAYS, YEAR_END, YEAR_START } from '$lib/resolutions';
	import { daysBetween } from '$lib/energy';

	let { data, form } = $props();
	const view = $derived(data.view);
	const dayNo = $derived(daysBetween(YEAR_START, view.today) + 1);
	const behind = $derived(view.rows.filter((r) => r.status === 'behind').map((r) => r.name));
	const maxDate = $derived(view.today < YEAR_END ? view.today : YEAR_END);
	const hasTicks = $derived(view.rows.some((r) => r.tick != null));

	let open = $state<'bible' | 'lab' | null>(null);

	const bibleTap = oneTap();
	const excuseTap = oneTap();

	const fmt = (d: string) =>
		new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', {
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
	const btn =
		'rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/20 active:scale-95';
	const field = 'rounded-lg border bg-transparent px-3 py-2 text-sm text-white';
	const fieldStyle = 'border-color: rgba(255,255,255,0.15); color-scheme: dark;';
</script>

<svelte:head><title>Resolutions</title></svelte:head>

<main
	class="mx-auto max-w-md p-6"
	style="padding-bottom: calc(3rem + env(safe-area-inset-bottom));"
	use:pullToRefresh
>
	<header class="mb-5 flex items-center gap-3">
		<a
			href="/"
			class="card-sm flex h-9 w-9 shrink-0 items-center justify-center text-white transition hover:brightness-125"
			aria-label="Back to today"
		>
			<svg
				width="16"
				height="16"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.5"
				stroke-linecap="round"
				stroke-linejoin="round"><path d="M15 18l-6-6 6-6" /></svg
			>
		</a>
		<div>
			<p
				class="text-xs font-semibold tracking-widest uppercase"
				style="color: var(--color-text-subtle);"
			>
				2027
			</p>
			<h1 class="text-2xl font-bold text-white">Resolutions</h1>
		</div>
	</header>

	<section class="card mb-3 p-5">
		{#if !view.started}
			<p class="text-2xl font-bold text-white">Starts January 1</p>
			<p class="mt-1 text-sm" style="color: var(--color-text-muted);">
				Nothing counts yet. This is where you stand going in.
			</p>
		{:else if dayNo === 1}
			<p class="text-2xl font-bold text-white">
				Day 1 <span class="text-base font-semibold" style="color: var(--color-text-muted);"
					>of {YEAR_DAYS}</span
				>
			</p>
			<p class="mt-1 text-sm" style="color: var(--color-text-muted);">
				Ahead or behind shows from tomorrow.
			</p>
		{:else}
			<p class="text-2xl font-bold text-white">
				{view.good} of {view.of}
				<span class="text-base font-semibold" style="color: var(--color-text-muted);"
					>{view.over ? 'met' : 'on pace or ahead'}</span
				>
			</p>
			<p class="mt-1 text-sm" style="color: var(--color-text-muted);">
				{#if view.over}
					2027 is over.
				{:else}
					Day {dayNo} of {YEAR_DAYS}.{#if behind.length}&nbsp;Behind: {behind.join(', ')}.{/if}
				{/if}
			</p>
		{/if}
		{#if hasTicks}
			<p class="mt-3 flex items-center gap-2 text-xs" style="color: var(--color-text-muted);">
				<span class="inline-block h-4 w-[3px] rounded bg-white"></span>White line = where you should
				be today
			</p>
		{/if}
	</section>

	{#each view.rows as r (r.key)}
		{@const color = statusColor(r.status)}
		<section class="card mb-3 p-4" data-key={r.key} data-status={r.status}>
			<div class="flex items-center justify-between gap-2">
				<h2 class="text-sm font-semibold text-white">{r.name}</h2>
				<span
					class="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold"
					style="color: {color}; background: color-mix(in srgb, {color} 14%, transparent);"
					>{r.badge}</span
				>
			</div>
			<p class="mt-1 text-xl font-bold text-white tabular-nums">
				{r.value}
				<span class="text-xs font-normal" style="color: var(--color-text-muted);">{r.of}</span>
			</p>
			<ResolutionBar row={r} />
			{#if r.note}
				<p class="mt-2 text-xs leading-relaxed" style="color: var(--color-text-muted);">{r.note}</p>
			{/if}

			{#if r.key === 'half' && r.status !== 'done' && !view.over}
				<form method="POST" action="?/excuse" use:enhance={excuseTap} class="mt-3">
					<input type="hidden" name="on" value={view.excused ? '0' : '1'} />
					<button class={btn}
						>{view.excused ? 'Turn exception off' : 'Blood sugar exception'}</button
					>
				</form>
			{/if}

			{#if r.key === 'bible' && view.started}
				<div class="mt-3 flex flex-wrap gap-2">
					{#if !view.over}
						<form method="POST" action="?/bible" use:enhance={bibleTap}>
							<input type="hidden" name="date" value={view.today} />
							<input type="hidden" name="on" value={view.readToday ? '0' : '1'} />
							<button class={btn}
								>{view.readToday ? 'Logged for today (undo)' : 'I read today'}</button
							>
						</form>
					{/if}
					<button
						type="button"
						class={btn}
						aria-expanded={open === 'bible'}
						onclick={() => (open = open === 'bible' ? null : 'bible')}>Log an earlier day</button
					>
				</div>
				{#if open === 'bible'}
					<form
						method="POST"
						action="?/bible"
						use:enhance={() =>
							({ update }) =>
								update({ reset: false })}
						class="mt-3 flex flex-wrap items-center gap-2"
					>
						<input
							type="date"
							name="date"
							required
							min={YEAR_START}
							max={maxDate}
							aria-label="Day you read"
							class={field}
							style={fieldStyle}
						/>
						<button class={btn} name="on" value="1">Add</button>
						<button class={btn} name="on" value="0">Remove</button>
					</form>
					{#if view.bibleDates.length}
						<p class="mt-2 text-xs" style="color: var(--color-text-muted);">
							Recent: {view.bibleDates.slice(0, 7).map(fmt).join(', ')}
						</p>
					{/if}
				{/if}
				{#if form?.bibleError}
					<p class="mt-2 text-xs text-red-400" role="alert">{form.bibleError}</p>
				{/if}
			{/if}

			{#if r.key === 'a1c' && view.started}
				<button
					type="button"
					class="mt-3 {btn}"
					aria-expanded={open === 'lab'}
					onclick={() => (open = open === 'lab' ? null : 'lab')}
					>{open === 'lab' ? 'Close' : 'Add lab result'}</button
				>
				{#if open === 'lab'}
					<form
						method="POST"
						action="?/lab"
						use:enhance={() =>
							async ({ result, update }) => {
								await update({ reset: false });
								if (result.type === 'success') open = null;
							}}
						class="mt-3 flex flex-wrap gap-2"
					>
						<input
							type="number"
							name="pct"
							required
							step="0.1"
							min="3"
							max="20"
							inputmode="decimal"
							placeholder="A1C %"
							aria-label="A1C percent"
							class="w-24 {field}"
							style={fieldStyle}
						/>
						<input
							type="date"
							name="date"
							required
							value={maxDate}
							min={YEAR_START}
							max={maxDate}
							aria-label="Lab date"
							class={field}
							style={fieldStyle}
						/>
						<button class={btn}>Save</button>
					</form>
					{#each view.labs as l (l.date)}
						<form
							method="POST"
							action="?/deleteLab"
							use:enhance
							class="mt-2 flex items-center justify-between text-xs"
							style="color: var(--color-text-muted);"
						>
							<input type="hidden" name="date" value={l.date} />
							<span>{l.pct.toFixed(1)} on {fmt(l.date)}</span>
							<button class="underline">Remove</button>
						</form>
					{/each}
				{/if}
				{#if form?.labError}
					<p class="mt-2 text-xs text-red-400" role="alert">{form.labError}</p>
				{/if}
			{/if}
		</section>
	{/each}
</main>
