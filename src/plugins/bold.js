/**
 * Plugin "bold": comandos de formatação inline básicos e os atalhos Ctrl/Cmd+B/I/U.
 *
 *   editor.execCommand('bold');          // <strong>
 *   editor.execCommand('italic');        // <em>
 *   editor.execCommand('underline');     // <u>
 *   editor.execCommand('strikethrough'); // <s>
 *   editor.execCommand('subscript');     // <sub> (remove <sup>)
 *   editor.execCommand('superscript');   // <sup> (remove <sub>)
 *
 * As tags podem ser trocadas pela opção `formatTags` (ex.: { bold: 'b' }).
 * O plugin completo de atalhos (configuráveis) vem na fase 5.
 */
(function (DText) {
	'use strict';

	DText.config.define({
		/** Tag usada por cada comando de formatação inline */
		formatTags: {
			bold: 'strong',
			italic: 'em',
			underline: 'u',
			strikethrough: 's',
			subscript: 'sub',
			superscript: 'sup'
		}
	});

	var OPPOSITE = { subscript: 'superscript', superscript: 'subscript' };
	var KEYS = { b: 'bold', i: 'italic', u: 'underline' };

	DText.plugins.add('bold', function (editor) {
		var tags = DText.utils.extend({}, DText.defaults.formatTags, editor.o.formatTags || {});

		Object.keys(tags).forEach(function (name) {
			editor.registerCommand(name, {
				exec: function () {
					var style = { element: tags[name] };
					var other = OPPOSITE[name];
					if (other && !editor.s.isActive(style)) {
						editor.s.commitStyle({ element: tags[other] }, { mode: 'remove' });
					}
					editor.s.commitStyle(style);
				},
				isActive: function () {
					return editor.s.isActive({ element: tags[name] });
				}
			});
		});

		editor.events.on('keydown.dtbold', function (e) {
			if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) {
				return;
			}
			var cmd = KEYS[String(e.key).toLowerCase()];
			if (cmd) {
				editor.execCommand(cmd);
				return false;
			}
		});

		return function () {
			editor.events.off('.dtbold');
		};
	});
})(window.DText);
