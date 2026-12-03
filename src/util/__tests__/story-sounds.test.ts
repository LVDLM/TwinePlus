import {
	findSoundMarkers,
	parseSoundGroups,
	parseSounds,
	passagesWithSound,
	renameSoundInText,
	safeTrackName,
	scriptWithCurrentSoundEngine,
	scriptWithSounds,
	soundMarker,
	soundsBlockEnd,
	soundsBlockStart,
	soundSupport,
	soundUsage,
	textWithSoundSymbols,
	uniqueTrackName
} from '../story-sounds';

const tracks = [
	{nombre: 'Bosque', url: 'https://example.com/bosque.mp3', volumen: 0.5},
	{
		nombre: 'Rugido',
		url: `data:audio/mpeg;base64,${'QUJD'.repeat(200)}`,
		volumen: 1
	}
];

describe('story sounds', () => {
	it('stores tracks in the script and reads them back', () => {
		const script = scriptWithSounds('var x = 1;', tracks);

		expect(script).toContain(soundsBlockStart);
		expect(script).toContain('var x = 1;');
		expect(parseSounds(script)).toEqual(tracks);
	});

	it('splits embedded files over short lines', () => {
		const script = scriptWithSounds('', tracks);

		expect(Math.max(...script.split('\n').map(line => line.length))).toBeLessThan(
			400
		);
	});

	it('produces valid JavaScript', () => {
		const script = scriptWithSounds('', tracks);

		expect(() => new Function(script)).not.toThrow();
	});

	it('survives names and links with odd characters', () => {
		const odd = [
			{nombre: 'A "b" </script>', url: 'https://x.com/a?b=1&c=</script>', volumen: 0.3}
		];
		const script = scriptWithSounds('', odd);

		expect(script).not.toContain('</script>');
		expect(parseSounds(script)).toEqual(odd);
	});

	it('replaces its block and removes it when empty', () => {
		const first = scriptWithSounds('var x = 1;', tracks);
		const second = scriptWithSounds(first, [tracks[0]]);

		expect(parseSounds(second)).toEqual([tracks[0]]);
		expect(second.split(soundsBlockStart)).toHaveLength(2);
		expect(scriptWithSounds(second, [])).toBe('var x = 1;');
		expect(scriptWithSounds('var y;', [])).toBe('var y;');
	});

	it('writes and finds markers', () => {
		const text =
			`Hola ${soundMarker('fondo', 'Bosque', 2)} y ${soundMarker('efecto', 'Rugido', 3)}` +
			` ${soundMarker('parar')}`;

		expect(findSoundMarkers(text).map(m => [m.role, m.track, m.fade])).toEqual([
			['fondo', 'Bosque', 2],
			['efecto', 'Rugido', undefined],
			['parar', '', undefined]
		]);
		expect(soundMarker('parar', 'x')).toBe('<span data-sonido="parar"></span>');
	});

	it('counts the passages that use each track', () => {
		const usage = soundUsage({
			passages: [
				{text: soundMarker('fondo', 'A') + soundMarker('efecto', 'A')},
				{text: soundMarker('evento', 'A') + soundMarker('efecto', 'B')},
				{text: 'nada'}
			]
		} as any);

		expect(usage.get('A')).toBe(2);
		expect(usage.get('B')).toBe(1);
	});

	it('makes safe, unique names', () => {
		expect(safeTrackName(' a "b" <c> ')).toBe('a b c');
		expect(uniqueTrackName('Bosque', ['bosque', 'Bosque 2'])).toBe('Bosque 3');
	});

	it('knows which formats are supported', () => {
		expect(soundSupport('Harlowe', '3.3.9')).toBe('compatible');
		expect(soundSupport('Harlowe', '2.1.0')).toBe('untested');
		expect(soundSupport('SugarCube', '2.37.3')).toBe('compatible');
		expect(soundSupport('Chapbook', '2.3.1')).toBe('compatible');
		expect(soundSupport('Snowman', '2.1.4')).toBe('compatible');
		expect(soundSupport('Paperthin', '1.0.0')).toBe('incompatible');
		expect(soundSupport('Otro', '1.0.0')).toBe('untested');
	});

	it('has an end marker', () => {
		expect(scriptWithSounds('', tracks).trim().endsWith(soundsBlockEnd)).toBe(
			true
		);
	});
});

describe('renaming sounds in passage text', () => {
	it('renames only the markers of that track', () => {
		const text = `${soundMarker('fondo', 'A', 2)} x ${soundMarker('efecto', 'B')} ${soundMarker('evento', 'A')}`;
		const renamed = renameSoundInText(text, 'A', 'C$&');

		expect(findSoundMarkers(renamed).map(m => [m.role, m.track, m.fade])).toEqual([
			['fondo', 'C$&', 2],
			['efecto', 'B', undefined],
			['evento', 'C$&', undefined]
		]);
		expect(renameSoundInText('sin marcas', 'A', 'B')).toBe('sin marcas');
	});
});

describe('previews', () => {
	it('replaces markers with a symbol', () => {
		expect(
			textWithSoundSymbols(`${soundMarker('fondo', 'A')}Hola ${soundMarker('parar')}`)
		).toBe('🔊Hola 🔊');
	});
});

describe('finding passages with sound', () => {
	const story = {
		passages: [
			{id: '1', text: soundMarker('fondo', 'A')},
			{id: '2', text: soundMarker('efecto', 'A') + soundMarker('efecto', 'B')},
			{id: '3', text: 'nada'}
		]
	} as any;

	it('filters by track and role', () => {
		expect(passagesWithSound(story)).toEqual(['1', '2']);
		expect(passagesWithSound(story, {track: 'B'})).toEqual(['2']);
		expect(passagesWithSound(story, {role: 'fondo'})).toEqual(['1']);
		expect(passagesWithSound(story, {role: 'evento'})).toEqual([]);
	});
});

describe('sound groups', () => {
	const groups = [
		{nombre: 'Música', canal: 'musica' as const, fijo: true},
		{nombre: 'Efectos', canal: 'efectos' as const, fijo: true},
		{nombre: 'Diálogos', canal: 'efectos' as const}
	];
	const grouped = [
		{...tracks[0], grupo: 'Música'},
		{...tracks[1], grupo: 'Diálogos'}
	];

	it('stores groups with the tracks and reads them back', () => {
		const script = scriptWithSounds('', grouped, undefined, groups);

		expect(parseSounds(script)).toEqual(grouped);
		expect(parseSoundGroups(script)).toEqual(groups);
		expect(() => new Function(script)).not.toThrow();
	});

	it('reads scripts from before groups existed', () => {
		const script = scriptWithSounds('', tracks);

		expect(parseSounds(script).every(track => track.grupo === undefined)).toBe(
			true
		);
		expect(parseSoundGroups('var x;')).toEqual([]);
	});

	it('keeps groups made by the author even without tracks', () => {
		const script = scriptWithSounds('', [], undefined, groups);

		expect(parseSoundGroups(script)).toEqual(groups);
		expect(scriptWithSounds(script, [], undefined, groups.slice(0, 2))).toBe('');
	});
});

describe('updating the engine in old stories', () => {
	it('rebuilds the block only if the engine is old', () => {
		const current = scriptWithSounds('var x;', tracks);
		const old = current.replace('var DUCK = 0.25;', 'var DUCK = 0.5;');

		expect(old).not.toBe(current);
		expect(scriptWithCurrentSoundEngine(current)).toBeUndefined();
		expect(scriptWithCurrentSoundEngine('var y;')).toBeUndefined();

		const updated = scriptWithCurrentSoundEngine(old) as string;

		expect(updated).toBe(current);
		expect(updated).toContain('var x;');
	});
});
