/*
Conditions for content that depends on the reader's items and attributes:

	'Llave'                     the reader has the item Llave
	no 'Llave'                  ...doesn't have it
	'Magia' ≥ 8                 the attribute Magia is at least 8
	'Llave' y 'Magia' ≥ 8       both; "o" means either; "no" negates; ( ) group

A name between quotes followed by a comparison (≥ ≤ = ≠) and a number is an
attribute; any other name between quotes is an item. The stored form uses only
words and symbols that are safe inside an HTML attribute (never < > & "), so
>=, <=, ==, !=, &&, || and ! are accepted when typing and converted (see
normalizeCondition). The engine that runs them (story-items-engine) understands
the same language.
*/

export type ConditionNode =
	| {kind: 'item'; name: string}
	| {kind: 'attribute'; name: string; op: string; value: number}
	| {kind: 'and' | 'or'; left: ConditionNode; right: ConditionNode}
	| {kind: 'not'; operand: ConditionNode};

interface Token {
	type: 'string' | 'number' | 'op' | 'open' | 'close';
	value: string;
	from: number;
	to: number;
}

const comparisons = ['≥', '≤', '=', '≠'];

function tokenize(expression: string): Token[] | undefined {
	const tokens: Token[] = [];
	let i = 0;

	while (i < expression.length) {
		const char = expression[i];

		if (/\s/.test(char)) {
			i++;
		} else if (char === "'" || char === '"') {
			const end = expression.indexOf(char, i + 1);

			if (end === -1) {
				return undefined;
			}

			tokens.push({
				type: 'string',
				value: expression.substring(i + 1, end),
				from: i,
				to: end + 1
			});
			i = end + 1;
		} else if (/\d/.test(char)) {
			const number = /^\d+/.exec(expression.substring(i)) as RegExpExecArray;

			tokens.push({type: 'number', value: number[0], from: i, to: i + number[0].length});
			i += number[0].length;
		} else if (char === '(' || char === ')') {
			tokens.push({type: char === '(' ? 'open' : 'close', value: char, from: i, to: i + 1});
			i++;
		} else if (comparisons.includes(char)) {
			tokens.push({type: 'op', value: char, from: i, to: i + 1});
			i++;
		} else {
			const word = /^[a-záéíóúü]+/i.exec(expression.substring(i))?.[0].toLowerCase();

			if (!word || !['y', 'o', 'no'].includes(word)) {
				return undefined;
			}

			tokens.push({type: 'op', value: word, from: i, to: i + word.length});
			i += word.length;
		}
	}

	return tokens;
}

/** Reads a condition; undefined if it isn't valid. */
export function parseCondition(expression: string): ConditionNode | undefined {
	const tokens = tokenize(expression);

	if (!tokens || tokens.length === 0) {
		return undefined;
	}

	let position = 0;

	function parseOr(): ConditionNode | undefined {
		let left = parseAnd();

		while (left && tokens![position]?.value === 'o') {
			position++;

			const right = parseAnd();

			left = right ? {kind: 'or', left, right} : undefined;
		}

		return left;
	}

	function parseAnd(): ConditionNode | undefined {
		let left = parseNot();

		while (left && tokens![position]?.value === 'y') {
			position++;

			const right = parseNot();

			left = right ? {kind: 'and', left, right} : undefined;
		}

		return left;
	}

	function parseNot(): ConditionNode | undefined {
		if (tokens![position]?.type === 'op' && tokens![position].value === 'no') {
			position++;

			const operand = parseNot();

			return operand ? {kind: 'not', operand} : undefined;
		}

		return parsePrimary();
	}

	function parsePrimary(): ConditionNode | undefined {
		const token = tokens![position];

		if (!token) {
			return undefined;
		}

		if (token.type === 'open') {
			position++;

			const inner = parseOr();

			if (!inner || tokens![position]?.type !== 'close') {
				return undefined;
			}

			position++;
			return inner;
		}

		if (token.type !== 'string') {
			return undefined;
		}

		position++;

		const next = tokens![position];

		if (next?.type === 'op' && comparisons.includes(next.value)) {
			const number = tokens![position + 1];

			if (number?.type !== 'number') {
				return undefined;
			}

			position += 2;
			return {
				kind: 'attribute',
				name: token.value,
				op: next.value,
				value: Number(number.value)
			};
		}

		return {kind: 'item', name: token.value};
	}

	const result = parseOr();

	return result && position === tokens.length ? result : undefined;
}

export function isValidCondition(expression: string) {
	return parseCondition(expression) !== undefined;
}

/** Items and attributes a condition refers to. */
export function conditionReferences(expression: string) {
	const items = new Set<string>();
	const attributes = new Set<string>();

	function visit(node?: ConditionNode) {
		if (!node) {
			return;
		}

		if (node.kind === 'item') {
			items.add(node.name);
		} else if (node.kind === 'attribute') {
			attributes.add(node.name);
		} else if (node.kind === 'not') {
			visit(node.operand);
		} else {
			visit(node.left);
			visit(node.right);
		}
	}

	visit(parseCondition(expression));
	return {items: Array.from(items), attributes: Array.from(attributes)};
}

/** Turns ASCII operators typed by hand into the stored form. */
export function normalizeCondition(expression: string) {
	return expression
		.replace(/&&/g, ' y ')
		.replace(/\|\|/g, ' o ')
		.replace(/>=|=>/g, '≥')
		.replace(/<=|=</g, '≤')
		.replace(/!=|<>/g, '≠')
		.replace(/==/g, '=')
		.replace(/!/g, ' no ')
		.replace(/["<>&]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/** A readable version of a condition, for chips and tooltips. */
export function describeCondition(expression: string) {
	return normalizeCondition(expression).replace(/'/g, '');
}

/** Renames an item or an attribute inside a condition. */
export function renameInCondition(
	expression: string,
	from: string,
	to: string,
	kind: 'item' | 'attribute'
) {
	const tokens = tokenize(expression);

	if (!tokens) {
		return expression;
	}

	let result = expression;

	for (let i = tokens.length - 1; i >= 0; i--) {
		const token = tokens[i];
		const isAttribute =
			tokens[i + 1]?.type === 'op' && comparisons.includes(tokens[i + 1].value);

		if (
			token.type === 'string' &&
			token.value === from &&
			isAttribute === (kind === 'attribute')
		) {
			result = result.substring(0, token.from) + `'${to}'` + result.substring(token.to);
		}
	}

	return result;
}

export type ConditionRow =
	| {kind: 'tiene' | 'notiene'; name: string}
	| {kind: 'atributo'; name: string; op: string; value: number};

/** Builds a condition from rows, joined with "y" (all) or "o" (any). */
export function buildCondition(rows: ConditionRow[], mode: 'y' | 'o' = 'y') {
	return rows
		.map(row =>
			row.kind === 'atributo'
				? `'${row.name}' ${row.op} ${row.value}`
				: row.kind === 'tiene'
					? `'${row.name}'`
					: `no '${row.name}'`
		)
		.join(mode === 'y' ? ' y ' : ' o ');
}

export const conditionOperators = comparisons;
