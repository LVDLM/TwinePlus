import {cleanDesign, defaultSheetTexts, newPiece} from '../story-sheet';
import {sheetRendererCode} from '../story-sheet-renderer';

type Render = (
	host: HTMLElement,
	design: unknown,
	attrs: unknown[],
	data: Record<string, unknown>,
	hooks: Record<string, unknown>,
	texts: unknown
) => void;

const render: Render = new Function(
	`${sheetRendererCode}; return twineFichaRender;`
)();

function setup(extra = {}) {
	const host = document.createElement('div');
	const saved: unknown[] = [];
	const piece = newPiece('grupo', {
		id: 'crew',
		etiqueta: 'Tripulación',
		subtitulo: 'Tripulante',
		campos: 'Nombre, Oficio',
		inicial: 1,
		maximo: 3,
		...extra
	});
	const data: Record<string, unknown> = {modo: 'juego', valores: {}};

	render(
		host,
		{tema: {}, bloques: [piece]},
		[],
		data,
		{
			onGrupo: (_id: string, members: unknown) =>
				saved.push(JSON.parse(JSON.stringify(members)))
		},
		defaultSheetTexts
	);

	return {host, saved, data};
}

describe('repeatable group block', () => {
	it('starts with the initial members and one input per field', () => {
		const {host} = setup();

		expect(host.querySelectorAll('.tf-miembro')).toHaveLength(1);
		expect(host.querySelectorAll('.tf-miembro input')).toHaveLength(2);
		expect(host.querySelector('.tf-miembro-cab strong')?.textContent).toBe(
			'Tripulante 1'
		);
	});

	it('adds members up to the maximum, removes them and reports changes', () => {
		const {host, saved} = setup();
		const add = host.querySelector('.tf-anadir') as HTMLButtonElement;

		add.click();
		add.click();
		expect(host.querySelectorAll('.tf-miembro')).toHaveLength(3);
		expect(add.disabled).toBe(true);
		add.click();
		expect(host.querySelectorAll('.tf-miembro')).toHaveLength(3);

		const input = host.querySelector('.tf-miembro input') as HTMLInputElement;

		input.value = 'Ana';
		input.dispatchEvent(new Event('input'));
		expect(saved[saved.length - 1]).toEqual([['Ana'], [], []]);

		(host.querySelector('.tf-quitar') as HTMLButtonElement).click();
		expect(host.querySelectorAll('.tf-miembro')).toHaveLength(2);
		expect(add.disabled).toBe(false);
		expect(saved[saved.length - 1]).toEqual([[], []]);
	});

	it('keeps members the reader already had', () => {
		const host = document.createElement('div');

		render(
			host,
			{tema: {}, bloques: [newPiece('grupo', {id: 'g', campos: 'Nombre'})]},
			[],
			{modo: 'juego', valores: {}, grupos: {g: [['Ana'], ['Luis']]}},
			{onGrupo: () => undefined},
			defaultSheetTexts
		);
		expect(
			Array.from(host.querySelectorAll('.tf-miembro input')).map(
				i => (i as HTMLInputElement).value
			)
		).toEqual(['Ana', 'Luis']);
	});

	it('survives cleaning the design', () => {
		const design = cleanDesign({
			tema: undefined,
			bloques: [
				newPiece('grupo', {
					campos: 'Nombre, Vida',
					maximo: 99,
					inicial: -4
				})
			]
		});

		expect(design?.bloques[0]).toMatchObject({
			tipo: 'grupo',
			campos: 'Nombre, Vida',
			maximo: 30,
			inicial: 0
		});
	});
});
