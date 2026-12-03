/*
Sounds ("sonidos") for a story. The library of tracks lives in the story
JavaScript, between markers, together with the engine that plays them (see
story-sound-engine). Passages refer to tracks with invisible markers:

	<span data-sonido="evento" data-pista="Batalla" data-fundido="2"></span>

so the same markup works in every story format that runs the story script.
A track is either a link to an audio file or the file itself, embedded as a
data URI, which makes the published story bigger but self-contained.
*/

import {Story} from '../store/stories';
import {soundEngineCode} from './story-sound-engine';

export type SoundRole = 'fondo' | 'evento' | 'efecto' | 'parar';

export const soundRoles: SoundRole[] = ['fondo', 'evento', 'efecto', 'parar'];

export interface SoundTrack {
	/** Unique name; passages refer to the track by it. */
	nombre: string;
	/** Link to the file, or a data URI if the file is embedded. */
	url: string;
	/** From 0 to 1. */
	volumen: number;
	/** Name of its group; tracks without one use the channel of their use. */
	grupo?: string;
}

/**
 * The volume control that readers have for a group: one for music and one
 * for everything else (effects, voices…).
 */
export type SoundChannel = 'musica' | 'efectos';

export interface SoundGroup {
	nombre: string;
	canal: SoundChannel;
	/** Groups every story has; they can't be removed. */
	fijo?: boolean;
}

/** The two groups every story has. */
export function defaultSoundGroups(names: {
	musica: string;
	efectos: string;
}): SoundGroup[] {
	return [
		{nombre: names.musica, canal: 'musica', fijo: true},
		{nombre: names.efectos, canal: 'efectos', fijo: true}
	];
}

export interface SoundTexts {
	activar: string;
	silenciar: string;
	activarSilencio: string;
	/** Names of the two volume controls in the published story. */
	musica: string;
	efectos: string;
}

export interface SoundMarker {
	from: number;
	to: number;
	role: SoundRole;
	track: string;
	fade?: number;
}

export const soundsBlockStart =
	'/* twine-sonidos: inicio (generado por el editor de sonidos; no edites entre estas marcas) */';
export const soundsBlockEnd = '/* twine-sonidos: fin */';

export const defaultSoundTexts: SoundTexts = {
	activar: 'Activar sonido',
	silenciar: 'Silenciar',
	activarSilencio: 'Sonido desactivado',
	musica: 'Música',
	efectos: 'Efectos'
};

/** Characters per line of an embedded file, so editors don't choke. */
const dataLineLength = 160;

export function isEmbeddedSound(track: Pick<SoundTrack, 'url'>) {
	return track.url.startsWith('data:');
}

/** Size in characters of an embedded file; zero for a link. */
export function soundSize(track: Pick<SoundTrack, 'url'>) {
	return isEmbeddedSound(track) ? track.url.length : 0;
}

/**
 * Makes a name that is safe in an HTML attribute and in tags.
 */
export function safeTrackName(name: string) {
	return name.replace(/["'<>&\\]/g, '').replace(/\s+/g, ' ').trim();
}

export function uniqueTrackName(name: string, existing: string[]) {
	const taken = new Set(existing.map(n => n.toLowerCase()));
	const base = safeTrackName(name) || 'Sonido';
	let result = base;
	let suffix = 2;

	while (taken.has(result.toLowerCase())) {
		result = `${base} ${suffix++}`;
	}

	return result;
}

function trackStatement(track: SoundTrack) {
	const json = (value: unknown) =>
		JSON.stringify(value).replace(/<\//g, '<\\/');
	let url = json(track.url);

	if (isEmbeddedSound(track)) {
		// Split the string over several lines with JavaScript line
		// continuations, which don't change its value.

		const inner = url.slice(1, -1);
		const lines: string[] = [];

		for (let index = 0; index < inner.length; index += dataLineLength) {
			lines.push(inner.slice(index, index + dataLineLength));
		}

		url = `"${lines.join('\\\n')}"`;
	}

	return [
		'window.TwineSonidos.pistas.push({',
		`"nombre": ${json(track.nombre)},`,
		`"volumen": ${json(track.volumen)},`,
		...(track.grupo !== undefined ? [`"grupo": ${json(track.grupo)},`] : []),
		`"url": ${url}`,
		'});'
	].join('\n');
}

/**
 * Reads the tracks from a story script.
 */
export function parseSounds(script: string): SoundTrack[] {
	const start = script.indexOf(soundsBlockStart);
	const end = script.indexOf(soundsBlockEnd);

	if (start === -1 || end === -1 || end < start) {
		return [];
	}

	const block = script.substring(start, end);
	const regexp = /^window\.TwineSonidos\.pistas\.push\((\{[\s\S]*?\n\})\);$/gm;
	const result: SoundTrack[] = [];
	let match: RegExpExecArray | null;

	while ((match = regexp.exec(block))) {
		try {
			const data = JSON.parse(match[1].replace(/\\\n/g, ''));

			if (typeof data.nombre === 'string' && typeof data.url === 'string') {
				result.push({
					nombre: data.nombre,
					url: data.url,
					volumen: typeof data.volumen === 'number' ? data.volumen : 1,
					...(typeof data.grupo === 'string' ? {grupo: data.grupo} : {})
				});
			}
		} catch {
			// Skip damaged tracks.
		}
	}

	return result;
}

/**
 * Reads the groups from a story script; empty if it has none.
 */
export function parseSoundGroups(script: string): SoundGroup[] {
	const match = /^window\.TwineSonidos\.grupos = (\[.*\]);$/m.exec(script);

	if (!match) {
		return [];
	}

	try {
		return (JSON.parse(match[1]) as SoundGroup[])
			.filter(group => typeof group.nombre === 'string')
			.map(group => ({
				nombre: group.nombre,
				canal: group.canal === 'musica' ? 'musica' : 'efectos',
				...(group.fijo ? {fijo: true} : {})
			}));
	} catch {
		return [];
	}
}

export function storySoundGroups(story: Pick<Story, 'script'>) {
	return parseSoundGroups(story.script);
}

export function storySounds(story: Pick<Story, 'script'>) {
	return parseSounds(story.script);
}

/**
 * The block of script with the tracks and the engine.
 */
export function soundsBlock(
	tracks: SoundTrack[],
	texts: SoundTexts = defaultSoundTexts,
	groups: SoundGroup[] = []
) {
	return [
		soundsBlockStart,
		`window.TwineSonidos = {pistas: [], textos: ${JSON.stringify(texts)}};`,
		`window.TwineSonidos.grupos = ${JSON.stringify(groups).replace(/<\//g, '<\\/')};`,
		...tracks.map(trackStatement),
		soundEngineCode,
		soundsBlockEnd
	].join('\n');
}

/**
 * Returns the script with its block of sounds replaced by a new one, keeping
 * everything else. An empty list removes the block.
 */
export function scriptWithSounds(
	script: string,
	tracks: SoundTrack[],
	texts?: SoundTexts,
	groups: SoundGroup[] = []
) {
	const start = script.indexOf(soundsBlockStart);
	const end = script.indexOf(soundsBlockEnd);

	// Groups made by the author are kept even before they have tracks.

	const block =
		tracks.length > 0 || groups.some(group => !group.fijo)
			? soundsBlock(tracks, texts, groups)
			: '';

	if (start !== -1 && end !== -1 && end > start) {
		const before = script.substring(0, start);
		const after = script.substring(end + soundsBlockEnd.length);

		return block
			? before + block + after
			: (before.replace(/\s+$/, '') + after.replace(/^\s+/, '\n')).trim();
	}

	if (!block) {
		return script;
	}

	return script.trim() === '' ? block : `${block}\n\n${script.replace(/^\s+/, '')}`;
}

/**
 * The invisible marker that a passage holds to play a sound.
 */
export function soundMarker(role: SoundRole, track?: string, fade?: number) {
	return (
		`<span data-sonido="${role}"` +
		(track !== undefined && role !== 'parar'
			? ` data-pista="${safeTrackName(track)}"`
			: '') +
		(fade !== undefined && fade > 0 && role !== 'efecto'
			? ` data-fundido="${fade}"`
			: '') +
		'></span>'
	);
}

const markerRegexp = /<span\b[^>]*\bdata-sonido\s*=\s*"([^"]*)"[^>]*>\s*<\/span>/gi;

function attribute(tag: string, name: string) {
	return new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i').exec(tag)?.[1];
}

/**
 * Finds the sound markers in passage text.
 */
export function findSoundMarkers(text: string): SoundMarker[] {
	const result: SoundMarker[] = [];
	let match: RegExpExecArray | null;

	markerRegexp.lastIndex = 0;

	while ((match = markerRegexp.exec(text))) {
		if (!soundRoles.includes(match[1] as SoundRole)) {
			continue;
		}

		const fade = parseFloat(attribute(match[0], 'data-fundido') ?? '');

		result.push({
			from: match.index,
			to: match.index + match[0].length,
			role: match[1] as SoundRole,
			track: attribute(match[0], 'data-pista') ?? '',
			fade: isNaN(fade) ? undefined : fade
		});
	}

	return result;
}

/**
 * Returns passage text with each sound marker replaced by a short symbol, for
 * previews where the code would be noise.
 */
export function textWithSoundSymbols(text: string, symbol = '🔊') {
	let result = '';
	let last = 0;

	for (const marker of findSoundMarkers(text)) {
		result += text.substring(last, marker.from) + symbol;
		last = marker.to;
	}

	return result + text.substring(last);
}

/**
 * Returns passage text with a track renamed in its markers.
 */
export function renameSoundInText(text: string, from: string, to: string) {
	let result = '';
	let last = 0;

	for (const marker of findSoundMarkers(text)) {
		if (marker.track !== from) {
			continue;
		}

		result +=
			text.substring(last, marker.from) +
			text
				.substring(marker.from, marker.to)
				.replace(/(data-pista\s*=\s*")[^"]*"/i, (_, start) => `${start}${to}"`);
		last = marker.to;
	}

	return result + text.substring(last);
}

/**
 * How many passages use each track, by name.
 */
export function soundUsage(story: Pick<Story, 'passages'>) {
	const usage = new Map<string, number>();

	for (const passage of story.passages) {
		const names = new Set(
			findSoundMarkers(passage.text).map(marker => marker.track)
		);

		names.forEach(name => usage.set(name, (usage.get(name) ?? 0) + 1));
	}

	return usage;
}

export type SoundSupport = 'compatible' | 'untested' | 'incompatible';

/**
 * Whether the sound engine is known to work in a story format.
 */
export function soundSupport(formatName: string, version: string) {
	const name = formatName.toLowerCase();
	const major = parseInt(version, 10);
	const needed: Record<string, number> = {
		harlowe: 3,
		sugarcube: 2,
		chapbook: 2,
		snowman: 2
	};

	if (name.includes('paperthin')) {
		return 'incompatible' as SoundSupport;
	}

	for (const [format, minimum] of Object.entries(needed)) {
		if (name.includes(format)) {
			return (major >= minimum ? 'compatible' : 'untested') as SoundSupport;
		}
	}

	return 'untested' as SoundSupport;
}

/**
 * Reads a file as a data URI.
 */
export function soundFileToDataUri(file: Blob) {
	return new Promise<string>((resolve, reject) => {
		const reader = new FileReader();

		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(new Error('The file could not be read'));
		reader.readAsDataURL(file);
	});
}

/**
 * Downloads a linked file to embed it. Fails if the site doesn't allow other
 * pages to read its files (CORS), which most don't.
 */
export async function downloadSound(url: string) {
	const response = await fetch(url);

	if (!response.ok) {
		throw new Error(`HTTP ${response.status}`);
	}

	const blob = await response.blob();

	if (!blob.type.startsWith('audio/') && !/\.(mp3|ogg|oga|wav|m4a|aac|opus|flac)(\?|#|$)/i.test(url)) {
		throw new Error('Not an audio file');
	}

	const dataUri = await soundFileToDataUri(blob);

	return blob.type.startsWith('audio/')
		? dataUri
		: dataUri.replace(/^data:[^;,]*/, 'data:audio/mpeg');
}

/** Embedded files above this size (in characters) get a warning. */
export const soundWarnSize = 2 * 1024 * 1024;
/** Embedded files above this size are refused. */
export const soundMaxSize = 25 * 1024 * 1024;

export const soundRoleSymbols: Record<SoundRole, string> = {
	fondo: '🎵',
	evento: '🎼',
	efecto: '🔔',
	parar: '⏹'
};

/**
 * IDs of the passages that hold a sound marker, optionally only of a track
 * and/or a role.
 */
export function passagesWithSound(
	story: Pick<Story, 'passages'>,
	filter: {track?: string; role?: SoundRole} = {}
) {
	return story.passages
		.filter(
			passage =>
				passage.text.includes('data-sonido') &&
				findSoundMarkers(passage.text).some(
					marker =>
						(filter.track === undefined || marker.track === filter.track) &&
						(filter.role === undefined || marker.role === filter.role)
				)
		)
		.map(passage => passage.id);
}

/**
 * The engine travels inside each story's script, so stories made with an
 * older version keep the old engine. Returns the script with the block
 * rebuilt with the current engine, or undefined if there's nothing to update.
 */
export function scriptWithCurrentSoundEngine(
	script: string,
	texts?: SoundTexts
) {
	if (!script.includes(soundsBlockStart) || script.includes(soundEngineCode)) {
		return undefined;
	}

	const tracks = parseSounds(script);

	return tracks.length === 0
		? undefined
		: scriptWithSounds(script, tracks, texts, parseSoundGroups(script));
}
