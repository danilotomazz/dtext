/**
 * DText.ui.Toolbar — barra de ferramentas (editor.toolbar), desenhada em editor.toolbarContainer.
 *
 * Opções:
 *   buttons: ['bold', 'italic', '|', 'paragraph', '\n', {group: 'listas', buttons: ['ul', 'ol']}, {name: 'meu', icon: 'x', exec: fn}]
 *     '|' separador · '\n' nova linha · grupos {group, buttons} · objetos inline (mesclados com controls[name])
 *   buttonsMD / buttonsSM / buttonsXS: listas usadas quando o editor é mais estreito que sizeLG / sizeMD / sizeSM
 *   removeButtons: ['italic', 'nomeDoGrupo']   extraButtons: [...] (acrescentados ao fim)
 *   buttonsTouch: ordem dos botões no modo de toque (opção touchMode); o que não couber vai para o painel "…"
 *   touchGroups: [{label, buttons}] — grupos do painel "…" no modo de toque
 *   toolbarAdaptive: true — o que não couber vai para o botão "…"
 *
 * Definições (DText.config.control(nome, def) ou opção controls):
 *   { icon, text, tooltip, command, value,
 *     exec(editor, def, {button, value, toolbar}),       // em vez de execCommand(command, value)
 *     list: [...] | {valor: rótulo} | fn(editor),       // dropdown (DText.ui.List); itens podem ter command/exec próprios
 *     popup(editor, def, {close, button, toolbar, popup}) -> Node,   // dropdown com conteúdo livre
 *     split: true,                                       // botão dividido (clique executa, seta abre list/popup)
 *     showValue: true,                                   // mostra no botão o rótulo do item ativo da lista
 *     isActive(editor, def, button), isDisabled(editor, def, button), isHidden(editor, def),
 *     update(editor, def, button) }
 * Um botão cujo `command` não está registrado no editor fica oculto automaticamente.
 *
 * API: editor.toolbar.build() · .update() · .layout() · .getButton(nome) · .items · .hiddenItems
 */
(function (DText) {
	'use strict';

	var u = DText.utils;
	var dom = DText.dom;
	var ui = DText.ui;

	DText.config.define({
		/** Larguras (px do editor) que escolhem buttons / buttonsMD / buttonsSM / buttonsXS */
		sizeLG: 900,
		sizeMD: 700,
		sizeSM: 400,
		/** Esconde no botão "…" o que não couber numa linha */
		toolbarAdaptive: true,
		buttonsMD: null,
		buttonsSM: null,
		buttonsXS: null,
		buttonsTouch: null,
		touchGroups: []
	});

	/** Comandos que se costuma repetir: no modo de toque não fecham o painel */
	var REPEAT = ['undo', 'redo', 'fontsizedown', 'fontsizeup', 'indent', 'outdent'];

	var NEWLINE = { newline: true };

	class Toolbar {
		constructor(editor) {
			this.editor = editor;
			this.container = editor.toolbarContainer;
			this.items = [];
			this.extraItems = [];
			this.hiddenItems = [];
			this.rows = [];

			this.el = dom.create('div', {
				class: 'dt-toolbar',
				role: 'toolbar',
				'aria-label': editor.i18n('Toolbar')
			}, null, editor.doc);
			this.container.appendChild(this.el);

			this.popup = new ui.Popup(editor);
			this.dotsPopup = new ui.Popup(editor);

			var self = this;
			this.update = this.update.bind(this);
			this._throttled = u.throttle(this.update, 100);
			editor.events.on('changeSelection.dttoolbar afterCommand.dttoolbar change.dttoolbar focus.dttoolbar afterSetValue.dttoolbar readonly.dttoolbar disabled.dttoolbar', this._throttled);
			this._rebuildLater = u.debounce(function () {
				if (!editor.isDestroyed) {
					self.build();
				}
			}, 0);
			editor.events.on('registerCommand.dttoolbar', function () {
				if (editor.isReady) {
					self._rebuildLater();
				}
			});

			this._width = 0;
			if (editor.win.ResizeObserver) {
				this._ro = new editor.win.ResizeObserver(function () {
					self._onResize();
				});
				this._ro.observe(editor.container);
			}

			this.build();
		}

		/* ------------------------------------------------------------------ */
		/* Montagem                                                            */
		/* ------------------------------------------------------------------ */

		/** Lista de botões conforme a largura do editor */
		_listForWidth(w) {
			var o = this.editor.o;
			if (this.editor.isTouch && o.buttonsTouch) {
				return { key: 'TOUCH', list: o.buttonsTouch };
			}
			if (!w || w >= o.sizeLG) {
				return { key: 'LG', list: o.buttons };
			}
			if (w >= o.sizeMD) {
				return { key: 'MD', list: o.buttonsMD || o.buttons };
			}
			if (w >= o.sizeSM) {
				return { key: 'SM', list: o.buttonsSM || o.buttonsMD || o.buttons };
			}
			return { key: 'XS', list: o.buttonsXS || o.buttonsSM || o.buttonsMD || o.buttons };
		}

		/** Definição final de um controle (ou null se não disponível) */
		resolve(name, inline) {
			var editor = this.editor;
			name = String(name).trim().toLowerCase();
			var base = editor.o.controls[name];
			var def = u.extend({}, base || {}, inline || {});
			if (!base && !inline) {
				if (!editor.hasCommand(name)) {
					return null;
				}
				def = { command: name, icon: name, tooltip: name };
			}
			def.name = name;
			if (def.isHidden && def.isHidden(editor, def)) {
				return null;
			}
			if (def.command) {
				return editor.hasCommand(def.command) ? def : null;
			}
			return def.exec || def.popup || def.list ? def : null;
		}

		/** Transforma a opção buttons numa lista linear de {name, def} | '|' | NEWLINE */
		_flatten(list, out) {
			var remove = u.asArray(this.editor.o.removeButtons).map(function (n) {
				return String(n).toLowerCase();
			});
			var self = this;
			out = out || [];
			u.asArray(list).forEach(function (x) {
				if (x === '\n') {
					out.push(NEWLINE);
				} else if (x === '|' || x === '---') {
					out.push('|');
				} else if (x && typeof x === 'object' && x.buttons) {
					if (remove.indexOf(String(x.group || '').toLowerCase()) === -1) {
						out.push('|');
						self._flatten(x.buttons, out);
						out.push('|');
					}
				} else if (x) {
					var name = typeof x === 'string' ? x : x.name;
					if (!name || remove.indexOf(String(name).toLowerCase()) !== -1) {
						return;
					}
					var def = self.resolve(name, typeof x === 'object' ? x : null);
					if (def) {
						out.push({ name: def.name, def: def });
					}
				}
			});
			return out;
		}

		/** Separa em linhas e limpa separadores duplicados/nas pontas */
		_rows(flat) {
			var rows = [[]];
			flat.forEach(function (x) {
				if (x === NEWLINE) {
					rows.push([]);
					return;
				}
				var row = rows[rows.length - 1];
				if (x === '|' && (!row.length || row[row.length - 1] === '|')) {
					return;
				}
				row.push(x);
			});
			return rows.map(function (row) {
				while (row.length && row[row.length - 1] === '|') {
					row.pop();
				}
				return row;
			}).filter(function (row) {
				return row.length;
			});
		}

		/** (Re)cria todos os botões */
		build() {
			var editor = this.editor;
			var o = editor.o;
			this.popup.close(true);
			this.dotsPopup.close(true);
			this._destroyItems();

			var w = editor.container.offsetWidth;
			var chosen = this._listForWidth(w);
			this._listKey = chosen.key;
			this._width = w;

			var current = this._flatten(chosen.list);
			if (chosen.key === 'TOUCH') {
				// só entra o que a barra completa tem (respeita um CMS que reduziu a opção buttons)
				var full = this._flatten(o.buttons).map(function (x) {
					return x.name;
				});
				current = current.filter(function (x) {
					return x.name && full.indexOf(x.name) !== -1;
				});
			}
			this._flatten(o.extraButtons, current);
			var used = {};
			current.forEach(function (x) {
				if (x.name) {
					used[x.name] = true;
				}
			});

			var self = this;
			this.rows = this._rows(current).map(function (entries) {
				var rowEl = dom.create('div', { class: 'dt-toolbar-row' }, null, editor.doc);
				var row = { el: rowEl, items: [] };
				entries.forEach(function (x) {
					var item = x === '|' ? self._separator() : self._createItem(x.name, x.def);
					row.items.push(item);
					if (item.button) {
						self.items.push(item);
					}
				});
				self.el.appendChild(rowEl);
				return row;
			});

			// botões da lista completa que não estão na lista da largura atual: vão direto para o "…"
			if (chosen.list !== o.buttons) {
				this._flatten(o.buttons).forEach(function (x) {
					if (x.name && !used[x.name]) {
						used[x.name] = true;
						var item = self._createItem(x.name, x.def);
						self.extraItems.push(item);
						self.items.push(item);
					}
				});
			}

			this.dots = new ui.Button(editor, {
				name: 'dots',
				icon: 'dots',
				tooltip: 'More',
				dropdown: true,
				onArrow: function () {
					self.toggleOverflow();
				}
			});

			this.container.classList.toggle('dt-hidden', !this.rows.length && !this.extraItems.length);
			this.layout();
			this.update();
			editor.events.fire('afterToolbarBuild', this);
		}

		_separator() {
			return { type: 'separator', el: dom.create('span', { class: 'dt-separator', role: 'separator' }, null, this.editor.doc) };
		}

		_createItem(name, def) {
			var self = this;
			var dropdown = !!(def.list || def.popup);
			var item = { type: 'button', name: name, def: def, value: undefined };
			item.button = new ui.Button(this.editor, {
				name: name,
				icon: def.icon === undefined ? name : def.icon,
				text: def.text,
				tooltip: def.tooltip || name,
				dropdown: dropdown,
				split: dropdown && !!def.split && !this.editor.isTouch, // no toque, o botão inteiro abre as opções
				className: def.showValue ? 'dt-btn-value' : '',
				onClick: function () {
					self.exec(item);
				},
				onArrow: function (e) {
					self.openDropdown(item, e);
				}
			});
			item.el = item.button.el;
			return item;
		}

		/* ------------------------------------------------------------------ */
		/* Ações                                                               */
		/* ------------------------------------------------------------------ */

		/** Executa o controle (clique principal) */
		exec(item, value, listItem) {
			var editor = this.editor;
			var def = item.def;
			if (item.button.isDisabled) {
				return;
			}
			if (editor.isTouch && this.dotsPopup.isOpen && REPEAT.indexOf(item.name) === -1) {
				this.dotsPopup.close(); // mostra o resultado no texto
			}
			if (value === undefined) {
				value = item.lastValue !== undefined ? item.lastValue : def.value;
			}
			if (listItem && listItem.exec) {
				listItem.exec(editor, listItem, { button: item.button, toolbar: this });
			} else if (listItem && listItem.command) {
				editor.execCommand(listItem.command, listItem.value);
			} else if (def.exec) {
				def.exec(editor, def, { button: item.button, value: value, toolbar: this });
			} else if (def.command) {
				editor.execCommand(def.command, value);
			}
			this.update();
		}

		/** Abre (ou fecha, se já aberto) a lista/popup de um controle */
		openDropdown(item, event) {
			var self = this;
			var editor = this.editor;
			var def = item.def;
			var popup = this.popup;

			if (popup.isOpen && this._openItem === item) {
				popup.close();
				return;
			}
			if (item.button.isDisabled) {
				return;
			}

			// no toque, tocar numa lista já ligada desliga (não há a seta separada)
			if (editor.isTouch && def.split && def.exec && Array.isArray(def.list) && item.button.isActive) {
				this.exec(item);
				return;
			}
			var target = item.button.anchor;
			if (editor.isTouch && this.dotsPopup.isOpen) {
				this.dotsPopup.close(true); // as opções ocupam o lugar do painel
				target = this.dots.el;
			}

			var list = null;
			var content;
			if (def.popup) {
				content = function (p) {
					return def.popup(editor, def, {
						close: function () {
							p.close();
						},
						button: item.button,
						toolbar: self,
						popup: p
					});
				};
			} else {
				list = new ui.List(editor, {
					items: def.list,
					value: this._currentValue(item),
					onSelect: function (it) {
						popup.close();
						item.lastValue = it.value;
						self.exec(item, it.value, it);
					}
				});
				content = list.el;
			}

			popup.open(target, content, {
				anchor: target,
				sheet: item.button.label || item.name,
				className: 'dt-popup-dropdown',
				parent: this.dotsPopup.isOpen && this.dotsPopup.contains(item.el) ? this.dotsPopup : null,
				onClose: function () {
					item.button.setExpanded(false);
					self._openItem = null;
				}
			});
			this._openItem = item;
			item.button.setExpanded(true);
			// aberto pelo teclado (Enter/Espaço): foca a lista
			if (list && event && event.detail === 0) {
				list.focus();
			}
		}

		/** Mostra/oculta o popup "…" com os botões que não couberam */
		toggleOverflow() {
			var self = this;
			if (this.dotsPopup.isOpen) {
				this.dotsPopup.close();
				return;
			}
			var actions = [];
			var box;
			if (this.editor.isTouch) {
				box = this._touchPanel(actions);
			} else {
				box = dom.create('div', { class: 'dt-toolbar-overflow', role: 'toolbar' }, null, this.editor.doc);
				this.hiddenItems.forEach(function (item) {
					box.appendChild(item.el);
				});
			}
			this.dotsPopup.open(this.dots.anchor, box, {
				anchor: this.dots.el,
				placement: 'bottom-end',
				className: 'dt-popup-overflow',
				sheet: this.editor.i18n('Tools'),
				sheetActions: actions,
				onClose: function () {
					self.dots.setExpanded(false);
					self.layout();
				}
			});
			this.dots.setExpanded(true);
		}

		/** Painel do modo de toque: botões com nome, em grupos; desfazer e refazer vão para o cabeçalho (actions) */
		_touchPanel(actions) {
			var editor = this.editor;
			var doc = editor.doc;
			var box = dom.create('div', { class: 'dt-sheet-tools' }, null, doc);
			var left = this.hiddenItems.filter(function (item) {
				if (item.name === 'undo' || item.name === 'redo') {
					actions.push(item.el);
					return false;
				}
				return true;
			});
			var add = function (label, items) {
				if (!items.length) {
					return;
				}
				label = editor.i18n(label);
				box.appendChild(dom.create('div', { class: 'dt-sheet-group' }, label, doc));
				box.appendChild(dom.create('div', { class: 'dt-sheet-grid', role: 'group', 'aria-label': label }, items.map(function (item) {
					return item.el;
				}), doc));
			};
			u.asArray(editor.o.touchGroups).forEach(function (g) {
				var items = [];
				g.buttons.forEach(function (name) {
					left = left.filter(function (item) {
						if (item.name === name) {
							items.push(item);
							return false;
						}
						return true;
					});
				});
				add(g.label, items);
			});
			add('More', left); // botões próprios do site
			return box;
		}

		/** Valor atual de um controle com lista (o item cujo comando está ativo) */
		_currentValue(item) {
			var editor = this.editor;
			var def = item.def;
			if (def.getValue) {
				return def.getValue(editor, def);
			}
			var cmd = def.command && editor._commands[def.command];
			if (!cmd || !cmd.isActive || !def.list) {
				return undefined;
			}
			var found;
			ui.List.normalize(editor, def.list).some(function (it) {
				if (it !== '|' && !it.command && cmd.isActive.call(editor, def.command, it.value)) {
					found = it;
					return true;
				}
				return false;
			});
			return found ? found.value : undefined;
		}

		/* ------------------------------------------------------------------ */
		/* Estados                                                             */
		/* ------------------------------------------------------------------ */

		/** Atualiza ativo/desativado/valor de todos os botões (chamado com throttle pelos eventos) */
		update() {
			var editor = this.editor;
			if (editor.isDestroyed) {
				return;
			}
			var locked = editor.isReadOnly || editor.isDisabled;
			var allow = editor.o.allowCommandsInReadOnly || [];
			var inside = editor.s && editor.s.isInsideEditor();
			var self = this;

			this.items.forEach(function (item) {
				var def = item.def;
				var b = item.button;
				try {
					var disabled = locked && allow.indexOf(def.command || item.name) === -1 && allow.indexOf(item.name) === -1;
					// modo código-fonte: só os botões que fazem sentido fora do texto formatado
					if (!disabled && editor.mode === 'source') {
						var srcAllow = editor.o.allowCommandsInSource || [];
						disabled = srcAllow.indexOf(def.command || item.name) === -1 && srcAllow.indexOf(item.name) === -1;
					}
					if (!disabled && def.isDisabled) {
						disabled = !!def.isDisabled(editor, def, b);
					}
					b.setDisabled(disabled);

					if (inside) {
						var active = false;
						if (def.isActive) {
							active = def.isActive(editor, def, b);
						} else if (def.command && (!def.list || (editor.isTouch && def.split))) {
							var cmd = editor._commands[def.command];
							active = !!(cmd && cmd.isActive && cmd.isActive.call(editor, def.command, def.value));
						}
						b.setActive(active);

						if (def.list && def.showValue) {
							var value = self._currentValue(item);
							var it = value === undefined ? null : ui.List.normalize(editor, def.list).filter(function (x) {
								return x !== '|' && String(x.value) === String(value);
							})[0];
							item.value = value;
							b.setText(it ? editor.i18n(String(it.label !== undefined ? it.label : it.value)) : editor.i18n(def.tooltip || item.name));
						}
					} else if (def.list && def.showValue && !b.textEl.textContent) {
						b.setText(editor.i18n(def.tooltip || item.name));
					}
					if (def.update) {
						def.update(editor, def, b);
					}
				} catch (e) {
					console.error('DText: erro ao atualizar o botão "' + item.name + '"', e);
				}
			});
		}

		/* ------------------------------------------------------------------ */
		/* Responsividade                                                      */
		/* ------------------------------------------------------------------ */

		_onResize() {
			var self = this;
			if (this._raf) {
				return;
			}
			this._raf = setTimeout(function () {
				self._raf = 0;
				if (self.editor.isDestroyed) {
					return;
				}
				var w = self.editor.container.offsetWidth;
				if (w === self._width) {
					return;
				}
				self._width = w;
				self.dotsPopup.close(true);
				if (self._listForWidth(w).key !== self._listKey) {
					self.build();
				} else {
					self.layout();
				}
			}, 30);
		}

		/** Distribui os botões nas linhas; o que não couber vai para o "…" */
		layout() {
			var adaptive = this.editor.o.toolbarAdaptive !== false;
			var dotsEl = this.dots.el;
			var hidden = [];
			this.el.classList.toggle('dt-toolbar-wrapping', !adaptive);
			dom.remove(dotsEl);

			this.rows.forEach(function (row) {
				row.el.innerHTML = '';
				row.items.forEach(function (item) {
					row.el.appendChild(item.el);
				});
			});

			var measurable = this.el.offsetWidth > 0;
			var overflows = function (rowEl) {
				return rowEl.scrollWidth > rowEl.clientWidth + 1;
			};
			var shrink = function (row, into) {
				var kids = row.el.childNodes;
				while (overflows(row.el) && kids.length > 1) {
					var last = dotsEl.parentNode === row.el ? kids[kids.length - 2] : kids[kids.length - 1];
					if (!last || last === dotsEl) {
						break;
					}
					row.el.removeChild(last);
					var item = row.items.filter(function (x) {
						return x.el === last;
					})[0];
					if (item && item.type === 'button') {
						into.unshift(item);
					}
				}
				// sem separador sobrando no fim
				var tail = dotsEl.parentNode === row.el ? dotsEl.previousSibling : row.el.lastChild;
				while (tail && tail.classList.contains('dt-separator')) {
					var prev = tail.previousSibling;
					row.el.removeChild(tail);
					tail = prev;
				}
			};

			if (adaptive && measurable) {
				this.rows.forEach(function (row) {
					if (overflows(row.el)) {
						var part = [];
						row.el.appendChild(dotsEl); // reserva o espaço do "…"
						shrink(row, part);
						dom.remove(dotsEl);
						hidden = hidden.concat(part);
					}
				});
			}

			hidden = hidden.concat(this.extraItems);
			if (hidden.length && this.rows.length) {
				var lastRow = this.rows[this.rows.length - 1];
				lastRow.el.appendChild(dotsEl);
				if (adaptive && measurable) {
					var more = [];
					shrink(lastRow, more);
					hidden = more.concat(hidden);
				}
			} else if (hidden.length) {
				var row = dom.create('div', { class: 'dt-toolbar-row' }, dotsEl, this.editor.doc);
				this.el.appendChild(row);
				this.rows.push({ el: row, items: [] });
			}
			this.hiddenItems = hidden;
		}

		/* ------------------------------------------------------------------ */

		/** Botão de um controle: editor.toolbar.getButton('bold') */
		getButton(name) {
			name = String(name).toLowerCase();
			var item = this.items.filter(function (x) {
				return x.name === name;
			})[0];
			return item ? item.button : null;
		}

		_destroyItems() {
			this.items.forEach(function (item) {
				item.button.destroy();
			});
			if (this.dots) {
				this.dots.destroy();
			}
			this.items = [];
			this.extraItems = [];
			this.hiddenItems = [];
			this.rows = [];
			this.el.innerHTML = '';
		}

		destroy() {
			this.editor.events.off('.dttoolbar');
			this._rebuildLater.cancel();
			if (this._ro) {
				this._ro.disconnect();
			}
			if (this._raf) {
				clearTimeout(this._raf);
			}
			this.popup.destroy();
			this.dotsPopup.destroy();
			this._destroyItems();
			dom.remove(this.el);
		}
	}

	ui.Toolbar = Toolbar;

	// Cria editor.toolbar depois dos plugins (os comandos já estão registrados)
	ui.hooks.afterPlugins.push(function (editor) {
		editor.toolbar = null;
		if (editor.o.toolbar) {
			editor.toolbar = new Toolbar(editor);
			editor.onDestroy(function () {
				editor.toolbar.destroy();
			});
		}
	});
})(window.DText);
