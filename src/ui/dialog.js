/**
 * DText.ui.Dialog — janela modal com título, corpo e botões de rodapé.
 *
 *   var d = editor.dialog({
 *       title: 'Inserir link',                  // traduzido por editor.i18n
 *       content: nó | 'html' | function (dialog) { return nó; },
 *       buttons: [
 *           { text: 'Cancel', value: false },
 *           { text: 'Ok', value: true, variant: 'primary', action: function (dialog) { return false; } }  // false: não fecha
 *       ],
 *       width: 420, closeOnEsc: true, closeOnOverlay: false, draggable: true,
 *       onClose: function (valor) {}
 *   });
 *   d.result.then(function (valor) {...});     // valor do botão clicado (Esc/fechar: undefined)
 *   d.close(valor);
 *
 * Arrastável pelo título, Esc fecha, foco preso dentro, Enter num campo de texto aciona o botão primário.
 * Ao fechar, o foco/seleção do editor voltam ao que eram.
 *
 * Atalhos (Promise):
 *   editor.alert('Salvo!').then(...)
 *   editor.confirm('Excluir?').then(function (sim) {...})        // true | false
 *   editor.prompt('Nome:', 'padrão').then(function (txt) {...})  // string | null
 *
 * Eventos do editor: dialogOpen(dialog), dialogClose(dialog, valor).
 */
(function (DText) {
	'use strict';

	var ui = DText.ui;
	var dom = DText.dom;
	var stack = [];

	class Dialog {
		constructor(editor, opts) {
			this.editor = editor;
			this.o = opts = DText.utils.extend({ closeOnEsc: true, closeOnOverlay: false, draggable: true, buttons: [] }, opts || {});
			this.isOpen = false;
			var self = this;
			this.result = new Promise(function (resolve) {
				self._resolve = resolve;
			});
			this._build();
		}

		_build() {
			var editor = this.editor;
			var doc = editor.doc;
			var o = this.o;
			var self = this;
			var titleId = DText.utils.uid('dt-dialog-title');

			this.overlay = ui.box(editor, 'dt-dialog-overlay');
			this.el = dom.create('div', {
				class: ['dt-dialog', o.className].filter(Boolean).join(' '),
				role: o.role || 'dialog',
				'aria-modal': 'true',
				'aria-labelledby': titleId,
				tabindex: '-1'
			}, null, doc);
			if (o.width) {
				this.el.style.width = DText.utils.cssSize(o.width);
			}

			this.header = dom.create('div', { class: 'dt-dialog-header' + (o.draggable ? ' dt-draggable' : '') }, [
				dom.create('div', { class: 'dt-dialog-title', id: titleId }, o.title ? editor.i18n(o.title) : '', doc)
			], doc);
			var closeBtn = dom.create('button', { type: 'button', class: 'dt-btn dt-dialog-close', 'aria-label': editor.i18n('Close'), title: editor.i18n('Close') },
				DText.icons.element('close', doc), doc);
			closeBtn.addEventListener('click', function () {
				self.close(undefined);
			});
			this.header.appendChild(closeBtn);

			this.body = dom.create('div', { class: 'dt-dialog-body' }, null, doc);
			this.footer = dom.create('div', { class: 'dt-dialog-footer' }, null, doc);

			this.el.appendChild(this.header);
			this.el.appendChild(this.body);
			this.el.appendChild(this.footer);
			this.overlay.appendChild(this.el);

			this.setContent(o.content);
			this.setButtons(o.buttons);

			this.overlay.addEventListener('mousedown', function (e) {
				if (e.target === self.overlay && o.closeOnOverlay) {
					self.close(undefined);
				}
			});
			this.el.addEventListener('keydown', function (e) {
				self._onKey(e);
			});
			if (o.draggable) {
				this._drag();
			}
		}

		setTitle(title) {
			this.header.firstChild.textContent = title ? this.editor.i18n(title) : '';
			return this;
		}

		setContent(content) {
			if (typeof content === 'function') {
				content = content(this);
			}
			this.body.innerHTML = '';
			if (typeof content === 'string') {
				this.body.innerHTML = content;
			} else if (content) {
				this.body.appendChild(content);
			}
			return this;
		}

		/** buttons: [{text, value, variant: 'primary'|'danger'|'default', action(dialog) -> false mantém aberto}] */
		setButtons(buttons) {
			var self = this;
			var editor = this.editor;
			this.footer.innerHTML = '';
			this.buttons = (buttons || []).map(function (b) {
				var el = dom.create('button', {
					type: 'button',
					class: 'dt-button' + (b.variant ? ' dt-button-' + b.variant : '')
				}, editor.i18n(b.text || 'Ok'), editor.doc);
				el.addEventListener('click', function () {
					if (b.action && b.action(self, b) === false) {
						return;
					}
					self.close(b.value);
				});
				self.footer.appendChild(el);
				b.el = el;
				return b;
			});
			this.footer.classList.toggle('dt-hidden', !this.buttons.length);
			return this;
		}

		open() {
			if (this.isOpen) {
				return this;
			}
			var editor = this.editor;
			this._range = editor.s && editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			this._focus = editor.doc.activeElement;
			editor.doc.body.appendChild(this.overlay);
			this.isOpen = true;
			stack.push(this);

			var first = this.body.querySelector('input,select,textarea') ||
				this.buttons.filter(function (b) {
					return b.variant === 'primary';
				}).map(function (b) {
					return b.el;
				})[0] || ui.focusables(this.el)[0] || this.el;
			first.focus();
			if (first.select && first.tagName === 'INPUT') {
				first.select();
			}
			editor.events.fire('dialogOpen', this);
			return this;
		}

		close(value) {
			if (!this.isOpen) {
				return;
			}
			var editor = this.editor;
			this.isOpen = false;
			var i = stack.indexOf(this);
			if (i !== -1) {
				stack.splice(i, 1);
			}
			dom.remove(this.overlay);

			var r = this._range;
			if (r && !editor.isDestroyed && r.startContainer.isConnected && dom.contains(editor.area, r.startContainer)) {
				editor.s.select(r);
			} else if (this._focus && this._focus.isConnected && this._focus.focus) {
				this._focus.focus();
			}
			this.o.onClose && this.o.onClose(value, this);
			editor.events.fire('dialogClose', this, value);
			this._resolve(value);
		}

		destroy() {
			this.close(undefined);
		}

		_onKey(e) {
			if (stack[stack.length - 1] !== this) {
				return;
			}
			if (e.key === 'Escape' && this.o.closeOnEsc) {
				e.preventDefault();
				e.stopPropagation();
				this.close(undefined);
			} else if (e.key === 'Tab') {
				// prende o foco dentro do diálogo
				var f = ui.focusables(this.el);
				if (!f.length) {
					e.preventDefault();
					return;
				}
				var active = this.editor.doc.activeElement;
				var idx = f.indexOf(active);
				if (e.shiftKey && (idx <= 0)) {
					e.preventDefault();
					f[f.length - 1].focus();
				} else if (!e.shiftKey && (idx === -1 || idx === f.length - 1)) {
					e.preventDefault();
					f[0].focus();
				}
			} else if (e.key === 'Enter' && e.target.tagName === 'INPUT' && /^(text|number|url|email|search|password|tel)$/.test(e.target.type)) {
				var primary = this.buttons.filter(function (b) {
					return b.variant === 'primary';
				})[0];
				if (primary) {
					e.preventDefault();
					primary.el.click();
				}
			}
		}

		_drag() {
			var self = this;
			var start = null;
			this.header.addEventListener('pointerdown', function (e) {
				if (e.button !== 0 || e.target.closest('button')) {
					return;
				}
				var r = self.el.getBoundingClientRect();
				start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
				self.header.setPointerCapture(e.pointerId);
				e.preventDefault();
			});
			this.header.addEventListener('pointermove', function (e) {
				if (!start) {
					return;
				}
				var win = self.editor.win;
				var w = self.el.offsetWidth;
				var left = Math.max(0, Math.min(start.left + e.clientX - start.x, win.innerWidth - w));
				var top = Math.max(0, Math.min(start.top + e.clientY - start.y, win.innerHeight - 40));
				self.el.style.position = 'fixed';
				self.el.style.margin = '0';
				self.el.style.left = left + 'px';
				self.el.style.top = top + 'px';
			});
			var end = function () {
				start = null;
			};
			this.header.addEventListener('pointerup', end);
			this.header.addEventListener('pointercancel', end);
		}
	}

	ui.Dialog = Dialog;

	/** Cria e abre um diálogo: editor.dialog({title, content, buttons}) */
	DText.Editor.prototype.dialog = function (opts) {
		var d = new Dialog(this, opts);
		var self = this;
		this.onDestroy(function () {
			if (d.isOpen) {
				d.close(undefined);
			}
		});
		if (!self.isDestroyed) {
			d.open();
		}
		return d;
	};

	function text(editor, msg) {
		var p = dom.create('div', { class: 'dt-dialog-message' }, null, editor.doc);
		if (dom.isNode(msg)) {
			p.appendChild(msg);
		} else {
			p.textContent = editor.i18n(String(msg));
		}
		return p;
	}

	DText.Editor.prototype.alert = function (msg, title) {
		return this.dialog({
			title: title || 'Message',
			role: 'alertdialog',
			content: text(this, msg),
			width: 380,
			buttons: [{ text: 'Ok', value: true, variant: 'primary' }]
		}).result.then(function () {
			return undefined;
		});
	};

	DText.Editor.prototype.confirm = function (msg, title) {
		return this.dialog({
			title: title || 'Confirm',
			role: 'alertdialog',
			content: text(this, msg),
			width: 380,
			buttons: [
				{ text: 'Cancel', value: false },
				{ text: 'Ok', value: true, variant: 'primary' }
			]
		}).result.then(function (v) {
			return v === true;
		});
	};

	DText.Editor.prototype.prompt = function (msg, defaultValue, title) {
		var editor = this;
		var wrap = dom.create('div', null, text(this, msg), this.doc);
		var input = dom.create('input', { type: 'text', class: 'dt-input', 'aria-label': editor.i18n(String(msg)) }, null, this.doc);
		input.value = defaultValue === undefined || defaultValue === null ? '' : String(defaultValue);
		wrap.appendChild(input);
		return this.dialog({
			title: title || 'Prompt',
			content: wrap,
			width: 400,
			buttons: [
				{ text: 'Cancel', value: null },
				{ text: 'Ok', value: true, variant: 'primary' }
			]
		}).result.then(function (v) {
			return v === true ? input.value : null;
		});
	};
})(window.DText);
