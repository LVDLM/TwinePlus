import {
	dialectForFormat,
	findImageReferences,
	replaceImageSources,
	tokenizeVisualMarkup,
	VisualToken
} from '../visual-markup';

function slice(text: string, token: VisualToken) {
	return text.substring(token.from, token.to);
}

function ofType(tokens: VisualToken[], type: VisualToken['type']) {
	return tokens.filter(t => t.type === type);
}

describe('dialectForFormat', () => {
	it.each([
		['Harlowe', 'harlowe'],
		['SugarCube', 'sugarcube'],
		['Snowman', 'markdown'],
		['Chapbook', 'markdown']
	])('maps %s to %s', (name, dialect) =>
		expect(dialectForFormat(name)).toBe(dialect)
	);
});

describe('tokenizeVisualMarkup', () => {
	describe('Harlowe', () => {
		it('finds macros, including nested parentheses and strings', () => {
			const text =
				'(set: $honor to $honor + (2 * 3))\n(set: $lucidez to "a (b)")';
			const macros = ofType(tokenizeVisualMarkup(text, 'harlowe'), 'macro');

			expect(macros.map(m => slice(text, m))).toEqual([
				'(set: $honor to $honor + (2 * 3))',
				'(set: $lucidez to "a (b)")'
			]);
		});

		it('finds hooks attached to macros', () => {
			const text = '(if: $honor > 2)[Eres noble.]';
			const hook = ofType(tokenizeVisualMarkup(text, 'harlowe'), 'hook')[0];

			expect(slice(text, hook)).toBe('[Eres noble.]');
		});

		it('finds links with their text and target', () => {
			const text = 'Ir [[al bosque->Bosque]] o [[Casa<-volver]] o [[Fin]]';
			const links = ofType(tokenizeVisualMarkup(text, 'harlowe'), 'link');

			expect(links.map(l => [l.text, l.target])).toEqual([
				['al bosque', 'Bosque'],
				['volver', 'Casa'],
				['Fin', 'Fin']
			]);
		});

		it('finds bold and italic text, with markers', () => {
			const text = "Un ''valiente'' y //astuto// héroe";
			const tokens = tokenizeVisualMarkup(text, 'harlowe');
			const bold = ofType(tokens, 'bold')[0];
			const italic = ofType(tokens, 'italic')[0];

			expect(slice(text, bold)).toBe("''valiente''");
			expect(bold.markers).toEqual([
				[3, 5],
				[13, 15]
			]);
			expect(slice(text, italic)).toBe('//astuto//');
		});

		it('does not treat URLs or macro contents as emphasis', () => {
			const text =
				'<img src="https://example.com/a.png"> (print: "//no//") https://x.org/ok';
			const tokens = tokenizeVisualMarkup(text, 'harlowe');

			expect(ofType(tokens, 'italic')).toEqual([]);
		});

		it('does not read list items as italics', () => {
			expect(
				ofType(tokenizeVisualMarkup('* uno\n* dos', 'harlowe'), 'italic')
			).toEqual([]);
		});

		it('finds headings and rules', () => {
			const text = '# Capítulo 1\ntexto\n---\n## Parte';
			const tokens = tokenizeVisualMarkup(text, 'harlowe');

			expect(ofType(tokens, 'heading').map(t => t.level)).toEqual([1, 2]);
			expect(ofType(tokens, 'hr')).toHaveLength(1);
		});

		it('finds images', () => {
			const text = 'Mira: <img src="img/castillo.png" alt="Castillo">';
			const image = ofType(tokenizeVisualMarkup(text, 'harlowe'), 'image')[0];

			expect(image.src).toBe('img/castillo.png');
			expect(image.alt).toBe('Castillo');
		});
	});

	describe('SugarCube', () => {
		it('finds macros', () => {
			const text = '<<set $honor to $honor + 1>><<if $x gt 1>>sí<</if>>';
			const macros = ofType(tokenizeVisualMarkup(text, 'sugarcube'), 'macro');

			expect(macros.map(m => slice(text, m))).toEqual([
				'<<set $honor to $honor + 1>>',
				'<<if $x gt 1>>',
				'<</if>>'
			]);
		});

		it('finds [img[...]] images', () => {
			const text = '[img[Título|img/a.png]]';
			const image = ofType(tokenizeVisualMarkup(text, 'sugarcube'), 'image')[0];

			expect(image.src).toBe('img/a.png');
		});

		it('uses ! for headings', () => {
			const tokens = tokenizeVisualMarkup('!Título', 'sugarcube');

			expect(ofType(tokens, 'heading')).toHaveLength(1);
		});
	});
});

describe('findImageReferences and replaceImageSources', () => {
	const text =
		'<img src="https://a.org/x.jpg"> y <img alt="b" src=\'img/b.png\'> [img[img/c.png]]';

	it('finds every source', () =>
		expect(findImageReferences(text).map(r => r.src)).toEqual([
			'https://a.org/x.jpg',
			'img/b.png',
			'img/c.png'
		]));

	it('replaces only the mapped sources', () =>
		expect(
			replaceImageSources(text, src =>
				src.startsWith('https') ? 'img/x.jpg' : undefined
			)
		).toBe(
			'<img src="img/x.jpg"> y <img alt="b" src=\'img/b.png\'> [img[img/c.png]]'
		));
});
