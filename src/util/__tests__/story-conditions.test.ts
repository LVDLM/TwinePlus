import {
	buildCondition,
	conditionReferences,
	describeCondition,
	isValidCondition,
	normalizeCondition,
	parseCondition,
	renameInCondition
} from '../story-conditions';
import {itemGateOpen, itemUses, renameItemInText, findItemGates} from '../story-items';
import {renameAttributeInText, sheetUses} from '../story-sheet';

describe('conditions', () => {
	it('reads items, attributes and combinations', () => {
		expect(parseCondition("'Llave'")).toEqual({kind: 'item', name: 'Llave'});
		expect(parseCondition("'Magia' ≥ 8")).toEqual({
			kind: 'attribute',
			name: 'Magia',
			op: '≥',
			value: 8
		});
		expect(parseCondition("no 'A' o ('B' y 'C' ≤ 3)")).toMatchObject({kind: 'or'});
		expect(parseCondition('"Doble"')).toEqual({kind: 'item', name: 'Doble'});
	});

	it('rejects broken conditions', () => {
		['', "'A' y", "'A' 'B'", "('A'", "'A' ≥", "'A' ≥ 'B'", 'A', "'A", "'A' && 'B'"].forEach(
			text => expect(isValidCondition(text)).toBe(false)
		);
	});

	it('lists what a condition refers to', () => {
		expect(conditionReferences("'Llave' y ('Magia' ≥ 8 o no 'Espada')")).toEqual({
			items: ['Llave', 'Espada'],
			attributes: ['Magia']
		});
	});

	it('describes and builds', () => {
		expect(describeCondition("'Llave' && !'Espada' || 'Magia' >= 8")).toBe(
			'Llave y no Espada o Magia ≥ 8'
		);
		expect(describeCondition("'A' != 3 && 'B' == 2")).toBe('A ≠ 3 y B = 2');
		expect(normalizeCondition('\'A\' <= 2 && "B"')).toBe("'A' ≤ 2 y \"B\"".replace(/"/g, ''));
		expect(
			buildCondition(
				[
					{kind: 'tiene', name: 'Llave'},
					{kind: 'notiene', name: 'Espada'},
					{kind: 'atributo', name: 'Magia', op: '≥', value: 8}
				],
				'o'
			)
		).toBe("'Llave' o no 'Espada' o 'Magia' ≥ 8");
	});

	it('renames items and attributes separately', () => {
		const expression = "'Fuego' y 'Fuego' ≥ 3";

		expect(renameInCondition(expression, 'Fuego', 'Llama', 'item')).toBe(
			"'Llama' y 'Fuego' ≥ 3"
		);
		expect(renameInCondition(expression, 'Fuego', 'Llama', 'attribute')).toBe(
			"'Fuego' y 'Llama' ≥ 3"
		);
	});

	it('works as a gate in passages', () => {
		const text = `${itemGateOpen('si', "'Llave' && 'Magia' >= 8", true)}Abrir</span>`;

		expect(findItemGates(text)).toMatchObject([
			{gate: 'si', item: "'Llave' y 'Magia' ≥ 8", gray: true}
		]);
		expect(itemUses(text)).toEqual([['requiere', 'Llave']]);
		expect(sheetUses(text)).toEqual([['condicion', 'Magia']]);
		expect(findItemGates(renameItemInText(text, 'Llave', 'Clave'))[0].item).toBe(
			"'Clave' y 'Magia' ≥ 8"
		);
		expect(
			findItemGates(renameAttributeInText(text, 'Magia', 'Poder'))[0].item
		).toBe("'Llave' y 'Poder' ≥ 8");
	});
});
