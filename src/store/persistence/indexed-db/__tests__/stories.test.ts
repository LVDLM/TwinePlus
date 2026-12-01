import {IDBFactory} from 'fake-indexeddb';
import {deserialize, serialize} from 'v8';
import {Story} from '../../../stories/stories.types';
import {fakeStory} from '../../../../test-util';
import * as localStorageStories from '../../local-storage/stories';
import {
	backendKey,
	load,
	oldCopyDays,
	pendingWrites,
	resetForTests,
	saveMiddleware,
	setErrorHandler,
	storiesBackend
} from '../stories';

function saveToLocalStorage(stories: Story[]) {
	localStorageStories.doUpdateTransaction(transaction => {
		for (const story of stories) {
			localStorageStories.saveStory(transaction, story);
			story.passages.forEach(passage =>
				localStorageStories.savePassage(transaction, passage)
			);
		}
	});
}

/** Loads again from a fresh start, as when reloading the page. */
async function reload() {
	await pendingWrites();
	resetForTests();
	return load();
}

function byId(stories: Story[]) {
	return [...stories]
		.map(story => ({
			...story,
			passages: [...story.passages].sort((a, b) => a.id.localeCompare(b.id))
		}))
		.sort((a, b) => a.id.localeCompare(b.id));
}

describe('IndexedDB story persistence', () => {
	const originalIndexedDB = (globalThis as any).indexedDB;

	beforeAll(() => {
		if (!(globalThis as any).structuredClone) {
			(globalThis as any).structuredClone = (value: unknown) =>
				deserialize(serialize(value));
		}
	});

	beforeEach(() => {
		resetForTests();
		window.localStorage.clear();
		(globalThis as any).indexedDB = new IDBFactory();
		jest.spyOn(console, 'error').mockReturnValue();
		jest.spyOn(console, 'warn').mockReturnValue();
	});

	afterAll(() => {
		resetForTests();
		(globalThis as any).indexedDB = originalIndexedDB;
	});

	it('starts empty and marks the move to IndexedDB', async () => {
		expect(await load()).toEqual([]);
		expect(storiesBackend()).toBe('indexeddb');
		expect(window.localStorage.getItem(backendKey)).toMatch(/^indexeddb /);
	});

	it('moves stories from local storage and keeps the old copy', async () => {
		const stories = [fakeStory(3), fakeStory(2)];

		saveToLocalStorage(stories);

		expect(byId(await load())).toEqual(byId(stories));
		expect(window.localStorage.getItem('twine-stories')).not.toBeNull();

		// Changes now go to IndexedDB only.

		window.localStorage.removeItem('twine-stories');
		expect(byId(await reload())).toEqual(byId(stories));
	});

	it(`removes the old copy after ${oldCopyDays} days`, async () => {
		saveToLocalStorage([fakeStory(1)]);
		await load();
		window.localStorage.setItem(
			backendKey,
			`indexeddb ${new Date(
				Date.now() - (oldCopyDays + 1) * 24 * 60 * 60 * 1000
			).toISOString()}`
		);
		await reload();
		expect(window.localStorage.getItem('twine-stories')).toBeNull();
		expect(
			Object.keys(window.localStorage).filter(key =>
				key.startsWith('twine-passages')
			)
		).toEqual([]);
	});

	it('saves new, changed and deleted stories and passages', async () => {
		const first = fakeStory(2);
		const second = fakeStory(2);

		await load();
		saveMiddleware([first, second], {type: 'createStory', props: first});

		const edited: Story = {
			...first,
			name: 'Nuevo nombre',
			passages: [
				{...first.passages[0], text: 'Texto nuevo'},
				// Removing first.passages[1].
				...[]
			]
		};

		saveMiddleware([edited, second], {
			type: 'updateStory',
			storyId: first.id,
			props: {}
		});
		expect(byId(await reload())).toEqual(byId([edited, second]));

		saveMiddleware([edited], {type: 'deleteStory', storyId: second.id});
		expect(byId(await reload())).toEqual(byId([edited]));
	});

	it("doesn't write selection changes", async () => {
		const story = fakeStory(2);

		saveToLocalStorage([story]);
		await load();

		const selected: Story = {
			...story,
			passages: story.passages.map(passage => ({
				...passage,
				selected: !passage.selected
			}))
		};

		saveMiddleware([selected], {
			type: 'updatePassages',
			storyId: story.id,
			passageUpdates: {}
		});
		expect(byId(await reload())).toEqual(byId([story]));
	});

	it("doesn't save inits and repairs", async () => {
		const story = fakeStory(1);

		await load();
		saveMiddleware([story], {type: 'repair'} as any);
		expect(await reload()).toEqual([]);
	});

	it('reports errors when saving', async () => {
		const story = fakeStory(1);
		const handler = jest.fn();

		setErrorHandler(handler);
		await load();
		saveMiddleware([{...story, name: (() => {}) as any}], {
			type: 'createStory',
			props: story
		});
		await pendingWrites();
		expect(handler).toHaveBeenCalledTimes(1);
	});

	it('uses local storage if IndexedDB is not available', async () => {
		const story = fakeStory(1);

		(globalThis as any).indexedDB = undefined;
		saveToLocalStorage([story]);
		expect(await load()).toEqual([story]);
		expect(storiesBackend()).toBe('local-storage');
		expect(window.localStorage.getItem(backendKey)).toBeNull();
	});
});
