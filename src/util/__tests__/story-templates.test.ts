import {
	defaultTemplate,
	parseTemplates,
	stylesheetWithTemplates,
	tagsWithTemplate,
	templateForPassage,
	templateIdFromName,
	templatesBlock
} from '../story-templates';
import {templateMenusMarkup} from '../story-template-menu';

const normal = defaultTemplate();
const combate = defaultTemplate({
	id: 'combate',
	isDefault: false,
	name: 'Combate',
	pageBackground: '#330000',
	menuPosition: 'left',
	menuItems: [
		{type: 'variable', label: 'Honor', value: '$honor'},
		{type: 'link', label: 'Inventario', value: 'Inventario'},
		{type: 'save', label: 'Guardar'}
	]
});

describe('templateIdFromName', () => {
	it('makes a tag-safe id', () =>
		expect(templateIdFromName('Escena Ñoña de Acción!')).toBe(
			'escena-nona-de-accion'
		));
});

describe('stylesheetWithTemplates and parseTemplates', () => {
	it('round-trips templates, even with */ in custom CSS', () => {
		const tricky = {...combate, extraCss: '/* comentario */ a { color: red; }'};
		const stylesheet = stylesheetWithTemplates('', [normal, tricky], 'Harlowe');

		expect(parseTemplates(stylesheet)).toEqual([normal, tricky]);
	});

	it('keeps the author’s own CSS and replaces an older block', () => {
		const first = stylesheetWithTemplates(
			'body { margin: 0; }',
			[normal],
			'Harlowe'
		);
		const second = stylesheetWithTemplates(
			first,
			[{...normal, textColor: '#123456'}],
			'Harlowe'
		);

		expect(second).toContain('body { margin: 0; }');
		expect(second.match(/twine-plantillas: inicio/g)).toHaveLength(1);
		expect(parseTemplates(second)[0].textColor).toBe('#123456');
	});

	it('removes the block when there are no templates', () => {
		const withBlock = stylesheetWithTemplates('p { x: y; }', [normal], 'Harlowe');

		expect(stylesheetWithTemplates(withBlock, [], 'Harlowe')).toBe('p { x: y; }');
	});
});

describe('templatesBlock', () => {
	it('scopes non-default templates to their tag in Harlowe', () => {
		const css = templatesBlock([normal, combate], 'Harlowe');

		expect(css).toContain('tw-story[tags~="plantilla-combate"] tw-passage');
		expect(css).toContain('html:has(tw-story[tags~="plantilla-combate"])');
		expect(css).toContain('#330000');
		expect(css).toContain(
			'tw-story[tags~="plantilla-combate"] .menu-plantilla[data-plantilla="combate"]'
		);
	});

	it('uses body[data-tags] in SugarCube', () => {
		expect(templatesBlock([normal, combate], 'SugarCube')).toContain(
			'body[data-tags~="plantilla-combate"] #passages .passage'
		);
	});
});

describe('templateForPassage and tagsWithTemplate', () => {
	const templates = [normal, combate];

	it('uses the default template unless the passage is tagged', () => {
		expect(templateForPassage(templates, {tags: []})).toBe(normal);
		expect(templateForPassage(templates, {tags: ['plantilla-combate']})).toBe(
			combate
		);
	});

	it('replaces template tags and keeps other tags', () => {
		expect(tagsWithTemplate(['a', 'plantilla-viejo'], combate)).toEqual([
			'a',
			'plantilla-combate'
		]);
		expect(tagsWithTemplate(['a', 'plantilla-combate'], normal)).toEqual(['a']);
	});
});

describe('templateMenusMarkup', () => {
	it('creates Harlowe menu markup', () => {
		const markup = templateMenusMarkup([normal, combate], 'Harlowe')!;

		expect(markup).toContain('<nav class="menu-plantilla" data-plantilla="combate">');
		expect(markup).toContain('Honor: (print: $honor)');
		expect(markup).toContain('(link-goto: "Inventario", "Inventario")');
		expect(markup).toContain('(save-game: "Partida")');
		expect(markup).not.toContain('data-plantilla="normal"');
	});

	it('creates SugarCube menu markup', () => {
		const markup = templateMenusMarkup([combate], 'SugarCube')!;

		expect(markup).toContain('Honor: <<= $honor>>');
		expect(markup).toContain('<<link "Inventario" "Inventario">><</link>>');
	});

	it('returns undefined when no template has a menu', () =>
		expect(templateMenusMarkup([normal], 'Harlowe')).toBeUndefined());
});
