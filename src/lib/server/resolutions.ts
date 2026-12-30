import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import {
	a1cLabs,
	bibleDays,
	bodyComp,
	glucoseReadings,
	pumpGlucose,
	settings,
	workouts
} from '$lib/server/db/schema';
import { APP_TZ, todayLabel } from '$lib/server/day';
import { addDays } from '$lib/energy';
import { gmiPct, TIR_LOW } from '$lib/glucose';
import {
	YEAR_END,
	YEAR_START,
	buildResolutions,
	dedupeSessions,
	summarize,
	type Resolution
} from '$lib/resolutions';

const KM_TO_MI = 0.621371;
const BASELINE_FROM = '2026-12-01'; // the half marathon pace starts from December's longest run
const localDay = new Intl.DateTimeFormat('en-CA', { timeZone: APP_TZ });
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

// 30 days of CGM ending at `to`: estimated A1C and % of readings under 70. Per day Dexcom
// wins, the pump's copy of the sensor fills days Dexcom couldn't be pulled (as in goals.ts).
async function glucoseWindow(to: string): Promise<{ a1c: number; lowPct: number } | null> {
	const from = addDays(to, -29);
	const daily = (t: typeof glucoseReadings | typeof pumpGlucose) =>
		db
			.select({
				date: t.date,
				n: sql<number>`count(*)::int`,
				sum: sql<number>`sum(${t.mgdl})::float8`,
				low: sql<number>`count(*) filter (where ${t.mgdl} < ${TIR_LOW})::int`
			})
			.from(t)
			.where(and(gte(t.date, from), lte(t.date, to)))
			.groupBy(t.date);
	const [dexcom, pump] = await Promise.all([daily(glucoseReadings), daily(pumpGlucose)]);
	const byDay = new Map([...pump, ...dexcom].map((r) => [r.date, r]));
	let n = 0;
	let sum = 0;
	let low = 0;
	for (const r of byDay.values()) {
		n += r.n;
		sum += r.sum;
		low += r.low;
	}
	return n ? { a1c: gmiPct(sum / n), lowPct: (low / n) * 100 } : null;
}

export type ResolutionsView = {
	today: string;
	started: boolean;
	over: boolean;
	rows: Resolution[];
	good: number;
	of: number;
	readToday: boolean;
	bibleDates: string[]; // newest first
	labs: { date: string; pct: number }[]; // newest first
	excused: boolean;
};

export async function loadResolutions(today = todayLabel()): Promise<ResolutionsView> {
	const to = today < YEAR_END ? today : YEAR_END;
	const woDate = sql`(${workouts.startedAt} at time zone 'UTC' at time zone ${APP_TZ})::date`;
	const bcDate = sql`(${bodyComp.measuredAt} at time zone 'UTC' at time zone ${APP_TZ})::date`;

	const [sessions, bible, labs, fat, now, baseline, [s]] = await Promise.all([
		db
			.select({
				name: workouts.name,
				startedAt: workouts.startedAt,
				endedAt: workouts.endedAt,
				distanceKm: workouts.distanceKm
			})
			.from(workouts)
			.where(and(sql`${woDate} >= ${BASELINE_FROM}::date`, sql`${woDate} <= ${to}::date`)),
		db
			.select({ date: bibleDays.date })
			.from(bibleDays)
			.where(and(gte(bibleDays.date, YEAR_START), lte(bibleDays.date, to)))
			.orderBy(desc(bibleDays.date)),
		db
			.select()
			.from(a1cLabs)
			.where(and(gte(a1cLabs.date, YEAR_START), lte(a1cLabs.date, to)))
			.orderBy(desc(a1cLabs.date)),
		db
			.select({ at: bodyComp.measuredAt, pct: bodyComp.bodyFatPct })
			.from(bodyComp)
			.where(
				and(
					sql`${bodyComp.bodyFatPct} is not null`,
					sql`${bcDate} >= ${YEAR_START}::date`,
					sql`${bcDate} <= ${to}::date`
				)
			)
			.orderBy(asc(bodyComp.measuredAt)),
		glucoseWindow(to),
		glucoseWindow(addDays(YEAR_START, -1)),
		db
			.select({ halfExcusedSince: settings.halfExcusedSince })
			.from(settings)
			.where(eq(settings.id, 1))
	]);

	// Same name matching as the weekly strength / running goals (goals.ts periodExtras).
	const named = (part: string) =>
		dedupeSessions(sessions.filter((w) => w.name.toLowerCase().includes(part))).map((w) => ({
			date: localDay.format(w.startedAt),
			mi: (w.distanceKm ?? 0) * KM_TO_MI
		}));
	const runs = named('run');
	const longest = (rows: { mi: number }[]) => rows.reduce((m, r) => Math.max(m, r.mi), 0);

	const weighIns = fat.map((r) => ({ date: localDay.format(r.at), pct: r.pct! }));
	const last = weighIns.at(-1);
	const first = weighIns[0];

	const rows = buildResolutions({
		today,
		miles: runs.filter((r) => r.date >= YEAR_START).reduce((sum, r) => sum + r.mi, 0),
		longestRunMi: longest(runs),
		longestYearMi: longest(runs.filter((r) => r.date >= YEAR_START)),
		longestBaselineMi: longest(runs.filter((r) => r.date < YEAR_START)),
		workouts: named('strength').filter((w) => w.date >= YEAR_START).length,
		bibleDays: bible.length,
		halfExcusedSince: s?.halfExcusedSince ?? null,
		a1cEstimate: now?.a1c ?? null,
		a1cBaseline: baseline?.a1c ?? null,
		lowPct: now?.lowPct ?? null,
		lastLab: labs[0] ?? null,
		bodyFat:
			first && last
				? {
						start: first.pct,
						startDate: first.date,
						// The scale's body-fat reading swings day to day — average the last week of them.
						current: mean(
							weighIns.filter((w) => w.date > addDays(last.date, -7)).map((w) => w.pct)
						),
						lastDate: last.date
					}
				: null
	});

	const bibleDates = bible.map((b) => b.date);
	return {
		today,
		started: today >= YEAR_START,
		over: today > YEAR_END,
		rows,
		...summarize(rows),
		readToday: bibleDates[0] === today,
		bibleDates,
		labs,
		excused: s?.halfExcusedSince != null
	};
}

// A real 2027 date that isn't in the future.
export function validResolutionDate(date: string, today = todayLabel()): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
	const d = new Date(`${date}T00:00:00Z`);
	if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return false;
	return date >= YEAR_START && date <= YEAR_END && date <= today;
}

export async function setBibleDay(date: string, read: boolean) {
	if (read) await db.insert(bibleDays).values({ date }).onConflictDoNothing();
	else await db.delete(bibleDays).where(eq(bibleDays.date, date));
}

export async function saveLab(date: string, pct: number) {
	await db
		.insert(a1cLabs)
		.values({ date, pct })
		.onConflictDoUpdate({ target: a1cLabs.date, set: { pct } });
}

export async function deleteLab(date: string) {
	await db.delete(a1cLabs).where(eq(a1cLabs.date, date));
}

export async function setHalfExcused(on: boolean) {
	const halfExcusedSince = on ? todayLabel() : null;
	await db
		.insert(settings)
		.values({ id: 1, halfExcusedSince })
		.onConflictDoUpdate({ target: settings.id, set: { halfExcusedSince } });
}
