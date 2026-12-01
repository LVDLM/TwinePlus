import {storiesBackend} from '../store/persistence/indexed-db/stories';

/*
Makes images smaller so that stories with many of them fit in the browser's
local storage, which usually allows only about 5 MB per site. Images are
scaled down to fit a maximum size and JPEGs are compressed again. PNGs stay
PNGs (they may be transparent, and their file name says .png) and are only
scaled down. If the result isn't smaller, the original is kept.
*/

export interface ShrinkImageOptions {
	/** Longest side in pixels. */
	maxSize: number;
	/** JPEG quality, from 0 to 1. */
	quality: number;
}

export const defaultShrinkOptions: ShrinkImageOptions = {
	maxSize: 1000,
	quality: 0.72
};

function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();

		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error('The image could not be read'));
		image.src = src;
	});
}

/**
 * Returns a smaller version of an image given as a data URI, or the same data
 * URI if it can't be made smaller (or isn't a JPEG or PNG).
 */
export async function shrinkImage(
	dataUri: string,
	options: ShrinkImageOptions = defaultShrinkOptions
): Promise<string> {
	const mimeType = /^data:([^;,]+)/.exec(dataUri)?.[1];

	if (mimeType !== 'image/jpeg' && mimeType !== 'image/png') {
		return dataUri;
	}

	try {
		const image = await loadImage(dataUri);
		const scale = Math.min(
			1,
			options.maxSize / Math.max(image.naturalWidth, image.naturalHeight)
		);

		if (mimeType === 'image/png' && scale === 1) {
			return dataUri;
		}

		const canvas = document.createElement('canvas');

		canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
		canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

		const context = canvas.getContext('2d');

		if (!context) {
			return dataUri;
		}

		context.imageSmoothingQuality = 'high';
		context.drawImage(image, 0, 0, canvas.width, canvas.height);

		const result = canvas.toDataURL(mimeType, options.quality);

		return result.startsWith(`data:${mimeType}`) &&
			result.length < dataUri.length
			? result
			: dataUri;
	} catch {
		return dataUri;
	}
}

/**
 * Approximate free space in local storage, in characters. Browsers don't say
 * how much there is, so this assumes the usual limit of about 5 million
 * characters per site.
 */
export function localStorageFreeSpace(limit = 5 * 1024 * 1024) {
	let used = 0;

	try {
		for (let index = 0; index < window.localStorage.length; index++) {
			const key = window.localStorage.key(index) ?? '';

			used += key.length + (window.localStorage.getItem(key)?.length ?? 0);
		}
	} catch {
		return undefined;
	}

	return Math.max(0, limit - used);
}

/**
 * Approximate free space for stories, in characters. With IndexedDB the
 * browser reports its quota; text may take up to two bytes per character, so
 * half the free space is offered to be safe. Returns undefined if unknown.
 */
export async function freeStorageSpace() {
	if (storiesBackend() === 'local-storage') {
		return localStorageFreeSpace();
	}

	try {
		const {quota, usage} = await navigator.storage.estimate();

		return quota === undefined
			? undefined
			: Math.max(0, (quota - (usage ?? 0)) / 2);
	} catch {
		return undefined;
	}
}
