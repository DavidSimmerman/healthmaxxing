<script lang="ts">
	import type { Resolution } from '$lib/resolutions';
	import { statusColor } from '$lib/resolutionColors';

	let { row }: { row: Resolution } = $props();
</script>

<!-- Progress toward the goal, with a white line where today's pace sits. -->
<div
	class="relative mt-2 h-2 rounded-full"
	style="background: rgba(255,255,255,0.1);"
	role="img"
	aria-label="{row.name}: {row.value}, {row.badge}"
>
	<div
		class="absolute inset-y-0 left-0 rounded-full"
		style="width: {row.fill * 100}%; background: {statusColor(row.status)};"
	></div>
	{#if row.tick != null}
		<div
			class="absolute -top-1 h-4 w-[3px] rounded bg-white"
			style="left: calc({row.tick * 100}% - 1px);"
		></div>
	{/if}
</div>
<div
	class="mt-1.5 flex justify-between text-[11px] tabular-nums"
	style="color: var(--color-text-muted);"
>
	<span>{row.left}</span><span>{row.right}</span>
</div>
