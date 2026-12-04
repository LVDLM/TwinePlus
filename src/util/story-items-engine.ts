/*
The items engine that is published with a story (see story-items). Plain ES5
JavaScript that goes into the story JavaScript, so it works in any story
format that runs that script.

Markers in passages:

- data-objeto="dar|quitar" data-item data-id: gives or takes an item, once per
  marker, so revisiting a passage doesn't repeat it.
- data-si="'Llave' y 'Magia' ≥ 8": shown only if the condition holds (items
  between quotes, attributes of the character sheet compared with a number).
- data-requiere / data-excluye="Item": the element is shown only if the reader
  has (or doesn't have) the item; data-modo="gris" shows it disabled instead
  of hiding it.
- data-juego="inicio": the start of the story; empties the reader's items.

Markers inside content that is hidden don't take effect until it is shown.

The reader's items are kept in the session storage, so they survive a reload
but not a new visit. Maps open as an image from the backpack.
*/

export const itemsEngineCode = `(function (J) {
	var T = J.textos || {};
	var key = 'twine-objetos-' + J.id;
	var state = {items: {}, hechos: {}};
	var button = null;
	var panel = null;
	var toast = null;
	var toastTimer = null;
	var scheduled = false;

	try {
		var saved = JSON.parse(window.sessionStorage.getItem(key) || 'null');

		if (saved && saved.items && saved.hechos) {
			state = saved;
		}
	} catch (e) {}

	function save() {
		try {
			window.sessionStorage.setItem(key, JSON.stringify(state));
		} catch (e) {}
	}

	function find(name) {
		for (var i = 0; i < J.items.length; i++) {
			if (J.items[i].nombre === name) {
				return J.items[i];
			}
		}
		return null;
	}

	function has(name) {
		return state.items[name] === true;
	}

	function owned() {
		var list = [];

		for (var i = 0; i < J.items.length; i++) {
			if (has(J.items[i].nombre)) {
				list.push(J.items[i]);
			}
		}
		return list;
	}

	function say(text) {
		if (!document.body) {
			return;
		}

		if (!toast) {
			toast = document.createElement('div');
			toast.className = 'twine-objetos-aviso';
			toast.setAttribute('role', 'status');
			toast.setAttribute(
				'style',
				'position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:2147483000;' +
					'padding:8px 16px;border-radius:18px;background:rgba(20,20,20,.88);color:#fff;' +
					'font:14px sans-serif;max-width:80vw;text-align:center;pointer-events:none'
			);
			document.body.appendChild(toast);
		}

		toast.textContent = text;
		toast.style.display = 'block';
		window.clearTimeout(toastTimer);
		toastTimer = window.setTimeout(function () {
			toast.style.display = 'none';
		}, 2800);
	}

	function openMap(item) {
		var overlay = document.createElement('div');
		var box = document.createElement('div');
		var title = document.createElement('strong');
		var close = document.createElement('button');

		overlay.className = 'twine-objetos-mapa';
		overlay.setAttribute(
			'style',
			'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483001;background:rgba(0,0,0,.8);' +
				'display:flex;align-items:center;justify-content:center;padding:16px'
		);
		box.setAttribute(
			'style',
			'background:#fff;color:#222;border-radius:8px;padding:12px;max-width:95vw;max-height:95vh;' +
				'overflow:auto;font:14px sans-serif;text-align:center'
		);
		title.textContent = item.nombre;
		title.style.display = 'block';
		title.style.marginBottom = '8px';
		box.appendChild(title);

		if (item.imagen) {
			var image = document.createElement('img');

			image.src = item.imagen;
			image.alt = item.nombre;
			image.setAttribute('style', 'max-width:100%;max-height:78vh;display:block;margin:0 auto');
			box.appendChild(image);
		}

		if (item.descripcion) {
			var text = document.createElement('p');

			text.textContent = item.descripcion;
			box.appendChild(text);
		}

		close.type = 'button';
		close.textContent = T.cerrar || 'Cerrar';
		close.setAttribute('style', 'margin-top:8px;padding:4px 14px;cursor:pointer;font:inherit');
		close.onclick = function () {
			document.body.removeChild(overlay);
		};
		overlay.onclick = function (event) {
			if (event.target === overlay) {
				close.onclick();
			}
		};
		box.appendChild(close);
		overlay.appendChild(box);
		document.body.appendChild(overlay);
	}

	function renderPanel() {
		if (!panel) {
			return;
		}

		panel.innerHTML = '';

		var list = owned();
		var head = document.createElement('strong');

		head.textContent = T.mochila || 'Mochila';
		head.style.display = 'block';
		head.style.marginBottom = '6px';
		panel.appendChild(head);

		if (list.length === 0) {
			var empty = document.createElement('div');

			empty.textContent = T.vacia || '';
			panel.appendChild(empty);
			return;
		}

		var groups = (J.grupos || []).map(function (group) {
			return group.nombre;
		});

		list.forEach(function (item) {
			if (item.grupo && groups.indexOf(item.grupo) === -1) {
				groups.push(item.grupo);
			}
		});
		groups.push(undefined);

		groups.forEach(function (name) {
			var inGroup = list.filter(function (item) {
				return name === undefined ? !item.grupo || groups.indexOf(item.grupo) === -1 : item.grupo === name;
			});

			if (inGroup.length === 0) {
				return;
			}

			if (name !== undefined) {
				var title = document.createElement('div');

				title.textContent = name;
				title.setAttribute('style', 'margin-top:6px;font-size:12px;opacity:.7;text-transform:uppercase');
				panel.appendChild(title);
			}

			inGroup.forEach(function (item) {
				var row = document.createElement(item.tipo === 'mapa' ? 'button' : 'div');

				row.textContent = (item.tipo === 'mapa' ? '\\u{1F5FA} ' : '') + item.nombre;
				row.title = item.descripcion || '';
				row.setAttribute(
					'style',
					'display:block;width:100%;text-align:left;padding:3px 0;font:inherit;color:inherit;' +
						'background:transparent;border:0;' +
						(item.tipo === 'mapa' ? 'cursor:pointer;text-decoration:underline' : '')
				);

				if (item.tipo === 'mapa') {
					row.type = 'button';
					row.onclick = function () {
						openMap(item);
					};
				}

				panel.appendChild(row);

				if (item.tipo !== 'mapa' && item.descripcion) {
					var detail = document.createElement('div');

					detail.textContent = item.descripcion;
					detail.setAttribute('style', 'font-size:12px;opacity:.7;margin-bottom:2px');
					panel.appendChild(detail);
				}
			});
		});
	}

	function togglePanel() {
		if (panel) {
			panel.parentNode.removeChild(panel);
			panel = null;
			return;
		}

		panel = document.createElement('div');
		panel.className = 'twine-objetos-panel';
		panel.setAttribute(
			'style',
			'position:fixed;left:12px;bottom:56px;z-index:2147483000;padding:10px 12px;' +
				'border:1px solid rgba(255,255,255,.4);border-radius:10px;background:rgba(20,20,20,.92);' +
				'color:#fff;font:14px sans-serif;min-width:200px;max-width:min(320px,80vw);' +
				'max-height:60vh;overflow:auto'
		);
		document.body.appendChild(panel);
		renderPanel();
	}

	function updateButton() {
		var count = owned().length;

		if (count === 0 && !button) {
			return;
		}

		if (!button && document.body) {
			button = document.createElement('button');
			button.type = 'button';
			button.className = 'twine-objetos-boton';
			button.setAttribute(
				'style',
				'position:fixed;left:12px;bottom:12px;z-index:2147483000;padding:6px 10px;' +
					'border:1px solid rgba(255,255,255,.4);border-radius:18px;background:rgba(20,20,20,.75);' +
					'color:#fff;font:14px sans-serif;cursor:pointer;opacity:.8'
			);
			button.onclick = togglePanel;
			document.body.appendChild(button);
		}

		if (button) {
			button.textContent = '\\u{1F392} ' + count;
			button.title = T.mochila || 'Mochila';
			button.setAttribute('aria-label', T.mochila || 'Mochila');
			button.style.display = count === 0 ? 'none' : '';
		}

		renderPanel();
	}

	// Conditions: 'Llave' && 'Magia' >= 8 (see story-conditions).

	var OPS = '\\u2265\\u2264=\\u2260';

	function tokens(text) {
		var list = [];
		var i = 0;

		while (i < text.length) {
			var c = text.charAt(i);

			if (c === ' ' || c === '\\t' || c === '\\n') {
				i++;
			} else if (c === "'" || c === '"') {
				var end = text.indexOf(c, i + 1);

				if (end < 0) {
					return null;
				}

				list.push({t: 's', v: text.substring(i + 1, end)});
				i = end + 1;
			} else if (c >= '0' && c <= '9') {
				var j = i;

				while (j < text.length && text.charAt(j) >= '0' && text.charAt(j) <= '9') {
					j++;
				}

				list.push({t: 'n', v: parseInt(text.substring(i, j), 10)});
				i = j;
			} else if (c === '(' || c === ')') {
				list.push({t: c});
				i++;
			} else if (OPS.indexOf(c) >= 0) {
				list.push({t: 'o', v: c});
				i++;
			} else {
				var word = /^[a-z\\u00e1\\u00e9\\u00ed\\u00f3\\u00fa\\u00fc]+/i.exec(text.substring(i));

				word = word ? word[0].toLowerCase() : '';

				if (word !== 'y' && word !== 'o' && word !== 'no') {
					return null;
				}

				list.push({t: 'o', v: word});
				i += word.length;
			}
		}

		return list;
	}

	function attribute(name) {
		var sheet = window.TwineFicha;

		return sheet && sheet.valor ? sheet.valor(name) : 0;
	}

	function compare(a, op, b) {
		return op === '\\u2265' ? a >= b : op === '\\u2264' ? a <= b : op === '=' ? a === b : a !== b;
	}

	// Returns true, false or null when the condition can't be read.
	function holds(text) {
		var list = tokens(text);
		var pos = 0;
		var broken = false;

		if (!list) {
			return null;
		}

		function orExpr() {
			var value = andExpr();

			while (list[pos] && list[pos].t === 'o' && list[pos].v === 'o') {
				pos++;

				var right = andExpr();

				value = value || right;
			}

			return value;
		}

		function andExpr() {
			var value = notExpr();

			while (list[pos] && list[pos].t === 'o' && list[pos].v === 'y') {
				pos++;

				var right = notExpr();

				value = value && right;
			}

			return value;
		}

		function notExpr() {
			if (list[pos] && list[pos].t === 'o' && list[pos].v === 'no') {
				pos++;
				return !notExpr();
			}

			return primary();
		}

		function primary() {
			var token = list[pos];

			if (!token) {
				broken = true;
				return false;
			}

			if (token.t === '(') {
				pos++;

				var inner = orExpr();

				if (!list[pos] || list[pos].t !== ')') {
					broken = true;
					return false;
				}

				pos++;
				return inner;
			}

			if (token.t !== 's') {
				broken = true;
				return false;
			}

			pos++;

			var next = list[pos];

			if (next && next.t === 'o' && OPS.indexOf(next.v) >= 0) {
				if (!list[pos + 1] || list[pos + 1].t !== 'n') {
					broken = true;
					return false;
				}

				pos += 2;
				return compare(attribute(token.v), next.v, list[pos - 1].v);
			}

			return has(token.v);
		}

		var result = orExpr();

		return broken || pos !== list.length ? null : result;
	}

	function gate(element, kind) {
		var name = element.getAttribute('data-' + kind);
		var ok = kind === 'requiere' ? has(name) : kind === 'excluye' ? !has(name) : holds(name) !== false;
		var gray = element.getAttribute('data-modo') === 'gris';

		if (ok) {
			element.style.display = '';
			element.style.opacity = '';
			element.style.pointerEvents = '';
			element.removeAttribute('aria-disabled');
			element.removeAttribute('title');
		} else if (gray) {
			element.style.display = '';
			element.style.opacity = '0.45';
			element.style.pointerEvents = 'none';
			element.setAttribute('aria-disabled', 'true');
			element.title = kind === 'requiere' ? (T.necesitas || 'Necesitas') + ': ' + name : kind === 'si' ? T.condicion || '' : '';
		} else {
			element.style.display = 'none';
		}
	}

	function evaluate() {
		var gates = document.querySelectorAll('[data-requiere],[data-excluye],[data-si]');

		for (var i = 0; i < gates.length; i++) {
			if (gates[i].hasAttribute('data-requiere')) {
				gate(gates[i], 'requiere');
			}

			if (gates[i].hasAttribute('data-excluye')) {
				gate(gates[i], 'excluye');
			}

			if (gates[i].hasAttribute('data-si')) {
				gate(gates[i], 'si');
			}
		}
	}

	function handle(marker) {
		var kind = marker.getAttribute('data-objeto');
		var name = marker.getAttribute('data-item');
		var id = marker.getAttribute('data-id');

		if (marker.getAttribute('data-juego') === 'inicio') {
			state = {items: {}, hechos: {}};
			save();
			return;
		}

		if (!find(name) || (id && state.hechos[id])) {
			return;
		}

		if (id) {
			state.hechos[id] = true;
		}

		if (kind === 'dar' && !has(name)) {
			state.items[name] = true;
			say((T.obtenido || 'Has obtenido') + ': ' + name);
		} else if (kind === 'quitar' && has(name)) {
			delete state.items[name];
			say((T.perdido || 'Has perdido') + ': ' + name);
		}

		save();
	}

	function blocked(element) {
		for (var node = element; node && node !== document.body; node = node.parentNode) {
			if (node.style && node.style.display === 'none') {
				return true;
			}

			if (node.hasAttribute && node.hasAttribute('data-resultado') && window.getComputedStyle(node).display === 'none') {
				return true;
			}

			if (node.getAttribute && node.getAttribute('aria-disabled') === 'true') {
				return true;
			}
		}

		return false;
	}

	function check() {
		scheduled = false;

		var again = true;
		var rounds = 0;

		// Markers inside content that is hidden don't count, so conditions are
		// applied before and after each round of markers.

		while (again && rounds++ < 6) {
			again = false;
			evaluate();

			var markers = document.querySelectorAll('[data-objeto],[data-juego]');

			for (var i = 0; i < markers.length; i++) {
				if (!markers[i].__objeto && !blocked(markers[i])) {
					markers[i].__objeto = true;
					handle(markers[i]);
					again = true;
				}
			}
		}

		updateButton();
	}

	function schedule() {
		if (!scheduled) {
			scheduled = true;
			window.setTimeout(check, 0);
		}
	}

	J.tiene = has;
	J.revisar = schedule;
	J.reiniciar = function () {
		state = {items: {}, hechos: {}};
		save();
		schedule();
	};
	J.estado = function () {
		return {
			items: owned().map(function (item) {
				return item.nombre;
			}),
			hechos: Object.keys(state.hechos).length
		};
	};

	new MutationObserver(schedule).observe(document.documentElement, {
		childList: true,
		subtree: true
	});
	document.addEventListener('DOMContentLoaded', schedule);
	schedule();
})(window.TwineObjetos);`;
