/*
Visual templates ("plantillas") for the look of a published story: background,
colors, typography, passage box, borders and a menu bar.

Templates are stored inside the story stylesheet, in a block delimited by
markers. Each template's settings are kept as JSON in a comment, followed by
the CSS generated from them. Because everything lives in the stylesheet, the
look is published with the story without any extra processing.

One template is the default and applies to every passage. Others apply to
passages tagged `plantilla-<id>`; their rules are more specific, so they win.
*/

import {Passage, Story} from '../store/stories';
import {
	googleFontFamily,
	googleFontUrls,
	TemplateStyleId,
	templateStyleCss
} from './story-template-styles';
import {dialectForFormat} from './visual-markup';

export type TemplateFont = 'serif' | 'sans' | 'mono' | 'custom';
export type TemplateMenuPosition = 'none' | 'top' | 'left' | 'right';

export type TemplateMenuItemType =
	| 'code'
	| 'link'
	| 'load'
	| 'restart'
	| 'save'
	| 'text'
	| 'undo'
	| 'variable';

export interface TemplateMenuItem {
	type: TemplateMenuItemType;
	/** Text shown on the menu. */
	label: string;
	/** Passage name, variable name or raw code depending on type. */
	value?: string;
}

export interface StoryTemplate {
	id: string;
	name: string;
	isDefault: boolean;
	/** Ready-made look adding decorative CSS; see story-template-styles. */
	style: TemplateStyleId;
	pageBackground: string;
	pageBackgroundImage: string;
	boxBackground: string;
	boxTransparent: boolean;
	textColor: string;
	linkColor: string;
	linkHoverColor: string;
	font: TemplateFont;
	customFont: string;
	/** Load the custom font from Google Fonts. */
	googleFont: boolean;
	fontSize: number;
	lineHeight: number;
	textAlign: 'left' | 'justify' | 'center';
	maxWidth: number;
	padding: number;
	borderStyle: 'none' | 'solid' | 'double' | 'dashed' | 'dotted';
	borderWidth: number;
	borderColor: string;
	borderRadius: number;
	shadow: boolean;
	hideFormatSidebar: boolean;
	menuPosition: TemplateMenuPosition;
	menuBackground: string;
	menuColor: string;
	menuItems: TemplateMenuItem[];
	extraCss: string;
}

export const templateTagPrefix = 'plantilla-';
export const templatesBlockStart =
	'/* twine-plantillas: inicio (generado por el editor de plantillas; no edites entre estas marcas) */';
export const templatesBlockEnd = '/* twine-plantillas: fin */';
export const templateMenuPassageName = 'Menú de plantillas';

const configRegexp = /\/\* @plantilla (\{[\s\S]*?\}) \*\//g;

export function defaultTemplate(
	overrides: Partial<StoryTemplate> = {}
): StoryTemplate {
	return {
		id: 'normal',
		name: 'Normal',
		isDefault: true,
		style: 'sencillo',
		pageBackground: '#1f2430',
		pageBackgroundImage: '',
		boxBackground: '#fdfaf3',
		boxTransparent: false,
		textColor: '#2b2b2b',
		linkColor: '#8a3b12',
		linkHoverColor: '#c2571a',
		font: 'serif',
		customFont: '',
		googleFont: false,
		fontSize: 18,
		lineHeight: 1.6,
		textAlign: 'left',
		maxWidth: 720,
		padding: 32,
		borderStyle: 'solid',
		borderWidth: 1,
		borderColor: '#c9b98f',
		borderRadius: 8,
		shadow: true,
		hideFormatSidebar: false,
		menuPosition: 'none',
		menuBackground: '#14171f',
		menuColor: '#f2e9d8',
		menuItems: [],
		extraCss: '',
		...overrides
	};
}

/**
 * Turns a template name into an id usable in tags and CSS.
 */
export function templateIdFromName(name: string) {
	return (
		name
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'plantilla'
	);
}

export function templateTag(template: Pick<StoryTemplate, 'id'>) {
	return templateTagPrefix + template.id;
}

/**
 * Reads templates from a story stylesheet.
 */
export function parseTemplates(stylesheet: string): StoryTemplate[] {
	const start = stylesheet.indexOf(templatesBlockStart);
	const end = stylesheet.indexOf(templatesBlockEnd);

	if (start === -1 || end === -1 || end < start) {
		return [];
	}

	const block = stylesheet.substring(start, end);
	const result: StoryTemplate[] = [];
	let match: RegExpExecArray | null;

	configRegexp.lastIndex = 0;

	while ((match = configRegexp.exec(block))) {
		try {
			result.push(defaultTemplate(JSON.parse(match[1])));
		} catch {
			// Skip damaged templates.
		}
	}

	return result;
}

export function storyTemplates(story: Story) {
	return parseTemplates(story.stylesheet);
}

/**
 * Returns the template that applies to a passage: the first template whose tag
 * it has, or the default one.
 */
export function templateForPassage(
	templates: StoryTemplate[],
	passage: Pick<Passage, 'tags'>
) {
	return (
		templates.find(t => !t.isDefault && passage.tags.includes(templateTag(t))) ??
		templates.find(t => t.isDefault)
	);
}

/**
 * Returns new tags for a passage so that it uses a template. Passing undefined
 * or the default template removes any template tag.
 */
export function tagsWithTemplate(
	tags: string[],
	template: StoryTemplate | undefined
) {
	const result = tags.filter(tag => !tag.startsWith(templateTagPrefix));

	if (template && !template.isDefault) {
		result.push(templateTag(template));
	}

	return result;
}

function fontStack(template: StoryTemplate) {
	switch (template.font) {
		case 'sans':
			return "'Helvetica Neue', Helvetica, Arial, sans-serif";
		case 'mono':
			return "'Courier New', Courier, monospace";
		case 'custom':
			return template.customFont.trim()
				? `${/[\s,'"]/.test(template.customFont.trim()) ? template.customFont.trim() : `'${template.customFont.trim()}'`}, serif`
				: 'Georgia, serif';
		default:
			return "Georgia, 'Palatino Linotype', 'Book Antiqua', serif";
	}
}

function cssUrl(url: string) {
	return `url("${url.replace(/["\\\n]/g, c => `\\${c}`)}")`;
}

/**
 * CSS custom properties describing a template. These are used both by the
 * published CSS and by the editor preview.
 */
export function templateVariables(template: StoryTemplate) {
	return {
		'--tpl-page-bg': template.pageBackground,
		'--tpl-page-image': template.pageBackgroundImage
			? cssUrl(template.pageBackgroundImage)
			: 'none',
		'--tpl-box-bg': template.boxTransparent ? 'transparent' : template.boxBackground,
		'--tpl-text': template.textColor,
		'--tpl-link': template.linkColor,
		'--tpl-link-hover': template.linkHoverColor,
		'--tpl-font': fontStack(template),
		'--tpl-font-size': `${template.fontSize}px`,
		'--tpl-line-height': String(template.lineHeight),
		'--tpl-align': template.textAlign,
		'--tpl-max-width': `${template.maxWidth}px`,
		'--tpl-padding': `${template.padding}px`,
		'--tpl-border':
			template.borderStyle === 'none' || template.borderWidth === 0
				? 'none'
				: `${template.borderWidth}px ${template.borderStyle} ${template.borderColor}`,
		'--tpl-radius': `${template.borderRadius}px`,
		'--tpl-shadow': template.shadow ? '0 6px 28px rgba(0, 0, 0, 0.35)' : 'none',
		'--tpl-menu-bg': template.menuBackground,
		'--tpl-menu-text': template.menuColor
	};
}

interface Selectors {
	/** Root element scoped to the template. */
	root: string;
	/** Page background element. */
	page: string;
	passage: string;
	links: string;
	linksHover: string;
	formatSidebar: string;
}

function selectors(
	dialect: 'harlowe' | 'sugarcube',
	template: StoryTemplate
): Selectors {
	const tag = templateTag(template);

	if (dialect === 'sugarcube') {
		const root = template.isDefault ? 'body' : `body[data-tags~="${tag}"]`;

		return {
			root,
			page: template.isDefault ? 'html, body' : `html:has(${root}), ${root}`,
			passage: `${root} #passages .passage`,
			links: `${root} #passages a`,
			linksHover: `${root} #passages a:hover`,
			formatSidebar: `${root} #ui-bar`
		};
	}

	const root = template.isDefault ? 'tw-story' : `tw-story[tags~="${tag}"]`;

	return {
		root,
		page: template.isDefault ? `html, ${root}` : `html:has(${root}), ${root}`,
		passage: `${root} tw-passage`,
		// Harlowe colors visited links with .visited, which would otherwise win.
		links: `${root} tw-link, ${root} tw-link.visited, ${root} .enchantment-link, ${root} .enchantment-link.visited, ${root} tw-passage a`,
		linksHover: `${root} tw-link:hover, ${root} tw-link.visited:hover, ${root} .enchantment-link:hover, ${root} .enchantment-link.visited:hover, ${root} tw-passage a:hover`,
		formatSidebar: `${root} tw-sidebar`
	};
}

function declarations(values: Record<string, string>) {
	return Object.entries(values)
		.map(([property, value]) => `\t${property}: ${value};`)
		.join('\n');
}

function rule(selector: string, values: Record<string, string>) {
	return `${selector} {\n${declarations(values)}\n}`;
}

function menuSelector(template: StoryTemplate) {
	return `.menu-plantilla[data-plantilla="${template.id}"]`;
}

/**
 * Generates published CSS for a single template.
 */
export function templateCss(
	template: StoryTemplate,
	dialect: 'harlowe' | 'sugarcube',
	allTemplates: StoryTemplate[] = [template]
) {
	const s = selectors(dialect, template);
	const v = templateVariables(template);
	const rules: string[] = [];
	const menuWidth = 220;

	rules.push(
		rule(s.page, {
			'background-color': v['--tpl-page-bg'],
			'background-image': v['--tpl-page-image'],
			'background-size': 'cover',
			'background-attachment': 'fixed',
			'background-position': 'center'
		})
	);

	rules.push(
		rule(s.root, {
			color: v['--tpl-text'],
			'font-family': v['--tpl-font'],
			'font-size': v['--tpl-font-size'],
			'line-height': v['--tpl-line-height'],
			...(dialect === 'harlowe'
				? {
						padding: `5vh 1em`,
						'box-sizing': 'border-box',
						...(template.menuPosition === 'left'
							? {'padding-left': `calc(${menuWidth}px + 1em)`}
							: template.menuPosition === 'right'
							? {'padding-right': `calc(${menuWidth}px + 1em)`}
							: template.menuPosition === 'top'
							? {'padding-top': 'calc(5vh + 3em)'}
							: {})
				  }
				: {})
		})
	);

	rules.push(
		rule(s.passage, {
			'max-width': v['--tpl-max-width'],
			width: '100%',
			margin: '0 auto',
			padding: v['--tpl-padding'],
			'box-sizing': 'border-box',
			background: v['--tpl-box-bg'],
			border: v['--tpl-border'],
			'border-radius': v['--tpl-radius'],
			'box-shadow': v['--tpl-shadow'],
			'text-align': v['--tpl-align']
		})
	);

	rules.push(
		rule(s.links, {
			color: v['--tpl-link'],
			'border-bottom-color': v['--tpl-link']
		})
	);
	rules.push(rule(s.linksHover, {color: v['--tpl-link-hover']}));

	if (template.hideFormatSidebar) {
		rules.push(rule(s.formatSidebar, {display: 'none'}));

		if (dialect === 'sugarcube') {
			rules.push(rule(`${s.root} #story`, {'margin-left': '2.5em'}));
		}
	}

	// Menus: every template's menu is in the header passage, so only the one for
	// this template is shown.

	const menuRoot = `${s.root} ${menuSelector(template)}`;

	if (template.menuPosition !== 'none') {
		const position: Record<string, string> =
			template.menuPosition === 'top'
				? {
						top: '0',
						left: '0',
						right: '0',
						'flex-direction': 'row',
						'flex-wrap': 'wrap',
						'justify-content': 'center'
				  }
				: {
						top: '0',
						bottom: '0',
						[template.menuPosition]: '0',
						width: `${menuWidth}px`,
						'flex-direction': 'column',
						'overflow-y': 'auto'
				  };

		rules.push(
			rule(menuRoot, {
				display: 'flex',
				position: 'fixed',
				'z-index': '10',
				gap: '0.6em 1.4em',
				'align-items': template.menuPosition === 'top' ? 'center' : 'stretch',
				padding: '0.8em 1.2em',
				'box-sizing': 'border-box',
				background: v['--tpl-menu-bg'],
				color: v['--tpl-menu-text'],
				'font-family': v['--tpl-font'],
				'font-size': '0.9em',
				'text-align': 'left',
				...position
			})
		);
		rules.push(
			rule(`${menuRoot} a, ${menuRoot} tw-link, ${menuRoot} .enchantment-link`, {
				color: v['--tpl-menu-text'],
				'border-bottom-color': v['--tpl-menu-text']
			})
		);
	}

	// Hide other templates' menus while this template is active.

	for (const other of allTemplates) {
		if (other.id !== template.id) {
			rules.push(rule(`${s.root} ${menuSelector(other)}`, {display: 'none'}));
		}
	}

	if (template.menuPosition === 'none') {
		rules.push(rule(menuRoot, {display: 'none'}));
	}

	const styleCss = templateStyleCss(template, {
		page: s.page,
		passage: s.passage,
		headings: 'h1, h2, h3',
		links: s.links,
		linksHover: s.linksHover,
		menu: menuRoot,
		menuItem: '.menu-item',
		menuItemLinks: 'a, tw-link, .enchantment-link',
		responsive: true
	});

	if (styleCss) {
		rules.push(styleCss);
	}

	if (template.extraCss.trim()) {
		rules.push(`/* CSS adicional de «${template.name}» */\n${template.extraCss.trim()}`);
	}

	return rules.join('\n');
}

function configComment(template: StoryTemplate) {
	// Escaping every / keeps the JSON valid and makes */ impossible inside it.

	return `/* @plantilla ${JSON.stringify(template).replace(/\//g, '\\/')} */`;
}

/**
 * Generates the whole stylesheet block for a set of templates.
 */
export function templatesBlock(templates: StoryTemplate[], storyFormat: string) {
	const formatDialect = dialectForFormat(storyFormat);
	const dialect = formatDialect === 'sugarcube' ? 'sugarcube' : 'harlowe';

	// Default first so that other templates' more specific rules follow it.

	const ordered = [...templates].sort(
		(a, b) => Number(b.isDefault) - Number(a.isDefault)
	);

	// @import must come before any rule, so fonts go right after the marker.
	// This works as long as the block stays at the top of the stylesheet,
	// which is where it's created.

	const fontImports = Array.from(
		new Set(
			ordered.flatMap(template => {
				const family = googleFontFamily(template);

				return family ? googleFontUrls(family) : [];
			})
		),
		url => `@import url("${url}");`
	);

	return [
		templatesBlockStart,
		...fontImports,
		'.menu-plantilla { display: none; }',
		...ordered.map(
			template =>
				`\n/* Plantilla «${template.name}» */\n${configComment(
					template
				)}\n${templateCss(template, dialect, ordered)}`
		),
		templatesBlockEnd
	].join('\n');
}

/**
 * Puts templates into a stylesheet, replacing an existing block if there is
 * one, and keeping everything else. An empty list removes the block.
 */
export function stylesheetWithTemplates(
	stylesheet: string,
	templates: StoryTemplate[],
	storyFormat: string
) {
	const start = stylesheet.indexOf(templatesBlockStart);
	const end = stylesheet.indexOf(templatesBlockEnd);
	const block = templates.length > 0 ? templatesBlock(templates, storyFormat) : '';

	if (start !== -1 && end !== -1 && end > start) {
		const before = stylesheet.substring(0, start);
		const after = stylesheet.substring(end + templatesBlockEnd.length);

		return block
			? before + block + after
			: (before.replace(/\s+$/, '') + after.replace(/^\s+/, '\n')).trim();
	}

	if (!block) {
		return stylesheet;
	}

	return stylesheet.trim() === ''
		? block
		: `${block}\n\n${stylesheet.replace(/^\s+/, '')}`;
}
