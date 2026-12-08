/*
Reads an EPUB file: metadata, the documents of the reading order (spine) and
the images it contains. Based on the parser of ePub2Twine
(https://github.com/LVDLM/ePub2Twine), which is MIT licensed.
*/

import JSZip from 'jszip';

export interface EpubDocument {
	/** Path inside the ZIP, e.g. OEBPS/text/ch01.xhtml. */
	path: string;
	/** Last part of the path, e.g. ch01.xhtml. */
	fileName: string;
	doc: Document;
}

export interface EpubBook {
	title: string;
	author: string;
	language?: string;
	documents: EpubDocument[];
	/** Media types of every image in the manifest, by ZIP path. */
	imageTypes: Map<string, string>;
	/** Reads an image as base64, or undefined if it isn't in the file. */
	readImage(path: string): Promise<string | undefined>;
}

export function dirName(path: string) {
	return path.substring(0, path.lastIndexOf('/') + 1);
}

/**
 * Resolves a link or image reference relative to the folder of a document.
 * The fragment (#...) is dropped; an empty string means "this document".
 */
export function resolvePath(baseDir: string, href: string) {
	let decoded = href.split('#')[0].split('?')[0];

	try {
		decoded = decodeURIComponent(decoded);
	} catch {
		// Keep it as it is.
	}

	if (!decoded) {
		return '';
	}

	const parts = decoded.startsWith('/')
		? []
		: baseDir.split('/').filter(Boolean);

	for (const segment of decoded.split('/')) {
		if (segment === '' || segment === '.') {
			continue;
		}

		if (segment === '..') {
			parts.pop();
		} else {
			parts.push(segment);
		}
	}

	return parts.join('/');
}

/**
 * Parses XHTML strictly when possible, so that self-closing tags like
 * <a id="x"/> don't swallow the text after them, and falls back to the more
 * forgiving HTML parser for broken files.
 */
export function parseXhtml(source: string): Document {
	const parser = new DOMParser();
	const strict = parser.parseFromString(source, 'application/xhtml+xml');

	if (
		strict.getElementsByTagName('parsererror').length === 0 &&
		strict.getElementsByTagNameNS('*', 'body').length > 0
	) {
		return strict;
	}

	return parser.parseFromString(source, 'text/html');
}

export function documentBody(doc: Document): Element {
	return doc.getElementsByTagNameNS('*', 'body')[0] ?? doc.documentElement;
}

function firstText(doc: Document, localName: string) {
	return doc.getElementsByTagNameNS('*', localName)[0]?.textContent?.trim();
}

export async function readEpub(
	data: ArrayBuffer | Uint8Array
): Promise<EpubBook> {
	let zip: JSZip;

	try {
		zip = await JSZip.loadAsync(data);
	} catch {
		throw new Error('El archivo no es un EPUB válido o está dañado.');
	}

	const containerSource = await zip
		.file('META-INF/container.xml')
		?.async('text');

	if (!containerSource) {
		throw new Error('No se ha encontrado META-INF/container.xml. ¿Es un EPUB?');
	}

	const container = new DOMParser().parseFromString(
		containerSource,
		'text/xml'
	);
	const opfPath = container
		.getElementsByTagNameNS('*', 'rootfile')[0]
		?.getAttribute('full-path');

	if (!opfPath) {
		throw new Error('No se ha encontrado el archivo OPF del EPUB.');
	}

	const opfSource = await zip.file(opfPath)?.async('text');

	if (!opfSource) {
		throw new Error(`No se ha podido leer ${opfPath}.`);
	}

	const opf = new DOMParser().parseFromString(opfSource, 'text/xml');
	const opfDir = dirName(opfPath);
	const manifest = new Map<
		string,
		{path: string; mediaType: string; properties: string}
	>();
	const imageTypes = new Map<string, string>();

	for (const item of Array.from(opf.getElementsByTagNameNS('*', 'item'))) {
		const id = item.getAttribute('id');
		const href = item.getAttribute('href');
		const mediaType = item.getAttribute('media-type') ?? '';

		if (id && href) {
			const path = resolvePath(opfDir, href);

			manifest.set(id, {
				path,
				mediaType,
				properties: item.getAttribute('properties') ?? ''
			});

			if (mediaType.startsWith('image/')) {
				imageTypes.set(path, mediaType);
			}
		}
	}

	const documents: EpubDocument[] = [];

	for (const itemref of Array.from(
		opf.getElementsByTagNameNS('*', 'itemref')
	)) {
		const entry = manifest.get(itemref.getAttribute('idref') ?? '');

		if (!entry) {
			continue;
		}

		// The navigation document (table of contents) outside the reading
		// order isn't part of the book: its list of links would end up in
		// the first passage.

		if (
			itemref.getAttribute('linear') === 'no' &&
			/\bnav\b/.test(entry.properties)
		) {
			continue;
		}

		const source = await zip.file(entry.path)?.async('text');

		if (source) {
			documents.push({
				path: entry.path,
				fileName: entry.path.split('/').pop() ?? entry.path,
				doc: parseXhtml(source)
			});
		}
	}

	if (documents.length === 0) {
		throw new Error('El EPUB no contiene ningún documento de texto legible.');
	}

	return {
		title: firstText(opf, 'title') || 'Libro importado',
		author: firstText(opf, 'creator') || '',
		language: firstText(opf, 'language'),
		documents,
		imageTypes,
		readImage: async path => zip.file(path)?.async('base64')
	};
}
