/**
 * Plugin "source": modo código-fonte (fase 10).
 *
 *   editor.execCommand('source');        // alterna entre texto formatado e HTML
 *   editor.setMode('source' | 'wysiwyg'); editor.mode
 *   DText.source.format(html)            // HTML com um bloco por linha e recuo
 *
 * - O HTML aparece formatado (um bloco por linha, recuo de 2 espaços), com números de linha.
 * - Tab insere recuo; Shift+Tab remove; Ctrl+Shift+U (ou o botão) volta ao texto formatado.
 * - Enquanto edita o código, editor.value e o <textarea> do formulário já refletem o HTML digitado (sanitizado):
 *   salvar a notícia no modo código-fonte funciona.
 * - Ao voltar, o HTML passa pela limpeza anti-XSS (plugin cleanhtml); se algo for removido, aparece um aviso.
 *   A troca entra no histórico: Ctrl+Z desfaz a edição feita no código.
 * - Na barra, só ficam ativos os botões de allowCommandsInSource (código-fonte, tela cheia, visualizar, imprimir).
 *
 * Ideias reunidas em pesquisas na internet sobre editores de notícias, organizadas por Danilo Tomaz.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		allowCommandsInSource: ['source', 'fullsize', 'preview', 'print'],
		sourceIndent: '  '
	});

	var INLINE_KEEP = /^(A|ABBR|B|BR|CITE|CODE|DEL|EM|FONT|I|IMG|INPUT|INS|KBD|MARK|Q|S|SAMP|SMALL|SPAN|STRIKE|STRONG|SUB|SUP|TIME|U|VAR|WBR|IFRAME)$/;
	var VOID = /^(AREA|BASE|BR|COL|EMBED|HR|IMG|INPUT|LINK|META|SOURCE|TRACK|WBR)$/;

	function escText(t) {
		return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
	}

	function openTag(el) {
		var s = '<' + el.nodeName.toLowerCase();
		Array.prototype.forEach.call(el.attributes, function (a) {
			s += ' ' + a.name + (a.value === '' && /^(hidden|checked|disabled|open|allowfullscreen|reversed)$/.test(a.name) ? '' :
				'="' + a.value.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"');
		});
		return s + '>';
	}

	/** Um bloco tem só conteúdo inline? (fica numa linha só) */
	function inlineOnly(el) {
		for (var n = el.firstChild; n; n = n.nextSibling) {
			if (n.nodeType === 1 && !INLINE_KEEP.test(n.nodeName)) {
				return false;
			}
		}
		return true;
	}

	/** Formata o HTML: blocos em linhas próprias com recuo; conteúdo inline fica junto */
	function format(html, indent) {
		indent = indent === undefined ? '  ' : indent;
		var root = DText.clean ? DText.clean.parse(html) : (function () {
			var d = document.implementation.createHTMLDocument('');
			d.body.innerHTML = html;
			return d.body;
		})();
		var out = [];
		var inlineHtml = function (node) {
			if (node.nodeType === 3) {
				return escText(node.nodeValue);
			}
			if (node.nodeType === 8) {
				return '<!--' + node.nodeValue + '-->';
			}
			if (node.nodeType !== 1) {
				return '';
			}
			if (VOID.test(node.nodeName)) {
				return openTag(node);
			}
			if (/^(PRE|TEXTAREA)$/.test(node.nodeName)) {
				return node.outerHTML;
			}
			var s = openTag(node);
			for (var c = node.firstChild; c; c = c.nextSibling) {
				s += inlineHtml(c);
			}
			return s + '</' + node.nodeName.toLowerCase() + '>';
		};
		var walk = function (parent, depth) {
			var pad = new Array(depth + 1).join(indent);
			var line = '';
			var flush = function () {
				if (line.trim()) {
					out.push(pad + line.trim());
				}
				line = '';
			};
			for (var n = parent.firstChild; n; n = n.nextSibling) {
				if (n.nodeType === 1 && !INLINE_KEEP.test(n.nodeName)) {
					flush();
					var tag = n.nodeName.toLowerCase();
					if (VOID.test(n.nodeName)) {
						out.push(pad + openTag(n));
					} else if (n.nodeName === 'PRE' || inlineOnly(n)) {
						out.push(pad + inlineHtml(n));
					} else {
						out.push(pad + openTag(n));
						walk(n, depth + 1);
						out.push(pad + '</' + tag + '>');
					}
				} else {
					line += n.nodeType === 3 ? escText(n.nodeValue).replace(/\s*\n\s*/g, ' ') : inlineHtml(n);
				}
			}
			flush();
		};
		walk(root, 0);
		return out.join('\n');
	}

	/** Desfaz a formatação: tira as quebras de linha e o recuo entre blocos (dentro de <pre> fica tudo) */
	function tidy(html) {
		var root = DText.clean ? DText.clean.parse(html) : null;
		if (!root) {
			return html;
		}
		var isBlockish = function (n) {
			return n && n.nodeType === 1 && !INLINE_KEEP.test(n.nodeName);
		};
		var walk = function (el) {
			Array.prototype.slice.call(el.childNodes).forEach(function (n) {
				if (n.nodeType === 3) {
					if (!/[\r\n]/.test(n.nodeValue)) {
						return;
					}
					if (!/\S/.test(n.nodeValue) && (isBlockish(n.previousSibling) || isBlockish(n.nextSibling) || !n.previousSibling || !n.nextSibling)) {
						el.removeChild(n);
						return;
					}
					var v = n.nodeValue.replace(/\s*[\r\n]\s*/g, ' ');
					if (!n.previousSibling || isBlockish(n.previousSibling)) {
						v = v.replace(/^ /, '');
					}
					if (!n.nextSibling || isBlockish(n.nextSibling)) {
						v = v.replace(/ $/, '');
					}
					n.nodeValue = v;
				} else if (n.nodeType === 1 && !/^(PRE|TEXTAREA)$/.test(n.nodeName)) {
					walk(n);
				}
			});
		};
		walk(root);
		return root.innerHTML;
	}

	DText.plugins.add('source', function (editor) {
		var doc = editor.doc;
		var wrap = null;
		var ta = null;
		var gutter = null;
		var reading = false; // lendo o valor da área (ignora o textarea)

		editor.mode = 'wysiwyg';

		function sanitize(html) {
			html = tidy(html);
			return DText.clean ? DText.clean.sanitize(html) : html;
		}

		function build() {
			wrap = dom.create('div', { class: 'dt-source' }, null, doc);
			gutter = dom.create('div', { class: 'dt-source-gutter', 'aria-hidden': 'true' }, null, doc);
			ta = dom.create('textarea', {
				class: 'dt-source-input',
				spellcheck: 'false',
				wrap: 'off',
				autocomplete: 'off',
				autocapitalize: 'off',
				'aria-label': editor.i18n('HTML source code')
			}, null, doc);
			wrap.appendChild(gutter);
			wrap.appendChild(ta);
			editor.workplace.appendChild(wrap);

			var sync = DText.utils.debounce(function () {
				editor.synchronize();
			}, 300);
			ta.addEventListener('input', function () {
				numbers();
				sync();
			});
			ta.addEventListener('scroll', function () {
				gutter.scrollTop = ta.scrollTop;
			});
			ta.addEventListener('keydown', function (e) {
				if (e.key === 'Tab') {
					e.preventDefault();
					indentLines(e.shiftKey);
				} else if (e.key === 'Escape' && !editor.isFullSize) {
					// nada: Esc no código não sai do modo (evita perder o foco sem querer)
				} else if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'u') {
					e.preventDefault();
					editor.execCommand('source');
				}
			});
			// botões que usam a seleção do editor não funcionam aqui (a barra já os desativa)
			editor._sourceSync = sync;
		}

		function numbers() {
			var n = ta.value.split('\n').length;
			if (gutter.childNodes.length === n) {
				return;
			}
			var s = '';
			for (var i = 1; i <= n; i++) {
				s += i + '\n';
			}
			gutter.textContent = s;
		}

		/** Tab/Shift+Tab: recua as linhas selecionadas */
		function indentLines(back) {
			var ind = editor.o.sourceIndent || '  ';
			var v = ta.value;
			var a = ta.selectionStart;
			var b = ta.selectionEnd;
			if (a === b && !back) {
				ta.setRangeText(ind, a, b, 'end');
			} else {
				var ls = v.lastIndexOf('\n', a - 1) + 1;
				var block = v.slice(ls, b);
				var changed = block.split('\n').map(function (l) {
					return back ? l.replace(new RegExp('^( {1,' + ind.length + '}|\\t)'), '') : ind + l;
				}).join('\n');
				ta.setRangeText(changed, ls, b, 'select');
			}
			ta.dispatchEvent(new editor.win.Event('input'));
		}

		function setMode(mode) {
			mode = mode === 'source' ? 'source' : 'wysiwyg';
			if (mode === editor.mode) {
				return;
			}
			if (mode === 'source') {
				if (!wrap) {
					build();
				}
				var h = Math.max(editor.area.offsetHeight, 200);
				reading = true;
				ta.value = format(editor.value, editor.o.sourceIndent);
				reading = false;
				wrap.style.minHeight = h + 'px';
				editor.mode = 'source';
				editor.container.classList.add('dt-mode-source');
				numbers();
				ta.scrollTop = 0;
				gutter.scrollTop = 0;
				ta.focus();
				ta.setSelectionRange(0, 0);
			} else {
				editor._sourceSync && editor._sourceSync.cancel();
				var raw = ta.value;
				var clean = sanitize(raw);
				var unsafe = /<\s*(script|object|embed|form|svg|style|base|meta|link|iframe(?![^>]*youtube))\b|\son[a-z]+\s*=|(javascript|vbscript)\s*:/i.test(raw);
				editor.mode = 'wysiwyg';
				editor.container.classList.remove('dt-mode-source');
				// aplica o código (com afterSetValue: galerias, citações etc. voltam a funcionar) sem zerar o histórico
				editor.history && editor.history.snapshot();
				editor._keepHistory = true;
				try {
					editor.value = clean;
				} finally {
					editor._keepHistory = false;
				}
				editor.history && editor.history.snapshot();
				if (unsafe && editor.message) {
					editor.message.warning(editor.i18n('Unsafe code (scripts, events, javascript: links) was removed'), 5000);
				}
				editor.focus();
			}
			var btn = editor.toolbar && editor.toolbar.getButton && editor.toolbar.getButton('source');
			if (btn) {
				btn.setActive(editor.mode === 'source');
			}
			editor.events.fire('changeMode', editor.mode);
			editor.toolbar && editor.toolbar.update && editor.toolbar.update();
		}

		editor.setMode = setMode;

		editor.registerCommand('source', {
			exec: function () {
				setMode(editor.mode === 'source' ? 'wysiwyg' : 'source');
			},
			isActive: function () {
				return editor.mode === 'source';
			}
		});

		// no modo código-fonte o valor vem do que está digitado
		editor.events.on('afterGetValue.dtsource', function (data) {
			if (editor.mode === 'source' && ta && !reading) {
				data.value = sanitize(ta.value);
			}
		});
		// valor trocado por fora (ex.: CMS carregou outra notícia) com o código aberto
		editor.events.on('afterSetValue.dtsource', function () {
			if (editor.mode === 'source' && ta && !editor._keepHistory) {
				reading = true;
				ta.value = format(editor.value, editor.o.sourceIndent);
				reading = false;
				numbers();
			}
		});
		editor.events.on('keydown.dtsource', function (e) {
			if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'u') {
				editor.execCommand('source');
				return false;
			}
		});

		return function () {
			editor.events.off('.dtsource');
			if (wrap) {
				dom.remove(wrap);
			}
		};
	});

	DText.config.control('source', { command: 'source', icon: 'source', tooltip: 'Source code (Ctrl+Shift+U)' });

	DText.source = { format: format, tidy: tidy };
})(window.DText);
