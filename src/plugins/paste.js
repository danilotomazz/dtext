/**
 * Plugin "paste": colar no editor (fase 6).
 *
 *   Ctrl+V        → HTML de páginas web: pergunta "Manter formatação / Limpar formatação / Só texto" (opção pasteMode)
 *                   HTML do Word: limpo automaticamente (classes Mso, listas viram <ul>/<ol>, fontes padrão removidas)
 *                   conteúdo copiado do próprio editor: entra direto (sanitizado)
 *   Ctrl+Shift+V  → sempre texto puro
 *   Imagem colada (print de tela): recusada com aviso (use "Inserir imagem", que envia ao servidor do CMS)
 *
 * Tudo passa por DText.clean.sanitize (sem scripts, eventos on*, javascript:). A inserção não cria blocos dentro de blocos
 * (DText.helpers.insertFragment) e entra no histórico como um passo só (comando inserthtml).
 *
 *   editor.execCommand('inserthtml', '<p>Olá</p>');   // insere HTML sanitizado no cursor
 *   editor.execCommand('paste');                      // botão Colar (pede permissão de área de transferência ao navegador)
 *   editor.execCommand('copy') / ('cut')
 *
 * Opções: pasteMode: 'ask' | 'keep' | 'clean' | 'text'   (padrão 'ask')
 *         pasteWordMode: 'clean' (padrão: limpeza do Word mantendo negrito, listas, tabelas…) | 'ask' | 'text'
 *         pasteImages: false (imagem colada é recusada)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var C = function () {
		return DText.clean;
	};
	var H = function () {
		return DText.helpers;
	};

	DText.config.define({
		pasteMode: 'ask',
		pasteWordMode: 'clean',
		pasteImages: false
	});

	/** Converte conforme o modo */
	function convert(html, text, mode) {
		if (mode === 'text' || !html) {
			return C().textToHtml(text || (html ? C().parse(html).textContent : ''));
		}
		if (mode === 'clean') {
			var body = C().parse(html);
			C().sanitizeNode(body, { mode: 'clean' });
			// <div> de páginas web viram parágrafos; <br> soltos no fim saem
			Array.prototype.slice.call(body.querySelectorAll('div')).forEach(function (d) {
				if (d.querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,figure,pre')) {
					dom.unwrap(d);
				} else {
					var p = body.ownerDocument.createElement('p');
					while (d.firstChild) {
						p.appendChild(d.firstChild);
					}
					d.parentNode.replaceChild(p, d);
				}
			});
			return body.innerHTML;
		}
		return C().sanitize(html);
	}

	/** Só o trecho copiado (navegadores mandam <html><body><!--StartFragment-->…) */
	function fragmentOf(html) {
		var a = html.indexOf('<!--StartFragment-->');
		var b = html.indexOf('<!--EndFragment-->');
		if (a !== -1 && b > a) {
			return html.slice(a + 20, b);
		}
		var m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html);
		return m ? m[1] : html;
	}

	DText.plugins.add('paste', function (editor) {
		var forceText = false;
		var remember = null; // escolha "lembrar nesta sessão"

		editor.registerCommand('inserthtml', {
			exec: function (cmd, html) {
				var safe = C().sanitize(html);
				var frag = editor.doc.createRange().createContextualFragment(safe);
				return H().insertFragment(editor, frag);
			}
		});

		function insert(html) {
			if (!html || !html.replace(/<br\s*\/?>/gi, '').trim()) {
				return;
			}
			editor.execCommand('inserthtml', html);
		}

		function ask(html, text, saved) {
			var choose = function (mode) {
				return function (d) {
					if (d.el && d.el.querySelector('.dt-paste-remember input:checked')) {
						remember = mode;
					}
					setTimeout(function () {
						editor.s.select(saved);
						insert(convert(html, text, mode));
					}, 0);
				};
			};
			var box = editor.doc.createElement('div');
			box.className = 'dt-paste-ask';
			box.innerHTML = '<p>' + editor.i18n('The pasted content has formatting. What do you want to do?') + '</p>' +
				'<ul><li><b>' + editor.i18n('Keep formatting') + '</b> — ' + editor.i18n('colors, sizes and styles of the source') + '</li>' +
				'<li><b>' + editor.i18n('Clean formatting') + '</b> — ' + editor.i18n('keeps bold, italic, links, lists, headings and tables') + '</li>' +
				'<li><b>' + editor.i18n('Text only') + '</b> — ' + editor.i18n('no formatting at all') + '</li></ul>' +
				'<label class="dt-paste-remember"><input type="checkbox"> ' + editor.i18n('Remember my choice while editing') + '</label>';
			editor.dialog({
				title: 'Paste',
				content: box,
				width: 460,
				className: 'dt-paste-dialog',
				buttons: [
					{ text: 'Text only', action: choose('text') },
					{ text: 'Keep formatting', action: choose('keep') },
					{ text: 'Clean formatting', variant: 'primary', action: choose('clean') }
				]
			});
		}

		editor.events.on('keydown.dtpaste', function (e) {
			if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'v') {
				forceText = true;
				setTimeout(function () {
					forceText = false;
				}, 1000);
			}
		});

		editor.events.on('paste.dtpaste', function (e) {
			var cd = e.clipboardData;
			if (!cd || editor.isReadOnly) {
				return;
			}
			// colar dentro de campos de widgets (legenda de imagem etc.) segue o padrão do navegador
			var html = cd.getData('text/html') || '';
			var text = cd.getData('text/plain') || '';
			var files = Array.prototype.filter.call(cd.files || [], function (f) {
				return /^image\//.test(f.type);
			});
			if (!html && !text && files.length) {
				// print de tela colado: envia pelo uploader do DText, se configurado
				if (DText.upload && DText.upload.canUpload(editor)) {
					DText.upload.insertFiles(editor, files);
					return false;
				}
				if (!editor.o.pasteImages) {
					editor.message && editor.message.warning(editor.i18n('To add an image use the "Insert image" button'));
				}
				return false;
			}
			if (!html && !text) {
				return;
			}
			var saved = editor.s.range.cloneRange();
			var mode;
			if (forceText || !html) {
				mode = 'text';
				forceText = false;
			} else {
				html = fragmentOf(html);
				if (C().isWord(html)) {
					var wm = editor.o.pasteWordMode;
					html = C().word(html);
					mode = wm === 'text' ? 'text' : wm === 'ask' ? (remember || 'ask') : 'keep';
				} else if (/class="?[^"]*\bdt-/.test(html) || /data-dt-/.test(html)) {
					mode = 'keep'; // copiado do próprio editor
				} else {
					mode = editor.o.pasteMode === 'ask' ? (remember || 'ask') : editor.o.pasteMode;
				}
			}
			if (mode === 'ask') {
				// sem formatação de verdade? não precisa perguntar
				if (convert(html, text, 'keep').replace(/\s+/g, ' ') === convert(html, text, 'clean').replace(/\s+/g, ' ')) {
					mode = 'keep';
				}
			}
			if (mode === 'ask') {
				ask(html, text, saved);
			} else {
				insert(convert(html, text, mode));
			}
			return false;
		});

		// imagens arrastadas de fora (arquivos) também não entram como data:
		editor.events.on('drop.dtpaste', function (e) {
			var dt = e.dataTransfer;
			if (dt && dt.files && dt.files.length && DText.upload && DText.upload.canUpload(editor)) {
				// fotos arrastadas do computador: envia e insere onde foram soltas
				var at = editor.doc.caretRangeFromPoint ? editor.doc.caretRangeFromPoint(e.clientX, e.clientY) : null;
				DText.upload.insertFiles(editor, dt.files, at);
				return false;
			}
			if (dt && dt.files && dt.files.length && !editor.o.pasteImages) {
				editor.message && editor.message.warning(editor.i18n('To add an image use the "Insert image" button'));
				return false;
			}
			var html = dt && dt.getData('text/html');
			if (html && !(/class="?[^"]*\bdt-/.test(html))) {
				// HTML arrastado de outra página: entra limpo
				var r = editor.doc.caretRangeFromPoint ? editor.doc.caretRangeFromPoint(e.clientX, e.clientY) : null;
				if (r) {
					editor.s.select(r);
				}
				insert(convert(fragmentOf(html), dt.getData('text/plain'), 'clean'));
				return false;
			}
		});

		/* Botões copiar / recortar / colar */
		editor.registerCommand('copy', {
			exec: function () {
				editor.doc.execCommand('copy');
			}
		});
		editor.registerCommand('cut', {
			exec: function () {
				editor.doc.execCommand('cut');
			}
		});
		editor.registerCommand('paste', {
			exec: function () {
				var saved = editor.s.range.cloneRange();
				var nav = editor.win.navigator;
				var fail = function () {
					editor.message && editor.message.info(editor.i18n('Your browser blocked the button. Use Ctrl+V (or Ctrl+Shift+V for plain text)'), 5000);
				};
				if (!nav.clipboard) {
					fail();
					return;
				}
				var done = function (html, text) {
					editor.s.select(saved);
					var mode = html ? (C().isWord(html) ? 'keep' : (editor.o.pasteMode === 'ask' ? (remember || 'ask') : editor.o.pasteMode)) : 'text';
					if (html && C().isWord(html)) {
						html = C().word(html);
					}
					if (mode === 'ask') {
						ask(fragmentOf(html), text, saved);
					} else {
						insert(convert(html ? fragmentOf(html) : '', text, mode));
					}
				};
				if (nav.clipboard.read) {
					nav.clipboard.read().then(function (items) {
						var item = items[0];
						if (!item) {
							return done('', '');
						}
						var get = function (t) {
							return item.types.indexOf(t) !== -1 ? item.getType(t).then(function (b) {
								return b.text();
							}) : Promise.resolve('');
						};
						return Promise.all([get('text/html'), get('text/plain')]).then(function (v) {
							done(v[0], v[1]);
						});
					}).catch(fail);
				} else {
					nav.clipboard.readText().then(function (t) {
						done('', t);
					}).catch(fail);
				}
			}
		});

		return function () {
			editor.events.off('.dtpaste');
		};
	});

	DText.config.control('cut', { command: 'cut', icon: 'cut', tooltip: 'Cut (Ctrl+X)' });
	DText.config.control('copy', { command: 'copy', icon: 'copy', tooltip: 'Copy (Ctrl+C)' });
	DText.config.control('paste', { command: 'paste', icon: 'paste', tooltip: 'Paste (Ctrl+V; Ctrl+Shift+V = plain text)' });
})(window.DText);
