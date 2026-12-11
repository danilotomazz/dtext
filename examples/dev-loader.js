/**
 * Carregador para desenvolvimento: lê src/files.json e inclui todos os arquivos na ordem.
 * Em produção use dist/dtext.js + dist/dtext.css (gerados pelo build.ps1).
 *
 *   <script src="dev-loader.js" data-base="../src/"></script>
 *
 * Precisa ser servido por HTTP (não funciona abrindo o arquivo direto do disco).
 */
(function () {
	'use strict';

	var current = document.currentScript;
	var base = (current && current.getAttribute('data-base')) || '../src/';

	var xhr = new XMLHttpRequest();
	xhr.open('GET', base + 'files.json?' + Date.now(), false); // síncrono: garante a ordem antes do resto da página
	xhr.send(null);

	if (xhr.status !== 200) {
		throw new Error('DText: não foi possível ler ' + base + 'files.json');
	}

	var files = JSON.parse(xhr.responseText);
	var bust = '?v=' + Date.now();
	var html = '';

	files.css.forEach(function (f) {
		html += '<link rel="stylesheet" href="' + base + f + bust + '">';
	});
	files.js.forEach(function (f) {
		html += '<script src="' + base + f + bust + '"><\/script>';
	});

	document.write(html);
})();
