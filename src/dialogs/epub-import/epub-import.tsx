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
import {
	EpubBook,
	documentBody,
	readEpub
} from '../../util/epub/epub-book';
import {Rule, detectRules} from '../../util/epub/epub-rules';
import {storyWithRules} from '../../util/epub/epub-rules-apply';
import {sheetTextsFrom} from '../../util/story-sheet';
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

interface RuleChoice {
	rule: Rule;
	use: boolean;
	nombre: string;
	formula: string;
	tope: boolean;
}

/** The points the book lets you share, as one group of attributes. */
function sharesFrom(used: RuleChoice[], name: string) {
	const members = used.filter(
		c =>
			c.rule.kind === 'atributo' &&
			c.rule.reparto !== undefined &&
			c.formula.trim() !== ''
	);
	const total = members.length > 0 && members[0].rule.kind === 'atributo'
		? members[0].rule.reparto ?? 0
		: 0;

	return members.length >= 2 && total > 0
		? [
			{
				nombre: name,
				total,
				minimo: 0,
				atributos: members.map(c => c.nombre.trim())
			}
		]
		: [];
}

/** Plain text of the first documents of a book, where rules usually are. */
function frontText(book: EpubBook) {
	return book.documents
		.slice(0, 14)
		.map(d =>
			(documentBody(d.doc).textContent ?? '').replace(/\s+/g, ' ').slice(0, 20000)
		)
		.filter(text => text.length > 40);
}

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

function RulesReview({
	choices,
	onChange
}: {
	choices: RuleChoice[];
	onChange: (choices: RuleChoice[]) => void;
}) {
	const {t} = useTranslation();
	const update = (index: number, change: Partial<RuleChoice>) =>
		onChange(choices.map((c, i) => (i === index ? {...c, ...change} : c)));
	const section = (kind: Rule['kind']) =>
		choices
			.map((choice, index) => ({choice, index}))
			.filter(({choice}) => choice.rule.kind === kind);
	const attributes = section('atributo');
	const items = section('objeto');
	const notes = section('nota');
	const shared = attributes.find(
		({choice}) => choice.rule.kind === 'atributo' && choice.rule.reparto
	)?.choice.rule;

	return (
		<div className="epub-import-rules">
			<strong>{t('dialogs.epubImport.rules.title')}</strong>
			{choices.length === 0 ? (
				<p>{t('dialogs.epubImport.rules.none')}</p>
			) : (
				<>
					<p>{t('dialogs.epubImport.rules.intro')}</p>
					<button
						className="epub-import-rules-all"
						onClick={() =>
							onChange(
								choices.map(c => ({...c, use: c.rule.kind !== 'nota'}))
							)
						}
						type="button"
					>
						{t('dialogs.epubImport.rules.all')}
					</button>
					{attributes.length > 0 && (
						<>
							<em>{t('dialogs.epubImport.rules.attributes')}</em>
							{attributes.map(({choice, index}) => (
								<div className="epub-import-rule" key={index}>
									<input
										aria-label={choice.nombre}
										checked={choice.use}
										onChange={e => update(index, {use: e.target.checked})}
										type="checkbox"
									/>
									<input
										aria-label={t('dialogs.epubImport.rules.name')}
										onChange={e => update(index, {nombre: e.target.value})}
										value={choice.nombre}
									/>
									<input
										aria-label={t('dialogs.epubImport.rules.formula')}
										onChange={e => update(index, {formula: e.target.value})}
										size={8}
										value={choice.formula}
									/>
									<label>
										<input
											checked={choice.tope}
											onChange={e => update(index, {tope: e.target.checked})}
											type="checkbox"
										/>{' '}
										{t('dialogs.epubImport.rules.limit')}
									</label>
									<small title={t('dialogs.epubImport.rules.source')}>
										«{choice.rule.source}»
									</small>
								</div>
							))}
							{shared && shared.kind === 'atributo' && (
								<small>
									{t('dialogs.epubImport.rules.shareNote', {
										total: shared.reparto
									})}
								</small>
							)}
						</>
					)}
					{items.length > 0 && (
						<>
							<em>{t('dialogs.epubImport.rules.items')}</em>
							{items.map(({choice, index}) => (
								<div className="epub-import-rule" key={index}>
									<input
										aria-label={choice.nombre}
										checked={choice.use}
										onChange={e => update(index, {use: e.target.checked})}
										type="checkbox"
									/>
									<input
										aria-label={t('dialogs.epubImport.rules.name')}
										onChange={e => update(index, {nombre: e.target.value})}
										value={choice.nombre}
									/>
								</div>
							))}
						</>
					)}
					{notes.length > 0 && (
						<>
							<em>{t('dialogs.epubImport.rules.notes')}</em>
							<small>{t('dialogs.epubImport.rules.notesHelp')}</small>
							<ul>
								{notes.map(({choice, index}) => (
									<li key={index}>
										<small>«{choice.rule.source}»</small>
									</li>
								))}
							</ul>
						</>
					)}
				</>
			)}
		</div>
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
	const [choices, setChoices] = React.useState<RuleChoice[]>([]);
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
			setChoices(
				detectRules(frontText(loaded)).map(rule => ({
					rule,
					use: false,
					nombre: rule.kind === 'nota' ? '' : rule.kind === 'objeto' ? rule.nombre : rule.nombre,
					formula: rule.kind === 'atributo' ? rule.formula : '',
					tope: rule.kind === 'atributo' ? rule.tope : false
				}))
			);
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

		const used = choices.filter(c => c.use && c.nombre.trim() !== '');
		const story = storyWithRules(
			{...result.story, name: storyName},
			used
				.filter(c => c.rule.kind === 'atributo' && c.formula.trim() !== '')
				.map(c => ({
					nombre: c.nombre.trim(),
					formula: c.formula.trim(),
					tope: c.tope
				})),
			used.filter(c => c.rule.kind === 'objeto').map(c => c.nombre.trim()),
			sheetTextsFrom(t),
			{
				mochila: t('dialogs.storyItems.texts.mochila'),
				vacia: t('dialogs.storyItems.texts.vacia'),
				obtenido: t('dialogs.storyItems.texts.obtenido'),
				perdido: t('dialogs.storyItems.texts.perdido'),
				necesitas: t('dialogs.storyItems.texts.necesitas'),
				cerrar: t('dialogs.storyItems.texts.cerrar'),
				mapa: t('dialogs.storyItems.texts.mapa')
			},
			sharesFrom(used, t('dialogs.storySheet.shares.defaultName'))
		);

		dispatch(importStories([story], stories));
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
				{book && (
					<RulesReview
						choices={choices}
						onChange={setChoices}
					/>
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
							{report.reconstructed.length > 0 && (
								<li>
									{t('dialogs.epubImport.report.reconstructed', {
										count: report.reconstructed.length
									})}{' '}
									<NameList names={report.reconstructed} />
								</li>
							)}
							{report.joinedWords > 0 && (
								<li>
									{t('dialogs.epubImport.report.joinedWords', {
										count: report.joinedWords
									})}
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
