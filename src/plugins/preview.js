/**
 * Plugin "preview": visualiza a notícia como ficará publicada (botão de olho).
 *
 *   editor.execCommand('preview');
 *
 * Abre uma janela com o editor.value dentro de um iframe isolado (sem o CSS do editor e sem scripts),
 * com botões Computador / Tablet / Celular e "Abrir em nova aba".
 * Para ficar idêntico ao site, informe o CSS do site na opção preview:
 *   preview: {
 *       css: ['/assets/site.css'],           // folhas de estilo do site (URLs)
 *       style: '.noticia { … }',             // CSS extra
 *       bodyClass: 'noticia',                // classe no <body> (ou wrapperClass num <article>)
 *       wrapperClass: 'conteudo-noticia',
 *       title: function (editor) { return document.querySelector('#titulo').value; },  // título (ou titleSelector: '#titulo')
 *       template: '<div class="moldura"><h1>{{title}}</h1><div class="texto">{{content}}</div><p>{{date}}</p></div>'
 *   }
 * template reproduz a moldura da página de notícia do site ({{content}} = editor.value, {{title}}, {{date}} = hoje).
 * Todas as opções (menos title como função) cabem em JSON, então podem vir do PHP (dtext_init).
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var u = DText.utils;

	DText.config.define({
		preview: {
			css: [],
			style: '',
			bodyClass: '',
			wrapperClass: '',
			title: null,
			titleSelector: '',
			template: '',
			/** Estilo padrão (usado quando não há CSS do site) */
			baseStyle: 'body{margin:0;background:#fff;color:#1f2328;font:17px/1.7 Georgia,"Times New Roman",serif}' +
				'.dt-preview-page{max-width:760px;margin:0 auto;padding:24px 18px 48px}' +
				'h1,h2,h3,h4{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;line-height:1.25}' +
				'img{max-width:100%}a{color:#1d4ed8}.dt-preview-title{font-size:2em;margin:0 0 .6em}'
		}
	});

	var DEVICES = [
		{ key: 'desktop', label: 'Desktop', width: '100%' },
		{ key: 'tablet', label: 'Tablet', width: '768px' },
		{ key: 'mobile', label: 'Mobile', width: '375px' }
	];

	/** Tira scripts e atributos perigosos do conteúdo (a visualização roda o visualizador de galeria) */
	function safeBody(editor, html) {
		var tpl = editor.doc.createElement('template');
		tpl.innerHTML = html;
		Array.prototype.forEach.call(tpl.content.querySelectorAll('script,object,embed,base,meta,link'), function (n) {
			n.parentNode.removeChild(n);
		});
		Array.prototype.forEach.call(tpl.content.querySelectorAll('*'), function (n) {
			Array.prototype.slice.call(n.attributes).forEach(function (a) {
				if (/^on/i.test(a.name) || (/^(href|src|action|formaction|xlink:href)$/i.test(a.name) && /^\s*(javascript|vbscript|data:text)/i.test(a.value))) {
					n.removeAttribute(a.name);
				}
			});
		});
		return tpl.innerHTML;
	}

	/** Documento HTML completo da visualização */
	function pageHTML(editor) {
		var o = u.extend({}, DText.defaults.preview, editor.o.preview || {});
		var title = typeof o.title === 'function' ? o.title(editor) : o.title;
		if (!title && o.titleSelector) {
			var t = editor.doc.querySelector(o.titleSelector);
			title = t ? (t.value !== undefined ? t.value : t.textContent) : '';
		}
		var links = u.asArray(o.css).map(function (href) {
			return '<link rel="stylesheet" href="' + u.escapeHtml(href) + '">';
		}).join('');
		var body = safeBody(editor, editor.value);
		if (o.template) {
			var d = new Date();
			var date = ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
			var tpl = String(o.template);
			body = tpl.replace(/\{\{\s*(title|date|content)\s*\}\}/g, function (m, k) {
				if (k === 'content') {
					return '\u0000';
				}
				return u.escapeHtml(k === 'title' ? title || '' : date);
			}).split('\u0000').join(body);
		} else {
			if (title) {
				body = '<h1 class="dt-preview-title">' + u.escapeHtml(title) + '</h1>' + body;
			}
			if (o.wrapperClass) {
				body = '<article class="' + u.escapeHtml(o.wrapperClass) + '">' + body + '</article>';
			}
			body = '<div class="dt-preview-page">' + body + '</div>';
		}
		return '<!doctype html><html lang="' + u.escapeHtml(editor.doc.documentElement.lang || 'pt-BR') + '"><head><meta charset="utf-8">' +
			'<meta name="viewport" content="width=device-width,initial-scale=1">' +
			'<base href="' + u.escapeHtml(editor.doc.baseURI) + '" target="_blank">' +
			'<title>' + u.escapeHtml(editor.i18n('Preview')) + '</title>' +
			(o.css && o.css.length ? '' : '<style>' + o.baseStyle + '</style>') + links +
			(o.style ? '<style>' + o.style + '</style>' : '') +
			'</head><body' + (o.bodyClass ? ' class="' + u.escapeHtml(o.bodyClass) + '"' : '') + '>' +
			body +
			// links para âncoras (#nome) rolam a própria página: sem isso o <base> os mandaria para outra aba
			'<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href^=\'#\']");' +
			'if(!a)return;e.preventDefault();var id=decodeURIComponent(a.getAttribute("href").slice(1));' +
			'var el=id?document.getElementById(id):null;if(el){el.scrollIntoView({behavior:"smooth",block:"start"});}' +
			'else if(!id){window.scrollTo({top:0,behavior:"smooth"});}});<\/script>' +
			// visualizador das galerias (o mesmo de dist/dtext-gallery.js no site)
			(/dt-gallery/.test(body) && window.DTextGalleryViewer ? '<script>' + window.DTextGalleryViewer.source.replace(/<\/(script)/gi, '<\\/$1') + '<\/script>' : '') +
			'</body></html>';
	}

	/**
	 * Abre a visualização numa nova aba escrevendo o HTML nela (document.write).
	 * Não usa endereço blob:, porque páginas blob: não enviam o cabeçalho Referer e o YouTube recusa o vídeo (erro 153).
	 * Com document.open a nova aba fica com o endereço da página do editor, como no site.
	 */
	function openInWindow(editor, html) {
		var w = editor.win.open('', '_blank');
		if (!w) {
			editor.message && editor.message.warning(editor.i18n('The browser blocked the new tab'));
			return null;
		}
		try {
			w.opener = null;
		} catch (e) {
			// sem acesso: tudo bem
		}
		w.document.open();
		w.document.write(html);
		w.document.close();
		return w;
	}

	DText.plugins.add('preview', function (editor) {
		var doc = editor.doc;

		var open = function () {
			var html = pageHTML(editor);
			var frame = dom.create('iframe', {
				class: 'dt-preview-frame',
				title: editor.i18n('Preview'),
				// sem scripts: o conteúdo é só exibido
				// scripts só para o visualizador de galeria (o conteúdo passa por safeBody)
				sandbox: 'allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox'
			}, null, doc);
			frame.srcdoc = html;
			var stage = dom.create('div', { class: 'dt-preview-stage' }, frame, doc);

			var bar = dom.create('div', { class: 'dt-preview-bar', role: 'toolbar' }, null, doc);
			var buttons = [];
			DEVICES.forEach(function (d, i) {
				var b = dom.create('button', { type: 'button', class: 'dt-button' + (i === 0 ? ' dt-active' : ''), 'aria-pressed': i === 0 ? 'true' : 'false' },
					editor.i18n(d.label), doc);
				b.addEventListener('click', function () {
					frame.style.width = d.width;
					buttons.forEach(function (x) {
						x.classList.toggle('dt-active', x === b);
						x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
					});
				});
				buttons.push(b);
				bar.appendChild(b);
			});
			var newTab = dom.create('button', { type: 'button', class: 'dt-button dt-preview-newtab' }, editor.i18n('Open in new tab'), doc);
			newTab.addEventListener('click', function () {
				openInWindow(editor, html);
			});
			bar.appendChild(newTab);

			return editor.dialog({
				title: 'Preview',
				content: dom.create('div', { class: 'dt-preview' }, [bar, stage], doc),
				width: '94vw',
				className: 'dt-dialog-preview',
				buttons: [{ text: 'Close', value: null, variant: 'primary' }]
			});
		};

		editor.registerCommand('preview', {
			exec: function () {
				return open();
			}
		});
	});

	DText.preview = { html: pageHTML, openInWindow: openInWindow };

	DText.config.control('preview', { icon: 'preview', tooltip: 'Preview' });
})(window.DText);
