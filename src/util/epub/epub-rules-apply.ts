import {Story} from '../../store/stories';
import {
	ItemTexts,
	itemMarker,
	parseItems,
	safeItemName,
	scriptWithItems
} from '../story-items';
import {
	SheetAttribute,
	SheetShare,
	SheetTexts,
	scriptWithSheet
} from '../story-sheet';

/**
 * Applies the rules an author accepted to an imported story: attributes go to
 * the character sheet, and the starting items are created and given in the
 * first passage. The start marker is added when the story is opened.
 */
export function storyWithRules(
	story: Story,
	attributes: SheetAttribute[],
	items: string[],
	sheetTexts: SheetTexts,
	itemTexts: ItemTexts,
	shares: SheetShare[] = []
): Story {
	let script = story.script;
	let passages = story.passages;

	if (attributes.length > 0) {
		script = scriptWithSheet(
			script,
			attributes,
			undefined,
			sheetTexts,
			undefined,
			undefined,
			shares
		);
	}

	const names = Array.from(
		new Set(items.map(item => safeItemName(item)).filter(Boolean))
	);

	if (names.length > 0) {
		const known = parseItems(script);

		script = scriptWithItems(
			script,
			[
				...known,
				...names
					.filter(name => !known.some(item => item.nombre === name))
					.map(nombre => ({nombre, descripcion: '', tipo: 'objeto' as const}))
			],
			itemTexts,
			[]
		);

		const markers = names.map(name => itemMarker('dar', name)).join('');

		passages = passages.map(passage =>
			passage.id === story.startPassage
				? {...passage, text: markers + passage.text}
				: passage
		);
	}

	return {...story, script, passages};
}
