import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {importStories as parseStories} from '../../util/import';
import {getAppInfo} from '../../util/app-info';
import {publishArchive} from '../../util/publish';
import {importStories, useStoriesContext} from '../../store/stories';
import './disk-autosave.css';

export const diskAutosaveEndpoint = './__twineplus/autosave';
const saveDelay = 2500;

/**
 * With the dev server running, keeps a copy of the whole library in a folder
 * on disk after every change, and offers to restore it when the browser has
 * lost its data. Does nothing when the server doesn't offer the endpoint (a
 * published build, for example).
 */
export const DiskAutosave: React.FC = () => {
	const {dispatch, stories} = useStoriesContext();
	const {t} = useTranslation();
	const [status, setStatus] = React.useState<
		'checking' | 'ready' | 'offer' | 'off'
	>('checking');
	const [saved, setSaved] = React.useState<{
		count: number;
		date?: Date;
		html: string;
	}>();
	const [failed, setFailed] = React.useState(false);
	const initialStories = React.useRef(stories);

	React.useEffect(() => {
		let cancelled = false;

		async function check() {
			try {
				const response = await fetch(diskAutosaveEndpoint);

				if (!response.ok) {
					if (!cancelled) {
						setStatus(response.status === 404 ? 'ready' : 'off');
					}

					return;
				}

				const html = await response.text();
				const count = parseStories(html).length;
				const header = response.headers.get('X-Saved-At');

				if (cancelled) {
					return;
				}

				if (initialStories.current.length === 0 && count > 0) {
					setSaved({count, date: header ? new Date(header) : undefined, html});
					setStatus('offer');
				} else {
					setStatus('ready');
				}
			} catch {
				if (!cancelled) {
					setStatus('off');
				}
			}
		}

		check();

		return () => {
			cancelled = true;
		};
	}, []);

	React.useEffect(() => {
		if (status !== 'ready' || stories.length === 0) {
			return;
		}

		const timer = window.setTimeout(async () => {
			try {
				const response = await fetch(diskAutosaveEndpoint, {
					body: publishArchive(stories, getAppInfo()),
					headers: {'Content-Type': 'text/html; charset=utf-8'},
					method: 'POST'
				});

				setFailed(!response.ok);
			} catch {
				setFailed(true);
			}
		}, saveDelay);

		return () => window.clearTimeout(timer);
	}, [status, stories]);

	function restore() {
		if (saved) {
			dispatch(importStories(parseStories(saved.html), stories));
		}

		setStatus('ready');
	}

	async function discard() {
		try {
			await fetch(`${diskAutosaveEndpoint}?discard=1`, {method: 'POST'});
		} catch {
			// Nothing to do: the old copy will simply be overwritten.
		}

		setStatus('ready');
	}

	if (status === 'offer' && saved) {
		return (
			<div className="disk-autosave" role="alert">
				<span>
					{t('components.diskAutosave.found', {
						count: saved.count,
						date: saved.date?.toLocaleString() ?? ''
					})}
				</span>
				<button onClick={restore} type="button">
					{t('components.diskAutosave.restore')}
				</button>
				<button onClick={discard} type="button">
					{t('components.diskAutosave.discard')}
				</button>
			</div>
		);
	}

	if (failed) {
		return (
			<div className="disk-autosave failed" role="status">
				{t('components.diskAutosave.failed')}
			</div>
		);
	}

	return null;
};
