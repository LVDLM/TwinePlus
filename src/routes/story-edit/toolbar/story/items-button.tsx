import {IconBackpack} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {IconButton} from '../../../../components/control/icon-button';
import {StoryItemsDialog, useDialogsContext} from '../../../../dialogs';
import {Story} from '../../../../store/stories';

export interface ItemsButtonProps {
	story: Story;
}

export const ItemsButton: React.FC<ItemsButtonProps> = ({story}) => {
	const {dispatch} = useDialogsContext();
	const {t} = useTranslation();

	return (
		<IconButton
			icon={<IconBackpack />}
			label={t('routes.storyEdit.toolbar.items')}
			onClick={() =>
				dispatch({
					type: 'addDialog',
					component: StoryItemsDialog,
					props: {storyId: story.id}
				})
			}
		/>
	);
};
