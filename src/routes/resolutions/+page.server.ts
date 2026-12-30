import { fail } from '@sveltejs/kit';
import {
	deleteLab,
	loadResolutions,
	saveLab,
	setBibleDay,
	setHalfExcused,
	validResolutionDate
} from '$lib/server/resolutions';

export async function load() {
	return { view: await loadResolutions() };
}

// Owner-gated by hooks.server.ts, like every page. `on` is sent explicitly rather than
// toggled server-side, so a double tap can't undo itself.
export const actions = {
	bible: async ({ request }) => {
		const form = await request.formData();
		const date = String(form.get('date') ?? '');
		if (!validResolutionDate(date))
			return fail(400, { bibleError: 'Pick a 2027 date up to today.' });
		await setBibleDay(date, form.get('on') !== '0');
		return { bibleSaved: date };
	},
	lab: async ({ request }) => {
		const form = await request.formData();
		const date = String(form.get('date') ?? '');
		const pct = Number(form.get('pct'));
		if (!validResolutionDate(date)) return fail(400, { labError: 'Pick a 2027 date up to today.' });
		if (!Number.isFinite(pct) || pct < 3 || pct > 20)
			return fail(400, { labError: 'Enter the A1C as a percent, like 6.2.' });
		await saveLab(date, pct);
		return { labSaved: true };
	},
	deleteLab: async ({ request }) => {
		await deleteLab(String((await request.formData()).get('date') ?? ''));
		return { labDeleted: true };
	},
	excuse: async ({ request }) => {
		await setHalfExcused((await request.formData()).get('on') === '1');
		return { excuseSaved: true };
	}
};
