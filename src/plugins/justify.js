/**
 * Plugin "justify": alinhamento dos blocos selecionados (style="text-align").
 *
 *   editor.execCommand('justifyleft' | 'justifycenter' | 'justifyright' | 'justifyfull');
 *
 * "Esquerda" remove o text-align (volta ao padrão). O botão "align" mostra o ícone do alinhamento atual.
 */
(function (DText) {
	'use strict';

	var MAP = { justifyleft: 'left', justifycenter: 'center', justifyright: 'right', justifyfull: 'justify' };
	var ICON = { left: 'left', center: 'center', right: 'right', justify: 'justify' };

	/** Alinhamento efetivo do bloco atual */
	function current(editor) {
		var b = editor.s.currentBlock();
		if (!b) {
			return 'left';
		}
		var v = b.style.textAlign || editor.win.getComputedStyle(b).textAlign;
		if (v === 'start' || v === '' || v === '-webkit-auto') {
			v = 'left';
		}
		if (v === 'end') {
			v = 'right';
		}
		return ['left', 'center', 'right', 'justify'].indexOf(v) !== -1 ? v : 'left';
	}

	DText.plugins.add('justify', function (editor) {
		Object.keys(MAP).forEach(function (name) {
			var align = MAP[name];
			editor.registerCommand(name, {
				exec: function () {
					if (align === 'left') {
						editor.s.commitStyle({ style: { textAlign: 'left' } }, { mode: 'remove' });
						// blocos com text-align diferente de left também voltam ao padrão
						editor.s.getSelectedBlocks(false).forEach(function (b) {
							if (b !== editor.area && b.style.textAlign) {
								b.style.textAlign = '';
								DText.Style.cleanAttrs(b);
							}
						});
						return;
					}
					editor.s.commitStyle({ style: { textAlign: align } }, { mode: 'apply' });
				},
				isActive: function () {
					return editor.s.isInsideEditor() && current(editor) === align;
				}
			});
		});
	});

	DText.config.control('align', {
		update: function (editor, def, button) {
			if (editor.s.isInsideEditor()) {
				var a = current(editor);
				button.setIcon(ICON[a]);
				button.setActive(a !== 'left');
			}
		},
		isActive: function () {
			return false;
		}
	});

})(window.DText);
