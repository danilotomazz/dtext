/**
 * Plugin "formatblock": troca a tag dos blocos selecionados.
 *
 *   editor.execCommand('formatblock', 'h2');  // alterna h2 <-> p
 *   editor.execCommand('formatblock', 'p');
 *   editor.execCommand('formatblock', 'blockquote' | 'pre' | 'h1'...'h6');
 */
(function (DText) {
	'use strict';

	DText.plugins.add('formatblock', function (editor) {
		editor.registerCommand('formatblock', {
			exec: function (cmd, value) {
				var tag = String(value || 'p').replace(/[<>]/g, '').toLowerCase();
				editor.s.commitStyle({ element: tag, block: true });
			},
			isActive: function (cmd, value) {
				return editor.s.isActive({ element: String(value || 'p').toLowerCase(), block: true });
			}
		});
	});
})(window.DText);
