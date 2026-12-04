import * as React from 'react';
import {ButtonBar} from '../../../../components/container/button-bar';
import {RenameStoryButton} from '../../../../components/story/rename-story-button';
import {Story, updateStory, useStoriesContext} from '../../../../store/stories';
import {DetailsButton} from './details-button';
import {FindReplaceButton} from './find-replace-button';
import {JavaScriptButton} from './javascript-button';
import {PassageTagsButton} from './passage-tags-button';
import {ItemsButton} from './items-button';
import {SheetButton} from './sheet-button';
import {SoundsButton} from './sounds-button';
import {StylesheetButton} from './stylesheet-button';
import {TemplatesButton} from './templates-button';

export interface StoryActionsProps {
	story: Story;
}

export const StoryActions: React.FC<StoryActionsProps> = props => {
	const {dispatch, stories} = useStoriesContext();
	const {story} = props;

	return (
		<ButtonBar>
			<FindReplaceButton story={story} />
			<RenameStoryButton
				existingStories={stories}
				onRename={name => dispatch(updateStory(stories, story, {name}))}
				story={story}
			/>
			<DetailsButton story={story} />
			<PassageTagsButton story={story} />
			<JavaScriptButton story={story} />
			<StylesheetButton story={story} />
			<TemplatesButton story={story} />
			<SoundsButton story={story} />
			<ItemsButton story={story} />
			<SheetButton story={story} />
		</ButtonBar>
	);
};
