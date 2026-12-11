/**
 * Plugin "lineheight": altura da linha dos blocos selecionados (style="line-height").
 *
 *   editor.execCommand('lineheight', '1.5');   // '' ou null remove
 *
 * Opção: lineHeights (lista de valores).
 */
(function (DText) {
	'use strict';

	DText.config.define({
		lineHeights: ['1', '1.15', '1.5', '2', '2.5', '3']
	});

	DText.plugins.add('lineheight', function (editor) {
		editor.registerCommand('lineheight', {
			exec: function (cmd, value) {
				if (!value || value === 'normal') {
					editor.s.getSelectedBlocks(false).forEach(function (b) {
						if (b !== editor.area) {
							b.style.lineHeight = '';
							DText.Style.cleanAttrs(b);
						}
					});
					return;
				}
				editor.s.commitStyle({ style: { lineHeight: String(value) }, block: true }, { mode: 'apply' });
			},
			isActive: function (cmd, value) {
				var b = editor.s.currentBlock();
				var cur = b ? b.style.lineHeight : '';
				return value === undefined ? !!cur : cur === String(value || '');
			}
		});
	});

	DText.config.control('lineheight', {
		icon: 'lineheight',
		list: function (editor) {
			return [{ value: '', label: 'Default' }, '|'].concat((editor.o.lineHeights || []).map(function (v) {
				return { value: String(v), label: String(v) };
			}));
		}
	});
})(window.DText);
