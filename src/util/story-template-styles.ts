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

export type TemplateStyleId =
	| 'sencillo'
	| 'madera'
	| 'noche'
	| 'neon'
	| 'terminal'
	| 'cuaderno'
	| 'decisiones';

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

/** A keyframes name unique to a template, so templates don't clash. */
function animationName(template: StoryTemplate, name: string) {
	return `tpl-${template.id.replace(/[^\w-]/g, '')}-${name}`;
}

/** Turns animations off for readers who ask the system for less motion. */
function reducedMotion(selectors: string) {
	return `@media (prefers-reduced-motion: reduce) {
	${selectors} {
		animation: none !important;
		transition: none !important;
	}
}`;
}

// Note: never transform or filter the passage itself. In Harlowe the menu is
// inside it, and either would stop the menu from staying fixed on screen.

function fadeIn(template: StoryTemplate, s: TemplateStyleSelectors, seconds: number) {
	const name = animationName(template, 'aparecer');

	return `@keyframes ${name} {
	from { opacity: 0; }
	to { opacity: 1; }
}
${s.passage} {
	animation: ${name} ${seconds}s ease-out both;
}`;
}

function menuPills(
	s: TemplateStyleSelectors,
	declarations: string,
	hover: string,
	links = ''
) {
	return `${within(s.menu, s.menuItem)} {
	${declarations}
}
${withSuffix(within(s.menu, s.menuItem), ':hover')} {
	${hover}
}
${within(within(s.menu, s.menuItem), s.menuItemLinks)} {
	display: inline-block;
	color: inherit;
	border-bottom: none;
	text-decoration: none;
	${links}
}`;
}

/**
 * Black page, white serif text and nothing else: the stark look of early
 * personal Twine games such as howling dogs or Queers in Love at the End of
 * the World. Passages fade in slowly.
 */
function nightCss(template: StoryTemplate, s: TemplateStyleSelectors) {
	return [
		fadeIn(template, s, 1.2),
		`${s.links} {
	text-decoration: none;
	border-bottom: 1px solid ${mix(template.linkColor, 40)};
	transition: color 0.4s, border-color 0.4s;
}
${s.linksHover} {
	border-bottom-color: currentColor;
}
${within(s.passage, s.headings)} {
	font-weight: normal;
	letter-spacing: 0.15em;
	text-transform: lowercase;
}
${within(s.passage, 'img')} {
	display: block;
	max-width: 100%;
	margin: 1.5em auto;
	filter: grayscale(0.6) contrast(1.1);
}`,
		template.menuPosition === 'none'
			? ''
			: menuPills(
					s,
					`opacity: 0.55; transition: opacity 0.3s;`,
					`opacity: 1;`
			  ),
		reducedMotion(s.passage)
	].join('\n');
}

/**
 * Glowing text on a dark violet night, with a softly pulsing frame: inspired
 * by the neon CSS of Capri Toot and the dreamlike colors of With Those We
 * Love Alive.
 */
function neonCss(template: StoryTemplate, s: TemplateStyleSelectors) {
	const pulse = animationName(template, 'latido');
	const glow = template.borderColor;

	return [
		`@keyframes ${pulse} {
	0%, 100% { box-shadow: 0 0 2.5em ${mix(glow, 55)}, inset 0 0 1.5em ${mix(glow, 20)}; }
	50% { box-shadow: 0 0 0.8em ${mix(glow, 35)}, inset 0 0 0.6em ${mix(glow, 10)}; }
}`,
		template.pageBackgroundImage
			? ''
			: `${s.page} {
	background-image: radial-gradient(ellipse at top, ${mix(glow, 25)}, transparent 60%), radial-gradient(ellipse at bottom, ${mix(template.linkColor, 18)}, transparent 55%);
	background-attachment: fixed;
}`,
		`${s.passage} {
	text-shadow: 0 0 0.6em ${mix(template.textColor, 45)};
	animation: ${pulse} 4s ease-in-out infinite;
}
${s.links} {
	text-decoration: none;
	border-bottom: none;
	text-shadow: 0 0 0.5em currentColor;
	transition: color 0.3s, text-shadow 0.3s;
}
${s.linksHover} {
	text-shadow: 0 0 0.3em currentColor, 0 0 1.2em currentColor;
}
${within(s.passage, s.headings)} {
	color: ${template.linkHoverColor};
	text-shadow: 0 0 0.8em currentColor;
	font-weight: normal;
	letter-spacing: 0.05em;
}
${within(s.passage, 'img')} {
	display: block;
	max-width: 100%;
	margin: 1.2em auto;
	border-radius: 1em;
	box-shadow: 0 0 1.5em ${mix(glow, 50)};
}`,
		template.menuPosition === 'none'
			? ''
			: `${s.menu} {
	background: transparent;
	gap: 10px 14px;
	padding: 10px 14px;
}
` +
			  menuPills(
					s,
					`padding: 4px 16px;
	border: 1px solid ${glow};
	border-radius: 999px;
	box-shadow: 0 0 0.8em ${mix(glow, 50)};
	text-shadow: 0 0 0.5em currentColor;
	transition: box-shadow 0.3s;`,
					`box-shadow: 0 0 1.5em ${glow};`
			  ),
		reducedMotion(s.passage)
	].join('\n');
}

/**
 * Green phosphor screen with scan lines, a blinking cursor and choices
 * written as commands: the retro computer look used by many science fiction
 * and mystery Twine games.
 */
function terminalCss(template: StoryTemplate, s: TemplateStyleSelectors) {
	const blink = animationName(template, 'cursor');
	const fg = template.textColor;
	const scanLines =
		'repeating-linear-gradient(to bottom, transparent 0, transparent 2px, rgba(0, 0, 0, 0.28) 2px, rgba(0, 0, 0, 0.28) 3px)';

	return [
		`@keyframes ${blink} {
	50% { opacity: 0; }
}`,
		template.pageBackgroundImage
			? ''
			: `${s.page} {
	background-image: ${scanLines}, radial-gradient(ellipse at center, ${mix(fg, 8)}, transparent 70%);
	background-attachment: fixed;
}`,
		`${s.passage} {
	background-image: ${scanLines};
	text-shadow: 0 0 0.35em ${mix(fg, 70)};
	box-shadow: 0 0 2em ${mix(fg, 25)}, inset 0 0 3em rgba(0, 0, 0, 0.6);
}
${s.passage}::after {
	content: '█';
	display: inline-block;
	margin-left: 0.2em;
	animation: ${blink} 1s steps(1) infinite;
}
${s.links} {
	text-decoration: none;
	border-bottom: none;
}
${withSuffix(s.links, '::before')} {
	content: '> ';
}
${withSuffix(within(within(s.menu, s.menuItem), s.menuItemLinks), '::before')} {
	content: none;
}
${s.linksHover} {
	background: ${template.linkColor};
	color: ${template.boxTransparent ? template.pageBackground : template.boxBackground};
	text-shadow: none;
}
${within(s.passage, s.headings)} {
	font-weight: normal;
	text-transform: uppercase;
	letter-spacing: 0.1em;
}
${withSuffix(within(s.passage, s.headings), '::before')} {
	content: '## ';
	opacity: 0.6;
}
${within(s.passage, 'img')} {
	display: block;
	max-width: 100%;
	margin: 1em auto;
	filter: grayscale(1) sepia(1) hue-rotate(70deg) saturate(3) brightness(0.9);
	image-rendering: pixelated;
}`,
		template.menuPosition === 'none'
			? ''
			: `${s.menu} {
	border-bottom: 1px solid ${mix(fg, 50)};
	text-transform: uppercase;
	letter-spacing: 0.08em;
}
` +
			  menuPills(
					s,
					`padding: 2px 6px;`,
					`background: ${fg}; color: ${template.menuBackground};`
			  ) +
			  `
${withSuffix(within(s.menu, s.menuItem), '::before')} { content: '['; margin-right: 0.3em; }
${withSuffix(within(s.menu, s.menuItem), '::after')} { content: ']'; margin-left: 0.3em; }`,
		reducedMotion(`${s.passage}::after`)
	].join('\n');
}

/**
 * A lined notebook page with a red margin and handwriting: suits diaries and
 * confessional stories such as Depression Quest, which also crosses out the
 * choices the character can't bring themselves to make. Write those as
 * <s>choice</s> (or ~~choice~~ in Markdown-like formats).
 */
function notebookCss(template: StoryTemplate, s: TemplateStyleSelectors) {
	const lineHeight = `${template.lineHeight}em`;
	const ruled = `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${lineHeight} - 1px), ${mix(template.borderColor, 45)} calc(${lineHeight} - 1px), ${mix(template.borderColor, 45)} ${lineHeight})`;
	const margin = `linear-gradient(to right, transparent 0, transparent ${Math.round(template.padding * 0.7)}px, rgba(220, 70, 70, 0.55) ${Math.round(template.padding * 0.7)}px, rgba(220, 70, 70, 0.55) ${Math.round(template.padding * 0.7) + 2}px, transparent ${Math.round(template.padding * 0.7) + 2}px)`;

	return [
		`${s.passage} {
	background-image: ${margin}, ${ruled};
	background-position: 0 0, 0 ${template.padding}px;
	background-attachment: local;
	box-shadow: 2px 3px 0 rgba(0, 0, 0, 0.08), 0 12px 30px rgba(0, 0, 0, 0.25);
}
${s.links} {
	text-decoration: underline wavy ${mix(template.linkColor, 50)};
	text-underline-offset: 0.2em;
	border-bottom: none;
}
${s.linksHover} {
	text-decoration-color: currentColor;
}
${within(s.passage, s.headings)} {
	font-weight: normal;
	text-decoration: underline;
	text-decoration-thickness: 2px;
	text-underline-offset: 0.25em;
}
${within(s.passage, 's, del, strike')} {
	color: ${mix(template.textColor, 55)};
	text-decoration: line-through 2px rgba(200, 40, 40, 0.8);
}
${within(s.passage, 'img')} {
	display: block;
	max-width: 85%;
	margin: 1.2em auto;
	padding: 8px 8px 28px;
	background: white;
	box-shadow: 0 3px 8px rgba(0, 0, 0, 0.25);
	transform: rotate(1.5deg);
}`,
		template.menuPosition === 'none'
			? ''
			: `${s.menu} {
	background: transparent;
	box-shadow: none;
	gap: 12px;
	padding: 12px;
}
` +
			  menuPills(
					s,
					`padding: 8px 14px;
	background: #fff59d;
	color: #3b3b2f;
	box-shadow: 2px 3px 6px rgba(0, 0, 0, 0.25);
	transform: rotate(-2deg);
	transition: transform 0.2s;`,
					`transform: rotate(0deg) scale(1.05);`
			  ) +
			  `
${withSuffix(within(s.menu, s.menuItem), ':nth-child(even)')} {
	background: #b3e5fc;
	transform: rotate(1.5deg);
}`
	].join('\n');
}

/**
 * Clean, modern page where every choice is a large button: the layout of
 * choice-based games (Choice of Games, Depression Quest) where decisions and
 * stats matter more than decoration. Works well with images at the top of a
 * passage and with variables in the menu.
 */
function choicesCss(template: StoryTemplate, s: TemplateStyleSelectors) {
	const accent = template.linkColor;

	return [
		fadeIn(template, s, 0.35),
		`${s.links} {
	display: inline-block;
	margin: 0.25em 0;
	padding: 0.45em 1em;
	border: 2px solid ${accent};
	border-radius: 10px;
	background: ${mix(accent, 8)};
	text-decoration: none;
	font-weight: 600;
	line-height: 1.3;
	transition: background-color 0.2s, color 0.2s, transform 0.1s;
}
${s.linksHover} {
	background: ${accent};
	color: ${template.boxTransparent ? template.pageBackground : template.boxBackground};
	transform: translateY(-1px);
}
${within(s.passage, s.headings)} {
	font-weight: 800;
	letter-spacing: -0.01em;
}
${within(s.passage, 'img')} {
	display: block;
	width: 100%;
	height: auto;
	margin: 0 0 1em;
	border-radius: ${Math.max(template.borderRadius - 6, 6)}px;
	box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
}
${within(s.passage, 'img + br')} {
	display: none;
}`,
		template.menuPosition === 'none'
			? ''
			: `${s.menu} {
	box-shadow: 0 2px 12px rgba(0, 0, 0, 0.12);
	gap: 8px 18px;
	padding: 8px 16px;
	font-weight: 600;
}
` +
			  menuPills(
					s,
					`padding: 4px 10px;
	border-radius: 8px;
	background: ${mix(template.menuColor, 10)};`,
					`background: ${mix(template.menuColor, 22)};`,
					// Menu links shouldn't look like the big choice buttons.
					`margin: 0;
	padding: 0;
	border: none;
	background: none;
	font-weight: inherit;
	transform: none;`
			  ),
		reducedMotion(`${s.passage}, ${s.links}`)
	].join('\n');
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
	},
	{
		id: 'noche',
		name: 'Noche minimalista',
		description:
			'Texto blanco sobre negro, sin adornos, con pasajes que aparecen despacio. Al estilo de howling dogs o Queers in Love at the End of the World.',
		preset: {
			pageBackground: '#000000',
			pageBackgroundImage: '',
			boxBackground: '#000000',
			boxTransparent: true,
			textColor: '#e8e6e3',
			linkColor: '#ffffff',
			linkHoverColor: '#b7a6ff',
			font: 'custom',
			customFont: 'Cormorant Garamond, Georgia, serif',
			googleFont: true,
			fontSize: 22,
			lineHeight: 1.7,
			textAlign: 'left',
			maxWidth: 560,
			padding: 32,
			borderStyle: 'none',
			borderWidth: 0,
			borderColor: '#000000',
			borderRadius: 0,
			shadow: false,
			hideFormatSidebar: true,
			menuPosition: 'none',
			menuBackground: '#000000',
			menuColor: '#e8e6e3'
		},
		css: nightCss
	},
	{
		id: 'neon',
		name: 'Neón onírico',
		description:
			'Letras que brillan sobre una noche violeta y un marco que late. Inspirado en Capri Toot y With Those We Love Alive.',
		preset: {
			pageBackground: '#0d0618',
			pageBackgroundImage: '',
			boxBackground: '#140a24',
			boxTransparent: false,
			textColor: '#f3e9ff',
			linkColor: '#5ef2ff',
			linkHoverColor: '#ff6ad5',
			font: 'custom',
			customFont: 'Comfortaa, Verdana, sans-serif',
			googleFont: true,
			fontSize: 19,
			lineHeight: 1.7,
			textAlign: 'center',
			maxWidth: 640,
			padding: 48,
			borderStyle: 'solid',
			borderWidth: 2,
			borderColor: '#b46bff',
			borderRadius: 48,
			shadow: false,
			hideFormatSidebar: true,
			menuPosition: 'top',
			menuBackground: '#0d0618',
			menuColor: '#f3e9ff'
		},
		defaultMenuItems: [
			{type: 'undo', label: '☾ Volver'},
			{type: 'save', label: '✦ Guardar'},
			{type: 'load', label: '✧ Cargar'}
		],
		css: neonCss
	},
	{
		id: 'terminal',
		name: 'Terminal retro',
		description:
			'Pantalla de fósforo verde con líneas de barrido, cursor parpadeante y opciones escritas como órdenes. Para ciencia ficción y misterio.',
		preset: {
			pageBackground: '#020a04',
			pageBackgroundImage: '',
			boxBackground: '#031207',
			boxTransparent: false,
			textColor: '#39ff7a',
			linkColor: '#b8ffcf',
			linkHoverColor: '#b8ffcf',
			font: 'custom',
			customFont: 'VT323, Consolas, monospace',
			googleFont: true,
			fontSize: 24,
			lineHeight: 1.35,
			textAlign: 'left',
			maxWidth: 820,
			padding: 32,
			borderStyle: 'solid',
			borderWidth: 2,
			borderColor: '#1f8f45',
			borderRadius: 18,
			shadow: false,
			hideFormatSidebar: true,
			menuPosition: 'top',
			menuBackground: '#020a04',
			menuColor: '#39ff7a'
		},
		defaultMenuItems: [
			{type: 'save', label: 'Guardar'},
			{type: 'load', label: 'Cargar'},
			{type: 'undo', label: 'Atrás'},
			{type: 'restart', label: 'Reiniciar'}
		],
		css: terminalCss
	},
	{
		id: 'cuaderno',
		name: 'Diario en cuaderno',
		description:
			'Hoja de cuaderno con renglones, margen rojo, letra manuscrita y notas adhesivas en el menú. Las opciones tachadas con <s>…</s> se ven como en Depression Quest.',
		preset: {
			pageBackground: '#d9cfc1',
			pageBackgroundImage: '',
			boxBackground: '#fdfcf7',
			boxTransparent: false,
			textColor: '#2b2d42',
			linkColor: '#1d4ed8',
			linkHoverColor: '#b91c1c',
			font: 'custom',
			customFont: 'Patrick Hand, Segoe Print, cursive',
			googleFont: true,
			fontSize: 22,
			lineHeight: 1.6,
			textAlign: 'left',
			maxWidth: 720,
			padding: 56,
			borderStyle: 'none',
			borderWidth: 0,
			borderColor: '#7aa7d6',
			borderRadius: 2,
			shadow: true,
			hideFormatSidebar: true,
			menuPosition: 'left',
			menuBackground: '#d9cfc1',
			menuColor: '#3b3b2f'
		},
		defaultMenuItems: [
			{type: 'save', label: 'Guardar'},
			{type: 'load', label: 'Cargar'},
			{type: 'undo', label: 'Pasar página atrás'}
		],
		css: notebookCss
	},
	{
		id: 'decisiones',
		name: 'Decisiones y estadísticas',
		description:
			'Diseño limpio con cada opción como un botón grande, imagen de cabecera y variables a la vista en el menú. Para juegos de elecciones con consecuencias.',
		preset: {
			pageBackground: '#eef1f6',
			pageBackgroundImage: '',
			boxBackground: '#ffffff',
			boxTransparent: false,
			textColor: '#1f2937',
			linkColor: '#4f46e5',
			linkHoverColor: '#4338ca',
			font: 'custom',
			customFont: 'Nunito, Segoe UI, sans-serif',
			googleFont: true,
			fontSize: 19,
			lineHeight: 1.6,
			textAlign: 'left',
			maxWidth: 680,
			padding: 36,
			borderStyle: 'none',
			borderWidth: 0,
			borderColor: '#d1d5db',
			borderRadius: 16,
			shadow: true,
			hideFormatSidebar: true,
			menuPosition: 'top',
			menuBackground: '#ffffff',
			menuColor: '#1f2937'
		},
		defaultMenuItems: [
			{type: 'variable', label: '❤️ Salud', value: '$salud'},
			{type: 'variable', label: '⭐ Honor', value: '$honor'},
			{type: 'save', label: 'Guardar'},
			{type: 'load', label: 'Cargar'},
			{type: 'undo', label: 'Deshacer'}
		],
		css: choicesCss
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
