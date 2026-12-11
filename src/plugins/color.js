/**
 * Plugin "color": cor do texto e cor de fundo (span com style inline).
 *
 *   editor.execCommand('forecolor', '#c0392b');   // null remove a cor
 *   editor.execCommand('backcolor', '#fff2cc');
 *   editor.execCommand('forecolor');              // repete a última cor usada
 *
 * Na toolbar os botões são divididos: o clique aplica a última cor, a seta abre o seletor de cor.
 */
(function (DText) {
	'use strict';

	var H = DText.helpers;
	var Picker = DText.ui.ColorPicker;

	var PROPS = { forecolor: 'color', backcolor: 'backgroundColor' };
	var DEFAULTS = { forecolor: '#c0392b', backcolor: '#fff2cc' };

	DText.plugins.add('color', function (editor) {
		editor._lastColor = editor._lastColor || {};

		Object.keys(PROPS).forEach(function (name) {
			var prop = PROPS[name];
			editor.registerCommand(name, {
				exec: function (cmd, value) {
					if (value === undefined) {
						value = editor._lastColor[name] || DEFAULTS[name];
					}
					var c = value ? Picker.normalize(value) || String(value) : null;
					if (!c) {
						H.removeStyleProp(editor, prop);
						return;
					}
					editor._lastColor[name] = c;
					var style = {};
					style[prop] = c;
					editor.s.commitStyle({ style: style }, { mode: 'apply' });
				},
				isActive: function (cmd, value) {
					var cur = H.inlineValue(editor, prop);
					return value ? Picker.normalize(cur) === Picker.normalize(value) : !!cur;
				}
			});
		});
	});

	/** Definição do botão com seletor de cor */
	function colorControl(name) {
		return {
			command: name,
			split: true,
			popup: function (editor, def, ctx) {
				var prop = PROPS[name];
				var picker = new Picker(editor, {
					value: H.inlineValue(editor, prop),
					onChange: function (c) {
						ctx.close(); // restaura a seleção
						editor.execCommand(name, c);
					}
				});
				return picker.el;
			},
			update: function (editor, def, button) {
				// faixa com a última cor embaixo do ícone
				var c = (editor._lastColor && editor._lastColor[name]) || DEFAULTS[name];
				button.el.style.setProperty('--dt-btn-color', c);
				button.el.classList.add('dt-btn-colorbar');
			}
		};
	}

	DText.config.control('forecolor', colorControl('forecolor'));
	DText.config.control('backcolor', colorControl('backcolor'));
})(window.DText);
