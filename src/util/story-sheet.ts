/*
The character sheet ("ficha") of a story: attributes with a formula for their
starting value, kept in the story JavaScript together with the engine that runs
them (see story-sheet-engine). Passages use invisible markers, as with sounds
and items:

	<span data-ficha="cambiar" data-atributo="Resistencia" data-valor="-2" data-id="a1"></span>
	<span data-prueba="Suerte" data-id="b2" data-gasta="1">
		<span data-resultado="exito">…</span><span data-resultado="fallo">…</span>
	</span>
	<span data-dados="2d6" data-id="c3"></span>
*/

import {Story} from '../store/stories';
import {conditionReferences, renameInCondition} from './story-conditions';
import {findItemGates, newMarkerId, safeItemName} from './story-items';
import {sheetEngineCode} from './story-sheet-engine';

export interface SheetAttribute {
	nombre: string;
	/** Starting value: a fixed number or dice such as "1d6+6". */
	formula: string;
	/** Whether the value can't go above its starting one. */
	tope: boolean;
}

/** Points the reader shares among some attributes when creating the character. */
export interface SheetShare {
	nombre: string;
	total: number;
	/** Least points each attribute of the group must get. */
	minimo: number;
	atributos: string[];
}

export interface SheetTexts {
	hoja: string;
	personaje: string;
	probar: string;
	tirar: string;
	sacado: string;
	exito: string;
	fallo: string;
	ahora: string;
	crear: string;
	nombre: string;
	empezar: string;
	notas: string;
	sinNombre: string;
	cerrar: string;
	otros: string;
	objetos: string;
	repartoFalta: string;
	repartoSobra: string;
	repartoOk: string;
	repartoMinimo: string;
	anadir: string;
	quitar: string;
}

export const defaultSheetTexts: SheetTexts = {
	hoja: 'Hoja de Aventura',
	personaje: 'Tu personaje',
	probar: 'Probar',
	tirar: 'Tirar',
	sacado: 'Has sacado',
	exito: 'Éxito',
	fallo: 'Fallo',
	ahora: 'ahora',
	crear: 'Crea tu personaje',
	nombre: 'Nombre',
	empezar: 'Empezar aventura',
	notas: 'Notas',
	sinNombre: 'aventurero',
	cerrar: 'Cerrar',
	otros: 'Otros atributos',
	objetos: 'Objetos',
	repartoFalta: '{nombre}: llevas {n} de {total} puntos. Te faltan {x}.',
	repartoSobra: '{nombre}: llevas {n} de {total} puntos. Te pasas en {x}.',
	repartoOk: '{nombre}: {total} puntos repartidos.',
	repartoMinimo: '{nombre}: cada una necesita al menos {min} punto(s).',
	anadir: 'Añadir',
	quitar: 'Quitar'
};

/** The texts shown to readers, translated with the editor's function. */
export function sheetTextsFrom(t: (key: string) => string): SheetTexts {
	const texts = {} as SheetTexts;

	for (const name of Object.keys(defaultSheetTexts) as (keyof SheetTexts)[]) {
		texts[name] = t(`dialogs.storySheet.texts.${name}`);
	}

	return texts;
}

export type SheetKind = 'cambiar' | 'dados' | 'prueba' | 'exito' | 'fallo';

export interface SheetMarker {
	from: number;
	to: number;
	kind: 'cambiar' | 'dados' | 'nombre';
	/** Attribute name, for changes. */
	attribute: string;
	/** Amount for changes, dice for rolls. */
	value: string;
}

export interface SheetBlock {
	openFrom: number;
	openTo: number;
	closeFrom: number;
	closeTo: number;
	kind: 'prueba' | 'exito' | 'fallo';
	attribute: string;
}

export const sheetBlockStart =
	'/* twine-ficha: inicio (generado por el editor de la ficha; no edites entre estas marcas) */';
export const sheetBlockEnd = '/* twine-ficha: fin */';

export const defaultTestDice = '2d6';

export function parseCreation(script: string) {
	return !/^window\.TwineFicha\.creacion = false;$/m.test(
		blockOf(script) ?? ''
	);
}

/** The attributes of the "Aventura sin fin" books. */
export const adventurePreset: SheetAttribute[] = [
	{nombre: 'Destreza', formula: '1d6+6', tope: true},
	{nombre: 'Resistencia', formula: '2d6+12', tope: true},
	{nombre: 'Suerte', formula: '1d6+6', tope: true}
];

export type SheetPieceType =
	| 'cabecera'
	| 'texto'
	| 'atributo'
	| 'contador'
	| 'casillas'
	| 'objetos'
	| 'notas'
	| 'imagen'
	| 'fijo'
	| 'grupo';

export const sheetPieceTypes: SheetPieceType[] = [
	'cabecera',
	'texto',
	'atributo',
	'contador',
	'casillas',
	'objetos',
	'notas',
	'imagen',
	'fijo',
	'grupo'
];

/** A block of the sheet's design. Which props matter depends on the type. */
export interface SheetPiece {
	id: string;
	tipo: SheetPieceType;
	/** Width in columns, from 1 to 12. */
	ancho: number;
	etiqueta?: string;
	titulo?: string;
	subtitulo?: string;
	imagen?: string;
	/** Key for the text of a "texto" block ("nombre" is the character's name). */
	clave?: string;
	atributo?: string;
	/** "caja" or "linea" for attributes; "casillas" or "barra" for counters. */
	estilo?: string;
	cantidad?: number;
	numeradas?: boolean;
	redondas?: boolean;
	grupo?: string;
	lineas?: number;
	filas?: number;
	texto?: string;
	/** Fields of each member of a "grupo" block, separated by commas. */
	campos?: string;
	/** Most members a "grupo" block allows, and how many it starts with. */
	maximo?: number;
	inicial?: number;
}

export type SheetBorder = 'caja' | 'doble' | 'sombra' | 'marco' | 'ninguno';
export type SheetFont = 'clasica' | 'comic' | 'retro' | 'limpia';

export interface SheetTheme {
	acento: string;
	fondo: string;
	tinta: string;
	borde: SheetBorder;
	fuente: SheetFont;
}

export interface SheetDesign {
	tema: SheetTheme;
	bloques: SheetPiece[];
}

export const sheetBorders: SheetBorder[] = ['caja', 'doble', 'sombra', 'marco', 'ninguno'];
export const sheetFonts: SheetFont[] = ['clasica', 'comic', 'retro', 'limpia'];

export const defaultTheme: SheetTheme = {
	acento: '#8b1a1a',
	fondo: '#fbf6e9',
	tinta: '#2a2118',
	borde: 'caja',
	fuente: 'clasica'
};

const colorPattern = /^#[0-9a-f]{6}$/i;

export function newPiece(tipo: SheetPieceType, props: Partial<SheetPiece> = {}): SheetPiece {
	const base: Record<SheetPieceType, Partial<SheetPiece>> = {
		cabecera: {ancho: 12, titulo: ''},
		texto: {ancho: 6, etiqueta: ''},
		atributo: {ancho: 4, estilo: 'caja'},
		contador: {ancho: 6, estilo: 'casillas'},
		casillas: {ancho: 6, cantidad: 10, numeradas: true, redondas: true},
		objetos: {ancho: 6, lineas: 4},
		notas: {ancho: 12, filas: 5},
		imagen: {ancho: 6},
		fijo: {ancho: 12, texto: ''},
		grupo: {ancho: 12, maximo: 6, inicial: 1, campos: 'Nombre'}
	};

	return {id: newMarkerId(), tipo, ancho: 12, ...base[tipo], ...props};
}

/** The design of a story whose author hasn't made one: a simple sheet. */
export function defaultDesign(
	attributes: SheetAttribute[],
	texts: SheetTexts = defaultSheetTexts
): SheetDesign {
	const width = attributes.length > 0 && attributes.length <= 3 ? 4 : 6;

	return {
		tema: {...defaultTheme},
		bloques: [
			newPiece('cabecera', {titulo: texts.hoja}),
			newPiece('texto', {etiqueta: texts.nombre, clave: 'nombre', ancho: 12}),
			...attributes.map(a => newPiece('atributo', {atributo: a.nombre, ancho: width})),
			newPiece('objetos', {etiqueta: texts.objetos}),
			newPiece('notas', {etiqueta: texts.notas, ancho: 6})
		]
	};
}

function cleanText(value: unknown, max = 400) {
	return typeof value === 'string' ? value.substring(0, max) : undefined;
}

function cleanPiece(raw: Partial<SheetPiece>): SheetPiece | undefined {
	if (!raw || !sheetPieceTypes.includes(raw.tipo as SheetPieceType)) {
		return undefined;
	}

	const number = (value: unknown, min: number, max: number) =>
		typeof value === 'number' && isFinite(value)
			? Math.max(min, Math.min(max, Math.round(value)))
			: undefined;
	const piece: SheetPiece = {
		id: cleanText(raw.id, 40) || newMarkerId(),
		tipo: raw.tipo as SheetPieceType,
		ancho: number(raw.ancho, 1, 12) ?? 12
	};
	const texts = ['etiqueta', 'titulo', 'subtitulo', 'clave', 'atributo', 'estilo', 'grupo', 'texto', 'campos'] as const;

	for (const key of texts) {
		const value = cleanText(raw[key], key === 'texto' ? 2000 : 200);

		if (value !== undefined) {
			piece[key] = value;
		}
	}

	if (typeof raw.imagen === 'string') {
		piece.imagen = raw.imagen;
	}

	for (const [key, min, max] of [['cantidad', 1, 60], ['lineas', 1, 30], ['filas', 2, 30], ['maximo', 1, 30], ['inicial', 0, 30]] as const) {
		const value = number(raw[key], min, max);

		if (value !== undefined) {
			piece[key] = value;
		}
	}

	for (const key of ['numeradas', 'redondas'] as const) {
		if (typeof raw[key] === 'boolean') {
			piece[key] = raw[key];
		}
	}

	return piece;
}

export function cleanDesign(raw: Partial<SheetDesign> | undefined): SheetDesign | undefined {
	if (!raw || !Array.isArray(raw.bloques)) {
		return undefined;
	}

	const theme = (raw.tema ?? {}) as Partial<SheetTheme>;

	return {
		tema: {
			acento: colorPattern.test(theme.acento ?? '') ? (theme.acento as string) : defaultTheme.acento,
			fondo: colorPattern.test(theme.fondo ?? '') ? (theme.fondo as string) : defaultTheme.fondo,
			tinta: colorPattern.test(theme.tinta ?? '') ? (theme.tinta as string) : defaultTheme.tinta,
			borde: sheetBorders.includes(theme.borde as SheetBorder) ? (theme.borde as SheetBorder) : defaultTheme.borde,
			fuente: sheetFonts.includes(theme.fuente as SheetFont) ? (theme.fuente as SheetFont) : defaultTheme.fuente
		},
		bloques: raw.bloques
			.map(piece => cleanPiece(piece))
			.filter((piece): piece is SheetPiece => piece !== undefined)
	};
}

function designStatement(design: SheetDesign) {
	// Embedded images are long, so data URIs are split over short lines of the
	// script (a backslash at the end of a line continues a string).

	const text = json(design).replace(/"data:[^"]*"/g, uri =>
		(uri.match(/.{1,160}/g) as string[]).join('\\\n')
	);

	return `window.TwineFicha.diseno = ${text};`;
}

export function parseDesign(script: string): SheetDesign | undefined {
	const match = /^window\.TwineFicha\.diseno = (\{[\s\S]*?\});$/m.exec(
		blockOf(script) ?? ''
	);

	if (!match) {
		return undefined;
	}

	try {
		return cleanDesign(JSON.parse(match[1].replace(/\\\n/g, '')));
	} catch {
		return undefined;
	}
}

export const storySheetDesign = (story: Pick<Story, 'script'>) =>
	parseDesign(story.script) ?? defaultDesign(parseSheet(story.script));

function json(value: unknown) {
	return JSON.stringify(value).replace(/<\//g, '<\\/');
}

function blockOf(script: string) {
	const start = script.indexOf(sheetBlockStart);
	const end = script.indexOf(sheetBlockEnd);

	return start === -1 || end === -1 || end < start
		? undefined
		: script.substring(start, end);
}

/** Whether a formula is a number or dice like 2d6, 1d6+6 or d10-1. */
export function isValidFormula(formula: string) {
	return /^\s*(\d+|\d*d\d+\s*([+-]\s*\d+)?)\s*$/i.test(formula);
}

/** The lowest and highest results of a formula, or undefined if invalid. */
export function formulaRange(formula: string): [number, number] | undefined {
	const match = /^\s*(?:(\d+)|(\d*)d(\d+)\s*(?:([+-])\s*(\d+))?)\s*$/i.exec(
		formula
	);

	if (!match) {
		return undefined;
	}

	if (match[1] !== undefined) {
		return [Number(match[1]), Number(match[1])];
	}

	const count = match[2] ? Number(match[2]) : 1;
	const sides = Number(match[3]);
	const bonus = match[5] ? Number(match[5]) * (match[4] === '-' ? -1 : 1) : 0;

	return [Math.max(0, count + bonus), Math.max(0, count * sides + bonus)];
}

export function parseShares(script: string): SheetShare[] {
	const match = /^window\.TwineFicha\.repartos = (\[.*\]);$/m.exec(
		blockOf(script) ?? ''
	);

	if (!match) {
		return [];
	}

	try {
		return (JSON.parse(match[1]) as Partial<SheetShare>[])
			.filter(r => typeof r.nombre === 'string' && Array.isArray(r.atributos))
			.map(r => ({
				nombre: r.nombre as string,
				total: Math.max(0, Math.floor(Number(r.total) || 0)),
				minimo: Math.max(0, Math.floor(Number(r.minimo) || 0)),
				atributos: (r.atributos as unknown[]).filter(
					(a): a is string => typeof a === 'string'
				)
			}));
	} catch {
		return [];
	}
}

/** Keeps the shares that still make sense for the attributes there are. */
export function cleanShares(shares: SheetShare[], attributes: SheetAttribute[]) {
	const names = new Set(attributes.map(a => a.nombre));
	const used = new Set<string>();

	return shares
		.map(share => ({
			...share,
			atributos: share.atributos.filter(name => {
				if (!names.has(name) || used.has(name)) {
					return false;
				}

				used.add(name);
				return true;
			})
		}))
		.filter(share => share.atributos.length >= 2 && share.total > 0);
}

export function parseSheet(script: string): SheetAttribute[] {
	const match = /^window\.TwineFicha\.atributos = (\[.*\]);$/m.exec(
		blockOf(script) ?? ''
	);

	if (!match) {
		return [];
	}

	try {
		return (JSON.parse(match[1]) as Partial<SheetAttribute>[])
			.filter(a => typeof a.nombre === 'string')
			.map(a => ({
				nombre: a.nombre as string,
				formula: typeof a.formula === 'string' ? a.formula : '0',
				tope: a.tope !== false
			}));
	} catch {
		return [];
	}
}

export function parseTestDice(script: string) {
	return (
		/^window\.TwineFicha\.prueba = "([^"]*)";$/m.exec(
			blockOf(script) ?? ''
		)?.[1] ?? defaultTestDice
	);
}

export function parseSheetId(script: string) {
	return /^window\.TwineFicha = \{id: "([^"]*)"/m.exec(
		blockOf(script) ?? ''
	)?.[1];
}

export const storySheet = (story: Pick<Story, 'script'>) =>
	parseSheet(story.script);

export function sheetBlock(
	attributes: SheetAttribute[],
	testDice = defaultTestDice,
	texts: SheetTexts = defaultSheetTexts,
	id = newMarkerId() + newMarkerId(),
	creation = true,
	design: SheetDesign = defaultDesign(attributes, texts),
	shares: SheetShare[] = []
) {
	return [
		sheetBlockStart,
		`window.TwineFicha = {id: ${json(id)}, atributos: [], textos: ${json(texts)}};`,
		`window.TwineFicha.prueba = ${json(testDice)};`,
		`window.TwineFicha.creacion = ${creation};`,
		`window.TwineFicha.atributos = ${json(attributes)};`,
		`window.TwineFicha.repartos = ${json(cleanShares(shares, attributes))};`,
		designStatement(design),
		sheetEngineCode,
		sheetBlockEnd
	].join('\n');
}

/** Replaces the sheet's block of the script; no attributes removes it. */
export function scriptWithSheet(
	script: string,
	attributes: SheetAttribute[],
	testDice?: string,
	texts?: SheetTexts,
	creation = parseCreation(script),
	design: SheetDesign | undefined = parseDesign(script),
	shares: SheetShare[] = parseShares(script)
) {
	const start = script.indexOf(sheetBlockStart);
	const end = script.indexOf(sheetBlockEnd);
	const block =
		attributes.length > 0
			? sheetBlock(
				attributes,
				testDice,
				texts,
				parseSheetId(script),
				creation,
				design ?? defaultDesign(attributes, texts),
				shares
			)
			: '';

	if (start !== -1 && end !== -1 && end > start) {
		const before = script.substring(0, start);
		const after = script.substring(end + sheetBlockEnd.length);

		return block
			? before + block + after
			: (before.replace(/\s+$/, '') + after.replace(/^\s+/, '\n')).trim();
	}

	if (!block) {
		return script;
	}

	return script.trim() === ''
		? block
		: `${block}\n\n${script.replace(/^\s+/, '')}`;
}

/** Rebuilds the block with the current engine in stories with an old one. */
export function scriptWithCurrentSheetEngine(
	script: string,
	texts?: SheetTexts
) {
	if (!script.includes(sheetBlockStart) || script.includes(sheetEngineCode)) {
		return undefined;
	}

	const attributes = parseSheet(script);

	return attributes.length === 0
		? undefined
		: scriptWithSheet(script, attributes, parseTestDice(script), texts);
}

export function uniqueAttributeName(name: string, existing: string[]) {
	const taken = new Set(existing.map(n => n.toLowerCase()));
	const base = safeItemName(name) || 'Atributo';
	let result = base;
	let suffix = 2;

	while (taken.has(result.toLowerCase())) {
		result = `${base} ${suffix++}`;
	}

	return result;
}

/** Marker that changes an attribute, once. Amount like "-2", "+1" or "-1d6". */
export function sheetChangeMarker(
	attribute: string,
	amount: string,
	id = newMarkerId()
) {
	return `<span data-ficha="cambiar" data-atributo="${safeItemName(attribute)}" data-valor="${amount.replace(/[^0-9d+\-\s]/gi, '').trim()}" data-id="${id}"></span>`;
}

export function sheetDiceMarker(dice: string, id = newMarkerId()) {
	return `<span data-dados="${dice.replace(/[^0-9d+\-\s]/gi, '').trim()}" data-id="${id}"></span>`;
}

export function sheetNameMarker() {
	return '<span data-jugador="nombre">aventurero</span>';
}

/** A test with a text for each result, ready to be edited. */
export function sheetTest(
	attribute: string,
	spend: boolean,
	success: string,
	failure: string,
	id = newMarkerId()
) {
	return (
		`<span data-prueba="${safeItemName(attribute)}" data-id="${id}"${spend ? ' data-gasta="1"' : ''}>` +
		`<span data-resultado="exito">${success}</span>` +
		`<span data-resultado="fallo">${failure}</span></span>`
	);
}

function attribute(tag: string, name: string) {
	return new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag)?.[1];
}

export function findSheetMarkers(text: string): SheetMarker[] {
	if (
		!text.includes('data-ficha') &&
		!text.includes('data-dados') &&
		!text.includes('data-jugador')
	) {
		return [];
	}

	const regexp =
		/<span\b[^>]*\bdata-(?:ficha\s*=\s*"cambiar"|dados\s*=\s*"[^"]*"|jugador\s*=\s*"nombre")[^>]*>[^<]*<\/span>/gi;
	const result: SheetMarker[] = [];
	let match: RegExpExecArray | null;

	while ((match = regexp.exec(text))) {
		const dice = attribute(match[0], 'data-dados');

		result.push({
			from: match.index,
			to: match.index + match[0].length,
			kind:
				dice !== undefined
					? 'dados'
					: attribute(match[0], 'data-jugador') !== undefined
						? 'nombre'
						: 'cambiar',
			attribute: attribute(match[0], 'data-atributo') ?? '',
			value: dice ?? attribute(match[0], 'data-valor') ?? ''
		});
	}

	return result;
}

/** Finds tests and their results, pairing each opening tag with its closing. */
export function findSheetBlocks(text: string): SheetBlock[] {
	if (!text.includes('data-prueba') && !text.includes('data-resultado')) {
		return [];
	}

	const result: SheetBlock[] = [];
	const opening =
		/<span\b[^>]*\bdata-(?:prueba\s*=\s*"([^"]*)"|resultado\s*=\s*"(exito|fallo)")[^>]*>/gi;
	const tags = /<(\/?)span\b[^>]*>/gi;
	let match: RegExpExecArray | null;

	while ((match = opening.exec(text))) {
		let depth = 1;

		tags.lastIndex = match.index + match[0].length;

		let tag: RegExpExecArray | null;

		while ((tag = tags.exec(text))) {
			depth += tag[1] ? -1 : 1;

			if (depth === 0) {
				result.push({
					openFrom: match.index,
					openTo: match.index + match[0].length,
					closeFrom: tag.index,
					closeTo: tag.index + tag[0].length,
					kind:
						match[1] !== undefined
							? 'prueba'
							: (match[2].toLowerCase() as 'exito' | 'fallo'),
					attribute: match[1] ?? ''
				});
				break;
			}
		}
	}

	return result;
}

export type SheetUse = 'cambiar' | 'prueba' | 'dados' | 'condicion' | 'nombre';

/** The uses of the sheet in a passage: [use, attribute or dice]. */
export function sheetUses(text: string): [SheetUse, string][] {
	return [
		...findSheetMarkers(text).map(
			m =>
				[m.kind, m.kind === 'dados' ? m.value : m.attribute] as [
					SheetUse,
					string
				]
		),
		...findSheetBlocks(text)
			.filter(block => block.kind === 'prueba')
			.map(block => ['prueba', block.attribute] as [SheetUse, string]),
		...(text.includes('data-si')
			? findItemGates(text)
					.filter(gate => gate.gate === 'si')
					.flatMap(gate =>
						conditionReferences(gate.item).attributes.map(
							name => ['condicion', name] as [SheetUse, string]
						)
					)
			: [])
	];
}

export const sheetUseSymbols: Record<SheetUse, string> = {
	cambiar: '❤',
	prueba: '🎲',
	dados: '🎲',
	condicion: '🔀',
	nombre: '👤'
};

/** Previews: markers vanish, tests show their texts. */
export function textWithSheetSymbols(text: string, symbol = '') {
	if (
		!text.includes('data-ficha') &&
		!text.includes('data-dados') &&
		!text.includes('data-jugador') &&
		!text.includes('data-prueba') &&
		!text.includes('data-resultado')
	) {
		return text;
	}

	let result = text
		.replace(
			/<span\b[^>]*\bdata-(?:ficha|dados)\s*=\s*"[^"]*"[^>]*>\s*<\/span>/gi,
			symbol
		)
		.replace(
			/<span\b[^>]*\bdata-jugador\s*=\s*"nombre"[^>]*>[^<]*<\/span>/gi,
			'…'
		);

	// Remove every tag from the end, so earlier positions stay valid.

	const ranges = findSheetBlocks(result).flatMap(block => [
		[block.openFrom, block.openTo],
		[block.closeFrom, block.closeTo]
	]);

	ranges.sort((a, b) => b[0] - a[0]);

	for (const [from, to] of ranges) {
		result = result.substring(0, from) + result.substring(to);
	}

	return result;
}

/** Renames an attribute in the markers of passage text. */
export function renameAttributeInText(text: string, from: string, to: string) {
	text = text.replace(
		/(<span\b[^>]*\bdata-si\s*=\s*")([^"]*)("[^>]*>)/gi,
		(_, start, expression, end) =>
			start + renameInCondition(expression, from, to, 'attribute') + end
	);

	return text.replace(
		/<span\b[^>]*\bdata-(?:atributo|prueba)\s*=\s*"[^"]*"[^>]*>/gi,
		tag =>
			attribute(tag, 'data-atributo') === from ||
			attribute(tag, 'data-prueba') === from
				? tag.replace(
						/(data-(?:atributo|prueba)\s*=\s*")[^"]*"/i,
						(_, start) => `${start}${to}"`
					)
				: tag
	);
}

/** How many passages use each attribute. */
export function sheetUsage(story: Pick<Story, 'passages'>) {
	const usage = new Map<string, number>();

	for (const passage of story.passages) {
		new Set(
			sheetUses(passage.text)
				.filter(([use]) => use !== 'dados' && use !== 'nombre')
				.map(([, name]) => name)
		).forEach(name => usage.set(name, (usage.get(name) ?? 0) + 1));
	}

	return usage;
}

/** IDs of passages that use the sheet, optionally of one attribute. */
export function passagesWithSheet(
	story: Pick<Story, 'passages'>,
	attributeName?: string
) {
	return story.passages
		.filter(passage =>
			sheetUses(passage.text).some(([use, name]) =>
				attributeName === undefined
					? true
					: use !== 'dados' && use !== 'nombre' && name === attributeName
			)
		)
		.map(passage => passage.id);
}
