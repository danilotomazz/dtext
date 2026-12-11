/**
 * Plugin "print": imprime a notícia (ou salva em PDF pela janela de impressão do navegador).
 *
 *   editor.execCommand('print');
 *
 * Usa a mesma página da Visualização (DText.preview.html: CSS e moldura do site, se configurados na opção preview)
 * num iframe oculto e ajusta o conteúdo para o papel:
 *   - blocos "recolher/expandir" saem abertos (a notícia inteira é impressa);
 *   - vídeos viram a miniatura + o endereço do vídeo;
 *   - galerias mostram a capa e as miniaturas das fotos;
 *   - links mostram o endereço entre parênteses (opção print.showLinks).
 * Opção print: { showLinks: true, style: '' (CSS extra só para a impressão) }.
 */
(function (DText) {
	'use strict';

	DText.config.define({
		print: { showLinks: true, style: '' }
	});

	var PRINT_CSS = '@page{margin:16mm 14mm}' +
		'@media print{body{background:#fff!important;padding:0!important}' +
		'img,figure,table,blockquote,.dt-file,.dt-gallery,.dt-callout{break-inside:avoid;page-break-inside:avoid}' +
		'h1,h2,h3,h4{break-after:avoid;page-break-after:avoid}' +
		'.breadcrumb-page{display:none!important}}' +
		'.dt-print-url{font-size:0.8em;color:#555;word-break:break-all}' +
		'.dt-print-thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:6px}' +
		'.dt-print-thumbs img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:3px}';

	/** Ajusta o documento de impressão */
	function prepare(editor, doc) {
		var o = DText.utils.extend({}, DText.defaults.print, editor.o.print || {});
		// recolhidos: abertos
		Array.prototype.forEach.call(doc.querySelectorAll('details'), function (d) {
			d.setAttribute('open', '');
		});
		// vídeos: miniatura + endereço
		Array.prototype.forEach.call(doc.querySelectorAll('.dt-video'), function (v) {
			var id = v.getAttribute('data-id');
			var frame = v.querySelector('.dt-video-frame') || v.querySelector('iframe');
			if (!id || !frame) {
				return;
			}
			var url = 'https://www.youtube.com/watch?v=' + id;
			var box = doc.createElement('div');
			box.innerHTML = '<img src="https://i.ytimg.com/vi/' + id + '/hqdefault.jpg" alt="" style="display:block;width:100%;border-radius:6px">' +
				'<div class="dt-print-url">▶ ' + DText.utils.escapeHtml(url) + '</div>';
			frame.parentNode.replaceChild(box, frame);
		});
		// galerias: miniaturas das fotos abaixo da capa
		Array.prototype.forEach.call(doc.querySelectorAll('.dt-gallery'), function (g) {
			var items = g.querySelectorAll('.dt-gallery-item');
			if (!items.length) {
				return;
			}
			var grid = doc.createElement('div');
			grid.className = 'dt-print-thumbs';
			Array.prototype.forEach.call(items, function (a) {
				var img = doc.createElement('img');
				img.src = a.getAttribute('data-thumb') || a.getAttribute('href');
				img.alt = a.getAttribute('data-alt') || '';
				grid.appendChild(img);
			});
			g.appendChild(grid);
		});
		// links: endereço entre parênteses
		if (o.showLinks) {
			Array.prototype.forEach.call(doc.querySelectorAll('a[href]'), function (a) {
				var href = a.getAttribute('href');
				if (!/^(https?:|mailto:)/i.test(href) || a.closest('.dt-gallery') || a.classList.contains('dt-file-download') || a.textContent.trim() === href) {
					return;
				}
				var s = doc.createElement('span');
				s.className = 'dt-print-url';
				s.textContent = ' (' + href.replace(/^mailto:/i, '') + ')';
				a.parentNode.insertBefore(s, a.nextSibling);
			});
			// botão "Baixar" do cartão de arquivo: vira o endereço
			Array.prototype.forEach.call(doc.querySelectorAll('.dt-file-download'), function (a) {
				var s = doc.createElement('span');
				s.className = 'dt-print-url';
				s.textContent = a.getAttribute('href');
				a.parentNode.replaceChild(s, a);
			});
		}
		var st = doc.createElement('style');
		st.textContent = PRINT_CSS + (o.style || '');
		doc.head.appendChild(st);
	}

	/** Espera as imagens carregarem (no máximo ms) */
	function waitImages(doc, ms) {
		var imgs = Array.prototype.filter.call(doc.images, function (i) {
			return !i.complete;
		});
		if (!imgs.length) {
			return Promise.resolve();
		}
		return new Promise(function (resolve) {
			var left = imgs.length;
			var done = function () {
				left--;
				if (left <= 0) {
					resolve();
				}
			};
			imgs.forEach(function (i) {
				i.addEventListener('load', done);
				i.addEventListener('error', done);
			});
			setTimeout(resolve, ms);
		});
	}

	DText.plugins.add('print', function (editor) {
		var busy = false;

		editor.registerCommand('print', {
			exec: function () {
				if (busy || !DText.preview) {
					return null;
				}
				busy = true;
				var doc = editor.doc;
				var frame = doc.createElement('iframe');
				frame.setAttribute('aria-hidden', 'true');
				frame.setAttribute('tabindex', '-1');
				frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
				// o script do visualizador de galeria não é necessário no papel
				frame.srcdoc = DText.preview.html(editor).replace(/<script>[\s\S]*?<\/script>/g, '');
				var cleanup = function () {
					busy = false;
					setTimeout(function () {
						if (frame.parentNode) {
							frame.parentNode.removeChild(frame);
						}
					}, 500);
				};
				frame.onload = function () {
					var w = frame.contentWindow;
					var d = frame.contentDocument;
					prepare(editor, d);
					var fonts = d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve();
					Promise.all([waitImages(d, 4000), fonts]).then(function () {
						w.addEventListener('afterprint', cleanup);
						w.focus();
						w.print();
						// navegadores sem afterprint (ou impressão cancelada sem evento)
						setTimeout(cleanup, 60000);
						busy = false;
					});
				};
				doc.body.appendChild(frame);
				return frame;
			}
		});

		// Ctrl+P dentro do editor imprime a notícia (e não a página do CMS)
		editor.events.on('keydown.dtprint', function (e) {
			if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'p') {
				editor.execCommand('print');
				return false;
			}
		});

		return function () {
			editor.events.off('.dtprint');
		};
	});

	DText.config.control('print', { command: 'print', icon: 'print', tooltip: 'Print (Ctrl+P)' });
})(window.DText);
