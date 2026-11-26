import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {DialogEditor} from '../../components/container/dialog-card';
import {Passage} from '../../store/stories';
import {dataUriToBytes} from '../../util/story-images';
import './image-passage-preview.css';

export interface ImagePassagePreviewProps {
	passage: Passage;
}

/**
 * Shown instead of the text editor for passages that hold an embedded image,
 * since their text is just encoded image data.
 */
export const ImagePassagePreview: React.FC<ImagePassagePreviewProps> = ({
	passage
}) => {
	const {t} = useTranslation();
	const info = React.useMemo(() => {
		try {
			const {bytes, mimeType} = dataUriToBytes(passage.text);

			return {kb: Math.round(bytes.length / 1024), mimeType};
		} catch {
			return undefined;
		}
	}, [passage.text]);

	return (
		<DialogEditor>
			<div className="image-passage-preview">
				{info ? (
					<>
						<img alt={passage.name} src={passage.text} />
						<p>
							{t('dialogs.passageEdit.visual.imagePassageInfo', {
								name: passage.name,
								size: info.kb,
								type: info.mimeType
							})}
						</p>
					</>
				) : (
					<p>{t('dialogs.passageEdit.visual.imagePassageBroken')}</p>
				)}
				<p className="image-passage-help">
					{t('dialogs.passageEdit.visual.imagePassageHelp', {
						tag: `<img src="${passage.name}">`
					})}
				</p>
			</div>
		</DialogEditor>
	);
};
