import {findItemGates, findItemMarkers} from './story-items';
import {findSheetBlocks, findSheetMarkers} from './story-sheet';
/*
Tokenizer used by the visual passage editor. It never changes passage text: it
only finds ranges (macros, links, images, emphasis, headings...) so that the
editor can decorate them. Offsets are character indexes into the source text.
*/

export type MarkupDialect = 'harlowe' | 'sugarcube' | 'markdown';

export type VisualTokenType =
	| 'bold'
	| 'comment'
	| 'heading'
	| 'hook'
	| 'hr'
	| 'image'
	| 'italic'
	| 'link'
	| 'macro'
	| 'sound'
	| 'item'
	| 'itemgate'
	| 'itemgateend'
	| 'gamestart'
	| 'sheet'
	| 'sheetopen'
	| 'sheetclose'
	| 'strike'
	| 'underline'
	| 'variable';

export interface VisualToken {
	type: VisualTokenType;
	/** Start of the token (inclusive). */
	from: number;
	/** End of the token (exclusive). */
	to: number;
	/** Ranges of syntax characters that can be hidden in the visual view. */
	markers?: [number, number][];
	/** Heading level, link text/target or image source, depending on type. */
	level?: number;
	text?: string;
	target?: string;
	src?: string;
	alt?: string;
	/** For the tags of content that depends on an item: the other tag. */
	partner?: [number, number];
}

/**
 * Chooses a markup dialect for a story format name.
 */
export function dialectForFormat(formatName: string): MarkupDialect {
	const name = formatName.toLowerCase();

	if (name.includes('sugarcube')) {
		return 'sugarcube';
	}

	if (name.includes('harlowe')) {
		return 'harlowe';
	}

	return 'markdown';
}

/**
 * Syntax used by the visual toolbar when inserting formatting.
 */
export function dialectSyntax(dialect: MarkupDialect) {
	switch (dialect) {
		case 'harlowe':
			return {bold: "''", italic: '//', heading: '#'};
		case 'sugarcube':
			return {bold: "''", italic: '//', heading: '!'};
		default:
			return {bold: '**', italic: '*', heading: '#'};
	}
}

/**
 * Scans forward from an opening position for a matching closing delimiter,
 * skipping over quoted strings. Returns the index just after the closing
 * delimiter, or -1 if it can't be found.
 */
function scanBalanced(
	text: string,
	start: number,
	open: string,
	close: string
): number {
	let depth = 0;
	let quote: string | undefined;

	for (let i = start; i < text.length; i++) {
		const char = text[i];

		if (quote) {
			if (char === '\\') {
				i++;
			} else if (char === quote) {
				quote = undefined;
			}
			continue;
		}

		if (char === '"' || char === "'") {
			quote = char;
			continue;
		}

		if (text.startsWith(open, i)) {
			depth++;
			i += open.length - 1;
		} else if (text.startsWith(close, i)) {
			depth--;
			i += close.length - 1;

			if (depth === 0) {
				return i + 1;
			}
		}
	}

	return -1;
}

/**
 * Finds the matching `]` for a `[` at `start`, ignoring quoted strings.
 */
function matchingBracket(text: string, start: number) {
	return scanBalanced(text, start, '[', ']');
}

function parseLink(inner: string) {
	// Same precedence rules as Twine's own link parser.

	const setterless = inner.split('][')[0];
	let text = setterless;
	let target = setterless;
	const rightArrow = setterless.lastIndexOf('->');
	const leftArrow = setterless.indexOf('<-');
	const pipe = setterless.lastIndexOf('|');

	if (rightArrow !== -1) {
		text = setterless.substring(0, rightArrow);
		target = setterless.substring(rightArrow + 2);
	} else if (leftArrow !== -1) {
		target = setterless.substring(0, leftArrow);
		text = setterless.substring(leftArrow + 2);
	} else if (pipe !== -1) {
		text = setterless.substring(0, pipe);
		target = setterless.substring(pipe + 1);
	}

	return {text, target};
}

function attribute(tag: string, name: string) {
	const match = new RegExp(
		`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
		'i'
	).exec(tag);

	return match ? match[1] ?? match[2] ?? match[3] : undefined;
}

/**
 * Tokenizes passage text for the visual editor.
 */
export function tokenizeVisualMarkup(
	text: string,
	dialect: MarkupDialect
): VisualToken[] {
	const tokens: VisualToken[] = [];

	// Characters that belong to "code" (macros, links, tags, comments) are
	// masked so that emphasis rules don't look inside them, while keeping
	// offsets intact.

	const mask = text.split('');
	const protect = (from: number, to: number) => {
		for (let i = from; i < to; i++) {
			if (mask[i] !== '\n') {
				mask[i] = '\u0000';
			}
		}
	};
	const isProtected = (index: number) => mask[index] === '\u0000';

	// Comments.

	const commentRegexp = /<!--[\s\S]*?(?:-->|$)|\/\*[\s\S]*?(?:\*\/|$)/g;
	let match: RegExpExecArray | null;

	while ((match = commentRegexp.exec(text))) {
		// /* */ is only a comment in SugarCube and Harlowe.
		if (match[0].startsWith('/*') && dialect === 'markdown') {
			continue;
		}

		tokens.push({
			type: 'comment',
			from: match.index,
			to: match.index + match[0].length
		});
		protect(match.index, match.index + match[0].length);
	}

	// Links: [[...]]

	const linkRegexp = /\[\[([\s\S]*?)\]\]/g;

	while ((match = linkRegexp.exec(text))) {
		if (isProtected(match.index)) {
			continue;
		}

		const {text: linkText, target} = parseLink(match[1]);

		tokens.push({
			type: 'link',
			from: match.index,
			to: match.index + match[0].length,
			text: linkText,
			target
		});
		protect(match.index, match.index + match[0].length);
	}

	// Sound markers: <span data-sonido="fondo" data-pista="Bosque"></span>

	const soundRegexp =
		/<span\b[^>]*\bdata-sonido\s*=\s*"([^"]*)"[^>]*>\s*<\/span>/gi;

	while ((match = soundRegexp.exec(text))) {
		if (isProtected(match.index)) {
			continue;
		}

		tokens.push({
			type: 'sound',
			from: match.index,
			to: match.index + match[0].length,
			text: match[1],
			target: attribute(match[0], 'data-pista') ?? ''
		});
		protect(match.index, match.index + match[0].length);
	}

	// Items: markers that give or take an item, content that depends on an
	// item, and the start of the game.

	for (const marker of findItemMarkers(text)) {
		if (isProtected(marker.from)) {
			continue;
		}

		tokens.push({
			type: 'item',
			from: marker.from,
			to: marker.to,
			text: marker.action,
			target: marker.item
		});
		protect(marker.from, marker.to);
	}

	for (const gate of findItemGates(text)) {
		if (isProtected(gate.openFrom)) {
			continue;
		}

		tokens.push(
			{
				type: 'itemgate',
				from: gate.openFrom,
				to: gate.openTo,
				text: gate.gate,
				target: gate.item,
				level: gate.gray ? 1 : 0,
				partner: [gate.closeFrom, gate.closeTo]
			},
			{
				type: 'itemgateend',
				from: gate.closeFrom,
				to: gate.closeTo,
				text: gate.gate,
				target: gate.item,
				partner: [gate.openFrom, gate.openTo]
			}
		);
	}

	for (const marker of findSheetMarkers(text)) {
		if (isProtected(marker.from)) {
			continue;
		}

		tokens.push({
			type: 'sheet',
			from: marker.from,
			to: marker.to,
			text: marker.kind,
			target: marker.kind === 'dados' ? marker.value : marker.attribute,
			alt: marker.kind === 'cambiar' ? marker.value : undefined
		});
		protect(marker.from, marker.to);
	}

	for (const block of findSheetBlocks(text)) {
		if (isProtected(block.openFrom)) {
			continue;
		}

		tokens.push(
			{
				type: 'sheetopen',
				from: block.openFrom,
				to: block.openTo,
				text: block.kind,
				target: block.attribute,
				partner: [block.closeFrom, block.closeTo]
			},
			{
				type: 'sheetclose',
				from: block.closeFrom,
				to: block.closeTo,
				text: block.kind,
				target: block.attribute,
				partner: [block.openFrom, block.openTo]
			}
		);
	}

	const startRegexp = /<span\b[^>]*\bdata-juego\s*=\s*"inicio"[^>]*>\s*<\/span>/gi;

	while ((match = startRegexp.exec(text))) {
		if (!isProtected(match.index)) {
			tokens.push({
				type: 'gamestart',
				from: match.index,
				to: match.index + match[0].length
			});
			protect(match.index, match.index + match[0].length);
		}
	}

	// Images: <img ...> and SugarCube's [img[...]].

	const imgTagRegexp = /<img\b[^>]*>/gi;

	while ((match = imgTagRegexp.exec(text))) {
		if (isProtected(match.index)) {
			continue;
		}

		tokens.push({
			type: 'image',
			from: match.index,
			to: match.index + match[0].length,
			src: attribute(match[0], 'src') ?? '',
			alt: attribute(match[0], 'alt')
		});
		protect(match.index, match.index + match[0].length);
	}

	if (dialect === 'sugarcube') {
		const scImgRegexp = /\[img\[(?:([^\]|]*)\|)?([^\]]*)\](?:\[[^\]]*\])?\]/gi;

		while ((match = scImgRegexp.exec(text))) {
			if (isProtected(match.index)) {
				continue;
			}

			tokens.push({
				type: 'image',
				from: match.index,
				to: match.index + match[0].length,
				src: match[2],
				alt: match[1]
			});
			protect(match.index, match.index + match[0].length);
		}
	}

	// Markdown images: ![alt](src)

	if (dialect === 'markdown') {
		const mdImgRegexp = /!\[([^\]]*)\]\(([^)\s]*)[^)]*\)/g;

		while ((match = mdImgRegexp.exec(text))) {
			if (isProtected(match.index)) {
				continue;
			}

			tokens.push({
				type: 'image',
				from: match.index,
				to: match.index + match[0].length,
				src: match[2],
				alt: match[1]
			});
			protect(match.index, match.index + match[0].length);
		}
	}

	// Macros.

	const macroStarts: [number, number][] = [];

	if (dialect === 'harlowe') {
		const macroRegexp = /\([\w-]+:/g;

		while ((match = macroRegexp.exec(text))) {
			if (isProtected(match.index)) {
				continue;
			}

			const end = scanBalanced(text, match.index, '(', ')');

			if (end !== -1) {
				macroStarts.push([match.index, end]);
				macroRegexp.lastIndex = end;
			}
		}
	} else if (dialect === 'sugarcube') {
		const macroRegexp = /<<\/?[\w-=]/g;

		while ((match = macroRegexp.exec(text))) {
			if (isProtected(match.index)) {
				continue;
			}

			const end = scanBalanced(text, match.index, '<<', '>>');

			if (end !== -1) {
				macroStarts.push([match.index, end]);
				macroRegexp.lastIndex = end;
			}
		}
	}

	for (const [from, to] of macroStarts) {
		tokens.push({type: 'macro', from, to});
		protect(from, to);

		// A Harlowe hook directly attached to a macro: (if: $x)[...]

		if (dialect === 'harlowe' && text[to] === '[') {
			const hookEnd = matchingBracket(text, to);

			if (hookEnd !== -1) {
				tokens.push({
					type: 'hook',
					from: to,
					to: hookEnd,
					markers: [
						[to, to + 1],
						[hookEnd - 1, hookEnd]
					]
				});
				protect(to, to + 1);
				protect(hookEnd - 1, hookEnd);
			}
		}
	}

	// Harlowe named hooks: |name>[ ... ] and [ ... ]<name|

	if (dialect === 'harlowe') {
		const namedHookRegexp = /\|[\w-]+>\[|\]<[\w-]+\|/g;

		while ((match = namedHookRegexp.exec(text))) {
			if (isProtected(match.index)) {
				continue;
			}

			tokens.push({
				type: 'hook',
				from: match.index,
				to: match.index + match[0].length,
				markers: [[match.index, match.index + match[0].length]]
			});
			protect(match.index, match.index + match[0].length);
		}
	}

	// Other HTML tags are left visible but protected from emphasis rules.

	const htmlTagRegexp = /<\/?[a-z][^>]*>/gi;

	while ((match = htmlTagRegexp.exec(text))) {
		if (!isProtected(match.index)) {
			protect(match.index, match.index + match[0].length);
		}
	}

	// Variables outside of macros: $name or _name in Harlowe/SugarCube.

	if (dialect !== 'markdown') {
		const variableRegexp = /(^|[^\w$])(\$[A-Za-z_][\w]*|_[A-Za-z][\w]*)/g;

		while ((match = variableRegexp.exec(text))) {
			const from = match.index + match[1].length;

			if (isProtected(from)) {
				continue;
			}

			// _foo_ is emphasis in some dialects; only treat _ as a variable in
			// Harlowe.
			if (match[2].startsWith('_') && dialect !== 'harlowe') {
				continue;
			}

			tokens.push({type: 'variable', from, to: from + match[2].length});
		}
	}

	// Headings and horizontal rules, line by line.

	const headingMarker = dialect === 'sugarcube' ? '!' : '#';
	let lineStart = 0;

	for (const line of text.split('\n')) {
		if (!isProtected(lineStart)) {
			const headingMatch = new RegExp(
				`^(\\${headingMarker}{1,6})${dialect === 'sugarcube' ? '\\s*' : '\\s+'}`
			).exec(line);

			if (headingMatch && line.length > headingMatch[0].length) {
				tokens.push({
					type: 'heading',
					from: lineStart,
					to: lineStart + line.length,
					level: headingMatch[1].length,
					markers: [[lineStart, lineStart + headingMatch[0].length]]
				});
			} else if (/^\s*-{3,}\s*$/.test(line)) {
				tokens.push({type: 'hr', from: lineStart, to: lineStart + line.length});
			}
		}

		lineStart += line.length + 1;
	}

	// Inline emphasis. These run against the masked text.

	const masked = mask.join('');
	const emphasis: {
		type: VisualTokenType;
		open: string;
		close?: string;
	}[] = [];

	switch (dialect) {
		case 'harlowe':
			emphasis.push(
				{type: 'bold', open: "''"},
				{type: 'bold', open: '**'},
				{type: 'italic', open: '//'},
				{type: 'italic', open: '*'},
				{type: 'strike', open: '~~'}
			);
			break;

		case 'sugarcube':
			emphasis.push(
				{type: 'bold', open: "''"},
				{type: 'italic', open: '//'},
				{type: 'underline', open: '__'},
				{type: 'strike', open: '=='}
			);
			break;

		default:
			emphasis.push(
				{type: 'bold', open: '**'},
				{type: 'bold', open: '__'},
				{type: 'italic', open: '*'},
				{type: 'italic', open: '_'},
				{type: 'strike', open: '~~'}
			);
	}

	// Track which characters are already used as emphasis markers so that
	// e.g. ** isn't also read as two * italics.

	const usedAsMarker = new Array(text.length).fill(false);

	for (const rule of emphasis) {
		const open = rule.open.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const close = (rule.close ?? rule.open).replace(
			/[.*+?^${}()|[\]\\]/g,
			'\\$&'
		);
		const single = rule.open.length === 1;
		const regexp = single
			? new RegExp(`${open}(?!\\s|${open})([^\\n]*?[^\\s${open}])${close}`, 'g')
			: new RegExp(`${open}(?!\\s)([^\\n]*?)${close}`, 'g');

		while ((match = regexp.exec(masked))) {
			const from = match.index;
			const to = match.index + match[0].length;
			const openLength = rule.open.length;
			const closeLength = (rule.close ?? rule.open).length;

			if (match[1].length === 0) {
				continue;
			}

			// Don't reuse characters already claimed by another emphasis rule.

			let overlaps = false;

			for (let i = from; i < from + openLength; i++) {
				overlaps = overlaps || usedAsMarker[i];
			}

			for (let i = to - closeLength; i < to; i++) {
				overlaps = overlaps || usedAsMarker[i];
			}

			if (overlaps) {
				// Retry starting one character later.
				regexp.lastIndex = from + 1;
				continue;
			}

			// URLs like https:// shouldn't be read as italics.

			if (rule.open === '//' && text[from - 1] === ':') {
				regexp.lastIndex = from + 2;
				continue;
			}

			for (let i = from; i < from + openLength; i++) {
				usedAsMarker[i] = true;
			}

			for (let i = to - closeLength; i < to; i++) {
				usedAsMarker[i] = true;
			}

			tokens.push({
				type: rule.type,
				from,
				to,
				markers: [
					[from, from + openLength],
					[to - closeLength, to]
				]
			});
		}
	}

	return tokens.sort((a, b) => a.from - b.from || b.to - a.to);
}

/**
 * Finds all image sources referenced in passage text, with their positions
 * of the source attribute value.
 */
export interface ImageReference {
	src: string;
	/** Range of the src value itself in the text. */
	from: number;
	to: number;
}

export function findImageReferences(text: string): ImageReference[] {
	const result: ImageReference[] = [];
	const imgTagRegexp = /<img\b[^>]*>/gi;
	let match: RegExpExecArray | null;

	while ((match = imgTagRegexp.exec(text))) {
		const srcMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(match[0]);

		if (srcMatch) {
			const value = srcMatch[1] ?? srcMatch[2];
			const valueStart =
				match.index +
				srcMatch.index +
				srcMatch[0].length -
				1 -
				value.length;

			result.push({src: value, from: valueStart, to: valueStart + value.length});
		}
	}

	// SugarCube [img[...]] and Markdown ![](...).

	const scImgRegexp = /\[img\[(?:[^\]|]*\|)?([^\]]*)\]/gi;

	while ((match = scImgRegexp.exec(text))) {
		const valueStart = match.index + match[0].length - 1 - match[1].length;

		result.push({
			src: match[1],
			from: valueStart,
			to: valueStart + match[1].length
		});
	}

	const mdImgRegexp = /!\[[^\]]*\]\(([^)\s]+)/g;

	while ((match = mdImgRegexp.exec(text))) {
		const valueStart = match.index + match[0].length - match[1].length;

		result.push({
			src: match[1],
			from: valueStart,
			to: valueStart + match[1].length
		});
	}

	return result.sort((a, b) => a.from - b.from);
}

/**
 * Replaces image sources in text. The mapper returns the new source, or
 * undefined to leave it as is.
 */
export function replaceImageSources(
	text: string,
	mapper: (src: string) => string | undefined
) {
	let result = '';
	let last = 0;

	for (const ref of findImageReferences(text)) {
		const replacement = mapper(ref.src);

		if (replacement !== undefined) {
			result += text.substring(last, ref.from) + replacement;
			last = ref.to;
		}
	}

	return result + text.substring(last);
}
