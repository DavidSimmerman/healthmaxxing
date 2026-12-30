import type { SubmitFunction } from '@sveltejs/kit';

// For a button that turns into its own undo once saved: without this, the second half of a
// double tap lands on "undo" and silently reverses the first. Ignores submits while one is
// in flight and for a beat after it lands. Give each form its own instance.
const SETTLE_MS = 800;

type Done = Exclude<Awaited<ReturnType<SubmitFunction>>, void>;

export function oneTap(done: Done = ({ update }) => update()): SubmitFunction {
	let busy = false;
	return ({ cancel }) => {
		if (busy) return cancel();
		busy = true;
		return async (args) => {
			try {
				await done(args);
			} finally {
				setTimeout(() => (busy = false), SETTLE_MS);
			}
		};
	};
}
