import {
	IconCloudDownload,
	IconFolderPlus,
	IconHighlight,
	IconLink,
	IconPlayerPlay,
	IconPlayerStop,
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
import {isRemoteUrl} from '../../util/story-images';
import {
	downloadSound,
	isEmbeddedSound,
	findSoundMarkers,
	passagesWithSound,
	SoundRole,
	soundRoles,
	renameSoundInText,
	safeTrackName,
	defaultSoundGroups,
	scriptWithSounds,
	SoundChannel,
	SoundGroup,
	storySoundGroups,
	soundFileToDataUri,
	soundMaxSize,
	soundSize,
	soundSupport,
	soundUsage,
	soundWarnSize,
	SoundTrack,
	storySounds,
	uniqueTrackName
} from '../../util/story-sounds';
import './story-sounds.css';

export interface StorySoundsDialogProps
	extends Omit<DialogCardProps, 'headerLabel'> {
	storyId: string;
}

function megabytes(size: number, locale: string) {
	return `${(size / (1024 * 1024)).toLocaleString(locale, {
		maximumFractionDigits: 1,
		minimumFractionDigits: 1
	})} MB`;
}

/** A name that is edited freely and applied when leaving the field. */
export const TrackName: React.FC<{
	name: string;
	onRename: (name: string) => boolean;
}> = ({name, onRename}) => {
	const [draft, setDraft] = React.useState(name);
	const {t} = useTranslation();

	React.useEffect(() => setDraft(name), [name]);

	function commit() {
		if (draft === name || !onRename(draft)) {
			setDraft(name);
		}
	}

	return (
		<input
			aria-label={t('dialogs.storySounds.name')}
			className="story-sounds-name"
			onBlur={commit}
			onChange={e => setDraft(e.target.value)}
			onKeyDown={e => {
				if (e.key === 'Enter') {
					e.currentTarget.blur();
				} else if (e.key === 'Escape') {
					setDraft(name);
				}
			}}
			value={draft}
		/>
	);
};

export const StorySoundsDialog: React.FC<StorySoundsDialogProps> = props => {
	const {storyId, ...other} = props;
	const {dispatch, stories} = useStoriesContext();
	const story = storyWithId(stories, storyId);
	const {i18n, t} = useTranslation();
	const [groups, setGroups] = React.useState<SoundGroup[]>(() => {
		const stored = storySoundGroups(story);
		const defaults = defaultSoundGroups({
			musica: t('dialogs.storySounds.texts.musica'),
			efectos: t('dialogs.storySounds.texts.efectos')
		});

		// Every story has a music group and an effects group.

		return [
			...defaults.filter(
				group => !stored.some(other => other.fijo && other.canal === group.canal)
			),
			...stored
		].sort((a, b) => (a.fijo === b.fijo ? 0 : a.fijo ? -1 : 1));
	});
	const [tracks, setTracks] = React.useState(() => {
		const names = new Set(groups.map(group => group.nombre));
		const effectsOnly = new Set<string>();
		const music = new Set<string>();

		// Tracks from before groups existed go to the group of their use.

		for (const passage of story.passages) {
			for (const marker of findSoundMarkers(passage.text)) {
				(marker.role === 'efecto' ? effectsOnly : music).add(marker.track);
			}
		}

		const musicGroup = groups.find(group => group.fijo && group.canal === 'musica');
		const effectsGroup = groups.find(group => group.fijo && group.canal === 'efectos');

		return storySounds(story).map(track =>
			track.grupo !== undefined && names.has(track.grupo)
				? track
				: {
						...track,
						grupo: (effectsOnly.has(track.nombre) && !music.has(track.nombre)
							? effectsGroup
							: musicGroup
						)?.nombre
					}
		);
	});
	const [newGroup, setNewGroup] = React.useState('');
	const [newGroupName, setNewGroupName] = React.useState('');
	const [playing, setPlaying] = React.useState<string>();
	const [message, setMessage] = React.useState<string>();
	const [busy, setBusy] = React.useState<string>();
	const [newUrl, setNewUrl] = React.useState('');
	const [highlighted, setHighlighted] = React.useState<number>();
	const [roleFilter, setRoleFilter] = React.useState<SoundRole | ''>('');
	const dirty = React.useRef(false);
	const storyRef = React.useRef(story);
	const tracksRef = React.useRef(tracks);
	const groupsRef = React.useRef(groups);
	const audioRef = React.useRef<HTMLAudioElement>();
	const fileRef = React.useRef<HTMLInputElement>(null);
	const usage = soundUsage(story);
	const support = soundSupport(story.storyFormat, story.storyFormatVersion);
	const attachedSize = tracks.reduce((sum, track) => sum + soundSize(track), 0);

	storyRef.current = story;
	tracksRef.current = tracks;
	groupsRef.current = groups;

	const save = React.useCallback(() => {
		dispatch(
			updateStory(stories, storyRef.current, {
				script: scriptWithSounds(
					storyRef.current.script,
					tracksRef.current,
					{
						activar: t('dialogs.storySounds.texts.activar'),
						silenciar: t('dialogs.storySounds.texts.silenciar'),
						activarSilencio: t('dialogs.storySounds.texts.activarSilencio'),
						musica: t('dialogs.storySounds.texts.musica'),
						efectos: t('dialogs.storySounds.texts.efectos')
					},
					groupsRef.current
				)
			})
		);
		dirty.current = false;
	}, [dispatch, stories, t]);
	const saveRef = React.useRef(save);

	saveRef.current = save;

	// Save shortly after changes stop, so dragging a slider doesn't save a
	// large script on every step.

	React.useEffect(() => {
		if (!dirty.current) {
			return;
		}

		const timeout = window.setTimeout(() => saveRef.current(), 400);

		return () => window.clearTimeout(timeout);
	}, [tracks, groups]);

	React.useEffect(
		() => () => {
			audioRef.current?.pause();

			if (dirty.current) {
				saveRef.current();
			}
		},
		[]
	);

	function change(next: SoundTrack[]) {
		dirty.current = true;
		setTracks(next);
	}

	function changeGroups(next: SoundGroup[], nextTracks = tracks) {
		dirty.current = true;
		setGroups(next);
		setTracks(nextTracks);
	}

	const defaultGroup = (channel: SoundChannel) =>
		groups.find(group => group.fijo && group.canal === channel)?.nombre;
	const targetGroup = groups.some(group => group.nombre === newGroup)
		? newGroup
		: groups[0]?.nombre;

	function addGroup(name: string) {
		const clean = safeTrackName(name);

		if (
			clean === '' ||
			groups.some(group => group.nombre.toLowerCase() === clean.toLowerCase())
		) {
			setMessage(t('dialogs.storySounds.groupTaken'));
			return;
		}

		setMessage(undefined);
		changeGroups([...groups, {nombre: clean, canal: 'efectos'}]);
		setNewGroup(clean);
	}

	function removeGroup(group: SoundGroup) {
		const fallback = defaultGroup(group.canal);

		changeGroups(
			groups.filter(other => other !== group),
			tracks.map(track =>
				track.grupo === group.nombre ? {...track, grupo: fallback} : track
			)
		);
	}

	function update(name: string, props: Partial<SoundTrack>) {
		change(tracks.map(track => (track.nombre === name ? {...track, ...props} : track)));

		if (props.volumen !== undefined && audioRef.current && playing === name) {
			audioRef.current.volume = props.volumen;
		}
	}

	/** Renames a track and the markers in passages that use it. */
	function rename(oldName: string, newName: string) {
		const name = safeTrackName(newName);

		if (
			name === '' ||
			tracks.some(
				track =>
					track.nombre !== oldName &&
					track.nombre.toLowerCase() === name.toLowerCase()
			)
		) {
			setMessage(t('dialogs.storySounds.nameTaken'));
			return false;
		}

		setMessage(undefined);

		const current = storyRef.current;

		for (const passage of current.passages) {
			if (findSoundMarkers(passage.text).some(m => m.track === oldName)) {
				dispatch(
					updatePassage(
						current,
						passage,
						{text: renameSoundInText(passage.text, oldName, name)},
						{dontUpdateOthers: true}
					)
				);
			}
		}

		update(oldName, {nombre: name});

		if (playing === oldName) {
			setPlaying(name);
		}

		return true;
	}

	function highlight(ids: string[]) {
		dispatch(highlightPassages(storyRef.current, ids));
		setHighlighted(ids.length);
	}

	function stop() {
		audioRef.current?.pause();
		audioRef.current = undefined;
		setPlaying(undefined);
	}

	function listen(track: SoundTrack) {
		stop();
		setMessage(undefined);

		const audio = new Audio(track.url);

		audio.volume = track.volumen;
		audio.onended = () => setPlaying(undefined);
		audio.onerror = () => {
			setPlaying(undefined);
			setMessage(t('dialogs.storySounds.listenFailed'));
		};
		audioRef.current = audio;
		setPlaying(track.nombre);
		audio.play().catch(() => {
			setPlaying(undefined);
			setMessage(t('dialogs.storySounds.listenFailed'));
		});
	}

	function checkSize(size: number) {
		if (size > soundMaxSize) {
			setMessage(
				t('dialogs.storySounds.tooBig', {
					size: megabytes(size, i18n.language),
					max: megabytes(soundMaxSize, i18n.language)
				})
			);
			return false;
		}

		return true;
	}

	function addLink(url: string) {
		const clean = url.trim();
		const fileName = decodeURIComponent(
			clean.split(/[?#]/)[0].split('/').pop() ?? ''
		).replace(/\.[^.]+$/, '');

		change([
			...tracks,
			{
				nombre: uniqueTrackName(
					fileName || t('dialogs.storySounds.linkName'),
					tracks.map(track => track.nombre)
				),
				url: clean,
				volumen: 1,
				grupo: targetGroup
			}
		]);
		setNewUrl('');
		setMessage(undefined);
	}

	async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0];

		event.target.value = '';

		if (!file) {
			return;
		}

		setMessage(undefined);

		if (!file.type.startsWith('audio/')) {
			setMessage(t('dialogs.storySounds.notAudio'));
			return;
		}

		if (!checkSize(file.size * 1.4)) {
			return;
		}

		try {
			change([
				...tracks,
				{
					nombre: uniqueTrackName(
						file.name.replace(/\.[^.]+$/, ''),
						tracks.map(track => track.nombre)
					),
					url: await soundFileToDataUri(file),
					volumen: 1,
					grupo: targetGroup
				}
			]);
		} catch (e) {
			setMessage((e as Error).message);
		}
	}

	async function embed(track: SoundTrack) {
		setBusy(track.nombre);
		setMessage(undefined);

		try {
			const url = await downloadSound(track.url);

			if (checkSize(url.length)) {
				update(track.nombre, {url});
			}
		} catch {
			setMessage(t('dialogs.storySounds.embedFailed'));
		} finally {
			setBusy(undefined);
		}
	}

	return (
		<DialogCard
			{...other}
			className="story-sounds-dialog"
			headerLabel={t('dialogs.storySounds.title')}
		>
			<div className="story-sounds-content">
				<p>{t('dialogs.storySounds.intro')}</p>
				<p className={`story-sounds-support ${support}`}>
					{t(`dialogs.storySounds.support.${support}`, {
						format: `${story.storyFormat} ${story.storyFormatVersion}`
					})}
				</p>
				<ButtonBar>
					<PromptButton
						icon={<IconLink />}
						label={t('dialogs.storySounds.addLink')}
						onChange={e => setNewUrl(e.target.value)}
						onSubmit={addLink}
						prompt={t('dialogs.storySounds.linkPrompt')}
						submitLabel={t('common.add')}
						validate={value =>
							isRemoteUrl(value)
								? {valid: true}
								: {valid: false, message: t('dialogs.storySounds.badUrl')}
						}
						value={newUrl}
					/>
					<IconButton
						icon={<IconUpload />}
						label={t('dialogs.storySounds.addFile')}
						onClick={() => fileRef.current?.click()}
					/>
					<input
						accept="audio/*"
						aria-label={t('dialogs.storySounds.addFile')}
						className="story-sounds-file"
						onChange={handleFile}
						ref={fileRef}
						type="file"
					/>
					<PromptButton
						icon={<IconFolderPlus />}
						label={t('dialogs.storySounds.addGroup')}
						onChange={e => setNewGroupName(e.target.value)}
						onSubmit={addGroup}
						prompt={t('dialogs.storySounds.groupPrompt')}
						submitLabel={t('common.add')}
						validate={value =>
							value.trim() !== ''
								? {valid: true}
								: {valid: false, message: t('dialogs.storySounds.groupTaken')}
						}
						value={newGroupName}
					/>
				</ButtonBar>
				<label className="story-sounds-target">
					{t('dialogs.storySounds.addTo')}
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
				{message && <p className="story-sounds-warning">{message}</p>}
				<div className="story-sounds-find">
					<select
						aria-label={t('dialogs.storySounds.filter')}
						onChange={e => setRoleFilter(e.target.value as SoundRole | '')}
						value={roleFilter}
					>
						<option value="">{t('dialogs.storySounds.filterAll')}</option>
						{soundRoles.map(role => (
							<option key={role} value={role}>
								{t(`dialogs.passageEdit.visual.sound.roles.${role}`)}
							</option>
						))}
					</select>
					<IconButton
						icon={<IconHighlight />}
						label={t('dialogs.storySounds.highlightAll')}
						onClick={() =>
							highlight(
								passagesWithSound(storyRef.current, {
									role: roleFilter || undefined
								})
							)
						}
					/>
					<IconButton
						disabled={highlighted === undefined}
						icon={<IconX />}
						label={t('dialogs.storySounds.clearHighlight')}
						onClick={() => {
							highlight([]);
							setHighlighted(undefined);
						}}
					/>
				</div>
				{highlighted !== undefined && (
					<p className="story-sounds-hint">
						{t('dialogs.storySounds.highlighted', {count: highlighted})}
					</p>
				)}
				{tracks.length === 0 && groups.length <= 2 ? (
					<p>{t('dialogs.storySounds.empty')}</p>
				) : (
					groups.map(group => {
						const groupTracks = tracks.filter(track => track.grupo === group.nombre);

						return (
							<details className="story-sounds-group" key={group.nombre} open>
								<summary className="story-sounds-group-title">
									<span>
										{group.nombre} ({groupTracks.length})
									</span>
									{!group.fijo && (
										<>
											<label className="story-sounds-group-channel">
												{t('dialogs.storySounds.channel')}
												<select
													onChange={e =>
														changeGroups(
															groups.map(other =>
																other === group
																	? {...other, canal: e.target.value as SoundChannel}
																	: other
															)
														)
													}
													value={group.canal}
												>
													<option value="musica">
														{t('dialogs.storySounds.texts.musica')}
													</option>
													<option value="efectos">
														{t('dialogs.storySounds.texts.efectos')}
													</option>
												</select>
											</label>
											<IconButton
												icon={<IconTrash />}
												label={t('dialogs.storySounds.removeGroup')}
												onClick={() => removeGroup(group)}
											/>
										</>
									)}
								</summary>
								<ul className="story-sounds-list">
									{groupTracks.map(track => {
							const uses = usage.get(track.nombre) ?? 0;
							const size = soundSize(track);

							return (
								<li className="story-sounds-track" key={track.nombre}>
									<TrackName
										name={track.nombre}
										onRename={name => rename(track.nombre, name)}
									/>
									<label className="story-sounds-volume">
										{t('dialogs.storySounds.volume')}
										<input
											aria-label={`${t('dialogs.storySounds.volume')} ${track.nombre}`}
											max={1}
											min={0}
											onChange={e =>
												update(track.nombre, {volumen: Number(e.target.value)})
											}
											step={0.05}
											type="range"
											value={track.volumen}
										/>
									</label>
									{playing === track.nombre ? (
										<IconButton
											icon={<IconPlayerStop />}
											label={t('dialogs.storySounds.stop')}
											onClick={stop}
										/>
									) : (
										<IconButton
											icon={<IconPlayerPlay />}
											label={t('dialogs.storySounds.listen')}
											onClick={() => listen(track)}
										/>
									)}
									{uses > 0 && (
										<IconButton
											icon={<IconHighlight />}
											label={t('dialogs.storySounds.highlightTrack')}
											onClick={() =>
												highlight(
													passagesWithSound(storyRef.current, {
														track: track.nombre
													})
												)
											}
										/>
									)}
									{!isEmbeddedSound(track) && (
										<IconButton
											disabled={busy === track.nombre}
											icon={<IconCloudDownload />}
											label={
												busy === track.nombre
													? t('dialogs.storySounds.embedding')
													: t('dialogs.storySounds.embed')
											}
											onClick={() => embed(track)}
										/>
									)}
									<select
										aria-label={t('dialogs.storySounds.group')}
										onChange={e =>
											update(track.nombre, {grupo: e.target.value})
										}
										value={track.grupo}
									>
										{groups.map(option => (
											<option key={option.nombre} value={option.nombre}>
												{option.nombre}
											</option>
										))}
									</select>
									<IconButton
										icon={<IconTrash />}
										label={t('dialogs.storySounds.remove')}
										onClick={() => {
											if (playing === track.nombre) {
												stop();
											}

											change(tracks.filter(other => other !== track));
										}}
									/>
									<span className="story-sounds-info">
										{isEmbeddedSound(track)
											? t('dialogs.storySounds.attached', {
													size: megabytes(size, i18n.language)
												})
											: `${t('dialogs.storySounds.linked')}: ${track.url}`}
										{' · '}
										{uses > 0
											? t('dialogs.storySounds.usedIn', {count: uses})
											: t('dialogs.storySounds.unused')}
									</span>
									{size > soundWarnSize && (
										<span className="story-sounds-warning">
											{t('dialogs.storySounds.warnSize', {
												size: megabytes(size, i18n.language)
											})}
										</span>
									)}
								</li>
							);
						})}
								</ul>
							</details>
						);
					})
				)}
				{attachedSize > 0 && (
					<p className="story-sounds-hint">
						{t('dialogs.storySounds.total', {
							size: megabytes(attachedSize, i18n.language)
						})}
					</p>
				)}
				<p className="story-sounds-hint">{t('dialogs.storySounds.linkNote')}</p>
			</div>
		</DialogCard>
	);
};
