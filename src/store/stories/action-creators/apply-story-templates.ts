import {Thunk} from 'react-hook-thunk-reducer';
import {
	isGeneratedMenuPassage,
	menuPassageName,
	menuPassageTags,
	templateMenusMarkup
} from '../../../util/story-template-menu';
import {
	StoryTemplate,
	stylesheetWithTemplates
} from '../../../util/story-templates';
import {storyWithId} from '../getters';
import {StoriesAction, StoriesState, Story} from '../stories.types';
import {createUntitledPassage} from './create-untitled-passage';
import {updateStory} from './update-story';

/**
 * Saves story templates: rewrites the template block of the story stylesheet
 * and creates, updates or removes the header passage holding their menus.
 */
export function applyStoryTemplates(
	story: Story,
	templates: StoryTemplate[]
): Thunk<StoriesState, StoriesAction> {
	return (dispatch, getState) => {
		const stylesheet = stylesheetWithTemplates(
			story.stylesheet,
			templates,
			story.storyFormat
		);

		if (stylesheet !== story.stylesheet) {
			dispatch(updateStory(getState(), story, {stylesheet}));
		}

		const current = storyWithId(getState(), story.id);
		const name = menuPassageName(current);
		const existing = current.passages.find(p => p.name === name);
		const markup = templateMenusMarkup(templates, current.storyFormat);

		if (markup === undefined) {
			// Only remove the passage if we generated it.

			if (existing && isGeneratedMenuPassage(existing)) {
				dispatch({
					type: 'deletePassage',
					passageId: existing.id,
					storyId: current.id
				});
			}

			return;
		}

		if (existing) {
			const tags = menuPassageTags(current);

			if (
				existing.text !== markup ||
				tags.some(tag => !existing.tags.includes(tag)) ||
				(isGeneratedMenuPassage(existing) &&
					!tags.includes('header') &&
					existing.tags.includes('header'))
			) {
				dispatch({
					type: 'updatePassage',
					passageId: existing.id,
					props: {
						text: markup,
						tags: Array.from(
							new Set([
								// Older versions used a Harlowe header.
								...existing.tags.filter(
									tag => tag !== 'header' || !isGeneratedMenuPassage(existing)
								),
								...menuPassageTags(current)
							])
						)
					},
					storyId: current.id
				});
			}

			return;
		}

		const action = createUntitledPassage(current, 0, 0);

		dispatch({
			...action,
			props: {
				...action.props,
				name,
				tags: menuPassageTags(current),
				text: markup
			}
		});
	};
}
