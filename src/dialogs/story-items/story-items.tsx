import {usesConditions} from '../../util/story-items';
import {
	IconFolderPlus,
	IconHighlight,
	IconLink,
	IconMap,
	IconPackage,
	IconPhotoOff,
	IconTrash,
	IconUpload,
	IconX
} from '@tabler/icons';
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
import {shrinkImage} from '../../util/shrink-image';
import {isRemoteUrl} from '../../util/story-images';
import {
	defaultItemGroups,
	ItemGroup,
	ItemKind,
	itemUsage,
	passagesWithItem,
	renameItemInText,
	safeItemName,
	scriptWithItems,
	StoryItem,
	storyItemGroups,
	storyItems,
	uniqueItemName
} from '../../util/story-items';
import {soundSupport} from '../../util/story-sounds';
import {TrackName} from '../story-sounds/story-sounds';
import './story-items.css';

export interface StoryItemsDialogProps
	extends Omit<DialogCardProps, 'headerLabel'> {
	storyId: string;
}

function fileToDataUri(file: Blob) {
	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader();

		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(new Error('The file could not be read'));
		reader.readAsDataURL(file);
	});
}

export const StoryItemsDialog: React.FC<StoryItemsDialogProps> = props => {
	const {storyId, ...other} = props;
	const {dispatch, stories} = useStoriesContext();
	const story = storyWithId(stories, storyId);
	const {t} = useTranslation();
	const [groups, setGroups] = React.useState<ItemGroup[]>(() => {
		const stored = storyItemGroups(story);

		return stored.length > 0
			? stored
			: defaultItemGroups({
					equipo: t('dialogs.storyItems.texts.equipo'),
					armas: t('dialogs.storyItems.texts.armas'),
					tesoros: t('dialogs.storyItems.texts.tesoros')
				});
	});
	const [items, setItems] = React.useState<StoryItem[]>(() =>
		storyItems(story).map(item =>
			item.grupo !== undefined && groups.some(group => group.nombre === item.grupo)
				? item
				: {...item, grupo: groups[0]?.nombre}
		)
	);
	const [message, setMessage] = React.useState<string>();
	const [highlighted, setHighlighted] = React.useState<number>();
	const [newGroup, setNewGroup] = React.useState('');
	const [urlDraft, setUrlDraft] = React.useState('');
	const [nameDraft, setNameDraft] = React.useState('');
	const [groupDraft, setGroupDraft] = React.useState('');
	const dirty = React.useRef(false);
	const storyRef = React.useRef(story);
	const itemsRef = React.useRef(items);
	const groupsRef = React.useRef(groups);
	const fileRef = React.useRef<HTMLInputElement>(null);
	const fileFor = React.useRef<string>();
	const usage = itemUsage(story);
	const support = soundSupport(story.storyFormat, story.storyFormatVersion);

	storyRef.current = story;
	itemsRef.current = items;
	groupsRef.current = groups;

	const save = React.useCallback(() => {
		dispatch(
			updateStory(stories, storyRef.current, {
				script: scriptWithItems(
					storyRef.current.script,
					itemsRef.current,
					{
						mochila: t('dialogs.storyItems.texts.mochila'),
						vacia: t('dialogs.storyItems.texts.vacia'),
						obtenido: t('dialogs.storyItems.texts.obtenido'),
						perdido: t('dialogs.storyItems.texts.perdido'),
						necesitas: t('dialogs.storyItems.texts.necesitas'),
						cerrar: t('dialogs.storyItems.texts.cerrar'),
						mapa: t('dialogs.storyItems.texts.mapa')
					},
					groupsRef.current,
					usesConditions(storyRef.current)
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
	}, [items, groups]);
	React.useEffect(
		() => () => {
			if (dirty.current) {
				saveRef.current();
			}
		},
		[]
	);

	function change(nextItems: StoryItem[], nextGroups = groups) {
		dirty.current = true;
		setItems(nextItems);
		setGroups(nextGroups);
	}

	function update(name: string, props: Partial<StoryItem>) {
		change(items.map(item => (item.nombre === name ? {...item, ...props} : item)));
	}

	const firstGroup = groups[0]?.nombre;
	const targetGroup = groups.some(group => group.nombre === newGroup)
		? newGroup
		: firstGroup;

	function addItem(name: string, kind: ItemKind) {
		const clean = safeItemName(name);

		if (clean === '') {
			setMessage(t('dialogs.storyItems.nameTaken'));
			return;
		}

		setMessage(undefined);
		change([
			...items,
			{
				nombre: uniqueItemName(clean, items.map(item => item.nombre)),
				descripcion: '',
				tipo: kind,
				grupo: targetGroup
			}
		]);
	}

	function addGroup(name: string) {
		const clean = safeItemName(name);

		if (
			clean === '' ||
			groups.some(group => group.nombre.toLowerCase() === clean.toLowerCase())
		) {
			setMessage(t('dialogs.storyItems.groupTaken'));
			return;
		}

		setMessage(undefined);
		change(items, [...groups, {nombre: clean}]);
		setNewGroup(clean);
	}

	function removeGroup(group: ItemGroup) {
		change(
			items.map(item =>
				item.grupo === group.nombre ? {...item, grupo: firstGroup} : item
			),
			groups.filter(other => other !== group)
		);
	}

	function rename(oldName: string, newName: string) {
		const name = safeItemName(newName);

		if (
			name === '' ||
			items.some(
				item =>
					item.nombre !== oldName &&
					item.nombre.toLowerCase() === name.toLowerCase()
			)
		) {
			setMessage(t('dialogs.storyItems.nameTaken'));
			return false;
		}

		setMessage(undefined);

		const current = storyRef.current;

		for (const passage of current.passages) {
			const renamed = renameItemInText(passage.text, oldName, name);

			if (renamed !== passage.text) {
				dispatch(
					updatePassage(current, passage, {text: renamed}, {dontUpdateOthers: true})
				);
			}
		}

		update(oldName, {nombre: name});
		return true;
	}

	async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];
		const target = fileFor.current;

		event.target.value = '';

		if (!file || !target) {
			return;
		}

		if (!file.type.startsWith('image/')) {
			setMessage(t('dialogs.storyItems.notImage'));
			return;
		}

		setMessage(undefined);

		try {
			update(target, {
				imagen: await shrinkImage(await fileToDataUri(file), {
					maxSize: 1200,
					quality: 0.8
				})
			});
		} catch (e) {
			setMessage((e as Error).message);
		}
	}

	function highlight(ids: string[]) {
		dispatch(highlightPassages(storyRef.current, ids));
		setHighlighted(ids.length);
	}

	return (
		<DialogCard
			{...other}
			className="story-items-dialog"
			headerLabel={t('dialogs.storyItems.title')}
		>
			<div className="story-items-content">
				<p>{t('dialogs.storyItems.intro')}</p>
				<p className={`story-items-support ${support}`}>
					{t(`dialogs.storyItems.support.${support}`, {
						format: `${story.storyFormat} ${story.storyFormatVersion}`
					})}
				</p>
				<ButtonBar>
					<PromptButton
						icon={<IconPackage />}
						label={t('dialogs.storyItems.addItem')}
						onChange={e => setNameDraft(e.target.value)}
						onSubmit={name => addItem(name, 'objeto')}
						prompt={t('dialogs.storyItems.itemPrompt')}
						submitLabel={t('common.add')}
						validate={value =>
							value.trim() !== ''
								? {valid: true}
								: {valid: false, message: t('dialogs.storyItems.nameTaken')}
						}
						value={nameDraft}
					/>
					<PromptButton
						icon={<IconMap />}
						label={t('dialogs.storyItems.addMap')}
						onChange={e => setNameDraft(e.target.value)}
						onSubmit={name => addItem(name, 'mapa')}
						prompt={t('dialogs.storyItems.mapPrompt')}
						submitLabel={t('common.add')}
						validate={value =>
							value.trim() !== ''
								? {valid: true}
								: {valid: false, message: t('dialogs.storyItems.nameTaken')}
						}
						value={nameDraft}
					/>
					<PromptButton
						icon={<IconFolderPlus />}
						label={t('dialogs.storyItems.addGroup')}
						onChange={e => setGroupDraft(e.target.value)}
						onSubmit={addGroup}
						prompt={t('dialogs.storyItems.groupPrompt')}
						submitLabel={t('common.add')}
						validate={value =>
							value.trim() !== ''
								? {valid: true}
								: {valid: false, message: t('dialogs.storyItems.groupTaken')}
						}
						value={groupDraft}
					/>
				</ButtonBar>
				<label className="story-items-target">
					{t('dialogs.storyItems.addTo')}
					<select
						onChange={e => setNewGroup(e.target.value)}
						value={targetGroup}
					>
						{groups.map(group => (
							<option key={group.nombre} value={group.nombre}>
								{group.nombre}
							</option>
						))}
					</select>
				</label>
				<input
					accept="image/*"
					aria-label={t('dialogs.storyItems.attachImage')}
					className="story-items-file"
					onChange={handleFile}
					ref={fileRef}
					type="file"
				/>
				{message && <p className="story-items-warning">{message}</p>}
				<div className="story-items-find">
					<IconButton
						icon={<IconHighlight />}
						label={t('dialogs.storyItems.highlightAll')}
						onClick={() => highlight(passagesWithItem(storyRef.current))}
					/>
					<IconButton
						disabled={highlighted === undefined}
						icon={<IconX />}
						label={t('dialogs.storyItems.clearHighlight')}
						onClick={() => {
							highlight([]);
							setHighlighted(undefined);
						}}
					/>
					{highlighted !== undefined && (
						<span className="story-items-hint">
							{t('dialogs.storyItems.highlighted', {count: highlighted})}
						</span>
					)}
				</div>
				{items.length === 0 && groups.every(group => group.fijo) && (
					<p>{t('dialogs.storyItems.empty')}</p>
				)}
				{groups.map(group => {
					const groupItems = items.filter(item => item.grupo === group.nombre);

					return (
						<details className="story-items-group" key={group.nombre} open>
							<summary className="story-items-group-title">
								<span>
									{group.nombre} ({groupItems.length})
								</span>
								{!group.fijo && (
									<IconButton
										icon={<IconTrash />}
										label={t('dialogs.storyItems.removeGroup')}
										onClick={() => removeGroup(group)}
									/>
								)}
							</summary>
							<ul className="story-items-list">
								{groupItems.map(item => {
									const uses = usage.get(item.nombre) ?? 0;

									return (
										<li className="story-items-item" key={item.nombre}>
											<div className="story-items-row">
												{item.imagen && (
													<img
														alt=""
														className="story-items-thumb"
														src={item.imagen}
													/>
												)}
												<TrackName
													name={item.nombre}
													onRename={name => rename(item.nombre, name)}
												/>
												<select
													aria-label={t('dialogs.storyItems.kind')}
													onChange={e =>
														update(item.nombre, {tipo: e.target.value as ItemKind})
													}
													value={item.tipo}
												>
													<option value="objeto">
														{t('dialogs.storyItems.kinds.objeto')}
													</option>
													<option value="mapa">
														{t('dialogs.storyItems.kinds.mapa')}
													</option>
												</select>
												<select
													aria-label={t('dialogs.storyItems.group')}
													onChange={e => update(item.nombre, {grupo: e.target.value})}
													value={item.grupo}
												>
													{groups.map(option => (
														<option key={option.nombre} value={option.nombre}>
															{option.nombre}
														</option>
													))}
												</select>
											</div>
											<textarea
												aria-label={t('dialogs.storyItems.description')}
												onChange={e =>
													update(item.nombre, {descripcion: e.target.value})
												}
												placeholder={t('dialogs.storyItems.description')}
												rows={2}
												value={item.descripcion}
											/>
											<div className="story-items-row">
												<IconButton
													icon={<IconUpload />}
													label={t('dialogs.storyItems.attachImage')}
													onClick={() => {
														fileFor.current = item.nombre;
														fileRef.current?.click();
													}}
												/>
												<PromptButton
													icon={<IconLink />}
													label={t('dialogs.storyItems.linkImage')}
													onChange={e => setUrlDraft(e.target.value)}
													onSubmit={url => update(item.nombre, {imagen: url.trim()})}
													prompt={t('dialogs.storyItems.imagePrompt')}
													submitLabel={t('common.add')}
													validate={value =>
														isRemoteUrl(value.trim())
															? {valid: true}
															: {
																	valid: false,
																	message: t('dialogs.storyItems.badUrl')
																}
													}
													value={urlDraft}
												/>
												{item.imagen && (
													<IconButton
														icon={<IconPhotoOff />}
														label={t('dialogs.storyItems.removeImage')}
														onClick={() => update(item.nombre, {imagen: undefined})}
													/>
												)}
												{uses > 0 && (
													<IconButton
														icon={<IconHighlight />}
														label={t('dialogs.storyItems.highlightItem')}
														onClick={() =>
															highlight(
																passagesWithItem(storyRef.current, {
																	item: item.nombre
																})
															)
														}
													/>
												)}
												<IconButton
													icon={<IconTrash />}
													label={t('dialogs.storyItems.remove')}
													onClick={() =>
														change(items.filter(other => other !== item))
													}
												/>
												<span className="story-items-hint">
													{uses > 0
														? t('dialogs.storyItems.usedIn', {count: uses})
														: t('dialogs.storyItems.unused')}
												</span>
											</div>
										</li>
									);
								})}
							</ul>
						</details>
					);
				})}
				<p className="story-items-hint">{t('dialogs.storyItems.startNote')}</p>
			</div>
		</DialogCard>
	);
};
