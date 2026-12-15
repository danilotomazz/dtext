/**
 * Plugin "inlinePopup": barra flutuante ao selecionar texto (fase 9).
 *
 * Ao selecionar um trecho com o mouse ou o teclado (Shift+setas), aparece logo acima uma barra pequena com
 * negrito, itálico, sublinhado, tachado, código, link e limpar formatação — sem precisar subir até a barra de ferramentas.
 * Some ao clicar fora, ao digitar ou com Esc. Não aparece em código-fonte, em tela de leitura nem em seleção de células.
 *
 * Opções:
 *   toolbarInline: true
 *   toolbarInlineButtons: ['bold', 'italic', 'underline', 'strikethrough', '|', 'link', 'code', '|', 'eraser']
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		toolbarInline: true,
		toolbarInlineButtons: ['bold', 'italic', 'underline', 'strikethrough', '|', 'link', 'code', '|', 'eraser']
	});

	DText.plugins.add('inlinePopup', function (editor) {
		if (!editor.o.toolbarInline) {
			return;
		}
		var doc = editor.doc;
		var popup = new DText.ui.Popup(editor);
		var buttons = [];
		var timer = 0;

		function build() {
			var bar = dom.create('div', { class: 'dt-inline-toolbar', role: 'toolbar' }, null, doc);
			buttons = [];
			editor.o.toolbarInlineButtons.forEach(function (name) {
				if (name === '|') {
					bar.appendChild(dom.create('span', { class: 'dt-inline-sep' }, null, doc));
					return;
				}
				var def = DText.defaults.controls[name];
				if (!def) {
					return;
				}
				var label = editor.i18n(def.tooltip || name);
				var b = dom.create('button', { type: 'button', class: 'dt-btn', title: label, 'aria-label': label },
					DText.icons.element(def.icon || name, doc), doc);
				// não deixa o clique tirar a seleção do texto
				b.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				b.addEventListener('click', function () {
					var cmd = def.command || name;
					if (cmd === 'link') {
						popup.close();
					}
					editor.execCommand(cmd, def.value);
					refresh();
				});
				buttons.push({ el: b, def: def, name: name });
				bar.appendChild(b);
			});
			return bar;
		}

		function refresh() {
			buttons.forEach(function (x) {
				var cmd = editor._commands[x.def.command || x.name];
				var on = !!(cmd && cmd.isActive && cmd.isActive.call(editor, x.def.command || x.name, x.def.value));
				x.el.classList.toggle('dt-active', on);
				x.el.setAttribute('aria-pressed', on ? 'true' : 'false');
			});
		}

		function usable() {
			if (editor.isReadOnly || editor.mode === 'source' || !editor.s.isInsideEditor() || editor.s.isCollapsed()) {
				return null;
			}
			if (editor.table && editor.table.selected().length > 1) {
				return null;
			}
			if (editor.popup.isOpen) {
				return null; // já há um popup de imagem/link/tabela
			}
			var r = editor.s.range;
			if (!r || !/\S/.test(r.toString())) {
				return null;
			}
			var n = r.commonAncestorContainer;
			n = n.nodeType === 1 ? n : n.parentNode;
			if (dom.closest(n, function (x) {
				return dom.isElement(x) && (x.getAttribute('contenteditable') === 'false' || dom.isTag(x, 'pre'));
			}, editor.area)) {
				return null;
			}
			return r;
		}

		function show() {
			var r = usable();
			if (!r) {
				if (popup.isOpen) {
					popup.close();
				}
				return;
			}
			if (!popup.isOpen) {
				popup.open(r.cloneRange(), build(), {
					placement: editor.isTouch ? 'bottom' : 'top', // no toque, o menu do próprio celular aparece em cima
					className: 'dt-popup-inline',
					restoreSelection: false,
					offset: editor.isTouch ? 28 : 8
				});
			} else {
				popup.target = r.cloneRange();
				popup.update && popup.update();
			}
			refresh();
		}

		function schedule(ms) {
			clearTimeout(timer);
			timer = setTimeout(show, ms);
		}

		editor.events.on('mouseup.dtinline', function () {
			schedule(10);
		});
		editor.events.on('keyup.dtinline', function (e) {
			if (e.shiftKey || e.key === 'Shift' || (e.key === 'a' && (e.ctrlKey || e.metaKey))) {
				schedule(250);
			}
		});
		editor.events.on('keydown.dtinline', function (e) {
			if (popup.isOpen && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.key !== 'Escape') {
				popup.close();
			}
		});
		editor.events.on('afterCommand.dtinline', function () {
			if (popup.isOpen) {
				refresh();
			}
		});
		editor.events.on('changeMode.dtinline blur.dtinline', function () {
			setTimeout(function () {
				if (popup.isOpen && !popup.contains(doc.activeElement)) {
					popup.close();
				}
			}, 0);
		});
		editor.events.on('popupOpen.dtinline', function (p) {
			if (p !== popup && popup.isOpen) {
				popup.close();
			}
		});

		return function () {
			clearTimeout(timer);
			editor.events.off('.dtinline');
			popup.close();
		};
	});
})(window.DText);
