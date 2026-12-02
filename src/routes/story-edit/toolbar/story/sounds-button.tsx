import {IconMusic} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {IconButton} from '../../../../components/control/icon-button';
import {StorySoundsDialog, useDialogsContext} from '../../../../dialogs';
import {Story} from '../../../../store/stories';

export interface SoundsButtonProps {
	story: Story;
}

export const SoundsButton: React.FC<SoundsButtonProps> = ({story}) => {
	const {dispatch} = useDialogsContext();
	const {t} = useTranslation();

	return (
		<IconButton
			icon={<IconMusic />}
			label={t('routes.storyEdit.toolbar.sounds')}
			onClick={() =>
				dispatch({
					type: 'addDialog',
					component: StorySoundsDialog,
					props: {storyId: story.id}
				})
			}
		/>
	);
};
