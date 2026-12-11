/**
 * Gera dist/ juntando os arquivos de src/ na ordem de src/files.json (mesmo resultado do build.ps1).
 * Funciona em Windows, Linux e macOS, sem dependências.
 *
 *   node tools/build.js            → dist/dtext.js, dist/dtext.css, dist/dtext-gallery.js
 *   node tools/build.js --minify   → também dist/dtext.min.js e dist/dtext.min.css (usa esbuild via npx)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');
const dist = path.join(root, 'dist');
const manifest = JSON.parse(fs.readFileSync(path.join(src, 'files.json'), 'utf8'));
const version = /version:\s*'([^']+)'/.exec(fs.readFileSync(path.join(src, 'core/dtext.js'), 'utf8'))[1];
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const banner = `/*! DText v${version} | idealizado por Danilo Tomaz | MIT | gerado em ${stamp} */\n`;

fs.mkdirSync(dist, { recursive: true });

function join(list, sep) {
	return banner + list.map((file) => {
		const p = path.join(src, file);
		if (!fs.existsSync(p)) {
			throw new Error('Arquivo listado em files.json não encontrado: ' + file);
		}
		return `/* ---- ${file} ---- */\n` + fs.readFileSync(p, 'utf8').replace(/\s+$/, '');
	}).join(sep) + '\n';
}

function write(name, content) {
	fs.writeFileSync(path.join(dist, name), content, 'utf8');
	console.log(`Gerado: dist/${name} (${(Buffer.byteLength(content) / 1024).toFixed(1)} KB)`);
}

write('dtext.js', join(manifest.js, ';\n\n'));
write('dtext.css', join(manifest.css, '\n\n'));
write('dtext-gallery.js', banner + fs.readFileSync(path.join(src, 'public/gallery-viewer.js'), 'utf8'));

if (process.argv.includes('--minify')) {
	const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
	const run = (args) => execFileSync(npx, ['--yes', 'esbuild', ...args], { stdio: 'inherit', shell: process.platform === 'win32' });
	run([path.join(dist, 'dtext.js'), '--minify', '--legal-comments=inline', '--target=es2018', '--outfile=' + path.join(dist, 'dtext.min.js')]);
	run([path.join(dist, 'dtext.css'), '--minify', '--outfile=' + path.join(dist, 'dtext.min.css')]);
	console.log('Gerado: dist/dtext.min.js e dist/dtext.min.css');
}
