// Low-level access to the IndexedDB database that holds stories in the browser
// version. IndexedDB allows far more space than local storage (usually
// hundreds of megabytes or more, instead of about 5 MB), which matters for
// stories with images.

import {Passage, Story} from '../../stories/stories.types';

export const databaseName = 'twine';
const databaseVersion = 1;

/** A story as stored: without its passages, which are stored separately. */
export type StoryRecord = Omit<Story, 'passages'>;

export interface WriteBatch {
	/** Stories to save, by ID; null deletes the story. */
	stories: Map<string, StoryRecord | null>;
	/** Passages to save, by ID; null deletes the passage. */
	passages: Map<string, Passage | null>;
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		transaction.oncomplete = () => resolve();
		transaction.onerror = () => reject(transaction.error);
		transaction.onabort = () =>
			reject(transaction.error ?? new Error('The save was cancelled'));
	});
}

export function openDatabase(): Promise<IDBDatabase> {
	if (typeof indexedDB === 'undefined') {
		return Promise.reject(new Error('IndexedDB is not available'));
	}

	return new Promise((resolve, reject) => {
		const request = indexedDB.open(databaseName, databaseVersion);

		request.onupgradeneeded = () => {
			const db = request.result;

			if (!db.objectStoreNames.contains('stories')) {
				db.createObjectStore('stories', {keyPath: 'id'});
			}

			if (!db.objectStoreNames.contains('passages')) {
				db.createObjectStore('passages', {keyPath: 'id'}).createIndex(
					'story',
					'story'
				);
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
		request.onblocked = () =>
			reject(new Error('Close other Twine tabs and reload this one'));
	});
}

export async function readAll(db: IDBDatabase) {
	const transaction = db.transaction(['stories', 'passages'], 'readonly');
	const [stories, passages] = await Promise.all([
		promisify(transaction.objectStore('stories').getAll()),
		promisify(transaction.objectStore('passages').getAll())
	]);

	return {
		stories: stories as StoryRecord[],
		passages: passages as Passage[]
	};
}

/**
 * Writes a batch in a single transaction: either everything is saved or
 * nothing is.
 */
export async function writeBatch(db: IDBDatabase, batch: WriteBatch) {
	const transaction = db.transaction(['stories', 'passages'], 'readwrite');
	const done = transactionDone(transaction);
	const stories = transaction.objectStore('stories');
	const passages = transaction.objectStore('passages');

	batch.stories.forEach((story, id) =>
		story ? stories.put(story) : stories.delete(id)
	);
	batch.passages.forEach((passage, id) =>
		passage ? passages.put(passage) : passages.delete(id)
	);

	await done;
}

export async function clearAll(db: IDBDatabase) {
	const transaction = db.transaction(['stories', 'passages'], 'readwrite');
	const done = transactionDone(transaction);

	transaction.objectStore('stories').clear();
	transaction.objectStore('passages').clear();
	await done;
}
