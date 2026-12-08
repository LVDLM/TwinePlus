/*
Converts EPUB (X)HTML into Twine passage markup: paragraphs become blank
lines, bold and italics use the story format's markup, links between sections
become [[links]], images point to img/ and everything else is plain text with
characters that story formats would misread escaped.
*/

import {dialectSyntax, MarkupDialect} from '../visual-markup';

export interface MarkupContext {
	dialect: MarkupDialect;
	/** Passage an <a> element leads to, if it's a link inside the book. */
	linkTarget(anchor: Element): string | undefined;
	/** Passage a bold number leads to, e.g. "<b>23</b>" in a gamebook. */
	numberTarget(text: string): string | undefined;
	/** Source for an image, e.g. img/map.png, or undefined to drop it. */
	imageSource(image: Element): string | undefined;
	/** Passage a written instruction like "pasa al 23" leads to. */
	phraseTarget(number: string, phrase: string): string | undefined;
}

const blockElements = new Set([
	'address',
	'article',
	'aside',
	'blockquote',
	'dd',
	'div',
	'dl',
	'dt',
	'figcaption',
	'figure',
	'footer',
	'h1',
	'h2',
	'h3',
	'h4',
	'h5',
	'h6',
	'header',
	'hr',
	'li',
	'main',
	'nav',
	'ol',
	'p',
	'pre',
	'section',
	'table',
	'tr',
	'ul'
]);

const skippedElements = new Set([
	'head',
	'script',
	'style',
	'title',
	'noscript',
	'template'
]);

export function localName(node: Node) {
	return (node as Element).localName?.toLowerCase() ?? '';
}

export function isBlock(node: Node) {
	return node.nodeType === 1 && blockElements.has(localName(node));
}

/**
 * Escapes characters that Harlowe, SugarCube or Markdown-based formats would
 * read as markup, using HTML entities that all of them display as-is.
 */
export function escapeText(text: string) {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/[*#~^|=`@[\]]/g, char => `&#${char.charCodeAt(0)};`)
		.replace(/\$(?=[A-Za-z_])/g, '&#36;')
		.replace(/(^|[^\w])_(?=[A-Za-z])/g, '$1&#95;')
		.replace(/\/\//g, '/&#47;')
		.replace(/''/g, "'&#39;");
}

function linkLabel(text: string) {
	return text
		.replace(/\s+/g, ' ')
		.replace(/->|<-|\|/g, ' ')
		.replace(/\[/g, '(')
		.replace(/\]/g, ')')
		.trim();
}

export function linkMarkup(label: string, target: string) {
	const cleanLabel = linkLabel(label) || target;

	return cleanLabel === target
		? `[[${target}]]`
		: `[[${cleanLabel}->${target}]]`;
}

const movementVerbs =
	'pasa|pase|pasad|pasas|pasar|pasar[aá]s|ve|vaya|id|ir|vuelve|vuelva|volved|vuelves|volver|dir[ií]gete|dir[ií]jase|dirigirte|contin[uú]a|contin[uú]e|contin[uú]as|continuar|sigue|siga|sigues|seguir|salta|salte|saltar|lee|lea|lees|leer|acude|acuda|acudir|regresa|regrese|regresar|go|turn|proceed|continue|return';
const sectionWords =
	'secci[oó]n|p[aá]rrafo|n[uú]mero|apartado|p[aá]gina|entrada|section|paragraph|page|entry';

const jumpLead = `(?:\\b(?:${movementVerbs})\\s+(?:to\\s+)?(?:al?\\b|a\\s+la\\b|hasta\\s+el\\b)?\\s*(?:(?:${sectionWords})\\s*)?(?:n\\.?\\s?[ºo°]\\s*)?|\\b(?:${sectionWords})\\s+(?:n\\.?\\s?[ºo°]\\s*)?)`;

/**
 * Finds written jumps such as "pasa al 23", "ve a la sección 40",
 * "vuelve a la página 12", "sección 7" or "§ 7". Group 1 is the number.
 */
export const jumpPhrasePattern = new RegExp(
	`(?:${jumpLead}|§\\s*)(\\d{1,4})\\b`,
	'gi'
);

function escapeRegExp(text: string) {
	return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

/**
 * Links jumps that formatting splits in two, so they can't be found while
 * converting: "//pasa al apartado// 85" (the phrase in italics, the number
 * not) or "''pasa'' al 12". Text already inside links is left alone.
 */
export function linkSplitJumps(
	text: string,
	dialect: MarkupDialect,
	target: (number: string) => string | undefined
) {
	const {bold, italic} = dialectSyntax(dialect);
	const markers = `(?:${escapeRegExp(bold)}|${escapeRegExp(italic)})`;
	const lead = jumpLead
		.replace(/\\s\*/g, `(?:\\s|${markers})*`)
		.replace(/\\s\+/g, `(?:\\s|${markers})+`);
	const pattern = new RegExp(`(${lead})(\\d{1,4})\\b`, 'gi');
	const hasMarker = new RegExp(markers);

	return text
		.split(/(\[\[[^\]]*\]\])/)
		.map((part, index) =>
			index % 2 === 1
				? part
				: part.replace(pattern, (match, phrase: string, number: string) => {
						const passage = target(number);

						return passage !== undefined && hasMarker.test(phrase)
							? `${phrase}${linkMarkup(number, passage)}`
							: match;
					})
		)
		.join('');
}

function textWithLinks(text: string, context: MarkupContext) {
	let result = '';
	let last = 0;

	jumpPhrasePattern.lastIndex = 0;

	for (const match of text.matchAll(jumpPhrasePattern)) {
		const target = context.phraseTarget(match[1], match[0]);

		if (target === undefined || match.index === undefined) {
			continue;
		}

		result += escapeText(text.substring(last, match.index));
		result += linkMarkup(match[0], target);
		last = match.index + match[0].length;
	}

	return result + escapeText(text.substring(last));
}

function wrap(inner: string, marker: string) {
	const match = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;

	return match[2]
		? `${match[1]}${marker}${match[2]}${marker}${match[3]}`
		: inner;
}

const boldNumber = /^(\s*)(\d{1,4})(?:\s*([.,;:)]+))?(\s*)$/;

/**
 * Wraps text in bold or italic markers, unless it has no letters or digits:
 * a lone bold comma or hyphen, common in scans, would leave stray markup.
 */
function emphasize(element: Element, inner: string, marker: string) {
	return /[\p{L}\p{N}]/u.test(element.textContent ?? '')
		? wrap(inner, marker)
		: inner;
}

function isNoteReference(element: Element) {
	const type =
		element.getAttribute('epub:type') ??
		element.getAttributeNS('http://www.idpf.org/2007/ops', 'type') ??
		'';
	const role = element.getAttribute('role') ?? '';

	return (
		/noteref/.test(type) ||
		/noteref/.test(role) ||
		element.parentElement?.localName === 'sup' ||
		element.closest('sup') !== null
	);
}

function convert(node: Node, context: MarkupContext, inPre: boolean): string {
	if (node.nodeType === 3) {
		const text = inPre
			? (node.nodeValue ?? '')
			: (node.nodeValue ?? '').replace(/\s+/g, ' ');

		return textWithLinks(text, context);
	}

	if (node.nodeType === 11 || node.nodeType === 9) {
		return children(node, context, inPre);
	}

	if (node.nodeType !== 1) {
		return '';
	}

	const element = node as Element;
	const name = localName(element);
	const syntax = dialectSyntax(context.dialect);

	if (skippedElements.has(name)) {
		return '';
	}

	switch (name) {
		case 'br':
			return '\n';

		case 'hr':
			return '\n\n---\n\n';

		case 'img':
		case 'image': {
			const src = context.imageSource(element);

			if (!src) {
				return '';
			}

			const alt = element.getAttribute('alt')?.replace(/"/g, '&quot;');

			return `\n<img src="${src}"${alt ? ` alt="${alt}"` : ''}>\n`;
		}

		case 'b':
		case 'strong': {
			// Scans often put the punctuation or spaces after a section number
			// inside the bold: "<b>197. </b>", "<b>189 </b>", "<b>193).</b>".

			const numbered = boldNumber.exec(element.textContent ?? '');
			const target = numbered ? context.numberTarget(numbered[2]) : undefined;

			if (numbered && target !== undefined) {
				const [, before, number, punctuation, after] = numbered;

				return `${before ? ' ' : ''}${linkMarkup(number, target)}${punctuation ?? ''}${
					after ? ' ' : ''
				}`;
			}

			return emphasize(element, children(element, context, inPre), syntax.bold);
		}

		case 'i':
		case 'em':
		case 'cite':
			return emphasize(
				element,
				children(element, context, inPre),
				syntax.italic
			);

		case 'a': {
			if (isNoteReference(element)) {
				return children(element, context, inPre);
			}

			// A link without text, as converters leave in the middle of a word
			// ("P<a href=...></a>asa"), has nothing to click: drop it.

			if (
				!(element.textContent ?? '').trim() &&
				!element.querySelector('img, image')
			) {
				return '';
			}

			const target = context.linkTarget(element);

			if (target !== undefined) {
				return linkMarkup(element.textContent ?? '', target);
			}

			const href = element.getAttribute('href') ?? '';

			if (/^https?:\/\//i.test(href)) {
				return `<a href="${href.replace(/"/g, '&quot;')}">${children(
					element,
					context,
					inPre
				)}</a>`;
			}

			return children(element, context, inPre);
		}

		case 'sup':
		case 'sub':
			return `<${name}>${children(element, context, inPre)}</${name}>`;

		case 'h1':
		case 'h2':
		case 'h3':
		case 'h4':
		case 'h5':
		case 'h6': {
			const level = Math.min(Number(name[1]), 3);
			const inner = children(element, context, inPre)
				.replace(/\s+/g, ' ')
				.trim();

			// A heading with only an image, common on covers.

			if (/^(?:<img [^>]*>\s*)+$/.test(inner)) {
				return `\n\n${inner}\n\n`;
			}

			return inner ? `\n\n${syntax.heading.repeat(level)} ${inner}\n\n` : '';
		}

		case 'li':
			return `\n* ${children(element, context, inPre).trim()}\n`;

		case 'td':
		case 'th':
			return ` ${children(element, context, inPre).trim()} `;

		case 'pre':
			return `\n\n${children(element, context, true)}\n\n`;
	}

	// PDF converters mark numbers as bold or underlined spans instead of
	// links: "Pasa al <span style="font-weight:bold">15</span>".

	if (
		name === 'span' &&
		/font-weight\s*:\s*(?:bold|[6-9]00)|text-decoration\s*:\s*underline/i.test(
			element.getAttribute('style') ?? ''
		)
	) {
		const numbered = boldNumber.exec(element.textContent ?? '');
		const target = numbered ? context.numberTarget(numbered[2]) : undefined;

		if (numbered && target !== undefined) {
			const [, before, number, punctuation, after] = numbered;

			return `${before ? ' ' : ''}${linkMarkup(number, target)}${punctuation ?? ''}${
				after ? ' ' : ''
			}`;
		}
	}

	const inner = children(element, context, inPre);

	return isBlock(element) ? `\n\n${inner}\n\n` : inner;
}

function children(node: Node, context: MarkupContext, inPre: boolean) {
	let result = '';

	node.childNodes.forEach(child => {
		result += convert(child, context, inPre);
	});

	return result;
}

/**
 * Joins words split by a hyphen at the end of a line and lines broken in
 * the middle of a sentence, as in many scanned books: a line ending in a
 * letter, digit, comma or semicolon followed by one starting in lowercase.
 * Lines formatted on their own ("//obtie-//" and "//nes 10 puntos//") are
 * joined too, and the formatting continues across the joint. Headings, list
 * items, rules and images are never joined.
 */
export function stitchBrokenLines(text: string) {
	const lines: string[] = [];
	const structural = /^(#|!|\* |---|<img)/;
	const markers = ["''", '//', '**', '*'];

	for (const line of text.split('\n')) {
		let previous = lines.length - 1;

		while (previous >= 0 && lines[previous] === '') {
			previous--;
		}

		if (previous >= 0 && !structural.test(lines[previous])) {
			let before = lines[previous];
			let after = line;

			// The same marker closing one line and opening the next.

			const marker = markers.find(
				m =>
					before.endsWith(m) && after.startsWith(m) && before.length > m.length
			);

			if (marker) {
				before = before.slice(0, -marker.length);
				after = after.slice(marker.length);
			}

			if (/^[a-záéíóúüñ]/.test(after)) {
				if (/[a-záéíóúüñ]-$/i.test(before)) {
					lines.length = previous;
					lines.push(before.slice(0, -1) + after);
					continue;
				}

				if (/[a-záéíóúüñ0-9,;]$/i.test(before)) {
					lines.length = previous;
					lines.push(`${before} ${after}`);
					continue;
				}
			}
		}

		lines.push(line);
	}

	return lines.join('\n');
}

/**
 * Joins words that a scan split with a hyphen followed by spaces in the
 * middle of a line, e.g. "dis-  pone" or "gue- rrero". Hyphenated words
 * without a space, like "hombre-dragón", are left alone.
 */
export function joinHyphenatedWords(text: string) {
	return text.replace(/(\p{L})- +(?=\p{Ll})/gu, '$1');
}

/**
 * Removes links without text, which converters leave in the middle of words
 * ("P<a href=...></a>asa"), and joins the text around them so phrases like
 * "Pasa al 93" can be recognized.
 */
export function removeEmptyLinks(nodes: Node[]) {
	for (const node of nodes) {
		if (!(node as Element).querySelectorAll) {
			continue;
		}

		(node as Element).querySelectorAll('a').forEach(anchor => {
			if (
				!(anchor.textContent ?? '').trim() &&
				!anchor.querySelector('img, image')
			) {
				const parent = anchor.parentNode;

				anchor.remove();
				parent?.normalize();
			}
		});
	}
}

/**
 * Joins words that kept the hyphen of a line break without any space, like
 * "Wi-llow" or "ken-der", using the book itself as the dictionary: the pieces
 * are joined when the joined word appears elsewhere, or when the hyphenated
 * form is rare and one of its halves is not a word of the book. Names that
 * are really hyphenated ("Sla-Mori", "hombre-dragón") are repeated a lot and
 * their joined form never appears, so they stay.
 */
export function joinKnownHyphenatedWords(texts: string[]) {
	const plain = (text: string) => text.replace(/\[\[[^\]]*\]\]|<[^>]*>/g, ' ');
	const vocabulary = new Map<string, number>();
	const hyphenated = new Map<string, number>();
	const wordPattern = /\p{L}+(?:-\p{L}+)*/gu;

	for (const text of texts) {
		for (const [word] of plain(text).matchAll(wordPattern)) {
			if (word.includes('-')) {
				hyphenated.set(word, (hyphenated.get(word) ?? 0) + 1);
			} else {
				const key = word.toLowerCase();

				vocabulary.set(key, (vocabulary.get(key) ?? 0) + 1);
			}
		}
	}

	const decisions = new Map<string, boolean>();

	hyphenated.forEach((count, word) => {
		const parts = word.split('-');

		// Only a single break inside a word, with a real piece on each side.

		if (parts.length !== 2 || parts[0].length < 2 || parts[1].length < 2) {
			return;
		}

		const joined = (parts[0] + parts[1]).toLowerCase();

		if (vocabulary.has(joined)) {
			decisions.set(word, true);
		} else if (
			count <= 2 &&
			/^\p{Ll}/u.test(parts[1]) &&
			Math.min(parts[0].length, parts[1].length) <= 4 &&
			(!vocabulary.has(parts[0].toLowerCase()) ||
				!vocabulary.has(parts[1].toLowerCase()))
		) {
			decisions.set(word, true);
		}
	});

	let changed = 0;
	const result = texts.map(text =>
		text
			.split(/(\[\[[^\]]*\]\]|<[^>]*>)/)
			.map((piece, index) =>
				index % 2 === 1
					? piece
					: piece.replace(wordPattern, word => {
							if (decisions.get(word)) {
								changed++;
								return word.replace('-', '');
							}

							return word;
						})
			)
			.join('')
	);

	return {texts: result, count: changed};
}

/**
 * Removes the space that scans often leave before punctuation, as in
 * "Pasa al 107 ." Ellipses are left alone.
 */
export function tightenPunctuation(text: string) {
	return text.replace(/(\S) +(?=[,;:)]|\.(?!\.))/g, '$1');
}

/**
 * Final cleanup of converted text: lines broken mid-sentence, words split
 * with hyphens, spaces before punctuation and blank lines.
 */
export function finishMarkup(text: string) {
	return tidyMarkup(
		tightenPunctuation(joinHyphenatedWords(stitchBrokenLines(tidyMarkup(text))))
	);
}

/**
 * Tidies converted text: trims lines, collapses blank lines and removes
 * empty markup.
 */
export function tidyMarkup(text: string) {
	return text
		.split('\n')
		.map(line => line.replace(/[ \t\u00a0]+/g, ' ').trim())
		.join('\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

/**
 * Converts nodes (elements, text or document fragments) into passage markup.
 */
export function nodesToMarkup(nodes: Node[], context: MarkupContext) {
	return finishMarkup(
		nodes.map(node => convert(node, context, false)).join('')
	);
}
