/*
Turns an EPUB into a Twine story, in one of two ways:

- Pages: every document of the book (usually a chapter or page) becomes a
  passage, split further wherever a numbered section starts. Links between
  documents become passage links. Suited to novels and illustrated books.
  This follows the "pages" mode of ePub2Twine.

- Paragraphs: the whole book is split into numbered sections, as in
  gamebooks ("pasa al 23"). Section starts are recognized from several clues
  (emphasized numbers, numbers at the start of a line, targets of internal
  links) and only the longest increasing run of numbers is kept, which drops
  stray numbers in the text. Jumps written in the text become links.

The result comes with a report on what was found, so the author can judge
the quality of the conversion.
*/

import {v4 as uuid} from '@lukeed/uuid';
import {
	Passage,
	passageDefaults,
	Story,
	storyDefaults
} from '../../store/stories';
import {
	imageFolder,
	imagePassageTag,
	safeFileName,
	uniqueFileName
} from '../story-images';
import {dialectForFormat} from '../visual-markup';
import {
	documentBody,
	dirName,
	EpubBook,
	EpubDocument,
	resolvePath
} from './epub-book';
import {
	finishMarkup,
	isBlock,
	joinKnownHyphenatedWords,
	linkSplitJumps,
	localName,
	MarkupContext,
	nodesToMarkup,
	removeEmptyLinks
} from './epub-markup';

export type EpubImportMode = 'pages' | 'paragraphs';

export interface EpubImportOptions {
	mode: EpubImportMode;
	storyFormat: string;
	storyFormatVersion: string;
	/** Name of the new story; the book title by default. */
	storyName?: string;
	/**
	 * Pages mode: add a "Continuar" link to the next passage in passages
	 * without links, so a linear book can be read from start to end.
	 */
	continueLinks?: boolean;
	/** Whether to import the book's images. True by default. */
	includeImages?: boolean;
	/**
	 * Transforms each image, given as a data URI, before it is stored, e.g. to
	 * make it smaller.
	 */
	processImage?: (dataUri: string, path: string) => Promise<string>;
}

export interface EpubImportReport {
	mode: EpubImportMode;
	title: string;
	author: string;
	passageCount: number;
	linkCount: number;
	imageCount: number;
	/** Paragraphs mode: the highest section number found. */
	highestNumber?: number;
	/** Paragraphs mode: numbers between 1 and the highest that weren't found. */
	missingNumbers: number[];
	/** Paragraphs mode: sections whose start was guessed; worth a look. */
	reconstructed: number[];
	/** Words rejoined that were split by a hyphen. */
	joinedWords: number;
	/**
	 * Passages without links that don't look like an ending: sections whose
	 * jumps weren't recognized, or endings without a closing word.
	 */
	deadEnds: string[];
	/** Passages with a closing "Fin", "The end" and the like. */
	endings: string[];
	/** Passages no other passage links to (other than the first). */
	unreachable: string[];
	/**
	 * Approximate space the story takes in local storage, in characters, and
	 * how much of it is images.
	 */
	storySize: number;
	imageSize: number;
	/** Repeated lines removed as running headers or page numbers. */
	removedLines: {text: string; count: number}[];
}

export interface EpubImportResult {
	story: Story;
	report: EpubImportReport;
}

interface Section {
	name: string;
	nodes: Node[];
	/** Number of the section in paragraphs mode. */
	number?: number;
	/** Its start was guessed because the number was missing in the book. */
	inferred?: boolean;
}

interface Sections {
	sections: Section[];
	/** Passage name for "path#id" or "path" (start of a document). */
	targets: Map<string, string>;
	/** Section numbers that exist, as strings. */
	numbers: Set<string>;
	/** Passage for a document file name, for "página N" style fallbacks. */
	fileTargets: Map<string, string>;
}

const numberPattern = /^\s*(?:§\s*)?(\d{1,4})\s*[.:)\-–—]?\s*$/;

function numberOf(element: Element) {
	return numberPattern.exec(element.textContent ?? '')?.[1];
}

function hasBlockChild(element: Element): boolean {
	return Array.from(element.children).some(
		child => isBlock(child) || hasBlockChild(child)
	);
}

function isLeafBlock(element: Element) {
	return isBlock(element) && !hasBlockChild(element);
}

/** Whether an element looks like a highlighted section number. */
function isEmphasized(element: Element) {
	const name = localName(element);
	const className = element.getAttribute('class') ?? '';
	const style = (element.getAttribute('style') ?? '').toLowerCase();

	return (
		/^h[1-6]$/.test(name) ||
		name === 'b' ||
		name === 'strong' ||
		element.querySelector('b, strong') !== null ||
		/font|num|par|sec|title|head|cent|bold|big/i.test(className) ||
		element.querySelector('[class*="font"], [class*="num"]') !== null ||
		/bold|font-weight|font-size|large|center/.test(style) ||
		element.getAttribute('align') === 'center'
	);
}

/** Whether a node starts a line: only whitespace or a <br> before it. */
function atLineStart(node: Node): boolean {
	let previous = node.previousSibling;

	while (previous) {
		if (previous.nodeType === 3 && !(previous.nodeValue ?? '').trim()) {
			previous = previous.previousSibling;
			continue;
		}

		return localName(previous) === 'br';
	}

	const parent = node.parentNode;

	if (!parent || parent.nodeType !== 1) {
		return true;
	}

	return isBlock(parent) || localName(parent) === 'body' || atLineStart(parent);
}

/**
 * Returns the element whose children are the real content of a document,
 * skipping wrappers like <body><div><section>...</section></div></body>.
 */
function contentRoot(doc: Document) {
	let root = documentBody(doc);

	for (;;) {
		const elements = Array.from(root.children);
		const hasText = Array.from(root.childNodes).some(
			node => node.nodeType === 3 && (node.nodeValue ?? '').trim()
		);

		if (
			elements.length === 1 &&
			!hasText &&
			/^(div|section|article|main)$/.test(localName(elements[0]))
		) {
			root = elements[0];
		} else {
			return root;
		}
	}
}

function uniqueName(name: string, taken: Set<string>) {
	let result = name;
	let suffix = 2;

	while (taken.has(result)) {
		result = `${name} (${suffix++})`;
	}

	taken.add(result);
	return result;
}

/** Records the ids of elements inside some nodes as targets of a passage. */
function addIdTargets(
	nodes: Node[],
	path: (node: Node) => string | undefined,
	name: string,
	targets: Map<string, string>
) {
	for (const node of nodes) {
		const elements: Element[] = [];

		if (node.nodeType === 1) {
			elements.push(node as Element);
		}

		if (node.nodeType === 1 || node.nodeType === 11) {
			elements.push(...Array.from((node as Element).querySelectorAll('[id]')));
		}

		for (const element of elements) {
			const id = element.getAttribute('id');
			const docPath = path(node);

			if (id && docPath && !targets.has(`${docPath}#${id}`)) {
				targets.set(`${docPath}#${id}`, name);
			}
		}
	}
}

// ---------------------------------------------------------------------------
// Pages mode

/**
 * Name for a document in pages mode, from ePub2Twine: epl12 stays as it is,
 * a bare number becomes "Párrafo 12" and anything else is capitalized.
 */
export function pageNameFromFileName(fileName: string) {
	const clean = fileName.replace(/\.(xhtml|html|htm|xml)$/i, '').toLowerCase();

	if (clean.startsWith('epl')) {
		return clean;
	}

	const numeric = /^(\d+)$/.exec(clean);

	if (numeric) {
		return `Párrafo ${numeric[1]}`;
	}

	return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function pageName(document: EpubDocument) {
	const heading = Array.from(
		documentBody(document.doc).querySelectorAll('h1, h2, h3')
	)
		.map(h => (h.textContent ?? '').replace(/\s+/g, ' ').trim())
		.find(text => text && !/^\d+$/.test(text));

	return heading && heading.length <= 60
		? heading
		: pageNameFromFileName(document.fileName);
}

function pageSections(book: EpubBook): Sections {
	const sections: Section[] = [];
	const targets = new Map<string, string>();
	const fileTargets = new Map<string, string>();
	const numbers = new Set<string>();
	const taken = new Set<string>();

	for (const document of book.documents) {
		const root = contentRoot(document.doc);
		const baseName = pageName(document);
		let current: Section = {name: '', nodes: []};
		let currentLabel = baseName;
		const docSections: Section[] = [];

		const flush = () => {
			if (current.nodes.length > 0 || currentLabel !== baseName) {
				current.name = uniqueName(currentLabel, taken);
				docSections.push(current);
			}
		};

		for (const node of Array.from(root.childNodes)) {
			const element = node.nodeType === 1 ? (node as Element) : undefined;
			const number = element && numberOf(element);

			if (element && number && isEmphasized(element)) {
				flush();
				current = {name: '', nodes: [], number: Number(number)};
				currentLabel = number;
				numbers.add(number);

				const id = element.getAttribute('id');

				if (id) {
					targets.set(`${document.path}#${id}`, number);
				}
			} else if (node.nodeType === 1 || (node.nodeValue ?? '').trim()) {
				current.nodes.push(node);
			}
		}

		flush();

		if (docSections.length === 0) {
			docSections.push({name: uniqueName(baseName, taken), nodes: []});
		}

		for (const section of docSections) {
			addIdTargets(section.nodes, () => document.path, section.name, targets);
		}

		targets.set(document.path, docSections[0].name);
		fileTargets.set(document.fileName.toLowerCase(), docSections[0].name);
		sections.push(...docSections);
	}

	return {sections, targets, numbers, fileTargets};
}

// ---------------------------------------------------------------------------
// Paragraphs mode

interface Marker {
	/** Not found in the book: placed by guessing where a section starts. */
	inferred?: boolean;
	document: EpubDocument;
	node: Element;
	/** Content starts after the marker, or includes it. */
	position: 'after' | 'before';
	number: number;
}

/**
 * Indexes of the longest strictly increasing subsequence of numbers. Among
 * equally long ones, the one with the fewest skipped numbers (counting from
 * 1) wins, so a stray "50" can't replace the real "4" in 1, 2, 3, 50, 4.
 */
export function longestIncreasingRun(values: number[]) {
	const length: number[] = [];
	const gaps: number[] = [];
	const previous: number[] = [];
	let best = -1;

	const better = (
		len: number,
		gap: number,
		otherLen: number,
		otherGap: number
	) => len > otherLen || (len === otherLen && gap < otherGap);

	values.forEach((value, i) => {
		length[i] = 1;
		gaps[i] = Math.max(value - 1, 0);
		previous[i] = -1;

		for (let j = 0; j < i; j++) {
			if (values[j] < value) {
				const len = length[j] + 1;
				const gap = gaps[j] + (value - values[j] - 1);

				if (better(len, gap, length[i], gaps[i])) {
					length[i] = len;
					gaps[i] = gap;
					previous[i] = j;
				}
			}
		}

		if (best === -1 || better(length[i], gaps[i], length[best], gaps[best])) {
			best = i;
		}
	});

	const result: number[] = [];

	for (let i = best; i !== -1; i = previous[i]) {
		result.unshift(i);
	}

	return result;
}

function internalLinkTargets(book: EpubBook) {
	const targeted = new Map<string, string>();

	for (const document of book.documents) {
		for (const anchor of Array.from(document.doc.querySelectorAll('a[href]'))) {
			const href = anchor.getAttribute('href') ?? '';
			const number = numberOf(anchor);

			if (!number || /^[a-z]+:/i.test(href) || !href.includes('#')) {
				continue;
			}

			const path = resolvePath(dirName(document.path), href) || document.path;

			targeted.set(`${path}#${href.split('#')[1]}`, number);
		}
	}

	return targeted;
}

function findMarkers(book: EpubBook, strict: boolean) {
	const targeted = internalLinkTargets(book);
	const markers: Marker[] = [];

	for (const document of book.documents) {
		const visit = (parent: Element) => {
			for (const element of Array.from(parent.children)) {
				const id = element.getAttribute('id');
				const targetNumber = id
					? targeted.get(`${document.path}#${id}`)
					: undefined;
				const number = numberOf(element);
				const name = localName(element);

				if (
					number &&
					isLeafBlock(element) &&
					(!strict || isEmphasized(element) || targetNumber === number)
				) {
					markers.push({
						document,
						node: element,
						position: 'after',
						number: Number(number)
					});
					continue;
				}

				if (
					number &&
					!isBlock(element) &&
					name !== 'a' &&
					name !== 'sup' &&
					(isEmphasized(element) || targetNumber === number) &&
					atLineStart(element)
				) {
					markers.push({
						document,
						node: element,
						position: 'after',
						number: Number(number)
					});
					continue;
				}

				if (targetNumber) {
					markers.push({
						document,
						node: element,
						position: number === targetNumber ? 'after' : 'before',
						number: Number(targetNumber)
					});

					if (number === targetNumber) {
						continue;
					}
				}

				visit(element);
			}
		};

		visit(documentBody(document.doc));
	}

	// The same section is often marked twice in a row, e.g. an anchor
	// followed by its bold number. Keep the first.

	const unique = markers.filter(
		(marker, index) =>
			index === 0 || markers[index - 1].number !== marker.number
	);

	const run = longestIncreasingRun(unique.map(m => m.number)).map(
		i => unique[i]
	);

	return fillGaps(book, run);
}

/** A paragraph that ends a section: a jump ("Pasa al 95.") or "Fin". */
const sectionEnd =
	/(?:\b(?:al|a la|a|el|n[uú]mero|secci[oó]n|p[aá]rrafo|n\.[º°o])\s*\d{1,4}|\bfin)\s*[.!»")]*\s*$/i;

/** Blocks without other blocks inside, in reading order, between two markers. */
function leavesBetween(book: EpubBook, from: Marker, to: Marker) {
	const leaves: Element[] = [];
	const first = book.documents.indexOf(from.document);
	const last = book.documents.indexOf(to.document);

	for (let index = first; index <= last; index++) {
		const document = book.documents[index];

		const visit = (parent: Element) => {
			for (const element of Array.from(parent.children)) {
				if (
					index === first &&
					element.contains(from.node) &&
					element !== from.node
				) {
					visit(element);
					continue;
				}

				if (
					index === last &&
					element.contains(to.node) &&
					element !== to.node
				) {
					visit(element);
					continue;
				}

				if (
					index === first &&
					element !== from.node &&
					!(from.node.compareDocumentPosition(element) & 4)
				) {
					continue;
				}

				if (
					index === last &&
					(element === to.node ||
						!(element.compareDocumentPosition(to.node) & 4))
				) {
					continue;
				}

				if (isLeafBlock(element)) {
					leaves.push(element);
				} else {
					visit(element);
				}
			}
		};

		visit(documentBody(document.doc));
	}

	return leaves;
}

/**
 * Converters sometimes lose the number of a section, e.g. when it comes right
 * after an illustration, so the section is glued to the previous one. Where
 * the numbers skip and the text in between has places where a section could
 * end, guesses where the missing ones start: after a jump or an ending,
 * preferably before an illustration and never before a "Si..." that goes on
 * with the choices.
 */
function fillGaps(book: EpubBook, markers: Marker[]) {
	const result: Marker[] = [];

	markers.forEach((marker, index) => {
		result.push(marker);

		const next = markers[index + 1];

		if (
			!next ||
			next.number - marker.number < 2 ||
			next.number - marker.number > 6
		) {
			return;
		}

		const missing = next.number - marker.number - 1;
		const leaves = leavesBetween(book, marker, next);
		const candidates: {at: number; score: number}[] = [];

		leaves.forEach((leaf, at) => {
			const following = leaves[at + 1];

			if (!following || !sectionEnd.test((leaf.textContent ?? '').trim())) {
				return;
			}

			// Skip illustrations to see what the next text says.

			const nextText = leaves
				.slice(at + 1)
				.map(l => (l.textContent ?? '').trim())
				.find(text => text !== '');
			let score = 0;

			if (!(following.textContent ?? '').trim()) {
				score += 2;
			}

			if (
				/^(?:si|pero si|o si|o bien|en cambio)\b/i.test(nextText ?? '') ||
				/^\p{Ll}/u.test(nextText ?? '')
			) {
				score -= 3;
			}

			if (/\bfin\s*[.!]*$/i.test((leaf.textContent ?? '').trim())) {
				score += 3;
			}

			candidates.push({at, score});
		});

		if (candidates.length < missing) {
			return;
		}

		const chosen = candidates
			.map((c, order) => ({...c, order}))
			.sort((a, b) => b.score - a.score || a.order - b.order)
			.slice(0, missing)
			.sort((a, b) => a.at - b.at);

		chosen.forEach((candidate, i) => {
			result.push({
				document: markerDocument(book, leaves[candidate.at + 1]),
				node: leaves[candidate.at + 1],
				position: 'before',
				number: marker.number + 1 + i,
				inferred: true
			});
		});
	});

	return result;
}

function markerDocument(book: EpubBook, node: Element) {
	return (
		book.documents.find(d => d.doc === node.ownerDocument) ?? book.documents[0]
	);
}

/**
 * Copies the content between two points of the book, which may be in
 * different documents.
 */
function contentBetween(
	book: EpubBook,
	start: Marker | undefined,
	end: Marker | undefined
): Node[] {
	const startIndex = start ? book.documents.indexOf(start.document) : 0;
	const endIndex = end
		? book.documents.indexOf(end.document)
		: book.documents.length - 1;
	const fragments: Node[] = [];

	for (let index = startIndex; index <= endIndex; index++) {
		const document = book.documents[index];
		const body = documentBody(document.doc);
		const fromStart = start && index === startIndex;
		const toEnd = end && index === endIndex;
		const first = fromStart
			? start.position === 'after'
				? start.node.nextSibling
				: start.node
			: body.firstChild;
		const stop = toEnd ? end.node : null;

		// Usually both points are in the same element (the body of scanned
		// books, with thousands of children), and copying the nodes between
		// them is much faster than a Range.

		if (
			(fromStart ? start.node.parentNode : body) ===
			(toEnd ? end.node.parentNode : body)
		) {
			const fragment = document.doc.createDocumentFragment();

			for (let node = first; node && node !== stop; node = node.nextSibling) {
				fragment.appendChild(node.cloneNode(true));
			}

			if (fragment.hasChildNodes()) {
				fragments.push(fragment);
			}

			continue;
		}

		const range = document.doc.createRange();

		if (start && index === startIndex) {
			if (start.position === 'after') {
				range.setStartAfter(start.node);
			} else {
				range.setStartBefore(start.node);
			}
		} else {
			range.setStart(body, 0);
		}

		if (end && index === endIndex) {
			range.setEndBefore(end.node);
		} else {
			range.setEnd(body, body.childNodes.length);
		}

		if (!range.collapsed) {
			fragments.push(range.cloneContents());
		}
	}

	return fragments;
}

function paragraphSections(book: EpubBook): Sections {
	let markers = findMarkers(book, true);

	if (markers.length < 10) {
		// Some books don't highlight section numbers at all.

		const loose = findMarkers(book, false);

		if (loose.length > markers.length) {
			markers = loose;
		}
	}

	// A guessed section with no text (only illustrations) would be an empty
	// passage: better to leave it out and report the number as missing.

	markers = markers.filter(
		(marker, index) =>
			!marker.inferred ||
			contentBetween(book, marker, markers[index + 1]).some(node =>
				(node.textContent ?? '').trim()
			)
	);

	const sections: Section[] = [];
	const targets = new Map<string, string>();
	const numbers = new Set(markers.map(m => String(m.number)));
	const docOf = new Map<Node, string>();

	if (markers.length < 2) {
		return {
			sections: [
				{
					name: 'Inicio',
					nodes: book.documents.map(d => documentBody(d.doc).cloneNode(true))
				}
			],
			targets,
			numbers: new Set(),
			fileTargets: new Map()
		};
	}

	const preamble = contentBetween(book, undefined, markers[0]);

	if (
		preamble.some(
			node =>
				(node.textContent ?? '').trim() ||
				(node as Element).querySelector?.('img, image')
		)
	) {
		sections.push({name: 'Inicio', nodes: preamble});
	}

	markers.forEach((marker, index) => {
		const name = String(marker.number);
		const nodes = contentBetween(book, marker, markers[index + 1]);
		const id = marker.node.getAttribute('id');

		if (id) {
			targets.set(`${marker.document.path}#${id}`, name);
		}

		marker.node
			.querySelectorAll('[id]')
			.forEach(element =>
				targets.set(
					`${marker.document.path}#${element.getAttribute('id')}`,
					name
				)
			);

		// Fragments don't remember their document, so note it for links.

		const startIndex = book.documents.indexOf(marker.document);

		nodes.forEach((node, offset) =>
			docOf.set(
				node,
				book.documents[startIndex + offset]?.path ?? marker.document.path
			)
		);
		addIdTargets(nodes, node => docOf.get(node), name, targets);
		sections.push({
			name,
			nodes,
			number: marker.number,
			inferred: marker.inferred
		});
	});

	// Links to a whole document ("retorna al principio" pointing to
	// epl02.xhtml) lead to the section where that document starts: its first
	// section if nothing comes before it, or the one it continues.

	let current = sections[0]?.name;

	for (const document of book.documents) {
		const first = markers.find(marker => marker.document === document);

		if (first && !textBefore(document, first.node)) {
			current = String(first.number);
		}

		if (current !== undefined && !targets.has(document.path)) {
			targets.set(document.path, current);
		}

		const last = [...markers]
			.reverse()
			.find(marker => marker.document === document);

		if (last) {
			current = String(last.number);
		}
	}

	return {sections, targets, numbers, fileTargets: new Map()};
}

/** Whether there is any text in a document before a node. */
function textBefore(document: EpubDocument, node: Node) {
	for (let current: Node | null = node; current; current = current.parentNode) {
		for (
			let sibling = current.previousSibling;
			sibling;
			sibling = sibling.previousSibling
		) {
			if ((sibling.textContent ?? '').trim()) {
				return true;
			}
		}

		if (current === documentBody(document.doc)) {
			break;
		}
	}

	return false;
}

// ---------------------------------------------------------------------------
// Shared

const linkPattern = /\[\[(?:[^\]]*?->)?([^\]]+?)\]\]/g;

function linkTargetsIn(text: string) {
	return Array.from(text.matchAll(linkPattern), match => match[1]);
}

/** The closing words of an ending, possibly in bold or italics. */
const endingPattern =
	/\b(?:fin|the end|game over)\b[\s.!…'*/_]*(?:<[^>]+>\s*)*$/i;

/** A line with just "FIN", "The end" and the like. */
const endingLine =
	/^(?:''|\/\/|\*\*|\*)*\s*(?:fin|the end|game over)\s*[.!…]*\s*(?:''|\/\/|\*\*|\*)*$/im;

function isEnding(text: string) {
	return endingLine.test(text) || endingPattern.test(text);
}

const linkWithLabel = /\[\[(?:([^\]]*?)->)?([^\]]+?)\]\]/g;

/**
 * Targets of the links that move the story on, leaving out note references
 * like "[[(1)->Notas]]".
 */
function storyLinksIn(text: string) {
	return Array.from(text.matchAll(linkWithLabel))
		.filter(([, label]) => !/^\(\d{1,3}\)$/.test(label ?? ''))
		.map(match => match[2]);
}

/** Whether many passages offer a choice between two or more passages. */
function looksLikeGamebook(texts: string[]) {
	const choices = texts.filter(
		text => new Set(storyLinksIn(text)).size >= 2
	).length;

	return choices >= Math.max(3, texts.length * 0.1);
}

const titleLikeLine = /[^.!?:;»"”…)\]]$/;

/**
 * Removes lines repeated across many passages, like running headers with the
 * book title, and page numbers such as "– 12 –".
 */
function removeBoilerplate(texts: string[]) {
	const counts = new Map<string, {count: number; passages: Set<number>}>();

	texts.forEach((text, index) => {
		for (const line of text.split('\n')) {
			const trimmed = line.trim();

			if (
				trimmed.length >= 15 &&
				trimmed.length <= 100 &&
				!trimmed.includes('[[') &&
				!trimmed.startsWith('<') &&
				titleLikeLine.test(trimmed)
			) {
				const entry = counts.get(trimmed) ?? {count: 0, passages: new Set()};

				entry.count++;
				entry.passages.add(index);
				counts.set(trimmed, entry);
			}
		}
	});

	const repeated = new Map(
		Array.from(counts).filter(
			([, entry]) => entry.count >= 3 && entry.passages.size >= 3
		)
	);
	const pageNumbers = new Map<string, number>();
	const pageNumber = /^[–—-]\s*\d{1,4}\s*[–—-]$/;

	const cleaned = texts.map(text =>
		text
			.split('\n')
			.filter(line => {
				const trimmed = line.trim();

				if (pageNumber.test(trimmed)) {
					pageNumbers.set('– n –', (pageNumbers.get('– n –') ?? 0) + 1);
					return false;
				}

				return !repeated.has(trimmed);
			})
			.join('\n')
			.replace(/\n{3,}/g, '\n\n')
			.trim()
	);

	return {
		texts: cleaned,
		removed: [
			...Array.from(repeated, ([text, entry]) => ({text, count: entry.count})),
			...Array.from(pageNumbers, ([text, count]) => ({
				text: `Números de página (${text})`,
				count
			}))
		].sort((a, b) => b.count - a.count)
	};
}

const standalonePageNumber = /^\d{1,4}$/;

/**
 * Removes page numbers of the printed book left in the text, common in
 * scanned books: lines with just a number, and numbers stuck in a sentence
 * that a page break cut in two ("te ad- 48 vierte", "com-\n30 pañeros").
 * A number inside a sentence is only removed when it fits between the page
 * numbers found on their own lines just before and after it, so "tienes 22
 * puntos" stays.
 */
export function removePageNumbers(texts: string[]) {
	const lines = texts.map(text => text.split('\n'));
	const pages: {at: number; number: number}[] = [];
	let at = 0;

	for (const passage of lines) {
		for (const line of passage) {
			if (standalonePageNumber.test(line.trim())) {
				pages.push({at, number: Number(line.trim())});
			}

			at++;
		}
	}

	const fitsAt = (position: number, number: number) => {
		let before: number | undefined;
		let after: number | undefined;

		for (const page of pages) {
			if (page.at < position) {
				before = page.number;
			} else if (page.at > position) {
				after = page.number;
				break;
			}
		}

		return (
			before !== undefined &&
			after !== undefined &&
			before < number &&
			number < after &&
			after - before <= 4
		);
	};

	const jumpBefore =
		/(?:\bal?|\ba la|apartado|secci[oó]n|p[aá]rrafo|n[uú]mero|p[aá]gina)\s*$/i;
	let count = 0;

	at = 0;

	const cleaned = lines.map(passage => {
		const result = passage.map(line => {
			const position = at++;
			const trimmed = line.trim();

			if (standalonePageNumber.test(trimmed)) {
				count++;
				return '';
			}

			return line
				.replace(/^(\d{1,4}) (?=\p{Ll})/u, (match, number: string) => {
					if (fitsAt(position, Number(number))) {
						count++;
						return '';
					}

					return match;
				})
				.replace(
					/([\p{L},;])(-?) (\d{1,4})(?: (?=\p{Ll})|$)/gu,
					(
						match,
						last: string,
						hyphen: string,
						number: string,
						offset: number
					) => {
						if (
							jumpBefore.test(line.substring(0, offset + 1)) ||
							!fitsAt(position, Number(number))
						) {
							return match;
						}

						const atEnd = offset + match.length >= line.length;

						// Leave "ad- vierte" for joinHyphenatedWords and a line
						// end for stitchBrokenLines.

						count++;
						return `${last}${hyphen}${atEnd ? '' : ' '}`;
					}
				);
		});

		return finishMarkup(result.join('\n'));
	});

	return {texts: cleaned, count};
}

/** Removes a section number left at the very start of its text. */
function withoutLeadingNumber(text: string, number: number) {
	const lines = text.split('\n');
	const first = (lines[0] ?? '')
		.replace(/''|\*\*|\/\/|[[\]§.:)\s]/g, '')
		.replace(/->.*/, '');

	return first === String(number) ? lines.slice(1).join('\n').trim() : text;
}

function layout(index: number, columns: number) {
	return {
		left: 100 + (index % columns) * 150,
		top: 100 + Math.floor(index / columns) * 150
	};
}

export async function epubToStory(
	book: EpubBook,
	options: EpubImportOptions
): Promise<EpubImportResult> {
	const dialect = dialectForFormat(options.storyFormat);
	const {sections, targets, numbers, fileTargets} =
		options.mode === 'pages' ? pageSections(book) : paragraphSections(book);
	const pathOf = new Map<Document, string>(
		book.documents.map(d => [d.doc, d.path])
	);
	const images = new Map<string, string>();

	const documentPath = (node: Node) => {
		// Cloned fragments keep their owner document.
		return pathOf.get(node.ownerDocument ?? (node as Document)) ?? '';
	};

	const context: MarkupContext = {
		dialect,
		linkTarget(anchor) {
			const href = anchor.getAttribute('href') ?? '';

			if (!href || /^[a-z]+:/i.test(href)) {
				return undefined;
			}

			const base = documentPath(anchor);
			const path = resolvePath(dirName(base), href) || base;
			const fragment = href.includes('#') ? href.split('#')[1] : '';
			let target = fragment ? targets.get(`${path}#${fragment}`) : undefined;
			const label = anchor.textContent ?? '';

			if (options.mode === 'pages') {
				// From ePub2Twine: "pasa a la página 12" leads to section 12.

				const page = /p[aá]gina\s+(\d+)/i.exec(label);

				if (page && numbers.has(page[1])) {
					target = page[1];
				}
			} else if (!target && numberPattern.test(label)) {
				const number = numberPattern.exec(label)![1];

				target = numbers.has(number) ? number : undefined;
			}

			// Otherwise, the start of the document it points to.

			return target ?? targets.get(path);
		},
		numberTarget(text) {
			return options.mode === 'paragraphs' && numbers.has(text)
				? text
				: undefined;
		},
		phraseTarget(number, phrase) {
			if (numbers.has(number)) {
				return number;
			}

			if (options.mode === 'pages' && /p[aá]gina|page/i.test(phrase)) {
				const file = Array.from(fileTargets.keys()).find(name =>
					name.includes(`epl${number}`)
				);

				return file ? fileTargets.get(file) : undefined;
			}

			return undefined;
		},
		imageSource(image) {
			if (options.includeImages === false) {
				return undefined;
			}

			const src =
				image.getAttribute('src') ??
				image.getAttribute('xlink:href') ??
				image.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ??
				image.getAttribute('href');

			if (!src || /^[a-z]+:/i.test(src)) {
				return src && /^https?:/i.test(src) ? src : undefined;
			}

			const path = resolvePath(dirName(documentPath(image)), src);

			if (!images.has(path)) {
				const name = uniqueFileName(
					safeFileName(path.split('/').pop() ?? 'imagen'),
					Array.from(images.values(), v => v.substring(imageFolder.length))
				);

				images.set(path, `${imageFolder}${name}`);
			}

			return images.get(path);
		}
	};

	let texts = sections.map(section => {
		removeEmptyLinks(section.nodes);

		const text = nodesToMarkup(section.nodes, context);

		return section.number === undefined
			? text
			: withoutLeadingNumber(text, section.number);
	});

	const pageNumbers = removePageNumbers(texts);

	texts = pageNumbers.texts;

	if (options.mode === 'paragraphs') {
		texts = texts.map(text =>
			linkSplitJumps(text, dialect, number =>
				numbers.has(number) ? number : undefined
			)
		);
	}

	const boilerplate = removeBoilerplate(texts);
	const rejoined = joinKnownHyphenatedWords(boilerplate.texts);

	texts = rejoined.texts;

	if (pageNumbers.count > 0) {
		boilerplate.removed.push({
			text: 'Números de página del libro impreso',
			count: pageNumbers.count
		});
		boilerplate.removed.sort((a, b) => b.count - a.count);
	}

	if (options.mode === 'pages' && options.continueLinks !== false) {
		const order = new Map(
			sections.map((section, index) => [section.name, index])
		);

		// In a gamebook (many passages with a choice) every link is a real
		// jump, even backwards, so only passages with no way out and no
		// ending get one. In a novel, a passage needs a way forward unless
		// one of its links already leads to a later passage.

		const gamebook = looksLikeGamebook(texts);

		texts = texts.map((text, index) => {
			if (index === texts.length - 1 || endingLine.test(text)) {
				return text;
			}

			const targets = storyLinksIn(text);
			const needsWayOut = gamebook
				? targets.length === 0
				: !targets.some(target => (order.get(target) ?? -1) > index);

			return needsWayOut
				? `${text}\n\n[[Continuar->${sections[index + 1].name}]]`.trim()
				: text;
		});
	}

	if (
		options.mode === 'paragraphs' &&
		sections.length > 1 &&
		sections[0].number === undefined &&
		storyLinksIn(texts[0]).length === 0
	) {
		// The introduction leads to the first section.

		texts[0] = `${texts[0]}\n\n[[Continuar->${sections[1].name}]]`.trim();
	}

	// Embedded images, in the img/ convention used by the visual editor.
	// Images missing from the file are removed from the text, so they don't
	// show up as broken markup.

	const imageData: {name: string; dataUri: string}[] = [];
	const missingImages = new Set<string>();

	for (const [path, name] of images) {
		const data = await book.readImage(path);

		if (!data) {
			missingImages.add(name);
			continue;
		}

		const mimeType =
			book.imageTypes.get(path) ??
			(/\.svg$/i.test(path)
				? 'image/svg+xml'
				: /\.png$/i.test(path)
					? 'image/png'
					: /\.gif$/i.test(path)
						? 'image/gif'
						: 'image/jpeg');
		const dataUri = `data:${mimeType};base64,${data}`;

		imageData.push({
			name,
			dataUri: options.processImage
				? await options.processImage(dataUri, path)
				: dataUri
		});
	}

	if (missingImages.size > 0) {
		texts = texts.map(text =>
			finishMarkup(
				text.replace(/<img src="([^"]*)"[^>]*>/g, (tag, src: string) =>
					missingImages.has(src) ? '' : tag
				)
			)
		);
	}

	const storyId = uuid();
	const columns = Math.max(5, Math.ceil(Math.sqrt(sections.length * 1.5)));
	const passages: Passage[] = sections.map((section, index) => ({
		...passageDefaults(),
		...layout(index, columns),
		id: uuid(),
		story: storyId,
		name: section.name,
		text: texts[index]
	}));
	const imageCount = imageData.length;

	imageData.forEach(({name, dataUri}, index) =>
		passages.push({
			...passageDefaults(),
			...layout(sections.length + columns + index, columns),
			id: uuid(),
			story: storyId,
			name,
			tags: [imagePassageTag],
			text: dataUri
		})
	);

	// Report.

	const textPassages = passages.slice(0, sections.length);
	const linked = new Set<string>();
	let linkCount = 0;

	for (const passage of textPassages) {
		const found = linkTargetsIn(passage.text);

		linkCount += found.length;
		found.forEach(target => linked.add(target));
	}

	const sectionNumbers = sections
		.map(s => s.number)
		.filter((n): n is number => n !== undefined);
	const highestNumber =
		sectionNumbers.length > 0 ? Math.max(...sectionNumbers) : undefined;
	const missingNumbers: number[] = [];

	if (highestNumber !== undefined && options.mode === 'paragraphs') {
		const present = new Set(sectionNumbers);

		for (let n = 1; n <= highestNumber; n++) {
			if (!present.has(n)) {
				missingNumbers.push(n);
			}
		}
	}

	const withoutLinks = textPassages.filter(
		p => storyLinksIn(p.text).length === 0
	);

	const story: Story = {
		...storyDefaults(),
		id: storyId,
		ifid: uuid().toUpperCase(),
		lastUpdate: new Date(),
		name: options.storyName?.trim() || book.title,
		passages,
		startPassage: passages[0]?.id ?? '',
		storyFormat: options.storyFormat,
		storyFormatVersion: options.storyFormatVersion
	};

	return {
		story,
		report: {
			storySize:
				JSON.stringify({...story, passages: undefined}).length +
				passages.reduce(
					(total, passage) =>
						total + JSON.stringify(passage).length + passage.id.length + 16,
					0
				),
			imageSize: imageData.reduce(
				(total, image) => total + image.dataUri.length,
				0
			),
			mode: options.mode,
			title: book.title,
			author: book.author,
			passageCount: textPassages.length,
			linkCount,
			imageCount,
			highestNumber,
			missingNumbers,
			reconstructed: sections
				.filter(s => s.inferred && s.number !== undefined)
				.map(s => s.number as number),
			joinedWords: rejoined.count,
			deadEnds: withoutLinks.filter(p => !isEnding(p.text)).map(p => p.name),
			endings: textPassages.filter(p => isEnding(p.text)).map(p => p.name),
			unreachable: textPassages
				.slice(1)
				.filter(p => !linked.has(p.name))
				.map(p => p.name),
			removedLines: boilerplate.removed
		}
	};
}
