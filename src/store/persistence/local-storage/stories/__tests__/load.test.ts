import {load, removeOrphanedRecords} from '../load';
import {fakeStory} from '../../../../../test-util';

describe('stories local storage load', () => {
	beforeEach(() => window.localStorage.clear());
	afterEach(() => window.localStorage.clear());

	it('resolves to an array of stories', async () => {
		const state = [fakeStory(), fakeStory()];
		const passageIds: string[] = [];

		window.localStorage.setItem(
			'twine-stories',
			`${state[0].id},${state[1].id}`
		);

		state.forEach(story => {
			window.localStorage.setItem(
				`twine-stories-${story.id}`,
				JSON.stringify({...story, passages: undefined})
			);

			story.passages.forEach(passage => {
				passageIds.push(passage.id);
				window.localStorage.setItem(
					`twine-passages-${passage.id}`,
					JSON.stringify(passage)
				);
			});
		});

		window.localStorage.setItem('twine-passages', passageIds.join(','));
		expect(await load()).toEqual(state);
	});

	it('removes records left behind by an unfinished save', async () => {
		const story = fakeStory(1);
		const passage = story.passages[0];

		window.localStorage.setItem('twine-stories', story.id);
		window.localStorage.setItem(
			`twine-stories-${story.id}`,
			JSON.stringify({...story, passages: undefined})
		);
		window.localStorage.setItem('twine-passages', passage.id);
		window.localStorage.setItem(
			`twine-passages-${passage.id}`,
			JSON.stringify(passage)
		);
		window.localStorage.setItem('twine-stories-lost', '{}');
		window.localStorage.setItem('twine-passages-lost', '{}');
		window.localStorage.setItem('twine-prefs', 'kept');

		expect(removeOrphanedRecords()).toBe(2);
		expect(window.localStorage.getItem('twine-stories-lost')).toBeNull();
		expect(window.localStorage.getItem('twine-passages-lost')).toBeNull();
		expect(window.localStorage.getItem('twine-prefs')).toBe('kept');
		expect(await load()).toEqual([story]);
	});

	it.todo('applies defaults if the persisted data is missing properties');
});
