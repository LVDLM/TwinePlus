/*
Draws a character sheet from its design (see story-sheet). It's plain ES5
JavaScript that goes into the story script with the sheet engine, and that the
sheet designer in the editor runs too, so what authors see is what readers get.

	twineFichaRender(host, design, attributes, data, hooks, texts)

- design: {tema: {...}, bloques: [...]}.
- attributes: [{nombre, formula}].
- data: {modo: 'crear' | 'juego', valores: {name: {ini, act}}, borrador: {name: text},
  nombre, campos: {key: text}, marcas: {blockId: [bool]}, objetos: [{nombre, grupo, tipo}]}.
- hooks: {onValor(name, text), tirar(name) -> number, onCampo(key, text), onMarca(id, list)}.
*/

export const sheetRendererCode = `var TF_FUENTES = {
	clasica: 'Georgia, "Times New Roman", serif',
	comic: '"Comic Sans MS", "Chalkboard SE", "Marker Felt", cursive',
	retro: '"Courier New", Courier, monospace',
	limpia: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
};

function twineFichaEstilo() {
	if (document.getElementById('twine-ficha-estilo')) {
		return;
	}

	var css = [
		'.tf-hoja{background:var(--tf-f);color:var(--tf-t);font-family:var(--tf-font);padding:14px;border-radius:10px;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:10px;font-size:15px;line-height:1.3;text-align:left}',
		'.tf-hoja *{box-sizing:border-box}',
		'.tf-b{min-width:0;padding:8px 10px;border:1px solid var(--tf-a);border-radius:4px;background:transparent;background:color-mix(in srgb,var(--tf-t) 6%,transparent)}',
		'.tf-borde-doble .tf-b{border:3px double var(--tf-a)}',
		'.tf-borde-sombra .tf-b{box-shadow:3px 3px 0 var(--tf-a)}',
		'.tf-borde-marco .tf-b{border:2px solid var(--tf-a);border-radius:14px 4px 14px 4px}',
		'.tf-borde-ninguno .tf-b{border:none;background:transparent;padding:4px 2px}',
		'.tf-hoja .tf-b-cabecera{text-align:center;border:none;background:transparent;box-shadow:none;padding:4px}',
		'.tf-b h2{margin:0;color:var(--tf-a);font-size:1.8em;letter-spacing:.02em;line-height:1.15}',
		'.tf-sub{margin:.2em 0 0;opacity:.85}',
		'.tf-et{display:block;font-weight:bold;color:var(--tf-a);text-transform:uppercase;font-size:.78em;letter-spacing:.06em;margin-bottom:4px}',
		'.tf-b input[type=text],.tf-b input[type=number],.tf-b textarea{width:100%;font:inherit;color:var(--tf-t);background:transparent;background:color-mix(in srgb,var(--tf-t) 10%,transparent);border:none;border-bottom:1px solid var(--tf-a);padding:3px 4px;border-radius:2px}',
		'.tf-b textarea{min-height:6em;resize:vertical;border:1px solid var(--tf-a)}',
		'.tf-valor{font-size:2em;font-weight:bold;text-align:center;line-height:1.1}',
		'.tf-valor small{font-size:.5em;font-weight:normal;opacity:.7}',
		'.tf-linea{display:flex;justify-content:space-between;align-items:baseline;gap:8px;border-bottom:1px dotted var(--tf-a);padding:2px 0}',
		'.tf-linea strong{font-size:1.1em}',
		'.tf-entrada{display:flex;align-items:center;gap:6px}',
		'.tf-entrada input{width:4.5em!important;text-align:center}',
		'.tf-dado{font:inherit;font-size:.85em;color:var(--tf-t);background:transparent;border:1px solid var(--tf-a);border-radius:12px;padding:2px 8px;cursor:pointer;white-space:nowrap}',
		'.tf-casillas{display:flex;flex-wrap:wrap;gap:4px}',
		'.tf-casilla{width:24px;height:24px;border:1.5px solid var(--tf-a);background:transparent;border-radius:3px;padding:0;font:inherit;font-size:.72em;color:var(--tf-t);cursor:default}',
		'.tf-marcable .tf-casilla{cursor:pointer}',
		'.tf-casilla.tf-llena{background:var(--tf-a);color:var(--tf-f)}',
		'.tf-redonda .tf-casilla{border-radius:50%}',
		'.tf-barra{height:16px;border:1px solid var(--tf-a);border-radius:8px;overflow:hidden;background:transparent;background:color-mix(in srgb,var(--tf-t) 10%,transparent)}',
		'.tf-barra>span{display:block;height:100%;background:var(--tf-a)}',
		'.tf-lista{list-style:none;margin:0;padding:0}',
		'.tf-lista li{border-bottom:1px solid var(--tf-a);min-height:1.8em;padding:2px 0}',
		'.tf-b img{max-width:100%;max-height:var(--tf-h,170px);display:block;margin:0 auto}',
		'.tf-fijo{font-size:.85em;opacity:.9;white-space:pre-wrap}',
		'@media (max-width:560px){.tf-hoja .tf-b{grid-column:span 12!important}}'
	];

	for (var n = 1; n <= 12; n++) {
		css.push('.tf-hoja .tf-c' + n + '{grid-column:span ' + n + '}');
	}

	var style = document.createElement('style');

	style.id = 'twine-ficha-estilo';
	style.textContent = css.join('\\n');
	(document.head || document.documentElement).appendChild(style);
}

function twineFichaRender(host, design, attrs, data, hooks, T) {
	var theme = design.tema || {};
	var blocks = design.bloques || [];
	var crear = data.modo === 'crear';
	var placed = {};
	var root;

	function h(tag, cls, text) {
		var node = document.createElement(tag);

		if (cls) {
			node.className = cls;
		}

		if (text !== undefined && text !== null) {
			node.textContent = text;
		}

		return node;
	}

	function find(name) {
		for (var i = 0; i < attrs.length; i++) {
			if (attrs[i].nombre === name) {
				return attrs[i];
			}
		}
		return null;
	}

	function label(parent, text) {
		if (text) {
			parent.appendChild(h('span', 'tf-et', text));
		}
	}

	function box(block, type) {
		var width = Math.max(1, Math.min(12, parseInt(block.ancho, 10) || 12));
		var node = h('div', 'tf-b tf-b-' + type + ' tf-c' + width);

		root.appendChild(node);
		return node;
	}

	// The input (and dice) for an attribute while the reader makes the character.

	function entry(name, parent) {
		var wrap = h('div', 'tf-entrada');
		var input = h('input');
		var dice = h('button', 'tf-dado', '\\u{1F3B2} ' + (T.tirar || 'Tirar'));
		var attribute = find(name);

		input.type = 'number';
		input.min = '0';
		input.setAttribute('aria-label', name);
		input.value = data.borrador && data.borrador[name] !== undefined ? data.borrador[name] : '';
		input.oninput = function () {
			hooks.onValor(name, input.value);
		};
		dice.type = 'button';
		dice.title = attribute ? attribute.formula : '';
		dice.onclick = function () {
			input.value = String(hooks.tirar(name));
			hooks.onValor(name, input.value);
		};
		wrap.appendChild(input);

		if (!(attribute && attribute.grupo)) {
			wrap.appendChild(dice);
		}

		parent.appendChild(wrap);
	}

	function current(name) {
		return data.valores && data.valores[name] ? data.valores[name] : {ini: 0, act: 0};
	}

	function attributeBlock(block) {
		var name = block.atributo;
		var node = box(block, 'atributo');
		var text = block.etiqueta || name;
		var inline = block.estilo === 'linea';

		if (!find(name)) {
			label(node, text);
			node.appendChild(h('div', 'tf-fijo', '\\u26A0 ' + name));
			return;
		}

		var first = !placed[name];

		placed[name] = true;

		if (crear && first) {
			label(node, text);
			entry(name, node);
			return;
		}

		var value = current(name);

		if (inline) {
			var line = h('div', 'tf-linea');

			line.appendChild(h('span', '', text));
			line.appendChild(h('strong', '', String(value.act)));
			node.appendChild(line);
		} else {
			var big = h('div', 'tf-valor', String(value.act));

			label(node, text);
			big.appendChild(h('small', '', ' / ' + value.ini));
			node.appendChild(big);
		}
	}

	function counterBlock(block) {
		var name = block.atributo;
		var node = box(block, 'contador');

		label(node, block.etiqueta || name);

		if (!find(name)) {
			node.appendChild(h('div', 'tf-fijo', '\\u26A0 ' + name));
			return;
		}

		var first = !placed[name];

		placed[name] = true;

		if (crear && first) {
			entry(name, node);
			return;
		}

		var value = current(name);

		if (block.estilo === 'barra') {
			var bar = h('div', 'tf-barra');
			var fill = h('span');

			fill.style.width = (value.ini > 0 ? Math.min(100, (value.act * 100) / value.ini) : 0) + '%';
			bar.appendChild(fill);
			node.appendChild(bar);
			node.appendChild(h('div', 'tf-fijo', value.act + ' / ' + value.ini));
		} else if (value.ini <= 60) {
			var row = h('div', 'tf-casillas tf-redonda');

			for (var i = 0; i < value.ini; i++) {
				row.appendChild(h('span', 'tf-casilla' + (i < value.act ? ' tf-llena' : '')));
			}

			node.appendChild(row);
			node.appendChild(h('div', 'tf-fijo', value.act + ' / ' + value.ini));
		} else {
			var big = h('div', 'tf-valor', String(value.act));

			big.appendChild(h('small', '', ' / ' + value.ini));
			node.appendChild(big);
		}
	}

	function textBlock(block) {
		var node = box(block, 'texto');
		var key = block.clave || block.id;
		var input = h('input');

		label(node, block.etiqueta);
		input.type = 'text';
		input.maxLength = 60;
		input.value = key === 'nombre' ? data.nombre || '' : (data.campos && data.campos[key]) || '';
		input.oninput = function () {
			hooks.onCampo(key, input.value);
		};
		node.appendChild(input);
	}

	function notesBlock(block) {
		var node = box(block, 'notas');
		var area = h('textarea');
		var key = block.id;

		label(node, block.etiqueta);
		area.rows = Math.max(2, parseInt(block.filas, 10) || 5);
		area.value = (data.campos && data.campos[key]) || '';
		area.oninput = function () {
			hooks.onCampo(key, area.value);
		};
		node.appendChild(area);
	}

	function marksBlock(block) {
		var node = box(block, 'casillas');
		var total = Math.max(1, Math.min(60, parseInt(block.cantidad, 10) || 10));
		var marks = (data.marcas && data.marcas[block.id]) || [];
		var row = h('div', 'tf-casillas tf-marcable' + (block.redondas ? ' tf-redonda' : ''));

		label(node, block.etiqueta);

		for (var i = 0; i < total; i++) {
			(function (index) {
				var cell = h('button', 'tf-casilla' + (marks[index] ? ' tf-llena' : ''), block.numeradas ? String(index + 1) : '');

				cell.type = 'button';
				cell.setAttribute('aria-pressed', marks[index] ? 'true' : 'false');
				cell.onclick = function () {
					var list = ((data.marcas && data.marcas[block.id]) || []).slice();

					list[index] = !list[index];

					if (!data.marcas) {
						data.marcas = {};
					}

					data.marcas[block.id] = list;
					cell.className = 'tf-casilla' + (list[index] ? ' tf-llena' : '');
					cell.setAttribute('aria-pressed', list[index] ? 'true' : 'false');
					hooks.onMarca(block.id, list);
				};
				row.appendChild(cell);
			})(i);
		}

		node.appendChild(row);
	}

	function itemsBlock(block) {
		var node = box(block, 'objetos');
		var list = h('ul', 'tf-lista');
		var shown = 0;
		var minimum = Math.max(1, parseInt(block.lineas, 10) || 3);

		label(node, block.etiqueta);

		(data.objetos || []).forEach(function (item) {
			if (block.grupo && item.grupo !== block.grupo) {
				return;
			}

			list.appendChild(h('li', '', (item.tipo === 'mapa' ? '\\u{1F5FA} ' : '') + item.nombre));
			shown++;
		});

		for (; shown < minimum; shown++) {
			list.appendChild(h('li'));
		}

		node.appendChild(list);
	}

	function render() {
		var font = TF_FUENTES[theme.fuente] || TF_FUENTES.clasica;

		twineFichaEstilo();
		host.innerHTML = '';
		root = h('div', 'tf-hoja tf-borde-' + (theme.borde || 'caja'));
		root.style.setProperty('--tf-a', theme.acento || '#8b1a1a');
		root.style.setProperty('--tf-f', theme.fondo || '#fbf6e9');
		root.style.setProperty('--tf-t', theme.tinta || '#2a2118');
		root.style.setProperty('--tf-font', font);
		host.appendChild(root);

		blocks.forEach(function (block) {
			if (block.tipo === 'cabecera') {
				var head = box(block, 'cabecera');

				if (block.imagen) {
					var image = h('img');

					image.src = block.imagen;
					image.alt = '';
					head.appendChild(image);
				}

				if (block.titulo) {
					head.appendChild(h('h2', '', block.titulo));
				}

				if (block.subtitulo) {
					head.appendChild(h('p', 'tf-sub', block.subtitulo));
				}
			} else if (block.tipo === 'texto') {
				textBlock(block);
			} else if (block.tipo === 'atributo') {
				attributeBlock(block);
			} else if (block.tipo === 'contador') {
				counterBlock(block);
			} else if (block.tipo === 'casillas') {
				marksBlock(block);
			} else if (block.tipo === 'objetos') {
				itemsBlock(block);
			} else if (block.tipo === 'notas') {
				notesBlock(block);
			} else if (block.tipo === 'imagen') {
				var picture = box(block, 'imagen');

				if (block.imagen) {
					var img = h('img');

					img.src = block.imagen;
					img.alt = block.etiqueta || '';
					picture.appendChild(img);
				}
			} else if (block.tipo === 'fijo') {
				box(block, 'fijo').appendChild(h('div', 'tf-fijo', block.texto || ''));
			}
		});

		// Attributes that no block shows still appear, so none is left out.

		var missing = attrs.filter(function (attribute) {
			return !placed[attribute.nombre];
		});

		if (missing.length > 0) {
			var other = box({ancho: 12}, 'atributo');

			label(other, T.otros || 'Otros atributos');
			missing.forEach(function (attribute) {
				if (crear) {
					var row = h('div', 'tf-linea');

					row.appendChild(h('span', '', attribute.nombre));
					entry(attribute.nombre, row);
					other.appendChild(row);
				} else {
					var line = h('div', 'tf-linea');
					var value = current(attribute.nombre);

					line.appendChild(h('span', '', attribute.nombre));
					line.appendChild(h('strong', '', value.act + ' / ' + value.ini));
					other.appendChild(line);
				}
			});
		}
	}

	render();
}`;
