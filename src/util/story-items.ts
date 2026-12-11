/*
Items and maps ("objetos") for a story. As with sounds, the library lives in
the story JavaScript between markers, together with the engine that runs it
(see story-items-engine), and passages use invisible markers, so it works in
every story format that runs the story script:

	<span data-objeto="dar" data-item="Llave" data-id="a1b2c3"></span>
	<span data-requiere="Llave">[[Abrir la puerta->45]]</span>

Getting or losing an item happens once per marker (data-id), so going back to
a passage doesn't give the same item twice.
*/

import {Story} from '../store/stories';
import {
	conditionReferences,
	normalizeCondition,
	renameInCondition
} from './story-conditions';
import {itemsEngineCode} from './story-items-engine';

export type ItemKind = 'objeto' | 'mapa';
export type ItemAction = 'dar' | 'quitar';
export type ItemGate = 'requiere' | 'excluye' | 'si';

export interface StoryItem {
	/** Unique name; passages refer to the item by it. */
	nombre: string;
	descripcion: string;
	tipo: ItemKind;
	grupo?: string;
	/** Link or data URI of an image, shown for maps and in the backpack. */
	imagen?: string;
}

export interface ItemGroup {
	nombre: string;
	/** Groups every story has; they can't be removed. */
	fijo?: boolean;
}

export interface ItemTexts {
	mochila: string;
	vacia: string;
	obtenido: string;
	perdido: string;
	necesitas: string;
	cerrar: string;
	mapa: string;
}

export interface ItemMarker {
	from: number;
	to: number;
	action: ItemAction;
	item: string;
	id: string;
}

export interface ItemGateMarker {
	/** Range of the opening tag. */
	openFrom: number;
	openTo: number;
	/** Range of the closing tag. */
	closeFrom: number;
	closeTo: number;
	gate: ItemGate;
	item: string;
	/** Show the content disabled instead of hiding it. */
	gray: boolean;
}

export const itemsBlockStart =
	'/* twine-objetos: inicio (generado por el editor de objetos; no edites entre estas marcas) */';
export const itemsBlockEnd = '/* twine-objetos: fin */';

/** Marks the start of the story, where the reader's items are emptied. */
export const startMarker = '<span data-juego="inicio"></span>';

export const defaultItemTexts: ItemTexts = {
	mochila: 'Mochila',
	vacia: 'Aún no llevas nada.',
	obtenido: 'Has obtenido',
	perdido: 'Has perdido',
	necesitas: 'Necesitas',
	cerrar: 'Cerrar',
	mapa: 'Mapa'
};

export function defaultItemGroups(names: {
	equipo: string;
	armas: string;
	tesoros: string;
}): ItemGroup[] {
	return [
		{nombre: names.equipo, fijo: true},
		{nombre: names.armas, fijo: true},
		{nombre: names.tesoros, fijo: true}
	];
}

const dataLineLength = 160;

function json(value: unknown) {
	return JSON.stringify(value).replace(/<\//g, '<\\/');
}

/** Makes a name that is safe in an HTML attribute and in tags. */
export function safeItemName(name: string) {
	return name
		.replace(/["'<>&\\]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export function uniqueItemName(name: string, existing: string[]) {
	const taken = new Set(existing.map(n => n.toLowerCase()));
	const base = safeItemName(name) || 'Objeto';
	let result = base;
	let suffix = 2;

	while (taken.has(result.toLowerCase())) {
		result = `${base} ${suffix++}`;
	}

	return result;
}

/** A short random ID for a marker. */
export function newMarkerId() {
	return Math.random().toString(36).slice(2, 8);
}

function itemStatement(item: StoryItem) {
	let image = item.imagen === undefined ? undefined : json(item.imagen);

	if (image !== undefined && item.imagen!.startsWith('data:')) {
		const inner = image.slice(1, -1);
		const lines: string[] = [];

		for (let index = 0; index < inner.length; index += dataLineLength) {
			lines.push(inner.slice(index, index + dataLineLength));
		}

		image = `"${lines.join('\\\n')}"`;
	}

	return [
		'window.TwineObjetos.items.push({',
		`"nombre": ${json(item.nombre)},`,
		`"descripcion": ${json(item.descripcion)},`,
		`"tipo": ${json(item.tipo)},`,
		...(item.grupo !== undefined ? [`"grupo": ${json(item.grupo)},`] : []),
		...(image !== undefined ? [`"imagen": ${image},`] : []),
		'"fin": 1',
		'});'
	].join('\n');
}

function blockOf(script: string) {
	const start = script.indexOf(itemsBlockStart);
	const end = script.indexOf(itemsBlockEnd);

	return start === -1 || end === -1 || end < start
		? undefined
		: script.substring(start, end);
}

export function parseItems(script: string): StoryItem[] {
	const block = blockOf(script);

	if (!block) {
		return [];
	}

	const regexp = /^window\.TwineObjetos\.items\.push\((\{[\s\S]*?\n\})\);$/gm;
	const result: StoryItem[] = [];
	let match: RegExpExecArray | null;

	while ((match = regexp.exec(block))) {
		try {
			const data = JSON.parse(match[1].replace(/\\\n/g, ''));

			if (typeof data.nombre === 'string') {
				result.push({
					nombre: data.nombre,
					descripcion:
						typeof data.descripcion === 'string' ? data.descripcion : '',
					tipo: data.tipo === 'mapa' ? 'mapa' : 'objeto',
					...(typeof data.grupo === 'string' ? {grupo: data.grupo} : {}),
					...(typeof data.imagen === 'string' ? {imagen: data.imagen} : {})
				});
			}
		} catch {
			// Skip damaged items.
		}
	}

	return result;
}

export function parseItemGroups(script: string): ItemGroup[] {
	const match = /^window\.TwineObjetos\.grupos = (\[.*\]);$/m.exec(
		blockOf(script) ?? ''
	);

	if (!match) {
		return [];
	}

	try {
		return (JSON.parse(match[1]) as ItemGroup[])
			.filter(group => typeof group.nombre === 'string')
			.map(group => ({
				nombre: group.nombre,
				...(group.fijo ? {fijo: true} : {})
			}));
	} catch {
		return [];
	}
}

/** The ID that tells this story's items apart in the reader's storage. */
export function parseItemsId(script: string) {
	return /^window\.TwineObjetos = \{id: "([^"]*)"/m.exec(
		blockOf(script) ?? ''
	)?.[1];
}

export const storyItems = (story: Pick<Story, 'script'>) =>
	parseItems(story.script);
export const storyItemGroups = (story: Pick<Story, 'script'>) =>
	parseItemGroups(story.script);

export function itemsBlock(
	items: StoryItem[],
	texts: ItemTexts = defaultItemTexts,
	groups: ItemGroup[] = [],
	id = newMarkerId() + newMarkerId()
) {
	return [
		itemsBlockStart,
		`window.TwineObjetos = {id: ${json(id)}, items: [], textos: ${json(texts)}};`,
		`window.TwineObjetos.grupos = ${json(groups)};`,
		...items.map(itemStatement),
		itemsEngineCode,
		itemsBlockEnd
	].join('\n');
}

/**
 * Returns the script with its block of items replaced by a new one, keeping
 * everything else. An empty library removes the block.
 */
export function scriptWithItems(
	script: string,
	items: StoryItem[],
	texts?: ItemTexts,
	groups: ItemGroup[] = [],
	keepEngine = false
) {
	const start = script.indexOf(itemsBlockStart);
	const end = script.indexOf(itemsBlockEnd);
	const block =
		keepEngine || items.length > 0 || groups.some(group => !group.fijo)
			? itemsBlock(items, texts, groups, parseItemsId(script))
			: '';

	if (start !== -1 && end !== -1 && end > start) {
		const before = script.substring(0, start);
		const after = script.substring(end + itemsBlockEnd.length);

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

/**
 * Rebuilds the block with the current engine in stories made with an older
 * version; undefined if there's nothing to update.
 */
export function scriptWithCurrentItemsEngine(
	script: string,
	texts?: ItemTexts
) {
	if (!script.includes(itemsBlockStart) || script.includes(itemsEngineCode)) {
		return undefined;
	}

	return scriptWithItems(
		script,
		parseItems(script),
		texts,
		parseItemGroups(script),
		true
	);
}

/** Whether passages have conditions, which the items engine evaluates. */
export function usesConditions(story: Pick<Story, 'passages'>) {
	return story.passages.some(passage => passage.text.includes('data-si'));
}

/** Marker that gives or takes away an item, once. */
export function itemMarker(
	action: ItemAction,
	item: string,
	id = newMarkerId()
) {
	return `<span data-objeto="${action}" data-item="${safeItemName(item)}" data-id="${id}"></span>`;
}

/** Opening tag of the content that depends on having (or not) an item. */
export function itemGateOpen(gate: ItemGate, item: string, gray = false) {
	const value = gate === 'si' ? normalizeCondition(item) : safeItemName(item);

	return `<span data-${gate}="${value}"${gray ? ' data-modo="gris"' : ''}>`;
}

export const itemGateClose = '</span>';

function attribute(tag: string, name: string) {
	return new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag)?.[1];
}

export function findItemMarkers(text: string): ItemMarker[] {
	const regexp =
		/<span\b[^>]*\bdata-objeto\s*=\s*"(dar|quitar)"[^>]*>\s*<\/span>/gi;
	const result: ItemMarker[] = [];
	let match: RegExpExecArray | null;

	while ((match = regexp.exec(text))) {
		result.push({
			from: match.index,
			to: match.index + match[0].length,
			action: match[1] as ItemAction,
			item: attribute(match[0], 'data-item') ?? '',
			id: attribute(match[0], 'data-id') ?? ''
		});
	}

	return result;
}

/**
 * Finds the content that depends on an item, matching each opening tag with
 * its closing tag even if there are other spans inside.
 */
export function findItemGates(text: string): ItemGateMarker[] {
	const result: ItemGateMarker[] = [];
	const gateOpen =
		/<span\b[^>]*\bdata-(requiere|excluye|si)\s*=\s*"([^"]*)"[^>]*>/gi;
	const tags = /<(\/?)span\b[^>]*>/gi;
	let match: RegExpExecArray | null;

	while ((match = gateOpen.exec(text))) {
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
					gate: match[1] as ItemGate,
					item: match[2],
					gray: attribute(match[0], 'data-modo') === 'gris'
				});
				break;
			}
		}
	}

	return result;
}

export function withoutStartMarker(text: string) {
	return text.replace(
		/<span\b[^>]*\bdata-juego\s*=\s*"inicio"[^>]*>\s*<\/span>/gi,
		''
	);
}

export function hasStartMarker(text: string) {
	return /data-juego\s*=\s*"inicio"/i.test(text);
}

/** Replaces item markers with a symbol and drops gate tags, for previews. */
export function textWithItemSymbols(text: string, symbol = '') {
	if (
		!text.includes('data-objeto') &&
		!text.includes('data-juego') &&
		!text.includes('data-requiere') &&
		!text.includes('data-excluye') &&
		!text.includes('data-si')
	) {
		return text;
	}

	let result = text.replace(
		/<span\b[^>]*\bdata-(?:objeto|juego)\s*=\s*"[^"]*"[^>]*>\s*<\/span>/gi,
		symbol
	);

	// Remove every tag from the end, so earlier positions stay valid.

	const ranges = findItemGates(result).flatMap(gate => [
		[gate.openFrom, gate.openTo],
		[gate.closeFrom, gate.closeTo]
	]);

	ranges.sort((a, b) => b[0] - a[0]);

	for (const [from, to] of ranges) {
		result = result.substring(0, from) + result.substring(to);
	}

	return result;
}

/** Renames an item in the markers of passage text. */
export function renameItemInText(text: string, from: string, to: string) {
	text = text.replace(
		/(<span\b[^>]*\bdata-si\s*=\s*")([^"]*)("[^>]*>)/gi,
		(_, start, expression, end) =>
			start + renameInCondition(expression, from, to, 'item') + end
	);

	return text.replace(
		/<span\b[^>]*\bdata-(?:item|requiere|excluye)\s*=\s*"[^"]*"[^>]*>/gi,
		tag =>
			attribute(tag, 'data-item') === from ||
			attribute(tag, 'data-requiere') === from ||
			attribute(tag, 'data-excluye') === from
				? tag.replace(
						/(data-(?:item|requiere|excluye)\s*=\s*")[^"]*"/i,
						(_, start) => `${start}${to}"`
					)
				: tag
	);
}

export type ItemUse = ItemAction | ItemGate;

/** The uses of items in a passage: [use, item name]. */
export function itemUses(text: string): [ItemUse, string][] {
	if (
		!text.includes('data-objeto') &&
		!text.includes('data-requiere') &&
		!text.includes('data-excluye') &&
		!text.includes('data-si')
	) {
		return [];
	}

	return [
		...findItemMarkers(text).map(m => [m.action, m.item] as [ItemUse, string]),
		...findItemGates(text).flatMap(g =>
			g.gate === 'si'
				? conditionReferences(g.item).items.map(
						name => ['requiere', name] as [ItemUse, string]
					)
				: [[g.gate, g.item] as [ItemUse, string]]
		)
	];
}

/** How many passages use each item. */
export function itemUsage(story: Pick<Story, 'passages'>) {
	const usage = new Map<string, number>();

	for (const passage of story.passages) {
		new Set(itemUses(passage.text).map(([, item]) => item)).forEach(name =>
			usage.set(name, (usage.get(name) ?? 0) + 1)
		);
	}

	return usage;
}

/** IDs of passages that use items, optionally of one item or one use. */
export function passagesWithItem(
	story: Pick<Story, 'passages'>,
	filter: {item?: string; use?: ItemUse} = {}
) {
	return story.passages
		.filter(passage =>
			itemUses(passage.text).some(
				([use, item]) =>
					(filter.item === undefined || item === filter.item) &&
					(filter.use === undefined || use === filter.use)
			)
		)
		.map(passage => passage.id);
}

export const itemUseSymbols: Record<ItemUse, string> = {
	dar: '🎁',
	quitar: '🚫',
	requiere: '🔑',
	excluye: '🔒',
	si: '🔀'
};
