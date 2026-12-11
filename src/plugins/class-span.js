/**
 * Plugin "classspan": aplica uma classe CSS do site ao trecho selecionado (<span class="...">).
 *
 *   editor.execCommand('applyclass', 'destaque');   // alterna
 *   editor.execCommand('applyclass', '');           // remove as classes da lista
 *
 * Opção classSpan: lista de classes (array de nomes ou { classe: 'rótulo' }). Botão: 'classspan'.
 */
(function (DText) {
	'use strict';

	DText.config.define({
		classSpan: {
			'dt-text-lead': 'Lead',
			'dt-text-small': 'Small',
			'dt-text-muted': 'Muted'
		}
	});

	function classes(editor) {
		var c = editor.o.classSpan || {};
		if (Array.isArray(c)) {
			var o = {};
			c.forEach(function (n) {
				o[n] = n;
			});
			return o;
		}
		return c;
	}

	DText.plugins.add('classspan', function (editor) {
		editor.registerCommand('applyclass', {
			exec: function (cmd, value) {
				var list = Object.keys(classes(editor));
				if (!value) {
					list.forEach(function (c) {
						editor.s.commitStyle({ className: c }, { mode: 'remove' });
					});
					return;
				}
				var active = editor.s.isActive({ className: value });
				// classes da lista são exclusivas entre si
				list.forEach(function (c) {
					if (c !== value) {
						editor.s.commitStyle({ className: c }, { mode: 'remove' });
					}
				});
				editor.s.commitStyle({ className: value }, { mode: active ? 'remove' : 'apply' });
			},
			isActive: function (cmd, value) {
				if (value) {
					return editor.s.isActive({ className: value });
				}
				return Object.keys(classes(editor)).some(function (c) {
					return editor.s.isActive({ className: c });
				});
			}
		});
	});

	DText.config.control('classspan', {
		command: 'applyclass',
		icon: 'paragraph',
		tooltip: 'Insert class',
		text: 'CSS',
		list: function (editor) {
			var c = classes(editor);
			return [{ value: '', label: 'Default' }, '|'].concat(Object.keys(c).map(function (k) {
				return { value: k, label: c[k], hint: '.' + k };
			}));
		}
	});
})(window.DText);
