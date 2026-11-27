import {IconLayout} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {IconButton} from '../../../../components/control/icon-button';
import {StoryTemplatesDialog, useDialogsContext} from '../../../../dialogs';
import {Story} from '../../../../store/stories';

export interface TemplatesButtonProps {
	story: Story;
}

export const TemplatesButton: React.FC<TemplatesButtonProps> = ({story}) => {
	const {dispatch} = useDialogsContext();
	const {t} = useTranslation();

	return (
		<IconButton
			icon={<IconLayout />}
			label={t('routes.storyEdit.toolbar.templates')}
			onClick={() =>
				dispatch({
					type: 'addDialog',
					component: StoryTemplatesDialog,
					props: {storyId: story.id}
				})
			}
		/>
	);
};
