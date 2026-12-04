import {IconDice} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {IconButton} from '../../../../components/control/icon-button';
import {StorySheetDialog, useDialogsContext} from '../../../../dialogs';
import {Story} from '../../../../store/stories';

export interface SheetButtonProps {
	story: Story;
}

export const SheetButton: React.FC<SheetButtonProps> = ({story}) => {
	const {dispatch} = useDialogsContext();
	const {t} = useTranslation();

	return (
		<IconButton
			icon={<IconDice />}
			label={t('routes.storyEdit.toolbar.sheet')}
			onClick={() =>
				dispatch({
					type: 'addDialog',
					component: StorySheetDialog,
					props: {storyId: story.id}
				})
			}
		/>
	);
};
