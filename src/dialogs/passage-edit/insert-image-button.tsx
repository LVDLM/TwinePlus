import {IconCheck, IconPhoto, IconUpload, IconX} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {CardContent} from '../../components/container/card';
import {CardButton} from '../../components/control/card-button';
import {IconButton} from '../../components/control/icon-button';
import {TextInput} from '../../components/control/text-input';
import {Story} from '../../store/stories';
import {
	displayableImageSrc,
	fileToDataUri,
	imagePassages,
	isRemoteUrl
} from '../../util/story-images';
import './insert-image-button.css';

export interface InsertImageButtonProps {
	disabled?: boolean;
	/**
	 * Called when the user picks a file from their computer.
	 */
	onInsertFile: (file: File, dataUri: string, alt: string) => void;
	/**
	 * Called when the user enters a URL.
	 */
	onInsertUrl: (url: string, alt: string) => void;
	story: Story;
}

export const InsertImageButton: React.FC<InsertImageButtonProps> = props => {
	const {disabled, onInsertFile, onInsertUrl, story} = props;
	const [open, setOpen] = React.useState(false);
	const [url, setUrl] = React.useState('');
	const [alt, setAlt] = React.useState('');
	const [file, setFile] = React.useState<{file: File; dataUri: string}>();
	const [chosen, setChosen] = React.useState<string>();
	const [error, setError] = React.useState<string>();
	const stored = imagePassages(story);
	const fileInputRef = React.useRef<HTMLInputElement>(null);
	const {t} = useTranslation();

	function reset() {
		setUrl('');
		setAlt('');
		setFile(undefined);
		setChosen(undefined);
		setError(undefined);
	}

	function handleChangeOpen(value: boolean) {
		if (!value) {
			reset();
		}

		setOpen(value);
	}

	async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
		const picked = event.target.files?.[0];

		if (!picked) {
			return;
		}

		if (!picked.type.startsWith('image/')) {
			setError(t('dialogs.passageEdit.visual.imageNotAnImage'));
			return;
		}

		try {
			setError(undefined);
			setUrl('');
			setChosen(undefined);
			setFile({file: picked, dataUri: await fileToDataUri(picked)});

			if (!alt) {
				setAlt(picked.name.replace(/\.[^.]+$/, ''));
			}
		} catch (e) {
			setError((e as Error).message);
		}
	}

	function handleSubmit(event: React.FormEvent) {
		event.preventDefault();

		if (chosen) {
			onInsertUrl(chosen, alt);
		} else if (file) {
			onInsertFile(file.file, file.dataUri, alt);
		} else if (url.trim() !== '') {
			onInsertUrl(url.trim(), alt);
		} else {
			return;
		}

		handleChangeOpen(false);
	}

	const urlIsValid = url.trim() === '' || isRemoteUrl(url);
	const previewSrc = chosen
		? displayableImageSrc(story, chosen)
		: file
			? file.dataUri
			: url.trim() !== '' && urlIsValid
				? displayableImageSrc(story, url.trim())
				: undefined;

	return (
		<span className="insert-image-button">
			<CardButton
				ariaLabel={t('dialogs.passageEdit.visual.insertImage')}
				disabled={disabled}
				icon={<IconPhoto />}
				label={t('dialogs.passageEdit.visual.image')}
				onChangeOpen={handleChangeOpen}
				open={open}
			>
				<form onSubmit={handleSubmit}>
					<CardContent>
						{stored.length > 0 && (
							<>
								<p className="insert-image-stored-title">
									{t('dialogs.passageEdit.visual.imageFromStory')}
								</p>
								<div className="insert-image-stored">
									{stored.map(passage => (
										<button
											aria-pressed={chosen === passage.name}
											className={chosen === passage.name ? 'chosen' : undefined}
											key={passage.id}
											onClick={() => {
												setFile(undefined);
												setUrl('');
												setChosen(passage.name);

												if (!alt) {
													setAlt(
														passage.name
															.replace(/^.*\//, '')
															.replace(/\.[^.]+$/, '')
													);
												}
											}}
											title={passage.name}
											type="button"
										>
											<img alt={passage.name} src={passage.text} />
										</button>
									))}
								</div>
								<p className="insert-image-or">
									{t('dialogs.passageEdit.visual.or')}
								</p>
							</>
						)}
						<div className="insert-image-source">
							<IconButton
								icon={<IconUpload />}
								label={t('dialogs.passageEdit.visual.imageFromFile')}
								onClick={() => fileInputRef.current?.click()}
							/>
							<input
								accept="image/*"
								aria-label={t('dialogs.passageEdit.visual.imageFromFile')}
								className="insert-image-file"
								onChange={handleFileChange}
								ref={fileInputRef}
								type="file"
							/>
							{file && (
								<span className="insert-image-file-name">{file.file.name}</span>
							)}
						</div>
						<p className="insert-image-or">
							{t('dialogs.passageEdit.visual.or')}
						</p>
						<TextInput
							onChange={e => {
								setFile(undefined);
								setChosen(undefined);
								setUrl(e.target.value);
							}}
							orientation="vertical"
							placeholder="https://"
							value={url}
						>
							{t('dialogs.passageEdit.visual.imageFromUrl')}
						</TextInput>
						<TextInput
							onChange={e => setAlt(e.target.value)}
							orientation="vertical"
							value={alt}
						>
							{t('dialogs.passageEdit.visual.imageAlt')}
						</TextInput>
						{!urlIsValid && (
							<p className="insert-image-error">
								{t('dialogs.passageEdit.visual.imageBadUrl')}
							</p>
						)}
						{error && <p className="insert-image-error">{error}</p>}
						{previewSrc && (
							<div className="insert-image-preview">
								<img alt="" src={previewSrc} />
							</div>
						)}
						<p className="insert-image-hint">
							{file || chosen
								? t('dialogs.passageEdit.visual.imageFileHint')
								: t('dialogs.passageEdit.visual.imageUrlHint')}
						</p>
					</CardContent>
					<ButtonBar>
						<IconButton
							buttonType="submit"
							disabled={!chosen && !file && (url.trim() === '' || !urlIsValid)}
							icon={<IconCheck />}
							label={t('dialogs.passageEdit.visual.insert')}
							variant="primary"
						/>
						<IconButton
							icon={<IconX />}
							label={t('common.cancel')}
							onClick={() => handleChangeOpen(false)}
						/>
					</ButtonBar>
				</form>
			</CardButton>
		</span>
	);
};
