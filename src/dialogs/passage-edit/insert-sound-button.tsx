import {
	IconCheck,
	IconMusic,
	IconPlayerPlay,
	IconPlayerStop,
	IconX
} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {CardContent} from '../../components/container/card';
import {CardButton} from '../../components/control/card-button';
import {IconButton} from '../../components/control/icon-button';
import {Story} from '../../store/stories';
import {
	SoundRole,
	soundRoles,
	storySoundGroups,
	storySounds
} from '../../util/story-sounds';
import './insert-sound-button.css';

export interface InsertSoundButtonProps {
	disabled?: boolean;
	onInsert: (role: SoundRole, track: string, fade: number) => void;
	onOpenLibrary: () => void;
	story: Story;
}

export const InsertSoundButton: React.FC<InsertSoundButtonProps> = props => {
	const {disabled, onInsert, onOpenLibrary, story} = props;
	const [open, setOpen] = React.useState(false);
	const [role, setRole] = React.useState<SoundRole>('efecto');
	const [track, setTrack] = React.useState('');
	const [fade, setFade] = React.useState(1);
	const {t} = useTranslation();
	const tracks = React.useMemo(() => storySounds(story), [story.script]);
	const groups = React.useMemo(() => storySoundGroups(story), [story.script]);
	const [listening, setListening] = React.useState(false);
	const audioRef = React.useRef<HTMLAudioElement>();
	const needsTrack = role !== 'parar';
	const chosen = tracks.some(item => item.nombre === track)
		? track
		: (tracks[0]?.nombre ?? '');

	function stopListening() {
		audioRef.current?.pause();
		audioRef.current = undefined;
		setListening(false);
	}

	function listen() {
		const item = tracks.find(candidate => candidate.nombre === chosen);

		if (!item) {
			return;
		}

		stopListening();

		const audio = new Audio(item.url);

		audio.volume = item.volumen;
		audio.onended = () => setListening(false);
		audio.onerror = () => setListening(false);
		audioRef.current = audio;
		setListening(true);
		audio.play().catch(() => setListening(false));
	}

	// Stop the preview when the popover closes or the track changes.

	React.useEffect(() => {
		if (!open) {
			stopListening();
		}
	}, [open]);
	React.useEffect(() => stopListening, []);

	function handleSubmit(event: React.FormEvent) {
		event.preventDefault();

		if (needsTrack && !chosen) {
			return;
		}

		onInsert(role, chosen, fade);
		setOpen(false);
	}

	return (
		<span className="insert-sound-button">
			<CardButton
				ariaLabel={t('dialogs.passageEdit.visual.sound.insertSound')}
				disabled={disabled}
				icon={<IconMusic />}
				label={t('dialogs.passageEdit.visual.sound.label')}
				onChangeOpen={setOpen}
				open={open}
			>
				<form onSubmit={handleSubmit}>
					<CardContent>
						<label>
							{t('dialogs.passageEdit.visual.sound.role')}
							<select
								onChange={e => setRole(e.target.value as SoundRole)}
								value={role}
							>
								{soundRoles.map(value => (
									<option key={value} value={value}>
										{t(`dialogs.passageEdit.visual.sound.roles.${value}`)}
									</option>
								))}
							</select>
						</label>
						<p className="insert-sound-hint">
							{t(`dialogs.passageEdit.visual.sound.hints.${role}`)}
						</p>
						{needsTrack &&
							(tracks.length === 0 ? (
								<p>{t('dialogs.passageEdit.visual.sound.noTracks')}</p>
							) : (
								<div className="insert-sound-track">
									<label>
										{t('dialogs.passageEdit.visual.sound.track')}
										<select
											onChange={e => {
												stopListening();
												setTrack(e.target.value);
											}}
											value={chosen}
										>
											{groups
												.filter(group =>
													tracks.some(item => item.grupo === group.nombre)
												)
												.map(group => (
													<optgroup key={group.nombre} label={group.nombre}>
														{tracks
															.filter(item => item.grupo === group.nombre)
															.map(item => (
																<option key={item.nombre} value={item.nombre}>
																	{item.nombre}
																</option>
															))}
													</optgroup>
												))}
											{tracks
												.filter(
													item =>
														!groups.some(group => group.nombre === item.grupo)
												)
												.map(item => (
													<option key={item.nombre} value={item.nombre}>
														{item.nombre}
													</option>
												))}
										</select>
									</label>
									<IconButton
										icon={listening ? <IconPlayerStop /> : <IconPlayerPlay />}
										label={t(
											listening
												? 'dialogs.storySounds.stop'
												: 'dialogs.storySounds.listen'
										)}
										onClick={listening ? stopListening : listen}
									/>
								</div>
							))}
						{role !== 'efecto' && (
							<label>
								{t('dialogs.passageEdit.visual.sound.fade')}
								<input
									min={0}
									onChange={e => setFade(Math.max(0, Number(e.target.value)))}
									step={0.5}
									type="number"
									value={fade}
								/>
							</label>
						)}
						<button
							className="insert-sound-library"
							onClick={() => {
								setOpen(false);
								onOpenLibrary();
							}}
							type="button"
						>
							{t('dialogs.passageEdit.visual.sound.openLibrary')}
						</button>
					</CardContent>
					<ButtonBar>
						<IconButton
							buttonType="submit"
							disabled={needsTrack && !chosen}
							icon={<IconCheck />}
							label={t('dialogs.passageEdit.visual.insert')}
							variant="primary"
						/>
						<IconButton
							icon={<IconX />}
							label={t('common.cancel')}
							onClick={() => setOpen(false)}
						/>
					</ButtonBar>
				</form>
			</CardButton>
		</span>
	);
};
