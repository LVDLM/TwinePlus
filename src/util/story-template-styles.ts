/*
Ready-made looks ("estilos") for story templates. A style sets sensible values
for a template's fields (colors, font, sizes, menu) and adds decorative CSS
that the form can't express, such as textures, shadows or styled menu buttons.
The decorative CSS is generated from the template's values, so colors the
author changes afterwards are respected.

The same generator is used for the published story and for the editor
preview; only the selectors change.
*/

import type {StoryTemplate, TemplateMenuItem} from './story-templates';

export type TemplateStyleId = 'sencillo' | 'madera';

export interface TemplateStyleSelectors {
	/** Page background element(s). */
	page: string;
	/** The passage box. */
	passage: string;
	/** Headings inside the passage box, relative to it. */
	headings: string;
	/** Links inside passages (comma-separated list allowed). */
	links: string;
	/** Hovered links (comma-separated list allowed). */
	linksHover: string;
	/** The menu container. */
	menu: string;
	/** A single menu item inside the menu container. */
	menuItem: string;
	/** Links inside a menu item, relative to it (comma-separated allowed). */
	menuItemLinks: string;
	/** Whether to include rules for small screens. */
	responsive: boolean;
}

export interface TemplateStyleDefinition {
	id: TemplateStyleId;
	/** Spanish name shown in the editor. */
	name: string;
	description: string;
	/**
	 * Values applied to a template when this style is chosen. If undefined, the
	 * values of a new template are used.
	 */
	preset?: Partial<StoryTemplate>;
	/** Menu items added when the template has none. */
	defaultMenuItems?: TemplateMenuItem[];
	css?: (template: StoryTemplate, selectors: TemplateStyleSelectors) => string;
}

/** Prefixes every selector of a comma-separated list. */
function within(parents: string, children: string) {
	const childList = children.split(',').map(c => c.trim());

	return parents
		.split(',')
		.map(p => p.trim())
		.flatMap(parent => childList.map(child => `${parent} ${child}`))
		.join(', ');
}

function withSuffix(selectorList: string, suffix: string) {
	return selectorList
		.split(',')
		.map(s => `${s.trim()}${suffix}`)
		.join(', ');
}

function mix(color: string, percent: number, other = 'transparent') {
	return `color-mix(in srgb, ${color} ${percent}%, ${other})`;
}

/**
 * Wooden desk with a sheet of paper on it, and a top bar with paper buttons.
 */
function woodCss(template: StoryTemplate, s: TemplateStyleSelectors) {
	const accent = template.linkColor;
	const paper = template.boxTransparent ? 'transparent' : template.boxBackground;
	const vertical = template.padding;
	const horizontal = Math.round(template.padding * 1.33);
	const rules: string[] = [];

	if (!template.pageBackgroundImage) {
		rules.push(`${s.page} {
	background-image: repeating-linear-gradient(90deg, transparent, transparent 50px, rgba(0, 0, 0, 0.15) 50px, rgba(0, 0, 0, 0.15) 100px), linear-gradient(to bottom, rgba(255, 255, 255, 0.07), rgba(0, 0, 0, 0.45));
	background-size: auto;
}`);
	}

	rules.push(`${s.passage} {
	position: relative;
	padding: ${vertical}px ${horizontal}px;
	text-justify: inter-word;
	box-shadow: ${
		template.shadow
			? '5px 5px 0 rgba(0, 0, 0, 0.1), 0 20px 40px rgba(0, 0, 0, 0.5)'
			: 'none'
	};
}
${s.passage}::before {
	content: '';
	position: absolute;
	top: 20px;
	left: 20px;
	right: 20px;
	height: 1px;
	background: ${mix(accent, 12)};
	pointer-events: none;
}
${s.passage}::after {
	content: '';
	position: absolute;
	top: 0;
	right: 0;
	bottom: 0;
	left: 0;
	border-radius: inherit;
	box-shadow: inset 0 0 100px ${mix(accent, 8)};
	pointer-events: none;
}
${within(s.passage, s.headings)} {
	color: ${accent};
	border-bottom: 1px solid ${mix(accent, 20)};
	padding-bottom: 0.4em;
	margin: 0 0 0.8em;
}
${within(s.passage, 'img')} {
	display: block;
	max-width: 100%;
	height: auto;
	margin: 1.2em auto;
	border: 4px solid white;
	box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2);
}
${s.links} {
	font-weight: bold;
	text-decoration: none;
	border-bottom: none;
	transition: color 0.2s ease-in-out;
}`);

	if (template.menuPosition !== 'none') {
		const borderSide =
			template.menuPosition === 'top'
				? 'bottom'
				: template.menuPosition === 'left'
				? 'right'
				: 'left';

		rules.push(`${s.menu} {
	background: ${mix(template.menuBackground, 90)};
	-webkit-backdrop-filter: blur(8px);
	backdrop-filter: blur(8px);
	border-${borderSide}: 1px solid ${accent};
	box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
	gap: 10px 20px;
	padding: 6px 12px;
}
${within(s.menu, s.menuItem)} {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	padding: 6px 12px;
	background: ${paper === 'transparent' ? template.menuBackground : paper};
	border: 1px solid ${accent};
	border-radius: 6px;
	color: ${template.textColor};
	box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
	transition: background-color 0.2s, transform 0.2s;
}
${withSuffix(within(s.menu, s.menuItem), ':hover')} {
	background: ${mix(template.linkHoverColor, 55, 'white')};
	transform: translateY(-1px);
}
${within(within(s.menu, s.menuItem), s.menuItemLinks)} {
	display: inline-block;
	margin: -6px -12px;
	padding: 6px 12px;
	color: ${template.textColor};
	border-bottom: none;
	font-weight: normal;
	text-decoration: none;
}`);
	}

	if (s.responsive) {
		rules.push(`@media screen and (max-width: 768px) {
	${s.passage} {
		padding: ${Math.round(vertical * 0.65)}px ${Math.round(horizontal * 0.3)}px;
		font-size: 0.9em;
	}
}`);
	}

	return rules.join('\n');
}

export const templateStyles: TemplateStyleDefinition[] = [
	{
		id: 'sencillo',
		name: 'Sencillo',
		description: 'Una caja de texto sobre un fondo liso.'
	},
	{
		id: 'madera',
		name: 'Mesa de madera y papel',
		description:
			'Hoja de papel sobre una mesa de madera, letra Trirong y barra superior con botones.',
		preset: {
			pageBackground: '#2c1b0e',
			pageBackgroundImage: '',
			boxBackground: '#fff9e8',
			boxTransparent: false,
			textColor: '#2c1e16',
			linkColor: '#6d4423',
			linkHoverColor: '#d4a017',
			font: 'custom',
			customFont: 'Trirong',
			googleFont: true,
			fontSize: 22,
			lineHeight: 1.5,
			textAlign: 'justify',
			maxWidth: 1000,
			padding: 60,
			borderStyle: 'solid',
			borderWidth: 1,
			borderColor: '#4a3728',
			borderRadius: 0,
			shadow: true,
			hideFormatSidebar: true,
			menuPosition: 'top',
			menuBackground: '#2c1b0e',
			menuColor: '#fff9e8'
		},
		defaultMenuItems: [
			{type: 'save', label: '💾 Guardar'},
			{type: 'load', label: '📁 Cargar'},
			{type: 'undo', label: '↩️ Deshacer'},
			{type: 'restart', label: '🔄 Reiniciar'}
		],
		css: woodCss
	}
];

export function templateStyle(id: string | undefined) {
	return templateStyles.find(s => s.id === id) ?? templateStyles[0];
}

/**
 * Decorative CSS of a template's style, or an empty string.
 */
export function templateStyleCss(
	template: StoryTemplate,
	selectors: TemplateStyleSelectors
) {
	return templateStyle(template.style).css?.(template, selectors) ?? '';
}

/**
 * The font family to load from Google Fonts for a template, if any.
 */
export function googleFontFamily(template: StoryTemplate) {
	if (template.font !== 'custom' || !template.googleFont) {
		return undefined;
	}

	const family = template.customFont.split(',')[0].trim().replace(/["']/g, '');

	return /^[\w\s-]+$/.test(family) ? family : undefined;
}

/**
 * Google Fonts stylesheet URLs for a family. The first asks for regular and
 * bold; the second, with only the regular weight, still works for families
 * without a bold variant (Google rejects the first request in that case).
 */
export function googleFontUrls(family: string) {
	const name = encodeURIComponent(family).replace(/%20/g, '+');

	return [
		`https://fonts.googleapis.com/css2?family=${name}:wght@400;700&display=swap`,
		`https://fonts.googleapis.com/css2?family=${name}&display=swap`
	];
}
