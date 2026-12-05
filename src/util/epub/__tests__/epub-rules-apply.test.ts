import {parseItems} from '../../story-items';
import {defaultSheetTexts, parseSheet} from '../../story-sheet';
import {storyDefaults} from '../../../store/stories/defaults';
import {storyWithRules} from '../epub-rules-apply';

const itemTexts = {
	mochila: 'Mochila',
	vacia: 'Vacía',
	obtenido: 'Obtenido',
	perdido: 'Perdido',
	necesitas: 'Necesitas',
	cerrar: 'Cerrar',
	mapa: 'Mapa'
};

it('adds accepted attributes and starting items', () => {
	const story = {
		...storyDefaults(),
		id: 's1',
		passages: [{id: 'p1', text: 'Empieza.'}] as any,
		startPassage: 'p1'
	};
	const result = storyWithRules(
		story,
		[{nombre: 'Impacto', formula: '1d6+30', tope: true}],
		['Espada'],
		defaultSheetTexts,
		itemTexts
	);

	expect(parseSheet(result.script).map(a => a.nombre)).toEqual(['Impacto']);
	expect(parseItems(result.script).map(i => i.nombre)).toEqual(['Espada']);
	expect(result.passages[0].text).toMatch(/^<span data-objeto="dar"/);
	expect(result.passages[0].text).toContain('Empieza.');
});

it('leaves the story alone when nothing was accepted', () => {
	const story = {...storyDefaults(), id: 's1', passages: [], startPassage: ''};

	expect(storyWithRules(story, [], [], defaultSheetTexts, itemTexts)).toEqual(
		story
	);
});
