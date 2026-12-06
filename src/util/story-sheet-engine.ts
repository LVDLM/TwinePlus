/*
The character sheet engine that is published with a story (see story-sheet).
Plain ES5 JavaScript that goes into the story JavaScript, so it works in any
story format that runs that script.

The story defines attributes, each with a formula for its starting value
("1d6+6", "2d6+12" or a fixed number). When a game starts, they are rolled once
and kept in the session storage. Markers in passages:

- data-ficha="cambiar" data-atributo data-valor data-id: changes an attribute
  once ("-2", "+1", "-1d6"). It never goes below 0 or, if the attribute has a
  cap, above its starting value.
- data-prueba="Atributo" data-id [data-gasta="1"]: a test. The reader presses a
  button, the dice are rolled and, if the result is no greater than the
  attribute, the inner data-resultado="exito" is shown; otherwise the
  data-resultado="fallo". data-gasta takes 1 point from the attribute after.
- data-dados="2d6" data-id: a button that rolls dice and shows the result.
- data-jugador="nombre": replaced with the name the reader gave the character.
- data-juego="inicio": the start of the story; the reader fills in a blank sheet
  (name, and each attribute rolled with a button or typed, as often as they
  like), unless the author turned that off and the dice are rolled for them.

Markers inside content that is hidden (a result that didn't happen) don't take
effect until it is shown.
*/

import {sheetRendererCode} from './story-sheet-renderer';

export const sheetEngineCode = `(function (F) {
${sheetRendererCode}

	var T = F.textos || {};
	var key = 'twine-ficha-' + F.id;
	var state = {atr: null, hechos: {}, nombre: '', campos: {}, marcas: {}, listo: true};
	var creating = null;
	var sheetHost = null;
	var draft = {};
	var button = null;
	var panel = null;
	var toast = null;
	var toastTimer = null;
	var scheduled = false;

	try {
		var saved = JSON.parse(window.sessionStorage.getItem(key) || 'null');

		if (saved && saved.atr && saved.hechos) {
			state = saved;
			state.nombre = state.nombre || '';
			state.campos = state.campos || {};
			state.marcas = state.marcas || {};
		}
	} catch (e) {}

	// Results stay hidden from the start, so nothing flashes before the test.

	if (document.head || document.documentElement) {
		var style = document.createElement('style');

		style.textContent = '[data-prueba] [data-resultado]{display:none}';
		(document.head || document.documentElement).appendChild(style);
	}

	function save() {
		try {
			window.sessionStorage.setItem(key, JSON.stringify(state));
		} catch (e) {}

		// Conditions on attributes are evaluated by the items engine.

		if (window.TwineObjetos && window.TwineObjetos.revisar) {
			window.TwineObjetos.revisar();
		}
	}

	function roll(formula) {
		var text = String(formula).replace(/\\s+/g, '');
		var match = /^(\\d*)d(\\d+)([+-]\\d+)?$/i.exec(text);

		if (!match) {
			var plain = parseInt(text, 10);

			return isNaN(plain) ? 0 : plain;
		}

		var count = match[1] ? parseInt(match[1], 10) : 1;
		var sides = parseInt(match[2], 10);
		var total = match[3] ? parseInt(match[3], 10) : 0;

		for (var i = 0; i < count; i++) {
			total += 1 + Math.floor(Math.random() * sides);
		}

		return total;
	}

	function find(name) {
		for (var i = 0; i < F.atributos.length; i++) {
			if (F.atributos[i].nombre === name) {
				return F.atributos[i];
			}
		}
		return null;
	}

	// A new game starts with a blank sheet that the reader fills in (unless the
	// author turned that off, and then the dice are rolled for them).

	// Attributes that share points get an equal split when nobody chooses.

	function startValue(attribute) {
		var shares = F.repartos || [];

		for (var i = 0; i < shares.length; i++) {
			if (shares[i].atributos.indexOf(attribute.nombre) !== -1) {
				return Math.floor(shares[i].total / shares[i].atributos.length);
			}
		}

		return Math.max(0, roll(attribute.formula));
	}

	function newGame() {
		var blank = F.creacion !== false;

		state = {atr: {}, hechos: {}, nombre: '', campos: {}, marcas: {}, listo: !blank};
		draft = {};

		for (var i = 0; i < F.atributos.length; i++) {
			var value = blank ? 0 : startValue(F.atributos[i]);

			state.atr[F.atributos[i].nombre] = {ini: value, act: value};
		}

		save();

		if (blank) {
			showCreation();
		}
	}

	function design() {
		return F.diseno || {tema: {}, bloques: []};
	}

	// The items the reader has, with their library data, for the sheet.

	function ownedItems() {
		var items = window.TwineObjetos;

		if (!items || !items.estado) {
			return [];
		}

		var result = [];

		items.estado().items.forEach(function (name) {
			var found = {nombre: name, grupo: '', tipo: 'objeto'};

			for (var i = 0; i < items.items.length; i++) {
				if (items.items[i].nombre === name) {
					found = items.items[i];
				}
			}

			result.push(found);
		});

		return result;
	}

	function saveQuiet() {
		try {
			window.sessionStorage.setItem(key, JSON.stringify(state));
		} catch (e) {}
	}

	function sheetData(mode) {
		ensure();

		return {
			modo: mode,
			valores: state.atr,
			borrador: draft,
			nombre: state.nombre,
			campos: state.campos,
			marcas: state.marcas,
			objetos: ownedItems()
		};
	}

	function hooks(onChange) {
		return {
			onValor: function (name, text) {
				draft[name] = text;

				if (onChange) {
					onChange();
				}
			},
			tirar: function (name) {
				var attribute = find(name);

				return Math.max(0, roll(attribute ? attribute.formula : 0));
			},
			onCampo: function (name, text) {
				if (name === 'nombre') {
					state.nombre = text;
				} else {
					state.campos[name] = text;
				}

				saveQuiet();
				schedule();
			},
			onMarca: function (id, list) {
				state.marcas[id] = list;
				saveQuiet();
			}
		};
	}

	function showCreation() {
		if (creating || !document.body) {
			return;
		}

		var overlay = document.createElement('div');
		var card = document.createElement('div');
		var host = document.createElement('div');
		var start = document.createElement('button');

		overlay.className = 'twine-ficha-creacion';
		overlay.setAttribute(
			'style',
			'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483002;background:rgba(0,0,0,.82);' +
				'display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto'
		);
		card.setAttribute('style', 'width:100%;max-width:760px;margin:auto');

		var notes = document.createElement('div');
		var shares = F.repartos || [];

		notes.setAttribute('style', 'margin-top:12px;font:14px sans-serif');

		function typed(name) {
			var text = String(draft[name] || '').replace(/\\s+/g, '');

			return /^[0-9]+$/.test(text) ? parseInt(text, 10) : -1;
		}

		function fill(text, values) {
			return String(text).replace(/\\{(\\w+)\\}/g, function (all, key) {
				return values[key] !== undefined ? values[key] : all;
			});
		}

		// One line per group of shared points, and whether all of them are right.

		function checkShares() {
			var good = true;

			notes.innerHTML = '';

			for (var i = 0; i < shares.length; i++) {
				var share = shares[i];
				var sum = 0;
				var low = false;

				for (var j = 0; j < share.atributos.length; j++) {
					var value = typed(share.atributos[j]);

					sum += Math.max(0, value);

					if (value < share.minimo) {
						low = true;
					}
				}

				var line = document.createElement('p');
				var text;
				var okay = false;

				if (sum < share.total) {
					text = T.repartoFalta || '{nombre}: llevas {n} de {total}. Te faltan {x}.';
				} else if (sum > share.total) {
					text = T.repartoSobra || '{nombre}: llevas {n} de {total}. Te pasas en {x}.';
				} else if (low) {
					text = T.repartoMinimo || '{nombre}: cada una necesita al menos {min}.';
				} else {
					text = T.repartoOk || '{nombre}: {total} puntos repartidos.';
					okay = true;
				}

				good = good && okay;
				line.textContent = fill(text, {
					nombre: share.nombre,
					n: sum,
					total: share.total,
					x: Math.abs(share.total - sum),
					min: share.minimo
				});
				line.setAttribute(
					'style',
					'margin:4px 0;padding:8px 10px;border-radius:6px;color:#fff;background:' +
						(okay ? '#2f855a' : '#b7791f')
				);
				notes.appendChild(line);
			}

			return good;
		}

		function ready() {
			var good = checkShares();

			for (var i = 0; i < F.atributos.length; i++) {
				if (typed(F.atributos[i].nombre) < 0) {
					return false;
				}
			}

			return good;
		}

		function refresh() {
			start.disabled = !ready();
			start.style.opacity = start.disabled ? '.5' : '1';
		}

		for (var g = 0; g < shares.length; g++) {
			for (var k = 0; k < shares[g].atributos.length; k++) {
				var member = find(shares[g].atributos[k]);

				if (member) {
					member.grupo = shares[g].nombre;
				}
			}
		}

		var creationHooks = hooks(refresh);

		twineFichaRender(host, design(), F.atributos, sheetData('crear'), creationHooks, T);
		start.type = 'button';
		start.textContent = T.empezar || 'Empezar aventura';
		start.setAttribute(
			'style',
			'display:block;width:100%;box-sizing:border-box;margin-top:12px;padding:12px;border:none;' +
				'border-radius:8px;background:#2b6cb0;color:#fff;font:bold 16px sans-serif;cursor:pointer'
		);
		start.onclick = function () {
			if (!ready()) {
				return;
			}

			F.atributos.forEach(function (attribute) {
				var value = parseInt(draft[attribute.nombre], 10);

				state.atr[attribute.nombre] = {ini: value, act: value};
			});
			state.nombre = state.nombre.replace(/^\\s+|\\s+$/g, '');
			state.listo = true;
			draft = {};
			save();
			document.body.removeChild(overlay);
			creating = null;
			say((T.personaje || 'Tu personaje') + ': ' + summary());
			schedule();
		};
		card.appendChild(host);
		card.appendChild(notes);
		card.appendChild(start);
		overlay.appendChild(card);
		document.body.appendChild(overlay);
		creating = overlay;
		refresh();
	}

	function ensure() {
		if (!state.atr) {
			var blank = F.creacion;

			F.creacion = false;
			newGame();
			F.creacion = blank;
		}

		for (var i = 0; i < F.atributos.length; i++) {
			if (!state.atr[F.atributos[i].nombre]) {
				var value = startValue(F.atributos[i]);

				state.atr[F.atributos[i].nombre] = {ini: value, act: value};
			}
		}
	}

	function value(name) {
		ensure();
		return state.atr[name] ? state.atr[name].act : 0;
	}

	function change(name, amount) {
		var attribute = find(name);

		ensure();

		if (!attribute || !state.atr[name]) {
			return;
		}

		var entry = state.atr[name];
		var next = entry.act + amount;

		if (attribute.tope !== false && next > entry.ini) {
			next = entry.ini;
		}

		entry.act = Math.max(0, next);
		save();
	}

	function say(text) {
		if (!document.body) {
			return;
		}

		if (!toast) {
			toast = document.createElement('div');
			toast.className = 'twine-ficha-aviso';
			toast.setAttribute('role', 'status');
			toast.setAttribute(
				'style',
				'position:fixed;left:50%;bottom:104px;transform:translateX(-50%);z-index:2147483000;' +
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
		}, 3200);
	}

	function summary() {
		ensure();
		return F.atributos
			.map(function (attribute) {
				return attribute.nombre + ' ' + state.atr[attribute.nombre].act;
			})
			.join(' \\u00B7 ');
	}

	function renderPanel() {
		if (!panel) {
			return;
		}

		// Don't redraw while the reader is typing in the sheet.

		if (sheetHost.contains(document.activeElement) && document.activeElement !== document.body) {
			return;
		}

		twineFichaRender(sheetHost, design(), F.atributos, sheetData('juego'), hooks(), T);
	}

	function closePanel() {
		if (panel) {
			panel.parentNode.removeChild(panel);
			panel = null;
		}
	}

	function openPanel() {
		panel = document.createElement('div');
		panel.className = 'twine-ficha-panel';
		panel.setAttribute(
			'style',
			'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483001;background:rgba(0,0,0,.6);' +
				'display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto'
		);
		panel.onclick = function (event) {
			if (event.target === panel) {
				closePanel();
			}
		};

		var card = document.createElement('div');
		var close = document.createElement('button');

		card.setAttribute('style', 'width:100%;max-width:760px;margin:auto;position:relative');
		close.type = 'button';
		close.className = 'twine-ficha-cerrar';
		close.textContent = '\\u00D7 ' + (T.cerrar || 'Cerrar');
		close.setAttribute(
			'style',
			'display:block;margin:0 0 8px auto;padding:6px 12px;border:1px solid rgba(255,255,255,.5);' +
				'border-radius:16px;background:rgba(20,20,20,.85);color:#fff;font:14px sans-serif;cursor:pointer'
		);
		close.onclick = closePanel;
		sheetHost = document.createElement('div');
		card.appendChild(close);
		card.appendChild(sheetHost);
		panel.appendChild(card);
		document.body.appendChild(panel);
		renderPanel();
	}

	function placeButton() {
		var backpack = document.querySelector('.twine-objetos-boton');
		var left = 12;

		if (backpack && backpack.style.display !== 'none') {
			left = backpack.offsetLeft + backpack.offsetWidth + 8;
		}

		button.style.left = left + 'px';
	}

	function updateButton() {
		if (!button && document.body && F.atributos.length > 0) {
			button = document.createElement('button');
			button.type = 'button';
			button.className = 'twine-ficha-boton';
			button.setAttribute(
				'style',
				'position:fixed;left:12px;bottom:12px;z-index:2147483000;padding:6px 10px;' +
					'border:1px solid rgba(255,255,255,.4);border-radius:18px;background:rgba(20,20,20,.75);' +
					'color:#fff;font:14px sans-serif;cursor:pointer;opacity:.8'
			);
			button.onclick = function () {
				if (panel) {
					closePanel();
					return;
				}

				openPanel();
			};
			document.body.appendChild(button);
		}

		if (button) {
			button.textContent = '\\u{1F4CB}';
			button.title = T.hoja || 'Hoja de Aventura';
			button.setAttribute('aria-label', T.hoja || 'Hoja de Aventura');
			placeButton();
		}

		renderPanel();
	}

	function blocked(element) {
		for (var node = element; node && node !== document.body; node = node.parentNode) {
			if (node.style && node.style.display === 'none') {
				return true;
			}

			if (node.hasAttribute && node.hasAttribute('data-resultado') && window.getComputedStyle(node).display === 'none') {
				return true;
			}
		}

		return false;
	}

	function show(element, shown) {
		element.style.display = shown ? 'inline' : 'none';
	}

	function outcome(element, record) {
		var results = element.querySelectorAll('[data-resultado]');

		for (var i = 0; i < results.length; i++) {
			show(results[i], results[i].getAttribute('data-resultado') === (record.ok ? 'exito' : 'fallo'));
		}
	}

	function message(name, record) {
		return (
			(T.sacado || 'Has sacado') + ' ' + record.tirada + ' (' + name + ': ' + record.valor + '): ' +
			(record.ok ? T.exito || 'Éxito' : T.fallo || 'Fallo')
		);
	}

	function makeButton(label, onclick) {
		var control = document.createElement('button');

		control.type = 'button';
		control.className = 'twine-ficha-tirada';
		control.textContent = label;
		control.setAttribute(
			'style',
			'display:inline-block;margin:2px 4px;padding:3px 10px;border:1px solid currentColor;' +
				'border-radius:14px;background:transparent;color:inherit;font:inherit;cursor:pointer'
		);
		control.onclick = onclick;
		return control;
	}

	function setupTest(element) {
		var name = element.getAttribute('data-prueba');
		var id = element.getAttribute('data-id');
		var gasta = element.getAttribute('data-gasta') === '1';
		var line = document.createElement('span');
		var results = element.querySelectorAll('[data-resultado]');
		var i;

		line.className = 'twine-ficha-linea';
		line.setAttribute('style', 'display:block;margin:4px 0');
		element.insertBefore(line, element.firstChild);

		if (!find(name)) {
			return;
		}

		if (id && state.hechos[id]) {
			line.textContent = message(name, state.hechos[id]);
			outcome(element, state.hechos[id]);
			return;
		}

		for (i = 0; i < results.length; i++) {
			show(results[i], false);
		}

		line.appendChild(
			makeButton('\\u{1F3B2} ' + (T.probar || 'Probar') + ' ' + name, function () {
				var total = roll(F.prueba || '2d6');
				var current = value(name);
				var record = {tirada: total, valor: current, ok: total <= current};

				if (id) {
					state.hechos[id] = record;
				}

				if (gasta) {
					change(name, -1);
				}

				save();
				line.textContent = message(name, record);
				outcome(element, record);
				updateButton();
				schedule();
			})
		);
	}

	function setupDice(element) {
		var formula = element.getAttribute('data-dados');
		var id = element.getAttribute('data-id');

		if (id && state.hechos[id] !== undefined) {
			element.textContent = '\\u{1F3B2} ' + formula + ' = ' + state.hechos[id];
			return;
		}

		element.appendChild(
			makeButton('\\u{1F3B2} ' + (T.tirar || 'Tirar') + ' ' + formula, function () {
				var total = roll(formula);

				if (id) {
					state.hechos[id] = total;
					save();
				}

				element.textContent = '\\u{1F3B2} ' + formula + ' = ' + total;
			})
		);
	}

	function handleChange(marker) {
		var name = marker.getAttribute('data-atributo');
		var id = marker.getAttribute('data-id');
		var text = String(marker.getAttribute('data-valor') || '0').replace(/\\s+/g, '');
		var negative = text.charAt(0) === '-';
		var amount = roll(text.replace(/^[+-]/, ''));

		if (!find(name) || (id && state.hechos[id])) {
			return;
		}

		if (id) {
			state.hechos[id] = true;
		}

		var before = value(name);

		change(name, negative ? -amount : amount);

		var after = value(name);

		if (after !== before) {
			say(name + ' ' + (after > before ? '+' : '\\u2212') + Math.abs(after - before) + ' (' + (T.ahora || 'ahora') + ' ' + after + ')');
		}
	}

	function check() {
		scheduled = false;

		var names = document.querySelectorAll('[data-jugador]');

		for (var n = 0; n < names.length; n++) {
			var shown = state.nombre || T.sinNombre || 'aventurero';

			if (names[n].textContent !== shown) {
				names[n].textContent = shown;
			}
		}

		if (state.atr && state.listo === false && F.creacion !== false && !creating) {
			showCreation();
		}

		var all = document.querySelectorAll('[data-ficha],[data-prueba],[data-dados],[data-juego]');

		for (var i = 0; i < all.length; i++) {
			var element = all[i];

			if (element.__ficha || blocked(element)) {
				continue;
			}

			element.__ficha = true;

			if (element.getAttribute('data-juego') === 'inicio') {
				newGame();

				if (state.listo) {
					say((T.personaje || 'Tu personaje') + ': ' + summary());
				}
			} else if (element.hasAttribute('data-ficha')) {
				handleChange(element);
			} else if (element.hasAttribute('data-prueba')) {
				ensure();
				setupTest(element);
			} else if (element.hasAttribute('data-dados')) {
				setupDice(element);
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

	F.valor = value;
	F.tirar = roll;
	F.reiniciar = function () {
		newGame();
		schedule();
	};
	F.estado = function () {
		ensure();

		var attributes = {};

		for (var name in state.atr) {
			attributes[name] = {inicial: state.atr[name].ini, actual: state.atr[name].act};
		}

		return {
			atributos: attributes,
			hechos: Object.keys(state.hechos).length,
			nombre: state.nombre,
			listo: state.listo !== false
		};
	};

	new MutationObserver(schedule).observe(document.documentElement, {
		childList: true,
		subtree: true
	});
	document.addEventListener('DOMContentLoaded', schedule);
	schedule();
})(window.TwineFicha);`;
