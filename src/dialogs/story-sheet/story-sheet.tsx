import {IconDice, IconHighlight, IconPlus, IconTrash, IconX} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {
	DialogCard,
	DialogCardProps
} from '../../components/container/dialog-card';
import {IconButton} from '../../components/control/icon-button';
import {PromptButton} from '../../components/control/prompt-button';
import {
	highlightPassages,
	storyWithId,
	updatePassage,
	updateStory,
	useStoriesContext
} from '../../store/stories';
import {safeItemName} from '../../util/story-items';
import {soundSupport} from '../../util/story-sounds';
import {
	adventurePreset,
	defaultDesign,
	defaultTestDice,
	formulaRange,
	isValidFormula,
	parseTestDice,
	parseCreation,
	parseShares,
	cleanShares,
	SheetShare,
	parseDesign,
	passagesWithSheet,
	renameAttributeInText,
	scriptWithSheet,
	SheetAttribute,
	SheetDesign,
	sheetTextsFrom,
	sheetUsage,
	storySheet,
	uniqueAttributeName
} from '../../util/story-sheet';
import {
	SheetTemplateId,
	sheetTemplate
} from '../../util/story-sheet-templates';
import {TrackName} from '../story-sounds/story-sounds';
import {SheetDesigner} from './sheet-designer';
import './story-sheet.css';

export interface StorySheetDialogProps
	extends Omit<DialogCardProps, 'headerLabel'> {
	storyId: string;
}

export const StorySheetDialog: React.FC<StorySheetDialogProps> = props => {
	const {storyId, ...other} = props;
	const {dispatch, stories} = useStoriesContext();
	const story = storyWithId(stories, storyId);
	const {t} = useTranslation();
	const [attributes, setAttributes] = React.useState(() => storySheet(story));
	const [testDice, setTestDice] = React.useState(() => parseTestDice(story.script));
	const [creation, setCreation] = React.useState(() => parseCreation(story.script));
	const [design, setDesign] = React.useState<SheetDesign>(
		() =>
			parseDesign(story.script) ??
			defaultDesign(storySheet(story), sheetTextsFrom(t))
	);
	const [shares, setShares] = React.useState<SheetShare[]>(() =>
		parseShares(story.script)
	);
	const [tab, setTab] = React.useState<'attributes' | 'design'>('attributes');
	const [message, setMessage] = React.useState<string>();
	const [highlighted, setHighlighted] = React.useState<number>();
	const [nameDraft, setNameDraft] = React.useState('');
	const dirty = React.useRef(false);
	const storyRef = React.useRef(story);
	const attributesRef = React.useRef(attributes);
	const diceRef = React.useRef(testDice);
	const creationRef = React.useRef(creation);
	const designRef = React.useRef(design);
	const sharesRef = React.useRef(shares);
	const usage = sheetUsage(story);
	const support = soundSupport(story.storyFormat, story.storyFormatVersion);

	storyRef.current = story;
	attributesRef.current = attributes;
	diceRef.current = testDice;
	creationRef.current = creation;
	designRef.current = design;
	sharesRef.current = shares;

	const save = React.useCallback(() => {
		dispatch(
			updateStory(stories, storyRef.current, {
				script: scriptWithSheet(
					storyRef.current.script,
					attributesRef.current.filter(a => isValidFormula(a.formula)),
					isValidFormula(diceRef.current) ? diceRef.current : defaultTestDice,
					sheetTextsFrom(t),
					creationRef.current,
					designRef.current,
					cleanShares(sharesRef.current, attributesRef.current)
				)
			})
		);
		dirty.current = false;
	}, [dispatch, stories, t]);
	const saveRef = React.useRef(save);

	saveRef.current = save;

	React.useEffect(() => {
		if (!dirty.current) {
			return;
		}

		const timeout = window.setTimeout(() => saveRef.current(), 400);

		return () => window.clearTimeout(timeout);
	}, [attributes, testDice, creation, design, shares]);
	React.useEffect(
		() => () => {
			if (dirty.current) {
				saveRef.current();
			}
		},
		[]
	);

	function change(next: SheetAttribute[]) {
		dirty.current = true;
		setAttributes(next);
	}

	function changeShares(next: SheetShare[]) {
		dirty.current = true;
		setShares(next);
	}

	function updateShare(index: number, props: Partial<SheetShare>) {
		changeShares(shares.map((s, i) => (i === index ? {...s, ...props} : s)));
	}

	function changeDesign(next: SheetDesign) {
		dirty.current = true;
		setDesign(next);
	}

	function applyTemplate(id: SheetTemplateId) {
		const template = sheetTemplate(id, key => t(key));
		const missing = template.attributes.filter(
			a => !attributes.some(b => b.nombre.toLowerCase() === a.nombre.toLowerCase())
		);

		change([...attributes, ...missing]);
		changeDesign(template.design);
	}

	function update(name: string, props: Partial<SheetAttribute>) {
		change(attributes.map(a => (a.nombre === name ? {...a, ...props} : a)));
	}

	function add(name: string) {
		const clean = safeItemName(name);

		if (clean === '') {
			setMessage(t('dialogs.storySheet.nameTaken'));
			return;
		}

		setMessage(undefined);
		change([
			...attributes,
			{
				nombre: uniqueAttributeName(clean, attributes.map(a => a.nombre)),
				formula: '1d6+6',
				tope: true
			}
		]);
	}

	function addPreset() {
		const missing = adventurePreset.filter(
			preset =>
				!attributes.some(a => a.nombre.toLowerCase() === preset.nombre.toLowerCase())
		);

		change([...attributes, ...missing]);
	}

	function rename(oldName: string, newName: string) {
		const name = safeItemName(newName);

		if (
			name === '' ||
			attributes.some(
				a => a.nombre !== oldName && a.nombre.toLowerCase() === name.toLowerCase()
			)
		) {
			setMessage(t('dialogs.storySheet.nameTaken'));
			return false;
		}

		setMessage(undefined);

		const current = storyRef.current;

		for (const passage of current.passages) {
			const renamed = renameAttributeInText(passage.text, oldName, name);

			if (renamed !== passage.text) {
				dispatch(
					updatePassage(current, passage, {text: renamed}, {dontUpdateOthers: true})
				);
			}
		}

		update(oldName, {nombre: name});
		changeShares(
			shares.map(share => ({
				...share,
				atributos: share.atributos.map(a => (a === oldName ? name : a))
			}))
		);
		changeDesign({
			...designRef.current,
			bloques: designRef.current.bloques.map(piece =>
				piece.atributo === oldName ? {...piece, atributo: name} : piece
			)
		});
		return true;
	}

	function shareOf(name: string) {
		return shares.find(share => share.atributos.includes(name));
	}

	function highlight(ids: string[]) {
		dispatch(highlightPassages(storyRef.current, ids));
		setHighlighted(ids.length);
	}

	return (
		<DialogCard
			{...other}
			className="story-sheet-dialog"
			headerLabel={t('dialogs.storySheet.title')}
			maximizable
		>
			<div className="story-sheet-content">
				<div className="story-sheet-tabs" role="tablist">
					{(['attributes', 'design'] as const).map(name => (
						<button
							aria-selected={tab === name}
							className={tab === name ? 'active' : ''}
							key={name}
							onClick={() => setTab(name)}
							role="tab"
							type="button"
						>
							{t(`dialogs.storySheet.tabs.${name}`)}
						</button>
					))}
				</div>
				{tab === 'design' && (
					<SheetDesigner
						attributes={attributes}
						design={design}
						onApplyTemplate={applyTemplate}
						onChange={changeDesign}
						shares={cleanShares(shares, attributes)}
						story={story}
						texts={sheetTextsFrom(t)}
					/>
				)}
				{tab === 'attributes' && <>
				<p>{t('dialogs.storySheet.intro')}</p>
				<p className="story-sheet-support">
					{t(`dialogs.storySheet.support.${support}`, {
						format: `${story.storyFormat} ${story.storyFormatVersion}`
					})}
				</p>
				<ButtonBar>
					<PromptButton
						icon={<IconPlus />}
						label={t('dialogs.storySheet.add')}
						onChange={e => setNameDraft(e.target.value)}
						onSubmit={add}
						prompt={t('dialogs.storySheet.prompt')}
						submitLabel={t('common.add')}
						validate={value =>
							value.trim() !== ''
								? {valid: true}
								: {valid: false, message: t('dialogs.storySheet.nameTaken')}
						}
						value={nameDraft}
					/>
					<IconButton
						icon={<IconDice />}
						label={t('dialogs.storySheet.preset')}
						onClick={addPreset}
					/>
				</ButtonBar>
				<label className="story-sheet-creation">
					<input
						checked={creation}
						onChange={e => {
							dirty.current = true;
							setCreation(e.target.checked);
						}}
						type="checkbox"
					/>
					{t('dialogs.storySheet.creation')}
				</label>
				<p className="story-sheet-hint">{t('dialogs.storySheet.creationHint')}</p>
				<label className="story-sheet-dice">
					{t('dialogs.storySheet.testDice')}
					<input
						className={isValidFormula(testDice) ? '' : 'invalid'}
						onChange={e => {
							dirty.current = true;
							setTestDice(e.target.value);
						}}
						type="text"
						value={testDice}
					/>
				</label>
				<p className="story-sheet-hint">{t('dialogs.storySheet.testDiceHint')}</p>
				{message && <p className="story-sheet-warning">{message}</p>}
				<div className="story-sheet-row">
					<IconButton
						icon={<IconHighlight />}
						label={t('dialogs.storySheet.highlightAll')}
						onClick={() => highlight(passagesWithSheet(storyRef.current))}
					/>
					<IconButton
						disabled={highlighted === undefined}
						icon={<IconX />}
						label={t('dialogs.storySheet.clearHighlight')}
						onClick={() => {
							highlight([]);
							setHighlighted(undefined);
						}}
					/>
					{highlighted !== undefined && (
						<span className="story-sheet-hint">
							{t('dialogs.storySheet.highlighted', {count: highlighted})}
						</span>
					)}
				</div>
				{attributes.length === 0 && <p>{t('dialogs.storySheet.empty')}</p>}
				<ul className="story-sheet-list">
					{attributes.map(attribute => {
						const uses = usage.get(attribute.nombre) ?? 0;
						const valid = isValidFormula(attribute.formula);
						const range = formulaRange(attribute.formula);

						return (
							<li className="story-sheet-attribute" key={attribute.nombre}>
								<div className="story-sheet-row">
									<TrackName
										name={attribute.nombre}
										onRename={name => rename(attribute.nombre, name)}
									/>
									<label>
										{t('dialogs.storySheet.formula')}
										<input
											className={valid ? '' : 'invalid'}
											disabled={shareOf(attribute.nombre) !== undefined}
											onChange={e =>
												update(attribute.nombre, {formula: e.target.value})
											}
											type="text"
											value={attribute.formula}
										/>
									</label>
									<label>
										<input
											checked={attribute.tope}
											onChange={e => update(attribute.nombre, {tope: e.target.checked})}
											type="checkbox"
										/>
										{t('dialogs.storySheet.cap')}
									</label>
								</div>
								<div className="story-sheet-row">
									<span className={valid ? 'story-sheet-hint' : 'story-sheet-warning'}>
										{range
											? t('dialogs.storySheet.range', {min: range[0], max: range[1]})
											: t('dialogs.storySheet.badFormula')}
									</span>
									{uses > 0 && (
										<IconButton
											icon={<IconHighlight />}
											label={t('dialogs.storySheet.highlightAttribute')}
											onClick={() =>
												highlight(passagesWithSheet(storyRef.current, attribute.nombre))
											}
										/>
									)}
									<IconButton
										icon={<IconTrash />}
										label={t('dialogs.storySheet.remove')}
										onClick={() =>
											change(attributes.filter(other => other !== attribute))
										}
									/>
									<span className="story-sheet-hint">
										{uses > 0
											? t('dialogs.storySheet.usedIn', {count: uses})
											: t('dialogs.storySheet.unused')}
									</span>
								</div>
							</li>
						);
					})}
				</ul>
				<div className="story-sheet-shares">
					<strong>{t('dialogs.storySheet.shares.title')}</strong>
					<p className="story-sheet-hint">{t('dialogs.storySheet.shares.hint')}</p>
					{shares.map((share, index) => (
						<div className="story-sheet-share" key={index}>
							<div className="story-sheet-row">
								<label>
									{t('dialogs.storySheet.shares.name')}
									<input
										onChange={e => updateShare(index, {nombre: e.target.value})}
										type="text"
										value={share.nombre}
									/>
								</label>
								<label>
									{t('dialogs.storySheet.shares.total')}
									<input
										min="1"
										onChange={e =>
											updateShare(index, {total: Number(e.target.value) || 0})
										}
										type="number"
										value={share.total}
									/>
								</label>
								<label>
									{t('dialogs.storySheet.shares.minimum')}
									<input
										min="0"
										onChange={e =>
											updateShare(index, {minimo: Number(e.target.value) || 0})
										}
										type="number"
										value={share.minimo}
									/>
								</label>
								<IconButton
									icon={<IconTrash />}
									label={t('dialogs.storySheet.shares.remove')}
									onClick={() => changeShares(shares.filter((_, i) => i !== index))}
								/>
							</div>
							<div className="story-sheet-row">
								<span className="story-sheet-hint">
									{t('dialogs.storySheet.shares.members')}
								</span>
								{attributes.map(attribute => {
									const other = shareOf(attribute.nombre);
									const taken = other !== undefined && other !== share;

									return (
										<label
											key={attribute.nombre}
											title={
												taken
													? t('dialogs.storySheet.shares.inShare', {
														name: other?.nombre
													})
													: ''
											}
										>
											<input
												checked={share.atributos.includes(attribute.nombre)}
												disabled={taken}
												onChange={e =>
													updateShare(index, {
														atributos: e.target.checked
															? [...share.atributos, attribute.nombre]
															: share.atributos.filter(a => a !== attribute.nombre)
													})
												}
												type="checkbox"
											/>
											{attribute.nombre}
										</label>
									);
								})}
							</div>
							{share.atributos.length < 2 && (
								<p className="story-sheet-warning">
									{t('dialogs.storySheet.shares.needTwo')}
								</p>
							)}
						</div>
					))}
					<IconButton
						disabled={attributes.length < 2}
						icon={<IconPlus />}
						label={t('dialogs.storySheet.shares.add')}
						onClick={() =>
							changeShares([
								...shares,
								{
									nombre: t('dialogs.storySheet.shares.defaultName'),
									total: 9,
									minimo: 0,
									atributos: []
								}
							])
						}
					/>
					{shares.length > 0 && (
						<p className="story-sheet-hint">{t('dialogs.storySheet.shares.equal')}</p>
					)}
				</div>
				<p className="story-sheet-hint">{t('dialogs.storySheet.startNote')}</p>
				</>}
			</div>
		</DialogCard>
	);
};
