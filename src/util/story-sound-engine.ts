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

	function volumeOf(rec) {
		return muted ? 0 : Math.max(0, Math.min(1, rec.base * rec.nivel));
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
				S.alternarSilencio();
			}
		};
		document.body.appendChild(button);
		updateButton();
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

		el.src = track.url;
		el.volume = typeof track.volumen === 'number' ? track.volumen : 1;
		el.muted = muted;
		live.push({el: el, base: el.volume});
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

	S.estado = function () {
		var playing = [];

		for (var name in recs) {
			if (!recs[name].el.paused) {
				playing.push(name);
			}
		}

		return {
			fondo: state.fondo,
			evento: state.evento ? state.evento.name : null,
			efectos: effects,
			silencio: muted,
			bloqueado: blocked,
			sonando: playing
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
