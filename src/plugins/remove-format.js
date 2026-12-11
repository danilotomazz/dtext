/**
 * Plugin "removeformat": editor.execCommand('removeformat') tira a formatação inline
 * (negrito, itálico, spans com estilo, font...) da seleção. Links são mantidos.
 */
(function (DText) {
	'use strict';

	DText.plugins.add('removeformat', function (editor) {
		editor.registerCommand('removeformat', function () {
			editor.s.removeFormat();
		});
	});
})(window.DText);
