/*
Prepares a story to be published as a ZIP file with its images in an img/
folder:

- Images embedded in the story (passages tagged Twine.image) are written as
  files.
- Images linked by URL are downloaded, saved as files, and the passage text is
  changed (in the exported copy only) to point to the local file.
- Images included directly as data URIs are written as files too.
- A passage named "Fuentes" gets an automatically generated block listing where
  each image came from. Anything the author wrote outside that block is kept.
*/

import JSZip from 'jszip';
import {Passage, Story} from '../store/stories';
import {
	dataUriToBytes,
	extensionForMimeType,
	fileNameForUrl,
	imageFolder,
	isImagePassage,
	isRemoteUrl,
	sourcesPassageName,
	uniqueFileName
} from './story-images';
import {
	dialectForFormat,
	findImageReferences,
	MarkupDialect,
	replaceImageSources
} from './visual-markup';

export interface FetchedImage {
	bytes: Uint8Array;
	mimeType: string;
}

export type ImageFetcher = (url: string) => Promise<FetchedImage>;

export interface ImageSourceRecord {
	/** Path inside the export, e.g. img/castle.jpg. */
	file?: string;
	kind: 'downloaded' | 'embedded' | 'inline' | 'failed';
	url?: string;
	error?: string;
}

export interface ImageExportResult {
	/** Copy of the story ready to publish. */
	story: Story;
	files: {path: string; bytes: Uint8Array}[];
	sources: ImageSourceRecord[];
	/**
	 * New text for the "Fuentes" passage, or undefined if the story has no
	 * images and the passage doesn't need to change.
	 */
	sourcesPassageText?: string;
}

export const sourcesBlockStart =
	'<!-- fuentes-imagenes: inicio (se genera al exportar con imágenes; no edites entre estas marcas) -->';
export const sourcesBlockEnd = '<!-- fuentes-imagenes: fin -->';

function verbatim(text: string, dialect: MarkupDialect) {
	switch (dialect) {
		case 'harlowe':
			return text.includes('`') ? `\`\`${text}\`\`` : `\`${text}\``;
		case 'sugarcube':
			return `"""${text}"""`;
		default:
			return `\`${text}\``;
	}
}

function escapeHtml(text: string) {
	return text
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

function urlLink(url: string, dialect: MarkupDialect) {
	return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${verbatim(
		url,
		dialect
	)}</a>`;
}

/**
 * Creates the automatic block of text listing image sources.
 */
export function sourcesBlock(
	sources: ImageSourceRecord[],
	dialect: MarkupDialect,
	date: Date
) {
	const dateText = date.toLocaleDateString('es-ES');
	const bold = dialect === 'markdown' ? '**' : "''";
	const lines = sources.map(source => {
		const file = source.file ? verbatim(source.file, dialect) : '';

		switch (source.kind) {
			case 'downloaded':
				return `* ${file}: descargada de ${urlLink(
					source.url!,
					dialect
				)} el ${dateText}`;
			case 'embedded':
				return `* ${file}: imagen añadida desde un archivo local`;
			case 'inline':
				return `* ${file}: imagen incrustada en el texto del pasaje`;
			case 'failed':
				return `* ${urlLink(
					source.url!,
					dialect
				)}: no se pudo descargar (${verbatim(
					source.error ?? '?',
					dialect
				)}); se mantiene el enlace remoto`;
		}

		return '';
	});

	return [
		sourcesBlockStart,
		`${bold}Fuentes de las imágenes${bold}`,
		'',
		...lines,
		sourcesBlockEnd
	].join('\n');
}

/**
 * Puts the automatic block into existing passage text, replacing an older
 * block if present and keeping everything else.
 */
export function upsertSourcesBlock(existing: string, block: string) {
	const start = existing.indexOf(sourcesBlockStart);
	const end = existing.indexOf(sourcesBlockEnd);

	if (start !== -1 && end !== -1 && end > start) {
		return (
			existing.substring(0, start) +
			block +
			existing.substring(end + sourcesBlockEnd.length)
		);
	}

	if (existing.trim() === '') {
		return block;
	}

	return `${existing.replace(/\s+$/, '')}\n\n${block}`;
}

/**
 * Fetches an image in the browser. This will fail if the server doesn't
 * allow cross-origin requests.
 */
export const browserImageFetcher: ImageFetcher = async url => {
	const response = await fetch(url, {mode: 'cors'});

	if (!response.ok) {
		throw new Error(`HTTP ${response.status}`);
	}

	const blob = await response.blob();

	if (blob.type && !blob.type.startsWith('image/')) {
		throw new Error(`No es una imagen (${blob.type})`);
	}

	return {bytes: new Uint8Array(await blob.arrayBuffer()), mimeType: blob.type};
};

export async function prepareStoryImagesForExport(
	story: Story,
	fetcher: ImageFetcher,
	date = new Date()
): Promise<ImageExportResult> {
	const dialect = dialectForFormat(story.storyFormat);
	const files: ImageExportResult['files'] = [];
	const sources: ImageSourceRecord[] = [];
	const usedNames = new Set<string>();
	const srcMap = new Map<string, string>();

	// Embedded images.

	for (const passage of story.passages.filter(isImagePassage)) {
		try {
			const {bytes, mimeType} = dataUriToBytes(passage.text);
			let fileName = passage.name.startsWith(imageFolder)
				? passage.name.substring(imageFolder.length)
				: passage.name;

			if (!/\.[a-z0-9]{2,5}$/i.test(fileName)) {
				fileName += extensionForMimeType(mimeType) ?? '';
			}

			fileName = uniqueFileName(fileName, usedNames);
			usedNames.add(fileName);
			files.push({path: imageFolder + fileName, bytes});
			srcMap.set(passage.name, imageFolder + fileName);
			sources.push({file: imageFolder + fileName, kind: 'embedded'});
		} catch {
			// A broken image passage; skip it.
		}
	}

	// Images referenced by URL or data URI in passage text.

	const otherPassages = story.passages.filter(p => !isImagePassage(p));
	const referenced = new Set<string>();

	for (const passage of otherPassages) {
		findImageReferences(passage.text).forEach(ref => referenced.add(ref.src));
	}

	let inlineCount = 0;

	for (const src of referenced) {
		if (srcMap.has(src)) {
			continue;
		}

		if (isRemoteUrl(src)) {
			try {
				const {bytes, mimeType} = await fetcher(src);
				const fileName = uniqueFileName(fileNameForUrl(src, mimeType), usedNames);

				usedNames.add(fileName);
				files.push({path: imageFolder + fileName, bytes});
				srcMap.set(src, imageFolder + fileName);
				sources.push({file: imageFolder + fileName, kind: 'downloaded', url: src});
			} catch (error) {
				sources.push({
					kind: 'failed',
					url: src,
					error: (error as Error).message || String(error)
				});
			}
		} else if (src.startsWith('data:')) {
			try {
				const {bytes, mimeType} = dataUriToBytes(src);
				const fileName = uniqueFileName(
					`imagen-${++inlineCount}${extensionForMimeType(mimeType) ?? ''}`,
					usedNames
				);

				usedNames.add(fileName);
				files.push({path: imageFolder + fileName, bytes});
				srcMap.set(src, imageFolder + fileName);
				sources.push({file: imageFolder + fileName, kind: 'inline'});
			} catch {
				// Leave it as is.
			}
		}
	}

	// Build the exported copy.

	let passages: Passage[] = otherPassages.map(p => ({
		...p,
		text: replaceImageSources(p.text, src => srcMap.get(src))
	}));
	let sourcesPassageText: string | undefined;

	if (sources.length > 0) {
		const existing = story.passages.find(p => p.name === sourcesPassageName);

		sourcesPassageText = upsertSourcesBlock(
			existing?.text ?? '',
			sourcesBlock(sources, dialect, date)
		);

		if (existing) {
			passages = passages.map(p =>
				p.id === existing.id ? {...p, text: sourcesPassageText!} : p
			);
		} else {
			passages.push({
				height: 100,
				highlighted: false,
				id: `${story.id}-fuentes`,
				left: 0,
				name: sourcesPassageName,
				selected: false,
				story: story.id,
				tags: [],
				text: sourcesPassageText,
				top: 0,
				width: 100
			});
		}
	}

	return {
		files,
		sources,
		sourcesPassageText,
		story: {...story, passages}
	};
}

/**
 * Creates a ZIP file with the published HTML as index.html and images in img/.
 */
export async function createExportZip(
	html: string,
	files: ImageExportResult['files']
) {
	const zip = new JSZip();

	zip.file('index.html', html);

	for (const file of files) {
		zip.file(file.path, file.bytes, {binary: true});
	}

	return zip.generateAsync({type: 'blob', mimeType: 'application/zip'});
}
