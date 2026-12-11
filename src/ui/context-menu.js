/**
 * editor.contextMenu — menu de contexto genérico (uso real nas fases 8 e 9).
 *
 *   editor.contextMenu.show(e.clientX, e.clientY, [
 *       { text: 'Copy', icon: 'copy', hint: 'Ctrl+C', exec: function (editor) {...} },
 *       '|',
 *       { text: 'Delete', disabled: true, exec: fn }
 *   ]);
 *   editor.contextMenu.close();
 *
 * Teclas ↑ ↓ Enter Esc. Os textos passam por editor.i18n.
 */
(function (DText) {
	'use strict';

	var ui = DText.ui;

	class ContextMenu {
		constructor(editor) {
			this.editor = editor;
			this.popup = new ui.Popup(editor);
		}

		get isOpen() {
			return this.popup.isOpen;
		}

		show(x, y, items) {
			var editor = this.editor;
			var self = this;
			var list = new ui.List(editor, {
				role: 'menu',
				items: (items || []).map(function (it) {
					return it === '|' ? '|' : DText.utils.extend({ value: it.text, label: it.text }, it);
				}),
				onSelect: function (it) {
					self.close();
					if (it.exec) {
						it.exec(editor, it);
					}
				}
			});
			this.popup.open({ x: x, y: y }, list.el, { className: 'dt-context-menu', role: 'presentation', placement: 'bottom-start', offset: 0 });
			list.focus();
			return this;
		}

		close() {
			this.popup.close();
		}

		destroy() {
			this.popup.destroy();
		}
	}

	ui.ContextMenu = ContextMenu;
	ui.lazy('contextMenu', function (editor) {
		return new ContextMenu(editor);
	});
})(window.DText);
