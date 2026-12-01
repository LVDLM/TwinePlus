/*
Keeps track of when the person last downloaded a backup of their stories, so
the library can remind them. In the browser, stories live only in that
browser, and some (Safari) delete site data after about a week without visits.
*/

export const backupReminderDays = 5;

const lastBackupKey = 'twine-last-backup';
const watchingSinceKey = 'twine-backup-watching-since';
const dayMs = 24 * 60 * 60 * 1000;

function read(key: string) {
	try {
		const value = Date.parse(window.localStorage.getItem(key) ?? '');

		return isNaN(value) ? undefined : value;
	} catch {
		return undefined;
	}
}

function write(key: string, time: number) {
	try {
		window.localStorage.setItem(key, new Date(time).toISOString());
	} catch {
		// Not being able to remember is not worth bothering the person.
	}
}

export function markBackupDone(now = Date.now()) {
	write(lastBackupKey, now);
}

export function lastBackupTime() {
	return read(lastBackupKey);
}

/**
 * Whether to remind the person to make a backup: there are changes since the
 * last one (or since they started using Twine here, if they never made one)
 * and at least backupReminderDays have passed.
 */
export function backupReminderDue(
	lastChange: number | undefined,
	now = Date.now()
) {
	if (lastChange === undefined) {
		return false;
	}

	let since = lastBackupTime();

	if (since === undefined) {
		since = read(watchingSinceKey);

		if (since === undefined) {
			write(watchingSinceKey, now);
			return false;
		}
	}

	return lastChange > since && now - since >= backupReminderDays * dayMs;
}

export function daysSince(time: number, now = Date.now()) {
	return Math.floor((now - time) / dayMs);
}
