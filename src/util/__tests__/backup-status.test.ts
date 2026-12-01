import {backupReminderDue, markBackupDone} from '../backup-status';

const day = 24 * 60 * 60 * 1000;

describe('backupReminderDue', () => {
	const now = Date.parse('2026-12-10T10:00:00Z');

	beforeEach(() => window.localStorage.clear());

	it('is false without stories', () =>
		expect(backupReminderDue(undefined, now)).toBe(false));

	it('starts counting the first time, without bothering', () => {
		expect(backupReminderDue(now, now)).toBe(false);
		expect(backupReminderDue(now + 5 * day, now + 5 * day)).toBe(true);
	});

	it('waits 5 days after the last backup', () => {
		markBackupDone(now);
		expect(backupReminderDue(now + 1 * day, now + 4 * day)).toBe(false);
		expect(backupReminderDue(now + 1 * day, now + 5 * day)).toBe(true);
	});

	it('does not remind if nothing changed since the backup', () => {
		markBackupDone(now);
		expect(backupReminderDue(now - day, now + 9 * day)).toBe(false);
	});
});
