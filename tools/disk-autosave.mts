import * as fs from 'fs';
import * as path from 'path';
import type {Plugin} from 'vite';

/*
Saves a copy of the library to a folder on disk while the dev server runs, so
the work survives the browser deleting its data. The app (see
src/components/disk-autosave) sends an archive after every change and offers
to restore it when the library is empty. Files are plain archive HTML, so they
can also be imported by hand in any Twine.
*/

const endpoint = '/__twineplus/autosave';
const keepDays = 14;

function dayName(date: Date) {
	return date.toISOString().substring(0, 10);
}

export function diskAutosave(folder = 'datos-twineplus'): Plugin {
	const root = path.resolve(folder);
	const main = path.join(root, 'biblioteca.html');
	const history = path.join(root, 'historial');

	function write(file: string, content: Buffer | string) {
		const temp = `${file}.tmp`;

		fs.writeFileSync(temp, content);
		fs.renameSync(temp, file);
	}

	function prune() {
		const files = fs.existsSync(history) ? fs.readdirSync(history).sort() : [];

		for (const file of files.slice(0, Math.max(0, files.length - keepDays))) {
			fs.unlinkSync(path.join(history, file));
		}
	}

	return {
		name: 'twineplus-disk-autosave',
		apply: 'serve',
		configureServer(server) {
			server.middlewares.use(endpoint, (req, res) => {
				const url = new URL(req.url ?? '/', 'http://localhost');

				if (req.method === 'GET') {
					if (!fs.existsSync(main)) {
						res.statusCode = 404;
						res.end();
						return;
					}

					res.setHeader('Content-Type', 'text/html; charset=utf-8');
					res.setHeader('X-Saved-At', fs.statSync(main).mtime.toISOString());
					res.end(fs.readFileSync(main));
					return;
				}

				if (req.method !== 'POST') {
					res.statusCode = 405;
					res.end();
					return;
				}

				// ?discard=1 keeps the current copy aside instead of overwriting it.

				if (url.searchParams.get('discard') && fs.existsSync(main)) {
					fs.mkdirSync(history, {recursive: true});
					fs.copyFileSync(
						main,
						path.join(
							history,
							`descartado-${new Date().toISOString().replace(/[:.]/g, '-')}.html`
						)
					);
					fs.unlinkSync(main);
					res.statusCode = 204;
					res.end();
					return;
				}

				const chunks: Buffer[] = [];

				req.on('data', chunk => chunks.push(chunk));
				req.on('end', () => {
					try {
						const body = Buffer.concat(chunks);

						if (body.length === 0) {
							res.statusCode = 400;
							res.end();
							return;
						}

						fs.mkdirSync(history, {recursive: true});
						write(main, body);
						write(path.join(history, `${dayName(new Date())}.html`), body);
						prune();
						res.statusCode = 204;
						res.end();
					} catch (error) {
						res.statusCode = 500;
						res.end(String(error));
					}
				});
			});
		}
	};
}
