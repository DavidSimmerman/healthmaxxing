import { isGood, type Status } from '$lib/resolutions';

export function statusColor(s: Status): string {
	if (isGood(s)) return '#4ade80';
	if (s === 'behind') return '#fb923c';
	if (s === 'missed') return '#f87171';
	if (s === 'excused') return '#7dd3fc';
	return '#a1a1aa';
}
