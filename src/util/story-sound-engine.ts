/*
The sound engine that is published with a story. It's plain ES5 JavaScript
that goes into the story JavaScript, so it works in any story format that runs
that script (Harlowe 3, SugarCube 2, Chapbook 2 and Snowman 2 were tested).

Passages mark sounds with invisible elements:

	<span data-sonido="fondo" data-pista="Bosque"></span>

The engine watches the page and reacts whenever one of these appears:

- fondo:  background music; loops and keeps playing from passage to passage.
- evento: music that plays while the passage is shown, pausing the background
          music, which resumes afterwards.
- efecto: a sound that plays once; the music gets quieter meanwhile.
- parar:  stops the background music.

data-fundido is an optional fade, in seconds. Browsers block sound until the
reader interacts with the page, so music waits for the first click or key
press, and a small button lets the reader mute or enable sound.
*/

export const soundEngineCode = `(function (S) {
	var DUCK = 0.25;
	var recs = {};
	var live = [];
	var state = {fondo: null, evento: null, fundido: 1};
	var effects = 0;
	var blocked = false;
	var muted = false;
	var button = null;
	var scheduled = false;
	var T = S.textos || {};
	var levels = {musica: 1, efectos: 1};
	var panel = null;

	try {
		var saved = JSON.parse(window.localStorage.getItem('twine-sonido-volumen') || 'null');

		if (saved) {
			levels.musica = typeof saved.musica === 'number' ? saved.musica : 1;
			levels.efectos = typeof saved.efectos === 'number' ? saved.efectos : 1;
		}
	} catch (e) {}

	try {
		muted = window.localStorage.getItem('twine-sonido-silencio') === '1';
	} catch (e) {}

	function find(name) {
		for (var i = 0; i < S.pistas.length; i++) {
			if (S.pistas[i].nombre === name) {
				return S.pistas[i];
			}
		}
		return null;
	}

	function channelOf(track, fallback) {
		var groups = S.grupos || [];

		for (var i = 0; i < groups.length; i++) {
			if (groups[i].nombre === track.grupo) {
				return groups[i].canal === 'musica' ? 'musica' : 'efectos';
			}
		}

		return fallback;
	}

	function volumeOf(rec) {
		return muted ? 0 : Math.max(0, Math.min(1, rec.base * rec.nivel * levels[rec.canal]));
	}

	function apply(rec) {
		rec.el.volume = volumeOf(rec);
		rec.el.muted = muted;
	}

	function fade(rec, target, seconds, done) {
		window.clearInterval(rec.timer);
		rec.timer = null;

		if (!seconds || seconds <= 0) {
			rec.nivel = target;
			apply(rec);
			if (done) done();
			return;
		}

		var from = rec.nivel;
		var start = new Date().getTime();

		rec.timer = window.setInterval(function () {
			var k = Math.min(1, (new Date().getTime() - start) / (seconds * 1000));

			rec.nivel = from + (target - from) * k;
			apply(rec);

			if (k >= 1) {
				window.clearInterval(rec.timer);
				rec.timer = null;
				if (done) done();
			}
		}, 50);
	}

	function music(name) {
		if (recs[name]) {
			return recs[name];
		}

		var track = find(name);

		if (!track) {
			return null;
		}

		var el = new Audio();

		el.preload = 'auto';
		el.loop = true;
		el.src = track.url;
		recs[name] = {
			name: name,
			el: el,
			base: typeof track.volumen === 'number' ? track.volumen : 1,
			canal: channelOf(track, 'musica'),
			nivel: 0,
			timer: null,
			saliendo: false
		};
		return recs[name];
	}

	function updateButton() {
		if (!button) {
			return;
		}

		var text = blocked
			? T.activar || 'Activar sonido'
			: muted
			? T.activarSilencio || 'Sonido desactivado'
			: T.silenciar || 'Silenciar';

		button.textContent = blocked ? '\\u{1F508} ' + text : muted ? '\\u{1F507}' : '\\u{1F50A}';
		button.title = text;
		button.setAttribute('aria-label', text);
	}

	function showButton() {
		if (button || !document.body) {
			return;
		}

		button = document.createElement('button');
		button.type = 'button';
		button.className = 'twine-sonido-boton';
		button.setAttribute(
			'style',
			'position:fixed;right:12px;bottom:12px;z-index:2147483000;' +
				'padding:6px 10px;border:1px solid rgba(255,255,255,.4);' +
				'border-radius:18px;background:rgba(20,20,20,.75);color:#fff;' +
				'font:14px sans-serif;cursor:pointer;opacity:.8'
		);
		button.onclick = function () {
			if (blocked) {
				unlock();
			} else {
				togglePanel();
			}
		};
		document.body.appendChild(button);
		updateButton();
	}

	function applyLevels() {
		for (var name in recs) {
			apply(recs[name]);
		}

		for (var i = 0; i < live.length; i++) {
			live[i].el.volume = live[i].base * levels[live[i].canal];
		}
	}

	function saveLevels() {
		try {
			window.localStorage.setItem('twine-sonido-volumen', JSON.stringify(levels));
		} catch (e) {}
	}

	function muteText() {
		return muted ? T.activarSilencio || 'Sonido desactivado' : T.silenciar || 'Silenciar';
	}

	function togglePanel() {
		if (panel) {
			panel.parentNode.removeChild(panel);
			panel = null;
			return;
		}

		panel = document.createElement('div');
		panel.className = 'twine-sonido-panel';
		panel.setAttribute(
			'style',
			'position:fixed;right:12px;bottom:56px;z-index:2147483000;padding:10px 12px;' +
				'border:1px solid rgba(255,255,255,.4);border-radius:10px;' +
				'background:rgba(20,20,20,.9);color:#fff;font:14px sans-serif;min-width:200px'
		);

		['musica', 'efectos'].forEach(function (channel) {
			var label = document.createElement('label');
			var input = document.createElement('input');

			label.setAttribute('style', 'display:block;margin-bottom:8px');
			label.appendChild(document.createTextNode(T[channel] || channel));
			input.type = 'range';
			input.min = '0';
			input.max = '1';
			input.step = '0.05';
			input.value = String(levels[channel]);
			input.setAttribute('style', 'display:block;width:100%');
			input.oninput = function () {
				levels[channel] = parseFloat(input.value);
				applyLevels();
				saveLevels();
			};
			label.appendChild(input);
			panel.appendChild(label);
		});

		var mute = document.createElement('button');

		mute.type = 'button';
		mute.setAttribute(
			'style',
			'width:100%;padding:4px;border:1px solid rgba(255,255,255,.4);border-radius:6px;' +
				'background:transparent;color:#fff;cursor:pointer;font:inherit'
		);
		mute.textContent = muteText();
		mute.onclick = function () {
			S.alternarSilencio();
			mute.textContent = muteText();
		};
		panel.appendChild(mute);
		document.body.appendChild(panel);
	}

	function startMusic(name) {
		var rec = music(name);

		if (!rec) {
			return;
		}

		rec.saliendo = false;

		if (rec.el.paused) {
			rec.nivel = 0;
			apply(rec);

			var promise = rec.el.play();

			if (promise && promise.catch) {
				promise.catch(function () {
					blocked = true;
					updateButton();
				});
			}
		}

		fade(rec, effects > 0 ? DUCK : 1, state.fundido);
	}

	function stopMusic(rec) {
		rec.saliendo = true;
		fade(rec, 0, state.fundido, function () {
			rec.el.pause();
			rec.saliendo = false;
		});
	}

	function sync() {
		var wanted = state.evento ? state.evento.name : state.fondo;

		for (var name in recs) {
			if (name !== wanted && !recs[name].el.paused && !recs[name].saliendo) {
				stopMusic(recs[name]);
			}
		}

		if (wanted) {
			startMusic(wanted);
		}
	}

	function duck() {
		for (var name in recs) {
			if (!recs[name].el.paused && !recs[name].saliendo) {
				fade(recs[name], effects > 0 ? DUCK : 1, 0.25);
			}
		}
	}

	function effect(name) {
		var track = find(name);

		if (!track) {
			return;
		}

		var el = new Audio();
		var done = false;
		var item = {
			el: el,
			base: typeof track.volumen === 'number' ? track.volumen : 1,
			canal: channelOf(track, 'efectos')
		};

		el.src = track.url;
		el.volume = item.base * levels[item.canal];
		el.muted = muted;
		live.push(item);
		effects++;
		duck();

		function end() {
			if (done) {
				return;
			}

			done = true;
			effects = Math.max(0, effects - 1);

			for (var i = 0; i < live.length; i++) {
				if (live[i].el === el) {
					live.splice(i, 1);
					break;
				}
			}

			duck();
		}

		el.addEventListener('ended', end);
		el.addEventListener('error', end);

		var promise = el.play();

		if (promise && promise.catch) {
			promise.catch(end);
		}
	}

	function handle(marker) {
		var role = marker.getAttribute('data-sonido');
		var name = marker.getAttribute('data-pista');
		var seconds = parseFloat(marker.getAttribute('data-fundido'));

		state.fundido = isNaN(seconds) ? 1 : Math.max(0, seconds);
		showButton();

		if (role === 'fondo') {
			state.fondo = name;
			sync();
		} else if (role === 'evento') {
			state.evento = {name: name, el: marker};
			sync();
		} else if (role === 'efecto') {
			effect(name);
		} else if (role === 'parar') {
			state.fondo = null;
			sync();
		}
	}

	function check() {
		scheduled = false;

		var markers = document.querySelectorAll('[data-sonido]');

		for (var i = 0; i < markers.length; i++) {
			if (!markers[i].__sonido) {
				markers[i].__sonido = true;
				handle(markers[i]);
			}
		}

		if (state.evento && !document.documentElement.contains(state.evento.el)) {
			state.evento = null;
			sync();
		}
	}

	function schedule() {
		if (!scheduled) {
			scheduled = true;
			window.setTimeout(check, 0);
		}
	}

	function unlock(event) {
		if (!blocked || (event && button && event.target === button)) {
			return;
		}

		blocked = false;
		updateButton();
		sync();
	}

	S.alternarSilencio = function () {
		muted = !muted;

		try {
			window.localStorage.setItem('twine-sonido-silencio', muted ? '1' : '0');
		} catch (e) {}

		for (var name in recs) {
			apply(recs[name]);
		}

		for (var i = 0; i < live.length; i++) {
			live[i].el.muted = muted;
		}

		updateButton();
	};

	S.volumen = function (channel, value) {
		if (channel === 'musica' || channel === 'efectos') {
			levels[channel] = Math.max(0, Math.min(1, value));
			applyLevels();
			saveLevels();
		}
	};

	S.estado = function () {
		var playing = [];
		var volumes = {};

		for (var name in recs) {
			if (!recs[name].el.paused) {
				playing.push(name);
				volumes[name] = recs[name].el.volume;
			}
		}

		return {
			fondo: state.fondo,
			evento: state.evento ? state.evento.name : null,
			efectos: effects,
			silencio: muted,
			bloqueado: blocked,
			volumen: {musica: levels.musica, efectos: levels.efectos},
			sonando: playing,
			niveles: volumes
		};
	};

	['click', 'keydown', 'touchend'].forEach(function (name) {
		document.addEventListener(name, unlock, true);
	});

	new MutationObserver(schedule).observe(document.documentElement, {
		childList: true,
		subtree: true
	});
	document.addEventListener('DOMContentLoaded', schedule);
	schedule();
})(window.TwineSonidos);`;
