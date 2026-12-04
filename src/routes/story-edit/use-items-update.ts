import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {
	hasStartMarker,
	itemsBlockStart,
	scriptWithCurrentItemsEngine,
	startMarker,
	scriptWithItems,
	storyItems,
	usesConditions
} from '../../util/story-items';
import {scriptWithCurrentSheetEngine, storySheet} from '../../util/story-sheet';
import {
	Story,
	updateStory,
	useStoriesContext
} from '../../store/stories';
import {updatePassage} from '../../store/stories/action-creators';

/**
 * Keeps the item and character sheet engines up to date and makes sure the
 * start passage resets them when the story has items or attributes, so every
 * new game starts from scratch.
 */
export function useItemsUpdate(story: Story) {
	const {dispatch, stories} = useStoriesContext();
	const {t} = useTranslation();

	React.useEffect(() => {
		const itemTexts = {
			mochila: t('dialogs.storyItems.texts.mochila'),
			vacia: t('dialogs.storyItems.texts.vacia'),
			obtenido: t('dialogs.storyItems.texts.obtenido'),
			perdido: t('dialogs.storyItems.texts.perdido'),
			necesitas: t('dialogs.storyItems.texts.necesitas'),
			cerrar: t('dialogs.storyItems.texts.cerrar'),
			mapa: t('dialogs.storyItems.texts.mapa')
		};
		const script = scriptWithCurrentItemsEngine(story.script, itemTexts);

		if (script !== undefined) {
			dispatch(updateStory(stories, story, {script}));
			return;
		}

		// Conditions need the items engine even if there are no items.

		if (usesConditions(story) && !story.script.includes(itemsBlockStart)) {
			dispatch(
				updateStory(stories, story, {
					script: scriptWithItems(story.script, [], itemTexts, [], true)
				})
			);
			return;
		}

		const sheet = scriptWithCurrentSheetEngine(story.script, {
			hoja: t('dialogs.storySheet.texts.hoja'),
			personaje: t('dialogs.storySheet.texts.personaje'),
			probar: t('dialogs.storySheet.texts.probar'),
			tirar: t('dialogs.storySheet.texts.tirar'),
			sacado: t('dialogs.storySheet.texts.sacado'),
			exito: t('dialogs.storySheet.texts.exito'),
			fallo: t('dialogs.storySheet.texts.fallo'),
			ahora: t('dialogs.storySheet.texts.ahora')
		});

		if (sheet !== undefined) {
			dispatch(updateStory(stories, story, {script: sheet}));
		}
	}, [story.id, story.script]);

	const start = story.passages.find(p => p.id === story.startPassage);
	const needsStart =
		start !== undefined &&
		!hasStartMarker(start.text) &&
		(storyItems(story).length > 0 ||
			storySheet(story).length > 0 ||
			usesConditions(story));

	React.useEffect(() => {
		if (needsStart && start) {
			dispatch(updatePassage(story, start, {text: startMarker + start.text}));
		}
	}, [needsStart, story.id, start?.id]);
}
