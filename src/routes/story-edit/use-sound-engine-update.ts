import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {Story, updateStory, useStoriesContext} from '../../store/stories';
import {scriptWithCurrentSoundEngine} from '../../util/story-sounds';

/**
 * Brings the sound engine in the story's script up to date when the story is
 * opened, so improvements reach stories made with an older version.
 */
export function useSoundEngineUpdate(story: Story) {
	const {dispatch, stories} = useStoriesContext();
	const {t} = useTranslation();

	React.useEffect(() => {
		const script = scriptWithCurrentSoundEngine(story.script, {
			activar: t('dialogs.storySounds.texts.activar'),
			silenciar: t('dialogs.storySounds.texts.silenciar'),
			activarSilencio: t('dialogs.storySounds.texts.activarSilencio'),
			musica: t('dialogs.storySounds.texts.musica'),
			efectos: t('dialogs.storySounds.texts.efectos')
		});

		if (script !== undefined) {
			dispatch(updateStory(stories, story, {script}));
		}
		// Only when the script changes or the story is opened.
	}, [story.id, story.script]);
}
