/**
 * Plugin "copyformat": pincel de formatação.
 *
 *   editor.execCommand('copyformat');  // 1º clique: copia a formatação do cursor e liga o modo pincel
 *                                      // a próxima seleção com o mouse recebe a formatação (e o modo desliga)
 *                                      // clicar de novo no botão ou Esc cancela
 *
 * Copia as tags inline (strong, em, u, s, sub, sup, code, mark) e o CSS inline (cor, fundo, fonte, tamanho...).
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var TAGS = { B: 'strong', STRONG: 'strong', I: 'em', EM: 'em', U: 'u', S: 's', STRIKE: 's', DEL: 's', SUB: 'sub', SUP: 'sup', CODE: 'code', MARK: 'mark' };
	var PROPS = ['color', 'backgroundColor', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textDecoration', 'letterSpacing'];

	/** Lê a formatação inline em volta do nó (até o bloco) */
	function capture(editor) {
		var node = editor.s.current();
		var fmt = { tags: [], style: {}, markStyle: null };
		if (!node) {
			return fmt;
		}
		var block = dom.closestBlock(node, editor.area) || editor.area;
		for (var n = node; n && n !== block; n = n.parentNode) {
			if (!dom.isElement(n) || n.hasAttribute('data-dt-marker')) {
				continue;
			}
			var tag = TAGS[n.nodeName];
			if (tag && fmt.tags.indexOf(tag) === -1) {
				fmt.tags.push(tag);
				if (tag === 'mark' && n.style.backgroundColor) {
					fmt.markStyle = n.style.backgroundColor;
					continue;
				}
			}
			PROPS.forEach(function (p) {
				if (n.style[p] && !fmt.style[p]) {
					fmt.style[p] = n.style[p];
				}
			});
		}
		return fmt;
	}

	function applyFormat(editor, fmt) {
		var s = editor.s;
		s.removeFormat();
		fmt.tags.forEach(function (tag) {
			var st = { element: tag };
			if (tag === 'mark' && fmt.markStyle) {
				st.style = { backgroundColor: fmt.markStyle };
			}
			s.commitStyle(st, { mode: 'apply' });
		});
		if (Object.keys(fmt.style).length) {
			s.commitStyle({ style: fmt.style }, { mode: 'apply' });
		}
	}

	DText.plugins.add('copyformat', function (editor) {
		var state = null;

		var stop = function () {
			state = null;
			editor.container.classList.remove('dt-copyformat-on');
			editor.events.fire('afterCommand', 'copyformat'); // atualiza a toolbar
		};

		editor.registerCommand('copyformat', {
			exec: function () {
				if (state) {
					stop();
					return;
				}
				state = capture(editor);
				editor.container.classList.add('dt-copyformat-on');
			},
			isActive: function () {
				return !!state;
			}
		});

		editor.events.on('mouseup.dtcopyformat', function () {
			if (!state) {
				return;
			}
			var fmt = state;
			setTimeout(function () {
				if (editor.isDestroyed || !state) {
					return;
				}
				if (!editor.s.isCollapsed() && editor.s.isInsideEditor()) {
					applyFormat(editor, fmt);
					editor.synchronize();
				}
				stop();
			}, 0);
		});
		editor.events.on('keydown.dtcopyformat', function (e) {
			if (state && e.key === 'Escape') {
				stop();
				return false;
			}
		});

		return function () {
			editor.events.off('.dtcopyformat');
		};
	});
})(window.DText);
