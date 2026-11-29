import {IconBook} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {IconButton} from '../../../../components/control/icon-button';
import {EpubImportDialog, useDialogsContext} from '../../../../dialogs';

export const ImportEpubButton: React.FC = () => {
	const {dispatch} = useDialogsContext();
	const {t} = useTranslation();

	return (
		<IconButton
			icon={<IconBook />}
			label={t('routes.storyList.toolbar.importEpub')}
			onClick={() => dispatch({type: 'addDialog', component: EpubImportDialog})}
		/>
	);
};
