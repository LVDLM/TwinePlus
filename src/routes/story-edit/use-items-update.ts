import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {
	hasStartMarker,
	scriptWithCurrentItemsEngine,
	startMarker,
	storyItems
} from '../../util/story-items';
import {
	Story,
	updateStory,
	useStoriesContext
} from '../../store/stories';
import {updatePassage} from '../../store/stories/action-creators';

/**
 * Keeps the item engine up to date and makes sure the start passage resets the
 * inventory when the story has items, so every new game starts empty.
 */
export function useItemsUpdate(story: Story) {
	const {dispatch, stories} = useStoriesContext();
	const {t} = useTranslation();

	React.useEffect(() => {
		const script = scriptWithCurrentItemsEngine(story.script, {
			mochila: t('dialogs.storyItems.texts.mochila'),
			vacia: t('dialogs.storyItems.texts.vacia'),
			obtenido: t('dialogs.storyItems.texts.obtenido'),
			perdido: t('dialogs.storyItems.texts.perdido'),
			necesitas: t('dialogs.storyItems.texts.necesitas'),
			cerrar: t('dialogs.storyItems.texts.cerrar'),
			mapa: t('dialogs.storyItems.texts.mapa')
		});

		if (script !== undefined) {
			dispatch(updateStory(stories, story, {script}));
		}
	}, [story.id, story.script]);

	const start = story.passages.find(p => p.id === story.startPassage);
	const needsStart =
		start !== undefined &&
		!hasStartMarker(start.text) &&
		storyItems(story).length > 0;

	React.useEffect(() => {
		if (needsStart && start) {
			dispatch(updatePassage(story, start, {text: startMarker + start.text}));
		}
	}, [needsStart, story.id, start?.id]);
}
