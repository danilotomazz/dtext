/**
 * DText.ui.Popup — caixa flutuante ancorada num botão, num elemento do conteúdo, num Range ou num ponto.
 *
 *   editor.popup.open(imgDoConteudo, conteudo, { placement: 'bottom-start' });
 *   editor.popup.open({x: 100, y: 200}, '<b>html</b>');
 *   editor.popup.open(botao, function (popup) { return nó; });
 *   editor.popup.close();
 *   editor.popup.isOpen
 *   editor.popup.restoreSelection()   // volta a seleção do editor salva na abertura
 *
 * Opções de open(): placement, className, offset, onClose(popup), anchor (elemento que não conta como
 * "clique fora", ex.: o botão que abriu), parent (outro Popup — cliques nele não fecham este),
 * sheet: 'Título' (no modo de toque, abre como painel na parte de baixo da tela), sheetActions: [nós do cabeçalho],
 * restoreSelection (padrão true: ao fechar, a seleção salva volta), focus (foca o 1º campo).
 *
 * Fecha com Esc, clique fora, quando o alvo some do documento ou o editor é destruído.
 * Acompanha a rolagem/redimensionamento e nunca sai da janela.
 * editor.popup é uma instância única (abrir outro conteúdo fecha o anterior); para popups
 * independentes use new DText.ui.Popup(editor).
 *
 * Eventos do editor: popupOpen(popup), popupClose(popup).
 */
(function (DText) {
	'use strict';

	var ui = DText.ui;
	var dom = DText.dom;

	class Popup {
		constructor(editor, opts) {
			this.editor = editor;
			this.defaults = opts || {};
			this.isOpen = false;
			this.el = null;
			this.target = null;
			this.children = [];
			this._off = [];
		}

		/**
		 * @param {Element|Range|DOMRect|{x,y}} target
		 * @param {Node|string|function(Popup):Node} content
		 * @param {object} [opts]
		 */
		open(target, content, opts) {
			var editor = this.editor;
			if (this.isOpen) {
				this.close(true);
			}
			opts = this.opts = DText.utils.extend({ placement: 'bottom-start', restoreSelection: true }, this.defaults, opts || {});
			this.target = target;

			// guarda a seleção do editor (como Range, sem mexer no DOM)
			this._range = editor.s && editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;

			var el = this.el = ui.box(editor, ['dt-popup', opts.className].filter(Boolean).join(' '));
			el.setAttribute('role', opts.role || 'dialog');
			this.isSheet = !!(opts.sheet && editor.isTouch);
			if (this.isSheet) {
				el.classList.add('dt-sheet');
				el.appendChild(this._sheetHeader());
			}
			this.body = dom.create('div', { class: 'dt-popup-content' }, null, editor.doc);
			el.appendChild(this.body);
			this.setContent(content);
			editor.doc.body.appendChild(el);

			if (opts.parent) {
				this.parent = opts.parent;
				opts.parent.children.push(this);
			}

			var self = this;
			var doc = editor.doc;
			var win = editor.win;
			var listen = function (t, ev, fn, cap) {
				t.addEventListener(ev, fn, cap);
				self._off.push(function () {
					t.removeEventListener(ev, fn, cap);
				});
			};

			// mantém a seleção do editor ao clicar em áreas não editáveis do popup
			listen(el, 'mousedown', function (e) {
				if (!ui.isField(e.target)) {
					e.preventDefault();
				}
			});
			listen(doc, 'mousedown', function (e) {
				if (!self.contains(e.target) && !(opts.anchor && dom.contains(opts.anchor, e.target))) {
					self.close();
				}
			}, true);
			listen(doc, 'keydown', function (e) {
				if (e.key === 'Escape' && self.isOpen && !self.children.some(function (c) {
					return c.isOpen;
				})) {
					e.preventDefault();
					e.stopPropagation();
					self.close();
				}
			}, true);
			this._reposition = function () {
				self.update();
			};
			listen(win, 'scroll', this._reposition, true);
			listen(win, 'resize', this._reposition);
			if (editor.isTouch && win.visualViewport) {
				listen(win.visualViewport, 'resize', this._reposition); // teclado abriu ou fechou
				listen(win.visualViewport, 'scroll', this._reposition);
			}

			this.isOpen = true;
			this.update();
			if (opts.focus) {
				var f = ui.focusables(el)[0];
				if (f) {
					f.focus();
				}
			}
			editor.events.fire('popupOpen', this);
			return this;
		}

		/** Troca o conteúdo (Node, HTML ou função que devolve Node) */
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
			if (this.isOpen) {
				this.update();
			}
			return this;
		}

		/** Reposiciona junto ao alvo (fecha se o alvo saiu do documento) */
		update() {
			if (!this.isOpen) {
				return;
			}
			var t = this.target;
			if (t && t.nodeType === 1 && !t.isConnected) {
				this.close();
				return;
			}
			if (this.isSheet) {
				this._placeSheet();
				return;
			}
			ui.place(this.el, t, this.opts);
		}

		/** Cabeçalho do painel: título, ações e fechar */
		_sheetHeader() {
			var self = this;
			var editor = this.editor;
			var label = editor.i18n('Close');
			var close = dom.create('button', { type: 'button', class: 'dt-btn dt-sheet-close', title: label, 'aria-label': label },
				DText.icons.element('close', editor.doc), editor.doc);
			close.addEventListener('click', function () {
				self.close();
			});
			this.el.setAttribute('aria-label', this.opts.sheet);
			return dom.create('div', { class: 'dt-sheet-header' },
				[dom.create('div', { class: 'dt-sheet-title' }, this.opts.sheet, editor.doc)].concat(this.opts.sheetActions || [], close), editor.doc);
		}

		/** Painel encostado na base da área visível (acima do teclado, se estiver aberto) */
		_placeSheet() {
			var win = this.editor.win;
			var vv = win.visualViewport;
			var height = vv ? vv.height : win.innerHeight;
			var bottom = vv ? win.innerHeight - vv.offsetTop - vv.height : 0;
			this.el.style.bottom = Math.max(0, Math.round(bottom)) + 'px';
			this.el.style.maxHeight = Math.round(height * 0.75) + 'px';
		}

		/** Clique dentro deste popup ou de um popup filho aberto */
		contains(node) {
			if (this.el && dom.contains(this.el, node)) {
				return true;
			}
			return this.children.some(function (c) {
				return c.isOpen && c.contains(node);
			});
		}

		/** Restaura a seleção do editor salva na abertura */
		restoreSelection() {
			var r = this._range;
			var editor = this.editor;
			if (r && !editor.isDestroyed && dom.contains(editor.area, r.startContainer) && r.startContainer.isConnected) {
				editor.s.select(r);
				return true;
			}
			return false;
		}

		/**
		 * Fecha o popup.
		 * @param {boolean} [silent] não restaura a seleção (uso interno ao reabrir)
		 */
		close(silent) {
			if (!this.isOpen) {
				return;
			}
			this.isOpen = false;
			this.children.slice().forEach(function (c) {
				c.close(true);
			});
			this._off.forEach(function (fn) {
				fn();
			});
			this._off = [];
			if (this.parent) {
				var list = this.parent.children;
				var i = list.indexOf(this);
				if (i !== -1) {
					list.splice(i, 1);
				}
				this.parent = null;
			}
			var focusInside = this.el && dom.contains(this.el, this.editor.doc.activeElement);
			dom.remove(this.el);
			if (!silent && this.opts.restoreSelection && (focusInside || this.editor.isFocused)) {
				this.restoreSelection();
			}
			var onClose = this.opts.onClose;
			this.el = null;
			this.target = null;
			onClose && onClose(this);
			this.editor.events.fire('popupClose', this);
		}

		destroy() {
			this.close(true);
		}
	}

	ui.Popup = Popup;

	/** editor.popup — popup único do editor (para conteúdo ancorado: imagens, links, aspas...) */
	ui.lazy('popup', function (editor) {
		return new Popup(editor);
	});
})(window.DText);
