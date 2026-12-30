import { addDays, daysBetween } from '$lib/energy';

// David's 2027 resolutions, scored for pace. Pure — the queries live in
// $lib/server/resolutions. "Pace" is a straight line from Jan 1 to Dec 31.

export const YEAR_START = '2027-01-01';
export const YEAR_END = '2027-12-31';
export const YEAR_DAYS = daysBetween(YEAR_START, YEAR_END) + 1;

export const MILES_GOAL = 1000;
export const HALF_MILES = 13.1;
export const WORKOUTS_GOAL = 200;
export const BIBLE_GOAL = 200;
export const A1C_GOAL = 6.0; // strictly under
export const BODY_FAT_GOAL = 15; // strictly below
const STALE_WEIGH_IN_DAYS = 14;

export type Status =
	| 'upcoming' // no pace yet: before Jan 1, or day one
	| 'ahead'
	| 'on'
	| 'behind'
	| 'hold' // A1C / body fat at goal — has to still be there on Dec 31
	| 'done'
	| 'missed' // the year ended short
	| 'excused'
	| 'nodata';

export type ResolutionKey = 'miles' | 'half' | 'workouts' | 'bible' | 'a1c' | 'bodyfat';

export type Resolution = {
	key: ResolutionKey;
	name: string;
	value: string;
	of: string;
	left: string; // bar end labels
	right: string;
	fill: number; // 0–1
	tick: number | null; // 0–1: where today's pace sits on the bar
	status: Status;
	badge: string;
	note: string;
};

export type ResolutionInputs = {
	today: string;
	miles: number;
	longestRunMi: number; // since Dec 1, so the pace line has a starting point
	longestYearMi: number; // 2027 only: what decides the half marathon
	longestBaselineMi: number; // December 2026
	workouts: number;
	bibleDays: number;
	halfExcusedSince: string | null;
	a1cEstimate: number | null; // trailing 30-day CGM estimate
	a1cBaseline: number | null; // the 30 days before Jan 1
	lowPct: number | null; // % of trailing 30-day readings under 70
	lastLab: { date: string; pct: number } | null; // newest lab drawn in 2027
	bodyFat: { start: number; startDate: string; current: number; lastDate: string } | null;
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const fmtDate = (d: string) =>
	new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'short',
		day: 'numeric',
		timeZone: 'UTC'
	});
const toStep = (n: number, step: number) => Math.round(n / step) * step;
const dec = (step: number) => (step < 1 ? 1 : 0);

type Pace = { status: Status; by: number; expected: number };

// Compare `value` with the straight line from `start` (on `from`) to `goal` (Dec 31).
// `lower` = lower is better (A1C, body fat). It's stated, not inferred from the endpoints: a
// start already past the goal would flip the inferred direction and score a rise as progress.
// From such a start the line is flat at the goal. Behind means short of where YESTERDAY should have ended —
// today isn't over, so it can't put you behind — while the distance shown is against
// today's mark, rounded the same way the two numbers on the card are, so they subtract.
export function pace(
	value: number,
	start: number,
	goal: number,
	today: string,
	step: number,
	from = YEAR_START,
	// Day counts run Jan 1 = 1/365; a measured start (a weigh-in) is day zero of its line.
	inclusive = true,
	lower = false
): Pace {
	const base = lower ? Math.max(start, goal) : Math.min(start, goal);
	const lead = inclusive ? 1 : 0;
	const total = daysBetween(from, YEAR_END) + lead;
	const at = (d: string) =>
		base + (goal - base) * clamp01(total > 0 ? (daysBetween(from, d) + lead) / total : 1);
	const dir = lower ? -1 : 1;
	const expected = at(today);
	const gap = dir * (toStep(value, step) - toStep(expected, step));
	const by = Math.round(Math.abs(gap) / step) * step;
	// Whole-number goals can't sit at 48.8, so yesterday's mark rounds down.
	const yesterday = at(addDays(today, -1));
	const mark = step === 1 && dir === 1 ? Math.floor(yesterday) : yesterday;
	const behind = dir * (value - mark) < 0 && gap < 0 && by >= step;
	const ahead = gap > 0 && by >= step;
	return { status: behind ? 'behind' : ahead ? 'ahead' : 'on', by, expected };
}

function badgeFor(p: Pace, step: number, unit = ''): string {
	if (p.status === 'on') return 'On pace';
	return `${p.by.toFixed(dec(step))}${unit} ${p.status}`;
}

export function buildResolutions(i: ResolutionInputs): Resolution[] {
	const over = i.today > YEAR_END;
	const today = over ? YEAR_END : i.today;
	const upcoming = today <= YEAR_START;
	const startBadge = today < YEAR_START ? 'Starts Jan 1' : 'Starts today';
	const elapsed = today < YEAR_START ? 0 : (daysBetween(YEAR_START, today) + 1) / YEAR_DAYS;
	// Today still counts: it's a day you can run, lift or read on.
	const weeksLeft = (daysBetween(today < YEAR_START ? YEAR_START : today, YEAR_END) + 1) / 7;

	const count = (
		key: ResolutionKey,
		name: string,
		value: number,
		goal: number,
		of: string,
		unit: string, // for the badge, e.g. ' mi'
		perWeek: string // e.g. 'mi a week'
	): Resolution => {
		const shown = Math.floor(value);
		const p = pace(shown, 0, goal, today, 1);
		const rate = ((goal - value) / weeksLeft).toFixed(1);
		const done = value >= goal;
		const status: Status = done ? 'done' : over ? 'missed' : upcoming ? 'upcoming' : p.status;
		return {
			key,
			name,
			value: shown.toLocaleString('en-US'),
			of,
			left: '0',
			right: goal.toLocaleString('en-US'),
			fill: clamp01(value / goal),
			tick: upcoming || done || over ? null : elapsed,
			status,
			badge: done
				? 'Done'
				: over
					? `${goal - shown}${unit} short`
					: upcoming
						? startBadge
						: badgeFor(p, 1, unit),
			note:
				done || over
					? ''
					: upcoming
						? `${rate} ${perWeek} gets you there.`
						: `Should be at ${Math.round(p.expected)} today. ${rate} ${perWeek} from here gets you there.`
		};
	};

	const half = (): Resolution => {
		const start = Math.min(i.longestBaselineMi, HALF_MILES);
		const best = i.longestRunMi;
		const done = i.longestYearMi >= HALF_MILES;
		// A 13.1+ run from December shows you're able, but can't put you ahead of a 2027 goal.
		const p = pace(Math.min(best, HALF_MILES), start, HALF_MILES, today, 0.1);
		const excused = !done && i.halfExcusedSince != null;
		const status: Status = done
			? 'done'
			: excused
				? 'excused'
				: over
					? 'missed'
					: upcoming
						? 'upcoming'
						: p.status;
		return {
			key: 'half',
			name: 'Half marathon',
			value: `${best.toFixed(1)} mi`,
			of: 'longest run',
			left: `${start.toFixed(1)} in Dec`,
			right: HALF_MILES.toFixed(1),
			fill: done ? 1 : start < HALF_MILES ? clamp01((best - start) / (HALF_MILES - start)) : 0,
			tick: ['ahead', 'on', 'behind'].includes(status) ? elapsed : null,
			status,
			badge: done
				? 'Done'
				: excused
					? 'Excused'
					: over
						? 'Not run'
						: upcoming
							? startBadge
							: badgeFor(p, 0.1, ' mi'),
			note: excused
				? `Blood sugar exception on since ${fmtDate(i.halfExcusedSince!)}. Not counted for or against you.`
				: done || over
					? ''
					: upcoming
						? 'Done when one run reaches 13.1 miles.'
						: `Longest run should be near ${p.expected.toFixed(1)} today. Done when one run reaches 13.1.`
		};
	};

	const a1c = (): Resolution => {
		const cur = i.a1cEstimate;
		const start = i.a1cBaseline ?? cur;
		const rule = ' Pace uses the Dexcom estimate; your last lab of the year decides it.';
		const lab = i.lastLab
			? `Last lab: ${i.lastLab.pct.toFixed(1)} on ${fmtDate(i.lastLab.date)}.`
			: 'Last lab: none yet.';
		const lows =
			i.lowPct != null
				? ` Glucose lows (under 70): ${i.lowPct.toFixed(1)}% of the time; keep that under 4%.`
				: '';
		const base = {
			key: 'a1c' as const,
			name: 'A1C under 6.0',
			value: cur != null ? cur.toFixed(1) : 'No data',
			of: cur != null ? '30-day Dexcom estimate' : '',
			left: start != null ? `${start.toFixed(1)} at start` : '',
			right: 'under 6.0'
		};
		// Only a lab counts, and it has to be the latest one: the goal is to finish the
		// year there, not to have touched it once.
		if (over) {
			const ok = i.lastLab != null && i.lastLab.pct < A1C_GOAL;
			return {
				...base,
				fill: ok ? 1 : 0,
				tick: null,
				status: ok ? 'done' : 'missed',
				badge: ok ? 'Done' : 'Not met',
				note: lab
			};
		}
		if (cur == null || start == null)
			return {
				...base,
				fill: 0,
				tick: null,
				status: 'nodata',
				badge: 'No glucose data',
				note: lab
			};
		const met = cur < A1C_GOAL;
		const p = pace(cur, start, A1C_GOAL, today, 0.1, YEAR_START, true, true);
		const status: Status = upcoming ? 'upcoming' : met ? 'hold' : p.status;
		return {
			...base,
			fill: upcoming
				? 0
				: met
					? 1
					: start > A1C_GOAL
						? clamp01((start - cur) / (start - A1C_GOAL))
						: 0,
			tick: status === 'upcoming' || met || start <= A1C_GOAL ? null : elapsed,
			status,
			badge: upcoming ? startBadge : met ? 'At goal, hold it' : badgeFor(p, 0.1),
			note: `${upcoming || met ? '' : `Should be near ${p.expected.toFixed(1)} today. `}${lab}${rule}${lows}`
		};
	};

	const bodyfat = (): Resolution => {
		const b = i.bodyFat;
		const base = { key: 'bodyfat' as const, name: 'Body fat below 15%', right: 'below 15' };
		if (!b)
			return {
				...base,
				value: 'No weigh-in',
				of: '',
				left: 'first weigh-in',
				fill: 0,
				tick: null,
				status: over ? 'missed' : today < YEAR_START ? 'upcoming' : 'nodata',
				badge: over ? 'Not met' : today < YEAR_START ? startBadge : 'Needs a weigh-in',
				note: over ? '' : 'Your first weigh-in of 2027 sets the starting point.'
			};
		const met = b.current < BODY_FAT_GOAL;
		const stale = daysBetween(b.lastDate, today) > STALE_WEIGH_IN_DAYS;
		const first = today <= b.startDate;
		const p = pace(b.current, b.start, BODY_FAT_GOAL, today, 0.1, b.startDate, false, true);
		const lineDays = daysBetween(b.startDate, YEAR_END);
		const status: Status = over
			? met && !stale
				? 'done'
				: 'missed'
			: stale
				? 'nodata'
				: met
					? 'hold'
					: first
						? 'upcoming'
						: p.status;
		const paced = ['ahead', 'on', 'behind'].includes(status);
		return {
			...base,
			value: `${b.current.toFixed(1)}%`,
			of: stale ? `last weighed ${fmtDate(b.lastDate)}` : '7-day average',
			left: `${b.start.toFixed(1)} at first weigh-in`,
			fill: met
				? 1
				: b.start > BODY_FAT_GOAL
					? clamp01((b.start - b.current) / (b.start - BODY_FAT_GOAL))
					: 0,
			tick:
				paced && b.start > BODY_FAT_GOAL && lineDays > 0
					? clamp01(daysBetween(b.startDate, today) / lineDays)
					: null,
			status,
			badge: over
				? status === 'done'
					? 'Done'
					: 'Not met'
				: stale
					? 'Needs a weigh-in'
					: met
						? 'At goal, hold it'
						: first
							? 'Starting point set'
							: badgeFor(p, 0.1),
			note: over
				? ''
				: stale
					? 'Weigh in to see whether you are on pace.'
					: paced
						? `Should be near ${p.expected.toFixed(1)}% today. Has to be below 15% on Dec 31.`
						: 'Has to be below 15% on Dec 31.'
		};
	};

	return [
		count('miles', 'Run 1,000 miles', i.miles, MILES_GOAL, 'of 1,000 mi', ' mi', 'mi a week'),
		half(),
		count('workouts', '200 lifting workouts', i.workouts, WORKOUTS_GOAL, 'of 200', '', 'a week'),
		count(
			'bible',
			'Read the Bible 200 days',
			i.bibleDays,
			BIBLE_GOAL,
			'of 200 days',
			'',
			'days a week'
		),
		a1c(),
		bodyfat()
	];
}

export const isGood = (s: Status) => s === 'ahead' || s === 'on' || s === 'hold' || s === 'done';

export function summarize(rows: Resolution[]): { good: number; of: number } {
	const counted = rows.filter((r) => r.status !== 'excused');
	return { good: counted.filter((r) => isGood(r.status)).length, of: counted.length };
}

// Apple Health can hold the same session twice (two apps or devices recording it). Collapse
// sessions that overlap by more than half of the shorter one, keeping the longer distance.
export function dedupeSessions<
	T extends { startedAt: Date; endedAt: Date | null; distanceKm: number | null }
>(rows: T[]): T[] {
	const end = (w: T) => (w.endedAt ?? w.startedAt).getTime();
	const out: T[] = [];
	for (const w of [...rows].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())) {
		const s = w.startedAt.getTime();
		const at = out.findIndex((k) => {
			const shorter = Math.min(end(k) - k.startedAt.getTime(), end(w) - s);
			const overlap = Math.min(end(k), end(w)) - Math.max(k.startedAt.getTime(), s);
			return shorter > 0 ? overlap / shorter > 0.5 : overlap >= 0;
		});
		if (at < 0) out.push(w);
		else if ((w.distanceKm ?? 0) > (out[at].distanceKm ?? 0)) out[at] = w;
	}
	return out;
}
