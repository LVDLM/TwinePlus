import {
	newPiece,
	SheetAttribute,
	SheetDesign,
	SheetTheme
} from './story-sheet';

export type SheetTemplateId =
	| 'fantasia'
	| 'superheroes'
	| 'cienciaficcion'
	| 'rol';

export const sheetTemplateIds: SheetTemplateId[] = [
	'fantasia',
	'superheroes',
	'cienciaficcion',
	'rol'
];

type Translate = (key: string) => string;

/**
 * Starting points for a sheet: the design and the attributes it needs. They are
 * made of colors, borders and fonts only; authors add their own images.
 */
export function sheetTemplate(
	id: SheetTemplateId,
	t: Translate
): {design: SheetDesign; attributes: SheetAttribute[]} {
	const name = (key: string) => t(`dialogs.sheetDesigner.tpl.${key}`);
	const group = (key: string) => t(`dialogs.storyItems.texts.${key}`);
	const attr = (key: string, formula: string): SheetAttribute => ({
		nombre: name(`attr.${key}`),
		formula,
		tope: true
	});
	const theme = (value: SheetTheme) => value;

	if (id === 'fantasia') {
		const attributes = [
			attr('skill', '1d6+6'),
			attr('stamina', '2d6+12'),
			attr('luck', '1d6+6')
		];

		return {
			attributes,
			design: {
				tema: theme({
					acento: '#7a1f1f',
					fondo: '#f4e8c8',
					tinta: '#2b2118',
					borde: 'doble',
					fuente: 'clasica'
				}),
				bloques: [
					newPiece('cabecera', {titulo: name('adventureSheet')}),
					newPiece('texto', {etiqueta: name('name'), clave: 'nombre', ancho: 12}),
					...attributes.map(a => newPiece('atributo', {atributo: a.nombre, ancho: 4})),
					newPiece('objetos', {etiqueta: name('equipment'), grupo: group('equipo'), lineas: 6}),
					newPiece('objetos', {etiqueta: name('treasures'), grupo: group('tesoros'), lineas: 6}),
					newPiece('casillas', {etiqueta: name('provisions'), cantidad: 10, numeradas: false, redondas: true}),
					newPiece('notas', {etiqueta: name('notes'), ancho: 6})
				]
			}
		};
	}

	if (id === 'superheroes') {
		const skills = ['combat', 'agility', 'strength', 'endurance', 'reasoning', 'intuition'].map(key =>
			attr(key, '2d6+2')
		);
		const heroism = attr('heroism', '2d6+4');
		const life = attr('life', '4d6+16');

		return {
			attributes: [...skills, heroism, life],
			design: {
				tema: theme({
					acento: '#c0161e',
					fondo: '#ffffff',
					tinta: '#11224d',
					borde: 'sombra',
					fuente: 'comic'
				}),
				bloques: [
					newPiece('cabecera', {titulo: name('heroCard')}),
					newPiece('texto', {etiqueta: name('name'), clave: 'nombre', ancho: 6}),
					newPiece('texto', {etiqueta: name('secretIdentity'), clave: 'identidad', ancho: 6}),
					...skills.map(a => newPiece('atributo', {atributo: a.nombre, ancho: 6, estilo: 'linea'})),
					newPiece('contador', {atributo: heroism.nombre, ancho: 6, estilo: 'casillas'}),
					newPiece('contador', {atributo: life.nombre, ancho: 6, estilo: 'barra'}),
					newPiece('objetos', {etiqueta: name('equipment'), grupo: group('equipo'), lineas: 4, ancho: 12}),
					newPiece('notas', {etiqueta: name('notes')})
				]
			}
		};
	}

	if (id === 'cienciaficcion') {
		const attributes = [
			attr('skill', '1d6+6'),
			attr('stamina', '2d6+12'),
			attr('luck', '1d6+6'),
			attr('weapons', '1d6+6'),
			attr('shields', '1d6+6')
		];

		return {
			attributes,
			design: {
				tema: theme({
					acento: '#3ab0ff',
					fondo: '#0d1b2a',
					tinta: '#cfe8ff',
					borde: 'marco',
					fuente: 'retro'
				}),
				bloques: [
					newPiece('cabecera', {titulo: name('shipSheet'), subtitulo: name('crewAndShip')}),
					newPiece('texto', {etiqueta: name('captain'), clave: 'nombre', ancho: 12}),
					...attributes.slice(0, 3).map(a => newPiece('atributo', {atributo: a.nombre, ancho: 4})),
					...attributes.slice(3).map(a => newPiece('atributo', {atributo: a.nombre, ancho: 6})),
					newPiece('objetos', {etiqueta: name('equipment'), grupo: group('equipo'), lineas: 6}),
					newPiece('notas', {etiqueta: name('notes'), ancho: 6})
				]
			}
		};
	}

	const attributes = [
		attr('attack', '2'),
		attr('defense', '2'),
		attr('body', '8'),
		attr('mind', '4')
	];

	return {
		attributes,
		design: {
			tema: theme({
				acento: '#1d8fc0',
				fondo: '#e8f5fd',
				tinta: '#12384d',
				borde: 'marco',
				fuente: 'limpia'
			}),
			bloques: [
				newPiece('cabecera', {titulo: name('characterSheet')}),
				newPiece('texto', {etiqueta: name('name'), clave: 'nombre', ancho: 6}),
				newPiece('texto', {etiqueta: name('character'), clave: 'personaje', ancho: 6}),
				...attributes.map(a => newPiece('atributo', {atributo: a.nombre, ancho: 3})),
				newPiece('objetos', {etiqueta: name('weapons'), grupo: group('armas'), lineas: 3}),
				newPiece('objetos', {etiqueta: name('armor'), lineas: 3}),
				newPiece('contador', {atributo: attributes[2].nombre, ancho: 12, estilo: 'casillas'}),
				newPiece('casillas', {etiqueta: name('quests'), cantidad: 10, ancho: 12, numeradas: true, redondas: true}),
				newPiece('objetos', {etiqueta: name('coins'), grupo: group('tesoros'), lineas: 3}),
				newPiece('objetos', {etiqueta: name('potions'), grupo: group('equipo'), lineas: 3})
			]
		}
	};
}
