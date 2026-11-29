/*
Menus for story templates. Each menu item has a type (a "module"); new types
can be added to `menuItemTypes` with the markup they produce for each story
format. All templates' menus are written into one header/footer passage; the
template CSS shows only the menu for the template that's active.
*/

import {Passage, Story} from '../store/stories';
import {
	StoryTemplate,
	TemplateMenuItem,
	TemplateMenuItemType,
	templateMenuPassageName
} from './story-templates';
import {dialectForFormat} from './visual-markup';

type Dialect = 'harlowe' | 'sugarcube';

export interface MenuItemTypeDefinition {
	type: TemplateMenuItemType;
	/** Spanish name shown in the template editor. */
	name: string;
	/** Label of the value field, if this type has one. */
	valueLabel?: string;
	defaultLabel: string;
	markup: (item: TemplateMenuItem, dialect: Dialect) => string;
}

/** A string literal for Harlowe or SugarCube code. */
function str(value: string) {
	return JSON.stringify(value);
}

function variableName(value: string | undefined) {
	const name = (value ?? '').trim().replace(/^\$/, '');

	return /^[A-Za-z_][\w]*$/.test(name) ? name : undefined;
}

export const menuItemTypes: MenuItemTypeDefinition[] = [
	{
		type: 'link',
		name: 'Enlace a pasaje',
		valueLabel: 'Pasaje de destino',
		defaultLabel: 'Inventario',
		markup: ({label, value}, dialect) =>
			dialect === 'harlowe'
				? `(link-goto: ${str(label)}, ${str(value || label)})`
				: `<<link ${str(label)} ${str(value || label)}>><</link>>`
	},
	{
		type: 'variable',
		name: 'Variable',
		valueLabel: 'Nombre de la variable (sin $)',
		defaultLabel: 'Honor',
		markup: ({label, value}, dialect) => {
			const name = variableName(value);

			if (!name) {
				return label;
			}

			return dialect === 'harlowe'
				? `${label}: (print: $${name})`
				: `${label}: <<= $${name}>>`;
		}
	},
	{
		type: 'undo',
		name: 'Deshacer',
		defaultLabel: 'Deshacer',
		markup: ({label}, dialect) =>
			dialect === 'harlowe'
				? // The second text keeps the button visible on the first passage,
				  // where there's nothing to undo yet.
				  `(link-undo: ${str(label)}, ${str(label)})`
				: `<<link ${str(label)}>><<run Engine.backward()>><</link>>`
	},
	{
		type: 'restart',
		name: 'Reiniciar',
		defaultLabel: 'Reiniciar',
		markup: ({label}, dialect) =>
			dialect === 'harlowe'
				? `(link-repeat: ${str(label)})[(restart:)]`
				: `<<link ${str(label)}>><<run UI.restart()>><</link>>`
	},
	{
		type: 'save',
		name: 'Guardar partida',
		defaultLabel: 'Guardar',
		markup: ({label}, dialect) =>
			dialect === 'harlowe'
				? // (alert:) pauses the passage and, when it resumes, Harlowe loses
				  // track of the (if:), so an (else:) would run too. Two
				  // independent checks avoid that.
				  `(link-repeat: ${str(label)})[(set: _guardada to (save-game: "Partida"))(if: _guardada)[(alert: "Partida guardada.")](unless: _guardada)[(alert: "No se ha podido guardar la partida.")]]`
				: `<<link ${str(label)}>><<run UI.saves()>><</link>>`
	},
	{
		type: 'load',
		name: 'Cargar partida',
		defaultLabel: 'Cargar',
		markup: ({label}, dialect) =>
			dialect === 'harlowe'
				? `(link-repeat: ${str(label)})[(set: _hayPartida to (saved-games:) contains "Partida")(if: _hayPartida)[(load-game: "Partida")](unless: _hayPartida)[(alert: "No hay ninguna partida guardada.")]]`
				: `<<link ${str(label)}>><<run UI.saves()>><</link>>`
	},
	{
		type: 'text',
		name: 'Texto',
		defaultLabel: 'Mi historia',
		markup: ({label}) => label
	},
	{
		type: 'code',
		name: 'Código personalizado',
		valueLabel: 'Código (macros de tu formato o de plugins)',
		defaultLabel: 'Personalizado',
		markup: ({value}) => value ?? ''
	}
];

export function menuItemType(type: TemplateMenuItemType) {
	return menuItemTypes.find(t => t.type === type) ?? menuItemTypes[0];
}

export const menuPassageMarker = 'generado por el editor de plantillas';

export function menuPassageName(story: Pick<Story, 'storyFormat'>) {
	return dialectForFormat(story.storyFormat) === 'sugarcube'
		? 'PassageHeader'
		: templateMenuPassageName;
}

export function menuPassageTags(story: Pick<Story, 'storyFormat'>) {
	return dialectForFormat(story.storyFormat) === 'sugarcube'
		? ['nobr']
		: // A footer runs after the passage, so variables shown in the menu
		  // already include changes made by the passage. The menu is fixed on
		  // screen, so its place in the page doesn't matter.
		  ['footer'];
}

/**
 * Markup of the header passage containing every template's menu, or
 * undefined if no template has a menu.
 */
export function templateMenusMarkup(
	templates: StoryTemplate[],
	storyFormat: string
) {
	const dialect: Dialect =
		dialectForFormat(storyFormat) === 'sugarcube' ? 'sugarcube' : 'harlowe';
	const withMenus = templates.filter(
		t => t.menuPosition !== 'none' && t.menuItems.length > 0
	);

	if (withMenus.length === 0) {
		return undefined;
	}

	const menus = withMenus.map(template => {
		const items = template.menuItems
			.map(
				item =>
					`<span class="menu-item menu-item-${item.type}">${menuItemType(
						item.type
					).markup(item, dialect)}</span>`
			)
			.join('');

		return `<nav class="menu-plantilla" data-plantilla="${template.id}">${items}</nav>`;
	});

	// Harlowe's { } collapses whitespace so the menu doesn't add line breaks.

	return dialect === 'harlowe'
		? `<!-- ${menuPassageMarker}; no lo edites a mano -->{${menus.join('')}}`
		: `/* ${menuPassageMarker}; no lo edites a mano */${menus.join('')}`;
}

export function isGeneratedMenuPassage(passage: Pick<Passage, 'text'>) {
	return passage.text.includes(menuPassageMarker);
}
