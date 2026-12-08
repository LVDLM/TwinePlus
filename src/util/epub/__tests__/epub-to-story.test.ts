import JSZip from 'jszip';
import {readEpub} from '../epub-book';
import {
	escapeText,
	joinHyphenatedWords,
	jumpPhrasePattern,
	linkSplitJumps,
	stitchBrokenLines,
	tightenPunctuation
} from '../epub-markup';
import {
	epubToStory,
	longestIncreasingRun,
	pageNameFromFileName,
	removePageNumbers
} from '../epub-to-story';

// "abc" as a tiny fake PNG.
const pngBase64 = 'YWJj';

function xhtml(body: string, title = 'x') {
	return `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>${title}</title></head><body>${body}</body></html>`;
}

async function makeEpub(
	documents: Record<string, string>,
	images: string[] = []
) {
	const zip = new JSZip();
	const names = Object.keys(documents);

	zip.file('mimetype', 'application/epub+zip');
	zip.file(
		'META-INF/container.xml',
		`<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`
	);
	zip.file(
		'OEBPS/content.opf',
		`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>El castillo</dc:title><dc:creator>Ana Autora</dc:creator><dc:language>es</dc:language></metadata><manifest>${names
			.map(
				(n, i) =>
					`<item id="d${i}" href="text/${n}" media-type="application/xhtml+xml"/>`
			)
			.join('')}${images
			.map(
				(n, i) => `<item id="i${i}" href="images/${n}" media-type="image/png"/>`
			)
			.join(
				''
			)}</manifest><spine>${names.map((_, i) => `<itemref idref="d${i}"/>`).join('')}</spine></package>`
	);
	names.forEach(n => zip.file(`OEBPS/text/${n}`, documents[n]));
	images.forEach(n => zip.file(`OEBPS/images/${n}`, pngBase64, {base64: true}));

	return readEpub(await zip.generateAsync({type: 'uint8array'}));
}

const harlowe = {storyFormat: 'Harlowe', storyFormatVersion: '3.3.9'};

describe('readEpub', () => {
	it('reads metadata and the spine in order', async () => {
		const book = await makeEpub({
			'b.xhtml': xhtml('<p>B</p>'),
			'a.xhtml': xhtml('<p>A</p>')
		});

		expect(book.title).toBe('El castillo');
		expect(book.author).toBe('Ana Autora');
		expect(book.documents.map(d => d.path)).toEqual([
			'OEBPS/text/b.xhtml',
			'OEBPS/text/a.xhtml'
		]);
	});

	it('rejects files that are not EPUBs', async () => {
		await expect(readEpub(new Uint8Array([1, 2, 3]))).rejects.toThrow(/EPUB/);
	});
});

describe('epubToStory in pages mode', () => {
	it('makes a passage per document with links, markup and images', async () => {
		const book = await makeEpub(
			{
				'cap1.xhtml': xhtml(
					'<h1>Capítulo uno</h1><p>Texto en <i>cursiva</i> y <b>negrita</b>, con $5 y [corchetes] y $oro.</p><p><a href="cap2.xhtml">Ir al capítulo dos</a></p><p><img src="../images/mapa.png" alt="Mapa"/></p>'
				),
				'cap2.xhtml': xhtml(
					'<h1>Capítulo dos</h1><p>Sigue la historia. <a href="cap1.xhtml">Volver al uno</a>.</p>'
				),
				'cap3.xhtml': xhtml('<h1>Epílogo</h1><p>Fin.</p>')
			},
			['mapa.png']
		);
		const {story, report} = await epubToStory(book, {
			...harlowe,
			mode: 'pages'
		});
		const [one, two, three, image] = story.passages;

		expect(story.name).toBe('El castillo');
		expect(story.passages.map(p => p.name)).toEqual([
			'Capítulo uno',
			'Capítulo dos',
			'Epílogo',
			'img/mapa.png'
		]);
		expect(story.startPassage).toBe(one.id);
		expect(one.text).toContain('# Capítulo uno');
		expect(one.text).toContain("Texto en //cursiva// y ''negrita''");
		expect(one.text).toContain('$5 y &#91;corchetes&#93; y &#36;oro');
		expect(one.text).toContain('[[Ir al capítulo dos->Capítulo dos]]');
		expect(one.text).toContain('<img src="img/mapa.png" alt="Mapa">');
		expect(image.tags).toEqual(['Twine.image']);
		expect(image.text).toBe(`data:image/png;base64,${pngBase64}`);

		// Passages without a link forward get one to the next passage (here,
		// the second only links back); the last doesn't.

		expect(two.text).toMatch(/\[\[Continuar->Epílogo\]\]$/);
		expect(three.text).not.toContain('[[');
		expect(report.imageCount).toBe(1);
		expect(report.deadEnds).toEqual([]);
		expect(report.endings).toEqual(['Epílogo']);
	});

	it('splits a document at emphasized section numbers', async () => {
		const book = await makeEpub({
			'libro.xhtml': xhtml(
				'<p>Introducción.</p><p><b>1</b></p><p>Primero. Pasa a la página 2.</p><p><b>2</b></p><p>Segundo.</p>'
			)
		});
		const {story} = await epubToStory(book, {...harlowe, mode: 'pages'});

		expect(story.passages.map(p => p.name)).toEqual(['Libro', '1', '2']);
		expect(story.passages[1].text).toContain('[[Pasa a la página 2->2]]');
	});
});

describe('epubToStory with a scanned gamebook', () => {
	// Modeled on a real scan: no <p>, lines separated by <br/>, page numbers
	// on their own lines and in the middle of sentences, words split with
	// a hyphen and spaces, and punctuation inside the bold section numbers.

	const line = (text: string) => `\t\t${text}<br/>\n<br/>\n`;
	const body =
		line(
			'<i>Si el total es de 11 o más, has de pasar al apartado </i><b>3.</b>'
		) +
		line('<i>Si no, pasa al apartado </i>2.') +
		line('47') +
		line('<b>1</b>') +
		line('Alcanzas la cima de la montaña y ves los ár-  boles.') +
		line('Ves que la kender —te ad-  48') +
		line('vierte— está lista. Pasa al <b>3 </b>.') +
		line('49') +
		line('<b>2</b>') +
		line(
			'Si quieres rescatarlos<b>,</b> pasa al <b>1</b>. Pero si crees que tus com-'
		) +
		line('50 pañeros y tú debéis huir, pasa al <b>3 .</b>') +
		line('51') +
		line('<b>3</b>') +
		line(
			'<i>Tira un dado. Si sacas 6, pasa al apartado </i><b>1 </b><i>y resta 3 puntos.</i>'
		) +
		line('Tienes 22 puntos y una espada.') +
		line('52') +
		line('<b>4</b>') +
		line('Tu aventura termina aquí. <b>Fin.</b>');

	it('cleans up the scan and links every jump', async () => {
		const book = await makeEpub({
			'libro.xhtml': xhtml(`<img src="../images/falta.jpg"/><br/>\n${body}`)
		});
		const {story, report} = await epubToStory(book, {
			...harlowe,
			mode: 'paragraphs'
		});
		const byName = new Map(story.passages.map(p => [p.name, p.text]));

		expect(story.passages.map(p => p.name)).toEqual([
			'Inicio',
			'1',
			'2',
			'3',
			'4'
		]);
		expect(byName.get('Inicio')).toBe(
			'//Si el total es de 11 o más, has de pasar al apartado// [[3]].\n\n//Si no, pasa al apartado// [[2]].'
		);
		expect(byName.get('1')).toBe(
			'Alcanzas la cima de la montaña y ves los árboles.\n\nVes que la kender —te advierte— está lista. Pasa al [[3]].'
		);
		expect(byName.get('2')).toBe(
			'Si quieres rescatarlos, pasa al [[1]]. Pero si crees que tus compañeros y tú debéis huir, pasa al [[3]].'
		);
		expect(byName.get('3')).toBe(
			'//Tira un dado. Si sacas 6, pasa al apartado// [[1]] //y resta 3 puntos.//\n\nTienes 22 puntos y una espada.'
		);
		expect(report.endings).toEqual(['4']);
		expect(report.deadEnds).toEqual([]);
		expect(report.removedLines).toContainEqual({
			text: 'Números de página del libro impreso',
			count: 6
		});
	});
});

describe('scan cleanup helpers', () => {
	it('joins words split with a hyphen and spaces', () =>
		expect(joinHyphenatedWords('un gue-  rrero y un hombre-dragón')).toBe(
			'un guerrero y un hombre-dragón'
		));

	it('removes spaces before punctuation but not before ellipses', () =>
		expect(tightenPunctuation('Pasa al 107 . Bien , dentro ... nada')).toBe(
			'Pasa al 107. Bien, dentro ... nada'
		));

	it('joins lines formatted on their own', () =>
		expect(
			stitchBrokenLines('//con lo que obtie-//\n\n//nes 10 puntos//')
		).toBe('//con lo que obtienes 10 puntos//'));

	it('links jumps split by formatting', () => {
		const target = (n: string) => (n === '85' ? n : undefined);

		expect(linkSplitJumps('//pasa al apartado// 85.', 'harlowe', target)).toBe(
			'//pasa al apartado// [[85]].'
		);
		expect(
			linkSplitJumps('pasa al apartado 85 y al 86', 'harlowe', target)
		).toBe('pasa al apartado 85 y al 86');
	});

	it('removes page numbers only where they fit the page sequence', () => {
		const {texts, count} = removePageNumbers([
			'Texto.\n\n12',
			'Tienes 22 puntos y una espada, 13 la edad.\n\n14'
		]);

		expect(texts).toEqual([
			'Texto.',
			'Tienes 22 puntos y una espada, la edad.'
		]);
		expect(count).toBe(3);
	});
});

describe('epubToStory with a gamebook made of pages', () => {
	// As in ePubLibre's "Aventura sin fin" books: a file per page, its number
	// in a hidden heading and the choices as links to other files.

	const page = (number: number, body: string) =>
		xhtml(`<h1 class="oculto">${number}</h1>${body}`);
	const choice = (number: number) =>
		`<li><a href="../text/epl${number}.xhtml">Pasa a la página ${number}</a>.</li>`;

	it('links choices, keeps endings closed and skips note references', async () => {
		const book = await makeEpub(
			{
				'cubierta.xhtml': xhtml(
					'<h1><img src="../images/cubierta.png" alt=""/></h1>'
				),
				'epl2.xhtml': page(
					2,
					`<p>Empieza<a href="notas.xhtml#n1"><sup>[1]</sup></a>.</p><ol>${choice(3)}${choice(4)}</ol>`
				),
				'epl3.xhtml': page(
					3,
					`<p>Un pasillo.</p><ol>${choice(2)}${choice(5)}</ol>`
				),
				'epl4.xhtml': page(
					4,
					'<p>Caes al pozo.</p><p class="salcenneg">FIN</p><p><a href="epl2.xhtml">Vuelve al principio.</a></p>'
				),
				'epl5.xhtml': page(5, `<p>Hay luz.</p><ol>${choice(3)}</ol>`),
				'epl6.xhtml': page(
					6,
					`<p>El tesoro.</p><ol>${choice(2)}${choice(3)}</ol>`
				),
				'notas.xhtml': xhtml('<h1>Notas</h1><p id="n1">[1] Una nota.</p>')
			},
			['cubierta.png']
		);
		const {story, report} = await epubToStory(book, {
			...harlowe,
			mode: 'pages'
		});
		const byName = new Map(story.passages.map(p => [p.name, p.text]));

		expect(byName.get('Cubierta')).toBe(
			'<img src="img/cubierta.png">\n\n[[Continuar->2]]'
		);
		expect(byName.get('2')).toBe(
			'Empieza[[(1)->Notas]].\n\n* [[Pasa a la página 3->3]].\n\n* [[Pasa a la página 4->4]].'
		);
		// The ending and the page that only goes back get no "Continuar".
		expect(byName.get('4')).not.toContain('Continuar');
		expect(byName.get('5')).toBe('Hay luz.\n\n* [[Pasa a la página 3->3]].');
		expect(report.endings).toEqual(['4']);
		expect(report.deadEnds).toEqual(['Notas']);
	});
});

describe('epubToStory in paragraphs mode', () => {
	const header = '<p>La Búsqueda del Grial – Libro I</p>';

	it('finds numbered sections and written jumps', async () => {
		const book = await makeEpub({
			'reglas.xhtml': xhtml(
				'<h1>Reglas</h1><p>Tira dos dados y suma el resultado.</p>'
			),
			'secciones.xhtml': xhtml(
				`<p class="font2"><b>1</b></p><p>Estás en un cruce. Si vas al norte, pasa al 2. Si vas al sur, ve al <b>3</b>.</p>${header}` +
					`<p class="font2"><b>2</b></p><p>Llevas <b>50</b> monedas. Vuelve a la sección 1.</p>${header}<p>- 14 -</p>` +
					`<p class="font2"><b>3</b></p><p>Un puente cruza el río. Pasa al 4.</p>${header}` +
					`<p class="font2"><b>4</b></p><p>Has llegado. FIN</p>`
			)
		});
		const {story, report} = await epubToStory(book, {
			...harlowe,
			mode: 'paragraphs'
		});
		const byName = new Map(story.passages.map(p => [p.name, p.text]));

		expect(story.passages.map(p => p.name)).toEqual([
			'Inicio',
			'1',
			'2',
			'3',
			'4'
		]);
		expect(byName.get('Inicio')).toContain('Tira dos dados');
		expect(byName.get('1')).toBe(
			'Estás en un cruce. Si vas al norte, [[pasa al 2->2]]. Si vas al sur, ve al [[3]].'
		);
		expect(byName.get('2')).toBe(
			"Llevas ''50'' monedas. [[Vuelve a la sección 1->1]]."
		);
		expect(byName.get('3')).toBe('Un puente cruza el río. [[Pasa al 4->4]].');
		expect(report.highestNumber).toBe(4);
		expect(report.missingNumbers).toEqual([]);
		expect(byName.get('Inicio')).toContain('[[Continuar->1]]');
		expect(report.deadEnds).toEqual([]);
		expect(report.endings).toEqual(['4']);
		expect(report.removedLines[0]).toEqual({
			text: 'La Búsqueda del Grial – Libro I',
			count: 3
		});
	});

	it('uses internal links to find plain section numbers', async () => {
		const book = await makeEpub({
			'a.xhtml': xhtml(
				'<p id="s1">1</p><p>Empieza. Elige: <a href="b.xhtml#s2">2</a> o <a href="#s3">3</a>.</p>'
			),
			'b.xhtml': xhtml(
				'<p id="s2">2</p><p>Dos.</p><p id="s3">3</p><p>Tres.</p>'
			)
		});
		const {story, report} = await epubToStory(book, {
			...harlowe,
			mode: 'paragraphs'
		});

		expect(story.passages.map(p => p.name)).toEqual(['1', '2', '3']);
		expect(story.passages[0].text).toBe('Empieza. Elige: [[2]] o [[3]].');
		expect(report.unreachable).toEqual([]);
	});

	it('ignores footnote references', async () => {
		const book = await makeEpub({
			'a.xhtml': xhtml(
				'<p><b>1</b></p><p>Texto<sup><a epub:type="noteref" href="#n2">2</a></sup>. Pasa al 2.</p><p><b>2</b></p><p>Fin.</p>'
			)
		});
		const {story} = await epubToStory(book, {...harlowe, mode: 'paragraphs'});

		expect(story.passages[0].text).toBe('Texto<sup>2</sup>. [[Pasa al 2->2]].');
	});
});

describe('helpers', () => {
	it('prefers the increasing run with fewest gaps', () => {
		expect(longestIncreasingRun([1, 2, 3, 50, 4])).toEqual([0, 1, 2, 4]);
		expect(longestIncreasingRun([7, 1, 2, 3])).toEqual([1, 2, 3]);
	});

	it('names pages like ePub2Twine', () => {
		expect(pageNameFromFileName('epl12.xhtml')).toBe('epl12');
		expect(pageNameFromFileName('12.html')).toBe('Párrafo 12');
		expect(pageNameFromFileName('cubierta.xhtml')).toBe('Cubierta');
	});

	it('recognizes written jumps', () => {
		const phrases = [
			'pasa al 23',
			've a la sección 40',
			'Vuelve a la página 12',
			'dirígete al párrafo n.º 7',
			'sección 9',
			'§ 3',
			'turn to 88'
		];

		for (const phrase of phrases) {
			jumpPhrasePattern.lastIndex = 0;
			expect(jumpPhrasePattern.exec(phrase)?.[0]).toBe(phrase);
		}
	});

	it('escapes markup characters', () =>
		expect(escapeText("a*b http://x ''c'' _var $oro <i>")).toBe(
			"a&#42;b http:/&#47;x '&#39;c'&#39; &#95;var &#36;oro &lt;i&gt;"
		));

	it('joins broken lines but not headings', () => {
		expect(
			stitchBrokenLines('una pala-\nbra y una frase\npartida.\nNueva.')
		).toBe('una palabra y una frase partida.\nNueva.');
		expect(stitchBrokenLines('# Capítulo\n\nera de noche')).toBe(
			'# Capítulo\n\nera de noche'
		);
	});

	it('links section numbers marked with bold or underlined spans', async () => {
		const bold = 'style="font-weight:bold;text-decoration:underline;"';
		const book = await makeEpub({
			'main.xhtml': xhtml(
				`<h4>1</h4><p><span>Si vas al norte, pasa al </span><span ${bold}>2</span><span>. Si vas al sur, pasa al </span><span style="font-weight:bold;">3</span><span>.</span></p>` +
					`<h4>2</h4><p><span>Fin del norte.</span></p>` +
					`<h4>3</h4><p><span>Fin del sur.</span></p>`
			)
		});
		const {story} = await epubToStory(book, {...harlowe, mode: 'paragraphs'});
		const first = story.passages.find(p => p.name === '1');

		expect(first?.text).toContain('pasa al [[2]]');
		expect(first?.text).toContain('pasa al [[3]]');
	});

	describe('scanned gamebooks', () => {
		const heading = (n: number) => `<h4><b>${n}</b></h4>`;
		const para = (text: string) => `<p><span>${text}</span></p>`;

		it('recovers a section whose number was lost after an illustration', async () => {
			const book = await makeEpub({
				'main.xhtml': xhtml(
					heading(1) +
						para('Entras en la sala. Pasa al <b>2</b>.') +
						heading(2) +
						para('Ves una puerta. Si la abres, pasa al <b>4</b>.') +
						para('Si no, pasa al <b>3</b>.') +
						'<div><img src="a.png" alt=""/></div>' +
						para('El guardia te ve y te ataca. Pasa al <b>4</b>.') +
						heading(4) +
						para('Fin.')
				)
			});
			const {story, report} = await epubToStory(book, {
				...harlowe,
				mode: 'paragraphs'
			});
			const third = story.passages.find(p => p.name === '3');

			expect(report.reconstructed).toEqual([3]);
			expect(report.missingNumbers).toEqual([]);
			expect(third?.text).toContain('El guardia te ve');
			expect(story.passages.find(p => p.name === '2')?.text).not.toContain(
				'guardia'
			);
		});

		it('does not create an empty passage for a guessed section', async () => {
			const book = await makeEpub({
				'main.xhtml': xhtml(
					heading(1) +
						para('Entras. Pasa al <b>2</b>.') +
						heading(2) +
						para('Sigues. Pasa al <b>4</b>.') +
						'<div><img src="a.png" alt=""/></div>' +
						heading(4) +
						para('Fin.')
				)
			});
			const {story, report} = await epubToStory(book, {
				...harlowe,
				mode: 'paragraphs'
			});

			expect(story.passages.some(p => p.name === '3')).toBe(false);
			expect(report.missingNumbers).toEqual([3]);
			expect(report.reconstructed).toEqual([]);
		});

		it('starts the lost section after a Fin rather than after an illustration', async () => {
			const book = await makeEpub({
				'main.xhtml': xhtml(
					heading(1) +
						para('Elige. Pasa al <b>2</b> o al <b>4</b>.') +
						heading(2) +
						para('Caes al vacío. Fin.') +
						'<div><img src="a.png" alt=""/></div>' +
						para('El pasadizo continúa. Pasa al <b>4</b>.') +
						heading(4) +
						para('Fin.')
				)
			});
			const {story} = await epubToStory(book, {...harlowe, mode: 'paragraphs'});

			expect(story.passages.find(p => p.name === '2')?.text).toContain(
				'Caes al vacío'
			);
			expect(story.passages.find(p => p.name === '3')?.text).toContain(
				'El pasadizo'
			);
		});

		it('joins hyphenated words using the book as dictionary and keeps real compounds', async () => {
			const book = await makeEpub({
				'main.xhtml': xhtml(
					heading(1) +
						para('Willow sonríe. Pasa al <b>2</b>.') +
						heading(2) +
						para(
							'Wi-llow te mira y el hombre-dragón ruge. Hombre-dragón otra vez. Pasa al <b>1</b>.'
						)
				)
			});
			const {story} = await epubToStory(book, {...harlowe, mode: 'paragraphs'});
			const text = story.passages.find(p => p.name === '2')?.text ?? '';

			expect(text).toContain('Willow te mira');
			expect(text).toContain('hombre-dragón');
		});

		it('ignores empty links in the middle of a word', async () => {
			const book = await makeEpub({
				'main.xhtml': xhtml(
					heading(1) +
						'<p>P<a href="#x"></a>asa al <b>2</b>.</p>' +
						heading(2) +
						para('Fin.')
				)
			});
			const {story} = await epubToStory(book, {...harlowe, mode: 'paragraphs'});

			expect(story.passages.find(p => p.name === '1')?.text).toContain(
				'Pasa al [[2]]'
			);
			expect(story.passages.find(p => p.name === '1')?.text).not.toContain(
				'[[2]]asa'
			);
		});
	});
});
