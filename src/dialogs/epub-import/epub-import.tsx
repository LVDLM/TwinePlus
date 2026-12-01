import {IconFileImport} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {CardContent} from '../../components/container/card';
import {
	DialogCard,
	DialogCardProps
} from '../../components/container/dialog-card';
import {CheckboxButton} from '../../components/control/checkbox-button';
import {IconButton} from '../../components/control/icon-button';
import {TextInput} from '../../components/control/text-input';
import {usePrefsContext} from '../../store/prefs';
import {importStories, useStoriesContext} from '../../store/stories';
import {useStoriesRepair} from '../../store/use-stories-repair';
import {EpubBook, readEpub} from '../../util/epub/epub-book';
import {
	EpubImportMode,
	EpubImportResult,
	epubToStory
} from '../../util/epub/epub-to-story';
import {isElectronRenderer} from '../../util/is-electron';
import {freeStorageSpace, shrinkImage} from '../../util/shrink-image';
import {unusedName} from '../../util/unused-name';
import './epub-import.css';

export type EpubImportDialogProps = Omit<DialogCardProps, 'headerLabel'>;

const listLimit = 25;

type ImageChoice = 'reduced' | 'original' | 'none';

/** Size in characters as megabytes, e.g. "2,4 MB". */
function megabytes(size: number, locale: string) {
	return `${(size / (1024 * 1024)).toLocaleString(locale, {
		maximumFractionDigits: 1,
		minimumFractionDigits: 1
	})} MB`;
}

function NameList({names}: {names: (string | number)[]}) {
	const {t} = useTranslation();
	const shown = names.slice(0, listLimit).join(', ');

	return (
		<span className="epub-import-names">
			{shown}
			{names.length > listLimit &&
				` ${t('dialogs.epubImport.andMore', {count: names.length - listLimit})}`}
		</span>
	);
}

/**
 * Whether a book looks like a gamebook: many numbered sections and few gaps.
 */
function looksLikeGamebook(result: EpubImportResult) {
	const {highestNumber, missingNumbers} = result.report;

	return (
		highestNumber !== undefined &&
		highestNumber >= 10 &&
		missingNumbers.length <= highestNumber * 0.2
	);
}

export const EpubImportDialog: React.FC<EpubImportDialogProps> = props => {
	const {onClose} = props;
	const {i18n, t} = useTranslation();
	const {prefs} = usePrefsContext();
	const {dispatch, stories} = useStoriesContext();
	const repairStories = useStoriesRepair();
	const [book, setBook] = React.useState<EpubBook>();
	const [mode, setMode] = React.useState<EpubImportMode>('pages');
	const [continueLinks, setContinueLinks] = React.useState(true);
	const [imageChoice, setImageChoice] = React.useState<ImageChoice>('reduced');
	const shrunkImages = React.useRef(new Map<string, Promise<string>>());
	const [name, setName] = React.useState('');
	const [result, setResult] = React.useState<EpubImportResult>();
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState<string>();
	const options = React.useMemo(
		() => ({
			storyFormat: prefs.storyFormat.name,
			storyFormatVersion: prefs.storyFormat.version
		}),
		[prefs.storyFormat.name, prefs.storyFormat.version]
	);

	async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];

		if (!file) {
			return;
		}

		setBusy(true);
		setError(undefined);
		setResult(undefined);

		try {
			const loaded = await readEpub(await file.arrayBuffer());

			// Suggest the paragraphs mode for books that look like gamebooks.

			const asGamebook = await epubToStory(loaded, {
				...options,
				mode: 'paragraphs'
			});

			setName(
				unusedName(
					loaded.title,
					stories.map(story => story.name)
				)
			);
			setMode(looksLikeGamebook(asGamebook) ? 'paragraphs' : 'pages');
			shrunkImages.current = new Map();
			setBook(loaded);
		} catch (e) {
			setBook(undefined);
			setError((e as Error).message);
		} finally {
			setBusy(false);
		}
	}

	// Convert again whenever the options change, to show an up-to-date report.

	React.useEffect(() => {
		if (!book) {
			return;
		}

		let cancelled = false;

		setBusy(true);
		epubToStory(book, {
			...options,
			mode,
			continueLinks,
			includeImages: imageChoice !== 'none',
			processImage:
				imageChoice === 'reduced'
					? (dataUri, path) => {
							// Shrinking is slow, so do it once per image.

							let shrunk = shrunkImages.current.get(path);

							if (!shrunk) {
								shrunk = shrinkImage(dataUri);
								shrunkImages.current.set(path, shrunk);
							}

							return shrunk;
						}
					: undefined
		})
			.then(converted => !cancelled && setResult(converted))
			.catch(e => !cancelled && setError((e as Error).message))
			.finally(() => !cancelled && setBusy(false));

		return () => {
			cancelled = true;
		};
	}, [book, continueLinks, imageChoice, mode, options]);

	function handleImport() {
		if (!result) {
			return;
		}

		const storyName = unusedName(
			name.trim() || result.story.name,
			stories.map(story => story.name)
		);

		dispatch(importStories([{...result.story, name: storyName}], stories));
		repairStories();
		onClose();
	}

	const report = result?.report;

	// In the browser, stories live in local storage, which is small. Check
	// that the story fits before importing it, since a failed save loses it.

	const [freeSpace, setFreeSpace] = React.useState<number>();

	React.useEffect(() => {
		let cancelled = false;

		if (!isElectronRenderer()) {
			freeStorageSpace().then(space => !cancelled && setFreeSpace(space));
		}

		return () => {
			cancelled = true;
		};
	}, [result]);
	const tooBig =
		report !== undefined &&
		freeSpace !== undefined &&
		report.storySize > freeSpace;

	return (
		<DialogCard
			{...props}
			className="epub-import-dialog"
			headerLabel={t('dialogs.epubImport.title')}
		>
			<CardContent>
				<p>{t('dialogs.epubImport.intro')}</p>
				<label className="epub-import-file">
					{t('dialogs.epubImport.filePrompt')}
					<input
						accept=".epub,application/epub+zip"
						onChange={handleFile}
						type="file"
					/>
				</label>
				{error && <p className="epub-import-error">{error}</p>}
				{book && (
					<>
						<p className="epub-import-book">
							<strong>{book.title}</strong>
							{book.author && ` · ${book.author}`}
							{` · ${t('dialogs.epubImport.documents', {count: book.documents.length})}`}
						</p>
						<div className="epub-import-modes" role="radiogroup">
							{(['pages', 'paragraphs'] as const).map(value => (
								<label
									className={`epub-import-mode${mode === value ? ' selected' : ''}`}
									key={value}
								>
									<input
										checked={mode === value}
										name="epub-import-mode"
										onChange={() => setMode(value)}
										type="radio"
									/>
									<span>
										<strong>
											{t(`dialogs.epubImport.modes.${value}.label`)}
										</strong>
										<small>
											{t(`dialogs.epubImport.modes.${value}.description`)}
										</small>
									</span>
								</label>
							))}
						</div>
						{mode === 'pages' && (
							<CheckboxButton
								label={t('dialogs.epubImport.continueLinks')}
								onChange={setContinueLinks}
								value={continueLinks}
							/>
						)}
						<label className="epub-import-images">
							{t('dialogs.epubImport.images.label')}
							<select
								onChange={e => setImageChoice(e.target.value as ImageChoice)}
								value={imageChoice}
							>
								{(['reduced', 'original', 'none'] as const).map(value => (
									<option key={value} value={value}>
										{t(`dialogs.epubImport.images.${value}`)}
									</option>
								))}
							</select>
						</label>
						<TextInput onChange={e => setName(e.target.value)} value={name}>
							{t('dialogs.epubImport.storyName')}
						</TextInput>
					</>
				)}
				{busy && <p>{t('dialogs.epubImport.working')}</p>}
				{report && !busy && (
					<div className="epub-import-report">
						<strong>{t('dialogs.epubImport.report.title')}</strong>
						<ul>
							<li>
								{t('dialogs.epubImport.report.summary', {
									passages: report.passageCount,
									links: report.linkCount,
									images: report.imageCount
								})}
							</li>
							<li className={tooBig ? 'epub-import-too-big' : undefined}>
								{freeSpace === undefined
									? t('dialogs.epubImport.report.size', {
											size: megabytes(report.storySize, i18n.language),
											images: megabytes(report.imageSize, i18n.language)
										})
									: t('dialogs.epubImport.report.sizeWithFree', {
											size: megabytes(report.storySize, i18n.language),
											images: megabytes(report.imageSize, i18n.language),
											free: megabytes(freeSpace, i18n.language)
										})}
								{tooBig && ` ${t('dialogs.epubImport.report.tooBig')}`}
							</li>
							{report.highestNumber !== undefined && (
								<li>
									{t('dialogs.epubImport.report.highest', {
										number: report.highestNumber
									})}
								</li>
							)}
							{report.mode === 'paragraphs' &&
								report.highestNumber === undefined && (
									<li>{t('dialogs.epubImport.report.noSections')}</li>
								)}
							{report.missingNumbers.length > 0 && (
								<li>
									{t('dialogs.epubImport.report.missing', {
										count: report.missingNumbers.length
									})}{' '}
									<NameList names={report.missingNumbers} />
								</li>
							)}
							{report.deadEnds.length > 0 && (
								<li>
									{t('dialogs.epubImport.report.deadEnds', {
										count: report.deadEnds.length
									})}{' '}
									<NameList names={report.deadEnds} />
								</li>
							)}
							{report.endings.length > 0 && (
								<li>
									{t('dialogs.epubImport.report.endings', {
										count: report.endings.length
									})}{' '}
									<NameList names={report.endings} />
								</li>
							)}
							{report.unreachable.length > 0 && (
								<li>
									{t('dialogs.epubImport.report.unreachable', {
										count: report.unreachable.length
									})}{' '}
									<NameList names={report.unreachable} />
								</li>
							)}
							{report.removedLines.map(line => (
								<li key={line.text}>
									{t('dialogs.epubImport.report.removedLine', {
										text: line.text,
										count: line.count
									})}
								</li>
							))}
						</ul>
					</div>
				)}
			</CardContent>
			<ButtonBar>
				<IconButton
					disabled={!result || busy || tooBig}
					icon={<IconFileImport />}
					label={t('dialogs.epubImport.import')}
					onClick={handleImport}
					variant="primary"
				/>
			</ButtonBar>
		</DialogCard>
	);
};
