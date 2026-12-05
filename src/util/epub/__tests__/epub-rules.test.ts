import {detectRules} from '../epub-rules';

const pax =
	'Puntos de impacto Igual que Bern tienes una fuerza vital específica, representada por puntos de «impacto». Como guerrero experto, Bern Vallenshield inicia su aventura con 30 puntos de «impacto» y tiene, además, la oportunidad de mejorar su puntuación mediante el azar. Tira un dado y suma el resultado a los 30 puntos de «impacto» establecidos como punto de partida. En ningún caso esta puntuación puede ser superior a los 32 puntos de «impacto» iniciales. Puntos de habilidad Ya puedes determinar las habilidades de tu personaje. Las facultades de Bern en este relato son las de: lucha, observación y esfuerzo físico. Tienes un total de 9 puntos de «habilidad», que puedes repartir como mejor te parezca entre las 3 facultades de Bern.';

const cavernas =
	'Estás bien adiestrado en el uso de las armas y eres un adversario muy difícil. Portas una espada y un puñal y vistes una casaca verde de manga larga. Llevas contigo frascos de aceite, yescas, un trozo de cuerda y otros pertrechos en una bolsa de piel atada a tu cinturón, así como agua y alimentos en un saco que te cuelga del hombro.';

describe('detectRules', () => {
	it('finds an attribute with a base and dice', () => {
		const rules = detectRules([pax]);
		const impact = rules.find(r => r.kind === 'atributo' && r.nombre === 'Impacto');

		expect(impact).toMatchObject({formula: '1d6+30', tope: true});
	});

	it('suggests points to share equally', () => {
		const names = detectRules([pax])
			.filter(r => r.kind === 'atributo' && r.reparto === 9)
			.map(r => (r.kind === 'atributo' ? [r.nombre, r.formula] : []));

		expect(names).toEqual([
			['Lucha', '3'],
			['Observación', '3'],
			['Esfuerzo físico', '3']
		]);
	});

	it('finds the standard Destreza/Resistencia/Suerte formulas', () => {
		const rules = detectRules([
			'Destreza: tira un dado y suma 6. Resistencia: tira dos dados y suma 12. Suerte: tira un dado y suma 6.'
		]);

		expect(
			rules.filter(r => r.kind === 'atributo').map(r => r.kind === 'atributo' && r.formula)
		).toEqual(['1d6+6', '2d6+12', '1d6+6']);
	});

	it('finds starting equipment and ignores vague items', () => {
		const items = detectRules([cavernas])
			.filter(r => r.kind === 'objeto')
			.map(r => (r.kind === 'objeto' ? r.nombre : ''));

		expect(items).toEqual([
			'Espada',
			'Puñal',
			'Frascos de aceite',
			'Yescas',
			'Trozo de cuerda',
			'Agua',
			'Alimentos'
		]);
	});

	it('finds nothing in plain narrative', () => {
		expect(
			detectRules(['Al entrar en el pasadizo oyes ruido de piedras. El brujo ríe y combate contigo.'])
		).toEqual([]);
	});
});
