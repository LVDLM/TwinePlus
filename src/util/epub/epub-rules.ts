/*
Looks for game rules in the text of a gamebook: attributes with starting
values (fixed or with dice), points to distribute, starting equipment and
sentences about dice that can't be converted automatically. It only makes
suggestions; the author reviews each one before anything is created.
*/

export interface RuleAttribute {
	kind: 'atributo';
	nombre: string;
	/** Starting value: a number or dice such as "1d6+6". */
	formula: string;
	tope: boolean;
	/** Text the suggestion comes from. */
	source: string;
	/** Set when the points are split equally because the book lets you share. */
	reparto?: number;
}

export interface RuleItem {
	kind: 'objeto';
	nombre: string;
	source: string;
}

export interface RuleNote {
	kind: 'nota';
	source: string;
}

export type Rule = RuleAttribute | RuleItem | RuleNote;

const names =
	'destreza|habilidad|resistencia|suerte|fuerza|vida|impacto|energ[ií]a|magia|coraje|experiencia|skill|stamina|luck|strength|life|endurance|hit points';

const numberWords: Record<string, number> = {
	un: 1,
	una: 1,
	uno: 1,
	dos: 2,
	tres: 3,
	cuatro: 4,
	one: 1,
	two: 2,
	three: 3
};

function count(word: string) {
	const lower = word.toLowerCase();

	return numberWords[lower] ?? (parseInt(lower, 10) || 1);
}

function clean(text: string) {
	return text
		.replace(/[«»“”"]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function capitalize(text: string) {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

function sentences(text: string) {
	return text
		.split(/(?<=[.!?:])\s+(?=[A-ZÁÉÍÓÚ¡¿«"])/)
		.map(clean)
		.filter(sentence => sentence.length > 0);
}

/** Dice and base of a stretch of text: "30 + 1 dado", "tira dos dados y suma 12". */
function formulaIn(text: string, base?: number) {
	const dice = /\b(un|una|uno|dos|tres|cuatro|\d+|one|two|three)\s+dados?\b/i;
	const plus = /(\d+)\s*\+\s*(\d+|un|una|dos|tres)\s+dados?/i.exec(text);

	if (plus) {
		return `${count(plus[2])}d6+${plus[1]}`;
	}

	const roll = dice.exec(text);

	if (roll) {
		const added = /(?:suma|a[ñn]ade|m[aá]s|\+)\s*(\d+)/i.exec(
			text.substring(roll.index + roll[0].length)
		);
		const bonus = added ? parseInt(added[1], 10) : base;

		return bonus ? `${count(roll[1])}d6+${bonus}` : `${count(roll[1])}d6`;
	}

	return base !== undefined ? String(base) : undefined;
}

function baseFor(name: string, text: string) {
	const patterns = [
		new RegExp(
			`(?:con|de|comienzas con|empiezas con|inicia(?:s)?[^.]{0,30}con)\\s+(\\d+)\\s+puntos\\s+de\\s+${name}`,
			'i'
		),
		new RegExp(`${name}\\s*(?:inicial(?:es)?)?\\s*(?:de|es de|=|:)\\s*(\\d+)\\b`, 'i')
	];

	for (const pattern of patterns) {
		const found = pattern.exec(text);

		if (found) {
			return parseInt(found[1], 10);
		}
	}

	return undefined;
}

function limited(text: string) {
	return /(superar|sobrepasar|pasar de|superior a|m[aá]s de los? .{0,30}iniciales|no puede(?:s)? exceder)/i.test(
		text
	);
}

function detectAttributes(texts: string[]) {
	const found = new Map<string, RuleAttribute>();
	const joined = texts.join(' ');
	const all = texts.flatMap(sentences);
	const top = limited(joined);

	all.forEach((sentence, index) => {
		const matches = Array.from(
			sentence.matchAll(
				new RegExp(`\\b(?:puntos? de |puntuaci[oó]n de )?(${names})\\b`, 'gi')
			)
		);

		for (const match of matches) {
			const nombre = capitalize(match[1].toLowerCase());

			if (found.has(nombre)) {
				continue;
			}

			// The sentence and the next one, where dice are often explained.

			const window = `${sentence} ${all[index + 1] ?? ''} ${all[index + 2] ?? ''}`;
			const base = baseFor(match[1], window);
			const formula = formulaIn(window, base);

			if (
				formula === undefined ||
				!/puntos|inicial|empiez|comienz|inicia|tira|lanza|dado|valor/i.test(
					sentence
				)
			) {
				continue;
			}

			// Dice alone only count right after the name: "Destreza: tira un dado".

			if (
				base === undefined &&
				!/\+/.test(formula) &&
				!new RegExp(
					`${match[1]}[^.]{0,25}(?:(?:tira|lanza)\\b|\\d dado|un dado|dos dados)`,
					'i'
				).test(sentence)
			) {
				continue;
			}

			// A bare number needs a base tied to this attribute.

			if (/^\d+$/.test(formula) && base === undefined) {
				continue;
			}

			found.set(nombre, {
				kind: 'atributo',
				nombre,
				formula,
				tope: top,
				source: sentence.substring(0, 220)
			});
		}
	});

	return Array.from(found.values());
}

/** "Tienes 9 puntos para repartir entre lucha, observación y esfuerzo físico". */
function detectShare(texts: string[]): RuleAttribute[] {
	const all = texts.flatMap(sentences);
	const result: RuleAttribute[] = [];

	all.forEach((sentence, index) => {
		const total =
			/(\d+)\s+puntos[^.]{0,120}(?:repartir|distribuir|reparte)/i.exec(
				sentence
			) ??
			/(?:reparte|distribuye|repartir|distribuir)[^.]{0,40}?(\d+)\s+puntos/i.exec(
				sentence
			);

		if (!total) {
			return;
		}

		const list =
			/(?:facultades|habilidades|destrezas|caracter[ií]sticas)[^:.]{0,80}:\s*([^.]+)\./i.exec(
				`${all[index - 1] ?? ''} ${sentence} ${all[index + 1] ?? ''}`
			) ??
			/(?:entre|en)\s+(?:las\s+)?(?:\w+\s+)?(?:facultades|habilidades)\s*(?:de|:)?\s*([^.]*)/i.exec(
				sentence
			);
		const parts = (list?.[1] ?? '')
			.split(/,|\sy\s/)
			.map(part => clean(part))
			.filter(part => part.length > 1 && part.length < 30);

		if (parts.length < 2) {
			return;
		}

		const each = Math.max(1, Math.floor(parseInt(total[1], 10) / parts.length));

		for (const part of parts) {
			result.push({
				kind: 'atributo',
				nombre: capitalize(part.toLowerCase()),
				formula: String(each),
				tope: false,
				source: sentence.substring(0, 220),
				reparto: parseInt(total[1], 10)
			});
		}
	});

	return result;
}

function detectItems(texts: string[]): RuleItem[] {
	const result: RuleItem[] = [];
	const seen = new Set<string>();

	for (const sentence of texts.flatMap(sentences)) {
		const found =
			/\b(?:portas|llevas(?: contigo)?|equipo inicial[^:]*:)\s+([^.]+)\./i.exec(
				sentence
			);

		if (!found) {
			continue;
		}

		for (const part of found[1].split(/,|\sy\s|\sas[ií] como\s/)) {
			const name = clean(part)
				.replace(/\s+(en|atad[oa]s?|que|colgad[oa]s?)\s.*$/i, '')
				.replace(/^(un|una|unos|unas|el|la|los|las)\s+/i, '')
				.replace(/^trozo de /i, 'trozo de ');

			if (
				name.length < 3 ||
				name.length > 40 ||
				/^otr[oa]s?\b|\d|puntos|jugada/i.test(name) ||
				/^\w+s\s+(un|una|unos|unas|el|la|los|las)\s/i.test(name) ||
				seen.has(name.toLowerCase())
			) {
				continue;
			}

			seen.add(name.toLowerCase());
			result.push({
				kind: 'objeto',
				nombre: capitalize(name),
				source: sentence.substring(0, 220)
			});
		}
	}

	return result.slice(0, 10);
}

/** Sentences about dice that can't be turned into something automatically. */
function detectNotes(texts: string[]): RuleNote[] {
	return texts
		.flatMap(sentences)
		.filter(
			sentence =>
				/\b(dados?|tirada|tirar|tira|lanza|lanzas|recuperaci[oó]n|combate)\b/i.test(
					sentence
				) &&
				/(dados?|tira|lanza|jugada)/i.test(sentence) &&
				sentence.length > 30
		)
		.slice(0, 8)
		.map(sentence => ({kind: 'nota', source: sentence.substring(0, 260)}));
}

/**
 * Finds rule suggestions in the texts of the first documents of a book. Pass
 * the plain text of each document, in reading order.
 */
export function detectRules(texts: string[]): Rule[] {
	const attributes = detectAttributes(texts);
	const known = new Set(attributes.map(a => a.nombre.toLowerCase()));
	const share = detectShare(texts).filter(a => !known.has(a.nombre.toLowerCase()));
	const totals = new Set(share.map(a => String(a.reparto)));

	// The total to share isn't an attribute itself.

	for (let i = attributes.length - 1; i >= 0; i--) {
		if (totals.has(attributes[i].formula)) {
			attributes.splice(i, 1);
		}
	}

	return [
		...attributes,
		...share,
		...detectItems(texts),
		...detectNotes(texts)
	];
}
