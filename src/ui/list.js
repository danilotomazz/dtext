/**
 * DText.ui.List — lista de opções (dropdown/menu) com rótulo, ícone e prévia, navegável pelo teclado.
 *
 *   var list = new DText.ui.List(editor, {
 *       items: [
 *           { value: 'h1', label: 'Heading 1', tag: 'h1' },     // tag: prévia (rótulo dentro de <h1>)
 *           { value: 'x', label: 'Outro', icon: 'bold', hint: 'Ctrl+B', disabled: false },
 *           '|',                                                  // separador
 *           { value: 'y', html: '<span style="color:red">Vermelho</span>' }
 *       ],
 *       value: 'h1',                 // marcado como selecionado
 *       role: 'listbox' | 'menu',
 *       onSelect: function (item, list) {}
 *   });
 *   popup.open(botao, list.el);  list.focus();
 *
 * Teclas: ↑ ↓ Home End navegam; Enter/Espaço escolhem; Esc fecha (via popup).
 * Os rótulos passam por editor.i18n.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	/** Normaliza itens: array, objeto {valor: rótulo} ou função(editor) */
	function normalize(editor, items) {
		if (typeof items === 'function') {
			items = items(editor);
		}
		if (items && !Array.isArray(items)) {
			items = Object.keys(items).map(function (k) {
				return { value: k, label: items[k] };
			});
		}
		return (items || []).map(function (it) {
			if (it === '|' || it === '-') {
				return '|';
			}
			return typeof it === 'object' ? it : { value: it, label: String(it) };
		});
	}

	class List {
		constructor(editor, opts) {
			this.editor = editor;
			this.o = opts = opts || {};
			this.items = normalize(editor, opts.items);
			this.value = opts.value;
			var doc = editor.doc;
			var role = opts.role || 'listbox';
			var itemRole = role === 'menu' ? 'menuitem' : 'option';
			var self = this;

			this.el = dom.create('div', { class: ['dt-list', 'dt-list-' + role, opts.className].filter(Boolean).join(' '), role: role, tabindex: '-1' }, null, doc);
			this.nodes = [];

			this.items.forEach(function (it) {
				if (it === '|') {
					self.el.appendChild(dom.create('div', { class: 'dt-list-sep', role: 'separator' }, null, doc));
					return;
				}
				var label = it.label !== undefined ? editor.i18n(String(it.label)) : String(it.value);
				var node = dom.create('div', {
					class: 'dt-list-item' + (it.className ? ' ' + it.className : ''),
					role: itemRole,
					tabindex: '-1',
					title: it.title ? editor.i18n(it.title) : null,
					'aria-disabled': it.disabled ? 'true' : null
				}, null, doc);
				if (it.icon) {
					node.appendChild(DText.icons.element(it.icon, doc));
				}
				var body;
				if (it.html) {
					body = dom.create('span', { class: 'dt-list-label' }, null, doc);
					body.innerHTML = it.html;
				} else if (it.tag) {
					body = dom.create('span', { class: 'dt-list-label dt-list-preview' }, dom.create(it.tag, null, label, doc), doc);
				} else {
					body = dom.create('span', { class: 'dt-list-label' }, label, doc);
				}
				node.appendChild(body);
				if (it.hint) {
					node.appendChild(dom.create('span', { class: 'dt-list-hint' }, it.hint, doc));
				}
				node._dtItem = it;
				self.nodes.push(node);
				self.el.appendChild(node);
			});

			this.el.addEventListener('mousedown', function (e) {
				e.preventDefault(); // mantém a seleção do editor
			});
			this.el.addEventListener('click', function (e) {
				var node = e.target.closest('.dt-list-item');
				if (node && self.el.contains(node)) {
					self.choose(node);
				}
			});
			this.el.addEventListener('mousemove', function (e) {
				var node = e.target.closest('.dt-list-item');
				if (node && node !== self._hover) {
					self.highlight(self.nodes.indexOf(node), false);
				}
			});
			this.el.addEventListener('keydown', function (e) {
				self._onKey(e);
			});

			this.setValue(this.value);
		}

		/** Marca o item com o valor dado como selecionado */
		setValue(value) {
			this.value = value;
			this.nodes.forEach(function (n) {
				var sel = value !== undefined && value !== null && String(n._dtItem.value) === String(value);
				n.classList.toggle('dt-selected', sel);
				if (n.getAttribute('role') === 'option') {
					n.setAttribute('aria-selected', sel ? 'true' : 'false');
				}
			});
		}

		/** Destaca o item de índice i (e foca, se focus !== false) */
		highlight(i, focus) {
			var n = this.nodes[i];
			if (this._hover) {
				this._hover.classList.remove('dt-hover');
			}
			this._hover = n || null;
			if (n) {
				n.classList.add('dt-hover');
				if (focus !== false) {
					n.focus({ preventScroll: true });
					n.scrollIntoView({ block: 'nearest' });
				}
			}
		}

		/** Foca a lista (no item selecionado ou no primeiro habilitado) */
		focus() {
			var i = this.nodes.findIndex(function (n) {
				return n.classList.contains('dt-selected');
			});
			this.highlight(i === -1 ? this._next(-1, 1) : i);
		}

		_next(from, dir) {
			var n = this.nodes.length;
			for (var k = 1; k <= n; k++) {
				var i = (from + dir * k + n * 2) % n;
				if (!this.nodes[i]._dtItem.disabled) {
					return i;
				}
			}
			return -1;
		}

		_onKey(e) {
			var cur = this.nodes.indexOf(this._hover);
			switch (e.key) {
				case 'ArrowDown':
					this.highlight(this._next(cur, 1));
					break;
				case 'ArrowUp':
					this.highlight(this._next(cur === -1 ? 0 : cur, -1));
					break;
				case 'Home':
					this.highlight(this._next(-1, 1));
					break;
				case 'End':
					this.highlight(this._next(0, -1));
					break;
				case 'Enter':
				case ' ':
					if (this._hover) {
						this.choose(this._hover);
					}
					break;
				default:
					return;
			}
			e.preventDefault();
			e.stopPropagation();
		}

		choose(node) {
			var it = node._dtItem;
			if (!it || it.disabled) {
				return;
			}
			this.setValue(it.value);
			this.o.onSelect && this.o.onSelect(it, this);
		}
	}

	List.normalize = normalize;
	DText.ui.List = List;
})(window.DText);
