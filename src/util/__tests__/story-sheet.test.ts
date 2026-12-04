import {
	adventurePreset,
	findSheetBlocks,
	findSheetMarkers,
	formulaRange,
	isValidFormula,
	parseCreation,
	parseSheet,
	parseTestDice,
	passagesWithSheet,
	renameAttributeInText,
	scriptWithCurrentSheetEngine,
	scriptWithSheet,
	sheetChangeMarker,
	sheetDiceMarker,
	sheetNameMarker,
	sheetTest,
	sheetUsage,
	textWithSheetSymbols
} from '../story-sheet';

describe('story sheet', () => {
	it('stores attributes in the script and reads them back', () => {
		const script = scriptWithSheet('var x = 1;', adventurePreset, '2d6');

		expect(script).toContain('var x = 1;');
		expect(parseSheet(script)).toEqual(adventurePreset);
		expect(parseTestDice(script)).toBe('2d6');
		expect(() => new Function(script)).not.toThrow();
	});

	it('replaces its block and removes it when empty', () => {
		const first = scriptWithSheet('var x = 1;', adventurePreset);
		const second = scriptWithSheet(first, [adventurePreset[0]], '1d6');

		expect(parseSheet(second)).toEqual([adventurePreset[0]]);
		expect(parseTestDice(second)).toBe('1d6');
		expect(scriptWithSheet(second, [])).toBe('var x = 1;');
	});

	it('validates formulas', () => {
		expect(['7', '1d6', 'd6', '2d6+12', '1d6 - 1'].every(isValidFormula)).toBe(true);
		expect(['', 'abc', '2d', '1d6+'].some(isValidFormula)).toBe(false);
		expect(formulaRange('2d6+12')).toEqual([14, 24]);
		expect(formulaRange('7')).toEqual([7, 7]);
		expect(formulaRange('x')).toBeUndefined();
	});

	it('writes and finds markers and tests', () => {
		const text =
			sheetChangeMarker('Resistencia', '-1d6', 'a') +
			sheetDiceMarker('2d6', 'b') +
			sheetTest('Suerte', true, 'Bien <span>x</span>', 'Mal', 'c');

		expect(findSheetMarkers(text).map(m => [m.kind, m.attribute, m.value])).toEqual([
			['cambiar', 'Resistencia', '-1d6'],
			['dados', '', '2d6']
		]);
		expect(findSheetBlocks(text).map(b => [b.kind, b.attribute])).toEqual([
			['prueba', 'Suerte'],
			['exito', ''],
			['fallo', '']
		]);
		expect(textWithSheetSymbols(text)).toBe('Bien <span>x</span>Mal');
	});

	it('counts and finds uses, and renames attributes', () => {
		const story = {
			passages: [
				{id: '1', text: sheetChangeMarker('Suerte', '1')},
				{id: '2', text: sheetTest('Suerte', false, 'a', 'b') + sheetDiceMarker('1d6')},
				{id: '3', text: 'nada'}
			]
		} as any;

		expect(sheetUsage(story).get('Suerte')).toBe(2);
		expect(passagesWithSheet(story)).toEqual(['1', '2']);
		expect(passagesWithSheet(story, 'Suerte')).toEqual(['1', '2']);
		expect(passagesWithSheet(story, 'Otra')).toEqual([]);

		const renamed = renameAttributeInText(story.passages[1].text, 'Suerte', 'Fortuna');

		expect(findSheetBlocks(renamed)[0].attribute).toBe('Fortuna');
	});

	it('rebuilds the block only if the engine is old', () => {
		const current = scriptWithSheet('var x;', adventurePreset);
		const old = current.replace('var scheduled = false;', 'var scheduled = true;');

		expect(old).not.toBe(current);
		expect(scriptWithCurrentSheetEngine(current)).toBeUndefined();
		expect(scriptWithCurrentSheetEngine(old)).toBe(current);
	});

	it('remembers whether the reader fills in the sheet', () => {
		const script = scriptWithSheet('', adventurePreset);

		expect(parseCreation(script)).toBe(true);
		expect(parseCreation(scriptWithSheet(script, adventurePreset, '2d6', undefined, false))).toBe(false);
		expect(parseCreation('var x;')).toBe(true);
		expect(() => new Function(scriptWithSheet('', adventurePreset, '2d6', undefined, false))).not.toThrow();
	});

	it('finds the name marker and keeps it out of the usage counts', () => {
		const text = `Hola, ${sheetNameMarker()}.`;

		expect(findSheetMarkers(text).map(m => m.kind)).toEqual(['nombre']);
		expect(textWithSheetSymbols(text)).toBe('Hola, ….');
		expect(sheetUsage({passages: [{text}]} as any).size).toBe(0);
	});
});
