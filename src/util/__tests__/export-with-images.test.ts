import {fakePassage, fakeStory} from '../../test-util';
import {
	prepareStoryImagesForExport,
	sourcesBlockEnd,
	sourcesBlockStart,
	upsertSourcesBlock
} from '../export-with-images';
import {inlineStoryImages, imagePassageTag} from '../story-images';

// "abc" in base64.
const pngDataUri = 'data:image/png;base64,YWJj';

function storyWithImages() {
	const story = fakeStory(0);

	story.storyFormat = 'Harlowe';
	story.passages = [
		fakePassage({
			name: 'Inicio',
			story: story.id,
			text: 'Hola <img src="img/foto.png" alt="foto"> y <img src="https://example.com/fotos/castillo%20viejo.jpg">'
		}),
		fakePassage({
			name: 'img/foto.png',
			story: story.id,
			tags: [imagePassageTag],
			text: pngDataUri
		})
	];

	return story;
}

describe('prepareStoryImagesForExport', () => {
	it('writes embedded and downloaded images to img/ and rewrites sources', async () => {
		const fetcher = jest.fn(async () => ({
			bytes: new Uint8Array([1, 2, 3]),
			mimeType: 'image/jpeg'
		}));
		const result = await prepareStoryImagesForExport(
			storyWithImages(),
			fetcher,
			new Date(2026, 10, 26)
		);

		expect(fetcher).toHaveBeenCalledWith(
			'https://example.com/fotos/castillo%20viejo.jpg'
		);
		expect(result.files.map(f => f.path)).toEqual([
			'img/foto.png',
			'img/castillo-viejo.jpg'
		]);
		expect(Array.from(result.files[0].bytes)).toEqual([97, 98, 99]);

		const inicio = result.story.passages.find(p => p.name === 'Inicio')!;

		expect(inicio.text).toBe(
			'Hola <img src="img/foto.png" alt="foto"> y <img src="img/castillo-viejo.jpg">'
		);

		// Image passages aren't needed in the export anymore.

		expect(result.story.passages.some(p => p.name === 'img/foto.png')).toBe(
			false
		);

		// A Fuentes passage records the origin.

		const fuentes = result.story.passages.find(p => p.name === 'Fuentes')!;

		expect(fuentes.text).toContain(sourcesBlockStart);
		expect(fuentes.text).toContain(
			'https://example.com/fotos/castillo%20viejo.jpg'
		);
		expect(fuentes.text).toContain('`img/castillo-viejo.jpg`');
		expect(fuentes.text).toContain('26/11/2026');
		expect(result.sourcesPassageText).toBe(fuentes.text);
	});

	it('keeps remote URLs that fail to download and reports them', async () => {
		const result = await prepareStoryImagesForExport(storyWithImages(), () =>
			Promise.reject(new Error('CORS'))
		);
		const inicio = result.story.passages.find(p => p.name === 'Inicio')!;

		expect(inicio.text).toContain('https://example.com/fotos/castillo%20viejo.jpg');
		expect(result.sources).toContainEqual(
			expect.objectContaining({kind: 'failed', error: 'CORS'})
		);
	});

	it('preserves text the author wrote in Fuentes', async () => {
		const story = storyWithImages();

		story.passages.push(
			fakePassage({
				name: 'Fuentes',
				story: story.id,
				text: `Música de Fulano.\n\n${sourcesBlockStart}\nCONTENIDO_ANTIGUO\n${sourcesBlockEnd}\n\nGracias.`
			})
		);

		const result = await prepareStoryImagesForExport(story, () =>
			Promise.reject(new Error('x'))
		);

		expect(result.sourcesPassageText).toMatch(/^Música de Fulano\./);
		expect(result.sourcesPassageText).toMatch(/Gracias\.$/);
		expect(result.sourcesPassageText).not.toContain("CONTENIDO_ANTIGUO");
	});

	it('does nothing for stories without images', async () => {
		const story = fakeStory(1);
		const result = await prepareStoryImagesForExport(story, jest.fn());

		expect(result.files).toEqual([]);
		expect(result.sourcesPassageText).toBeUndefined();
	});
});

describe('upsertSourcesBlock', () => {
	it('appends to existing text without a block', () =>
		expect(upsertSourcesBlock('Créditos', 'BLOQUE')).toBe('Créditos\n\nBLOQUE'));
});

describe('inlineStoryImages', () => {
	it('replaces embedded image references with data URIs', () => {
		const result = inlineStoryImages(storyWithImages());

		expect(result.passages).toHaveLength(1);
		expect(result.passages[0].text).toContain(`src="${pngDataUri}"`);
		expect(result.passages[0].text).toContain('https://example.com');
	});

	it('inlines embedded images used in the stylesheet', () => {
		const story = storyWithImages();

		story.stylesheet = 'html { background-image: url("img/foto.png"); }';
		expect(inlineStoryImages(story).stylesheet).toBe(
			`html { background-image: url("${pngDataUri}"); }`
		);
	});

	it('keeps image passages for SugarCube', () => {
		const story = storyWithImages();

		story.storyFormat = 'SugarCube';
		expect(inlineStoryImages(story).passages).toHaveLength(2);
	});
});
