/**
 * Uploader SIMULADO para os exemplos (no CMS real, troque pelo uploader existente).
 *
 * O DText chama a opção imageBrowser(editor, { multiple, purpose }) e espera uma Promise com
 * [{ url, thumb, alt }] — url = imagem grande, thumb = miniatura (opcional), alt = descrição.
 * Aqui as "imagens enviadas" são fotos públicas do picsum.photos.
 *
 *   DText.make('#conteudo', { imageBrowser: DTextFakeUploader });
 *
 * Integração com o CMS (exemplo):
 *   imageBrowser: function (editor, opts) {
 *       return new Promise(function (resolve) {
 *           MeuUploader.abrir({ multiplo: opts.multiple, aoConcluir: function (arquivos) {
 *               resolve(arquivos.map(function (a) { return { url: a.caminho, thumb: a.miniatura, alt: a.legenda }; }));
 *           }, aoCancelar: function () { resolve([]); } });
 *       });
 *   }
 */
(function () {
	'use strict';

	var IDS = [10, 11, 15, 16, 17, 20, 28, 29, 37, 39, 42, 48, 54, 57, 58, 59, 76, 84, 96, 101, 103, 106, 110, 119];
	var NAMES = ['Floresta', 'Lago', 'Cachoeira', 'Montanha', 'Estrada', 'Escritório', 'Mata', 'Montanhas', 'Pessoa', 'Paisagem',
		'Café', 'Prédio', 'Ponte', 'Litoral', 'Cidade', 'Rua', 'Barco', 'Praia', 'Neblina', 'Campo', 'Mesa', 'Flores', 'Trilha', 'Notebook'];

	window.DTextFakeUploader = function (editor, opts) {
		opts = opts || {};
		var multiple = !!opts.multiple;
		var chosen = [];
		var box = document.createElement('div');
		box.className = 'dt-fake-uploader';
		box.innerHTML = '<p style="margin:0 0 8px;color:#6b7280;font-size:13px">Uploader simulado: ' +
			(multiple ? 'clique para marcar várias imagens.' : 'clique numa imagem.') + '</p>';
		var grid = document.createElement('div');
		grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px;max-height:55vh;overflow:auto';
		box.appendChild(grid);

		var d;
		IDS.forEach(function (id, i) {
			var item = {
				url: 'https://picsum.photos/id/' + id + '/1200/800',
				thumb: 'https://picsum.photos/id/' + id + '/300/300',
				alt: NAMES[i] || 'Foto ' + id
			};
			var b = document.createElement('button');
			b.type = 'button';
			b.title = item.alt;
			b.style.cssText = 'position:relative;padding:0;border:3px solid transparent;border-radius:6px;background:#eee;cursor:pointer;aspect-ratio:1/1;overflow:hidden';
			b.innerHTML = '<img src="' + item.thumb + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block">' +
				'<span style="position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.5);color:#fff;font-size:11px;padding:2px">' + item.alt + '</span>';
			b.addEventListener('click', function () {
				if (!multiple) {
					chosen = [item];
					d.close('ok');
					return;
				}
				var k = chosen.indexOf(item);
				if (k === -1) {
					chosen.push(item);
				} else {
					chosen.splice(k, 1);
				}
				b.style.borderColor = k === -1 ? '#2563eb' : 'transparent';
			});
			grid.appendChild(b);
		});

		d = editor.dialog({
			title: 'Select images',
			content: box,
			width: 620,
			buttons: multiple ? [{ text: 'Cancel', value: null }, { text: 'Insert', value: 'ok', variant: 'primary' }] : [{ text: 'Cancel', value: null }]
		});
		return d.result.then(function (v) {
			return v === 'ok' ? chosen : [];
		});
	};
})();

/**
 * Upload de arquivos simulado (opção fileUpload) para os exemplos: devolve um endereço blob: temporário
 * (vale só enquanto a página está aberta). No CMS use fileUploadUrl (ver php/upload-arquivo.php) ou o uploader do CMS:
 *   fileUpload: function (file) { return meuUploader.enviar(file).then(function (r) { return { url: r.caminho }; }); }
 */
window.DTextFakeFileUpload = function (file) {
	return new Promise(function (resolve) {
		setTimeout(function () {
			resolve({ url: URL.createObjectURL(file), size: file.size });
		}, 600);
	});
};

/**
 * Envio de imagens SIMULADO para a opção imageUpload (o uploader do próprio DText).
 * Mostra o progresso e devolve um endereço blob: temporário (some ao recarregar a página).
 * No CMS real use imageUploadUrl: '/caminho/php/upload-imagem.php'.
 */
window.DTextFakeImageUpload = function (file, editor, onProgress) {
	return new Promise(function (resolve) {
		var p = 0;
		var t = setInterval(function () {
			p += 0.2;
			onProgress(Math.min(p, 1));
			if (p >= 1) {
				clearInterval(t);
				resolve({ url: URL.createObjectURL(file) });
			}
		}, 120);
	});
};
