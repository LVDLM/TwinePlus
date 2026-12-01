import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {isElectronRenderer} from '../../util/is-electron';
import {
	backupReminderDue,
	daysSince,
	lastBackupTime,
	markBackupDone
} from '../../util/backup-status';
import {archiveFilename, publishArchive} from '../../util/publish';
import {saveHtml} from '../../util/save-file';
import {getAppInfo} from '../../util/app-info';
import {Story} from '../../store/stories';
import {CardContent} from '../container/card';
import './storage-notice.css';

export interface StorageNoticeProps {
	stories: Story[];
}

type Protection = 'protected' | 'unprotected' | 'unknown';

/**
 * In the browser version, tells where stories are kept, whether the browser
 * promises not to delete them, and reminds the person to download a backup.
 */
export const StorageNotice: React.FC<StorageNoticeProps> = ({stories}) => {
	const {t} = useTranslation();
	const [protection, setProtection] = React.useState<Protection>('unknown');
	const [usedMb, setUsedMb] = React.useState<number>();
	const [open, setOpen] = React.useState(false);
	const [, refresh] = React.useState(0);

	React.useEffect(() => {
		const storage = navigator.storage;

		if (!storage?.persist) {
			setProtection('unprotected');
			return;
		}

		// Browsers that grant this on their own (Chrome, Edge) do it silently;
		// Firefox may ask. Either way, asking costs nothing.

		storage
			.persisted()
			.then(done => (done ? true : storage.persist()))
			.then(granted => setProtection(granted ? 'protected' : 'unprotected'))
			.catch(() => setProtection('unprotected'));
		storage
			.estimate?.()
			.then(({usage}) => setUsedMb((usage ?? 0) / (1024 * 1024)))
			.catch(() => undefined);
	}, [stories.length]);

	const lastChange = React.useMemo(
		() =>
			stories.length === 0
				? undefined
				: Math.max(...stories.map(story => +story.lastUpdate)),
		[stories]
	);

	if (isElectronRenderer() || stories.length === 0) {
		return null;
	}

	const due = backupReminderDue(lastChange);
	const last = lastBackupTime();

	const download = () => {
		saveHtml(publishArchive(stories, getAppInfo()), archiveFilename());
		markBackupDone();
		refresh(n => n + 1);
	};

	return (
		<div className={`storage-notice ${due ? 'due' : ''}`}>
			{due && (
				<p className="storage-notice-reminder">
					{last === undefined
						? t('components.storageNotice.reminderNever')
						: t('components.storageNotice.reminder', {
								count: daysSince(last)
							})}{' '}
					<button onClick={download}>
						{t('components.storageNotice.downloadNow')}
					</button>
				</p>
			)}
			<p className="storage-notice-status">
				{protection === 'protected'
					? t('components.storageNotice.protected')
					: t('components.storageNotice.unprotected')}
				{usedMb !== undefined &&
					` · ${t('components.storageNotice.used', {
						size: usedMb.toLocaleString(undefined, {maximumFractionDigits: 1})
					})}`}{' '}
				<button className="link" onClick={() => setOpen(!open)}>
					{t('components.storageNotice.more')}
				</button>
			</p>
			{open && (
				<CardContent>
					<p>{t('components.storageNotice.help')}</p>
					<button onClick={download}>
						{t('components.storageNotice.downloadNow')}
					</button>
				</CardContent>
			)}
		</div>
	);
};
