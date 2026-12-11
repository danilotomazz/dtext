/**
 * Plugin "selectall": editor.execCommand('selectall') seleciona todo o conteúdo.
 */
(function (DText) {
	'use strict';

	DText.plugins.add('selectall', function (editor) {
		editor.registerCommand('selectall', function () {
			editor.s.selectAll();
		});
	});
})(window.DText);
