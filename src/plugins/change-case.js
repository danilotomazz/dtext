/**
 * Plugin "changecase": muda maiúsculas/minúsculas do texto selecionado (altera o texto, não usa CSS).
 *
 *   editor.execCommand('changecase', 'upper');   // MAIÚSCULAS
 *   editor.execCommand('changecase', 'lower');   // minúsculas
 *   editor.execCommand('changecase', 'title');   // Primeira Letra Maiúscula
 *   editor.execCommand('changecase', 'sentence');// Primeira letra da frase
 *
 * A formatação (negrito, cores...) e a seleção são mantidas: só o conteúdo dos nós de texto muda.
 * Com o cursor colapsado, age sobre a palavra em volta do cursor.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var LETTER = /[\p{L}\p{N}'’]/u;

	/** Seleciona a palavra em volta do cursor (devolve false se não houver) */
	function selectWord(editor) {
		var r = editor.s.range;
		var t = r.startContainer;
		if (!dom.isText(t)) {
			return false;
		}
		var v = t.nodeValue;
		var a = r.startOffset;
		var b = r.startOffset;
		while (a > 0 && LETTER.test(v[a - 1])) {
			a--;
		}
		while (b < v.length && LETTER.test(v[b])) {
			b++;
		}
		if (a === b) {
			return false;
		}
		var nr = editor.doc.createRange();
		nr.setStart(t, a);
		nr.setEnd(t, b);
		editor.s.select(nr);
		return true;
	}

	/** Caractere de texto imediatamente antes do nó, no mesmo bloco ('' se for o início) */
	function charBefore(editor, node) {
		var block = dom.closestBlock(node, editor.area) || editor.area;
		var w = editor.doc.createTreeWalker(block, 4);
		var prev = '';
		var n;
		while ((n = w.nextNode())) {
			if (n === node || (node.compareDocumentPosition(n) & 4)) {
				break;
			}
			if (!dom.closest(n, function (x) {
				return dom.isElement(x) && x.hasAttribute('data-dt-marker');
			}, block)) {
				var s = n.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '');
				if (s) {
					prev = s[s.length - 1];
				}
			}
		}
		return prev;
	}

	function transform(texts, mode, before) {
		var prev = before || ' ';
		var sentenceStart = !before || /[.!?]\s*$/.test(before);
		texts.forEach(function (t) {
			var out = '';
			var v = t.nodeValue;
			for (var i = 0; i < v.length; i++) {
				var ch = v[i];
				if (ch === dom.INVISIBLE_SPACE) {
					out += ch;
					continue;
				}
				var isLetter = LETTER.test(ch);
				if (mode === 'upper') {
					out += ch.toUpperCase();
				} else if (mode === 'lower') {
					out += ch.toLowerCase();
				} else if (mode === 'title') {
					out += isLetter && !LETTER.test(prev) ? ch.toUpperCase() : ch.toLowerCase();
				} else if (mode === 'sentence') {
					if (isLetter && sentenceStart) {
						out += ch.toUpperCase();
						sentenceStart = false;
					} else {
						out += ch.toLowerCase();
					}
					if (/[.!?]/.test(ch)) {
						sentenceStart = true;
					}
				} else {
					out += ch;
				}
				prev = ch;
			}
			if (out !== v) {
				t.nodeValue = out;
			}
		});
	}

	DText.plugins.add('changecase', function (editor) {
		editor.registerCommand('changecase', {
			exec: function (cmd, mode) {
				var s = editor.s;
				mode = mode || 'upper';
				s._ensure();
				var restoreCollapsed = null;
				if (s.isCollapsed()) {
					var r0 = s.range;
					restoreCollapsed = { node: r0.startContainer, offset: r0.startOffset };
					if (!selectWord(editor)) {
						return;
					}
				}
				s.preserve(function (m) {
					var texts = s._markedTexts(m);
					if (texts.length) {
						transform(texts, mode, charBefore(editor, texts[0]));
					}
				});
				if (restoreCollapsed && restoreCollapsed.node.isConnected) {
					var len = restoreCollapsed.node.nodeValue.length;
					s._collapseAt(restoreCollapsed.node, Math.min(restoreCollapsed.offset, len));
				}
			}
		});
	});

	DText.config.control('changecase', {
		list: [
			{ value: 'upper', label: 'UPPERCASE' },
			{ value: 'lower', label: 'lowercase' },
			{ value: 'title', label: 'Title Case' },
			{ value: 'sentence', label: 'Sentence case' }
		]
	});
})(window.DText);
