/**
 * DText.ui — base dos componentes de interface (fase 2).
 *
 *   DText.ui.box(editor, 'dt-popup')        // div flutuante com o tema do editor (vai para o <body>)
 *   DText.ui.rect(alvo)                     // Element | Range | DOMRect | {x, y} -> {left, top, right, bottom, width, height}
 *   DText.ui.place(el, alvo, {placement})   // posiciona um elemento position:fixed junto ao alvo, sem sair da tela
 *   DText.ui.lazy('popup', factory)         // cria editor.popup na primeira vez que for lido
 *   DText.ui.hooks.beforePlugins/afterPlugins  // funções chamadas pelo Editor na criação
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	var ui = {
		/** Ganchos executados pelo Editor: beforePlugins (antes dos plugins) e afterPlugins (depois). */
		hooks: { beforePlugins: [], afterPlugins: [] },

		/** Executa os ganchos de uma etapa (chamado pelo core/editor.js) */
		runHooks: function (editor, stage) {
			ui.hooks[stage].forEach(function (fn) {
				try {
					fn(editor);
				} catch (e) {
					console.error('DText: erro na interface (' + stage + ')', e);
				}
			});
		},

		/**
		 * Define uma propriedade preguiçosa no editor: o componente só é criado quando usado.
		 * Se o componente tiver destroy(), ele é chamado no editor.destroy().
		 */
		lazy: function (name, factory) {
			Object.defineProperty(DText.Editor.prototype, name, {
				configurable: true,
				get: function () {
					var value = factory(this);
					Object.defineProperty(this, name, { value: value, configurable: true, writable: true });
					if (value && typeof value.destroy === 'function') {
						this.onDestroy(function () {
							value.destroy();
						});
					}
					return value;
				}
			});
		},

		/** Tema efetivo do editor: 'default' | 'dark' | 'auto' */
		theme: function (editor) {
			var m = /\bdt-theme-(\S+)/.exec(editor.container.className);
			return m ? m[1] : editor.o.theme || 'default';
		},

		/**
		 * Caixa flutuante com as variáveis de tema (.dt-box), anexada ao <body> do documento do editor.
		 */
		box: function (editor, className, tag) {
			var el = dom.create(tag || 'div', {
				class: ['dt-box', 'dt-theme-' + ui.theme(editor), editor.isTouch ? 'dt-touch' : '', className].filter(Boolean).join(' '),
				dir: editor.o.direction || null,
				'data-dt-editor': editor.id
			}, null, editor.doc);
			return el;
		},

		/** Ícone (span.dt-icon) */
		icon: function (name, doc) {
			return DText.icons.element(name, doc);
		},

		/** Retângulo (coordenadas da janela) de um Element, Range, DOMRect ou ponto {x, y} */
		rect: function (target) {
			var r;
			if (!target) {
				return null;
			}
			if (typeof target.getBoundingClientRect === 'function') {
				r = target.getBoundingClientRect();
				if (target.getClientRects && !r.width && !r.height && target.getClientRects().length) {
					r = target.getClientRects()[0];
				}
			} else if (target.x !== undefined && target.width === undefined && target.left === undefined) {
				r = { left: target.x, top: target.y, right: target.x, bottom: target.y, width: 0, height: 0 };
			} else {
				r = target;
			}
			return {
				left: r.left,
				top: r.top,
				right: r.right !== undefined ? r.right : r.left + (r.width || 0),
				bottom: r.bottom !== undefined ? r.bottom : r.top + (r.height || 0),
				width: r.width || 0,
				height: r.height || 0
			};
		},

		/**
		 * Posiciona `el` (position: fixed) junto ao alvo.
		 * placement: 'bottom-start' (padrão) | 'bottom-end' | 'bottom' | 'top-start' | 'top-end' | 'top' | 'right-start' | 'left-start'
		 * Troca de lado se não couber e limita às bordas da janela.
		 */
		place: function (el, target, opts) {
			opts = opts || {};
			var r = ui.rect(target);
			if (!r) {
				return;
			}
			var win = el.ownerDocument.defaultView;
			var vw = win.innerWidth;
			var vh = win.innerHeight;
			if (win.visualViewport && el.classList.contains('dt-touch')) {
				vh = Math.min(vh, win.visualViewport.offsetTop + win.visualViewport.height); // não fica atrás do teclado
			}
			var gap = opts.offset === undefined ? 4 : opts.offset;
			var margin = 8;
			var parts = String(opts.placement || 'bottom-start').split('-');
			var side = parts[0];
			var align = parts[1] || 'center';
			var rtl = el.getAttribute('dir') === 'rtl';

			el.style.position = 'fixed';
			el.style.maxHeight = '';
			el.style.left = '0px';
			el.style.top = '0px';
			var w = el.offsetWidth;
			var h = el.offsetHeight;
			var left;
			var top;

			if (side === 'left' || side === 'right') {
				var spaceR = vw - r.right - gap;
				var spaceL = r.left - gap;
				if (side === 'right' && spaceR < w && spaceL > spaceR) {
					side = 'left';
				} else if (side === 'left' && spaceL < w && spaceR > spaceL) {
					side = 'right';
				}
				left = side === 'right' ? r.right + gap : r.left - gap - w;
				top = align === 'end' ? r.bottom - h : r.top;
			} else {
				var below = vh - r.bottom - gap - margin;
				var above = r.top - gap - margin;
				if (side === 'bottom' && h > below && above > below) {
					side = 'top';
				} else if (side === 'top' && h > above && below > above) {
					side = 'bottom';
				}
				var avail = side === 'bottom' ? below : above;
				if (h > avail && avail > 80) {
					el.style.maxHeight = avail + 'px';
					h = avail;
				}
				top = side === 'bottom' ? r.bottom + gap : r.top - gap - h;
				if (rtl && align !== 'center') {
					align = align === 'start' ? 'end' : 'start';
				}
				left = align === 'start' ? r.left : align === 'end' ? r.right - w : r.left + (r.width - w) / 2;
			}

			left = Math.max(margin, Math.min(left, vw - w - margin));
			top = Math.max(margin, Math.min(top, vh - h - margin));
			el.style.left = Math.round(left) + 'px';
			el.style.top = Math.round(top) + 'px';
			el.setAttribute('data-placement', side);
		},

		/** Elementos focáveis dentro de root */
		focusables: function (root) {
			var sel = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
			return Array.prototype.filter.call(root.querySelectorAll(sel), function (el) {
				return el.offsetWidth || el.offsetHeight || el.getClientRects().length;
			});
		},

		/** true se o alvo de um evento é um campo onde o usuário digita */
		isField: function (el) {
			return !!(el && el.closest && el.closest('input,textarea,select,label,[contenteditable="true"]'));
		}
	};

	DText.ui = ui;
})(window.DText);
