/**
 * Servidor estático mínimo para desenvolvimento (sem dependências).
 *   node tools/serve.js [porta]
 * Depois abra http://localhost:8080/examples/
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const port = Number(process.argv[2] || process.env.PORT || 8080);

const types = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.gif': 'image/gif',
	'.webp': 'image/webp',
	'.ico': 'image/x-icon'
};

http
	.createServer((req, res) => {
		let urlPath = decodeURIComponent(req.url.split('?')[0]);
		let file = path.normalize(path.join(root, urlPath));

		if (!file.startsWith(root)) {
			res.writeHead(403);
			return res.end('Proibido');
		}
		if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
			file = path.join(file, 'index.html');
		}
		fs.readFile(file, (err, data) => {
			if (err) {
				res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
				return res.end('Não encontrado: ' + urlPath);
			}
			res.writeHead(200, {
				'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
				'Cache-Control': 'no-store'
			});
			res.end(data);
		});
	})
	.listen(port, () => {
		console.log('DText: http://localhost:' + port + '/examples/');
	});
