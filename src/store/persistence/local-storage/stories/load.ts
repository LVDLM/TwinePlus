import {passageDefaults, storyDefaults} from '../../../stories/defaults';
import {Passage, Story} from '../../../stories/stories.types';

/**
 * Removes stories and passages that aren't in the lists of IDs. They are left
 * behind when a save fails halfway, e.g. because local storage is full: the
 * lists are written last, so the records saved before the error are never
 * loaded, but they keep taking up space.
 */
export function removeOrphanedRecords() {
	const lists = {
		'twine-stories-': new Set(
			(window.localStorage.getItem('twine-stories') ?? '').split(',')
		),
		'twine-passages-': new Set(
			(window.localStorage.getItem('twine-passages') ?? '').split(',')
		)
	};
	const orphans: string[] = [];

	for (let index = 0; index < window.localStorage.length; index++) {
		const key = window.localStorage.key(index);

		if (!key) {
			continue;
		}

		for (const [prefix, ids] of Object.entries(lists)) {
			if (key.startsWith(prefix) && !ids.has(key.substring(prefix.length))) {
				orphans.push(key);
			}
		}
	}

	if (orphans.length > 0) {
		console.warn(
			`Removing ${orphans.length} records left behind by an unfinished save`
		);
		orphans.forEach(key => window.localStorage.removeItem(key));
	}

	return orphans.length;
}

/**
 * Parses initial state from local storage.
 */
export async function load(): Promise<Story[]> {
	const stories: Record<string, Story> = {};

	removeOrphanedRecords();

	const serializedStories = window.localStorage.getItem('twine-stories');

	if (!serializedStories) {
		return [];
	}

	// First, deserialize stories. We index them by ID so that we can quickly add
	// passages to them as they are deserialized.

	serializedStories.split(',').forEach(id => {
		const serializedStory = window.localStorage.getItem(`twine-stories-${id}`);

		if (!serializedStory) {
			console.warn(
				`Story list contained ID ${id}, but twine-stories-${id} does not exist, skipping`
			);
			return;
		}

		try {
			const story: Story = JSON.parse(serializedStory);

			if (!story.id) {
				console.warn('Story in local storage had no ID, skipping', story);
				return;
			}

			stories[story.id] = {
				...storyDefaults(),
				...story,

				// Coerce lastUpdate to a date.
				lastUpdate: story.lastUpdate
					? new Date(Date.parse(story.lastUpdate as unknown as string))
					: new Date(),

				// Force the passages property to be an empty array -- we'll populate it
				// when we load passages below.
				passages: []
			};
		} catch (e) {
			console.warn(
				`Could not parse story as JSON, skipping: ${serializedStory}`
			);
		}
	});

	// Then create passages, adding them to their parent story.

	const serializedPassages = window.localStorage.getItem('twine-passages');

	if (serializedPassages) {
		serializedPassages.split(',').forEach(id => {
			const serializedPassage = window.localStorage.getItem(
				`twine-passages-${id}`
			);

			if (!serializedPassage) {
				console.warn(
					`Passage list contained ID ${id}, but twine-passages-${id} does not exist, skipping`
				);
				return;
			}

			try {
				const passage: Passage = JSON.parse(serializedPassage);

				if (!passage || !passage.story) {
					console.warn(
						`Passage ${id} did not have parent story ID, skipping`,
						passage
					);
					return;
				}

				if (!stories[passage.story]) {
					console.warn(
						`Passage ${id} is orphaned (looking for story ID ${passage.story}), skipping`
					);
					return;
				}

				stories[passage.story].passages.push({
					...passageDefaults,
					...passage,

					// Remove empty tags.
					tags: passage.tags ? passage.tags.filter(t => t.trim() !== '') : []
				});
			} catch (e) {
				console.warn(
					`Could not parse passage as JSON, skipping: ${serializedPassage}`
				);
			}
		});
	}

	// Flatten the stories object.
	return Object.values(stories);
}
