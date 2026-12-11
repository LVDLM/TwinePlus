import {
	findItemGates,
	findItemMarkers,
	hasStartMarker,
	itemGateClose,
	itemGateOpen,
	itemMarker,
	itemUsage,
	parseItemGroups,
	parseItems,
	passagesWithItem,
	renameItemInText,
	safeItemName,
	scriptWithCurrentItemsEngine,
	scriptWithItems,
	startMarker,
	withoutStartMarker,
	textWithItemSymbols,
	uniqueItemName
} from '../story-items';

const items = [
	{
		nombre: 'Llave',
		descripcion: 'Una llave "oxidada"',
		tipo: 'objeto' as const,
		grupo: 'Equipo'
	},
	{
		nombre: 'Mapa de la cueva',
		descripcion: '',
		tipo: 'mapa' as const,
		grupo: 'Equipo',
		imagen: `data:image/png;base64,${'QUJD'.repeat(200)}`
	}
];
const groups = [
	{nombre: 'Equipo', fijo: true},
	{nombre: 'Armas', fijo: true},
	{nombre: 'Reliquias'}
];

describe('story items library', () => {
	it('stores items and groups in the script and reads them back', () => {
		const script = scriptWithItems('var x = 1;', items, undefined, groups);

		expect(script).toContain('var x = 1;');
		expect(parseItems(script)).toEqual(items);
		expect(parseItemGroups(script)).toEqual(groups);
		expect(() => new Function(script)).not.toThrow();
	});

	it('keeps the same ID when rebuilt and removes the block when empty', () => {
		const first = scriptWithItems('', items);
		const second = scriptWithItems(first, [items[0]]);

		expect(/TwineObjetos = \{id: "([^"]*)"/.exec(first)?.[1]).toBe(
			/TwineObjetos = \{id: "([^"]*)"/.exec(second)?.[1]
		);
		expect(scriptWithItems('var y;' + '\n' + second, [])).toContain('var y;');
		expect(scriptWithItems(second, [])).toBe('');
	});

	it('updates the engine only in old stories', () => {
		const current = scriptWithItems('var x;', items);
		const old = current.replace(
			'var button = null;',
			'var button = undefined;'
		);

		expect(old).not.toBe(current);
		expect(scriptWithCurrentItemsEngine(current)).toBeUndefined();
		expect(scriptWithCurrentItemsEngine(old)).toBe(current);
	});

	it('makes safe, unique names', () => {
		expect(safeItemName(' a "b" <c> ')).toBe('a b c');
		expect(uniqueItemName('Llave', ['llave', 'Llave 2'])).toBe('Llave 3');
	});
});

describe('item markers', () => {
	it('finds markers that give or take items', () => {
		const text = `${itemMarker('dar', 'Llave', 'a1')} y ${itemMarker('quitar', 'Mapa de la cueva', 'b2')}`;

		expect(findItemMarkers(text).map(m => [m.action, m.item, m.id])).toEqual([
			['dar', 'Llave', 'a1'],
			['quitar', 'Mapa de la cueva', 'b2']
		]);
	});

	it('finds gates, matching nested spans', () => {
		const text =
			`Antes ${itemGateOpen('requiere', 'Llave')}[[Abrir->45]] <span>x</span>${itemGateClose}` +
			` y ${itemGateOpen('excluye', 'Llave', true)}Sin llave${itemGateClose}`;
		const gates = findItemGates(text);

		expect(gates.map(g => [g.gate, g.item, g.gray])).toEqual([
			['requiere', 'Llave', false],
			['excluye', 'Llave', true]
		]);
		expect(text.substring(gates[0].openTo, gates[0].closeFrom)).toBe(
			'[[Abrir->45]] <span>x</span>'
		);
	});

	it('removes markers and gate tags from previews', () => {
		const text = `${startMarker}${itemMarker('dar', 'Llave')}Hola ${itemGateOpen('requiere', 'Llave')}ir${itemGateClose}`;

		expect(textWithItemSymbols(text)).toBe('Hola ir');
		expect(hasStartMarker(text)).toBe(true);
		expect(hasStartMarker('nada')).toBe(false);
	});

	it('renames items in markers and gates', () => {
		const text = `${itemMarker('dar', 'Llave', 'a')}${itemGateOpen('requiere', 'Llave')}x${itemGateClose}${itemMarker('dar', 'Otra', 'b')}`;
		const renamed = renameItemInText(text, 'Llave', 'Llave de oro');

		expect(findItemMarkers(renamed).map(m => m.item)).toEqual([
			'Llave de oro',
			'Otra'
		]);
		expect(findItemGates(renamed)[0].item).toBe('Llave de oro');
	});

	it('counts and finds passages that use each item', () => {
		const story = {
			passages: [
				{id: '1', text: itemMarker('dar', 'A')},
				{
					id: '2',
					text: `${itemGateOpen('requiere', 'A')}x${itemGateClose}${itemMarker('dar', 'B')}`
				},
				{id: '3', text: 'nada'}
			]
		} as any;

		expect(itemUsage(story).get('A')).toBe(2);
		expect(passagesWithItem(story, {item: 'B'})).toEqual(['2']);
		expect(passagesWithItem(story, {use: 'requiere'})).toEqual(['2']);
	});
});

describe('withoutStartMarker', () => {
	it('removes the start marker and keeps the rest of the text', () => {
		const text = `${startMarker}Portada\n\n${startMarker}`;

		expect(hasStartMarker(text)).toBe(true);
		expect(withoutStartMarker(text)).toBe('Portada\n\n');
		expect(hasStartMarker(withoutStartMarker(text))).toBe(false);
	});
});
