/*
Helpers for images embedded in a story. Images added from the user's computer
are stored as passages tagged `Twine.image` (a convention also understood by
SugarCube), named like `img/castle.png`, whose text is a data URI. Passage text
refers to them with a relative path, e.g. <img src="img/castle.png">, which is
exactly where the file ends up when the story is exported with images.
*/

import {Passage, Story} from '../store/stories';
import {replaceImageSources} from './visual-markup';

export const imagePassageTag = 'Twine.image';
export const imageFolder = 'img/';
export const sourcesPassageName = 'Fuentes';

export function isImagePassage(passage: Pick<Passage, 'tags'>) {
	return passage.tags.includes(imagePassageTag);
}

export function imagePassages(story: Story) {
	return story.passages.filter(isImagePassage);
}

/**
 * Returns the image passage a source refers to, if any.
 */
export function imagePassageForSrc(story: Story, src: string) {
	return story.passages.find(p => isImagePassage(p) && p.name === src);
}

/**
 * Resolves a source to something that can be displayed in the app: embedded
 * images become their data URI, everything else is returned as-is.
 */
export function displayableImageSrc(story: Story, src: string) {
	return imagePassageForSrc(story, src)?.text ?? src;
}

export function isRemoteUrl(src: string) {
	return /^https?:\/\//i.test(src.trim());
}

/**
 * Turns an arbitrary file name into one that's safe for a web folder.
 */
export function safeFileName(name: string) {
	const cleaned = name
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^\w.-]+/g, '-')
		.replace(/-+/g, '-')
		.replace(/^[-.]+|[-.]+$/g, '')
		.toLowerCase();

	return cleaned || 'imagen';
}

/**
 * Makes a file name unique among existing ones, by adding -1, -2... before the
 * extension.
 */
export function uniqueFileName(name: string, existing: Iterable<string>) {
	const taken = new Set(Array.from(existing, n => n.toLowerCase()));

	if (!taken.has(name.toLowerCase())) {
		return name;
	}

	const dot = name.lastIndexOf('.');
	const base = dot > 0 ? name.substring(0, dot) : name;
	const extension = dot > 0 ? name.substring(dot) : '';
	let suffix = 1;

	while (taken.has(`${base}-${suffix}${extension}`.toLowerCase())) {
		suffix++;
	}

	return `${base}-${suffix}${extension}`;
}

const extensionsForMime: Record<string, string> = {
	'image/apng': '.apng',
	'image/avif': '.avif',
	'image/bmp': '.bmp',
	'image/gif': '.gif',
	'image/jpeg': '.jpg',
	'image/png': '.png',
	'image/svg+xml': '.svg',
	'image/webp': '.webp',
	'image/x-icon': '.ico'
};

export function extensionForMimeType(mimeType: string) {
	return extensionsForMime[mimeType.split(';')[0].trim().toLowerCase()];
}

/**
 * Chooses a file name for an image downloaded from a URL.
 */
export function fileNameForUrl(url: string, mimeType?: string) {
	let name = 'imagen';

	try {
		const path = new URL(url).pathname;
		const last = decodeURIComponent(path.split('/').pop() ?? '');

		if (last) {
			name = last;
		}
	} catch {
		// Use the default name.
	}

	name = safeFileName(name);

	const knownExtension = mimeType && extensionForMimeType(mimeType);

	if (!/\.[a-z0-9]{2,5}$/i.test(name) && knownExtension) {
		name += knownExtension;
	} else if (!/\.[a-z0-9]{2,5}$/i.test(name)) {
		name += '.jpg';
	}

	return name;
}

/**
 * Decodes a data URI into bytes and its MIME type.
 */
export function dataUriToBytes(dataUri: string) {
	const match = /^data:([^;,]*)((?:;[^;,]*)*?)(;base64)?,(.*)$/s.exec(
		dataUri.trim()
	);

	if (!match) {
		throw new Error('Not a data URI');
	}

	const mimeType = match[1] || 'application/octet-stream';
	let bytes: Uint8Array;

	if (match[3]) {
		const binary = atob(match[4]);

		bytes = new Uint8Array(binary.length);

		for (let i = 0; i < binary.length; i++) {
			bytes[i] = binary.charCodeAt(i);
		}
	} else {
		bytes = new TextEncoder().encode(decodeURIComponent(match[4]));
	}

	return {bytes, mimeType};
}

/**
 * Reads a File as a data URI.
 */
export function fileToDataUri(file: Blob): Promise<string> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader();

		reader.addEventListener('load', () => resolve(reader.result as string));
		reader.addEventListener('error', () => reject(reader.error));
		reader.readAsDataURL(file);
	});
}

/**
 * Returns a copy of a story where references to embedded images are replaced
 * with their data URIs, so that the published HTML file is self-contained.
 * Image passages themselves are removed unless the format is SugarCube, which
 * can use them directly with its [img[...]] markup.
 */
export function inlineStoryImages(story: Story): Story {
	const images = imagePassages(story);

	if (images.length === 0) {
		return story;
	}

	const byName = new Map(images.map(p => [p.name, p.text]));
	const keepImagePassages = story.storyFormat.toLowerCase().includes('sugarcube');

	return {
		...story,
		// Template backgrounds refer to embedded images with url("img/...").
		stylesheet: story.stylesheet.replace(
			/url\(\s*(["']?)([^"')]+)\1\s*\)/g,
			(match, quote, src) =>
				byName.has(src) ? `url("${byName.get(src)}")` : match
		),
		passages: story.passages
			.filter(p => keepImagePassages || !isImagePassage(p))
			.map(p =>
				isImagePassage(p)
					? p
					: {...p, text: replaceImageSources(p.text, src => byName.get(src))}
			)
	};
}
