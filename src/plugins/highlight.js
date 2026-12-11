/**
 * Plugin "highlight": marca-texto (<mark> com cor).
 *
 *   editor.execCommand('highlight');             // alterna <mark> com a última cor
 *   editor.execCommand('highlight', '#bbf7d0');  // aplica/troca a cor do <mark>
 *   editor.execCommand('highlight', null);       // remove
 *
 * O <mark> leva a cor inline (style="background-color"), então aparece igual no site.
 * Opção highlightColors: cores do seletor do marca-texto.
 */
(function (DText) {
	'use strict';

	var Picker = DText.ui.ColorPicker;

	DText.config.define({
		highlightColors: ['#fff59d', '#ffd8a8', '#ffc9c9', '#fcc2d7', '#d0bfff', '#a5d8ff', '#99e9f2', '#b2f2bb', '#d8f5a2', '#e9ecef']
	});

	DText.plugins.add('highlight', function (editor) {
		var last = (editor.o.highlightColors || [])[0] || '#fff59d';

		var remove = function () {
			editor.s.commitStyle({ element: 'mark' }, { mode: 'remove' });
		};
		var apply = function (color) {
			if (!editor.s.isCollapsed()) {
				remove(); // evita <mark> dentro de <mark> com outra cor
			} else {
				var m = editor.s.closest('mark');
				if (m) {
					m.style.backgroundColor = color; // cursor num <mark>: só troca a cor
					return;
				}
			}
			editor.s.commitStyle({ element: 'mark', style: { backgroundColor: color } }, { mode: 'apply' });
		};

		editor.registerCommand('highlight', {
			exec: function (cmd, value) {
				if (value === null || value === '') {
					remove();
					return;
				}
				if (value === undefined) {
					if (editor.s.isActive({ element: 'mark' })) {
						remove();
						return;
					}
					value = last;
				}
				last = Picker.normalize(value) || String(value);
				apply(last);
			},
			isActive: function () {
				return editor.s.isActive({ element: 'mark' });
			}
		});

		editor._highlightLast = function () {
			return last;
		};
	});

	DText.config.control('highlight', {
		split: true,
		popup: function (editor, def, ctx) {
			var m = editor.s.closest('mark');
			return new Picker(editor, {
				colors: editor.o.highlightColors,
				value: m ? m.style.backgroundColor : null,
				onChange: function (c) {
					ctx.close();
					editor.execCommand('highlight', c);
				}
			}).el;
		},
		update: function (editor, def, button) {
			button.el.style.setProperty('--dt-btn-color', editor._highlightLast ? editor._highlightLast() : '#fff59d');
			button.el.classList.add('dt-btn-colorbar');
		}
	});
})(window.DText);
