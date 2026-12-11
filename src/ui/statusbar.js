/**
 * API da barra de status (editor.statusbar continua sendo o <div class="dt-statusbar">).
 *
 *   editor.statusbar.add(elemento, 'left' | 'right')   // padrão 'left'; devolve o elemento
 *   editor.statusbar.remove(elemento)
 *
 * editor.statusbar.appendChild(...) continua funcionando (código das fases anteriores).
 * A barra fica oculta enquanto estiver vazia.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	function side(editor, name) {
		var bar = editor.statusbar;
		var cls = 'dt-statusbar-' + name;
		var box = bar.querySelector(':scope > .' + cls);
		if (!box) {
			box = dom.create('div', { class: cls }, null, editor.doc);
			if (name === 'left') {
				dom.prepend(bar, box);
			} else {
				bar.appendChild(box);
			}
		}
		return box;
	}

	DText.ui.hooks.beforePlugins.push(function (editor) {
		var bar = editor.statusbar;
		bar.add = function (el, where) {
			if (typeof el === 'string') {
				el = dom.create('span', null, el, editor.doc);
			}
			side(editor, where === 'right' ? 'right' : 'left').appendChild(el);
			return el;
		};
		bar.remove = function (el) {
			if (el === undefined) {
				return dom.remove(bar); // compatível com Element.remove()
			}
			dom.remove(el);
			['left', 'right'].forEach(function (n) {
				var box = bar.querySelector(':scope > .dt-statusbar-' + n);
				if (box && !box.childNodes.length) {
					dom.remove(box);
				}
			});
		};
	});
})(window.DText);
