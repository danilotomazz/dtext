/**
 * Plugin "hr": insere uma linha horizontal depois do bloco atual e põe o cursor no bloco seguinte.
 *
 *   editor.execCommand('inserthorizontalrule');
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.plugins.add('hr', function (editor) {
		editor.registerCommand('inserthorizontalrule', {
			exec: function () {
				var s = editor.s;
				s._ensure();
				var hr = editor.doc.createElement('hr');
				var block = s.getSelectedBlocks(true)[0];
				// sobe até um filho de contêiner (área, coluna, caixa) — <hr> não pode ficar dentro de <p>/<li>
				var n = block;
				while (n && n !== editor.area && !H.isContainer(n.parentNode, editor) && !dom.isTag(n.parentNode, ['td', 'th'])) {
					n = n.parentNode;
				}
				if (!n || n === editor.area) {
					editor.area.appendChild(hr);
				} else if (dom.isEmpty(n) && !dom.isTag(n, ['ul', 'ol', 'table'])) {
					dom.before(n, hr); // bloco vazio: a linha entra antes dele e o cursor fica nele
					s.setCursorIn(n, true);
					return;
				} else {
					dom.after(n, hr);
				}
				var next = hr.nextElementSibling;
				if (!next || !dom.isTag(next, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])) {
					next = H.emptyBlock(editor);
					dom.after(hr, next);
				}
				s.setCursorIn(next, true);
			}
		});
	});
})(window.DText);
