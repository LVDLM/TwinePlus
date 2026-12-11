/*
Decorates a CodeMirror editor so that passage markup looks formatted (a
"live preview" style of WYSIWYG). The document text is never modified: syntax
is only hidden or replaced visually, and it's revealed again whenever the
cursor enters a token, so it can always be edited.
*/

import {conditionReferences} from '../util/story-conditions';
import CodeMirror from 'codemirror';
import './visual-decorations.css';
import {
	MarkupDialect,
	tokenizeVisualMarkup,
	VisualToken
} from '../util/visual-markup';

export interface VisualDecorationOptions {
	dialect: MarkupDialect;
	/** Converts an image source to something an <img> element can display. */
	resolveImageSrc: (src: string) => string;
	/** Label used for links in the visual view, e.g. "Go to". */
	linkTargetLabel?: string;
	linkRemoveLabel?: string;
	/** Text of the chip that shows a sound marker, e.g. "Effect: Growl". */
	soundLabel?: (role: string, track: string) => string;
	/** Whether a track exists in the story's sounds; missing ones are flagged. */
	soundExists?: (track: string) => boolean;
	/** Tooltip of the button that removes a sound from the passage. */
	soundRemoveLabel?: string;
	/** Text of the chips for items: kind is dar, quitar, requiere, excluye, fin or inicio. */
	itemLabel?: (kind: string, item: string) => string;
	/** Whether an item exists in the story's library; missing ones are flagged. */
	itemExists?: (item: string) => boolean;
	/** Whether an attribute of the character sheet exists. */
	attributeExists?: (attribute: string) => boolean;
	itemRemoveLabel?: string;
}

interface VisualState {
	marks: {clear(): void}[];
	lineClasses: {line: CodeMirror.LineHandle; className: string}[];
	tokens: VisualToken[];
	revealedKey: string;
	imageCache: Map<string, HTMLElement>;
	options: VisualDecorationOptions;
	onChange: () => void;
	onCursor: () => void;
	timeout?: number;
}

const stateKey = 'twineVisualDecorations';

function getState(editor: CodeMirror.Editor): VisualState | undefined {
	return (editor as any).state[stateKey];
}

function clearDecorations(editor: CodeMirror.Editor, state: VisualState) {
	editor.operation(() => {
		state.marks.forEach(mark => mark.clear());
		state.lineClasses.forEach(({line, className}) =>
			editor.removeLineClass(line, 'wrap', className)
		);
	});
	state.marks = [];
	state.lineClasses = [];
}

function selectionIndexes(editor: CodeMirror.Editor) {
	const doc = editor.getDoc();

	return doc.listSelections().map(range => {
		const a = doc.indexFromPos(range.anchor);
		const b = doc.indexFromPos(range.head);

		return [Math.min(a, b), Math.max(a, b)];
	});
}

function isRevealed(
	token: VisualToken,
	selections: number[][],
	editor: CodeMirror.Editor
) {
	// With a range selected, markup is only revealed when the whole range is
	// inside it. Revealing everything the range merely touches changes the
	// layout under the pointer while dragging, so the selection jumps to
	// neighbouring headings and links.

	// Headings and rules are revealed when the cursor is anywhere on the line.

	if (token.type === 'heading' || token.type === 'hr') {
		const doc = editor.getDoc();
		const line = doc.posFromIndex(token.from).line;

		return selections.some(
			([from, to]) =>
				doc.posFromIndex(from).line === line &&
				doc.posFromIndex(to).line === line
		);
	}

	return selections.some(([from, to]) =>
		from === to
			? from <= token.to && to >= token.from
			: from >= token.from && to <= token.to
	);
}

function revealableTypes(type: VisualToken['type']) {
	return !['comment', 'macro', 'variable'].includes(type);
}

function revealedKey(
	tokens: VisualToken[],
	selections: number[][],
	editor: CodeMirror.Editor
) {
	return tokens
		.map((token, index) =>
			revealableTypes(token.type) && isRevealed(token, selections, editor)
				? index
				: ''
		)
		.join(',');
}

function moveCursorInto(editor: CodeMirror.Editor, index: number) {
	return (event: MouseEvent) => {
		event.preventDefault();
		event.stopPropagation();
		editor.focus();
		editor.getDoc().setCursor(editor.getDoc().posFromIndex(index));

		// The widgets change size when the markup is revealed: measure again
		// so the cursor is drawn where it really is.

		window.requestAnimationFrame(() => editor.refresh());
	};
}

function linkWidget(
	editor: CodeMirror.Editor,
	token: VisualToken,
	options: VisualDecorationOptions
) {
	const el = document.createElement('span');
	const text = document.createElement('span');

	el.className = 'visual-link';
	text.className = 'visual-link-text';
	text.textContent = token.text ?? '';
	el.appendChild(text);

	if (token.target && token.target !== token.text) {
		const target = document.createElement('span');

		target.className = 'visual-link-target';
		target.textContent = `→ ${token.target}`;
		el.appendChild(target);
	}

	el.title = `${options.linkTargetLabel ?? '→'} ${token.target ?? ''}`;
	el.addEventListener('mousedown', moveCursorInto(editor, token.from + 2));

	// A button to unlink: the link markup goes away and its text stays.

	const remove = document.createElement('span');

	remove.className = 'visual-link-remove';
	remove.textContent = '×';
	remove.title = options.linkRemoveLabel ?? '×';
	remove.setAttribute('role', 'button');
	remove.addEventListener('mousedown', event => {
		event.preventDefault();
		event.stopPropagation();

		const doc = editor.getDoc();

		doc.replaceRange(
			token.text ?? '',
			doc.posFromIndex(token.from),
			doc.posFromIndex(token.to)
		);
		editor.focus();
	});
	el.appendChild(remove);

	return el;
}

/**
 * Gives the picture fixed pixel dimensions. CodeMirror measures a new widget
 * in a detached container where percentage limits resolve differently, and a
 * wrong height there shifts the cursor and clicks on the lines below.
 */
function sizeImage(editor: CodeMirror.Editor, img: HTMLImageElement) {
	if (!img.naturalWidth || !img.naturalHeight) {
		return;
	}

	const available = Math.max(80, editor.getScrollerElement().clientWidth - 40);
	const scale = Math.min(
		1,
		available / img.naturalWidth,
		320 / img.naturalHeight
	);

	img.style.width = `${Math.round(img.naturalWidth * scale)}px`;
	img.style.height = `${Math.round(img.naturalHeight * scale)}px`;
}

function imageWidget(
	editor: CodeMirror.Editor,
	token: VisualToken,
	state: VisualState,
	occurrence: number
) {
	const resolved = state.options.resolveImageSrc(token.src ?? '');
	const key = `${resolved}#${occurrence}`;
	let el = state.imageCache.get(key);

	if (!el) {
		el = document.createElement('span');
		el.className = 'visual-image';

		const img = document.createElement('img');

		img.src = resolved;
		img.alt = token.alt ?? '';
		img.addEventListener('load', () => {
			sizeImage(editor, img);
			editor.refresh();
		});
		img.addEventListener('error', () => {
			el!.classList.add('broken');
			el!.setAttribute('data-src', token.src ?? '');
		});
		el.appendChild(img);
		state.imageCache.set(key, el);
	}

	const picture = el.querySelector('img');

	if (picture) {
		sizeImage(editor, picture);
	}

	el.onmousedown = moveCursorInto(editor, token.from + 1);
	el.title = token.src?.startsWith('data:') ? '' : (token.src ?? '');
	return el;
}

/**
 * A small inline stand-in for an image. The picture itself is shown below the
 * line: tall widgets in the middle of wrapped text confuse CodeMirror, which
 * then puts the cursor and the edits in the wrong place.
 */
function imageChip(editor: CodeMirror.Editor, token: VisualToken) {
	const el = document.createElement('span');
	const src = token.src ?? '';
	const name =
		token.alt || (src.startsWith('data:') ? '' : src.split('/').pop());

	el.className = 'visual-image-chip';
	el.textContent = `🖼 ${name || '…'}`;
	el.title = src.startsWith('data:') ? '' : src;
	el.onmousedown = moveCursorInto(editor, token.from + 1);
	return el;
}

function soundWidget(
	editor: CodeMirror.Editor,
	token: VisualToken,
	options: VisualDecorationOptions
) {
	const el = document.createElement('span');
	const role = token.text ?? '';
	const track = token.target ?? '';

	const missing = role !== 'parar' && options.soundExists?.(track) === false;

	el.className = `visual-sound visual-sound-${role}${missing ? ' visual-sound-missing' : ''}`;
	const label = `${missing ? '⚠' : '🔊'} ${options.soundLabel?.(role, track) ?? `${role} ${track}`}`;
	const text = document.createElement('span');
	const remove = document.createElement('span');

	text.textContent = label;
	el.title = label;
	remove.className = 'visual-sound-remove';
	remove.textContent = '×';
	remove.title = options.soundRemoveLabel ?? '×';
	remove.setAttribute('role', 'button');
	remove.addEventListener('mousedown', event => {
		event.preventDefault();
		event.stopPropagation();

		const doc = editor.getDoc();

		// Remove the marker, and the line break it leaves alone on its line.

		let from = token.from;
		const to = token.to;
		const value = doc.getValue();

		if (
			value[from - 1] === '\n' &&
			(to >= value.length || value[to] === '\n')
		) {
			from -= 1;
		}

		doc.replaceRange('', doc.posFromIndex(from), doc.posFromIndex(to));
		editor.focus();
	});
	el.append(text, remove);
	return el;
}

const itemSymbols: Record<string, string> = {
	dar: '🎁',
	quitar: '🚫',
	requiere: '🔑',
	excluye: '🔒',
	inicio: '🏁',
	si: '🔀',
	nombre: '👤',
	cambiar: '❤',
	prueba: '🎲',
	dados: '🎲',
	exito: '✔',
	fallo: '✘'
};

function itemWidget(
	editor: CodeMirror.Editor,
	token: VisualToken,
	options: VisualDecorationOptions
) {
	const el = document.createElement('span');
	const closing = token.type === 'itemgateend' || token.type === 'sheetclose';
	const kind =
		token.type === 'gamestart'
			? 'inicio'
			: closing
				? 'fin'
				: (token.text ?? '');
	const item = token.target ?? '';
	const isSheet = token.type === 'sheet' || token.type === 'sheetopen';
	const checked = ![
		'inicio',
		'fin',
		'dados',
		'nombre',
		'exito',
		'fallo',
		'si'
	].includes(kind);
	const references = kind === 'si' ? conditionReferences(item) : undefined;
	const missing = references
		? references.items.some(name => options.itemExists?.(name) === false) ||
			references.attributes.some(
				name => options.attributeExists?.(name) === false
			)
		: checked &&
			(isSheet
				? options.attributeExists?.(item) === false
				: options.itemExists?.(item) === false);
	const detail =
		token.type === 'sheet' && kind === 'cambiar' && token.alt
			? ` ${token.alt}`
			: '';
	const label = closing
		? '◂'
		: `${missing ? '⚠' : itemSymbols[kind]} ${options.itemLabel?.(kind, item) ?? `${kind} ${item}`}${detail}${token.level ? ' ·' : ''}`;
	const text = document.createElement('span');

	el.className = `visual-sound visual-item visual-item-${kind}${missing ? ' visual-sound-missing' : ''}`;
	text.textContent = label;
	el.title = options.itemLabel?.(kind, item) ?? label;
	el.append(text);

	if (token.type !== 'gamestart') {
		const remove = document.createElement('span');

		remove.className = 'visual-sound-remove';
		remove.textContent = '×';
		remove.title = options.itemRemoveLabel ?? '×';
		remove.setAttribute('role', 'button');
		remove.addEventListener('mousedown', event => {
			event.preventDefault();
			event.stopPropagation();

			const doc = editor.getDoc();
			const value = doc.getValue();

			// Remove the tags but keep what they wrap. Remove the later range
			// first so the earlier one keeps its place.

			const ranges: [number, number][] = [[token.from, token.to]];

			if (token.partner) {
				ranges.push(token.partner);
			}

			ranges.sort((a, b) => b[0] - a[0]);
			editor.operation(() => {
				for (const [start, to] of ranges) {
					let from = start;

					if (
						!token.partner &&
						value[from - 1] === '\n' &&
						(to >= value.length || value[to] === '\n')
					) {
						from -= 1;
					}

					doc.replaceRange('', doc.posFromIndex(from), doc.posFromIndex(to));
				}
			});
			editor.focus();
		});
		el.append(remove);
	}

	return el;
}

function hiddenWidget() {
	const el = document.createElement('span');

	el.className = 'visual-hidden-syntax';
	return el;
}

function hrWidget(editor: CodeMirror.Editor, token: VisualToken) {
	const el = document.createElement('span');

	el.className = 'visual-hr';
	el.addEventListener('mousedown', moveCursorInto(editor, token.from));
	return el;
}

function decorate(editor: CodeMirror.Editor, state: VisualState) {
	const doc = editor.getDoc();
	const selections = selectionIndexes(editor);
	const pos = (index: number) => doc.posFromIndex(index);
	const usedImageKeys = new Map<string, number>();

	// Clearing and redrawing everything shrinks the document for a moment
	// (image widgets disappear); if that were measured, the editor would clamp
	// its scroll position and jump to the top while typing. Doing both in a
	// single operation means only the final layout is ever measured.

	editor.operation(() => {
		clearDecorations(editor, state);

		for (const token of state.tokens) {
			const revealed =
				token.type !== 'sound' &&
				![
					'item',
					'itemgate',
					'itemgateend',
					'gamestart',
					'sheet',
					'sheetopen',
					'sheetclose'
				].includes(token.type) &&
				revealableTypes(token.type) &&
				isRevealed(token, selections, editor);
			const mark = (
				from: number,
				to: number,
				options: CodeMirror.TextMarkerOptions
			) => {
				if (to > from) {
					state.marks.push(doc.markText(pos(from), pos(to), options));
				}
			};
			const markers = (className: string) =>
				token.markers?.forEach(([from, to]) =>
					mark(
						from,
						to,
						revealed
							? {className}
							: {replacedWith: hiddenWidget(), inclusiveLeft: false}
					)
				);

			switch (token.type) {
				case 'bold':
				case 'italic':
				case 'strike':
				case 'underline':
					mark(token.from, token.to, {className: `visual-${token.type}`});
					markers('visual-syntax');
					break;

				case 'heading': {
					const line = doc.getLineHandle(pos(token.from).line);
					const className = `visual-heading visual-heading-${token.level}`;

					editor.addLineClass(line, 'wrap', className);
					state.lineClasses.push({line, className});
					markers('visual-syntax');
					break;
				}

				case 'hr':
					if (!revealed) {
						mark(token.from, token.to, {replacedWith: hrWidget(editor, token)});
					}
					break;

				case 'link':
					if (revealed) {
						mark(token.from, token.to, {className: 'visual-link-source'});
					} else {
						mark(token.from, token.to, {
							replacedWith: linkWidget(editor, token, state.options),
							handleMouseEvents: false
						});
					}
					break;

				case 'image':
					{
						const src = token.src ?? '';
						const occurrence = usedImageKeys.get(src) ?? 0;

						usedImageKeys.set(src, occurrence + 1);

						if (revealed) {
							mark(token.from, token.to, {className: 'visual-image-source'});
						} else {
							mark(token.from, token.to, {
								replacedWith: imageChip(editor, token)
							});
						}

						if (token.to > token.from) {
							state.marks.push(
								doc.addLineWidget(
									pos(token.to).line,
									imageWidget(editor, token, state, occurrence),
									{coverGutter: false, noHScroll: true}
								)
							);
						}
					}
					break;

				case 'sound':
					// Always shown as a chip, which is removed as a whole with its
					// × button or with Backspace and Delete.
					mark(token.from, token.to, {
						replacedWith: soundWidget(editor, token, state.options),
						atomic: true,
						handleMouseEvents: false
					});
					break;

				case 'sheet':
				case 'sheetopen':
				case 'sheetclose':
				case 'item':
				case 'itemgate':
				case 'itemgateend':
				case 'gamestart':
					mark(token.from, token.to, {
						replacedWith: itemWidget(editor, token, state.options),
						atomic: true,
						handleMouseEvents: false
					});
					break;

				case 'macro':
					mark(token.from, token.to, {className: 'visual-macro'});
					break;

				case 'hook':
					token.markers?.forEach(([from, to]) =>
						mark(from, to, {className: 'visual-hook'})
					);
					break;

				case 'variable':
					mark(token.from, token.to, {className: 'visual-variable'});
					break;

				case 'comment':
					mark(token.from, token.to, {className: 'visual-comment'});
					break;
			}
		}
	});

	state.revealedKey = revealedKey(state.tokens, selections, editor);
}

function retokenize(editor: CodeMirror.Editor, state: VisualState) {
	state.tokens = tokenizeVisualMarkup(editor.getValue(), state.options.dialect);
	decorate(editor, state);
}

/**
 * Turns on visual decorations for an editor, or updates their options if
 * they're already on.
 */
export function enableVisualDecorations(
	editor: CodeMirror.Editor,
	options: VisualDecorationOptions
) {
	const state = getState(editor);

	if (state) {
		// Images are cached by their resolved address, so they can be kept:
		// throwing them away makes every picture reload and, for a moment,
		// take no room, which moves the scroll position of long passages.

		state.options = options;
		retokenize(editor, state);
		return;
	}

	const newState: VisualState = {
		imageCache: new Map(),
		lineClasses: [],
		marks: [],
		options,
		revealedKey: '',
		tokens: [],
		onChange: () => {
			// Retokenize right away so that the view doesn't lag behind typing.
			retokenize(editor, newState);
		},
		onCursor: () => {
			// Only redecorate when the set of tokens being edited changes.

			const key = revealedKey(
				newState.tokens,
				selectionIndexes(editor),
				editor
			);

			if (key !== newState.revealedKey) {
				decorate(editor, newState);
			}
		}
	};

	(editor as any).state[stateKey] = newState;
	editor.on('changes', newState.onChange);
	editor.on('cursorActivity', newState.onCursor);
	editor.getWrapperElement().classList.add('visual-editor');
	retokenize(editor, newState);
}

/**
 * Removes visual decorations from an editor.
 */
export function disableVisualDecorations(editor: CodeMirror.Editor) {
	const state = getState(editor);

	if (!state) {
		return;
	}

	clearDecorations(editor, state);
	editor.off('changes', state.onChange);
	editor.off('cursorActivity', state.onCursor);
	editor.getWrapperElement().classList.remove('visual-editor');
	delete (editor as any).state[stateKey];
}
