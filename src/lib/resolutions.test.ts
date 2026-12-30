import { describe, expect, it } from 'vitest';
import { buildResolutions, dedupeSessions, summarize, type ResolutionInputs } from './resolutions';

const base: ResolutionInputs = {
	today: '2027-03-31',
	miles: 212,
	longestRunMi: 8.5,
	longestYearMi: 8.5,
	longestBaselineMi: 6.9,
	workouts: 52,
	bibleDays: 49,
	halfExcusedSince: null,
	a1cEstimate: 7.3,
	a1cBaseline: 7.5,
	lowPct: 1.8,
	lastLab: null,
	bodyFat: { start: 20.2, startDate: '2027-01-01', current: 18.6, lastDate: '2027-03-31' }
};
const run = (o: Partial<ResolutionInputs> = {}) => {
	const rows = buildResolutions({ ...base, ...o });
	return { rows, by: Object.fromEntries(rows.map((r) => [r.key, r])), sum: summarize(rows) };
};

describe('resolutions', () => {
	it('matches the approved mockup on Mar 31', () => {
		const { by, sum } = run();
		expect(by.miles.badge).toBe('35 mi behind');
		expect(by.miles.note).toContain('Should be at 247 today');
		expect(by.workouts.badge).toBe('3 ahead');
		expect(by.bible.badge).toBe('On pace');
		expect(by.a1c.badge).toBe('0.2 behind');
		expect(by.bodyfat.badge).toBe('0.3 ahead');
		expect(by.half.status).not.toBe('behind');
		expect(sum).toEqual({ good: 4, of: 6 });
	});

	it('is neutral before and on Jan 1', () => {
		for (const today of ['2026-12-31', '2027-01-01']) {
			const { rows, by } = run({
				today,
				miles: 0,
				workouts: 0,
				bibleDays: 0,
				longestRunMi: 6.9,
				a1cEstimate: 7.5,
				bodyFat: null
			});
			expect(rows.some((r) => r.status === 'behind')).toBe(false);
			expect(by.miles.badge).toBe(today < '2027' ? 'Starts Jan 1' : 'Starts today');
			expect(by.miles.note).toContain('19.2 mi a week');
		}
	});

	it("does not call you behind for a day that isn't over", () => {
		// Jan 2: 2.7 mi due by the end of Jan 1, 5.5 by the end of today.
		expect(run({ today: '2027-01-02', miles: 3 }).by.miles.status).toBe('on');
		expect(run({ today: '2027-01-02', miles: 0 }).by.miles.status).toBe('behind');
	});

	it('takes an excused half marathon out of the count, but a finished one stays done', () => {
		const ex = run({ halfExcusedSince: '2027-03-31' });
		expect(ex.by.half.status).toBe('excused');
		expect(ex.sum).toEqual({ good: 3, of: 5 });
		expect(
			run({ halfExcusedSince: '2027-03-31', longestRunMi: 13.2, longestYearMi: 13.2 }).by.half
				.status
		).toBe('done');
	});

	it('A1C and body fat must hold to Dec 31, and only the latest lab completes A1C', () => {
		const mid = run({
			a1cEstimate: 5.8,
			lastLab: { date: '2027-03-01', pct: 5.8 },
			bodyFat: { ...base.bodyFat!, current: 14.5 }
		});
		expect(mid.by.a1c.status).toBe('hold');
		expect(mid.by.bodyfat.status).toBe('hold');

		const end = (o: Partial<ResolutionInputs>) => run({ today: '2028-01-05', ...o }).by;
		expect(end({ a1cEstimate: 5.8, lastLab: null }).a1c.status).toBe('missed');
		expect(end({ lastLab: { date: '2027-12-10', pct: 6.0 } }).a1c.status).toBe('missed');
		expect(end({ lastLab: { date: '2027-12-10', pct: 5.9 } }).a1c.status).toBe('done');
		const fat = { ...base.bodyFat!, current: 14.9 };
		expect(end({ bodyFat: { ...fat, lastDate: '2027-12-30' } }).bodyfat.status).toBe('done');
		expect(end({ bodyFat: { ...fat, lastDate: '2027-06-01' } }).bodyfat.status).toBe('missed');
	});

	it('never scores a rising A1C or body fat as progress, even from a start at goal', () => {
		const { by } = run({
			a1cBaseline: 5.8,
			a1cEstimate: 6.5,
			bodyFat: { ...base.bodyFat!, start: 14, current: 15.6 }
		});
		expect(by.a1c.badge).toBe('0.5 behind');
		expect(by.bodyfat.badge).toBe('0.6 behind');
	});

	it('needs a 2027 run to finish the half marathon', () => {
		const dec = { longestRunMi: 13.5, longestBaselineMi: 13.5, longestYearMi: 3 };
		expect(run(dec).by.half.status).toBe('on');
		expect(run({ ...dec, today: '2026-12-31' }).by.half.status).toBe('upcoming');
		expect(run({ ...dec, today: '2028-01-05' }).by.half.status).toBe('missed');
		expect(run({ ...dec, longestYearMi: 13.1 }).by.half.status).toBe('done');
	});

	it('asks for a weigh-in when the last one is stale', () => {
		const r = run({ bodyFat: { ...base.bodyFat!, lastDate: '2027-03-01' } });
		expect(r.by.bodyfat.badge).toBe('Needs a weigh-in');
		expect(r.sum.good).toBe(3);
	});

	it('marks counts done at the goal and missed after the year', () => {
		expect(run({ workouts: 200 }).by.workouts.status).toBe('done');
		expect(run({ today: '2028-01-05' }).by.miles.badge).toBe('788 mi short');
	});

	it('collapses double-recorded sessions but keeps back-to-back ones', () => {
		const s = (a: string, b: string | null, distanceKm: number | null) => ({
			startedAt: new Date(`2027-01-05T${a}Z`),
			endedAt: b ? new Date(`2027-01-05T${b}Z`) : null,
			distanceKm
		});
		const out = dedupeSessions([
			s('10:00:00', '10:30:00', 5),
			s('10:00:05', '10:31:00', 5.1),
			s('10:31:00', '10:50:00', 3)
		]);
		expect(out.map((w) => w.distanceKm)).toEqual([5.1, 3]);
		// A few-second false start recorded alongside the real run (seen Dec 19).
		expect(
			dedupeSessions([s('02:11:52', '02:11:57', null), s('02:11:56', '03:31:46', 11.2)]).reduce(
				(t, w) => t + (w.distanceKm ?? 0),
				0
			)
		).toBe(11.2);
	});
});
