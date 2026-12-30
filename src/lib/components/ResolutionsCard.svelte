<script lang="ts">
	import { enhance } from '$app/forms';
	import { oneTap } from '$lib/actions/oneTap';
	import { invalidateAll } from '$app/navigation';
	import ResolutionBar from '$lib/components/ResolutionBar.svelte';
	import { statusColor } from '$lib/resolutionColors';
	import type { ResolutionsView } from '$lib/server/resolutions';

	let { view }: { view: ResolutionsView } = $props();

	const behind = $derived(view.rows.filter((r) => r.status === 'behind'));
	const dayOne = $derived(view.rows[0].status === 'upcoming');
	let failed = $state(false);
	// The action lives on /resolutions, so the default handler would navigate there.
	const bibleTap = oneTap(async ({ result }) => {
		failed = result.type !== 'success';
		if (!failed) await invalidateAll();
	});
</script>

<section class="card mt-4 p-5">
	<a href="/resolutions" class="flex items-center justify-between transition hover:brightness-125">
		<h2 class="font-semibold text-white">Resolutions</h2>
		<span class="flex items-center gap-1 text-sm" style="color: var(--color-text-muted);">
			{#if !view.started}
				Starts January 1
			{:else if dayOne}
				Day 1
			{:else}
				{view.good} of {view.of}
				{view.over ? 'met' : 'on pace or ahead'}
			{/if}
			<svg
				width="14"
				height="14"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2.5"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg
			>
		</span>
	</a>

	{#if behind.length}
		<p class="mt-3 text-xs" style="color: var(--color-text-muted);">Behind right now</p>
		{#each behind as r (r.key)}
			<div class="mt-3">
				<div class="flex justify-between gap-2 text-sm">
					<span class="text-white"
						>{r.name}<span class="ml-2" style="color: var(--color-text-muted);">now {r.value}</span
						></span
					>
					<span class="shrink-0 font-semibold" style="color: {statusColor(r.status)};"
						>{r.badge}</span
					>
				</div>
				<ResolutionBar row={r} />
			</div>
		{/each}
		<p class="mt-3 flex items-center gap-2 text-xs" style="color: var(--color-text-muted);">
			<span class="inline-block h-4 w-[3px] rounded bg-white"></span>Where you should be today
		</p>
	{/if}

	{#if view.started && !view.over}
		<form method="POST" action="/resolutions?/bible" use:enhance={bibleTap}>
			<input type="hidden" name="date" value={view.today} />
			<input type="hidden" name="on" value={view.readToday ? '0' : '1'} />
			<button
				class="mt-4 w-full rounded-xl py-3 text-sm font-semibold transition active:scale-95"
				style={view.readToday
					? 'background: rgba(74,222,128,0.14); color: #4ade80;'
					: 'background: rgba(255,255,255,0.1); color: #fff;'}
				>{view.readToday ? 'Bible reading logged (tap to undo)' : 'I read the Bible today'}</button
			>
		</form>
		{#if failed}
			<p class="mt-2 text-xs text-red-400" role="alert">That didn't save. Try again.</p>
		{/if}
	{/if}
</section>
