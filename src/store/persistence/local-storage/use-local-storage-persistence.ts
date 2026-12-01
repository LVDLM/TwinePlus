import * as React from 'react';
import * as prefs from './prefs';
import * as stories from '../indexed-db/stories';
import * as storyFormats from './story-formats';

/**
 * Persistence in the browser: preferences and story formats in local storage,
 * stories in IndexedDB (or local storage if IndexedDB isn't available).
 */
export function useLocalStoragePersistence() {
	return React.useMemo(
		() => ({
			prefs: {
				load: prefs.load,
				saveMiddleware: prefs.saveMiddleware
			},
			stories: {
				load: stories.load,
				saveMiddleware: stories.saveMiddleware,
				setErrorHandler: stories.setErrorHandler
			},
			storyFormats: {
				load: storyFormats.load,
				saveMiddleware: storyFormats.saveMiddleware
			}
		}),
		[]
	);
}
