/**
 * Plugin "inlinecode": código em linha.
 *
 *   editor.execCommand('inlinecode');   // alterna <code> na seleção
 */
(function (DText) {
	'use strict';

	DText.plugins.add('inlinecode', function (editor) {
		editor.registerCommand('inlinecode', {
			exec: function () {
				editor.s.commitStyle({ element: 'code' });
			},
			isActive: function () {
				return editor.s.isActive({ element: 'code' });
			}
		});
	});
})(window.DText);
