import {
	cleanShares,
	parseShares,
	adventurePreset,
	cleanDesign,
	defaultDesign,
	newPiece,
	parseDesign,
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
		const rebuilt = scriptWithCurrentSheetEngine(old) as string;

		expect(scriptWithCurrentSheetEngine(rebuilt)).toBeUndefined();
		expect(parseDesign(rebuilt)).toEqual(parseDesign(current));
		expect(parseSheet(rebuilt)).toEqual(adventurePreset);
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

	it('stores the design with the sheet and reads it back', () => {
		const design = defaultDesign(adventurePreset);
		const image = `data:image/png;base64,${'QUJD'.repeat(300)}`;

		design.bloques.push(newPiece('imagen', {imagen: image}));

		const script = scriptWithSheet('var x;', adventurePreset, '2d6', undefined, true, design);

		expect(parseDesign(script)).toEqual(design);
		expect(/(QUJD){45,}/.test(script)).toBe(false);
		expect(() => new Function(script)).not.toThrow();
		expect(parseSheet(script)).toEqual(adventurePreset);
	});

	it('keeps the design when attributes change and builds one if missing', () => {
		const first = scriptWithSheet('', adventurePreset);
		const design = parseDesign(first);

		expect(design?.bloques.some(b => b.tipo === 'atributo')).toBe(true);
		expect(parseDesign(scriptWithSheet(first, [adventurePreset[0]]))).toEqual(design);
		expect(parseDesign('var x;')).toBeUndefined();
	});

	it('cleans designs from damaged scripts', () => {
		const cleaned = cleanDesign({
			tema: {acento: 'red', borde: 'raro'} as never,
			bloques: [
				{tipo: 'nada'} as never,
				{id: 'a', tipo: 'casillas', ancho: 99, cantidad: -4} as never
			]
		});

		expect(cleaned?.tema.acento).toBe('#8b1a1a');
		expect(cleaned?.tema.borde).toBe('caja');
		expect(cleaned?.bloques).toEqual([
			{id: 'a', tipo: 'casillas', ancho: 12, cantidad: 1}
		]);
		expect(cleanDesign(undefined)).toBeUndefined();
	});
});

describe('point sharing', () => {
	const attributes = [
		{nombre: 'Lucha', formula: '3', tope: true},
		{nombre: 'Observación', formula: '3', tope: true},
		{nombre: 'Esfuerzo', formula: '3', tope: true}
	];
	const shares = [
		{
			nombre: 'Habilidad',
			total: 9,
			minimo: 1,
			atributos: ['Lucha', 'Observación', 'Esfuerzo']
		}
	];

	it('is stored with the sheet and read back', () => {
		const script = scriptWithSheet('', attributes, undefined, undefined, true, undefined, shares);

		expect(parseShares(script)).toEqual(shares);
		// Rebuilding the sheet keeps it.
		expect(parseShares(scriptWithSheet(script, attributes))).toEqual(shares);
	});

	it('drops groups that no longer make sense', () => {
		expect(
			cleanShares(shares, [attributes[0], attributes[1]])[0].atributos
		).toEqual(['Lucha', 'Observación']);
		expect(cleanShares(shares, [attributes[0]])).toEqual([]);
	});
});
