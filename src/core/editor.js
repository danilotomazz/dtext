/**
 * DText.Editor — a instância do editor.
 *
 *   var editor = DText.make('#conteudo', { language: 'pt_br', height: 400 });
 *   editor.value               // HTML atual
 *   editor.value = '<p>Oi</p>' // define o HTML
 *   editor.events.on('change', function (novo, antigo) {...});
 *   editor.s                   // seleção e estilos (DText.Selection)
 *   editor.destroy();          // devolve o textarea original
 *
 * Estrutura gerada:
 *   div.dt-container
 *     div.dt-toolbar-wrap      (barra de ferramentas: editor.toolbar — src/ui/toolbar.js)
 *     div.dt-workplace
 *       div.dt-wysiwyg         (área editável: editor.area)
 *     div.dt-statusbar         (barra de status)
 *
 * O <textarea> original fica oculto e é atualizado a cada alteração e antes do envio
 * do formulário, então o PHP continua recebendo o campo normalmente.
 */
(function (DText) {
	'use strict';

	var u = DText.utils;
	var dom = DText.dom;
	var EventEmitter = DText.EventEmitter;

	/** Eventos DOM da área editável repassados para editor.events */
	var PROXY_EVENTS = [
		'keydown', 'keyup', 'keypress', 'beforeinput', 'input',
		'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu',
		'paste', 'copy', 'cut',
		'drop', 'dragstart', 'dragover', 'dragenter', 'dragleave', 'dragend',
		'touchstart', 'touchend',
		'focus', 'blur',
		'compositionstart', 'compositionend'
	];

	class Editor {
		/**
		 * @param {string|Element} target seletor ou elemento (textarea, div...)
		 * @param {object} [options]
		 */
		constructor(target, options) {
			var element = u.isString(target) ? document.querySelector(target) : target;
			if (!dom.isElement(element)) {
				throw new Error('DText: elemento não encontrado: ' + target);
			}
			if (element.__dtext && !element.__dtext.isDestroyed) {
				return element.__dtext;
			}

			this.id = u.uid('dtext');
			this.element = element;
			this.isTextarea = dom.isTag(element, 'textarea');
			this.doc = element.ownerDocument;
			this.win = this.doc.defaultView;

			this.options = u.extend({}, DText.defaults, options || {});
			this.o = this.options;

			this.events = new EventEmitter(this);
			this.mode = 'wysiwyg';
			this.isReady = false;
			this.isDestroyed = false;
			this.isReadOnly = false;
			this.isDisabled = false;

			/** Instâncias dos plugins, por nome */
			this.plugins = Object.create(null);

			this._plugins = [];
			this._disposers = [];
			this._commands = Object.create(null);
			this._oldValue = null;

			this.language = DText.i18n.resolve(this.o.language, this.o.defaultLanguage);

			/** Modo de toque ligado? (opção touchMode) */
			this.isTouch = this.o.touchMode === 'auto' ? !!(this.win.matchMedia && this.win.matchMedia('(pointer: coarse)').matches) : !!this.o.touchMode;

			this._buildDOM();
			this._bindOptionEvents();

			element.__dtext = this;
			DText.instances[this.id] = this;

			/** Seleção e estilos (core/selection.js + core/style.js) */
			this.s = new DText.Selection(this);

			this._uiHooks('beforePlugins');
			this._initPlugins();
			this._uiHooks('afterPlugins');
			this._bindCore();

			this.setEditorValue(this.isTextarea ? element.value : element.innerHTML, true);
			this.setReadOnly(this.o.readonly);
			this.setDisabled(this.o.disabled);

			this.isReady = true;
			this.events.fire('afterInit', this);

			if (this.o.autofocus) {
				this.focus();
			}
		}

		/* ------------------------------------------------------------------ */
		/* Montagem                                                            */
		/* ------------------------------------------------------------------ */

		_buildDOM() {
			var o = this.o;
			var doc = this.doc;

			this.container = dom.create('div', {
				id: this.id,
				class: ['dt-container', 'dt-theme-' + o.theme, this.isTouch ? 'dt-touch' : '', o.className].filter(Boolean).join(' '),
				dir: o.direction || null,
				'data-dt-lang': this.language
			}, null, doc);

			this.toolbarContainer = dom.create('div', { class: 'dt-toolbar-wrap' }, null, doc);
			this.workplace = dom.create('div', { class: 'dt-workplace' }, null, doc);

			this.area = dom.create('div', {
				class: ['dt-wysiwyg', o.editorClassName].filter(Boolean).join(' '),
				contenteditable: 'true',
				role: 'textbox',
				'aria-multiline': 'true',
				'aria-label': this.element.getAttribute('aria-label') || this.i18n('Rich text editor'),
				spellcheck: o.spellcheck ? 'true' : 'false',
				tabindex: o.tabIndex,
				dir: o.direction || null
			}, null, doc);

			if (o.style) {
				u.css(this.area, o.style);
			}

			this.statusbar = dom.create('div', { class: 'dt-statusbar' }, null, doc);

			this.workplace.appendChild(this.area);
			this.container.appendChild(this.toolbarContainer);
			this.container.appendChild(this.workplace);
			this.container.appendChild(this.statusbar);

			if (!o.toolbar) {
				this.toolbarContainer.classList.add('dt-hidden');
			}
			if (!o.statusbar) {
				this.statusbar.classList.add('dt-hidden');
			}

			this._applySize();

			this._elementDisplay = this.element.style.display;
			this.element.style.display = 'none';
			this.element.setAttribute('data-dt-editor', this.id);
			dom.after(this.element, this.container);
		}

		_applySize() {
			var o = this.o;
			var c = this.container;

			c.style.width = o.width === 'auto' ? '' : u.cssSize(o.width);
			c.style.minWidth = u.cssSize(o.minWidth);

			if (o.height === 'auto' || o.height === null || o.height === '') {
				c.classList.remove('dt-fixed-height');
				c.style.height = '';
				this.workplace.style.minHeight = u.cssSize(o.minHeight);
				this.workplace.style.maxHeight = u.cssSize(o.maxHeight);
			} else {
				c.classList.add('dt-fixed-height');
				c.style.height = u.cssSize(o.height);
				this.workplace.style.minHeight = '';
				this.workplace.style.maxHeight = '';
			}
		}

		/** Altera o tamanho depois de criado: editor.setSize({height: 500}) */
		setSize(size) {
			['width', 'height', 'minHeight', 'maxHeight', 'minWidth'].forEach(function (k) {
				if (size && size[k] !== undefined) {
					this.o[k] = size[k];
				}
			}, this);
			this._applySize();
			this.events.fire('resize');
		}

		_bindOptionEvents() {
			var evs = this.o.events || {};
			Object.keys(evs).forEach(function (name) {
				if (u.isFunction(evs[name])) {
					this.events.on(name, evs[name]);
				}
			}, this);
		}

		_initPlugins() {
			var names = DText.plugins.resolveOrder(this.o.disablePlugins, this.o.extraPlugins);
			names.forEach(function (name) {
				try {
					var record = DText.plugins.instantiate(name, this);
					this._plugins.push(record);
					this.plugins[name] = record.instance;
				} catch (e) {
					console.error('DText: erro ao iniciar o plugin "' + name + '"', e);
				}
			}, this);
		}

		/** Ganchos da interface (src/ui/ui.js): statusbar, toolbar... */
		_uiHooks(stage) {
			if (DText.ui && DText.ui.runHooks) {
				DText.ui.runHooks(this, stage);
			}
		}

		_bindCore() {
			var self = this;

			PROXY_EVENTS.forEach(function (name) {
				self.listen(self.area, name, function (e) {
					if (self.events.fire(name, e) === false) {
						e.preventDefault();
						e.stopPropagation();
					}
				});
			});

			this.events.on('focus.dtcore', function () {
				self.container.classList.add('dt-focused');
			});
			this.events.on('blur.dtcore', function () {
				self.container.classList.remove('dt-focused');
			});

			this._scheduleSync = u.debounce(function () {
				self.synchronize();
			}, this.o.syncDelay);

			this._observer = new this.win.MutationObserver(function () {
				self._scheduleSync();
			});
			this._observer.observe(this.area, {
				childList: true,
				subtree: true,
				characterData: true,
				attributes: true
			});

			// Garante o valor atualizado no envio do formulário
			var form = this.element.form || this.element.closest('form');
			if (form) {
				this.listen(form, 'submit', function () {
					self.synchronize();
				}, true);
				this.listen(form, 'reset', function () {
					setTimeout(function () {
						if (!self.isDestroyed && self.isTextarea) {
							self.setEditorValue(self.element.value, true);
						}
					}, 0);
				});
			}
		}

		/* ------------------------------------------------------------------ */
		/* Valor                                                               */
		/* ------------------------------------------------------------------ */

		get value() {
			return this.getEditorValue();
		}

		set value(html) {
			this.setEditorValue(html);
		}

		/**
		 * HTML limpo do editor: sem elementos temporários (data-dt-temp)
		 * e sem espaços invisíveis. Conteúdo vazio devolve ''.
		 *
		 * Eventos: beforeGetValue(cloneDaArea)  afterGetValue({value})
		 */
		getEditorValue() {
			var clone = this.area.cloneNode(true);
			Array.prototype.forEach.call(clone.querySelectorAll('[data-dt-temp]'), dom.remove);
			this.events.fire('beforeGetValue', clone);

			var html = dom.isEmpty(clone) ? '' : clone.innerHTML.replace(dom.INVISIBLE_SPACE_REG, '');
			var data = { value: html };
			this.events.fire('afterGetValue', data);
			return data.value;
		}

		/**
		 * Define o HTML do editor.
		 * @param {string} html
		 * @param {boolean} [silent] não dispara 'change'
		 *
		 * Eventos: beforeSetValue({value}) — devolver false cancela;  afterSetValue
		 */
		setEditorValue(html, silent) {
			var data = { value: html === null || html === undefined ? '' : String(html) };
			if (this.events.fire('beforeSetValue', data) === false) {
				return;
			}
			this.area.innerHTML = data.value;
			this.events.fire('afterSetValue');

			if (silent) {
				this._scheduleSync && this._scheduleSync.cancel();
				this._oldValue = this.getEditorValue();
				this._writeElement(this._oldValue, false);
			} else {
				this.synchronize();
			}
		}

		/**
		 * Copia o valor para o elemento original (textarea) se mudou e dispara 'change'.
		 * É chamado automaticamente; chame manualmente se precisar do valor na hora.
		 */
		synchronize() {
			if (this.isDestroyed) {
				return;
			}
			this._scheduleSync && this._scheduleSync.cancel();

			var value = this.getEditorValue();
			if (value === this._oldValue) {
				return;
			}
			var old = this._oldValue;
			this._oldValue = value;
			this._writeElement(value, true);
			this.events.fire('change', value, old);
		}

		_writeElement(value, notify) {
			if (!this.isTextarea) {
				return; // div/outros: o conteúdo é devolvido no destroy()
			}
			this.element.value = value;
			if (notify && this.o.triggerChangeEvent !== false) {
				this.element.dispatchEvent(new this.win.Event('change', { bubbles: true }));
			}
		}

		/* ------------------------------------------------------------------ */
		/* Comandos                                                            */
		/* ------------------------------------------------------------------ */

		/**
		 * registerCommand('bold', function (cmd, value) {...})
		 * registerCommand('bold', { exec: fn, hotkeys: ['ctrl+b', 'cmd+b'] })
		 */
		registerCommand(name, def) {
			if (u.isFunction(def)) {
				def = { exec: def };
			}
			name = String(name).toLowerCase();
			this._commands[name] = def;
			this.events.fire('registerCommand', name, def);
			return this;
		}

		hasCommand(name) {
			return !!this._commands[String(name).toLowerCase()];
		}

		/**
		 * Executa um comando registrado.
		 * Eventos: beforeCommand(nome, valor, ...) — devolver false cancela;  afterCommand(nome, valor, ...)
		 */
		execCommand(name, value) {
			if (this.isDestroyed) {
				return undefined;
			}
			name = String(name).toLowerCase();

			if ((this.isReadOnly || this.isDisabled) && this.o.allowCommandsInReadOnly.indexOf(name) === -1) {
				return undefined;
			}

			var args = Array.prototype.slice.call(arguments, 1);
			if (this.events.fire.apply(this.events, ['beforeCommand', name].concat(args)) === false) {
				return undefined;
			}

			var cmd = this._commands[name];
			var result;
			if (cmd && u.isFunction(cmd.exec)) {
				result = cmd.exec.apply(this, [name].concat(args));
			} else {
				console.warn('DText: comando desconhecido "' + name + '"');
			}

			this.events.fire.apply(this.events, ['afterCommand', name].concat(args));
			this.synchronize();
			return result;
		}

		/* ------------------------------------------------------------------ */
		/* Estado                                                              */
		/* ------------------------------------------------------------------ */

		setReadOnly(flag) {
			this.isReadOnly = !!flag;
			this._updateEditable();
			this.container.classList.toggle('dt-readonly', this.isReadOnly);
			dom.attr(this.area, 'aria-readonly', this.isReadOnly ? 'true' : null);
			this.events.fire('readonly', this.isReadOnly);
		}

		setDisabled(flag) {
			this.isDisabled = !!flag;
			this._updateEditable();
			this.container.classList.toggle('dt-disabled', this.isDisabled);
			dom.attr(this.area, 'aria-disabled', this.isDisabled ? 'true' : null);
			this.events.fire('disabled', this.isDisabled);
		}

		_updateEditable() {
			this.area.setAttribute('contenteditable', this.isReadOnly || this.isDisabled ? 'false' : 'true');
		}

		get isFocused() {
			var active = this.doc.activeElement;
			return !!active && dom.contains(this.area, active);
		}

		/** Foca a área editável; se o cursor não estiver dentro dela, vai para o fim do texto. */
		focus() {
			if (this.isDisabled) {
				return;
			}
			if (!this.isFocused) {
				this.area.focus({ preventScroll: true });
			}
			var sel = this.win.getSelection();
			if (!sel.rangeCount || !dom.contains(this.area, sel.getRangeAt(0).startContainer)) {
				var range = this.doc.createRange();
				range.selectNodeContents(this.area);
				range.collapse(false);
				sel.removeAllRanges();
				sel.addRange(range);
			}
		}

		blur() {
			this.area.blur();
		}

		/* ------------------------------------------------------------------ */
		/* Utilidades                                                          */
		/* ------------------------------------------------------------------ */

		/** Tradução: editor.i18n('Chars: %d', 10) */
		i18n(key) {
			var params = Array.prototype.slice.call(arguments, 1);
			return DText.i18n.translate(key, params, this.language, this.o.i18n);
		}

		/** Liga um evento DOM que será desligado automaticamente no destroy(). */
		listen(target, events, fn, opts) {
			var off = EventEmitter.listen(target, events, fn, opts);
			this._disposers.push(off);
			return off;
		}

		/** Registra uma função de limpeza para o destroy(). */
		onDestroy(fn) {
			this._disposers.push(fn);
		}

		destroy() {
			if (this.isDestroyed) {
				return;
			}
			this.events.fire('beforeDestruct');
			this.synchronize();
			var finalValue = this._oldValue || '';

			for (var i = this._plugins.length - 1; i >= 0; i--) {
				var p = this._plugins[i];
				if (p.destroy) {
					try {
						p.destroy();
					} catch (e) {
						console.error('DText: erro ao destruir o plugin "' + p.name + '"', e);
					}
				}
			}

			this._disposers.forEach(function (fn) {
				try {
					fn();
				} catch (e) {
					console.error(e);
				}
			});

			this._observer.disconnect();
			this._scheduleSync.cancel();

			if (!this.isTextarea) {
				this.element.innerHTML = finalValue;
			}

			dom.remove(this.container);
			this.element.style.display = this._elementDisplay;
			this.element.removeAttribute('data-dt-editor');
			delete this.element.__dtext;
			delete DText.instances[this.id];

			this.isDestroyed = true;
			this.events.fire('afterDestruct');
			this.events.destroy();
			this._plugins = [];
			this._disposers = [];
		}
	}

	DText.Editor = Editor;

	/** Cria um editor: DText.make('#conteudo', opcoes) */
	DText.make = function (target, options) {
		return new Editor(target, options);
	};

	/** Cria um editor para cada elemento do seletor: DText.makeAll('textarea.rich', opcoes) */
	DText.makeAll = function (selector, options) {
		return Array.prototype.map.call(document.querySelectorAll(selector), function (el) {
			return new Editor(el, options);
		});
	};

	/** Instância associada a um elemento (ou seletor), ou null */
	DText.get = function (target) {
		var el = u.isString(target) ? document.querySelector(target) : target;
		return (el && el.__dtext) || null;
	};
})(window.DText);
