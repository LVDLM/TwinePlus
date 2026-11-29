// Listens to changes in the locale preference and changes i18n's language
// accordingly.

import * as React from 'react';
import {usePrefsContext} from './prefs';
import {i18n} from '../util/i18n';
import {closestAppLocale} from '../util/locales';

export const LocaleSwitcher: React.FC = () => {
	const {prefs} = usePrefsContext();

	React.useEffect(() => {
		// The preference may hold a browser code like es-ES; load the closest
		// translation the app ships (es) instead of falling back to English.
		i18n.changeLanguage(closestAppLocale(prefs.locale));
	}, [prefs.locale]);

	return null;
};
