/*
Editing commands used by the visual passage editor toolbar and shortcuts.
*/

import CodeMirror from 'codemirror';

/**
 * Wraps each selection in a marker (e.g. '' for bold), or unwraps it if it's
 * already wrapped. With no selection, inserts the markers around a
 * placeholder-free cursor.
 */
export function toggleWrap(editor: CodeMirror.Editor, marker: string) {
	const doc = editor.getDoc();

	editor.operation(() => {
		const ranges = doc.listSelections().map(range => {
			const fromIndex = Math.min(
				doc.indexFromPos(range.anchor),
				doc.indexFromPos(range.head)
			);
			const toIndex = Math.max(
				doc.indexFromPos(range.anchor),
				doc.indexFromPos(range.head)
			);

			return {fromIndex, toIndex};
		});
		const newSelections: {anchor: CodeMirror.Position; head: CodeMirror.Position}[] =
			[];

		// Work backwards so earlier offsets stay valid.

		for (const {fromIndex, toIndex} of [...ranges].reverse()) {
			const value = doc.getValue();
			const selected = value.substring(fromIndex, toIndex);
			const before = value.substring(fromIndex - marker.length, fromIndex);
			const after = value.substring(toIndex, toIndex + marker.length);

			if (
				selected.length >= marker.length * 2 &&
				selected.startsWith(marker) &&
				selected.endsWith(marker)
			) {
				// Selection includes markers: remove them.

				const inner = selected.substring(
					marker.length,
					selected.length - marker.length
				);

				doc.replaceRange(inner, doc.posFromIndex(fromIndex), doc.posFromIndex(toIndex));
				newSelections.unshift({
					anchor: doc.posFromIndex(fromIndex),
					head: doc.posFromIndex(fromIndex + inner.length)
				});
			} else if (before === marker && after === marker) {
				// Markers surround the selection: remove them.

				doc.replaceRange(
					'',
					doc.posFromIndex(toIndex),
					doc.posFromIndex(toIndex + marker.length)
				);
				doc.replaceRange(
					'',
					doc.posFromIndex(fromIndex - marker.length),
					doc.posFromIndex(fromIndex)
				);
				newSelections.unshift({
					anchor: doc.posFromIndex(fromIndex - marker.length),
					head: doc.posFromIndex(toIndex - marker.length)
				});
			} else {
				doc.replaceRange(
					marker + selected + marker,
					doc.posFromIndex(fromIndex),
					doc.posFromIndex(toIndex)
				);
				newSelections.unshift({
					anchor: doc.posFromIndex(fromIndex + marker.length),
					head: doc.posFromIndex(toIndex + marker.length)
				});
			}
		}

		doc.setSelections(newSelections);
	});
}

/**
 * Sets or removes a heading on the lines touched by the selection. Choosing the
 * level a line already has removes the heading.
 */
export function toggleHeading(
	editor: CodeMirror.Editor,
	marker: string,
	level: number
) {
	const doc = editor.getDoc();
	const prefix = marker.repeat(level) + ' ';
	const existing = new RegExp(`^\\${marker}{1,6}\\s*`);

	editor.operation(() => {
		const lines = new Set<number>();

		doc.listSelections().forEach(range => {
			const start = Math.min(range.anchor.line, range.head.line);
			const end = Math.max(range.anchor.line, range.head.line);

			for (let line = start; line <= end; line++) {
				lines.add(line);
			}
		});

		lines.forEach(line => {
			const text = doc.getLine(line);
			const match = existing.exec(text);

			if (match) {
				const sameLevel = match[0].trim() === marker.repeat(level);

				doc.replaceRange(
					sameLevel ? '' : prefix,
					{line, ch: 0},
					{line, ch: match[0].length}
				);
			} else {
				doc.replaceRange(prefix, {line, ch: 0});
			}
		});
	});
}

/**
 * Inserts text on its own line at the cursor.
 */
export function insertBlock(editor: CodeMirror.Editor, text: string) {
	const doc = editor.getDoc();
	const cursor = doc.getCursor('to');
	const line = doc.getLine(cursor.line);
	const needsNewlineBefore = line.trim() !== '';

	doc.replaceRange(
		(needsNewlineBefore ? '\n' : '') + text + '\n',
		needsNewlineBefore ? {line: cursor.line, ch: line.length} : {line: cursor.line, ch: 0}
	);
}
