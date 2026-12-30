import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Resolutions against real tables. Seeds data, so it only runs when every
// table it writes to is empty, and removes only its own rows — never a dev DB with real data. Skipped without DATABASE_URL.
const url = process.env.DATABASE_URL;

describe.skipIf(!url)('resolutions queries', () => {
	let sql: import('postgres').Sql;
	let empty = false;

	beforeAll(async () => {
		const { default: postgres } = await import('postgres');
		sql = postgres(url!, { max: 1 });
		const [{ n }] = await sql`SELECT (SELECT count(*) FROM workouts)
			+ (SELECT count(*) FROM bible_days) + (SELECT count(*) FROM a1c_labs) AS n`;
		empty = Number(n) === 0;
		if (!empty) return;
		const wo = (id: string, name: string, a: string, b: string, km: number | null) =>
			sql`INSERT INTO workouts (hk_uuid, name, started_at, ended_at, distance_km)
				VALUES (${'res-' + id}, ${name}, ${a}, ${b}, ${km})`;
		await wo('dec', 'Run', '2026-12-20T02:00:00Z', '2026-12-20T03:20:00Z', 11.17541);
		// 11 PM ET on Dec 31 is already Jan 1 in UTC — it belongs to 2026.
		await wo('nye', 'Run', '2027-01-01T04:00:00Z', '2027-01-01T04:30:00Z', 5);
		await wo('jan', 'Run', '2027-01-02T15:00:00Z', '2027-01-02T16:00:00Z', 10);
		await wo('dup', 'Run', '2027-01-02T15:00:03Z', '2027-01-02T16:00:00Z', 9.9);
		await wo('walk', 'Walk', '2027-01-03T15:00:00Z', '2027-01-03T16:00:00Z', 4);
		await wo('lift', 'Strength Training', '2027-01-03T17:00:00Z', '2027-01-03T17:40:00Z', 0.2);
		await wo('ball', 'Basketball', '2027-01-04T17:00:00Z', '2027-01-04T18:00:00Z', null);
	});

	afterAll(async () => {
		if (empty) {
			await sql`DELETE FROM workouts WHERE hk_uuid LIKE 'res-%'`;
			await sql`DELETE FROM bible_days WHERE date IN ('2027-01-04', '2027-01-05')`;
			await sql`DELETE FROM a1c_labs WHERE date = '2027-01-03'`;
		}
		await sql?.end();
	});

	it('counts runs and lifting only, in local days, without double counting', async () => {
		if (!empty) return;
		const { loadResolutions } = await import('./resolutions');
		const v = await loadResolutions('2027-01-05');
		const by = Object.fromEntries(v.rows.map((r) => [r.key, r]));
		expect(by.miles.value).toBe('6'); // 10 km only
		expect(by.workouts.value).toBe('1');
		expect(by.half.left).toBe('6.9 in Dec');
	});

	it('saves Bible days and labs idempotently', async () => {
		if (!empty) return;
		const m = await import('./resolutions');
		await m.setBibleDay('2027-01-04', true);
		await m.setBibleDay('2027-01-04', true);
		await m.setBibleDay('2027-01-05', true);
		await m.saveLab('2027-01-03', 7.1);
		await m.saveLab('2027-01-03', 7.0);
		let v = await m.loadResolutions('2027-01-05');
		expect(v.bibleDates).toEqual(['2027-01-05', '2027-01-04']);
		expect(v.readToday).toBe(true);
		expect(v.labs).toEqual([{ date: '2027-01-03', pct: 7 }]);
		await m.setBibleDay('2027-01-05', false);
		v = await m.loadResolutions('2027-01-05');
		expect(v.readToday).toBe(false);
	});

	it('rejects dates outside 2027 or in the future', async () => {
		const { validResolutionDate: ok } = await import('./resolutions');
		expect(ok('2027-03-01', '2027-03-02')).toBe(true);
		expect(ok('2027-03-03', '2027-03-02')).toBe(false);
		expect(ok('2026-12-31', '2027-03-02')).toBe(false);
		expect(ok('2027-02-30', '2027-03-02')).toBe(false);
	});
});
