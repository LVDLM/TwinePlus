// Saves stories in IndexedDB in the browser version, with local storage as a
// fallback when IndexedDB isn't available (e.g. some private windows).
//
// Unlike local storage, IndexedDB is asynchronous. Instead of handling every
// action separately, the middleware compares the new state with the last one
// it saw: the reducer creates new objects only for what changed, so comparing
// references is cheap. Changes are queued and written in batches, one
// transaction at a time.

import {passageDefaults, storyDefaults} from '../../stories/defaults';
import {
	Passage,
	StoriesAction,
	StoriesState,
	Story
} from '../../stories/stories.types';
import * as localStorageStories from '../local-storage/stories';
import {
	clearAll,
	openDatabase,
	readAll,
	StoryRecord,
	WriteBatch,
	writeBatch
} from './database';

export type StoriesBackend = 'indexeddb' | 'local-storage';

/**
 * Local storage key that records the move of stories to IndexedDB, with its
 * date, e.g. "indexeddb 2026-12-01T10:00:00.000Z". It mustn't start with
 * "twine-stories-", which is the prefix of stories in local storage.
 */
export const backendKey = 'twine-storage-backend';

/**
 * Days to keep the copy of stories in local storage after moving them to
 * IndexedDB, in case something goes wrong.
 */
export const oldCopyDays = 30;

let backend: StoriesBackend = 'local-storage';
let database: IDBDatabase | undefined;
let lastState: StoriesState = [];
let pending: WriteBatch = {stories: new Map(), passages: new Map()};
let flushing: Promise<void> | undefined;
let errorHandler: (error: Error) => void = error =>
	console.error('Could not save stories', error);

export function storiesBackend() {
	return backend;
}

export function setErrorHandler(handler: (error: Error) => void) {
	errorHandler = handler;
}

/** Whether there are changes not yet written. */
export function hasPendingWrites() {
	return flushing !== undefined;
}

/** Resolves when every queued change has been written. */
export async function pendingWrites() {
	while (flushing) {
		await flushing;
	}
}

function storyRecord(story: Story): StoryRecord {
	// eslint-disable-next-line @typescript-eslint/no-unused-vars
	const {passages, ...record} = story;

	return record;
}

function storiesFromRecords(records: StoryRecord[], passages: Passage[]) {
	const stories = new Map<string, Story>();

	for (const record of records) {
		stories.set(record.id, {
			...storyDefaults(),
			...record,
			lastUpdate:
				record.lastUpdate instanceof Date
					? record.lastUpdate
					: new Date(record.lastUpdate ?? Date.now()),
			passages: []
		});
	}

	for (const passage of passages) {
		const story = stories.get(passage.story);

		if (!story) {
			console.warn(`Passage ${passage.id} has no story, skipping`);
			continue;
		}

		story.passages.push({
			...passageDefaults(),
			...passage,
			tags: passage.tags ? passage.tags.filter(tag => tag.trim() !== '') : []
		});
	}

	return Array.from(stories.values());
}

/** A summary used to check that a copy is complete. */
function fingerprint(stories: Story[]) {
	let passages = 0;
	let characters = 0;

	for (const story of stories) {
		characters +=
			story.name.length + story.script.length + story.stylesheet.length;

		for (const passage of story.passages) {
			passages++;
			characters += passage.name.length + passage.text.length;
		}
	}

	return `${stories.length}/${passages}/${characters}`;
}

function batchForStories(stories: Story[]): WriteBatch {
	const batch: WriteBatch = {stories: new Map(), passages: new Map()};

	for (const story of stories) {
		batch.stories.set(story.id, storyRecord(story));

		for (const passage of story.passages) {
			batch.passages.set(passage.id, passage);
		}
	}

	return batch;
}

/**
 * Copies stories from local storage to IndexedDB the first time, and checks
 * that the copy is complete before using it. The copy in local storage is
 * kept for a while and then removed.
 */
async function migrateFromLocalStorage(db: IDBDatabase) {
	const marker = window.localStorage.getItem(backendKey);

	if (marker) {
		const movedAt = Date.parse(marker.split(' ')[1] ?? '');

		if (
			!isNaN(movedAt) &&
			Date.now() - movedAt > oldCopyDays * 24 * 60 * 60 * 1000 &&
			window.localStorage.getItem('twine-stories') !== null
		) {
			removeLocalStorageStories();
		}

		return;
	}

	const oldStories = await localStorageStories.load();

	if (oldStories.length > 0) {
		await clearAll(db);
		await writeBatch(db, batchForStories(oldStories));

		const copy = await readAll(db);
		const copied = storiesFromRecords(copy.stories, copy.passages);

		if (fingerprint(copied) !== fingerprint(oldStories)) {
			await clearAll(db);
			throw new Error(
				`The copy of stories in IndexedDB is incomplete (${fingerprint(
					copied
				)} instead of ${fingerprint(oldStories)})`
			);
		}
	}

	window.localStorage.setItem(
		backendKey,
		`indexeddb ${new Date().toISOString()}`
	);
}

/** Removes the old copy of stories from local storage. */
export function removeLocalStorageStories() {
	const keys: string[] = [];

	for (let index = 0; index < window.localStorage.length; index++) {
		const key = window.localStorage.key(index);

		if (
			key === 'twine-stories' ||
			key === 'twine-passages' ||
			key?.startsWith('twine-stories-') ||
			key?.startsWith('twine-passages-')
		) {
			keys.push(key);
		}
	}

	keys.forEach(key => window.localStorage.removeItem(key));
}

/**
 * Asks for confirmation if the page is closed while changes are being
 * written, which takes a moment for large stories.
 */
function warnAboutPendingWrites(event: BeforeUnloadEvent) {
	if (hasPendingWrites()) {
		event.preventDefault();
		event.returnValue = '';
	}
}

export async function load(): Promise<Story[]> {
	try {
		const db = await openDatabase();

		await migrateFromLocalStorage(db);

		const {stories, passages} = await readAll(db);

		database = db;
		backend = 'indexeddb';
		window.addEventListener('beforeunload', warnAboutPendingWrites);
		lastState = storiesFromRecords(stories, passages);
		return lastState;
	} catch (error) {
		console.error(
			'Could not use IndexedDB for stories, using local storage instead',
			error
		);
		backend = 'local-storage';
		return localStorageStories.load();
	}
}

function samePassage(a: Passage, b: Passage) {
	const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

	for (const key of keys) {
		if (key === 'highlighted' || key === 'selected') {
			continue;
		}

		const valueA = a[key as keyof Passage];
		const valueB = b[key as keyof Passage];

		if (
			valueA !== valueB &&
			!(
				Array.isArray(valueA) &&
				Array.isArray(valueB) &&
				valueA.length === valueB.length &&
				valueA.every((value, index) => value === valueB[index])
			)
		) {
			return false;
		}
	}

	return true;
}

function sameStory(a: Story, b: Story) {
	const keys = new Set([...Object.keys(a), ...Object.keys(b)]);

	for (const key of keys) {
		if (key === 'passages' || key === 'selected') {
			continue;
		}

		const valueA = a[key as keyof Story];
		const valueB = b[key as keyof Story];

		if (
			valueA !== valueB &&
			!(
				valueA instanceof Date &&
				valueB instanceof Date &&
				+valueA === +valueB
			) &&
			JSON.stringify(valueA) !== JSON.stringify(valueB)
		) {
			return false;
		}
	}

	return true;
}

/** Adds the differences between two states to the pending batch. */
export function queueChanges(previous: StoriesState, next: StoriesState) {
	const previousStories = new Map(previous.map(story => [story.id, story]));
	const nextIds = new Set<string>();

	for (const story of next) {
		nextIds.add(story.id);

		const old = previousStories.get(story.id);

		if (old === story) {
			continue;
		}

		if (!old || !sameStory(old, story)) {
			pending.stories.set(story.id, storyRecord(story));
		}

		if (old?.passages === story.passages) {
			continue;
		}

		const oldPassages = new Map(
			(old?.passages ?? []).map(passage => [passage.id, passage])
		);

		for (const passage of story.passages) {
			const oldPassage = oldPassages.get(passage.id);

			oldPassages.delete(passage.id);

			if (
				oldPassage !== passage &&
				(!oldPassage || !samePassage(oldPassage, passage))
			) {
				pending.passages.set(passage.id, passage);
			}
		}

		oldPassages.forEach((_, id) => pending.passages.set(id, null));
	}

	for (const story of previous) {
		if (!nextIds.has(story.id)) {
			pending.stories.set(story.id, null);
			story.passages.forEach(passage => pending.passages.set(passage.id, null));
		}
	}
}

function flush() {
	if (flushing || !database) {
		return;
	}

	const db = database;

	flushing = (async () => {
		while (pending.stories.size > 0 || pending.passages.size > 0) {
			const batch = pending;

			pending = {stories: new Map(), passages: new Map()};

			try {
				await writeBatch(db, batch);
			} catch (error) {
				// Put back whatever wasn't overwritten by a newer change, so the
				// next change tries again.

				batch.stories.forEach((story, id) => {
					if (!pending.stories.has(id)) {
						pending.stories.set(id, story);
					}
				});
				batch.passages.forEach((passage, id) => {
					if (!pending.passages.has(id)) {
						pending.passages.set(id, passage);
					}
				});
				errorHandler(error as Error);
				break;
			}
		}
	})().finally(() => {
		flushing = undefined;
	});
}

export function saveMiddleware(state: StoriesState, action: StoriesAction) {
	if (backend === 'local-storage') {
		localStorageStories.saveMiddleware(state, action);
		return;
	}

	// Repairs aren't saved on their own, as in local storage, so they don't
	// change the last modified date of stories nobody edited.

	if (action.type !== 'init' && action.type !== 'repair') {
		queueChanges(lastState, state);
		flush();
	}

	lastState = state;
}

/** For tests: forgets the database and the state seen. */
export function resetForTests() {
	window.removeEventListener('beforeunload', warnAboutPendingWrites);
	database?.close();
	database = undefined;
	backend = 'local-storage';
	lastState = [];
	pending = {stories: new Map(), passages: new Map()};
	flushing = undefined;
}
