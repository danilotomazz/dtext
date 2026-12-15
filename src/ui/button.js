/**
 * DText.ui.Button — botão com ícone SVG, tooltip traduzido e estados.
 *
 *   var b = new DText.ui.Button(editor, {
 *       name: 'bold', icon: 'bold', tooltip: 'Bold',     // tooltip passa por editor.i18n
 *       text: '',                                         // texto ao lado do ícone (opcional)
 *       dropdown: false,   // true: o botão inteiro abre uma lista (mostra a seta)
 *       split: false,      // true: botão dividido — clique principal executa, a seta abre a lista
 *       onClick: function (event, button) {},
 *       onArrow: function (event, button) {}             // seta (split) ou botão inteiro (dropdown)
 *   });
 *   b.el                 // span.dt-btn-wrap (inserir na página)
 *   b.setActive(true)    // aria-pressed
 *   b.setDisabled(true)  // aria-disabled
 *   b.setText('Título 1')
 *
 * O mousedown é cancelado para o editor não perder a seleção.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	class Button {
		constructor(editor, opts) {
			this.editor = editor;
			this.o = opts = opts || {};
			this.name = opts.name || '';
			this.isActive = false;
			this.isDisabled = false;

			var doc = editor.doc;
			var tooltip = opts.tooltip ? editor.i18n(opts.tooltip) : '';

			this.el = dom.create('span', {
				class: ['dt-btn-wrap', this.name ? 'dt-btn-wrap-' + this.name : '', opts.split ? 'dt-btn-split' : '', opts.className].filter(Boolean).join(' '),
				'data-dt-control': this.name || null
			}, null, doc);

			this.button = dom.create('button', {
				type: 'button',
				class: 'dt-btn',
				title: tooltip || null,
				'aria-label': tooltip || opts.text || this.name,
				'aria-haspopup': opts.dropdown ? 'true' : null,
				'aria-expanded': opts.dropdown ? 'false' : null,
				tabindex: opts.tabIndex === undefined ? null : opts.tabIndex
			}, null, doc);

			if (opts.icon && DText.icons.has(opts.icon)) {
				this.button.appendChild(DText.icons.element(opts.icon, doc));
			}
			this.textEl = dom.create('span', { class: 'dt-btn-text' }, opts.text ? editor.i18n(opts.text) : null, doc);
			if (!opts.text) {
				this.textEl.classList.add('dt-hidden');
			}
			if (!opts.icon || !DText.icons.has(opts.icon)) {
				this.button.classList.add('dt-btn-has-text');
				if (!opts.text) {
					this.textEl.textContent = tooltip || this.name;
					this.textEl.classList.remove('dt-hidden');
				}
			}
			this.button.appendChild(this.textEl);
			if (editor.isTouch && tooltip) {
				// nome visível no painel de ferramentas do modo de toque (sem o atalho de teclado)
				this.label = tooltip.replace(/\s*\([^)]*\)$/, '').replace('/', '/\u200b'); // pode quebrar a linha depois da barra
				this.button.appendChild(dom.create('span', { class: 'dt-btn-label', 'aria-hidden': 'true' }, this.label, doc));
			}
			this.el.appendChild(this.button);

			if (opts.dropdown && !opts.split) {
				this.button.appendChild(dom.create('span', { class: 'dt-btn-caret' }, DText.icons.element('chevron', doc), doc));
			}
			if (opts.split) {
				this.arrow = dom.create('button', {
					type: 'button',
					class: 'dt-btn dt-btn-arrow',
					title: tooltip || null,
					'aria-label': (tooltip || this.name) + ' — ' + editor.i18n('More options'),
					'aria-haspopup': 'true',
					'aria-expanded': 'false'
				}, DText.icons.element('chevron', doc), doc);
				this.el.appendChild(this.arrow);
			}

			var self = this;
			var keep = function (e) {
				e.preventDefault(); // não tira o foco/seleção do editor
			};
			this.el.addEventListener('mousedown', keep);
			this.button.addEventListener('click', function (e) {
				if (self.isDisabled) {
					return;
				}
				if (opts.dropdown && !opts.split) {
					opts.onArrow && opts.onArrow(e, self);
				} else {
					opts.onClick && opts.onClick(e, self);
				}
			});
			if (this.arrow) {
				this.arrow.addEventListener('click', function (e) {
					if (!self.isDisabled) {
						opts.onArrow && opts.onArrow(e, self);
					}
				});
			}
		}

		/** Elemento de referência para popups (o botão dividido inteiro) */
		get anchor() {
			return this.el;
		}

		setActive(flag) {
			flag = !!flag;
			if (flag === this.isActive) {
				return this;
			}
			this.isActive = flag;
			this.el.classList.toggle('dt-active', flag);
			if (!this.o.dropdown || this.o.split) {
				this.button.setAttribute('aria-pressed', flag ? 'true' : 'false');
			}
			return this;
		}

		setDisabled(flag) {
			flag = !!flag;
			if (flag === this.isDisabled) {
				return this;
			}
			this.isDisabled = flag;
			this.el.classList.toggle('dt-disabled', flag);
			[this.button, this.arrow].forEach(function (b) {
				if (b) {
					dom.attr(b, 'aria-disabled', flag ? 'true' : null);
				}
			});
			return this;
		}

		/** Indica que a lista/popup do botão está aberta */
		setExpanded(flag) {
			var target = this.arrow || (this.o.dropdown ? this.button : null);
			if (target) {
				target.setAttribute('aria-expanded', flag ? 'true' : 'false');
			}
			this.el.classList.toggle('dt-open', !!flag);
			return this;
		}

		setText(text) {
			this.textEl.textContent = text || '';
			this.textEl.classList.toggle('dt-hidden', !text);
			this.button.classList.toggle('dt-btn-has-text', !!text);
			return this;
		}

		setIcon(name) {
			var old = this.button.querySelector('.dt-icon:not(.dt-icon-chevron)');
			var icon = DText.icons.element(name, this.editor.doc);
			if (old) {
				old.parentNode.replaceChild(icon, old);
			} else {
				dom.prepend(this.button, icon);
			}
			return this;
		}

		focus() {
			this.button.focus();
		}

		destroy() {
			dom.remove(this.el);
		}
	}

	DText.ui.Button = Button;
})(window.DText);
