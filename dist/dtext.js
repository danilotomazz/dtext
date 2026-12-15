/*! DText v1.0.0 | idealizado por Danilo Tomaz | MIT | gerado em 2026-12-15 10:12 */
/* ---- core/dtext.js ---- */
/*!
 * DText — editor WYSIWYG em HTML, CSS e JavaScript puro.
 * Idealizado por Danilo Tomaz. Licença MIT.
 * Namespace global. Deve ser o primeiro arquivo carregado.
 */
(function (window) {
	'use strict';

	if (window.DText) {
		return;
	}

	window.DText = {
		version: '1.0.0',
		author: 'Danilo Tomaz',

		/** Instâncias ativas, por id */
		instances: {},

		/** Dicionários de idioma: DText.lang.pt_br = { 'Bold': 'Negrito', ... } */
		lang: {},

		/** Preenchidos pelos demais arquivos do núcleo */
		utils: null,
		dom: null,
		EventEmitter: null,
		defaults: null,
		plugins: null,
		icons: null,
		Editor: null
	};
})(window);;

/* ---- core/utils.js ---- */
/**
 * DText.utils — funções utilitárias gerais (sem dependência de DOM do editor).
 */
(function (DText) {
	'use strict';

	var toString = Object.prototype.toString;
	var uidCounter = 0;

	var u = {
		isString: function (v) {
			return typeof v === 'string';
		},

		isFunction: function (v) {
			return typeof v === 'function';
		},

		isNumber: function (v) {
			return typeof v === 'number' && !isNaN(v);
		},

		isArray: Array.isArray,

		isPlainObject: function (v) {
			if (v === null || typeof v !== 'object' || toString.call(v) !== '[object Object]') {
				return false;
			}
			var proto = Object.getPrototypeOf(v);
			return proto === Object.prototype || proto === null;
		},

		/**
		 * Mescla profunda. Objetos simples são mesclados recursivamente;
		 * arrays e demais valores são substituídos.
		 * extend(target, src1, src2, ...)
		 */
		extend: function (target) {
			target = target || {};
			for (var i = 1; i < arguments.length; i++) {
				var src = arguments[i];
				if (!src) {
					continue;
				}
				Object.keys(src).forEach(function (key) {
					var val = src[key];
					if (val === undefined) {
						return;
					}
					if (u.isPlainObject(val)) {
						var base = u.isPlainObject(target[key]) ? target[key] : {};
						target[key] = u.extend({}, base, val);
					} else if (u.isArray(val)) {
						target[key] = val.slice();
					} else {
						target[key] = val;
					}
				});
			}
			return target;
		},

		/** Cópia profunda de objetos simples e arrays */
		clone: function (v) {
			if (u.isArray(v)) {
				return v.map(u.clone);
			}
			if (u.isPlainObject(v)) {
				return u.extend({}, v);
			}
			return v;
		},

		/** 'a, b,c' -> ['a','b','c'];  array -> cópia;  vazio -> [] */
		asArray: function (v) {
			if (v == null || v === '') {
				return [];
			}
			if (u.isArray(v)) {
				return v.slice();
			}
			if (u.isString(v)) {
				return v.split(/[,\s]+/).filter(Boolean);
			}
			return [v];
		},

		uid: function (prefix) {
			uidCounter += 1;
			return (prefix || 'dt') + '-' + Date.now().toString(36) + '-' + uidCounter;
		},

		debounce: function (fn, wait, ctx) {
			var timer = 0;
			var debounced = function () {
				var args = arguments;
				var self = ctx || this;
				clearTimeout(timer);
				timer = setTimeout(function () {
					timer = 0;
					fn.apply(self, args);
				}, wait);
			};
			debounced.cancel = function () {
				clearTimeout(timer);
				timer = 0;
			};
			debounced.flush = function () {
				if (timer) {
					debounced.cancel();
					fn.apply(ctx);
				}
			};
			return debounced;
		},

		throttle: function (fn, wait, ctx) {
			var last = 0;
			var timer = 0;
			var lastArgs = null;
			return function () {
				var self = ctx || this;
				var now = Date.now();
				lastArgs = arguments;
				var remaining = wait - (now - last);
				if (remaining <= 0) {
					clearTimeout(timer);
					timer = 0;
					last = now;
					fn.apply(self, lastArgs);
				} else if (!timer) {
					timer = setTimeout(function () {
						last = Date.now();
						timer = 0;
						fn.apply(self, lastArgs);
					}, remaining);
				}
			};
		},

		/** 10 -> '10px';  '50%' -> '50%';  'auto' -> 'auto' */
		cssSize: function (v) {
			if (v === null || v === undefined || v === '') {
				return '';
			}
			if (u.isNumber(v) || /^-?\d+(\.\d+)?$/.test(String(v))) {
				return v + 'px';
			}
			return String(v);
		},

		/** css(el, 'width', 10)  |  css(el, {width: 10, color: 'red'})  |  css(el, 'width') -> valor computado */
		css: function (el, prop, value) {
			if (u.isPlainObject(prop)) {
				Object.keys(prop).forEach(function (k) {
					u.css(el, k, prop[k]);
				});
				return el;
			}
			if (value === undefined) {
				return el.ownerDocument.defaultView.getComputedStyle(el).getPropertyValue(u.kebabCase(prop));
			}
			var numeric = /^(width|height|min-?width|min-?height|max-?width|max-?height|top|left|right|bottom|font-?size|margin.*|padding.*)$/i;
			if (u.isNumber(value) && numeric.test(prop)) {
				value = value + 'px';
			}
			el.style.setProperty(u.kebabCase(prop), value === null ? '' : String(value));
			return el;
		},

		camelCase: function (s) {
			return String(s).replace(/-([a-z])/g, function (m, c) {
				return c.toUpperCase();
			});
		},

		kebabCase: function (s) {
			return String(s)
				.replace(/([a-z0-9])([A-Z])/g, '$1-$2')
				.toLowerCase();
		},

		escapeHtml: function (s) {
			return String(s)
				.replace(/&/g, '&amp;')
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;')
				.replace(/"/g, '&quot;')
				.replace(/'/g, '&#39;');
		},

		/** Substitui %s / %d em ordem: format('Total %d de %d', 3, 10) */
		format: function (str) {
			var args = Array.prototype.slice.call(arguments, 1);
			var i = 0;
			return String(str).replace(/%[sd]/g, function (m) {
				return i < args.length ? String(args[i++]) : m;
			});
		}
	};

	DText.utils = u;
})(window.DText);;

/* ---- core/events.js ---- */
/**
 * DText.EventEmitter — eventos internos do editor, com suporte a namespaces.
 *
 *   events.on('change', fn)
 *   events.on('keydown.meuPlugin focus.meuPlugin', fn)   // vários eventos + namespace
 *   events.off('.meuPlugin')                              // remove tudo do namespace
 *   events.fire('change', novoValor, valorAntigo)
 *
 * Regras de fire():
 *   - retorna o último valor diferente de undefined devolvido pelos handlers;
 *   - se um handler devolver false, os seguintes não são chamados e fire() devolve false.
 *
 * Nomes de eventos não diferenciam maiúsculas/minúsculas.
 */
(function (DText) {
	'use strict';

	function parse(events) {
		return String(events)
			.split(/\s+/)
			.filter(Boolean)
			.map(function (item) {
				var dot = item.indexOf('.');
				return {
					name: (dot === -1 ? item : item.slice(0, dot)).toLowerCase(),
					ns: dot === -1 ? '' : item.slice(dot + 1)
				};
			});
	}

	class EventEmitter {
		/** @param {object} [context] valor de `this` dentro dos handlers */
		constructor(context) {
			this.context = context || this;
			this._handlers = Object.create(null);
		}

		/**
		 * @param {string} events
		 * @param {Function} fn
		 * @param {{top?: boolean, once?: boolean}} [opts] top: executa antes dos demais
		 */
		on(events, fn, opts) {
			if (typeof fn !== 'function') {
				throw new TypeError('DText: handler precisa ser uma função');
			}
			opts = opts || {};
			var self = this;
			parse(events).forEach(function (ev) {
				var list = self._handlers[ev.name] || (self._handlers[ev.name] = []);
				var item = { fn: fn, ns: ev.ns, once: !!opts.once };
				if (opts.top) {
					list.unshift(item);
				} else {
					list.push(item);
				}
			});
			return this;
		}

		one(events, fn, opts) {
			return this.on(events, fn, Object.assign({}, opts, { once: true }));
		}

		/** off() remove tudo; off('.ns'); off('change'); off('change', fn); off('change.ns') */
		off(events, fn) {
			if (events === undefined) {
				this._handlers = Object.create(null);
				return this;
			}
			var self = this;
			parse(events).forEach(function (ev) {
				var names = ev.name ? [ev.name] : Object.keys(self._handlers);
				names.forEach(function (name) {
					var list = self._handlers[name];
					if (!list) {
						return;
					}
					self._handlers[name] = list.filter(function (h) {
						if (ev.ns && h.ns !== ev.ns) {
							return true;
						}
						if (fn && h.fn !== fn) {
							return true;
						}
						return false;
					});
					if (!self._handlers[name].length) {
						delete self._handlers[name];
					}
				});
			});
			return this;
		}

		has(name) {
			var list = this._handlers[String(name).toLowerCase()];
			return !!(list && list.length);
		}

		fire(name) {
			var key = String(name).toLowerCase();
			var list = this._handlers[key];
			if (!list || !list.length) {
				return undefined;
			}
			var args = Array.prototype.slice.call(arguments, 1);
			var result;
			var snapshot = list.slice();
			for (var i = 0; i < snapshot.length; i++) {
				var h = snapshot[i];
				if (h.once) {
					this.off(key, h.fn);
				}
				var r = h.fn.apply(this.context, args);
				if (r !== undefined) {
					result = r;
				}
				if (r === false) {
					break;
				}
			}
			return result;
		}

		destroy() {
			this._handlers = Object.create(null);
		}
	}

	/**
	 * Liga um evento DOM e devolve uma função que o desliga.
	 * listen(el, 'click mousedown', fn, {passive: true})
	 */
	EventEmitter.listen = function (target, events, fn, opts) {
		var names = String(events).split(/\s+/).filter(Boolean);
		names.forEach(function (n) {
			target.addEventListener(n, fn, opts || false);
		});
		return function () {
			names.forEach(function (n) {
				target.removeEventListener(n, fn, opts || false);
			});
		};
	};

	DText.EventEmitter = EventEmitter;
})(window.DText);;

/* ---- core/dom.js ---- */
/**
 * DText.dom — utilitários de DOM usados pelo núcleo e pelos plugins.
 */
(function (DText) {
	'use strict';

	var BLOCK_TAGS = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|BODY|CANVAS|DD|DETAILS|DIV|DL|DT|FIELDSET|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|NOSCRIPT|OL|OUTPUT|P|PRE|SECTION|SUMMARY|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL|VIDEO)$/;
	var VOID_TAGS = /^(AREA|BASE|BR|COL|EMBED|HR|IMG|INPUT|LINK|META|PARAM|SOURCE|TRACK|WBR)$/;
	/** Elementos que contam como "conteúdo" mesmo sem texto */
	var CONTENT_TAGS = /^(IMG|IFRAME|VIDEO|AUDIO|OBJECT|EMBED|HR|TABLE|INPUT|SELECT|TEXTAREA|CANVAS|SVG)$/;

	var INVISIBLE_SPACE = '﻿';
	var INVISIBLE_SPACE_REG = /﻿/g;

	var dom = {
		INVISIBLE_SPACE: INVISIBLE_SPACE,
		INVISIBLE_SPACE_REG: INVISIBLE_SPACE_REG,
		ELEMENT: 1,
		TEXT: 3,

		/**
		 * create('a', {href: '#', class: 'x', style: {color: 'red'}, dataset: {id: 1}}, ['texto', nó], doc)
		 */
		create: function (tag, attrs, children, doc) {
			doc = doc || document;
			var el = doc.createElement(tag);
			if (attrs) {
				Object.keys(attrs).forEach(function (k) {
					var v = attrs[k];
					if (v === null || v === undefined || v === false) {
						return;
					}
					if (k === 'style' && typeof v === 'object') {
						DText.utils.css(el, v);
					} else if (k === 'dataset' && typeof v === 'object') {
						Object.keys(v).forEach(function (d) {
							el.dataset[d] = v[d];
						});
					} else if (k === 'className' || k === 'class') {
						el.className = v;
					} else {
						el.setAttribute(k, v === true ? '' : v);
					}
				});
			}
			dom.appendAll(el, children, doc);
			return el;
		},

		appendAll: function (parent, children, doc) {
			if (children === null || children === undefined) {
				return parent;
			}
			if (!Array.isArray(children)) {
				children = [children];
			}
			children.forEach(function (c) {
				if (c === null || c === undefined || c === false) {
					return;
				}
				parent.appendChild(dom.isNode(c) ? c : (doc || document).createTextNode(String(c)));
			});
			return parent;
		},

		/** HTML -> DocumentFragment (scripts não executam) */
		fromHTML: function (html, doc) {
			var t = (doc || document).createElement('template');
			t.innerHTML = html;
			return t.content;
		},

		isNode: function (n) {
			return !!n && typeof n === 'object' && typeof n.nodeType === 'number';
		},

		isElement: function (n) {
			return !!n && n.nodeType === 1;
		},

		isText: function (n) {
			return !!n && n.nodeType === 3;
		},

		/** isTag(node, 'p') | isTag(node, ['h1','h2']) */
		isTag: function (n, tags) {
			if (!dom.isElement(n)) {
				return false;
			}
			var name = n.nodeName.toLowerCase();
			return Array.isArray(tags) ? tags.indexOf(name) !== -1 : name === String(tags).toLowerCase();
		},

		isBlock: function (n) {
			return dom.isElement(n) && BLOCK_TAGS.test(n.nodeName);
		},

		isInline: function (n) {
			return dom.isText(n) || (dom.isElement(n) && !BLOCK_TAGS.test(n.nodeName));
		},

		isVoid: function (n) {
			return dom.isElement(n) && VOID_TAGS.test(n.nodeName);
		},

		/** Texto sem espaços invisíveis */
		text: function (n) {
			return (n.textContent || '').replace(INVISIBLE_SPACE_REG, '');
		},

		/** Vazio = sem texto visível e sem elementos de conteúdo (img, tabela, vídeo...) */
		isEmpty: function (n) {
			if (!n) {
				return true;
			}
			if (dom.isText(n)) {
				return dom.text(n).replace(/[\s ]/g, '') === '';
			}
			if (!dom.isElement(n)) {
				return true;
			}
			if (CONTENT_TAGS.test(n.nodeName)) {
				return false;
			}
			if (dom.text(n).replace(/[\s ]/g, '') !== '') {
				return false;
			}
			return !n.querySelector('img,iframe,video,audio,object,embed,hr,table,input,select,textarea,canvas,svg');
		},

		/**
		 * Sobe a partir de `node` (inclusive) até `root` (exclusive) procurando um nó que satisfaça `cond`.
		 * cond: função(nó) | nome de tag | lista de tags
		 */
		closest: function (node, cond, root) {
			var test = dom._condition(cond);
			var n = node;
			while (n && n !== root) {
				if (test(n)) {
					return n;
				}
				n = n.parentNode;
			}
			return null;
		},

		/** Bloco mais próximo dentro de root */
		closestBlock: function (node, root) {
			return dom.closest(node, dom.isBlock, root);
		},

		_condition: function (cond) {
			if (typeof cond === 'function') {
				return cond;
			}
			return function (n) {
				return dom.isTag(n, cond);
			};
		},

		/** root contém node (ou é o próprio node) */
		contains: function (root, node) {
			return !!root && !!node && (root === node || root.contains(node));
		},

		/** Percorre a árvore em profundidade. Se fn devolver false, interrompe. */
		each: function (root, fn) {
			var n = root.firstChild;
			while (n) {
				var next = n.nextSibling;
				if (fn(n) === false) {
					return false;
				}
				if (n.parentNode && n.firstChild && dom.each(n, fn) === false) {
					return false;
				}
				n = next;
			}
			return true;
		},

		after: function (ref, node) {
			ref.parentNode.insertBefore(node, ref.nextSibling);
			return node;
		},

		before: function (ref, node) {
			ref.parentNode.insertBefore(node, ref);
			return node;
		},

		prepend: function (parent, node) {
			parent.insertBefore(node, parent.firstChild);
			return node;
		},

		remove: function (node) {
			if (node && node.parentNode) {
				node.parentNode.removeChild(node);
			}
		},

		/** Envolve node com um novo elemento (tag ou elemento pronto) */
		wrap: function (node, wrapper, doc) {
			var w = typeof wrapper === 'string' ? (doc || node.ownerDocument).createElement(wrapper) : wrapper;
			node.parentNode.insertBefore(w, node);
			w.appendChild(node);
			return w;
		},

		/** Remove o elemento mantendo os filhos no lugar */
		unwrap: function (el) {
			var parent = el.parentNode;
			if (!parent) {
				return;
			}
			while (el.firstChild) {
				parent.insertBefore(el.firstChild, el);
			}
			parent.removeChild(el);
		},

		/** Troca a tag do elemento mantendo filhos (e atributos, se copyAttrs) */
		replaceTag: function (el, tag, copyAttrs) {
			var n = el.ownerDocument.createElement(tag);
			if (copyAttrs !== false) {
				Array.prototype.forEach.call(el.attributes, function (a) {
					n.setAttribute(a.name, a.value);
				});
			}
			while (el.firstChild) {
				n.appendChild(el.firstChild);
			}
			if (el.parentNode) {
				el.parentNode.replaceChild(n, el);
			}
			return n;
		},

		/** attr(el, 'x') lê;  attr(el, 'x', 'v') define;  attr(el, 'x', null) remove */
		attr: function (el, name, value) {
			if (value === undefined) {
				return el.getAttribute(name);
			}
			if (value === null || value === false) {
				el.removeAttribute(name);
			} else {
				el.setAttribute(name, value === true ? '' : value);
			}
			return el;
		},

		toggleClass: function (el, cls, force) {
			el.classList.toggle(cls, force);
			return el;
		}
	};

	DText.dom = dom;
})(window.DText);;

/* ---- core/config.js ---- */
/**
 * DText.defaults — opções padrão. Plugins acrescentam as suas com DText.config.define({...}).
 * As opções do usuário em DText.make(el, opcoes) são mescladas por cima destas.
 */
(function (DText) {
	'use strict';

	DText.defaults = {
		/** Idioma da interface: 'auto' (usa <html lang> / navegador), 'pt_br', 'en' ... */
		language: 'auto',
		/** Idioma usado quando o detectado não existe */
		defaultLanguage: 'pt_br',
		/** Sobrescreve traduções: { pt_br: { 'Bold': 'Negrito' } } */
		i18n: {},

		/** 'default' | 'dark' | 'auto' (segue o sistema operacional) */
		theme: 'default',

		/** Largura do editor: número (px) ou string CSS. */
		width: 'auto',
		/** Altura: 'auto' cresce com o conteúdo; número (px) fixa a altura. */
		height: 'auto',
		minHeight: 200,
		maxHeight: null,
		minWidth: null,

		/** Classes extras para o contêiner e para a área de edição */
		className: '',
		editorClassName: '',
		/** Estilo inline aplicado à área de edição: { fontFamily: 'Arial' } */
		style: null,

		/** 'ltr' | 'rtl' | '' */
		direction: '',

		readonly: false,
		disabled: false,
		/** Comandos permitidos em modo somente leitura */
		allowCommandsInReadOnly: ['selectall', 'preview', 'print'],

		autofocus: false,
		/** Corretor ortográfico nativo do navegador */
		spellcheck: true,
		tabIndex: null,

		/** Tag usada para novos parágrafos */
		enter: 'p',

		/** Plugins */
		disablePlugins: [],
		extraPlugins: [],

		/** Barra de ferramentas (desenhada a partir da fase 2) */
		toolbar: true,
		/** Modo de toque (botões de 44 px, painéis na parte de baixo): 'auto' liga em celular e tablet; true | false força */
		touchMode: 'auto',
		buttons: [],
		removeButtons: [],
		extraButtons: [],
		/** Definições de botões: { nome: { icon, tooltip, command, exec, list, isActive, isDisabled } } */
		controls: {},

		/** Barra de status */
		statusbar: true,

		/** Atraso (ms) para sincronizar o textarea depois de uma alteração */
		syncDelay: 100,
		/** Dispara o evento nativo 'change' no textarea a cada sincronização (útil para scripts do CMS) */
		triggerChangeEvent: true,

		/** Handlers de eventos: { change: function (novo, antigo) {...} } */
		events: {}
	};

	DText.config = {
		/** Acrescenta/mescla opções padrão (uso pelos plugins) */
		define: function (opts) {
			DText.utils.extend(DText.defaults, opts);
			return DText.defaults;
		},

		/** Define (ou mescla) a definição de um botão */
		control: function (name, def) {
			DText.defaults.controls[name] = DText.utils.extend({}, DText.defaults.controls[name] || {}, def);
			return DText.defaults.controls[name];
		}
	};
})(window.DText);;

/* ---- core/i18n.js ---- */
/**
 * Internacionalização.
 *
 * As chaves são o texto em inglês: editor.i18n('Bold') -> 'Negrito'.
 * Parâmetros: editor.i18n('Chars: %d', 10) -> 'Caracteres: 10'.
 */
(function (DText) {
	'use strict';

	var i18n = {
		/** 'pt-BR' -> 'pt_br' */
		normalize: function (code) {
			return String(code || '')
				.trim()
				.toLowerCase()
				.replace('-', '_');
		},

		/** Escolhe o idioma disponível mais próximo do pedido */
		resolve: function (requested, fallback) {
			var code = i18n.normalize(requested);

			if (!code || code === 'auto') {
				var docLang = document.documentElement.getAttribute('lang');
				code = i18n.normalize(docLang || (navigator.languages && navigator.languages[0]) || navigator.language);
			}

			if (DText.lang[code]) {
				return code;
			}

			// 'pt' -> 'pt_br';  'en_us' -> 'en'
			var base = code.split('_')[0];
			if (DText.lang[base]) {
				return base;
			}
			var similar = Object.keys(DText.lang).filter(function (k) {
				return k.split('_')[0] === base;
			})[0];
			if (similar) {
				return similar;
			}

			fallback = i18n.normalize(fallback);
			return DText.lang[fallback] ? fallback : 'en';
		},

		/**
		 * Traduz `key` para `lang`, consultando primeiro as sobrescritas (overrides).
		 */
		translate: function (key, params, lang, overrides) {
			var text = key;
			var own = overrides && overrides[lang];
			if (own && Object.prototype.hasOwnProperty.call(own, key)) {
				text = own[key];
			} else if (DText.lang[lang] && Object.prototype.hasOwnProperty.call(DText.lang[lang], key)) {
				text = DText.lang[lang][key];
			}
			if (params && params.length) {
				text = DText.utils.format.apply(null, [text].concat(params));
			}
			return text;
		}
	};

	/** Registra ou completa um idioma */
	i18n.add = function (code, dict) {
		code = i18n.normalize(code);
		DText.lang[code] = Object.assign(DText.lang[code] || {}, dict);
	};

	DText.i18n = i18n;
})(window.DText);;

/* ---- core/plugins.js ---- */
/**
 * Registro de plugins.
 *
 * Um plugin pode ser:
 *
 * 1) Uma função, chamada na criação do editor. Pode devolver uma função de limpeza:
 *
 *    DText.plugins.add('meu-plugin', function (editor) {
 *        editor.events.on('change.meuPlugin', ...);
 *        return function destroy() { editor.events.off('.meuPlugin'); };
 *    });
 *
 * 2) Um objeto com init/destroy. Cada editor recebe uma instância própria (Object.create),
 *    então `this` guarda estado separado por editor:
 *
 *    DText.plugins.add('meu-plugin', {
 *        requires: ['outro-plugin'],
 *        init: function (editor) { this.count = 0; },
 *        destroy: function (editor) {}
 *    });
 */
(function (DText) {
	'use strict';

	var registry = new Map();

	function normalizeName(name) {
		return String(name).trim().toLowerCase();
	}

	DText.plugins = {
		add: function (name, def) {
			if (typeof def !== 'function' && (typeof def !== 'object' || !def)) {
				throw new TypeError('DText: plugin "' + name + '" inválido');
			}
			registry.set(normalizeName(name), def);
		},

		get: function (name) {
			return registry.get(normalizeName(name));
		},

		has: function (name) {
			return registry.has(normalizeName(name));
		},

		remove: function (name) {
			registry.delete(normalizeName(name));
		},

		names: function () {
			return Array.from(registry.keys());
		},

		/**
		 * Lista de plugins a iniciar para um editor, em ordem de dependência.
		 * Plugins marcados com `extra: true` só entram se listados em extraPlugins.
		 */
		resolveOrder: function (disabled, extra) {
			var off = DText.utils.asArray(disabled).map(normalizeName);
			var on = DText.utils.asArray(extra).map(normalizeName);
			var result = [];
			var visiting = {};

			on.forEach(function (n) {
				if (!registry.has(n)) {
					console.warn('DText: plugin extra "' + n + '" não está carregado.');
				}
			});

			function visit(name, from) {
				if (result.indexOf(name) !== -1) {
					return true;
				}
				if (off.indexOf(name) !== -1) {
					if (from) {
						console.warn('DText: "' + from + '" depende de "' + name + '", que está desativado.');
					}
					return false;
				}
				var def = registry.get(name);
				if (!def) {
					if (from) {
						console.warn('DText: "' + from + '" depende de "' + name + '", que não está carregado.');
					}
					return false;
				}
				if (def.extra && on.indexOf(name) === -1 && !from) {
					return false;
				}
				if (visiting[name]) {
					console.warn('DText: dependência circular em "' + name + '".');
					return false;
				}
				visiting[name] = true;
				var ok = (def.requires || []).every(function (r) {
					return visit(normalizeName(r), name);
				});
				visiting[name] = false;
				if (ok) {
					result.push(name);
				}
				return ok;
			}

			registry.forEach(function (def, name) {
				visit(name, null);
			});

			return result;
		},

		/** Cria a instância de um plugin para um editor. Devolve { name, instance, destroy } */
		instantiate: function (name, editor) {
			var def = registry.get(name);
			var record = { name: name, instance: null, destroy: null };

			if (typeof def === 'function' && !(def.prototype && typeof def.prototype.init === 'function')) {
				var ret = def.call(editor, editor);
				record.instance = ret || null;
				if (typeof ret === 'function') {
					record.destroy = ret;
				} else if (ret && typeof ret.destroy === 'function') {
					record.destroy = ret.destroy.bind(ret, editor);
				}
			} else {
				var proto = typeof def === 'function' ? def.prototype : def;
				var inst = Object.create(proto);
				inst.editor = editor;
				if (typeof inst.init === 'function') {
					inst.init(editor);
				}
				record.instance = inst;
				if (typeof inst.destroy === 'function') {
					record.destroy = inst.destroy.bind(inst, editor);
				}
			}
			return record;
		}
	};
})(window.DText);;

/* ---- core/icons.js ---- */
/**
 * Registro de ícones SVG.
 *   DText.icons.set('negrito', '<svg ...>...</svg>')
 *   DText.icons.get('bold')   -> string SVG ('' se não existir)
 *
 * Os ícones padrão ficam em src/icons/icons.js.
 */
(function (DText) {
	'use strict';

	var store = Object.create(null);

	DText.icons = {
		set: function (name, svg) {
			store[String(name).toLowerCase()] = svg;
		},

		/** Registra vários: DText.icons.setAll({ bold: '<svg..>', italic: '<svg..>' }) */
		setAll: function (map) {
			Object.keys(map).forEach(function (k) {
				DText.icons.set(k, map[k]);
			});
		},

		get: function (name) {
			return store[String(name).toLowerCase()] || '';
		},

		has: function (name) {
			return !!store[String(name).toLowerCase()];
		},

		names: function () {
			return Object.keys(store);
		},

		/** Cria um <span class="dt-icon"> com o SVG */
		element: function (name, doc) {
			var span = (doc || document).createElement('span');
			span.className = 'dt-icon dt-icon-' + String(name).toLowerCase();
			span.setAttribute('aria-hidden', 'true');
			span.innerHTML = DText.icons.get(name);
			return span;
		}
	};
})(window.DText);;

/* ---- core/selection.js ---- */
/**
 * DText.Selection — seleção e cursor dentro da área editável (editor.s).
 *
 *   editor.s.save();              // marca a seleção com <span data-dt-temp data-dt-marker>
 *   ... altera o DOM ...
 *   editor.s.restore();           // volta a seleção e remove os marcadores
 *   editor.s.insertHTML('<b>oi</b>');
 *   editor.s.getSelectedBlocks(); // blocos tocados pela seleção
 *
 * Eventos disparados em editor.events:
 *   changeSelection                 — a seleção mudou dentro do editor
 *   beforeInsertNode(nó) / afterInsertNode(nó) — devolver false no before cancela
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var u = DText.utils;
	var INV = dom.INVISIBLE_SPACE;

	/** Elementos onde texto só de espaços é formatação do HTML, não conteúdo */
	var NO_TEXT_PARENT = /^(UL|OL|TABLE|TBODY|THEAD|TFOOT|TR|DL)$/;

	class Selection {
		constructor(editor) {
			this.editor = editor;
			this.area = editor.area;
			this.doc = editor.doc;
			this.win = editor.win;

			var self = this;
			editor.listen(this.doc, 'selectionchange', function () {
				if (!editor.isDestroyed && self.isInsideEditor()) {
					editor.events.fire('changeSelection');
				}
			});

			// Elementos inline que só têm espaço invisível (ex.: <strong> criado com o cursor colapsado
			// e nunca preenchido) não vão para o valor final.
			editor.events.on('beforeGetValue.dtselection', function (clone) {
				var all = clone.querySelectorAll('*');
				for (var i = all.length - 1; i >= 0; i--) {
					var el = all[i];
					if (!dom.isBlock(el) && !dom.isVoid(el) && el.textContent.length &&
						dom.text(el) === '' && !el.querySelector('img,iframe,video,audio,object,embed,table,input,select,textarea,canvas,svg,br')) {
						dom.remove(el);
					}
				}
			});
		}

		/** window.getSelection() */
		get sel() {
			return this.win.getSelection();
		}

		/** Range atual (o primeiro). Se não houver seleção, um range novo no início da área. */
		get range() {
			var sel = this.sel;
			if (sel && sel.rangeCount) {
				return sel.getRangeAt(0);
			}
			var r = this.doc.createRange();
			r.setStart(this.area, 0);
			return r;
		}

		/** Seleção (ou cursor) está dentro da área editável */
		isInsideEditor() {
			var sel = this.sel;
			if (!sel || !sel.rangeCount) {
				return false;
			}
			var r = sel.getRangeAt(0);
			return dom.contains(this.area, r.startContainer) && dom.contains(this.area, r.endContainer);
		}

		isCollapsed() {
			var sel = this.sel;
			return !sel || !sel.rangeCount || sel.getRangeAt(0).collapsed;
		}

		/** Foca o editor (se o cursor estiver fora, vai para o fim do texto) */
		focus() {
			this.editor.focus();
			return this;
		}

		/** Garante seleção dentro do editor antes de operar */
		_ensure() {
			if (!this.isInsideEditor()) {
				this.focus();
			}
		}

		/** Nó onde está o cursor (início da seleção) ou null se fora do editor */
		current() {
			if (!this.isInsideEditor()) {
				return null;
			}
			var r = this.range;
			var node = r.startContainer;
			if (dom.isElement(node) && node.childNodes.length) {
				node = node.childNodes[r.startOffset] || node.childNodes[r.startOffset - 1] || node;
			}
			return node;
		}

		/** Sobe a partir do cursor procurando um elemento: closest('a'), closest(['h1','h2']), closest(fn) */
		closest(cond) {
			var node = this.current();
			return node ? dom.closest(node, cond, this.area) : null;
		}

		/** Bloco onde está o cursor (p, h1, li, td...) ou null */
		currentBlock() {
			var node = this.current();
			return node ? dom.closestBlock(node, this.area) : null;
		}

		/* ------------------------------------------------------------------ */
		/* Seleção                                                             */
		/* ------------------------------------------------------------------ */

		/**
		 * Seleciona um Range ou um nó.
		 * @param {Range|Node} target
		 * @param {boolean} [inward] seleciona só o conteúdo do nó
		 */
		select(target, inward) {
			var r;
			if (target instanceof this.win.Range) {
				r = target;
			} else {
				r = this.doc.createRange();
				if (inward && !dom.isVoid(target)) {
					r.selectNodeContents(target);
				} else {
					r.selectNode(target);
				}
			}
			var sel = this.sel;
			if (!this.editor.isFocused) {
				this.area.focus({ preventScroll: true });
			}
			sel.removeAllRanges();
			sel.addRange(r);
			return this;
		}

		selectAll() {
			var r = this.doc.createRange();
			r.selectNodeContents(this.area);
			return this.select(r);
		}

		_collapseAt(container, offset) {
			var r = this.doc.createRange();
			r.setStart(container, offset);
			r.collapse(true);
			this.select(r);
			return r;
		}

		/**
		 * Coloca o cursor depois do nó. Depois de um elemento inline (ex.: <strong>), cria um
		 * texto invisível para o navegador não continuar digitando dentro dele.
		 */
		setCursorAfter(node) {
			if (dom.isText(node)) {
				return this._collapseAt(node, node.nodeValue.length);
			}
			if (!dom.isBlock(node) && !dom.isTag(node, 'br')) {
				var next = node.nextSibling;
				if (!dom.isText(next)) {
					next = dom.after(node, this.doc.createTextNode(INV));
					return this._collapseAt(next, 1);
				}
				return this._collapseAt(next, 0);
			}
			var r = this.doc.createRange();
			r.setStartAfter(node);
			r.collapse(true);
			this.select(r);
			return r;
		}

		/** Coloca o cursor antes do nó (mesma lógica de setCursorAfter) */
		setCursorBefore(node) {
			if (dom.isText(node)) {
				return this._collapseAt(node, 0);
			}
			if (!dom.isBlock(node) && !dom.isTag(node, 'br')) {
				var prev = node.previousSibling;
				if (!dom.isText(prev)) {
					prev = dom.before(node, this.doc.createTextNode(INV));
					return this._collapseAt(prev, 0);
				}
				return this._collapseAt(prev, prev.nodeValue.length);
			}
			var r = this.doc.createRange();
			r.setStartBefore(node);
			r.collapse(true);
			this.select(r);
			return r;
		}

		/** Cursor dentro do nó: no fim (padrão) ou no início (atStart) */
		setCursorIn(node, atStart) {
			if (dom.isVoid(node)) {
				return atStart ? this.setCursorBefore(node) : this.setCursorAfter(node);
			}
			var leaf = node;
			while (dom.isElement(leaf) && leaf.firstChild) {
				var c = atStart ? leaf.firstChild : leaf.lastChild;
				if (dom.isVoid(c)) {
					break;
				}
				leaf = c;
			}
			if (dom.isText(leaf)) {
				return this._collapseAt(leaf, atStart ? 0 : leaf.nodeValue.length);
			}
			return this._collapseAt(leaf, atStart ? 0 : leaf.childNodes.length);
		}

		/* ------------------------------------------------------------------ */
		/* Salvar / restaurar                                                  */
		/* ------------------------------------------------------------------ */

		_marker(kind) {
			return dom.create('span', {
				'data-dt-temp': true,
				'data-dt-marker': kind,
				style: 'display:none;line-height:0'
			}, INV, this.doc);
		}

		/** Marcadores atuais { start, end } (end pode ser null quando o cursor está colapsado) */
		markers() {
			return {
				start: this.area.querySelector('[data-dt-marker="start"]'),
				end: this.area.querySelector('[data-dt-marker="end"]')
			};
		}

		/**
		 * Marca a seleção atual com spans temporários. Devolve { start, end } ou null.
		 * Os marcadores nunca aparecem em editor.value.
		 */
		save() {
			this.removeMarkers();
			if (!this.isInsideEditor()) {
				return null;
			}
			var r = this.range;
			var start = this._marker('start');
			var end = null;
			if (!r.collapsed) {
				end = this._marker('end');
				var re = r.cloneRange();
				re.collapse(false);
				re.insertNode(end);
			}
			var rs = r.cloneRange();
			rs.collapse(true);
			rs.insertNode(start);
			return { start: start, end: end };
		}

		/** Restaura a seleção salva por save() e remove os marcadores */
		restore() {
			var m = this.markers();
			if (!m.start) {
				this.removeMarkers();
				return false;
			}
			var r = this.doc.createRange();
			r.setStartAfter(m.start);
			if (m.end) {
				r.setEndBefore(m.end);
			} else {
				r.collapse(true);
			}
			var parents = [m.start.parentNode, m.end && m.end.parentNode];
			this.removeMarkers();
			// junta textos vizinhos que os marcadores separaram (o Range é atualizado pelo DOM)
			parents.forEach(function (p) {
				if (p && p.isConnected) {
					p.normalize();
				}
			});
			this.select(r);
			return true;
		}

		removeMarkers() {
			Array.prototype.forEach.call(this.area.querySelectorAll('[data-dt-marker]'), dom.remove);
		}

		/** Executa fn mantendo a seleção (save → fn → restore) */
		preserve(fn) {
			var saved = this.save();
			try {
				return fn.call(this.editor, saved);
			} finally {
				if (saved) {
					this.restore();
				}
			}
		}

		/* ------------------------------------------------------------------ */
		/* Inserção                                                            */
		/* ------------------------------------------------------------------ */

		/**
		 * Insere um nó (ou DocumentFragment) no lugar da seleção e põe o cursor depois dele.
		 * @param {Node} node
		 * @param {boolean} [select] seleciona o nó inserido em vez de colocar o cursor depois
		 */
		insertNode(node, select) {
			this._ensure();
			if (this.editor.events.fire('beforeInsertNode', node) === false) {
				return null;
			}
			var isFrag = node.nodeType === 11;
			var first = isFrag ? node.firstChild : node;
			var last = isFrag ? node.lastChild : node;
			if (!last) {
				return null;
			}
			var r = this.range;
			r.deleteContents();
			r.insertNode(node);

			if (select) {
				var rs = this.doc.createRange();
				rs.setStartBefore(first);
				rs.setEndAfter(last);
				this.select(rs);
			} else {
				this.setCursorAfter(last);
			}
			this.editor.events.fire('afterInsertNode', isFrag ? last : node);
			return isFrag ? last : node;
		}

		/** Insere HTML no lugar da seleção */
		insertHTML(html) {
			var frag = dom.fromHTML(String(html), this.doc);
			return this.insertNode(this.doc.importNode(frag, true));
		}

		/** Insere texto puro no lugar da seleção */
		insertText(text) {
			return this.insertNode(this.doc.createTextNode(String(text)));
		}

		/* ------------------------------------------------------------------ */
		/* Nós e blocos da seleção                                             */
		/* ------------------------------------------------------------------ */

		/** Texto de espaços que é só formatação do HTML (entre blocos, dentro de ul/table...) */
		isFormattingSpace(t) {
			if (!dom.isText(t) || /\S/.test(t.nodeValue)) {
				return false;
			}
			var p = t.parentNode;
			if (!p || p === this.area || NO_TEXT_PARENT.test(p.nodeName)) {
				return true;
			}
			return dom.isBlock(p) && (dom.isBlock(t.previousSibling) || dom.isBlock(t.nextSibling));
		}

		/** Textos entre dois nós (em ordem do documento), ignorando os de dentro de marcadores */
		textsBetween(from, to) {
			var res = [];
			var walker = this.doc.createTreeWalker(this.area, 4 /* SHOW_TEXT */);
			var n;
			while ((n = walker.nextNode())) {
				if (from.compareDocumentPosition(n) & 4 && to.compareDocumentPosition(n) & 2 &&
					!dom.contains(from, n) && !dom.closest(n, function (x) {
						return dom.isElement(x) && x.hasAttribute('data-dt-marker');
					}, this.area)) {
					res.push(n);
				}
			}
			return res;
		}

		/**
		 * Nós de texto dentro da seleção. Textos parcialmente selecionados são divididos,
		 * de modo que cada nó devolvido esteja inteiro na seleção (que é mantida).
		 */
		getSelectedNodes() {
			if (!this.isInsideEditor() || this.isCollapsed()) {
				return [];
			}
			var self = this;
			return this.preserve(function (m) {
				return self.textsBetween(m.start, m.end).filter(function (t) {
					return t.nodeValue.length && !self.isFormattingSpace(t);
				});
			});
		}

		/**
		 * Blocos tocados pela seleção, em ordem. Com create=true, texto solto direto na área
		 * é envolvido num bloco (opção `enter`, padrão <p>).
		 */
		getSelectedBlocks(create) {
			var area = this.area;
			if (!this.isInsideEditor()) {
				return [];
			}
			var r = this.range;
			var nodes = [];
			var start = this.current();

			if (r.collapsed) {
				nodes.push(start);
			} else {
				var walker = this.doc.createTreeWalker(area, 1 | 4);
				var n;
				while ((n = walker.nextNode())) {
					if (!r.intersectsNode(n)) {
						continue;
					}
					if (dom.isText(n)) {
						if (this.isFormattingSpace(n) ||
							(n === r.endContainer && r.endOffset === 0) ||
							(n === r.startContainer && r.startOffset === n.nodeValue.length)) {
							continue;
						}
						nodes.push(n);
					} else if (dom.isVoid(n) || (dom.isBlock(n) && !n.firstChild)) {
						nodes.push(n);
					}
				}
				if (!nodes.length) {
					nodes.push(start);
				}
			}

			var blocks = [];
			nodes.forEach(function (node) {
				if (!node) {
					return;
				}
				var b = node === area ? null : dom.closestBlock(node, area);
				if (!b && create) {
					b = this._wrapOrphan(node === area ? null : node);
				}
				if (b && blocks.indexOf(b) === -1) {
					blocks.push(b);
				}
			}, this);
			return blocks;
		}

		/** Envolve o trecho de nós inline soltos na área (em volta de node) num bloco novo */
		_wrapOrphan(node) {
			var area = this.area;
			var tag = this.editor.o.enter && this.editor.o.enter !== 'br' ? this.editor.o.enter : 'p';
			var block = this.doc.createElement(tag);
			if (!node) {
				if (!area.firstChild) {
					block.appendChild(this.doc.createElement('br'));
					area.appendChild(block);
					this.setCursorIn(block, true);
					return block;
				}
				node = area.firstChild;
			}
			while (node.parentNode !== area) {
				node = node.parentNode;
			}
			var first = node;
			var last = node;
			while (first.previousSibling && !dom.isBlock(first.previousSibling)) {
				first = first.previousSibling;
			}
			while (last.nextSibling && !dom.isBlock(last.nextSibling)) {
				last = last.nextSibling;
			}
			area.insertBefore(block, first);
			var n = first;
			while (n) {
				var next = n === last ? null : n.nextSibling;
				block.appendChild(n);
				n = next;
			}
			return block;
		}

		/* ------------------------------------------------------------------ */
		/* Envolver / desembrulhar                                             */
		/* ------------------------------------------------------------------ */

		/**
		 * Envolve o conteúdo selecionado num elemento (um por trecho contínuo dentro de cada bloco).
		 * Com o cursor colapsado, insere um elemento vazio (com espaço invisível) e põe o cursor dentro.
		 * @param {string|function(): Element} tagOrFn
		 * @returns {Element[]} elementos criados
		 */
		wrapInTag(tagOrFn) {
			this._ensure();
			var self = this;
			var make = u.isFunction(tagOrFn) ? tagOrFn : function () {
				return self.doc.createElement(tagOrFn);
			};
			if (this.isCollapsed()) {
				var el = make();
				el.appendChild(this.doc.createTextNode(INV));
				var r = this.range;
				r.insertNode(el);
				this._collapseAt(el.firstChild, 1);
				return [el];
			}
			return this.preserve(function (m) {
				var texts = self.textsBetween(m.start, m.end).filter(function (t) {
					return t.nodeValue.length && !self.isFormattingSpace(t);
				});
				return self.wrapNodes(texts, make);
			});
		}

		/**
		 * Envolve uma lista de textos (contínua, em ordem) agrupando vizinhos.
		 * Sobe para o pai inline quando todo o texto dele está na lista.
		 * @param {Text[]} texts
		 * @param {function(): Element} make cria o elemento envolvente
		 * @param {function(Element): boolean} [reuse] se devolver true para um nó de topo, ele é
		 *        aproveitado (não é envolvido) — usado pelo commitStyle para spans
		 * @returns {Element[]}
		 */
		wrapNodes(texts, make, reuse) {
			var area = this.area;
			var set = new Set(texts);
			var covered = function (el) {
				var ok = true;
				dom.each(el, function (n) {
					if (dom.isText(n) && n.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '').length && !set.has(n)) {
						ok = false;
						return false;
					}
				});
				return ok;
			};

			var tops = [];
			texts.forEach(function (t) {
				var node = t;
				while (node.parentNode && node.parentNode !== area && !dom.isBlock(node.parentNode) &&
					!node.parentNode.hasAttribute('data-dt-marker') && covered(node.parentNode)) {
					node = node.parentNode;
				}
				if (tops.indexOf(node) === -1 && !tops.some(function (x) {
					return dom.contains(x, node);
				})) {
					tops.push(node);
				}
			});

			var result = [];
			var current = null;
			tops.forEach(function (top) {
				if (reuse && dom.isElement(top) && reuse(top)) {
					result.push(top);
					current = null;
					return;
				}
				if (current && Selection.prevMeaningful(top) === current) {
					while (current.nextSibling !== top) {
						current.appendChild(current.nextSibling);
					}
					current.appendChild(top);
					return;
				}
				current = make();
				top.parentNode.insertBefore(current, top);
				current.appendChild(top);
				result.push(current);
			});
			return result;
		}

		/** Irmão anterior ignorando marcadores e textos vazios */
		static prevMeaningful(node) {
			var p = node.previousSibling;
			while (p && ((dom.isText(p) && !p.nodeValue.length) || (dom.isElement(p) && p.hasAttribute('data-dt-marker')))) {
				p = p.previousSibling;
			}
			return p;
		}

		/** Remove o elemento mantendo os filhos e a seleção */
		unwrap(el) {
			if (!el || !el.parentNode) {
				return this;
			}
			var self = this;
			if (this.isInsideEditor()) {
				this.preserve(function () {
					dom.unwrap(el);
				});
			} else {
				dom.unwrap(el);
			}
			return self;
		}
	}

	DText.Selection = Selection;
})(window.DText);;

/* ---- core/style.js ---- */
/**
 * DText.Style — motor de aplicação de estilos (commitStyle),
 * sem document.execCommand.
 *
 *   editor.s.commitStyle({ element: 'strong' });                  // alterna negrito
 *   editor.s.commitStyle({ style: { color: 'red' } }, { toggle: false });
 *   editor.s.commitStyle({ element: 'h2' });                      // bloco (alterna com <p>)
 *   editor.s.commitStyle({ style: { textAlign: 'center' } });     // estilo de bloco
 *   editor.s.isActive({ element: 'strong' });                     // cursor está em negrito?
 *   editor.s.removeFormat();
 *
 * Opções do estilo: element, style ({prop: valor}), className, attributes ({nome: valor}), block (força modo bloco).
 * Opções do commit: toggle (padrão true), mode: 'apply' | 'remove' (força).
 *
 * Eventos: beforeCommitStyle(opcoes, cfg) — devolver false cancela;  afterCommitStyle(opcoes, cfg)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var u = DText.utils;
	var Selection = DText.Selection;
	var INV = dom.INVISIBLE_SPACE;

	/** Tags consideradas iguais */
	var EQUIVALENT = [['strong', 'b'], ['em', 'i'], ['s', 'strike', 'del']];

	/** CSS que equivale à tag (ex.: <span style="font-weight:bold"> conta como negrito) */
	var EQUIV_CSS = {
		strong: ['fontWeight', /^(bold|bolder|[6-9]00)$/],
		em: ['fontStyle', /^(italic|oblique)$/]
	};

	/** Tags de formatação inline (removidas pelo removeFormat, normalizadas, mescladas) */
	var FORMAT_TAGS = /^(STRONG|B|EM|I|U|S|STRIKE|DEL|INS|SUB|SUP|SPAN|FONT|MARK|SMALL|BIG|CODE|KBD|SAMP|VAR|TT)$/;

	/** Tags de bloco que o commitStyle pode aplicar (formatblock) */
	var BLOCK_FORMAT = /^(p|h[1-6]|blockquote|pre|div|address)$/i;

	/** Propriedades CSS que só fazem sentido em blocos */
	var BLOCK_PROPS = /^(textAlign|lineHeight|textIndent|margin.*|padding.*)$/;

	/** Blocos cuja tag não pode ser trocada (o conteúdo é envolvido) */
	var FIXED_BLOCKS = /^(LI|TD|TH|DT|DD|BODY)$/;

	var CONTENT_SELECTOR = 'img,iframe,video,audio,object,embed,hr,table,input,select,textarea,canvas,svg,br';

	var probe = null;
	function normCss(prop, value) {
		if (!probe) {
			probe = document.createElement('span');
		}
		probe.removeAttribute('style');
		probe.style[prop] = value;
		return probe.style[prop];
	}

	function isMarker(n) {
		return dom.isElement(n) && n.hasAttribute('data-dt-marker');
	}

	/** Parte sem texto visível nem conteúdo (img, br...) e sem marcadores */
	function isEmptyPart(n) {
		return dom.text(n) === '' && !n.querySelector(CONTENT_SELECTOR + ',[data-dt-marker]');
	}

	class Style {
		constructor(options) {
			options = options || {};
			var self = this;
			this.options = options;
			this.element = options.element ? String(options.element).toLowerCase() : null;
			this.style = {};
			Object.keys(options.style || {}).forEach(function (k) {
				self.style[u.camelCase(k)] = options.style[k];
			});
			this.keys = Object.keys(this.style);
			this.classes = options.className ? String(options.className).split(/\s+/).filter(Boolean) : [];
			this.attributes = options.attributes || {};

			this.isBlock = options.block === true ||
				(!!this.element && BLOCK_FORMAT.test(this.element)) ||
				(!this.element && this.keys.length > 0 && this.keys.every(function (k) {
					return BLOCK_PROPS.test(k);
				}));
			this.tag = this.element || (this.isBlock ? null : 'span');
		}

		/** Tags equivalentes à tag do estilo */
		get tags() {
			var t = this.element;
			var group = EQUIVALENT.filter(function (g) {
				return g.indexOf(t) !== -1;
			})[0];
			return group || [t];
		}

		matchStyle(el) {
			var self = this;
			return this.keys.every(function (k) {
				var v = self.style[k];
				return v !== null && v !== undefined && v !== '' && el.style[k] === normCss(k, v);
			});
		}

		matchExtras(el) {
			var self = this;
			return this.classes.every(function (c) {
				return el.classList.contains(c);
			}) && Object.keys(this.attributes).every(function (a) {
				return el.getAttribute(a) === String(self.attributes[a]);
			});
		}

		/**
		 * O elemento tem este estilo?
		 * @returns {false|'tag'|'css'} 'tag' = mesma tag (ou equivalente); 'css' = casa pelo CSS/atributos
		 */
		match(el) {
			if (!dom.isElement(el) || isMarker(el)) {
				return false;
			}
			if (this.element) {
				if (this.tags.indexOf(el.nodeName.toLowerCase()) === -1) {
					var eq = EQUIV_CSS[this.tags[0]];
					return eq && !this.keys.length && eq[1].test(el.style[eq[0]] || '') ? 'css' : false;
				}
				return this.matchStyle(el) && this.matchExtras(el) ? 'tag' : false;
			}
			if (!this.keys.length && !this.classes.length && !Object.keys(this.attributes).length) {
				return false;
			}
			return this.matchStyle(el) && this.matchExtras(el) ? 'css' : false;
		}

		applyTo(el) {
			var self = this;
			this.keys.forEach(function (k) {
				var v = self.style[k];
				el.style[k] = v === null || v === undefined ? '' : v;
			});
			this.classes.forEach(function (c) {
				el.classList.add(c);
			});
			Object.keys(this.attributes).forEach(function (a) {
				dom.attr(el, a, self.attributes[a]);
			});
			Style.cleanAttrs(el);
			return el;
		}

		create(doc) {
			return this.applyTo(doc.createElement(this.tag));
		}

		/** Tira o estilo do elemento: desembrulha (tag) ou remove CSS/classes/atributos */
		removeFrom(el, how) {
			if (how === 'tag' && this.element && !dom.isBlock(el)) {
				dom.unwrap(el);
				return;
			}
			if (this.element && how === 'css') {
				el.style[EQUIV_CSS[this.tags[0]][0]] = '';
			} else {
				this.removeProps(el);
			}
			Style.cleanAttrs(el);
			Style.unwrapBareSpan(el);
		}

		/** Remove as propriedades CSS, classes e atributos deste estilo (sem desembrulhar) */
		removeProps(el) {
			var self = this;
			this.keys.forEach(function (k) {
				el.style[k] = '';
			});
			this.classes.forEach(function (c) {
				el.classList.remove(c);
			});
			Object.keys(this.attributes).forEach(function (a) {
				el.removeAttribute(a);
			});
			Style.cleanAttrs(el);
		}

		static cleanAttrs(el) {
			if (el.hasAttribute('style') && !el.style.length) {
				el.removeAttribute('style');
			}
			if (el.hasAttribute('class') && !el.className.trim()) {
				el.removeAttribute('class');
			}
		}

		static unwrapBareSpan(el) {
			if (dom.isTag(el, ['span', 'font']) && !el.attributes.length && el.parentNode) {
				dom.unwrap(el);
				return true;
			}
			return false;
		}
	}

	Style.FORMAT_TAGS = FORMAT_TAGS;
	Style.EQUIVALENT = EQUIVALENT;
	DText.Style = Style;

	/* ---------------------------------------------------------------------- */
	/* Métodos acrescentados ao editor.s                                       */
	/* ---------------------------------------------------------------------- */

	var proto = Selection.prototype;

	/** Raiz para buscas de estilo inline: o bloco do nó, ou a área */
	proto._inlineRoot = function (node) {
		return dom.closestBlock(node, this.area) || this.area;
	};

	/** Ancestrais (de dentro para fora, até o bloco) que satisfazem fn */
	proto._ancestors = function (node, fn) {
		var root = this._inlineRoot(node);
		var res = [];
		for (var n = node; n && n !== root; n = n.parentNode) {
			if (dom.isElement(n) && !dom.isBlock(n) && fn(n)) {
				res.push(n);
			}
		}
		return res;
	};

	/** Textos selecionados entre os marcadores */
	proto._markedTexts = function (m) {
		var self = this;
		return this.textsBetween(m.start, m.end).filter(function (t) {
			return t.nodeValue.length && !self.isFormattingSpace(t);
		});
	};

	/**
	 * Aplica ou remove um estilo na seleção.
	 * @param {object} options { element, style, className, attributes, block }
	 * @param {object} [cfg] { toggle: true, mode: 'apply'|'remove' }
	 */
	proto.commitStyle = function (options, cfg) {
		cfg = u.extend({ toggle: true }, cfg || {});
		var editor = this.editor;
		if (editor.events.fire('beforeCommitStyle', options, cfg) === false) {
			return;
		}
		this._ensure();
		var st = new Style(options);

		if (st.isBlock) {
			this._commitBlock(st, cfg);
		} else if (this.isCollapsed()) {
			this._commitCollapsed(st, cfg);
		} else {
			this._commitInline(st, cfg);
		}
		editor.events.fire('afterCommitStyle', options, cfg);
	};

	/** Cursor colapsado: sai do estilo (dividindo o elemento) ou cria um elemento vazio para digitar */
	proto._commitCollapsed = function (st, cfg) {
		var node = this.range.startContainer;
		var found = this._ancestors(node, function (n) {
			return st.match(n);
		});
		var inside = found.length > 0;

		if (inside && (cfg.mode === 'remove' || (cfg.mode !== 'apply' && cfg.toggle !== false))) {
			this._exit(function (n) {
				return !!st.match(n);
			});
			return;
		}
		if (cfg.mode === 'remove' || (inside && !st.keys.length)) {
			return;
		}
		// Span vazio (criado agora há pouco): aplica o estilo nele mesmo
		if (st.tag === 'span') {
			var empty = this._ancestors(node, function (n) {
				return dom.isTag(n, 'span') && isEmptyPart(n);
			})[0];
			if (empty) {
				st.applyTo(empty);
				return;
			}
		}
		var doc = this.doc;
		this.wrapInTag(function () {
			return st.create(doc);
		});
	};

	/**
	 * Tira o cursor de dentro dos elementos que satisfazem matchFn: divide o mais externo
	 * na posição do cursor e insere um texto invisível entre as partes (mantendo os
	 * elementos intermediários que não casam, ex.: itálico ao sair do negrito).
	 */
	proto._exit = function (matchFn) {
		var r = this.range;
		var container = r.startContainer;
		var found = this._ancestors(container, matchFn);
		var M = found[found.length - 1];
		if (!M) {
			return;
		}
		var chain = [];
		for (var n = dom.isText(container) ? container.parentNode : container; n && n !== M; n = n.parentNode) {
			if (!matchFn(n)) {
				chain.unshift(n.cloneNode(false));
			}
		}

		var after = this.doc.createRange();
		after.setStart(r.startContainer, r.startOffset);
		after.setEnd(M, M.childNodes.length);
		var frag = after.extractContents();

		var text = this.doc.createTextNode(INV);
		var middle = text;
		if (chain.length) {
			middle = chain[0];
			var deepest = chain.reduce(function (parent, child) {
				parent.appendChild(child);
				return child;
			});
			deepest.appendChild(text);
		}
		dom.after(M, middle);

		if (!isEmptyPart(frag)) {
			var clone = M.cloneNode(false);
			clone.removeAttribute('id');
			clone.appendChild(frag);
			dom.after(middle, clone);
		}
		if (isEmptyPart(M)) {
			dom.remove(M);
		}
		this._collapseAt(text, 1);
	};

	/** Seleção com conteúdo: aplica ou remove em todos os textos selecionados */
	proto._commitInline = function (st, cfg) {
		var self = this;
		var doc = this.doc;
		var matchFn = function (n) {
			return st.match(n);
		};

		this.preserve(function (m) {
			var texts = self._markedTexts(m);
			if (!texts.length) {
				return;
			}
			var matched = texts.map(function (t) {
				return self._ancestors(t.parentNode, matchFn);
			});
			var all = matched.every(function (list) {
				return list.length > 0;
			});
			var remove = cfg.mode === 'remove' || (cfg.mode !== 'apply' && cfg.toggle !== false && all);

			if (remove) {
				var ms = [];
				matched.forEach(function (list) {
					list.forEach(function (el) {
						if (ms.indexOf(el) === -1) {
							ms.push(el);
						}
					});
				});
				ms.forEach(function (M) {
					var how = st.match(M);
					self._splitOut(M, texts, m);
					st.removeFrom(M, how);
				});
			} else {
				// Com tag (strong...), os textos já formatados também entram: assim trechos vizinhos
				// viram um elemento só e o duplicado interno é removido na limpeza.
				var targets = st.element ? texts : texts.filter(function (t, i) {
					return !matched[i].length;
				});
				var wrappers = self.wrapNodes(targets, function () {
					return st.create(doc);
				}, st.tag === 'span' ? function (el) {
					if (dom.isTag(el, 'span')) {
						st.applyTo(el);
						return true;
					}
					return false;
				} : null);

				// Dentro do novo elemento, o mesmo estilo nos descendentes fica redundante
				wrappers.forEach(function (w) {
					Array.prototype.slice.call(w.querySelectorAll('*')).forEach(function (d) {
						if (isMarker(d)) {
							return;
						}
						var how = st.match(d);
						if (how) {
							st.removeFrom(d, how);
						} else if (st.keys.length && !st.element) {
							st.keys.forEach(function (k) {
								d.style[k] = '';
							});
							Style.cleanAttrs(d);
							Style.unwrapBareSpan(d);
						}
					});
				});
			}

			var roots = [];
			texts.forEach(function (t) {
				var root = t.isConnected ? self._inlineRoot(t) : null;
				if (root && roots.indexOf(root) === -1) {
					roots.push(root);
				}
			});
			roots.forEach(function (root) {
				self.normalizeInline(root);
			});
		});
	};

	/**
	 * Divide o elemento M para que só a parte com os textos selecionados fique nele:
	 * o que vem antes/depois vai para cópias de M.
	 */
	proto._splitOut = function (M, texts, m) {
		if (!M.parentNode) {
			return;
		}
		var inside = texts.filter(function (t) {
			return dom.contains(M, t);
		});
		if (!inside.length) {
			return;
		}
		var bStart = m.start && dom.contains(M, m.start) ? m.start : inside[0];
		var bEnd = m.end && dom.contains(M, m.end) ? m.end : inside[inside.length - 1];

		var r1 = this.doc.createRange();
		r1.setStart(M, 0);
		r1.setEndBefore(bStart);
		var before = r1.extractContents();
		if (!isEmptyPart(before)) {
			var c1 = M.cloneNode(false);
			c1.removeAttribute('id');
			c1.appendChild(before);
			dom.before(M, c1);
		}

		var r2 = this.doc.createRange();
		r2.setStartAfter(bEnd);
		r2.setEnd(M, M.childNodes.length);
		var after = r2.extractContents();
		if (!isEmptyPart(after)) {
			var c2 = M.cloneNode(false);
			c2.removeAttribute('id');
			c2.appendChild(after);
			dom.after(M, c2);
		}
	};

	/**
	 * Limpa a formatação inline dentro de root: elementos duplicados aninhados
	 * (<strong><b>), elementos vazios, spans sem atributos e vizinhos iguais (mescla).
	 */
	proto.normalizeInline = function (root) {
		var list = function () {
			return Array.prototype.slice.call(root.querySelectorAll('*')).filter(function (el) {
				return FORMAT_TAGS.test(el.nodeName) && !isMarker(el);
			});
		};
		var groupOf = function (el) {
			var name = el.nodeName.toLowerCase();
			var g = EQUIVALENT.filter(function (x) {
				return x.indexOf(name) !== -1;
			})[0];
			return g ? g[0] : name;
		};

		// 1. aninhados duplicados
		list().forEach(function (el) {
			if (dom.isTag(el, 'span') || !el.parentNode) {
				return;
			}
			var g = groupOf(el);
			for (var p = el.parentNode; p && p !== root; p = p.parentNode) {
				if (dom.isElement(p) && FORMAT_TAGS.test(p.nodeName) && groupOf(p) === g && !el.attributes.length) {
					dom.unwrap(el);
					return;
				}
			}
		});

		// 2. vazios e spans sem atributos (de dentro para fora)
		list().reverse().forEach(function (el) {
			if (!el.parentNode) {
				return;
			}
			if (dom.text(el) === '' && !el.querySelector(CONTENT_SELECTOR)) {
				if (el.querySelector('[data-dt-marker]')) {
					dom.unwrap(el);
				} else {
					dom.remove(el);
				}
				return;
			}
			Style.unwrapBareSpan(el);
		});

		// 3. mescla vizinhos iguais
		list().forEach(function (el) {
			if (!el.parentNode) {
				return;
			}
			var prev = Selection.prevMeaningful(el);
			if (!dom.isElement(prev) || prev.nodeName !== el.nodeName || !sameAttrs(prev, el)) {
				return;
			}
			while (prev.nextSibling !== el) {
				prev.appendChild(prev.nextSibling);
			}
			while (el.firstChild) {
				prev.appendChild(el.firstChild);
			}
			dom.remove(el);
		});
	};

	function sameAttrs(a, b) {
		if (a.attributes.length !== b.attributes.length) {
			return false;
		}
		return Array.prototype.every.call(a.attributes, function (attr) {
			if (attr.name === 'style') {
				return a.style.cssText === b.style.cssText;
			}
			return b.getAttribute(attr.name) === attr.value;
		});
	}

	/** Estilos de bloco: troca a tag dos blocos (p, h1...) ou aplica CSS (text-align...) */
	proto._commitBlock = function (st, cfg) {
		var self = this;
		var editor = this.editor;
		var defTag = editor.o.enter && editor.o.enter !== 'br' ? editor.o.enter : 'p';

		this.preserve(function () {
			var blocks = self.getSelectedBlocks(true).filter(function (b) {
				return b !== self.area;
			});
			if (!blocks.length) {
				return;
			}

			if (st.element) {
				var tag = st.element;
				var all = blocks.every(function (b) {
					return dom.isTag(b, tag) || (FIXED_BLOCKS.test(b.nodeName) && tag === defTag);
				});
				if (cfg.mode === 'remove' || (cfg.mode !== 'apply' && cfg.toggle !== false && all)) {
					tag = defTag;
				}
				blocks.forEach(function (b) {
					var target = b;
					if (dom.isTag(b, tag)) {
						target = b;
					} else if (FIXED_BLOCKS.test(b.nodeName)) {
						if (tag === defTag) {
							return;
						}
						target = self.doc.createElement(tag);
						while (b.firstChild) {
							target.appendChild(b.firstChild);
						}
						b.appendChild(target);
					} else if (FIXED_BLOCKS.test(b.parentNode.nodeName) && tag === defTag && b.parentNode.childNodes.length === 1) {
						// <li><h2>..</h2></li> → volta a <li>..</li>
						dom.unwrap(b);
						return;
					} else {
						target = dom.replaceTag(b, tag, true);
					}
					if (tag === st.element) {
						st.applyTo(target);
					}
				});
				return;
			}

			var allHave = blocks.every(function (b) {
				return st.matchStyle(b) && st.matchExtras(b);
			});
			var remove = cfg.mode === 'remove' || (cfg.mode !== 'apply' && cfg.toggle !== false && allHave);
			blocks.forEach(function (b) {
				if (remove) {
					st.removeProps(b);
				} else {
					st.applyTo(b);
				}
			});
		});
	};

	/**
	 * O cursor (início da seleção) está dentro deste estilo?
	 * Para estilos de bloco, todos os blocos selecionados precisam tê-lo.
	 */
	proto.isActive = function (options) {
		if (!this.isInsideEditor()) {
			return false;
		}
		var st = options instanceof Style ? options : new Style(options);
		if (st.isBlock) {
			var blocks = this.getSelectedBlocks(false);
			return blocks.length > 0 && blocks.every(function (b) {
				if (st.element) {
					return dom.isTag(b, st.element) && st.matchStyle(b) && st.matchExtras(b);
				}
				return st.matchStyle(b) && st.matchExtras(b);
			});
		}
		var r = this.range;
		var node = r.startContainer;
		// Seleção começando entre elementos: desce até o primeiro nó selecionado
		if (!r.collapsed && dom.isElement(node) && node.childNodes[r.startOffset]) {
			node = node.childNodes[r.startOffset];
			while (dom.isElement(node) && node.firstChild && !dom.isBlock(node.firstChild)) {
				node = node.firstChild;
			}
		}
		// Seleção começando no fim de um texto: considera o próximo texto
		if (!r.collapsed && node === r.startContainer && dom.isText(node) && r.startOffset === node.nodeValue.length) {
			var walker = this.doc.createTreeWalker(this.area, 4);
			walker.currentNode = node;
			var next = walker.nextNode();
			if (next && r.intersectsNode(next)) {
				node = next;
			}
		}
		return this._ancestors(node, function (n) {
			return st.match(n);
		}).length > 0;
	};

	/**
	 * Remove a formatação inline da seleção (b, i, u, span, font...). Links são mantidos,
	 * só perdem o atributo style. Com o cursor colapsado, sai de toda a formatação.
	 */
	proto.removeFormat = function () {
		this._ensure();
		var self = this;
		var isFormat = function (n) {
			return FORMAT_TAGS.test(n.nodeName) && !isMarker(n);
		};
		if (this.isCollapsed()) {
			if (this._ancestors(this.range.startContainer, isFormat).length) {
				this._exit(isFormat);
			}
			return;
		}
		this.preserve(function (m) {
			var texts = self._markedTexts(m);
			var ms = [];
			var styled = [];
			texts.forEach(function (t) {
				self._ancestors(t.parentNode, function (n) {
					return !isMarker(n);
				}).forEach(function (el) {
					var list = isFormat(el) ? ms : styled;
					if (list.indexOf(el) === -1) {
						list.push(el);
					}
				});
			});
			ms.forEach(function (M) {
				self._splitOut(M, texts, m);
				dom.unwrap(M);
			});
			styled.forEach(function (el) {
				el.removeAttribute('style');
			});
			// formatação dentro de elementos totalmente selecionados (ex.: <a><b>x</b></a>)
			texts.forEach(function (t) {
				var root = self._inlineRoot(t);
				if (root.isConnected) {
					self.normalizeInline(root);
				}
			});
		});
	};
})(window.DText);;

/* ---- core/editor.js ---- */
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
})(window.DText);;

/* ---- ui/ui.js ---- */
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
})(window.DText);;

/* ---- ui/button.js ---- */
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
})(window.DText);;

/* ---- ui/popup.js ---- */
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
})(window.DText);;

/* ---- ui/list.js ---- */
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
})(window.DText);;

/* ---- ui/toolbar.js ---- */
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
})(window.DText);;

/* ---- ui/controls.js ---- */
/**
 * Definições padrão dos botões da toolbar (DText.defaults.controls) e a lista padrão `buttons`.
 *
 * Botões cujo `command` ainda não existe ficam ocultos: os nomes das fases seguintes
 * (fonte, cores, alinhamento, aspa decorativa, link, imagem...) já estão previstos aqui
 * e aparecem sozinhos quando o plugin correspondente registrar o comando.
 * Um plugin pode completar a definição: DText.config.control('forecolor', { popup: fn, split: true }).
 */
(function (DText) {
	'use strict';

	var control = DText.config.control;

	function simple(name, command, tooltip, icon) {
		control(name, { command: command, tooltip: tooltip, icon: icon || name });
	}

	// Fase 1 — formatação inline e blocos
	simple('bold', 'bold', 'Bold');
	simple('italic', 'italic', 'Italic');
	simple('underline', 'underline', 'Underline');
	simple('strikethrough', 'strikethrough', 'Strike through');
	simple('subscript', 'subscript', 'Subscript');
	simple('superscript', 'superscript', 'Superscript');
	simple('eraser', 'removeformat', 'Clear formatting');
	simple('selectall', 'selectall', 'Select all');

	control('paragraph', {
		command: 'formatblock',
		tooltip: 'Insert format block',
		icon: 'paragraph',
		text: 'Type', // rótulo fixo; o item atual aparece marcado na lista
		list: [
			{ value: 'p', label: 'Paragraph', tag: 'p' },
			{ value: 'h1', label: 'Heading 1', tag: 'h1' },
			{ value: 'h2', label: 'Heading 2', tag: 'h2' },
			{ value: 'h3', label: 'Heading 3', tag: 'h3' },
			{ value: 'h4', label: 'Heading 4', tag: 'h4' },
			{ value: 'h5', label: 'Heading 5', tag: 'h5' },
			{ value: 'h6', label: 'Heading 6', tag: 'h6' },
			{ value: 'blockquote', label: 'Quote', tag: 'blockquote' },
			{ value: 'pre', label: 'Code', tag: 'pre' }
		]
	});

	// Fase 3 — histórico
	simple('undo', 'undo', 'Undo');
	simple('redo', 'redo', 'Redo');

	// Fase 4 — formatação (ocultos até os comandos existirem)
	simple('font', 'fontname', 'Font family');
	simple('fontsize', 'fontsize', 'Font size');
	control('fontsizedown', { command: 'fontsize', value: 'decrease', tooltip: 'Decrease font size', icon: 'fontsizedown' });
	control('fontsizeup', { command: 'fontsize', value: 'increase', tooltip: 'Increase font size', icon: 'fontsizeup' });
	simple('forecolor', 'forecolor', 'Text color');
	simple('backcolor', 'backcolor', 'Background color');
	simple('highlight', 'highlight', 'Highlight');
	simple('code', 'inlinecode', 'Inline code');
	simple('changecase', 'changecase', 'Change case');
	simple('lineheight', 'lineheight', 'Line height');
	simple('ul', 'insertunorderedlist', 'Insert unordered list');
	simple('ol', 'insertorderedlist', 'Insert ordered list');
	simple('todolist', 'todolist', 'Task list');
	simple('outdent', 'outdent', 'Decrease indent');
	simple('indent', 'indent', 'Increase indent');
	simple('left', 'justifyleft', 'Align left');
	simple('center', 'justifycenter', 'Align center');
	simple('right', 'justifyright', 'Align right');
	simple('justify', 'justifyfull', 'Align justify');
	control('align', {
		command: 'justifyleft',
		tooltip: 'Align',
		icon: 'left',
		list: [
			{ value: 'left', label: 'Align left', icon: 'left', command: 'justifyleft' },
			{ value: 'center', label: 'Align center', icon: 'center', command: 'justifycenter' },
			{ value: 'right', label: 'Align right', icon: 'right', command: 'justifyright' },
			{ value: 'justify', label: 'Align justify', icon: 'justify', command: 'justifyfull' }
		]
	});
	simple('pullquote', 'pullquote', 'Pull quote');
	simple('callout', 'callout', 'Callout box');
	simple('columns', 'columns', 'Columns');
	simple('hr', 'inserthorizontalrule', 'Insert horizontal line');
	simple('symbols', 'symbols', 'Insert special character');
	simple('copyformat', 'copyformat', 'Copy format');

	// Fases 7 e 8 — inserções
	simple('link', 'link', 'Insert link');
	simple('image', 'image', 'Insert image');
	simple('gallery', 'gallery', 'Insert gallery');
	simple('video', 'video', 'Insert video');
	simple('file', 'file', 'Insert file');
	simple('table', 'inserttable', 'Insert table');

	// Fase 10 — modos
	simple('source', 'source', 'Source code');
	simple('fullsize', 'fullsize', 'Full size');
	simple('preview', 'preview', 'Preview');
	simple('print', 'print', 'Print');

	DText.config.define({
		// 2 linhas: 1ª = texto (tipo, fonte, estilo, cores); 2ª = parágrafo, listas, inserções e modos
		buttons: [
			'undo', 'redo', '|',
			'paragraph', 'font', 'fontsizedown', 'fontsizeup', 'fontsizepx', 'lineheight', '|',
			'bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript', 'code', '|',
			'forecolor', 'backcolor', 'highlight', 'changecase', '|',
			'eraser', 'copyformat', 'classspan',
			'\n',
			'align', 'outdent', 'indent', '|',
			'ul', 'ol', 'todolist', '|',
			'image', 'gallery', 'video', 'file', 'link', 'anchor', 'table', '|',
			'pullquote', 'callout', 'collapse', 'columns', 'hr', 'symbols', '|',
			'search', 'preview', 'selectall', 'source', 'fullsize', 'print'
		],
		buttonsMD: [
			'undo', 'redo', '|', 'paragraph', 'fontsizedown', 'fontsizeup', '|', 'bold', 'italic', 'underline', '|',
			'forecolor', 'highlight', '\n', 'ul', 'ol', '|', 'align', '|', 'link', 'image', 'gallery', 'table', '|',
			'pullquote', '|', 'eraser', '|', 'preview', 'source', 'fullsize'
		],
		buttonsSM: ['paragraph', '|', 'bold', 'italic', '|', 'forecolor', '|', 'ul', 'ol', '|', 'link', 'image', 'gallery', '|', 'preview', 'fullsize'],
		buttonsXS: ['bold', 'italic', '|', 'paragraph', '|', 'link', 'image'],
		// Modo de toque: em ordem de importância, porque o fim da lista é o que vai para o painel "…"
		buttonsTouch: ['bold', 'italic', 'paragraph', 'link', 'image', 'undo', 'redo', 'ul', 'ol', 'forecolor', 'align', 'gallery', 'table', 'pullquote', 'preview'],
		touchGroups: [
			{ label: 'Text', buttons: [
				'bold', 'italic', 'underline', 'strikethrough', 'forecolor', 'backcolor', 'highlight', 'font', 'fontsize', 'fontsizepx',
				'fontsizedown', 'fontsizeup', 'changecase', 'superscript', 'subscript', 'code', 'classspan', 'copyformat', 'eraser'
			] },
			{ label: 'Paragraph', buttons: ['paragraph', 'align', 'left', 'center', 'right', 'justify', 'ul', 'ol', 'todolist', 'outdent', 'indent', 'lineheight'] },
			{ label: 'Insert', buttons: ['image', 'gallery', 'video', 'file', 'link', 'anchor', 'table', 'pullquote', 'callout', 'collapse', 'columns', 'hr', 'symbols'] },
			{ label: 'Tools', buttons: ['preview', 'search', 'selectall', 'source', 'fullsize', 'print'] }
		]
	});
})(window.DText);;

/* ---- ui/dialog.js ---- */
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
})(window.DText);;

/* ---- ui/form.js ---- */
/**
 * DText.ui.form — campos de formulário com rótulos traduzidos.
 * Cada função devolve um "campo": { el, input, name, getValue(), setValue(v), onChange(fn) }.
 *
 *   var f = DText.ui.form;
 *   var nome = f.input(editor, { name: 'url', label: 'URL', placeholder: 'https://', type: 'url' });
 *   var tam  = f.number(editor, { name: 'lines', label: 'Lines', value: 5, min: 2, max: 8, step: 1 });
 *   var cor  = f.select(editor, { name: 'pos', label: 'Align', options: { left: 'Align left', right: 'Align right' } });
 *   var ok   = f.checkbox(editor, { name: 'blank', label: 'Open in new tab', value: true });
 *   var op   = f.slider(editor, { name: 'opacity', label: 'Opacity', min: 0, max: 100, value: 50, unit: '%' });
 *
 *   var form = f.form(editor, [nome, tam, cor, ok], { onSubmit: function (valores) {} });
 *   form.el; form.values(); form.fields.url.setValue('x');
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	function field(editor, opts, control, input, extraClass) {
		var doc = editor.doc;
		var id = opts.id || DText.utils.uid('dt-field');
		input.id = id;
		var el = dom.create('div', { class: 'dt-field' + (extraClass ? ' ' + extraClass : '') + (opts.className ? ' ' + opts.className : '') }, null, doc);
		if (opts.label && extraClass !== 'dt-field-checkbox') {
			el.appendChild(dom.create('label', { class: 'dt-label', for: id }, editor.i18n(opts.label), doc));
		}
		el.appendChild(control);
		if (opts.hint) {
			el.appendChild(dom.create('div', { class: 'dt-hint' }, editor.i18n(opts.hint), doc));
		}
		var f = {
			el: el,
			input: input,
			name: opts.name || id,
			getValue: function () {
				return input.value;
			},
			setValue: function (v) {
				input.value = v === undefined || v === null ? '' : v;
			},
			onChange: function (fn) {
				input.addEventListener('input', function () {
					fn(f.getValue(), f);
				});
				if (input.tagName === 'SELECT' || input.type === 'checkbox') {
					input.addEventListener('change', function () {
						fn(f.getValue(), f);
					});
				}
				return f;
			}
		};
		if (opts.onChange) {
			f.onChange(opts.onChange);
		}
		return f;
	}

	var form = {
		/** Campo de texto: {name, label, value, type, placeholder, required, hint} */
		input: function (editor, opts) {
			opts = opts || {};
			var input = dom.create('input', {
				type: opts.type || 'text',
				class: 'dt-input',
				name: opts.name || null,
				placeholder: opts.placeholder ? editor.i18n(opts.placeholder) : null,
				required: opts.required || null
			}, null, editor.doc);
			var f = field(editor, opts, input, input);
			f.setValue(opts.value);
			return f;
		},

		/** Área de texto */
		textarea: function (editor, opts) {
			opts = opts || {};
			var input = dom.create('textarea', { class: 'dt-input dt-textarea', name: opts.name || null, rows: opts.rows || 4 }, null, editor.doc);
			var f = field(editor, opts, input, input);
			f.setValue(opts.value);
			return f;
		},

		/** Lista: options como [{value, label}] ou {valor: rótulo} */
		select: function (editor, opts) {
			opts = opts || {};
			var input = dom.create('select', { class: 'dt-input dt-select', name: opts.name || null }, null, editor.doc);
			DText.ui.List.normalize(editor, opts.options).forEach(function (o) {
				if (o === '|') {
					return;
				}
				var opt = dom.create('option', { value: o.value }, editor.i18n(String(o.label !== undefined ? o.label : o.value)), editor.doc);
				input.appendChild(opt);
			});
			var f = field(editor, opts, input, input);
			if (opts.value !== undefined) {
				f.setValue(opts.value);
			}
			return f;
		},

		/** Caixa de seleção: value true/false */
		checkbox: function (editor, opts) {
			opts = opts || {};
			var doc = editor.doc;
			var input = dom.create('input', { type: 'checkbox', class: 'dt-checkbox', name: opts.name || null }, null, doc);
			var label = dom.create('label', { class: 'dt-check' }, [input, dom.create('span', null, editor.i18n(opts.label || ''), doc)], doc);
			var f = field(editor, opts, label, input, 'dt-field-checkbox');
			f.getValue = function () {
				return input.checked;
			};
			f.setValue = function (v) {
				input.checked = !!v;
			};
			f.setValue(opts.value);
			return f;
		},

		/** Número com botões − e +: {value, min, max, step, unit} */
		number: function (editor, opts) {
			opts = opts || {};
			var doc = editor.doc;
			var input = dom.create('input', {
				type: 'number', class: 'dt-input dt-number-input', name: opts.name || null,
				min: opts.min, max: opts.max, step: opts.step || 1
			}, null, doc);
			var mk = function (icon, label, dir) {
				var b = dom.create('button', { type: 'button', class: 'dt-btn dt-number-btn', 'aria-label': editor.i18n(label), title: editor.i18n(label), tabindex: '-1' },
					DText.icons.element(icon, doc), doc);
				b.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				b.addEventListener('click', function () {
					f.step(dir);
				});
				return b;
			};
			var box = dom.create('div', { class: 'dt-number' }, [mk('minus', 'Decrease', -1), input, mk('plus', 'Increase', 1)], doc);
			if (opts.unit) {
				box.appendChild(dom.create('span', { class: 'dt-unit' }, opts.unit, doc));
			}
			var f = field(editor, opts, box, input);
			var clamp = function (v) {
				if (opts.min !== undefined) {
					v = Math.max(opts.min, v);
				}
				if (opts.max !== undefined) {
					v = Math.min(opts.max, v);
				}
				return v;
			};
			f.getValue = function () {
				var v = parseFloat(input.value);
				return isNaN(v) ? null : clamp(v);
			};
			f.step = function (dir) {
				var v = f.getValue();
				var step = opts.step || 1;
				v = clamp((v === null ? (opts.min || 0) : v) + dir * step);
				input.value = Math.round(v * 1000) / 1000;
				input.dispatchEvent(new editor.win.Event('input', { bubbles: true }));
			};
			f.setValue(opts.value);
			return f;
		},

		/** Controle deslizante: {value, min, max, step, unit} — mostra o valor ao lado */
		slider: function (editor, opts) {
			opts = opts || {};
			var doc = editor.doc;
			var input = dom.create('input', {
				type: 'range', class: 'dt-slider', name: opts.name || null,
				min: opts.min === undefined ? 0 : opts.min, max: opts.max === undefined ? 100 : opts.max, step: opts.step || 1
			}, null, doc);
			var out = dom.create('output', { class: 'dt-slider-value' }, null, doc);
			var box = dom.create('div', { class: 'dt-slider-box' }, [input, out], doc);
			var f = field(editor, opts, box, input);
			var show = function () {
				out.textContent = input.value + (opts.unit || '');
			};
			input.addEventListener('input', show);
			f.getValue = function () {
				return parseFloat(input.value);
			};
			f.setValue = function (v) {
				input.value = v === undefined || v === null ? input.min : v;
				show();
			};
			f.setValue(opts.value);
			return f;
		},

		/**
		 * Agrupa campos num <form>. Enter envia (chama onSubmit(valores, form)).
		 * @param {Array} fields campos criados pelas funções acima (ou nós DOM soltos)
		 */
		form: function (editor, fields, opts) {
			opts = opts || {};
			var el = dom.create('form', { class: 'dt-form', novalidate: true }, null, editor.doc);
			var map = {};
			fields.forEach(function (f) {
				if (dom.isNode(f)) {
					el.appendChild(f);
				} else {
					el.appendChild(f.el);
					map[f.name] = f;
				}
			});
			var api = {
				el: el,
				fields: map,
				values: function () {
					var v = {};
					Object.keys(map).forEach(function (k) {
						v[k] = map[k].getValue();
					});
					return v;
				},
				setValues: function (v) {
					Object.keys(v || {}).forEach(function (k) {
						if (map[k]) {
							map[k].setValue(v[k]);
						}
					});
				},
				submit: function () {
					opts.onSubmit && opts.onSubmit(api.values(), api);
				}
			};
			el.addEventListener('submit', function (e) {
				e.preventDefault();
				api.submit();
			});
			return api;
		}
	};

	DText.ui.form = form;
})(window.DText);;

/* ---- ui/tabs.js ---- */
/**
 * DText.ui.Tabs — abas.
 *
 *   var tabs = new DText.ui.Tabs(editor, [
 *       { name: 'text', title: 'Text', icon: 'forecolor', content: nó | function () { return nó; } },
 *       { name: 'bg', title: 'Background', content: outroNó }
 *   ], { active: 'text', onChange: function (nome, tabs) {} });
 *   tabs.el; tabs.select('bg'); tabs.active
 *
 * Conteúdo em função é criado só quando a aba é aberta pela 1ª vez. Setas ←/→ trocam de aba.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	class Tabs {
		constructor(editor, tabs, opts) {
			this.editor = editor;
			this.o = opts = opts || {};
			this.tabs = [];
			var doc = editor.doc;
			var self = this;

			this.el = dom.create('div', { class: 'dt-tabs' }, null, doc);
			this.bar = dom.create('div', { class: 'dt-tabs-bar', role: 'tablist' }, null, doc);
			this.panels = dom.create('div', { class: 'dt-tabs-panels' }, null, doc);
			this.el.appendChild(this.bar);
			this.el.appendChild(this.panels);

			(tabs || []).forEach(function (t, i) {
				var name = t.name || String(i);
				var id = DText.utils.uid('dt-tab');
				var btn = dom.create('button', {
					type: 'button', class: 'dt-tab', role: 'tab', id: id,
					'aria-selected': 'false', tabindex: '-1'
				}, null, doc);
				if (t.icon) {
					btn.appendChild(DText.icons.element(t.icon, doc));
				}
				btn.appendChild(dom.create('span', null, editor.i18n(t.title || name), doc));
				var panel = dom.create('div', { class: 'dt-tab-panel dt-hidden', role: 'tabpanel', 'aria-labelledby': id }, null, doc);
				btn.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				btn.addEventListener('click', function () {
					self.select(name);
				});
				btn.addEventListener('keydown', function (e) {
					var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
					if (k) {
						e.preventDefault();
						var idx = (self.indexOf(self.active) + k + self.tabs.length) % self.tabs.length;
						self.select(self.tabs[idx].name);
						self.tabs[idx].button.focus();
					}
				});
				self.bar.appendChild(btn);
				self.panels.appendChild(panel);
				self.tabs.push({ name: name, button: btn, panel: panel, content: t.content, built: false });
			});

			this.select(opts.active !== undefined ? opts.active : this.tabs.length ? this.tabs[0].name : null, true);
		}

		indexOf(name) {
			for (var i = 0; i < this.tabs.length; i++) {
				if (this.tabs[i].name === name) {
					return i;
				}
			}
			return -1;
		}

		select(name, silent) {
			var self = this;
			var found = false;
			this.tabs.forEach(function (t) {
				var on = t.name === name;
				found = found || on;
				t.button.setAttribute('aria-selected', on ? 'true' : 'false');
				t.button.setAttribute('tabindex', on ? '0' : '-1');
				t.button.classList.toggle('dt-active', on);
				t.panel.classList.toggle('dt-hidden', !on);
				if (on && !t.built) {
					t.built = true;
					var c = typeof t.content === 'function' ? t.content(self) : t.content;
					if (typeof c === 'string') {
						t.panel.innerHTML = c;
					} else if (c) {
						t.panel.appendChild(c);
					}
				}
			});
			if (!found) {
				return this;
			}
			this.active = name;
			if (!silent && this.o.onChange) {
				this.o.onChange(name, this);
			}
			return this;
		}
	}

	DText.ui.Tabs = Tabs;
})(window.DText);;

/* ---- ui/color-picker.js ---- */
/**
 * DText.ui.ColorPicker — paleta de cores + cores recentes + campo hex/rgb + "remover cor".
 *
 *   var cp = new DText.ui.ColorPicker(editor, {
 *       value: '#ff0000',
 *       colors: editor.o.colors,          // padrão: opção `colors`
 *       removeLabel: 'Remove color',      // false esconde o botão
 *       onChange: function (cor, picker) {}   // '#rrggbb' ou null (remover)
 *   });
 *   editor.popup.open(alvo, cp.el);
 *
 * Exemplo (aplicar cor de texto na seleção):
 *   editor.popup.open(botao, new DText.ui.ColorPicker(editor, { onChange: function (c) {
 *       editor.popup.close();   // restaura a seleção
 *       editor.s.commitStyle({ style: { color: c || '' } }, c ? {} : { mode: 'remove' });
 *   }}).el);
 *
 * Utilitários: DText.ui.ColorPicker.normalize('rgb(255,0,0)') -> '#ff0000' (null se inválida);
 *              DText.ui.ColorPicker.recent() / addRecent('#123456').
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var RECENT_KEY = 'dtext-recent-colors';
	var RECENT_MAX = 10;

	DText.config.define({
		/** Paleta: array de cores ou objeto { grupo: [cores] } (10 por linha) */
		colors: {
			greyscale: ['#000000', '#434343', '#666666', '#999999', '#b7b7b7', '#cccccc', '#d9d9d9', '#efefef', '#f3f3f3', '#ffffff'],
			palette: ['#980000', '#ff0000', '#ff9900', '#ffff00', '#00ff00', '#00ffff', '#4a86e8', '#0000ff', '#9900ff', '#ff00ff'],
			full: [
				'#e6b8af', '#f4cccc', '#fce5cd', '#fff2cc', '#d9ead3', '#d0e0e3', '#c9daf8', '#cfe2f3', '#d9d2e9', '#ead1dc',
				'#dd7e6b', '#ea9999', '#f9cb9c', '#ffe599', '#b6d7a8', '#a2c4c9', '#a4c2f4', '#9fc5e8', '#b4a7d6', '#d5a6bd',
				'#cc4125', '#e06666', '#f6b26b', '#ffd966', '#93c47d', '#76a5af', '#6d9eeb', '#6fa8dc', '#8e7cc3', '#c27ba0',
				'#a61c00', '#cc0000', '#e69138', '#f1c232', '#6aa84f', '#45818e', '#3c78d8', '#3d85c6', '#674ea7', '#a64d79',
				'#85200c', '#990000', '#b45f06', '#bf9000', '#38761d', '#134f5c', '#1155cc', '#0b5394', '#351c75', '#741b47',
				'#5b0f00', '#660000', '#783f04', '#7f6000', '#274e13', '#0c343d', '#1c4587', '#073763', '#20124d', '#4c1130'
			]
		}
	});

	function hex2(n) {
		var s = Math.max(0, Math.min(255, Math.round(n))).toString(16);
		return s.length === 1 ? '0' + s : s;
	}

	/** '#abc' | '#aabbcc' | 'aabbcc' | 'rgb(1,2,3)' | 'rgba(1,2,3,1)' -> '#aabbcc' (ou null) */
	function normalize(color) {
		if (!color) {
			return null;
		}
		var c = String(color).trim().toLowerCase();
		var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(c);
		if (m) {
			var h = m[1];
			if (h.length === 3) {
				h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
			}
			return '#' + h;
		}
		m = /^rgba?\(\s*(\d+)\s*[, ]\s*(\d+)\s*[, ]\s*(\d+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/.exec(c);
		if (m) {
			if (m[4] !== undefined && parseFloat(m[4]) === 0) {
				return null; // transparente
			}
			return '#' + hex2(m[1]) + hex2(m[2]) + hex2(m[3]);
		}
		return null;
	}

	function recent() {
		try {
			var list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
			return Array.isArray(list) ? list.filter(normalize).slice(0, RECENT_MAX) : [];
		} catch (e) {
			return [];
		}
	}

	function addRecent(color) {
		color = normalize(color);
		if (!color) {
			return;
		}
		var list = recent().filter(function (c) {
			return c !== color;
		});
		list.unshift(color);
		try {
			localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX)));
		} catch (e) {
			// localStorage indisponível (modo privado etc.)
		}
	}

	class ColorPicker {
		constructor(editor, opts) {
			this.editor = editor;
			this.o = opts = opts || {};
			this.value = normalize(opts.value);
			var doc = editor.doc;
			var self = this;

			this.el = dom.create('div', { class: 'dt-color-picker' }, null, doc);

			// paleta
			var colors = opts.colors || editor.o.colors;
			var groups = Array.isArray(colors) ? [colors] : Object.keys(colors || {}).map(function (k) {
				return colors[k];
			});
			groups.forEach(function (g) {
				self.el.appendChild(self._grid(g, 'dt-color-grid'));
			});

			// recentes
			this.recentBox = dom.create('div', { class: 'dt-color-recent' }, null, doc);
			this.el.appendChild(this.recentBox);
			this._renderRecent();

			// campo personalizado
			var native = dom.create('input', { type: 'color', class: 'dt-color-native', 'aria-label': editor.i18n('Custom color'), title: editor.i18n('Custom color') }, null, doc);
			var input = dom.create('input', {
				type: 'text', class: 'dt-input dt-color-input', spellcheck: 'false',
				placeholder: '#rrggbb', 'aria-label': editor.i18n('Hex or rgb color')
			}, null, doc);
			var apply = dom.create('button', { type: 'button', class: 'dt-button dt-button-primary' }, editor.i18n('Apply'), doc);
			this.input = input;
			this.native = native;
			var row = dom.create('div', { class: 'dt-color-custom' }, [native, input, apply], doc);
			this.el.appendChild(row);

			var submit = function () {
				var c = normalize(input.value);
				if (!c) {
					input.classList.add('dt-invalid');
					input.setAttribute('aria-invalid', 'true');
					return;
				}
				self.choose(c);
			};
			input.addEventListener('input', function () {
				input.classList.remove('dt-invalid');
				input.removeAttribute('aria-invalid');
				var c = normalize(input.value);
				if (c) {
					native.value = c;
				}
			});
			input.addEventListener('keydown', function (e) {
				if (e.key === 'Enter') {
					e.preventDefault();
					submit();
				}
			});
			apply.addEventListener('click', submit);
			native.addEventListener('change', function () {
				self.choose(native.value);
			});

			if (opts.removeLabel !== false) {
				var rm = dom.create('button', { type: 'button', class: 'dt-button dt-color-remove' },
					[DText.icons.element('nocolor', doc), dom.create('span', null, editor.i18n(opts.removeLabel || 'Remove color'), doc)], doc);
				rm.addEventListener('click', function () {
					self.choose(null);
				});
				this.el.appendChild(rm);
			}

			this.setValue(this.value);
		}

		_grid(list, cls) {
			var editor = this.editor;
			var doc = editor.doc;
			var self = this;
			var grid = dom.create('div', { class: cls, role: 'group' }, null, doc);
			(list || []).forEach(function (c) {
				var color = normalize(c);
				if (!color) {
					return;
				}
				var sw = dom.create('button', {
					type: 'button',
					class: 'dt-swatch',
					title: color,
					'aria-label': color,
					'aria-pressed': 'false',
					'data-color': color,
					style: { backgroundColor: color }
				}, null, doc);
				sw.addEventListener('click', function () {
					self.choose(color);
				});
				grid.appendChild(sw);
			});
			return grid;
		}

		_renderRecent() {
			var list = recent();
			this.recentBox.innerHTML = '';
			this.recentBox.classList.toggle('dt-hidden', !list.length);
			if (list.length) {
				this.recentBox.appendChild(dom.create('div', { class: 'dt-color-title' }, this.editor.i18n('Recent colors'), this.editor.doc));
				this.recentBox.appendChild(this._grid(list, 'dt-color-grid'));
				this.setValue(this.value);
			}
		}

		/** Marca a cor atual (sem disparar onChange) */
		setValue(color) {
			this.value = normalize(color);
			var v = this.value;
			Array.prototype.forEach.call(this.el.querySelectorAll('.dt-swatch'), function (sw) {
				var on = sw.getAttribute('data-color') === v;
				sw.classList.toggle('dt-selected', on);
				sw.setAttribute('aria-pressed', on ? 'true' : 'false');
			});
			if (this.input) {
				this.input.value = v || '';
				this.native.value = v || '#000000';
			}
		}

		/** Escolhe uma cor (null = remover): guarda nas recentes e chama onChange */
		choose(color) {
			color = color === null ? null : normalize(color);
			if (color) {
				addRecent(color);
			}
			this.setValue(color);
			this._renderRecent();
			this.o.onChange && this.o.onChange(color, this);
		}
	}

	ColorPicker.normalize = normalize;
	ColorPicker.recent = recent;
	ColorPicker.addRecent = addRecent;
	DText.ui.ColorPicker = ColorPicker;
})(window.DText);;

/* ---- ui/messages.js ---- */
/**
 * editor.message — avisos rápidos (toasts) no canto inferior do editor.
 *
 *   editor.message.info('Texto');                // some em 3 s
 *   editor.message.success('Salvo', 5000);
 *   editor.message.error('Falhou', 0);           // 0 = só fecha ao clicar
 *   editor.message.warning('Atenção');
 *   editor.message.show('Texto', 'info', 3000);  // devolve o elemento
 *   editor.message.clear();
 *
 * Os textos passam por editor.i18n. Clique no aviso para fechar.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	class Messages {
		constructor(editor) {
			this.editor = editor;
			this.box = dom.create('div', { class: 'dt-messages', role: 'status', 'aria-live': 'polite' }, null, editor.doc);
			editor.container.appendChild(this.box);
		}

		show(text, type, ms) {
			var editor = this.editor;
			type = type || 'info';
			var el = dom.create('div', {
				class: 'dt-message dt-message-' + type,
				role: type === 'error' ? 'alert' : null,
				title: editor.i18n('Close')
			}, editor.i18n(String(text)), editor.doc);
			var self = this;
			var close = function () {
				self.remove(el);
			};
			el.addEventListener('click', close);
			this.box.appendChild(el);
			ms = ms === undefined ? 3000 : ms;
			if (ms > 0) {
				el._dtTimer = setTimeout(close, ms);
			}
			editor.events.fire('message', text, type);
			return el;
		}

		info(text, ms) {
			return this.show(text, 'info', ms);
		}

		success(text, ms) {
			return this.show(text, 'success', ms);
		}

		error(text, ms) {
			return this.show(text, 'error', ms);
		}

		warning(text, ms) {
			return this.show(text, 'warning', ms);
		}

		remove(el) {
			clearTimeout(el._dtTimer);
			el.classList.add('dt-message-out');
			setTimeout(function () {
				dom.remove(el);
			}, 200);
		}

		clear() {
			Array.prototype.slice.call(this.box.children).forEach(this.remove, this);
		}

		destroy() {
			Array.prototype.forEach.call(this.box.children, function (el) {
				clearTimeout(el._dtTimer);
			});
			dom.remove(this.box);
		}
	}

	DText.ui.Messages = Messages;
	DText.ui.lazy('message', function (editor) {
		return new Messages(editor);
	});
})(window.DText);;

/* ---- ui/context-menu.js ---- */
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
})(window.DText);;

/* ---- ui/statusbar.js ---- */
/**
 * API da barra de status (editor.statusbar continua sendo o <div class="dt-statusbar">).
 *
 *   editor.statusbar.add(elemento, 'left' | 'right')   // padrão 'left'; devolve o elemento
 *   editor.statusbar.remove(elemento)
 *
 * editor.statusbar.appendChild(...) continua funcionando (código das fases anteriores).
 * A barra fica oculta enquanto estiver vazia.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	function side(editor, name) {
		var bar = editor.statusbar;
		var cls = 'dt-statusbar-' + name;
		var box = bar.querySelector(':scope > .' + cls);
		if (!box) {
			box = dom.create('div', { class: cls }, null, editor.doc);
			if (name === 'left') {
				dom.prepend(bar, box);
			} else {
				bar.appendChild(box);
			}
		}
		return box;
	}

	DText.ui.hooks.beforePlugins.push(function (editor) {
		var bar = editor.statusbar;
		bar.add = function (el, where) {
			if (typeof el === 'string') {
				el = dom.create('span', null, el, editor.doc);
			}
			side(editor, where === 'right' ? 'right' : 'left').appendChild(el);
			return el;
		};
		bar.remove = function (el) {
			if (el === undefined) {
				return dom.remove(bar); // compatível com Element.remove()
			}
			dom.remove(el);
			['left', 'right'].forEach(function (n) {
				var box = bar.querySelector(':scope > .dt-statusbar-' + n);
				if (box && !box.childNodes.length) {
					dom.remove(box);
				}
			});
		};
	});
})(window.DText);;

/* ---- plugins/bold.js ---- */
/**
 * Plugin "bold": comandos de formatação inline básicos e os atalhos Ctrl/Cmd+B/I/U.
 *
 *   editor.execCommand('bold');          // <strong>
 *   editor.execCommand('italic');        // <em>
 *   editor.execCommand('underline');     // <u>
 *   editor.execCommand('strikethrough'); // <s>
 *   editor.execCommand('subscript');     // <sub> (remove <sup>)
 *   editor.execCommand('superscript');   // <sup> (remove <sub>)
 *
 * As tags podem ser trocadas pela opção `formatTags` (ex.: { bold: 'b' }).
 * O plugin completo de atalhos (configuráveis) vem na fase 5.
 */
(function (DText) {
	'use strict';

	DText.config.define({
		/** Tag usada por cada comando de formatação inline */
		formatTags: {
			bold: 'strong',
			italic: 'em',
			underline: 'u',
			strikethrough: 's',
			subscript: 'sub',
			superscript: 'sup'
		}
	});

	var OPPOSITE = { subscript: 'superscript', superscript: 'subscript' };
	var KEYS = { b: 'bold', i: 'italic', u: 'underline' };

	DText.plugins.add('bold', function (editor) {
		var tags = DText.utils.extend({}, DText.defaults.formatTags, editor.o.formatTags || {});

		Object.keys(tags).forEach(function (name) {
			editor.registerCommand(name, {
				exec: function () {
					var style = { element: tags[name] };
					var other = OPPOSITE[name];
					if (other && !editor.s.isActive(style)) {
						editor.s.commitStyle({ element: tags[other] }, { mode: 'remove' });
					}
					editor.s.commitStyle(style);
				},
				isActive: function () {
					return editor.s.isActive({ element: tags[name] });
				}
			});
		});

		editor.events.on('keydown.dtbold', function (e) {
			if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) {
				return;
			}
			var cmd = KEYS[String(e.key).toLowerCase()];
			if (cmd) {
				editor.execCommand(cmd);
				return false;
			}
		});

		return function () {
			editor.events.off('.dtbold');
		};
	});
})(window.DText);;

/* ---- plugins/format-block.js ---- */
/**
 * Plugin "formatblock": troca a tag dos blocos selecionados.
 *
 *   editor.execCommand('formatblock', 'h2');  // alterna h2 <-> p
 *   editor.execCommand('formatblock', 'p');
 *   editor.execCommand('formatblock', 'blockquote' | 'pre' | 'h1'...'h6');
 */
(function (DText) {
	'use strict';

	DText.plugins.add('formatblock', function (editor) {
		editor.registerCommand('formatblock', {
			exec: function (cmd, value) {
				var tag = String(value || 'p').replace(/[<>]/g, '').toLowerCase();
				editor.s.commitStyle({ element: tag, block: true });
			},
			isActive: function (cmd, value) {
				return editor.s.isActive({ element: String(value || 'p').toLowerCase(), block: true });
			}
		});
	});
})(window.DText);;

/* ---- plugins/select-all.js ---- */
/**
 * Plugin "selectall": editor.execCommand('selectall') seleciona todo o conteúdo.
 */
(function (DText) {
	'use strict';

	DText.plugins.add('selectall', function (editor) {
		editor.registerCommand('selectall', function () {
			editor.s.selectAll();
		});
	});
})(window.DText);;

/* ---- plugins/remove-format.js ---- */
/**
 * Plugin "removeformat": editor.execCommand('removeformat') tira a formatação inline
 * (negrito, itálico, spans com estilo, font...) da seleção. Links são mantidos.
 */
(function (DText) {
	'use strict';

	DText.plugins.add('removeformat', function (editor) {
		editor.registerCommand('removeformat', function () {
			editor.s.removeFormat();
		});
	});
})(window.DText);;

/* ---- plugins/helpers.js ---- */
/**
 * DText.helpers — utilitários compartilhados pelos plugins da fase 4.
 *
 *   DText.helpers.removeStyleProp(editor, 'color')     // tira uma propriedade CSS inline da seleção
 *   DText.helpers.inlineValue(editor, 'fontSize')      // valor inline mais próximo do cursor ('' se nenhum)
 *   DText.helpers.topBlocks(editor, isContainer)       // blocos selecionados "subidos" até o filho de um contêiner
 *   DText.helpers.groupSiblings(nós)                    // agrupa nós irmãos contíguos
 *   DText.helpers.isContainer(el, editor)              // área, coluna (.dt-col) ou caixa de destaque
 *   DText.helpers.defaultBlock(editor)                  // tag padrão de parágrafo (opção enter)
 *   DText.helpers.insertBlock(editor, nó, range)        // insere um bloco (figura, galeria...) depois do bloco do cursor
 *   DText.helpers.pickImages(editor, {multiple})        // chama a opção imageBrowser (uploader do CMS) → Promise<[{url, thumb, alt}]>
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var Style = DText.Style;

	var helpers = {
		/** Tag padrão de bloco */
		defaultBlock: function (editor) {
			return editor.o.enter && editor.o.enter !== 'br' ? editor.o.enter : 'p';
		},

		/** Contêineres que podem receber blocos soltos: a área, colunas e caixas de destaque */
		isContainer: function (el, editor) {
			return el === editor.area || (dom.isElement(el) && (el.classList.contains('dt-col') || el.classList.contains('dt-callout') || el.classList.contains('dt-collapse-body')));
		},

		/**
		 * Blocos selecionados, cada um trocado pelo ancestral que é filho direto de um contêiner.
		 * @param {Editor} editor
		 * @param {function(Element): boolean} [isContainer] padrão: helpers.isContainer
		 */
		topBlocks: function (editor, isContainer) {
			isContainer = isContainer || function (el) {
				return helpers.isContainer(el, editor);
			};
			var res = [];
			editor.s.getSelectedBlocks(true).forEach(function (b) {
				var n = b;
				while (n && n !== editor.area && !isContainer(n.parentNode)) {
					n = n.parentNode;
				}
				if (n && n !== editor.area && res.indexOf(n) === -1) {
					res.push(n);
				}
			});
			// descarta os que estão dentro de outro da lista
			return res.filter(function (n) {
				return !res.some(function (o) {
					return o !== n && dom.contains(o, n);
				});
			});
		},

		/** [[a, b], [d]] — grupos de irmãos contíguos (ignora textos só de espaço entre eles) */
		groupSiblings: function (nodes) {
			var groups = [];
			nodes.forEach(function (n) {
				var g = groups[groups.length - 1];
				if (g) {
					var last = g[g.length - 1];
					var p = n.previousSibling;
					while (p && dom.isText(p) && !/\S/.test(p.nodeValue)) {
						p = p.previousSibling;
					}
					if (last.parentNode === n.parentNode && p === last) {
						g.push(n);
						return;
					}
				}
				groups.push([n]);
			});
			return groups;
		},

		/** Valor inline de uma propriedade CSS no ancestral mais próximo do cursor (dentro do bloco) */
		inlineValue: function (editor, prop) {
			var node = editor.s.current();
			if (!node) {
				return '';
			}
			var block = dom.closestBlock(node, editor.area) || editor.area;
			for (var n = node; n && n !== block; n = n.parentNode) {
				if (dom.isElement(n) && n.style && n.style[prop]) {
					return n.style[prop];
				}
			}
			return '';
		},

		/**
		 * Remove uma propriedade CSS inline (ex.: 'color') dos elementos que envolvem a seleção.
		 * Os elementos são divididos para que só a parte selecionada perca o estilo.
		 */
		removeStyleProp: function (editor, prop) {
			var s = editor.s;
			var has = function (n) {
				return !!(n.style && n.style[prop]);
			};
			if (s.isCollapsed()) {
				if (s._ancestors(s.range.startContainer, has).length) {
					s._exit(has);
				}
				return;
			}
			s.preserve(function (m) {
				var texts = s._markedTexts(m);
				var list = [];
				texts.forEach(function (t) {
					s._ancestors(t.parentNode, has).forEach(function (el) {
						if (list.indexOf(el) === -1) {
							list.push(el);
						}
					});
				});
				list.forEach(function (el) {
					s._splitOut(el, texts, m);
					el.style[prop] = '';
					Style.cleanAttrs(el);
					Style.unwrapBareSpan(el);
				});
				texts.forEach(function (t) {
					if (t.isConnected) {
						s.normalizeInline(s._inlineRoot(t));
					}
				});
			});
		},

		/** Cria um parágrafo vazio (<p><br></p>) */
		emptyBlock: function (editor) {
			return dom.create(helpers.defaultBlock(editor), null, editor.doc.createElement('br'), editor.doc);
		},

		/**
		 * Insere um elemento de bloco na posição do cursor: substitui um parágrafo vazio ou entra depois
		 * do bloco atual (subindo até o filho da área/coluna/caixa). Garante um parágrafo depois.
		 * @param {Range} [range] posição salva (ex.: antes de abrir um diálogo)
		 */
		insertBlock: function (editor, node, range) {
			var s = editor.s;
			if (range && range.startContainer.isConnected && dom.contains(editor.area, range.startContainer)) {
				s.select(range);
			}
			s._ensure();
			var block = s.getSelectedBlocks(true)[0];
			var n = block;
			while (n && n !== editor.area && !helpers.isContainer(n.parentNode, editor) && !dom.isTag(n.parentNode, ['td', 'th'])) {
				n = n.parentNode;
			}
			if (!n || n === editor.area) {
				editor.area.appendChild(node);
			} else if (dom.isEmpty(n) && dom.isTag(n, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])) {
				n.parentNode.replaceChild(node, n);
			} else {
				dom.after(n, node);
			}
			var next = node.nextElementSibling;
			if (!next || !dom.isTag(next, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol'])) {
				next = helpers.emptyBlock(editor);
				dom.after(node, next);
			}
			s.setCursorIn(next, true);
			return node;
		},

		/**
		 * Abre o seletor de imagens do CMS (opção imageBrowser). Devolve Promise com a lista
		 * [{url, thumb, alt}] (vazia se cancelado) ou null se a opção não existe.
		 */
		/** Há como escolher imagens do computador/servidor? (uploader do CMS ou o do DText) */
		hasImagePicker: function (editor) {
			return typeof editor.o.imageBrowser === 'function' || !!(DText.upload && DText.upload.canUpload(editor));
		},

		pickImages: function (editor, opts) {
			var fn = editor.o.imageBrowser;
			if (typeof fn !== 'function') {
				// sem uploader do CMS: usa o uploader do DText (opção imageUploadUrl)
				if (DText.upload && DText.upload.canUpload(editor)) {
					fn = function (ed, o) {
						return DText.upload.dialog(ed, o);
					};
				} else {
					return null;
				}
			}
			return Promise.resolve(fn(editor, opts || {})).then(function (list) {
				list = Array.isArray(list) ? list : (list ? [list] : []);
				return list.map(function (x) {
					return typeof x === 'string' ? { url: x } : x;
				}).filter(function (x) {
					return x && x.url;
				});
			});
		},

		/** Lê uma variável CSS do tema do editor (ex.: '--dt-accent') */
		themeVar: function (editor, name, fallback) {
			try {
				var v = editor.win.getComputedStyle(editor.container).getPropertyValue(name).trim();
				return v || fallback;
			} catch (e) {
				return fallback;
			}
		},
		/** Bloco vazio ganha <br> (para ter altura e aceitar o cursor) */
		fillEmpty: function (block) {
			if (block && dom.isEmpty(block) && !block.querySelector('br,img,iframe,input,hr,table')) {
				block.innerHTML = '';
				block.appendChild(block.ownerDocument.createElement('br'));
			}
			return block;
		},

		/** Remove elementos inline que ficaram sem conteúdo (ex.: <b></b> depois de dividir um bloco) */
		dropEmptyInline: function (root) {
			Array.prototype.slice.call(root.querySelectorAll('b,strong,i,em,u,s,strike,del,sub,sup,span,font,mark,code,a')).reverse().forEach(function (el) {
				if (!el.firstChild || (dom.isEmpty(el) && !el.querySelector('br,img,iframe,input'))) {
					if (!el.firstChild || !/\S/.test(el.textContent.replace(dom.INVISIBLE_SPACE_REG, ''))) {
						dom.unwrap(el);
					}
				}
			});
		},

		/**
		 * Divide o bloco na posição do range: o que vem depois do cursor vai para um bloco novo (mesma tag e atributos, sem id),
		 * inserido logo depois. Devolve o bloco novo. Os dois lados vazios recebem <br>.
		 */
		splitBlock: function (editor, block, range) {
			var doc = editor.doc;
			var r = doc.createRange();
			r.setStart(range.startContainer, range.startOffset);
			r.setEnd(block, block.childNodes.length);
			var frag = r.extractContents();
			var next = block.cloneNode(false);
			next.removeAttribute('id');
			next.appendChild(frag);
			block.parentNode.insertBefore(next, block.nextSibling);
			helpers.dropEmptyInline(block);
			helpers.dropEmptyInline(next);
			// <br> final que sobrou sozinho no 1º bloco não conta
			helpers.fillEmpty(block);
			helpers.fillEmpty(next);
			return next;
		},

		/** Bloco "de topo" do cursor: sobe até o filho direto da área, coluna, caixa ou corpo recolhível */
		topBlockOf: function (editor, node) {
			var n = node;
			while (n && n !== editor.area && !helpers.isContainer(n.parentNode, editor)) {
				n = n.parentNode;
			}
			return n === editor.area ? null : n;
		},

		/**
		 * Insere um fragmento (HTML colado) no cursor sem criar blocos dentro de blocos:
		 * só inline → entra no meio do texto; com blocos → divide o parágrafo atual e os blocos entram entre as duas partes.
		 * Em item de lista, célula de tabela e <pre>, os blocos viram linhas (<br>).
		 */
		insertFragment: function (editor, frag) {
			var s = editor.s;
			var doc = editor.doc;
			s._ensure();
			var r = s.range;
			if (!r.collapsed) {
				r.deleteContents();
				r.collapse(true);
			}
			var kids = Array.prototype.slice.call(frag.childNodes);
			var hasBlock = kids.some(function (n) {
				return dom.isBlock(n);
			});
			if (!kids.length) {
				return null;
			}
			var cur = s.current();
			var block = cur && (cur.nodeType === 1 ? cur : cur.parentNode);
			block = block ? dom.closestBlock(block, editor.area) : null;
			var inLine = block && (dom.isTag(block, ['li', 'td', 'th', 'pre']) || dom.closest(block, ['li', 'td', 'th', 'pre'], editor.area));

			// um único parágrafo colado: entra como texto do parágrafo atual
			if (hasBlock && kids.length === 1 && dom.isTag(kids[0], ['p', 'div']) && !kids[0].querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,figure')) {
				var only = kids[0];
				frag = doc.createDocumentFragment();
				while (only.firstChild) {
					frag.appendChild(only.firstChild);
				}
				hasBlock = false;
			}
			if (!hasBlock || inLine) {
				if (hasBlock) {
					// blocos viram linhas
					var flat = doc.createDocumentFragment();
					kids.forEach(function (n, i) {
						if (i) {
							flat.appendChild(doc.createElement('br'));
						}
						if (dom.isBlock(n)) {
							while (n.firstChild) {
								flat.appendChild(n.firstChild);
							}
						} else {
							flat.appendChild(n);
						}
					});
					frag = flat;
				}
				return s.insertNode(frag);
			}

			// agrupa inline solto do fragmento em <p>
			var tag = helpers.defaultBlock(editor);
			var blocks = [];
			var pending = null;
			kids.forEach(function (n) {
				if (dom.isBlock(n)) {
					pending = null;
					blocks.push(n);
				} else if (!(dom.isText(n) && !/\S/.test(n.nodeValue))) {
					if (!pending) {
						pending = doc.createElement(tag);
						blocks.push(pending);
					}
					pending.appendChild(n);
				}
			});

			var top = block ? helpers.topBlockOf(editor, block) : null;
			var last = null;
			// cursor entre blocos (na área ou num contêiner): os blocos entram ali mesmo
			var rc = s.range.startContainer;
			if (rc === editor.area || (rc.nodeType === 1 && helpers.isContainer(rc, editor))) {
				var ref = rc.childNodes[s.range.startOffset] || null;
				blocks.forEach(function (b) {
					rc.insertBefore(b, ref);
					last = b;
				});
				top = 'done';
			}
			if (top === 'done') {
				// já inserido
			} else if (!top) {
				// área vazia ou cursor solto
				var parent = cur && cur !== editor.area && helpers.isContainer(cur, editor) ? cur : editor.area;
				blocks.forEach(function (b) {
					parent.appendChild(b);
					last = b;
				});
			} else {
				var second = helpers.splitBlock(editor, top, s.range);
				var plain = function (el) {
					return el && dom.isTag(el, ['p', 'div']) && !el.querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,figure,pre');
				};
				var textBlock = function (el) {
					return dom.isTag(el, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote']);
				};
				var topEmpty = dom.isEmpty(top) && !top.querySelector('img,iframe,input');
				var secondEmpty = dom.isEmpty(second) && !second.querySelector('img,iframe,input');
				blocks.forEach(function (b) {
					second.parentNode.insertBefore(b, second);
				});
				// 1º parágrafo colado continua a linha do cursor
				if (!topEmpty && textBlock(top) && plain(blocks[0])) {
					var head = blocks.shift();
					if (dom.isTag(top.lastChild, 'br')) {
						top.removeChild(top.lastChild);
					}
					while (head.firstChild) {
						top.appendChild(head.firstChild);
					}
					dom.remove(head);
				}
				last = blocks.length ? blocks[blocks.length - 1] : top;
				var anchor = null;
				// o que estava depois do cursor continua no último parágrafo colado
				if (!secondEmpty && textBlock(second) && (plain(last) || (last === top && textBlock(top)))) {
					if (dom.isTag(last.lastChild, 'br')) {
						last.removeChild(last.lastChild);
					}
					anchor = last.lastChild;
					while (second.firstChild) {
						last.appendChild(second.firstChild);
					}
					dom.remove(second);
					secondEmpty = true;
					if (!anchor) {
						anchor = last; // cursor no início do último bloco
					}
				}
				if (topEmpty && top.parentNode) {
					dom.remove(top);
				}
				if (secondEmpty && second.parentNode && second.nextSibling) {
					dom.remove(second);
				} else if (secondEmpty && second.parentNode && plain(last) && last !== top) {
					dom.remove(second);
				}
				if (anchor === last) {
					s.setCursorIn(last, true);
					return last;
				}
				if (anchor) {
					s.setCursorAfter(anchor);
					return last;
				}
			}
			if (last) {
				if (last.getAttribute && last.getAttribute('contenteditable') === 'false' || dom.isTag(last, ['table', 'hr', 'figure', 'ul', 'ol'])) {
					if (!last.nextElementSibling) {
						dom.after(last, helpers.emptyBlock(editor));
					}
					if (dom.isTag(last, ['ul', 'ol']) && last.lastElementChild) {
						s.setCursorIn(last.lastElementChild, false);
					} else {
						s.setCursorIn(last.nextElementSibling, true);
					}
				} else {
					s.setCursorIn(last, false);
				}
			}
			return last;
		}
	};

	DText.helpers = helpers;
})(window.DText);;

/* ---- plugins/history.js ---- */
/**
 * Plugin "history": desfazer / refazer (Ctrl+Z, Ctrl+Y ou Ctrl+Shift+Z).
 *
 *   editor.execCommand('undo');   editor.execCommand('redo');
 *   editor.history.canUndo() · canRedo() · clear() · snapshot()   // snapshot() grava o estado atual já
 *
 * Funciona por "fotos" do conteúdo (HTML da área + posição do cursor):
 *   - cada comando (negrito, inserir tabela…) vira um passo;
 *   - a digitação vira um passo a cada pausa (opção history.delay, ms);
 *   - editor.value = '…' (carregar outra notícia) zera o histórico.
 * Opção history: { maxDepth: 100, delay: 700 }.
 */
(function (DText) {
	'use strict';

	var u = DText.utils;

	DText.config.define({
		history: { maxDepth: 100, delay: 700 }
	});

	/** Caminho de índices da área até o nó */
	function pathOf(root, node) {
		var path = [];
		while (node && node !== root) {
			var p = node.parentNode;
			if (!p) {
				return null;
			}
			path.unshift(Array.prototype.indexOf.call(p.childNodes, node));
			node = p;
		}
		return node === root ? path : null;
	}

	function nodeAt(root, path) {
		var n = root;
		for (var i = 0; i < path.length; i++) {
			if (!n.childNodes[path[i]]) {
				return null;
			}
			n = n.childNodes[path[i]];
		}
		return n;
	}

	DText.plugins.add('history', function (editor) {
		var o = u.extend({}, DText.defaults.history, editor.o.history || {});
		var area = editor.area;
		var undoStack = [];
		var redoStack = [];
		var current = null;
		var restoring = false;

		var selection = function () {
			if (!editor.s.isInsideEditor()) {
				return null;
			}
			var r = editor.s.range;
			var sp = pathOf(area, r.startContainer);
			var ep = pathOf(area, r.endContainer);
			return sp && ep ? { sp: sp, so: r.startOffset, ep: ep, eo: r.endOffset } : null;
		};

		var take = function () {
			return { html: area.innerHTML, value: editor.value, sel: selection() };
		};

		var changed = function () {
			editor.events.fire('historyChange', api);
		};

		/** Grava o estado atual se mudou desde o último passo */
		var record = function () {
			if (restoring || editor.isDestroyed) {
				return false;
			}
			var snap = take();
			if (current && snap.value === current.value) {
				current.sel = snap.sel || current.sel; // só o cursor mudou
				return false;
			}
			if (current) {
				undoStack.push(current);
				if (undoStack.length > o.maxDepth) {
					undoStack.shift();
				}
			}
			current = snap;
			redoStack = [];
			changed();
			return true;
		};

		var pending = u.debounce(record, o.delay);

		var restore = function (snap) {
			restoring = true;
			editor.popup && editor.popup.close(true);
			area.innerHTML = snap.html;
			Array.prototype.forEach.call(area.querySelectorAll('.dt-selected'), function (n) {
				n.classList.remove('dt-selected');
			});
			if (snap.sel) {
				var sn = nodeAt(area, snap.sel.sp);
				var en = nodeAt(area, snap.sel.ep);
				if (sn && en) {
					try {
						var r = editor.doc.createRange();
						r.setStart(sn, Math.min(snap.sel.so, sn.nodeType === 3 ? sn.length : sn.childNodes.length));
						r.setEnd(en, Math.min(snap.sel.eo, en.nodeType === 3 ? en.length : en.childNodes.length));
						area.focus({ preventScroll: true });
						editor.s.select(r);
					} catch (e) {
						// posição antiga inválida: só foca
					}
				}
			}
			current = { html: snap.html, value: editor.value, sel: snap.sel };
			// as mutações acima chegam ao observer depois; libera em seguida
			setTimeout(function () {
				restoring = false;
			}, 0);
			editor.synchronize();
			changed();
		};

		var flush = function () {
			pending.cancel ? pending.cancel() : null;
			record();
		};

		var api = editor.history = {
			undo: function () {
				flush();
				if (!undoStack.length) {
					return false;
				}
				redoStack.push(current);
				restore(undoStack.pop());
				return true;
			},
			redo: function () {
				flush();
				if (!redoStack.length) {
					return false;
				}
				undoStack.push(current);
				restore(redoStack.pop());
				return true;
			},
			canUndo: function () {
				return undoStack.length > 0 || (!!current && !restoring && editor.value !== current.value);
			},
			canRedo: function () {
				return redoStack.length > 0;
			},
			clear: function () {
				undoStack = [];
				redoStack = [];
				current = take();
				changed();
			},
			snapshot: flush
		};

		editor.registerCommand('undo', {
			exec: function () {
				return api.undo();
			}
		});
		editor.registerCommand('redo', {
			exec: function () {
				return api.redo();
			}
		});

		// mudanças no conteúdo (digitação, colar, arrastar…): um passo por pausa
		var observer = new editor.win.MutationObserver(function () {
			if (!restoring) {
				pending();
			}
		});
		observer.observe(area, { childList: true, subtree: true, characterData: true, attributes: true });

		// comandos: o que vinha sendo digitado vira um passo; o comando vira outro
		editor.events.on('beforeCommand.dthistory', function (name) {
			if (name !== 'undo' && name !== 'redo') {
				flush();
			}
		});
		editor.events.on('afterCommand.dthistory', function (name) {
			if (name !== 'undo' && name !== 'redo') {
				// diálogos inserem depois; o observer cuida disso
				flush();
			}
		});
		editor.events.on('afterSetValue.dthistory', function () {
			if (!restoring && !editor._keepHistory) {
				api.clear();
			}
		});
		editor.events.on('blur.dthistory', flush);

		editor.events.on('keydown.dthistory', function (e) {
			if (!(e.ctrlKey || e.metaKey) || e.altKey) {
				return;
			}
			var k = String(e.key).toLowerCase();
			if (k === 'z' && !e.shiftKey) {
				editor.execCommand('undo');
				return false;
			}
			if (k === 'y' || (k === 'z' && e.shiftKey)) {
				editor.execCommand('redo');
				return false;
			}
		});
		// desfazer pelo menu do navegador
		editor.events.on('beforeinput.dthistory', function (e) {
			if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
				editor.execCommand(e.inputType === 'historyUndo' ? 'undo' : 'redo');
				return false;
			}
		});

		current = take();

		return function () {
			observer.disconnect();
			editor.events.off('.dthistory');
			delete editor.history;
		};
	});

	DText.config.control('undo', {
		command: 'undo', icon: 'undo', tooltip: 'Undo (Ctrl+Z)',
		isActive: function () {
			return false;
		},
		isDisabled: function (editor) {
			return !editor.history || !editor.history.canUndo();
		}
	});
	DText.config.control('redo', {
		command: 'redo', icon: 'redo', tooltip: 'Redo (Ctrl+Y)',
		isActive: function () {
			return false;
		},
		isDisabled: function (editor) {
			return !editor.history || !editor.history.canRedo();
		}
	});
})(window.DText);;

/* ---- plugins/font.js ---- */
/**
 * Plugin "font": família e tamanho da fonte (span com style inline).
 *
 *   editor.execCommand('fontname', 'Georgia,serif');   // '' ou null remove
 *   editor.execCommand('fontsize', '18px');            // '' ou null remove
 *   editor.execCommand('fontsize', 'increase');        // próximo tamanho da lista
 *   editor.execCommand('fontsize', 'decrease');
 *
 * Opções: fonts ({ 'valor CSS': 'Rótulo' }), fontSizes (array de tamanhos CSS).
 * Botões: 'font' (lista, rótulo fixo "Fonte"), 'fontsizedown' (A−) e 'fontsizeup' (A+) — passos da lista fontSizes;
 * 'fontsizepx' (ao lado do A+): mostra o tamanho atual em px; abre um campo para digitar qualquer tamanho + a lista fontSizes.
 * 'fontsize' (lista completa de tamanhos) continua disponível para quem quiser pôr na toolbar.
 */
(function (DText) {
	'use strict';

	var H = DText.helpers;
	var dom = DText.dom;

	DText.config.define({
		/** Fontes do botão "Fonte": { 'família CSS': 'rótulo' } */
		fonts: {
			'Arial,Helvetica,sans-serif': 'Arial',
			'Georgia,serif': 'Georgia',
			'Impact,Charcoal,sans-serif': 'Impact',
			'Tahoma,Geneva,sans-serif': 'Tahoma',
			"'Times New Roman',Times,serif": 'Times New Roman',
			'Verdana,Geneva,sans-serif': 'Verdana',
			"'Courier New',Courier,monospace": 'Courier New'
		},
		/** Tamanhos do botão "Tamanho da fonte" */
		fontSizes: ['8px', '9px', '10px', '11px', '12px', '14px', '16px', '18px', '20px', '22px', '24px', '28px', '32px', '36px', '40px', '48px', '60px', '72px']
	});

	/** 'Georgia, serif' e "Georgia,serif" comparam iguais */
	function sameFont(a, b) {
		var n = function (s) {
			return String(s || '').replace(/["']/g, '').replace(/\s*,\s*/g, ',').trim().toLowerCase();
		};
		return n(a) === n(b);
	}

	function apply(editor, prop, value) {
		if (!value) {
			H.removeStyleProp(editor, prop);
			return;
		}
		var style = {};
		style[prop] = value;
		editor.s.commitStyle({ style: style }, { mode: 'apply' });
	}

	/** Tamanho atual em px (computado) no cursor */
	function currentPx(editor) {
		var node = editor.s.current();
		var el = node && (node.nodeType === 1 ? node : node.parentNode);
		if (!el) {
			return 16;
		}
		return parseFloat(editor.win.getComputedStyle(el).fontSize) || 16;
	}

	DText.plugins.add('font', function (editor) {
		var sizes = editor.o.fontSizes || [];

		editor.registerCommand('fontname', {
			exec: function (cmd, value) {
				apply(editor, 'fontFamily', value);
			},
			isActive: function (cmd, value) {
				var cur = H.inlineValue(editor, 'fontFamily');
				return value === undefined ? !!cur : sameFont(cur, value);
			}
		});

		editor.registerCommand('fontsize', {
			exec: function (cmd, value) {
				if (value === 'increase' || value === 'decrease') {
					var px = currentPx(editor);
					var list = sizes.map(function (s) {
						return { v: s, px: parseFloat(s) };
					}).filter(function (x) {
						return !isNaN(x.px) && /px$/.test(x.v);
					});
					var next = value === 'increase' ? list.filter(function (x) {
						return x.px > px + 0.5;
					})[0] : list.filter(function (x) {
						return x.px < px - 0.5;
					}).pop();
					if (!next) {
						return;
					}
					value = next.v;
				}
				if (value && /^\d+(\.\d+)?$/.test(String(value))) {
					value += 'px';
				}
				apply(editor, 'fontSize', value);
			},
			isActive: function (cmd, value) {
				var cur = H.inlineValue(editor, 'fontSize');
				return value === undefined ? !!cur : cur === String(value);
			}
		});
	});

	// Botões
	DText.config.control('font', {
		command: 'fontname',
		icon: 'font',
		text: 'Font', // rótulo fixo; a fonte atual aparece marcada na lista
		list: function (editor) {
			var fonts = editor.o.fonts || {};
			var items = [{ value: '', label: 'Default' }, '|'];
			Object.keys(fonts).forEach(function (f) {
				items.push({ value: f, label: fonts[f], html: '<span style="font-family:' + f.replace(/"/g, "'") + '">' + DText.utils.escapeHtml(fonts[f]) + '</span>' });
			});
			return items;
		}
	});

	/** Rótulo do botão: tamanho no cursor, em px */
	function sizeLabel(editor) {
		var v = H.inlineValue(editor, 'fontSize');
		if (v && /px$/.test(v)) {
			return Math.round(parseFloat(v) * 10) / 10 + 'px';
		}
		return Math.round(currentPx(editor)) + 'px';
	}

	DText.config.control('fontsizepx', {
		command: 'fontsize',
		text: '16px',
		tooltip: 'Font size (px)',
		className: 'dt-fontsize-px',
		isActive: function () {
			return false;
		},
		update: function (editor, def, button) {
			if (editor.s.isInsideEditor()) {
				button.setText(sizeLabel(editor));
			}
		},
		popup: function (editor, def, ctx) {
			var doc = editor.doc;
			var cur = parseFloat(sizeLabel(editor)) || 16;
			var input = dom.create('input', {
				type: 'number', class: 'dt-input dt-fontsize-input', min: '1', max: '400', step: '1',
				value: String(cur), 'aria-label': editor.i18n('Font size (px)')
			}, null, doc);
			var ok = dom.create('button', { type: 'button', class: 'dt-button dt-button-primary', title: editor.i18n('Apply') }, editor.i18n('Apply'), doc);
			var apply = function () {
				var n = parseFloat(String(input.value).replace(',', '.'));
				if (!(n >= 1 && n <= 400)) {
					input.classList.add('dt-invalid');
					input.focus();
					return;
				}
				ctx.close(); // volta a seleção do editor
				editor.execCommand('fontsize', Math.round(n * 10) / 10 + 'px');
			};
			input.addEventListener('keydown', function (e) {
				if (e.key === 'Enter') {
					e.preventDefault();
					apply();
				}
			});
			input.addEventListener('input', function () {
				input.classList.remove('dt-invalid');
			});
			ok.addEventListener('click', apply);
			var row = dom.create('div', { class: 'dt-fontsize-custom' },
				[input, dom.create('span', { class: 'dt-muted' }, 'px', doc), ok], doc);

			var items = [{ value: '', label: 'Default' }, '|'];
			(editor.o.fontSizes || []).forEach(function (s) {
				items.push({ value: s, label: s });
			});
			var list = new DText.ui.List(editor, {
				items: items,
				value: H.inlineValue(editor, 'fontSize') || '',
				onSelect: function (it) {
					ctx.close();
					editor.execCommand('fontsize', it.value);
				}
			});
			if (!editor.isTouch) { // no toque o teclado cobriria a lista
				setTimeout(function () {
					input.focus();
					input.select();
				}, 30);
			}
			return dom.create('div', { class: 'dt-fontsize-popup' }, [row, list.el], doc);
		}
	});

	DText.config.control('fontsize', {
		command: 'fontsize',
		icon: 'fontsize',
		showValue: true,
		list: function (editor) {
			var items = [
				{ value: 'increase', label: 'Increase', icon: 'plus', command: 'fontsize' },
				{ value: 'decrease', label: 'Decrease', icon: 'minus', command: 'fontsize' },
				'|',
				{ value: '', label: 'Default' }
			];
			(editor.o.fontSizes || []).forEach(function (s) {
				items.push({ value: s, label: s });
			});
			return items;
		}
	});
})(window.DText);;

/* ---- plugins/color.js ---- */
/**
 * Plugin "color": cor do texto e cor de fundo (span com style inline).
 *
 *   editor.execCommand('forecolor', '#c0392b');   // null remove a cor
 *   editor.execCommand('backcolor', '#fff2cc');
 *   editor.execCommand('forecolor');              // repete a última cor usada
 *
 * Na toolbar os botões são divididos: o clique aplica a última cor, a seta abre o seletor de cor.
 */
(function (DText) {
	'use strict';

	var H = DText.helpers;
	var Picker = DText.ui.ColorPicker;

	var PROPS = { forecolor: 'color', backcolor: 'backgroundColor' };
	var DEFAULTS = { forecolor: '#c0392b', backcolor: '#fff2cc' };

	DText.plugins.add('color', function (editor) {
		editor._lastColor = editor._lastColor || {};

		Object.keys(PROPS).forEach(function (name) {
			var prop = PROPS[name];
			editor.registerCommand(name, {
				exec: function (cmd, value) {
					if (value === undefined) {
						value = editor._lastColor[name] || DEFAULTS[name];
					}
					var c = value ? Picker.normalize(value) || String(value) : null;
					if (!c) {
						H.removeStyleProp(editor, prop);
						return;
					}
					editor._lastColor[name] = c;
					var style = {};
					style[prop] = c;
					editor.s.commitStyle({ style: style }, { mode: 'apply' });
				},
				isActive: function (cmd, value) {
					var cur = H.inlineValue(editor, prop);
					return value ? Picker.normalize(cur) === Picker.normalize(value) : !!cur;
				}
			});
		});
	});

	/** Definição do botão com seletor de cor */
	function colorControl(name) {
		return {
			command: name,
			split: true,
			popup: function (editor, def, ctx) {
				var prop = PROPS[name];
				var picker = new Picker(editor, {
					value: H.inlineValue(editor, prop),
					onChange: function (c) {
						ctx.close(); // restaura a seleção
						editor.execCommand(name, c);
					}
				});
				return picker.el;
			},
			update: function (editor, def, button) {
				// faixa com a última cor embaixo do ícone
				var c = (editor._lastColor && editor._lastColor[name]) || DEFAULTS[name];
				button.el.style.setProperty('--dt-btn-color', c);
				button.el.classList.add('dt-btn-colorbar');
			}
		};
	}

	DText.config.control('forecolor', colorControl('forecolor'));
	DText.config.control('backcolor', colorControl('backcolor'));
})(window.DText);;

/* ---- plugins/justify.js ---- */
/**
 * Plugin "justify": alinhamento dos blocos selecionados (style="text-align").
 *
 *   editor.execCommand('justifyleft' | 'justifycenter' | 'justifyright' | 'justifyfull');
 *
 * "Esquerda" remove o text-align (volta ao padrão). O botão "align" mostra o ícone do alinhamento atual.
 */
(function (DText) {
	'use strict';

	var MAP = { justifyleft: 'left', justifycenter: 'center', justifyright: 'right', justifyfull: 'justify' };
	var ICON = { left: 'left', center: 'center', right: 'right', justify: 'justify' };

	/** Alinhamento efetivo do bloco atual */
	function current(editor) {
		var b = editor.s.currentBlock();
		if (!b) {
			return 'left';
		}
		var v = b.style.textAlign || editor.win.getComputedStyle(b).textAlign;
		if (v === 'start' || v === '' || v === '-webkit-auto') {
			v = 'left';
		}
		if (v === 'end') {
			v = 'right';
		}
		return ['left', 'center', 'right', 'justify'].indexOf(v) !== -1 ? v : 'left';
	}

	DText.plugins.add('justify', function (editor) {
		Object.keys(MAP).forEach(function (name) {
			var align = MAP[name];
			editor.registerCommand(name, {
				exec: function () {
					if (align === 'left') {
						editor.s.commitStyle({ style: { textAlign: 'left' } }, { mode: 'remove' });
						// blocos com text-align diferente de left também voltam ao padrão
						editor.s.getSelectedBlocks(false).forEach(function (b) {
							if (b !== editor.area && b.style.textAlign) {
								b.style.textAlign = '';
								DText.Style.cleanAttrs(b);
							}
						});
						return;
					}
					editor.s.commitStyle({ style: { textAlign: align } }, { mode: 'apply' });
				},
				isActive: function () {
					return editor.s.isInsideEditor() && current(editor) === align;
				}
			});
		});
	});

	DText.config.control('align', {
		update: function (editor, def, button) {
			if (editor.s.isInsideEditor()) {
				var a = current(editor);
				button.setIcon(ICON[a]);
				button.setActive(a !== 'left');
			}
		},
		isActive: function () {
			return false;
		}
	});

})(window.DText);;

/* ---- plugins/line-height.js ---- */
/**
 * Plugin "lineheight": altura da linha dos blocos selecionados (style="line-height").
 *
 *   editor.execCommand('lineheight', '1.5');   // '' ou null remove
 *
 * Opção: lineHeights (lista de valores).
 */
(function (DText) {
	'use strict';

	DText.config.define({
		lineHeights: ['1', '1.15', '1.5', '2', '2.5', '3']
	});

	DText.plugins.add('lineheight', function (editor) {
		editor.registerCommand('lineheight', {
			exec: function (cmd, value) {
				if (!value || value === 'normal') {
					editor.s.getSelectedBlocks(false).forEach(function (b) {
						if (b !== editor.area) {
							b.style.lineHeight = '';
							DText.Style.cleanAttrs(b);
						}
					});
					return;
				}
				editor.s.commitStyle({ style: { lineHeight: String(value) }, block: true }, { mode: 'apply' });
			},
			isActive: function (cmd, value) {
				var b = editor.s.currentBlock();
				var cur = b ? b.style.lineHeight : '';
				return value === undefined ? !!cur : cur === String(value || '');
			}
		});
	});

	DText.config.control('lineheight', {
		icon: 'lineheight',
		list: function (editor) {
			return [{ value: '', label: 'Default' }, '|'].concat((editor.o.lineHeights || []).map(function (v) {
				return { value: String(v), label: String(v) };
			}));
		}
	});
})(window.DText);;

/* ---- plugins/list.js ---- */
/**
 * Plugin "list": listas com marcadores e numeradas, com estilos.
 *
 *   editor.execCommand('insertunorderedlist');            // alterna <ul>
 *   editor.execCommand('insertunorderedlist', 'square');  // disc | circle | square | default
 *   editor.execCommand('insertorderedlist', 'upper-roman'); // decimal | lower-alpha | upper-alpha | lower-roman | upper-roman | default
 *
 * Com estilo: se o cursor já está numa lista do mesmo tipo, só troca o estilo.
 * DText.lists (usado também pela lista de tarefas e pelo recuo):
 *   DText.lists.toggle(editor, tipo, estilo)  — tipo: DText.lists.kinds.ul | .ol | .todo (definido pelo plugin todolist)
 *   DText.lists.closestItem(editor, nó) · closestList(editor, nó) · unlistItems(editor, lis) · sink(li) · lift(editor, li)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	var KEEP_AS_CHILD = /^(H[1-6]|BLOCKQUOTE|PRE|TABLE|FIGURE)$/;

	/** Tipos de lista: { tag, match(lista), setup(lista, editor), teardown(lista) } */
	var kinds = {
		ul: {
			tag: 'ul',
			match: function (l) {
				return dom.isTag(l, 'ul') && !l.classList.contains('dt-todo');
			}
		},
		ol: {
			tag: 'ol',
			match: function (l) {
				return dom.isTag(l, 'ol');
			}
		}
	};

	function closestItem(editor, node) {
		return node ? dom.closest(node, 'li', editor.area) : null;
	}

	function closestList(editor, node) {
		return node ? dom.closest(node, ['ul', 'ol'], editor.area) : null;
	}

	function kindOf(list) {
		var found = null;
		Object.keys(kinds).some(function (k) {
			if (kinds[k].match(list)) {
				found = kinds[k];
				return true;
			}
			return false;
		});
		return found;
	}

	function setStyle(list, style) {
		if (style === undefined || style === null) {
			return;
		}
		list.style.listStyleType = style === 'default' || style === '' ? '' : style;
		DText.Style.cleanAttrs(list);
	}

	/** Troca o tipo da lista (ul <-> ol <-> tarefas) */
	function convert(editor, list, kind) {
		var old = kindOf(list);
		if (old && old.teardown) {
			old.teardown(list, editor);
		}
		list.style.listStyleType = '';
		DText.Style.cleanAttrs(list);
		if (!dom.isTag(list, kind.tag)) {
			list = dom.replaceTag(list, kind.tag, true);
		}
		if (kind.setup) {
			kind.setup(list, editor);
		}
		return list;
	}

	/** Remove os <li> da lista, transformando-os em parágrafos (divide a lista se preciso) */
	function unlistItems(editor, items) {
		var doc = editor.doc;
		var tag = H.defaultBlock(editor);
		items.forEach(function (li) {
			var list = li.parentNode;
			if (!list || !dom.isTag(list, ['ul', 'ol'])) {
				return;
			}
			// irmãos depois do li vão para uma lista nova
			var after = list.cloneNode(false);
			after.removeAttribute('id');
			while (li.nextSibling) {
				after.appendChild(li.nextSibling);
			}
			var frag = doc.createDocumentFragment();
			var block = null;
			var nested = [];
			Array.prototype.slice.call(li.childNodes).forEach(function (c) {
				if (dom.isTag(c, ['ul', 'ol'])) {
					nested.push(c);
				} else if (dom.isElement(c) && c.classList.contains('dt-todo-check')) {
					return; // caixa da lista de tarefas
				} else if (dom.isBlock(c)) {
					block = null;
					frag.appendChild(c);
				} else {
					if (!block) {
						block = doc.createElement(tag);
						frag.appendChild(block);
					}
					block.appendChild(c);
				}
			});
			if (!frag.firstChild) {
				frag.appendChild(H.emptyBlock(editor));
			}
			nested.forEach(function (n) {
				frag.appendChild(n);
			});
			// lista aninhada dentro de outro li: o conteúdo fica no li de cima
			dom.after(list, after);
			list.parentNode.insertBefore(frag, after);
			dom.remove(li);
			[list, after].forEach(function (l) {
				if (!l.querySelector('li')) {
					dom.remove(l);
				}
			});
		});
	}

	/** Coloca os blocos (não-lista) numa lista nova, agrupando os vizinhos */
	function wrapBlocks(editor, blocks, kind, style) {
		var doc = editor.doc;
		H.groupSiblings(blocks).forEach(function (group) {
			var list = doc.createElement(kind.tag);
			group[0].parentNode.insertBefore(list, group[0]);
			group.forEach(function (b) {
				var li = doc.createElement('li');
				if (KEEP_AS_CHILD.test(b.nodeName) || dom.isTag(b, ['ul', 'ol'])) {
					li.appendChild(b);
				} else {
					while (b.firstChild) {
						li.appendChild(b.firstChild);
					}
					if (b.style && b.style.textAlign) {
						li.style.textAlign = b.style.textAlign;
					}
					dom.remove(b);
				}
				if (!li.firstChild) {
					li.appendChild(doc.createElement('br'));
				}
				list.appendChild(li);
			});
			if (kind.setup) {
				kind.setup(list, editor);
			}
			setStyle(list, style);
			// junta com uma lista igual logo antes
			var prev = list.previousElementSibling;
			if (prev && kind.match(prev) && prev.style.listStyleType === list.style.listStyleType) {
				while (list.firstChild) {
					prev.appendChild(list.firstChild);
				}
				dom.remove(list);
			}
		});
	}

	/**
	 * Alterna a lista na seleção.
	 * @param {Editor} editor
	 * @param {object} kind DText.lists.kinds.*
	 * @param {string} [style] list-style-type ('default' remove)
	 */
	function toggle(editor, kind, style) {
		editor.s.preserve(function () {
			var blocks = editor.s.getSelectedBlocks(true).filter(function (b) {
				return b !== editor.area;
			});
			if (!blocks.length) {
				return;
			}
			var items = [];
			var plain = [];
			blocks.forEach(function (b) {
				var li = closestItem(editor, b);
				if (li) {
					if (items.indexOf(li) === -1) {
						items.push(li);
					}
				} else {
					plain.push(b);
				}
			});
			var lists = [];
			items.forEach(function (li) {
				if (lists.indexOf(li.parentNode) === -1) {
					lists.push(li.parentNode);
				}
			});

			if (!plain.length && lists.length && lists.every(kind.match)) {
				if (style !== undefined && style !== null) {
					lists.forEach(function (l) {
						setStyle(l, style);
					});
				} else {
					unlistItems(editor, items);
				}
				return;
			}
			lists.forEach(function (l) {
				if (!kind.match(l)) {
					l = convert(editor, l, kind);
				}
				setStyle(l, style);
			});
			if (plain.length) {
				// blocos soltos sobem até o filho do contêiner (ex.: <p> dentro de coluna/caixa)
				var tops = [];
				plain.forEach(function (b) {
					var n = b;
					while (n.parentNode && n.parentNode !== editor.area && !H.isContainer(n.parentNode, editor) &&
						!dom.isTag(n.parentNode, ['td', 'th', 'li', 'blockquote'])) {
						n = n.parentNode;
					}
					if (tops.indexOf(n) === -1) {
						tops.push(n);
					}
				});
				wrapBlocks(editor, tops, kind, style);
			}
		});
	}

	/** Recuo em lista: o li passa para uma sublista do item anterior */
	function sink(li) {
		var prev = li.previousElementSibling;
		if (!prev || !dom.isTag(prev, 'li')) {
			return false;
		}
		var list = li.parentNode;
		var sub = prev.lastElementChild;
		if (!sub || !dom.isTag(sub, ['ul', 'ol'])) {
			sub = list.cloneNode(false);
			sub.removeAttribute('id');
			sub.removeAttribute('style');
			prev.appendChild(sub);
		}
		sub.appendChild(li);
		// a sublista do próprio li vem junto (fica no mesmo nível)
		var own = li.lastElementChild;
		if (own && dom.isTag(own, ['ul', 'ol'])) {
			while (own.firstChild) {
				sub.appendChild(own.firstChild);
			}
			dom.remove(own);
		}
		return true;
	}

	/** Diminui o nível: o li sobe para a lista de cima (ou vira parágrafo no 1º nível) */
	function lift(editor, li) {
		var list = li.parentNode;
		var parentLi = list && list.parentNode;
		if (!parentLi || !dom.isTag(parentLi, 'li')) {
			unlistItems(editor, [li]);
			return;
		}
		// irmãos seguintes viram sublista do li
		if (li.nextElementSibling) {
			var rest = list.cloneNode(false);
			rest.removeAttribute('id');
			while (li.nextSibling) {
				rest.appendChild(li.nextSibling);
			}
			li.appendChild(rest);
		}
		dom.after(parentLi, li);
		if (!list.querySelector('li')) {
			dom.remove(list);
		}
	}

	DText.lists = {
		kinds: kinds,
		kindOf: kindOf,
		closestItem: closestItem,
		closestList: closestList,
		toggle: toggle,
		convert: convert,
		unlistItems: unlistItems,
		sink: sink,
		lift: lift
	};

	DText.plugins.add('list', function (editor) {
		[['insertunorderedlist', 'ul'], ['insertorderedlist', 'ol']].forEach(function (x) {
			var kind = kinds[x[1]];
			editor.registerCommand(x[0], {
				exec: function (cmd, style) {
					toggle(editor, kind, style);
				},
				isActive: function (cmd, style) {
					var l = closestList(editor, editor.s.current());
					if (!l || !kind.match(l)) {
						return false;
					}
					if (style === undefined || style === null) {
						return true;
					}
					return style === 'default' ? !l.style.listStyleType : l.style.listStyleType === style;
				}
			});
		});
	});

	/** Botão dividido: o clique alterna a lista; a seta escolhe o estilo */
	function listControl(command, styles) {
		return {
			split: true,
			exec: function (editor) {
				editor.execCommand(command);
			},
			list: styles.map(function (s) {
				return { value: s[0], label: s[1], command: command };
			})
		};
	}

	DText.config.control('ul', listControl('insertunorderedlist', [
		['default', 'Default'], ['disc', 'Disc'], ['circle', 'Circle'], ['square', 'Square']
	]));
	DText.config.control('ol', listControl('insertorderedlist', [
		['default', 'Default'], ['decimal', '1. 2. 3.'], ['lower-alpha', 'a. b. c.'], ['upper-alpha', 'A. B. C.'],
		['lower-roman', 'i. ii. iii.'], ['upper-roman', 'I. II. III.']
	]));
})(window.DText);;

/* ---- plugins/indent.js ---- */
/**
 * Plugin "indent": recuo dos blocos.
 *
 *   editor.execCommand('indent');    // em listas: o item desce um nível; fora delas: margin-left + indentStep
 *   editor.execCommand('outdent');   // em listas: sobe um nível (no 1º nível vira parágrafo)
 *
 * Opção: indentStep (px, padrão 40).
 */
(function (DText) {
	'use strict';

	var L = function () {
		return DText.lists;
	};

	DText.config.define({
		indentStep: 40
	});

	/** <li> selecionados (do mais externo; ignora os que estão dentro de outro selecionado) */
	function selectedItems(editor) {
		var items = [];
		editor.s.getSelectedBlocks(false).forEach(function (b) {
			var li = L().closestItem(editor, b);
			if (li && items.indexOf(li) === -1) {
				items.push(li);
			}
		});
		return items;
	}

	function marginOf(b) {
		return parseFloat(b.style.marginLeft) || 0;
	}

	DText.plugins.add('indent', {
		requires: ['list'],
		init: function (editor) {
			var step = editor.o.indentStep || 40;

			var blocksOutsideLists = function () {
				return editor.s.getSelectedBlocks(true).filter(function (b) {
					return b !== editor.area && !L().closestItem(editor, b);
				});
			};

			editor.registerCommand('indent', {
				exec: function () {
					editor.s.preserve(function () {
						var items = selectedItems(editor);
						if (items.length) {
							items.forEach(function (li) {
								L().sink(li);
							});
							return;
						}
						blocksOutsideLists().forEach(function (b) {
							b.style.marginLeft = (marginOf(b) + step) + 'px';
						});
					});
				}
			});

			editor.registerCommand('outdent', {
				exec: function () {
					editor.s.preserve(function () {
						var items = selectedItems(editor);
						if (items.length) {
							items.slice().reverse().forEach(function (li) {
								L().lift(editor, li);
							});
							return;
						}
						blocksOutsideLists().forEach(function (b) {
							var m = marginOf(b) - step;
							b.style.marginLeft = m > 0 ? m + 'px' : '';
							DText.Style.cleanAttrs(b);
						});
					});
				}
			});
		}
	});

	DText.config.control('outdent', {
		isDisabled: function (editor) {
			if (!editor.s.isInsideEditor()) {
				return false;
			}
			var b = editor.s.currentBlock();
			return !(b && (DText.lists.closestItem(editor, b) || marginOf(b) > 0));
		}
	});

})(window.DText);;

/* ---- plugins/hr.js ---- */
/**
 * Plugin "hr": insere uma linha horizontal depois do bloco atual e põe o cursor no bloco seguinte.
 *
 *   editor.execCommand('inserthorizontalrule');
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.plugins.add('hr', function (editor) {
		editor.registerCommand('inserthorizontalrule', {
			exec: function () {
				var s = editor.s;
				s._ensure();
				var hr = editor.doc.createElement('hr');
				var block = s.getSelectedBlocks(true)[0];
				// sobe até um filho de contêiner (área, coluna, caixa) — <hr> não pode ficar dentro de <p>/<li>
				var n = block;
				while (n && n !== editor.area && !H.isContainer(n.parentNode, editor) && !dom.isTag(n.parentNode, ['td', 'th'])) {
					n = n.parentNode;
				}
				if (!n || n === editor.area) {
					editor.area.appendChild(hr);
				} else if (dom.isEmpty(n) && !dom.isTag(n, ['ul', 'ol', 'table'])) {
					dom.before(n, hr); // bloco vazio: a linha entra antes dele e o cursor fica nele
					s.setCursorIn(n, true);
					return;
				} else {
					dom.after(n, hr);
				}
				var next = hr.nextElementSibling;
				if (!next || !dom.isTag(next, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])) {
					next = H.emptyBlock(editor);
					dom.after(hr, next);
				}
				s.setCursorIn(next, true);
			}
		});
	});
})(window.DText);;

/* ---- plugins/copy-format.js ---- */
/**
 * Plugin "copyformat": pincel de formatação.
 *
 *   editor.execCommand('copyformat');  // 1º clique: copia a formatação do cursor e liga o modo pincel
 *                                      // a próxima seleção com o mouse recebe a formatação (e o modo desliga)
 *                                      // clicar de novo no botão ou Esc cancela
 *
 * Copia as tags inline (strong, em, u, s, sub, sup, code, mark) e o CSS inline (cor, fundo, fonte, tamanho...).
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var TAGS = { B: 'strong', STRONG: 'strong', I: 'em', EM: 'em', U: 'u', S: 's', STRIKE: 's', DEL: 's', SUB: 'sub', SUP: 'sup', CODE: 'code', MARK: 'mark' };
	var PROPS = ['color', 'backgroundColor', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'textDecoration', 'letterSpacing'];

	/** Lê a formatação inline em volta do nó (até o bloco) */
	function capture(editor) {
		var node = editor.s.current();
		var fmt = { tags: [], style: {}, markStyle: null };
		if (!node) {
			return fmt;
		}
		var block = dom.closestBlock(node, editor.area) || editor.area;
		for (var n = node; n && n !== block; n = n.parentNode) {
			if (!dom.isElement(n) || n.hasAttribute('data-dt-marker')) {
				continue;
			}
			var tag = TAGS[n.nodeName];
			if (tag && fmt.tags.indexOf(tag) === -1) {
				fmt.tags.push(tag);
				if (tag === 'mark' && n.style.backgroundColor) {
					fmt.markStyle = n.style.backgroundColor;
					continue;
				}
			}
			PROPS.forEach(function (p) {
				if (n.style[p] && !fmt.style[p]) {
					fmt.style[p] = n.style[p];
				}
			});
		}
		return fmt;
	}

	function applyFormat(editor, fmt) {
		var s = editor.s;
		s.removeFormat();
		fmt.tags.forEach(function (tag) {
			var st = { element: tag };
			if (tag === 'mark' && fmt.markStyle) {
				st.style = { backgroundColor: fmt.markStyle };
			}
			s.commitStyle(st, { mode: 'apply' });
		});
		if (Object.keys(fmt.style).length) {
			s.commitStyle({ style: fmt.style }, { mode: 'apply' });
		}
	}

	DText.plugins.add('copyformat', function (editor) {
		var state = null;

		var stop = function () {
			state = null;
			editor.container.classList.remove('dt-copyformat-on');
			editor.events.fire('afterCommand', 'copyformat'); // atualiza a toolbar
		};

		editor.registerCommand('copyformat', {
			exec: function () {
				if (state) {
					stop();
					return;
				}
				state = capture(editor);
				editor.container.classList.add('dt-copyformat-on');
			},
			isActive: function () {
				return !!state;
			}
		});

		editor.events.on('mouseup.dtcopyformat', function () {
			if (!state) {
				return;
			}
			var fmt = state;
			setTimeout(function () {
				if (editor.isDestroyed || !state) {
					return;
				}
				if (!editor.s.isCollapsed() && editor.s.isInsideEditor()) {
					applyFormat(editor, fmt);
					editor.synchronize();
				}
				stop();
			}, 0);
		});
		editor.events.on('keydown.dtcopyformat', function (e) {
			if (state && e.key === 'Escape') {
				stop();
				return false;
			}
		});

		return function () {
			editor.events.off('.dtcopyformat');
		};
	});
})(window.DText);;

/* ---- plugins/symbols.js ---- */
/**
 * Plugin "symbols": diálogo de caracteres especiais com busca.
 *
 *   editor.execCommand('symbols');          // abre o diálogo
 *   editor.execCommand('symbols', '©');     // insere direto
 *
 * Opção: symbols — lista de [caractere, 'palavras de busca'] (a busca também aceita o próprio caractere e o código U+XXXX).
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		symbols: [
			['“', 'aspas abre citação quote left double'], ['”', 'aspas fecha citação quote right double'], ['‘', 'aspas simples abre quote single left'],
			['’', 'aspas simples fecha apostrofo quote single right'], ['«', 'aspas angulares guillemet left'], ['»', 'aspas angulares guillemet right'],
			['–', 'travessão meia risca en dash'], ['—', 'travessão em dash'], ['…', 'reticências ellipsis'], ['•', 'marcador bullet'],
			['·', 'ponto médio middle dot'], ['§', 'parágrafo seção section'], ['¶', 'pilcrow parágrafo paragraph'], ['†', 'adaga dagger'],
			['‡', 'adaga dupla double dagger'], ['©', 'copyright direitos autorais'], ['®', 'registrado registered'], ['™', 'marca trademark'],
			['°', 'grau degree'], ['º', 'ordinal masculino numero'], ['ª', 'ordinal feminino'], ['¹', 'sobrescrito um superscript one'],
			['²', 'ao quadrado sobrescrito dois superscript two'], ['³', 'ao cubo sobrescrito três superscript three'], ['½', 'meio metade half'],
			['¼', 'um quarto quarter'], ['¾', 'três quartos three quarters'], ['‰', 'por mil per mille'], ['%', 'por cento percent'],
			['€', 'euro moeda currency'], ['£', 'libra pound moeda currency'], ['¥', 'iene yen moeda currency'], ['¢', 'centavo cent'],
			['$', 'dólar real cifrão dollar'], ['₿', 'bitcoin moeda'], ['¤', 'moeda currency'], ['±', 'mais ou menos plus minus'],
			['×', 'vezes multiplicação multiply times'], ['÷', 'divisão divide'], ['≈', 'aproximadamente almost equal'], ['≠', 'diferente not equal'],
			['≤', 'menor ou igual less equal'], ['≥', 'maior ou igual greater equal'], ['∞', 'infinito infinity'], ['√', 'raiz quadrada square root'],
			['∑', 'somatório soma sum sigma'], ['∏', 'produtório product'], ['∫', 'integral'], ['∂', 'derivada parcial partial'], ['∆', 'delta incremento'],
			['π', 'pi'], ['µ', 'micro mu'], ['Ω', 'ohm omega'], ['α', 'alfa alpha'], ['β', 'beta'], ['γ', 'gama gamma'], ['λ', 'lambda'],
			['θ', 'teta theta'], ['σ', 'sigma'], ['φ', 'fi phi'], ['∈', 'pertence element'], ['∉', 'não pertence not element'], ['∩', 'interseção intersection'],
			['∪', 'união union'], ['⊂', 'subconjunto subset'], ['∀', 'para todo for all'], ['∃', 'existe exists'], ['¬', 'negação not'],
			['←', 'seta esquerda arrow left'], ['→', 'seta direita arrow right'], ['↑', 'seta cima arrow up'], ['↓', 'seta baixo arrow down'],
			['↔', 'seta dupla arrow both'], ['⇐', 'seta dupla esquerda implies'], ['⇒', 'seta dupla direita implica implies'], ['⇔', 'equivalente iff'],
			['↵', 'enter retorno return'], ['✓', 'check visto ok'], ['✔', 'check visto ok negrito'], ['✗', 'xis errado cross'], ['✘', 'xis errado cross'],
			['★', 'estrela cheia star'], ['☆', 'estrela vazia star'], ['♥', 'coração heart'], ['♦', 'ouros diamond'], ['♣', 'paus club'], ['♠', 'espadas spade'],
			['☐', 'caixa vazia checkbox ballot'], ['☑', 'caixa marcada checkbox ballot'], ['☎', 'telefone phone'], ['✉', 'envelope email carta'],
			['☀', 'sol sun'], ['☁', 'nuvem cloud'], ['☂', 'guarda-chuva umbrella chuva'], ['❄', 'floco neve snow'], ['⚠', 'atenção aviso warning'],
			['♪', 'nota musical music'], ['♫', 'notas musicais music'], ['¿', 'interrogação invertida question inverted'], ['¡', 'exclamação invertida'],
			['À', 'a crase grave'], ['Á', 'a agudo acute'], ['Â', 'a circunflexo'], ['Ã', 'a til tilde'], ['Ç', 'c cedilha cedilla'], ['É', 'e agudo acute'],
			['Ê', 'e circunflexo'], ['Í', 'i agudo acute'], ['Ó', 'o agudo acute'], ['Ô', 'o circunflexo'], ['Õ', 'o til tilde'], ['Ú', 'u agudo acute'],
			['Ü', 'u trema umlaut'], ['Ñ', 'n til eñe'], ['ß', 'eszett sharp s'], ['Æ', 'ae ligadura'], ['Ø', 'o cortado'], ['Å', 'a anel'],
			['ä', 'a trema umlaut'], ['ö', 'o trema umlaut'], ['ü', 'u trema umlaut'], ['ñ', 'n til eñe'], ['ç', 'c cedilha cedilla'], ['ø', 'o cortado'],
			[' ', 'espaço não separável nbsp non-breaking space'], ['‹', 'aspa angular simples'], ['›', 'aspa angular simples'], ['‚', 'aspa baixa low quote'],
			['„', 'aspas baixas low quote double'], ['′', 'linha primo minutos prime'], ['″', 'duas linhas segundos double prime']
		]
	});

	function code(ch) {
		var hex = ch.codePointAt(0).toString(16).toUpperCase();
		return 'U+' + ('0000' + hex).slice(-Math.max(4, hex.length));
	}

	function norm(s) {
		return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
	}

	DText.plugins.add('symbols', function (editor) {
		var insert = function (ch, range) {
			if (range && range.startContainer.isConnected && dom.contains(editor.area, range.startContainer)) {
				editor.s.select(range);
			} else {
				editor.s.focus();
			}
			// seleção que atravessa blocos: o insertNode da fase 1 deixaria o texto entre os blocos
			var r = editor.s.range;
			if (!r.collapsed && dom.closestBlock(r.startContainer, editor.area) !== dom.closestBlock(r.endContainer, editor.area)) {
				r.collapse(true);
				editor.s.select(r);
			}
			editor.s.insertText(ch);
			editor.synchronize();
		};

		var open = function () {
			var doc = editor.doc;
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var list = editor.o.symbols || [];

			var search = dom.create('input', {
				type: 'search', class: 'dt-input dt-symbols-search',
				placeholder: editor.i18n('Search'), 'aria-label': editor.i18n('Search')
			}, null, doc);
			var grid = dom.create('div', { class: 'dt-symbols-grid', role: 'grid' }, null, doc);
			var preview = dom.create('div', { class: 'dt-symbols-preview', 'aria-live': 'polite' }, null, doc);
			var box = dom.create('div', { class: 'dt-symbols' }, [search, grid, preview], doc);
			var dialog;

			var show = function (item) {
				preview.textContent = item ? item[0] + '  ' + code(item[0]) + ' — ' + item[1] : '';
			};
			var render = function () {
				var q = norm(search.value.trim());
				grid.innerHTML = '';
				var found = list.filter(function (it) {
					return !q || it[0] === search.value.trim() || norm(it[1]).indexOf(q) !== -1 || norm(code(it[0])).indexOf(q) !== -1;
				});
				found.forEach(function (it) {
					var b = dom.create('button', {
						type: 'button', class: 'dt-symbol', title: it[1], 'aria-label': it[1]
					}, it[0] === ' ' ? '⍽' : it[0], doc);
					b.addEventListener('click', function () {
						dialog.close();
						insert(it[0], range);
					});
					b.addEventListener('mouseenter', function () {
						show(it);
					});
					b.addEventListener('focus', function () {
						show(it);
					});
					grid.appendChild(b);
				});
				if (!found.length) {
					grid.appendChild(dom.create('div', { class: 'dt-symbols-empty' }, editor.i18n('Nothing found'), doc));
				}
			};
			search.addEventListener('input', render);
			search.addEventListener('keydown', function (e) {
				if (e.key === 'Enter') {
					e.preventDefault();
					e.stopPropagation();
					var first = grid.querySelector('.dt-symbol');
					if (first) {
						first.click();
					}
				}
			});
			render();

			dialog = editor.dialog({
				title: editor.i18n('Insert special character'),
				content: box,
				width: 440,
				buttons: [{ text: 'Close', value: null }]
			});
			setTimeout(function () {
				search.focus();
			}, 0);
			return dialog;
		};

		editor.registerCommand('symbols', {
			exec: function (cmd, value) {
				if (value) {
					insert(String(value), null);
					return undefined;
				}
				return open();
			}
		});
	});
})(window.DText);;

/* ---- plugins/class-span.js ---- */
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
})(window.DText);;

/* ---- plugins/highlight.js ---- */
/**
 * Plugin "highlight": marca-texto (<mark> com cor).
 *
 *   editor.execCommand('highlight');             // alterna <mark> com a última cor
 *   editor.execCommand('highlight', '#bbf7d0');  // aplica/troca a cor do <mark>
 *   editor.execCommand('highlight', null);       // remove
 *
 * O <mark> leva a cor inline (style="background-color"), então aparece igual no site.
 * Opção highlightColors: cores do seletor do marca-texto.
 */
(function (DText) {
	'use strict';

	var Picker = DText.ui.ColorPicker;

	DText.config.define({
		highlightColors: ['#fff59d', '#ffd8a8', '#ffc9c9', '#fcc2d7', '#d0bfff', '#a5d8ff', '#99e9f2', '#b2f2bb', '#d8f5a2', '#e9ecef']
	});

	DText.plugins.add('highlight', function (editor) {
		var last = (editor.o.highlightColors || [])[0] || '#fff59d';

		var remove = function () {
			editor.s.commitStyle({ element: 'mark' }, { mode: 'remove' });
		};
		var apply = function (color) {
			if (!editor.s.isCollapsed()) {
				remove(); // evita <mark> dentro de <mark> com outra cor
			} else {
				var m = editor.s.closest('mark');
				if (m) {
					m.style.backgroundColor = color; // cursor num <mark>: só troca a cor
					return;
				}
			}
			editor.s.commitStyle({ element: 'mark', style: { backgroundColor: color } }, { mode: 'apply' });
		};

		editor.registerCommand('highlight', {
			exec: function (cmd, value) {
				if (value === null || value === '') {
					remove();
					return;
				}
				if (value === undefined) {
					if (editor.s.isActive({ element: 'mark' })) {
						remove();
						return;
					}
					value = last;
				}
				last = Picker.normalize(value) || String(value);
				apply(last);
			},
			isActive: function () {
				return editor.s.isActive({ element: 'mark' });
			}
		});

		editor._highlightLast = function () {
			return last;
		};
	});

	DText.config.control('highlight', {
		split: true,
		popup: function (editor, def, ctx) {
			var m = editor.s.closest('mark');
			return new Picker(editor, {
				colors: editor.o.highlightColors,
				value: m ? m.style.backgroundColor : null,
				onChange: function (c) {
					ctx.close();
					editor.execCommand('highlight', c);
				}
			}).el;
		},
		update: function (editor, def, button) {
			button.el.style.setProperty('--dt-btn-color', editor._highlightLast ? editor._highlightLast() : '#fff59d');
			button.el.classList.add('dt-btn-colorbar');
		}
	});
})(window.DText);;

/* ---- plugins/inline-code.js ---- */
/**
 * Plugin "inlinecode": código em linha.
 *
 *   editor.execCommand('inlinecode');   // alterna <code> na seleção
 */
(function (DText) {
	'use strict';

	DText.plugins.add('inlinecode', function (editor) {
		editor.registerCommand('inlinecode', {
			exec: function () {
				editor.s.commitStyle({ element: 'code' });
			},
			isActive: function () {
				return editor.s.isActive({ element: 'code' });
			}
		});
	});
})(window.DText);;

/* ---- plugins/change-case.js ---- */
/**
 * Plugin "changecase": muda maiúsculas/minúsculas do texto selecionado (altera o texto, não usa CSS).
 *
 *   editor.execCommand('changecase', 'upper');   // MAIÚSCULAS
 *   editor.execCommand('changecase', 'lower');   // minúsculas
 *   editor.execCommand('changecase', 'title');   // Primeira Letra Maiúscula
 *   editor.execCommand('changecase', 'sentence');// Primeira letra da frase
 *
 * A formatação (negrito, cores...) e a seleção são mantidas: só o conteúdo dos nós de texto muda.
 * Com o cursor colapsado, age sobre a palavra em volta do cursor.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var LETTER = /[\p{L}\p{N}'’]/u;

	/** Seleciona a palavra em volta do cursor (devolve false se não houver) */
	function selectWord(editor) {
		var r = editor.s.range;
		var t = r.startContainer;
		if (!dom.isText(t)) {
			return false;
		}
		var v = t.nodeValue;
		var a = r.startOffset;
		var b = r.startOffset;
		while (a > 0 && LETTER.test(v[a - 1])) {
			a--;
		}
		while (b < v.length && LETTER.test(v[b])) {
			b++;
		}
		if (a === b) {
			return false;
		}
		var nr = editor.doc.createRange();
		nr.setStart(t, a);
		nr.setEnd(t, b);
		editor.s.select(nr);
		return true;
	}

	/** Caractere de texto imediatamente antes do nó, no mesmo bloco ('' se for o início) */
	function charBefore(editor, node) {
		var block = dom.closestBlock(node, editor.area) || editor.area;
		var w = editor.doc.createTreeWalker(block, 4);
		var prev = '';
		var n;
		while ((n = w.nextNode())) {
			if (n === node || (node.compareDocumentPosition(n) & 4)) {
				break;
			}
			if (!dom.closest(n, function (x) {
				return dom.isElement(x) && x.hasAttribute('data-dt-marker');
			}, block)) {
				var s = n.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '');
				if (s) {
					prev = s[s.length - 1];
				}
			}
		}
		return prev;
	}

	function transform(texts, mode, before) {
		var prev = before || ' ';
		var sentenceStart = !before || /[.!?]\s*$/.test(before);
		texts.forEach(function (t) {
			var out = '';
			var v = t.nodeValue;
			for (var i = 0; i < v.length; i++) {
				var ch = v[i];
				if (ch === dom.INVISIBLE_SPACE) {
					out += ch;
					continue;
				}
				var isLetter = LETTER.test(ch);
				if (mode === 'upper') {
					out += ch.toUpperCase();
				} else if (mode === 'lower') {
					out += ch.toLowerCase();
				} else if (mode === 'title') {
					out += isLetter && !LETTER.test(prev) ? ch.toUpperCase() : ch.toLowerCase();
				} else if (mode === 'sentence') {
					if (isLetter && sentenceStart) {
						out += ch.toUpperCase();
						sentenceStart = false;
					} else {
						out += ch.toLowerCase();
					}
					if (/[.!?]/.test(ch)) {
						sentenceStart = true;
					}
				} else {
					out += ch;
				}
				prev = ch;
			}
			if (out !== v) {
				t.nodeValue = out;
			}
		});
	}

	DText.plugins.add('changecase', function (editor) {
		editor.registerCommand('changecase', {
			exec: function (cmd, mode) {
				var s = editor.s;
				mode = mode || 'upper';
				s._ensure();
				var restoreCollapsed = null;
				if (s.isCollapsed()) {
					var r0 = s.range;
					restoreCollapsed = { node: r0.startContainer, offset: r0.startOffset };
					if (!selectWord(editor)) {
						return;
					}
				}
				s.preserve(function (m) {
					var texts = s._markedTexts(m);
					if (texts.length) {
						transform(texts, mode, charBefore(editor, texts[0]));
					}
				});
				if (restoreCollapsed && restoreCollapsed.node.isConnected) {
					var len = restoreCollapsed.node.nodeValue.length;
					s._collapseAt(restoreCollapsed.node, Math.min(restoreCollapsed.offset, len));
				}
			}
		});
	});

	DText.config.control('changecase', {
		list: [
			{ value: 'upper', label: 'UPPERCASE' },
			{ value: 'lower', label: 'lowercase' },
			{ value: 'title', label: 'Title Case' },
			{ value: 'sentence', label: 'Sentence case' }
		]
	});
})(window.DText);;

/* ---- plugins/callout.js ---- */
/**
 * Plugin "callout": caixas de destaque (informação, aviso, sucesso, perigo, dica).
 *
 *   editor.execCommand('callout', 'info');     // envolve os blocos selecionados (ou troca o tipo da caixa atual)
 *   editor.execCommand('callout', 'remove');   // tira a caixa, mantendo o conteúdo
 *   editor.execCommand('callout');             // alterna (padrão: info)
 *
 * HTML gerado (estilos inline, aparece igual no site sem o CSS do editor):
 *   <div class="dt-callout dt-callout-info" data-callout="info" style="background:…;border-left:4px solid …;…"><p>…</p></div>
 * Clicar dentro da caixa abre um popup acima dela para trocar o tipo, ajustar o preenchimento ou remover.
 * Preenchimento (espaço entre o texto e a borda, em cima e embaixo) medido em linhas: 0 = justo na linha, 0.5 = meia linha… até 2.
 *   editor.execCommand('callout', { padding: 1 });   // data-padding="1" → padding inline proporcional
 * As margens do 1º e do último parágrafo dentro da caixa são zeradas (inline), para o preenchimento ser exato também no site.
 * Opção callouts: { tipo: { label, icon, background, border, color } }.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		callouts: {
			info: { label: 'Information', icon: 'ℹ️', background: '#e7f1ff', border: '#2563eb', color: '#1e3a5f' },
			warning: { label: 'Warning', icon: '⚠️', background: '#fff6e0', border: '#d97706', color: '#5c3d0a' },
			success: { label: 'Success', icon: '✅', background: '#e8f7ee', border: '#16a34a', color: '#14462a' },
			danger: { label: 'Danger', icon: '⛔', background: '#fdecec', border: '#dc2626', color: '#5f1717' },
			tip: { label: 'Tip', icon: '💡', background: '#f1ecff', border: '#7c3aed', color: '#3b1f6e' }
		}
	});

	var PAD_DEFAULT = 0.5;
	var PAD_MAX = 2;
	var PRESETS = [
		{ value: 0, label: 'Tight' },
		{ value: 0.5, label: 'Half line' },
		{ value: 1, label: 'One line' }
	];

	/** Preenchimento em linhas → CSS (1 linha ≈ 1.5em; laterais acompanham um pouco) */
	function padCss(lines) {
		var v = lines <= 0 ? 0.2 : Math.round(lines * 1.5 * 100) / 100;
		var h = Math.round(Math.max(0.6, Math.min(1.5, 0.6 + lines * 0.6)) * 100) / 100;
		return 'padding:' + v + 'em ' + h + 'em;';
	}

	function getPad(box) {
		var p = parseFloat(box.getAttribute('data-padding'));
		return isNaN(p) ? PAD_DEFAULT : Math.max(0, Math.min(PAD_MAX, p));
	}

	/** Zera a margem de cima do 1º bloco e a de baixo do último (as do meio voltam ao normal) */
	function fixChildren(box) {
		var kids = Array.prototype.filter.call(box.children, function (c) {
			return c.nodeType === 1;
		});
		kids.forEach(function (c, i) {
			c.style.marginTop = i === 0 ? '0' : '';
			c.style.marginBottom = i === kids.length - 1 ? '0' : '';
			if (!c.getAttribute('style')) {
				c.removeAttribute('style');
			}
		});
	}

	function types(editor) {
		return editor.o.callouts || {};
	}

	/** Aplica o tipo (classes + estilo inline) */
	function setType(editor, box, type) {
		var t = types(editor)[type];
		if (!t) {
			return;
		}
		Array.prototype.slice.call(box.classList).forEach(function (c) {
			if (/^dt-callout-/.test(c)) {
				box.classList.remove(c);
			}
		});
		box.classList.add('dt-callout', 'dt-callout-' + type);
		box.setAttribute('data-callout', type);
		box.setAttribute('data-padding', String(getPad(box)));
		box.style.cssText = 'background:' + t.background + ';border-left:4px solid ' + t.border + ';color:' + t.color +
			';' + padCss(getPad(box)) + 'margin:0 0 1em;border-radius:6px;';
		fixChildren(box);
	}

	function setPad(editor, box, lines) {
		lines = Math.max(0, Math.min(PAD_MAX, Math.round(parseFloat(lines) * 4) / 4 || 0));
		box.setAttribute('data-padding', String(lines));
		setType(editor, box, box.getAttribute('data-callout'));
	}

	function closestBox(editor, node) {
		return node ? dom.closest(node, function (n) {
			return dom.isElement(n) && n.classList.contains('dt-callout');
		}, editor.area) : null;
	}

	function unwrapBox(editor, box) {
		editor.s.preserve(function () {
			dom.unwrap(box);
		});
	}

	DText.plugins.add('callout', function (editor) {
		var wrap = function (type) {
			var doc = editor.doc;
			editor.s.preserve(function () {
				// blocos de 1º nível (filhos da área ou de uma coluna) — caixas não ficam uma dentro da outra
				var blocks = H.topBlocks(editor, function (el) {
					return el === editor.area || (dom.isElement(el) && (el.classList.contains('dt-col') || el.classList.contains('dt-collapse-body')));
				});
				H.groupSiblings(blocks).forEach(function (group) {
					var box = doc.createElement('div');
					group[0].parentNode.insertBefore(box, group[0]);
					group.forEach(function (b) {
						box.appendChild(b);
					});
					setType(editor, box, type);
				});
			});
		};

		editor.registerCommand('callout', {
			exec: function (cmd, value) {
				var target = value && typeof value === 'object' ? value.target : null;
				var type = value && typeof value === 'object' ? value.type : value;
				var box = target || closestBox(editor, editor.s.current());
				if (value && typeof value === 'object' && value.padding !== undefined && !type) {
					if (box) {
						setPad(editor, box, value.padding);
					}
					return;
				}
				if (type === 'remove' || (!type && box)) {
					if (box) {
						editor.popup.close(true);
						unwrapBox(editor, box);
					}
					return;
				}
				type = types(editor)[type] ? type : Object.keys(types(editor))[0];
				if (box) {
					setType(editor, box, type);
					return;
				}
				wrap(type);
			},
			isActive: function (cmd, value) {
				var box = closestBox(editor, editor.s.current());
				return !!box && (!value || value === 'remove' || box.getAttribute('data-callout') === value);
			}
		});

		/** Popup acima da caixa: tipos + remover */
		var openPopup = function (box) {
			var doc = editor.doc;
			var bar = dom.create('div', { class: 'dt-callout-popup' }, null, doc);
			var t = types(editor);
			Object.keys(t).forEach(function (k) {
				var b = dom.create('button', {
					type: 'button',
					class: 'dt-btn dt-callout-choice' + (box.getAttribute('data-callout') === k ? ' dt-active' : ''),
					title: editor.i18n(t[k].label),
					'aria-label': editor.i18n(t[k].label),
					'aria-pressed': box.getAttribute('data-callout') === k ? 'true' : 'false',
					style: { background: t[k].background, borderColor: t[k].border, color: t[k].color }
				}, (t[k].icon ? t[k].icon + ' ' : '') + editor.i18n(t[k].label), doc);
				b.addEventListener('click', function () {
					editor.execCommand('callout', { type: k, target: box });
					openPopup(box);
				});
				bar.appendChild(b);
			});
			var rm = dom.create('button', { type: 'button', class: 'dt-btn dt-callout-remove', title: editor.i18n('Remove box') },
				[DText.icons.element('close', doc), dom.create('span', null, editor.i18n('Remove box'), doc)], doc);
			rm.addEventListener('click', function () {
				editor.execCommand('callout', { type: 'remove', target: box });
			});
			bar.appendChild(rm);

			// preenchimento: atalhos + controle deslizante (ao vivo)
			var cur = getPad(box);
			var padRow = dom.create('div', { class: 'dt-callout-pad' }, dom.create('span', { class: 'dt-callout-pad-label' }, editor.i18n('Padding') + ':', doc), doc);
			var out = dom.create('output', { class: 'dt-callout-pad-value' }, null, doc);
			var slider = dom.create('input', { type: 'range', class: 'dt-slider', min: '0', max: String(PAD_MAX), step: '0.25', value: String(cur), 'aria-label': editor.i18n('Padding') }, null, doc);
			var presetBtns = PRESETS.map(function (p) {
				var b = dom.create('button', { type: 'button', class: 'dt-btn dt-callout-pad-preset' }, editor.i18n(p.label), doc);
				b.addEventListener('click', function () {
					apply(p.value);
				});
				padRow.appendChild(b);
				return { b: b, v: p.value };
			});
			var show = function (v) {
				slider.value = String(v);
				out.textContent = v === 0 ? editor.i18n('Tight') : DText.utils.format(editor.i18n(v === 1 ? '%s line' : '%s lines'), String(v).replace('.', ','));
				presetBtns.forEach(function (x) {
					x.b.classList.toggle('dt-active', x.v === v);
					x.b.setAttribute('aria-pressed', x.v === v ? 'true' : 'false');
				});
			};
			var apply = function (v) {
				editor.execCommand('callout', { padding: v, target: box });
				show(getPad(box));
				editor.popup.update && editor.popup.update();
			};
			slider.addEventListener('input', function () {
				apply(parseFloat(slider.value));
			});
			padRow.appendChild(slider);
			padRow.appendChild(out);
			show(cur);
			bar.appendChild(padRow);
			editor.popup.open(box, bar, { placement: 'top-start', className: 'dt-popup-callout' });
		};

		editor.events.on('click.dtcallout', function (e) {
			var box = closestBox(editor, e.target);
			if (box && editor.s.isCollapsed() && !editor.isReadOnly) {
				if (!(editor.popup.isOpen && editor.popup.target === box)) {
					openPopup(box);
				}
			}
		});

		// margens internas exatas também no HTML salvo e em caixas carregadas
		editor.events.on('beforeGetValue.dtcallout', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-callout'), fixChildren);
		});
		editor.events.on('afterSetValue.dtcallout', function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-callout[data-callout]'), function (b) {
				setType(editor, b, b.getAttribute('data-callout'));
			});
		});

		return function () {
			editor.events.off('.dtcallout');
		};
	});

	DText.config.control('callout', {
		split: true,
		exec: function (editor) {
			editor.execCommand('callout');
		},
		list: function (editor) {
			var t = types(editor);
			return Object.keys(t).map(function (k) {
				return { value: k, label: t[k].label, command: 'callout' };
			}).concat(['|', { value: 'remove', label: 'Remove box', icon: 'close', command: 'callout' }]);
		}
	});
})(window.DText);;

/* ---- plugins/todo-list.js ---- */
/**
 * Plugin "todolist": lista de tarefas com caixas de seleção clicáveis.
 *
 *   editor.execCommand('todolist');   // alterna a lista de tarefas nos blocos selecionados
 *
 * HTML salvo (aparece no site sem o CSS do editor; o estado marcado fica no atributo checked):
 *   <ul class="dt-todo" style="list-style:none;padding-left:0.2em">
 *     <li class="dt-todo-item" data-checked="true" style="text-decoration:line-through;color:#6b7280">
 *       <input type="checkbox" class="dt-todo-check" checked disabled style="margin:0 0.5em 0 0"> Texto</li>
 *   </ul>
 * No editor a caixa não é desativada (disabled só vai para o editor.value) e o clique alterna o estado.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var CHECK_STYLE = 'margin:0 0.5em 0 0;vertical-align:middle;';
	var DONE_STYLE = { textDecoration: 'line-through', color: '#6b7280' };

	function isTodo(list) {
		return dom.isTag(list, 'ul') && list.classList.contains('dt-todo');
	}

	function checkbox(doc) {
		return dom.create('input', { type: 'checkbox', class: 'dt-todo-check', style: CHECK_STYLE }, null, doc);
	}

	/** Marca/desmarca o item */
	function setChecked(li, on) {
		var box = firstCheck(li);
		if (box) {
			box.checked = on;
			if (on) {
				box.setAttribute('checked', '');
			} else {
				box.removeAttribute('checked');
			}
		}
		li.setAttribute('data-checked', on ? 'true' : 'false');
		li.style.textDecoration = on ? DONE_STYLE.textDecoration : '';
		li.style.color = on ? DONE_STYLE.color : '';
		DText.Style.cleanAttrs(li);
	}

	/** A caixa do item: o primeiro nó (ignorando textos vazios), se for a caixa */
	function firstCheck(li) {
		var c = li.firstChild;
		while (c && dom.isText(c) && !c.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '').trim()) {
			c = c.nextSibling;
		}
		return dom.isElement(c) && c.classList.contains('dt-todo-check') ? c : null;
	}

	/** Garante uma caixa (só uma) no início de cada item da lista */
	function normalizeList(list) {
		var doc = list.ownerDocument;
		list.style.listStyle = 'none';
		list.style.paddingLeft = '0.2em';
		Array.prototype.forEach.call(list.children, function (li) {
			if (!dom.isTag(li, 'li')) {
				return;
			}
			li.classList.add('dt-todo-item');
			// caixas fora do lugar (ex.: depois de Enter) são removidas
			Array.prototype.slice.call(li.querySelectorAll('.dt-todo-check')).forEach(function (c) {
				if (c.parentNode.closest('li') === li && c !== firstCheck(li)) {
					dom.remove(c);
				}
			});
			var box = firstCheck(li);
			if (!box) {
				box = checkbox(doc);
				li.insertBefore(box, li.firstChild);
				setChecked(li, false); // item novo (Enter copia os atributos do anterior)
			}
			box.removeAttribute('disabled');
			box.checked = box.hasAttribute('checked');
			li.setAttribute('data-checked', box.checked ? 'true' : 'false');
		});
	}

	function teardown(list) {
		list.classList.remove('dt-todo');
		list.style.listStyle = '';
		list.style.paddingLeft = '';
		DText.Style.cleanAttrs(list);
		Array.prototype.forEach.call(list.children, function (li) {
			var box = firstCheck(li);
			if (box) {
				dom.remove(box);
			}
			li.classList.remove('dt-todo-item');
			li.removeAttribute('data-checked');
			li.style.textDecoration = '';
			li.style.color = '';
			DText.Style.cleanAttrs(li);
		});
	}

	DText.plugins.add('todolist', {
		requires: ['list'],
		init: function (editor) {
			var kind = {
				tag: 'ul',
				match: isTodo,
				setup: function (list) {
					list.classList.add('dt-todo');
					normalizeList(list);
				},
				teardown: teardown
			};
			DText.lists.kinds.todo = kind;

			editor.registerCommand('todolist', {
				exec: function () {
					DText.lists.toggle(editor, kind);
				},
				isActive: function () {
					var l = DText.lists.closestList(editor, editor.s.current());
					return !!l && isTodo(l);
				}
			});

			var all = function (root) {
				Array.prototype.forEach.call(root.querySelectorAll('ul.dt-todo'), normalizeList);
			};

			// clique na caixa: alterna (sem mover o cursor)
			editor.events.on('mousedown.dttodo', function (e) {
				if (e.target && e.target.classList && e.target.classList.contains('dt-todo-check')) {
					e.preventDefault();
					if (editor.isReadOnly || editor.isDisabled) {
						return;
					}
					var li = e.target.parentNode;
					setChecked(li, !e.target.hasAttribute('checked'));
					editor.synchronize();
					editor.events.fire('afterCommand', 'todolist');
				}
			});
			editor.events.on('click.dttodo', function (e) {
				if (e.target && e.target.classList && e.target.classList.contains('dt-todo-check')) {
					e.preventDefault(); // o estado já foi trocado no mousedown
				}
			});

			// Enter/colar podem criar itens sem caixa ou com caixa duplicada
			editor.events.on('keyup.dttodo', function (e) {
				var l = DText.lists.closestList(editor, editor.s.current());
				if ((e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Delete') && l && isTodo(l)) {
					normalizeList(l);
				}
			});
			editor.events.on('afterSetValue.dttodo', function () {
				all(editor.area);
			});
			// no HTML salvo a caixa fica desativada (no site o leitor não muda o estado)
			editor.events.on('beforeGetValue.dttodo', function (clone) {
				Array.prototype.forEach.call(clone.querySelectorAll('ul.dt-todo .dt-todo-check'), function (c) {
					c.setAttribute('disabled', '');
				});
			});
			all(editor.area);
		},
		destroy: function (editor) {
			editor.events.off('.dttodo');
		}
	});
})(window.DText);;

/* ---- plugins/columns.js ---- */
/**
 * Plugin "columns": layout de 2 a 6 colunas lado a lado (responsivo).
 *
 *   editor.execCommand('columns', 2);         // cria (ou muda para) 2 colunas
 *   editor.execCommand('columns', 4);         // até MAX (6)
 *   editor.execCommand('columns', 'remove');  // tira as colunas mantendo o conteúdo (em sequência)
 *
 * HTML (estilos inline; no site as colunas quebram para uma embaixo da outra em telas estreitas):
 *   <div class="dt-columns" data-columns="2" style="display:flex;flex-wrap:wrap;gap:1.5em;margin:0 0 1em">
 *     <div class="dt-col" style="flex:1 1 14em;min-width:0">…</div> …   (base menor quanto mais colunas: 14em, 10em, 8em, 7em, 6em)
 *   </div>
 * Os blocos selecionados são distribuídos entre as colunas; colunas que faltam recebem um parágrafo vazio.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;
	var ROW_STYLE = 'display:flex;flex-wrap:wrap;gap:1.5em;margin:0 0 1em;';
	var MIN = 2;
	var MAX = 6;
	var BASIS = { 2: 14, 3: 10, 4: 8, 5: 7, 6: 6 };

	/** Largura base de cada coluna: abaixo dela as colunas quebram linha (celular) */
	function colStyle(n) {
		return 'flex:1 1 ' + (BASIS[n] || 6) + 'em;min-width:0;';
	}

	function isRow(n) {
		return dom.isElement(n) && n.classList.contains('dt-columns');
	}

	function cols(row) {
		return Array.prototype.filter.call(row.children, function (c) {
			return c.classList.contains('dt-col');
		});
	}

	function makeCol(editor, n) {
		return dom.create('div', { class: 'dt-col', style: colStyle(n) }, null, editor.doc);
	}

	function closestRow(editor, node) {
		return node ? dom.closest(node, isRow, editor.area) : null;
	}

	/** Muda a quantidade de colunas (as que sobram passam o conteúdo para a última mantida) */
	function resize(editor, row, n) {
		var list = cols(row);
		while (list.length < n) {
			var c = makeCol(editor, n);
			c.appendChild(H.emptyBlock(editor));
			row.appendChild(c);
			list.push(c);
		}
		while (list.length > n) {
			var extra = list.pop();
			var keep = list[list.length - 1];
			while (!dom.isEmpty(extra) && extra.firstChild) {
				keep.appendChild(extra.firstChild);
			}
			dom.remove(extra);
		}
		list.forEach(function (c) {
			c.style.cssText = colStyle(n);
		});
		row.setAttribute('data-columns', String(n));
	}

	function unwrapRow(editor, row) {
		editor.s.preserve(function () {
			cols(row).forEach(function (c) {
				// colunas vazias somem
				if (dom.isEmpty(c)) {
					dom.remove(c);
				} else {
					dom.unwrap(c);
				}
			});
			dom.unwrap(row);
		});
	}

	DText.plugins.add('columns', function (editor) {
		editor.registerCommand('columns', {
			exec: function (cmd, value) {
				var row = closestRow(editor, editor.s.current());
				if (value === 'remove') {
					if (row) {
						unwrapRow(editor, row);
					}
					return;
				}
				var n = Math.max(MIN, Math.min(MAX, parseInt(value, 10) || MIN));
				if (row) {
					editor.s.preserve(function () {
						resize(editor, row, n);
					});
					return;
				}
				editor.s.preserve(function () {
					var blocks = H.topBlocks(editor, function (el) {
						return el === editor.area || (dom.isElement(el) && (el.classList.contains('dt-callout') || el.classList.contains('dt-collapse-body')));
					});
					if (!blocks.length) {
						return;
					}
					// só blocos vizinhos: os demais ficam onde estão
					blocks = H.groupSiblings(blocks)[0];
					var doc = editor.doc;
					row = dom.create('div', { class: 'dt-columns', 'data-columns': String(n), style: ROW_STYLE }, null, doc);
					blocks[0].parentNode.insertBefore(row, blocks[0]);
					var per = Math.ceil(blocks.length / n);
					for (var i = 0; i < n; i++) {
						var col = makeCol(editor, n);
						blocks.slice(i * per, (i + 1) * per).forEach(function (b) {
							col.appendChild(b);
						});
						if (!col.firstChild) {
							col.appendChild(H.emptyBlock(editor));
						}
						row.appendChild(col);
					}
					// um parágrafo depois das colunas, para poder continuar escrevendo fora delas
					if (!row.nextElementSibling) {
						dom.after(row, H.emptyBlock(editor));
					}
				});
			},
			isActive: function (cmd, value) {
				var row = closestRow(editor, editor.s.current());
				if (!row) {
					return false;
				}
				return !value || value === 'remove' || cols(row).length === parseInt(value, 10);
			}
		});
	});

	DText.config.control('columns', {
		tooltip: 'Columns',
		list: [2, 3, 4, 5, 6].map(function (n) {
			return { value: String(n), label: n + ' columns', command: 'columns' };
		}).concat(['|', { value: 'remove', label: 'Remove columns', icon: 'close', command: 'columns' }])
	});
})(window.DText);;

/* ---- plugins/pullquote.js ---- */
/**
 * Plugin "pullquote": citação em destaque com aspa decorativa gigante (“) à esquerda, como letra capitular.
 *
 *   editor.execCommand('pullquote');                                  // cria com os blocos selecionados (ou remove, se o cursor já está numa)
 *   editor.execCommand('pullquote', { lines: 5, color: '#c0392b' });  // cria ou atualiza a citação do cursor
 *   editor.execCommand('pullquote', { author: 'Fulano' });            // linha de autor ("— Fulano"); author: false remove
 *   editor.execCommand('pullquote', 'remove');                        // remove (o texto vira parágrafo)
 *   editor.execCommand('pullquote', { target: blockquote, lines: 3 }); // age numa citação específica
 *
 * O tamanho é dado em LINHAS (2 a 8, padrão 5): a caixa da aspa tem exatamente N × a altura da linha do texto
 * da citação, e o desenho da aspa vai do alto da 1ª linha até a linha de base da N-ésima.
 * Clicar na aspa abre um popup com: linhas, cor, autor e "Remover citação".
 *
 * HTML gerado (só estilos inline: aparece igual no site público sem o CSS do DText):
 *   <blockquote class="dt-pullquote" data-lines="5" data-color="#c0392b" style="…">
 *     <span class="dt-pullquote-mark" aria-hidden="true" style="float:left;height:…;font-size:…;line-height:…;color:#c0392b">“</span>
 *     <p class="dt-pullquote-text" style="margin:0">Texto da citação</p>
 *     <p class="dt-pullquote-author" style="…">— Autor</p>
 *   </blockquote>
 * No editor a aspa recebe contenteditable="false" (retirado do editor.value). Ao carregar um HTML salvo,
 * as citações são reconhecidas pela classe dt-pullquote e voltam a ter o popup.
 *
 * Opção pullquote: { lines, minLines, maxLines, color (null = cor de destaque do tema), fontSize, lineHeight, italic, markFont }.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;
	var Picker = DText.ui.ColorPicker;
	var MARK = '“';

	DText.config.define({
		pullquote: {
			lines: 5,
			minLines: 2,
			maxLines: 8,
			color: null,
			fontSize: '1.25em',
			lineHeight: 1.5,
			italic: true,
			markFont: "Georgia,'Times New Roman',serif"
		}
	});

	/* ---------------------------------------------------------------------- */
	/* Medidas da aspa                                                         */
	/* ---------------------------------------------------------------------- */

	var metricsCache = {};

	/**
	 * Métricas da fonte da aspa (em "em"): asc/desc da fonte e topo/base do desenho do “ acima da linha de base.
	 * Medidas com canvas; sem suporte, usa valores do Georgia.
	 */
	function markMetrics(doc, font) {
		if (metricsCache[font]) {
			return metricsCache[font];
		}
		var m = { asc: 0.917, desc: 0.219, top: 0.75, bottom: 0.49 };
		try {
			var ctx = doc.createElement('canvas').getContext('2d');
			ctx.font = '1000px ' + font; // tamanho grande: as medidas vêm arredondadas em px
			var t = ctx.measureText(MARK);
			if (t.actualBoundingBoxAscent > 0) {
				m.top = t.actualBoundingBoxAscent / 1000;
				m.bottom = -t.actualBoundingBoxDescent / 1000;
			}
			if (t.fontBoundingBoxAscent > 0) {
				m.asc = t.fontBoundingBoxAscent / 1000;
				m.desc = t.fontBoundingBoxDescent / 1000;
			}
		} catch (e) {
			// mantém os valores padrão
		}
		metricsCache[font] = m;
		return m;
	}

	function round(n) {
		return Math.round(n * 10000) / 10000;
	}

	/**
	 * Estilo inline da aspa para N linhas.
	 * Unidades: L = altura da linha do texto (em do blockquote); a caixa da aspa mede N × L.
	 * O desenho vai do topo das maiúsculas da 1ª linha à linha de base da última (aprox. (L-1)/2 + 0,2em de cada lado).
	 */
	function markStyle(doc, o, lines, color) {
		var L = parseFloat(o.lineHeight) || 1.5;
		var met = markMetrics(doc, o.markFont);
		var glyphH = met.top - met.bottom; // altura do desenho do “ (em da aspa)
		var box = lines * L; // altura da caixa (em do blockquote)
		var pad = (L - 1) / 2 + 0.2; // do topo da linha ao topo das maiúsculas
		var target = Math.max(box - 2 * pad, L * 0.8); // altura desejada do desenho
		var S = target / glyphH; // font-size da aspa (em do blockquote)
		// line-height (em da aspa) que põe o topo do desenho a `pad` do topo da caixa
		var lh = 2 * (pad / S + met.top - met.asc) + met.asc + met.desc;
		return [
			'float:left',
			'display:block',
			'height:' + round(box / S) + 'em',
			'margin:0 ' + round(0.3 / S) + 'em 0 0',
			'padding:0',
			'font-family:' + o.markFont,
			'font-size:' + round(S) + 'em',
			'line-height:' + round(lh) + 'em',
			'font-style:normal',
			'font-weight:normal',
			'color:' + color,
			'overflow:visible',
			'user-select:none'
		].join(';') + ';';
	}

	function quoteStyle(o) {
		return [
			'margin:1.5em 0',
			'padding:0',
			'border:0',
			'background:none',
			'overflow:hidden', // contém a aspa (float) mesmo com texto curto
			'font-size:' + o.fontSize,
			'line-height:' + (parseFloat(o.lineHeight) || 1.5),
			'font-style:' + (o.italic ? 'italic' : 'normal'),
			'color:inherit',
			'quotes:none'
		].join(';') + ';';
	}

	var TEXT_STYLE = 'margin:0;padding:0;font-size:1em;line-height:inherit;';
	var AUTHOR_STYLE = 'margin:0.6em 0 0;padding:0;font-size:0.8em;line-height:1.5;font-style:normal;font-weight:bold;';

	/* ---------------------------------------------------------------------- */

	function isQuote(n) {
		return dom.isTag(n, 'blockquote') && n.classList.contains('dt-pullquote');
	}

	function getMark(bq) {
		var c = bq.firstElementChild;
		return c && c.classList.contains('dt-pullquote-mark') ? c : bq.querySelector('.dt-pullquote-mark');
	}

	function getAuthor(bq) {
		return bq.querySelector('.dt-pullquote-author');
	}

	DText.plugins.add('pullquote', function (editor) {
		var o = DText.utils.extend({}, DText.defaults.pullquote, editor.o.pullquote || {});
		var doc = editor.doc;

		var clampLines = function (n) {
			n = parseInt(n, 10);
			if (isNaN(n)) {
				n = o.lines;
			}
			return Math.max(o.minLines, Math.min(o.maxLines, n));
		};
		var defaultColor = function () {
			return Picker.normalize(o.color) || Picker.normalize(H.themeVar(editor, '--dt-accent', '#2563eb')) || '#2563eb';
		};
		var closestQuote = function (node) {
			return node ? dom.closest(node, isQuote, editor.area) : null;
		};

		/** Aplica (ou reaplica) os estilos e garante a estrutura: aspa como 1º filho, textos com classe */
		var render = function (bq) {
			var lines = clampLines(bq.getAttribute('data-lines'));
			var mark = getMark(bq);
			var color = Picker.normalize(bq.getAttribute('data-color')) || (mark && Picker.normalize(mark.style.color)) || defaultColor();
			if (!mark) {
				mark = doc.createElement('span');
			}
			if (bq.firstChild !== mark) {
				bq.insertBefore(mark, bq.firstChild);
			}
			mark.className = 'dt-pullquote-mark';
			mark.textContent = MARK;
			mark.setAttribute('aria-hidden', 'true');
			mark.setAttribute('contenteditable', 'false');
			mark.setAttribute('title', editor.i18n('Pull quote'));
			mark.style.cssText = markStyle(doc, o, lines, color);

			bq.setAttribute('data-lines', String(lines));
			bq.setAttribute('data-color', color);
			bq.style.cssText = quoteStyle(o);

			Array.prototype.forEach.call(bq.children, function (c) {
				if (c === mark) {
					return;
				}
				if (c.classList.contains('dt-pullquote-author')) {
					c.style.cssText = AUTHOR_STYLE;
				} else if (dom.isTag(c, 'p')) {
					c.classList.add('dt-pullquote-text');
					c.style.cssText = TEXT_STYLE;
				}
			});
			// texto solto dentro do blockquote vai para um parágrafo
			Array.prototype.slice.call(bq.childNodes).forEach(function (n) {
				if (dom.isText(n) && n.nodeValue.trim()) {
					var p = dom.create('p', { class: 'dt-pullquote-text', style: TEXT_STYLE }, null, doc);
					bq.insertBefore(p, n);
					p.appendChild(n);
				}
			});
			if (!bq.querySelector('.dt-pullquote-text')) {
				var p0 = dom.create('p', { class: 'dt-pullquote-text', style: TEXT_STYLE }, doc.createElement('br'), doc);
				dom.after(mark, p0);
			}
			return bq;
		};

		var setAuthor = function (bq, name) {
			var a = getAuthor(bq);
			if (name === false || name === null) {
				if (a) {
					dom.remove(a);
				}
				return;
			}
			if (!a) {
				a = dom.create('p', { class: 'dt-pullquote-author', style: AUTHOR_STYLE }, null, doc);
				bq.appendChild(a);
			}
			a.textContent = '— ' + String(name === true ? editor.i18n('Author') : name).replace(/^[—–-]\s*/, '');
		};

		/** Cria a citação com os blocos selecionados */
		var create = function (opts) {
			var bq = dom.create('blockquote', {
				class: 'dt-pullquote',
				'data-lines': String(clampLines(opts.lines)),
				'data-color': Picker.normalize(opts.color) || defaultColor()
			}, null, doc);
			var placeholder = null;
			editor.s.preserve(function () {
				var blocks = H.topBlocks(editor);
				if (!blocks.length) {
					return;
				}
				var group = H.groupSiblings(blocks)[0];
				group[0].parentNode.insertBefore(bq, group[0]);
				group.forEach(function (b) {
					if (dom.isTag(b, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'address'])) {
						if (b.querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6')) {
							// bloco com blocos dentro (ex.: blockquote > p): os filhos entram direto
							while (b.firstChild) {
								bq.appendChild(b.firstChild);
							}
							dom.remove(b);
						} else {
							var p = doc.createElement('p');
							while (b.firstChild) {
								p.appendChild(b.firstChild);
							}
							bq.appendChild(p);
							dom.remove(b);
						}
					} else {
						bq.appendChild(b);
					}
				});
			});
			if (!bq.parentNode) {
				return null;
			}
			render(bq);
			if (opts.author) {
				setAuthor(bq, opts.author);
			}
			// citação sem texto: põe um texto de exemplo selecionado
			var first = bq.querySelector('.dt-pullquote-text');
			if (first && dom.isEmpty(first)) {
				first.innerHTML = '';
				placeholder = doc.createTextNode(editor.i18n('Quote text'));
				first.appendChild(placeholder);
				editor.s.select(placeholder);
			}
			// sempre há um parágrafo depois, para continuar escrevendo
			if (!bq.nextElementSibling) {
				dom.after(bq, H.emptyBlock(editor));
			}
			return bq;
		};

		/** Remove a citação: textos e autor viram parágrafos normais */
		var remove = function (bq) {
			if (editor.popup.isOpen && editor.popup.target && dom.contains(bq, editor.popup.target)) {
				editor.popup.close(true);
			}
			var fn = function () {
				var mark = getMark(bq);
				if (mark) {
					dom.remove(mark);
				}
				Array.prototype.forEach.call(bq.querySelectorAll('.dt-pullquote-text,.dt-pullquote-author'), function (p) {
					p.classList.remove('dt-pullquote-text', 'dt-pullquote-author');
					p.removeAttribute('style');
					DText.Style.cleanAttrs(p);
				});
				dom.unwrap(bq);
			};
			if (editor.s.isInsideEditor() && dom.contains(bq, editor.s.range.startContainer)) {
				editor.s.preserve(fn);
			} else {
				fn();
			}
		};

		editor.registerCommand('pullquote', {
			exec: function (cmd, value) {
				var opts = value && typeof value === 'object' ? value : {};
				if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) {
					opts = { lines: value };
				}
				var bq = opts.target || closestQuote(editor.s.current());
				if (value === 'remove' || opts.remove) {
					if (bq) {
						remove(bq);
					}
					return null;
				}
				if (!bq) {
					return create(opts);
				}
				if (value === undefined) {
					remove(bq); // botão da toolbar dentro de uma citação: alterna
					return null;
				}
				if (opts.lines !== undefined) {
					bq.setAttribute('data-lines', String(clampLines(opts.lines)));
				}
				if (opts.color !== undefined) {
					bq.setAttribute('data-color', Picker.normalize(opts.color) || defaultColor());
				}
				if (opts.author !== undefined) {
					setAuthor(bq, opts.author);
				}
				render(bq);
				if (editor.popup.isOpen) {
					editor.popup.update();
				}
				return bq;
			},
			isActive: function () {
				return !!closestQuote(editor.s.current());
			}
		});

		/* ------------------------------------------------------------------ */
		/* Popup da aspa                                                       */
		/* ------------------------------------------------------------------ */

		var openPopup = function (bq) {
			var mark = getMark(bq);
			if (!mark) {
				return;
			}
			var form = DText.ui.form;
			var lines = form.number(editor, {
				name: 'lines', label: 'Lines',
				value: clampLines(bq.getAttribute('data-lines')),
				min: o.minLines, max: o.maxLines
			});
			lines.onChange(function () {
				var v = parseInt(lines.getValue(), 10);
				if (!isNaN(v) && v >= o.minLines && v <= o.maxLines) {
					editor.execCommand('pullquote', { target: bq, lines: v });
				}
			});

			var picker = new Picker(editor, {
				value: bq.getAttribute('data-color'),
				removeLabel: 'Default',
				onChange: function (c) {
					editor.execCommand('pullquote', { target: bq, color: c || defaultColor() });
					picker.setValue(bq.getAttribute('data-color'));
				}
			});

			var authorBtn = dom.create('button', { type: 'button', class: 'dt-button dt-pullquote-author-btn' }, null, doc);
			var syncAuthor = function () {
				authorBtn.textContent = editor.i18n(getAuthor(bq) ? 'Remove author' : 'Add author');
			};
			syncAuthor();
			authorBtn.addEventListener('click', function () {
				var a = getAuthor(bq);
				editor.execCommand('pullquote', { target: bq, author: a ? false : true });
				syncAuthor();
				a = getAuthor(bq);
				if (a) {
					// seleciona o nome para o usuário digitar por cima
					editor.popup.close(true);
					var r = doc.createRange();
					r.setStart(a.firstChild, 2);
					r.setEnd(a.firstChild, a.firstChild.nodeValue.length);
					editor.s.select(r);
				}
			});

			var removeBtn = dom.create('button', { type: 'button', class: 'dt-button dt-button-danger dt-pullquote-remove' },
				[DText.icons.element('close', doc), dom.create('span', null, editor.i18n('Remove quote'), doc)], doc);
			removeBtn.addEventListener('click', function () {
				editor.execCommand('pullquote', { target: bq, remove: true });
			});

			var title = dom.create('div', { class: 'dt-pullquote-popup-title' }, editor.i18n('Pull quote'), doc);
			var colorTitle = dom.create('div', { class: 'dt-color-title' }, editor.i18n('Color'), doc);
			var actions = dom.create('div', { class: 'dt-pullquote-actions' }, [authorBtn, removeBtn], doc);
			var box = dom.create('div', { class: 'dt-pullquote-popup' }, [title, lines.el, colorTitle, picker.el, actions], doc);
			editor.popup.open(mark, box, { placement: 'right-start', className: 'dt-popup-pullquote', restoreSelection: false });
		};

		editor.events.on('click.dtpullquote', function (e) {
			var mark = e.target && e.target.closest ? e.target.closest('.dt-pullquote-mark') : null;
			if (mark && dom.contains(editor.area, mark) && !editor.isReadOnly && !editor.isDisabled) {
				var bq = closestQuote(mark);
				if (bq) {
					openPopup(bq);
				}
				return false;
			}
		});
		// teclado na aspa: Enter/Espaço abrem o popup
		editor.events.on('mousedown.dtpullquote', function (e) {
			if (e.target && e.target.classList && e.target.classList.contains('dt-pullquote-mark')) {
				e.preventDefault(); // não põe o cursor dentro da aspa
			}
		});

		/* ------------------------------------------------------------------ */
		/* Proteção da estrutura                                               */
		/* ------------------------------------------------------------------ */

		editor.events.on('keydown.dtpullquote', function (e) {
			if ((e.key !== 'Backspace' && e.key !== 'Delete') || !editor.s.isCollapsed()) {
				return;
			}
			var r = editor.s.range;
			var block = editor.s.currentBlock();
			if (!block) {
				return;
			}
			var atStart = function () {
				var t = doc.createRange();
				t.setStart(block, 0);
				t.setEnd(r.startContainer, r.startOffset);
				return dom.text({ textContent: t.toString() }) === '';
			};
			var atEnd = function () {
				var t = doc.createRange();
				t.setStart(r.startContainer, r.startOffset);
				t.setEnd(block, block.childNodes.length);
				return dom.text({ textContent: t.toString() }) === '';
			};
			// Backspace no início do 1º texto da citação: não junta com a aspa
			if (e.key === 'Backspace' && isQuote(block.parentNode) && block.previousElementSibling === getMark(block.parentNode) && atStart()) {
				return false;
			}
			// Delete no fim do bloco logo antes de uma citação: não puxa a aspa
			if (e.key === 'Delete' && atEnd()) {
				var top = block;
				while (top.parentNode && top.parentNode !== editor.area && !top.nextElementSibling) {
					top = top.parentNode;
				}
				if (isQuote(top.nextElementSibling)) {
					return false;
				}
			}
		});

		var repairAll = function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('blockquote.dt-pullquote'), function (bq) {
				var mark = getMark(bq);
				if (!mark || bq.firstChild !== mark || mark.textContent !== MARK || mark.getAttribute('contenteditable') !== 'false') {
					render(bq);
				}
			});
		};
		editor.events.on('afterSetValue.dtpullquote', function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('blockquote.dt-pullquote'), render);
		});
		editor.events.on('keyup.dtpullquote afterCommand.dtpullquote', function () {
			repairAll();
		});

		// No editor.value: sem atributos que só existem no editor
		editor.events.on('beforeGetValue.dtpullquote', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-pullquote-mark'), function (m) {
				m.removeAttribute('contenteditable');
				m.removeAttribute('title');
			});
		});

		Array.prototype.forEach.call(editor.area.querySelectorAll('blockquote.dt-pullquote'), render);

		return function () {
			editor.events.off('.dtpullquote');
		};
	});

	DText.config.control('pullquote', {
		icon: 'pullquote'
	});
})(window.DText);;

/* ---- plugins/image.js ---- */
/**
 * Plugin "image": imagem estática na notícia (URL digitada ou escolhida no uploader do CMS).
 *
 *   editor.execCommand('image');                                   // abre o diálogo
 *   editor.execCommand('image', { url, alt, caption, align, width }); // insere direto
 *   editor.execCommand('image', { target: figura });               // edita (diálogo com os valores atuais)
 *
 * align: '' (normal) | 'left' | 'center' | 'right' — esquerda/direita deixam o texto em volta.
 * width: '' (tamanho natural, até 100%) | '50%' | '400px'...
 *
 * HTML (estilos inline, aparece igual no site):
 *   <figure class="dt-image" data-align="center" style="…"><img src alt style="…"><figcaption style="…">Legenda</figcaption></figure>
 *
 * Opção imageBrowser(editor, {multiple}) → Promise<[{url, thumb, alt}]>: integra o uploader do CMS
 * (botão "Procurar" do diálogo). Sem ela, o diálogo aceita só a URL.
 * Clicar numa imagem do conteúdo abre um popup: editar, alinhar e remover.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		/** Uploader/seletor de imagens do CMS: function (editor, {multiple}) → Promise<[{url, thumb, alt}]> */
		imageBrowser: null
	});

	var ALIGNS = ['', 'left', 'center', 'right'];

	function figureStyle(align, width) {
		var st = 'margin:0 0 1em;';
		if (align === 'left') {
			st = 'float:left;margin:0.3em 1.2em 1em 0;' + (width ? '' : 'max-width:50%;');
		} else if (align === 'right') {
			st = 'float:right;margin:0.3em 0 1em 1.2em;' + (width ? '' : 'max-width:50%;');
		} else if (align === 'center') {
			st = 'margin:0 auto 1em;text-align:center;';
		}
		if (width) {
			st += 'width:' + width + ';max-width:100%;';
		}
		return st;
	}

	function imgStyle(width) {
		return width ? 'display:block;width:100%;height:auto;' : 'max-width:100%;height:auto;';
	}

	var CAPTION_STYLE = 'margin:0.4em 0 0;font-size:0.85em;line-height:1.4;color:#6b7280;text-align:center;';

	/** Normaliza a largura digitada: '50' → '50%', '400px' fica */
	function cleanWidth(w) {
		w = String(w || '').trim();
		if (/^\d+(\.\d+)?$/.test(w)) {
			return w + (parseFloat(w) <= 100 ? '%' : 'px');
		}
		return /^\d+(\.\d+)?(px|%|em|rem)$/.test(w) ? w : '';
	}

	/** Dados {url, alt, caption, align, width} de uma figura/imagem do conteúdo */
	function read(el) {
		var fig = dom.isTag(el, 'figure') ? el : null;
		var img = fig ? fig.querySelector('img') : el;
		var cap = fig ? fig.querySelector('figcaption') : null;
		return {
			url: img ? img.getAttribute('src') || '' : '',
			alt: img ? img.getAttribute('alt') || '' : '',
			caption: cap ? cap.textContent : '',
			align: (fig && fig.getAttribute('data-align')) || '',
			width: (fig && fig.style.width) || (img && img.getAttribute('width') ? img.getAttribute('width') + 'px' : '')
		};
	}

	/** Cria (ou atualiza) a figura; a <img> existente é reaproveitada (popups ancorados nela continuam abertos) */
	function build(editor, data, fig, oldImg) {
		var doc = editor.doc;
		var align = ALIGNS.indexOf(data.align) !== -1 ? data.align : '';
		var width = cleanWidth(data.width);
		fig = fig || doc.createElement('figure');
		var img = oldImg || fig.querySelector('img') || doc.createElement('img');
		fig.innerHTML = '';
		fig.className = 'dt-image';
		if (align) {
			fig.setAttribute('data-align', align);
		} else {
			fig.removeAttribute('data-align');
		}
		fig.style.cssText = figureStyle(align, width);
		img.setAttribute('src', data.url);
		img.setAttribute('alt', data.alt || '');
		img.removeAttribute('width');
		img.removeAttribute('height');
		img.style.cssText = imgStyle(width);
		fig.appendChild(img);
		if (data.caption) {
			fig.appendChild(dom.create('figcaption', { style: CAPTION_STYLE }, data.caption, doc));
		}
		return fig;
	}

	/** Largura salva → porcentagem do slider (px vira % da largura da área; vazio = automático) */
	function toPercent(editor, w) {
		w = String(w || '');
		if (/%$/.test(w)) {
			return Math.round(parseFloat(w));
		}
		if (/px$/.test(w)) {
			var area = editor.area.clientWidth || 800;
			return Math.max(10, Math.min(100, Math.round(parseFloat(w) / area * 100)));
		}
		return null;
	}

	/**
	 * Controle de largura: slider de 10% a 100% + "Tamanho original" (sem largura).
	 * @returns {{el, getValue(): string, setValue(w), onChange(fn)}}
	 */
	function widthControl(editor, width) {
		var doc = editor.doc;
		var f = DText.ui.form;
		var pct = toPercent(editor, width);
		var slider = f.slider(editor, { name: 'widthPercent', label: 'Width', min: 10, max: 100, step: 5, unit: '%', value: pct || 100 });
		var auto = f.checkbox(editor, { name: 'widthAuto', label: 'Original size', value: pct === null });
		var listeners = [];
		var sync = function () {
			slider.input.disabled = !!auto.getValue();
			slider.el.classList.toggle('dt-disabled-field', !!auto.getValue());
		};
		var api = {
			el: dom.create('div', { class: 'dt-image-width' }, [slider.el, auto.el], doc),
			getValue: function () {
				return auto.getValue() ? '' : slider.getValue() + '%';
			},
			onChange: function (fn) {
				listeners.push(fn);
			}
		};
		var fire = function () {
			sync();
			listeners.forEach(function (fn) {
				fn(api.getValue());
			});
		};
		slider.input.addEventListener('input', fire);
		auto.input.addEventListener('change', fire);
		sync();
		return api;
	}

	DText.plugins.add('image', function (editor) {
		var doc = editor.doc;

		/** Figura que contém a imagem (uma <img> solta é trocada por figura ao editar) */
		var figureOf = function (img) {
			var f = dom.closest(img, 'figure', editor.area);
			return f && f.classList.contains('dt-image') ? f : null;
		};

		var dialog = function (target) {
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var data = target ? read(target) : { url: '', alt: '', caption: '', align: '', width: '' };
			var f = DText.ui.form;
			var url = f.input(editor, { name: 'url', label: 'Image URL', value: data.url, placeholder: 'https://', type: 'url' });
			var preview = dom.create('div', { class: 'dt-image-preview' }, null, doc);
			var showPreview = function () {
				preview.innerHTML = '';
				var u = url.getValue().trim();
				if (u) {
					preview.appendChild(dom.create('img', { src: u, alt: '' }, null, doc));
				}
			};
			url.onChange(showPreview);
			showPreview();

			var picker = H.hasImagePicker(editor);
			if (picker) {
				var browse = dom.create('button', { type: 'button', class: 'dt-button' },
					[DText.icons.element('image', doc), dom.create('span', null, editor.i18n('Browse'), doc)], doc);
				browse.addEventListener('click', function () {
					H.pickImages(editor, { multiple: false }).then(function (list) {
						if (list && list[0]) {
							url.setValue(list[0].url);
							if (list[0].alt && !alt.getValue()) {
								alt.setValue(list[0].alt);
							}
							showPreview();
						}
					});
				});
				url.el.appendChild(browse);
				url.el.classList.add('dt-field-with-button');
			}
			var alt = f.input(editor, { name: 'alt', label: 'Alternative text', value: data.alt, hint: 'Describes the image for accessibility and search engines' });
			var caption = f.input(editor, { name: 'caption', label: 'Caption', value: data.caption });
			var align = f.select(editor, { name: 'align', label: 'Align', value: data.align, options: [
				{ value: '', label: 'Normal' }, { value: 'left', label: 'Left (text around)' },
				{ value: 'center', label: 'Align center' }, { value: 'right', label: 'Right (text around)' }
			] });
			var widthCtl = widthControl(editor, data.width);
			var form = f.form(editor, [url, preview, alt, caption, align, widthCtl.el]);

			var d = editor.dialog({
				title: target ? 'Image properties' : 'Insert image',
				content: form.el,
				width: 480,
				buttons: [
					{ text: 'Cancel', value: null },
					{ text: target ? 'Save' : 'Insert', value: 'ok', variant: 'primary', action: function () {
						if (!url.getValue().trim()) {
							url.input.classList.add('dt-invalid');
							url.input.focus();
							return false;
						}
						return true;
					} }
				]
			});
			setTimeout(function () {
				url.input.focus();
			}, 0);
			d.result.then(function (v) {
				if (v !== 'ok') {
					return;
				}
				var vals = form.values();
				vals.url = vals.url.trim();
				vals.width = widthCtl.getValue();
				editor.execCommand('image', DText.utils.extend(vals, { target: target || null, _range: range }));
			});
			return d;
		};

		editor.registerCommand('image', {
			exec: function (cmd, value) {
				if (!value || (value.target && !value.url)) {
					return dialog(value && value.target ? (figureOf(value.target) || value.target) : null);
				}
				if (value.target) {
					var t = figureOf(value.target) || value.target;
					var isFig = dom.isTag(t, 'figure');
					var parent = t.parentNode;
					var next = t.nextSibling;
					var fig = build(editor, value, isFig ? t : null, isFig ? null : t);
					if (!isFig) {
						parent.insertBefore(fig, next);
					}
					return fig;
				}
				return H.insertBlock(editor, build(editor, value), value._range);
			},
			isActive: function () {
				var n = editor.s.current();
				return !!(n && dom.closest(n, 'figure', editor.area));
			}
		});

		/** Popup ao clicar numa imagem: editar, alinhar, remover */
		var openPopup = function (img) {
			var target = figureOf(img) || img;
			var bar = dom.create('div', { class: 'dt-media-popup' }, null, doc);
			var btn = function (icon, label, fn, active) {
				var b = dom.create('button', { type: 'button', class: 'dt-btn' + (active ? ' dt-active' : ''), title: editor.i18n(label), 'aria-label': editor.i18n(label) },
					DText.icons.element(icon, doc), doc);
				b.addEventListener('click', fn);
				bar.appendChild(b);
			};
			var cur = read(target);
			btn('image', 'Image properties', function () {
				editor.popup.close(true);
				dialog(target);
			});
			[['left', 'Left (text around)'], ['center', 'Align center'], ['right', 'Right (text around)']].forEach(function (a) {
				btn(a[0], a[1], function () {
					var d = read(target);
					d.align = d.align === a[0] ? '' : a[0];
					var fig = editor.execCommand('image', DText.utils.extend(d, { target: target }));
					editor.popup.close(true);
					openPopup(fig.querySelector('img'));
				}, cur.align === a[0]);
			});
			// largura ao vivo
			var wc = widthControl(editor, cur.width);
			wc.onChange(function (w) {
				var d = read(target);
				d.width = w;
				target = editor.execCommand('image', DText.utils.extend(d, { target: target }));
				editor.popup.update();
			});
			wc.el.classList.add('dt-image-width-popup');
			bar.appendChild(wc.el);
			btn('close', 'Remove image', function () {
				editor.popup.close(true);
				dom.remove(target);
				editor.synchronize();
			});
			editor.popup.open(img, bar, { placement: 'top-start', className: 'dt-popup-media', restoreSelection: false, onClose: function () {
				if (!resizing) {
					hideHandles();
				}
			} });
			showHandles(target);
		};

		/* ------------------------------------------------------------------ */
		/* Redimensionar arrastando (fase 7)                                   */
		/* ------------------------------------------------------------------ */

		var handles = null;
		var handleFor = null;
		var resizing = null;

		function placeHandles() {
			if (!handles || !handleFor || !handleFor.isConnected) {
				hideHandles();
				return;
			}
			var img = handleFor.querySelector ? (handleFor.querySelector('img') || handleFor) : handleFor;
			var wr = editor.workplace.getBoundingClientRect();
			var r = img.getBoundingClientRect();
			handles.style.left = (r.left - wr.left + editor.workplace.scrollLeft) + 'px';
			handles.style.top = (r.top - wr.top + editor.workplace.scrollTop) + 'px';
			handles.style.width = r.width + 'px';
			handles.style.height = r.height + 'px';
			var label = handles.querySelector('.dt-resizer-size');
			var w = (dom.isTag(handleFor, 'figure') && handleFor.style.width) || '';
			label.textContent = w ? w.replace(/\.\d+%$/, '%') : Math.round(r.width) + ' px';
		}

		function showHandles(target) {
			if (!handles) {
				handles = dom.create('div', { class: 'dt-resizer', 'aria-hidden': 'true' }, null, doc);
				['nw', 'ne', 'sw', 'se'].forEach(function (pos) {
					var h = dom.create('span', { class: 'dt-resizer-handle dt-resizer-' + pos, 'data-pos': pos }, null, doc);
					h.addEventListener('pointerdown', startResize);
					handles.appendChild(h);
				});
				handles.appendChild(dom.create('span', { class: 'dt-resizer-size' }, null, doc));
				editor.workplace.appendChild(handles);
			}
			handleFor = target;
			handles.style.display = '';
			placeHandles();
		}

		function hideHandles() {
			if (handles) {
				handles.style.display = 'none';
			}
			handleFor = null;
		}

		function startResize(e) {
			if (!handleFor) {
				return;
			}
			e.preventDefault();
			e.stopPropagation();
			var fig = handleFor;
			var img = fig.querySelector ? (fig.querySelector('img') || fig) : fig;
			var box = (dom.isTag(fig, 'figure') ? fig.parentNode : img.parentNode) || editor.area;
			var cs = editor.win.getComputedStyle(box);
			var inner = box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
			var pos = e.target.getAttribute('data-pos');
			var d = read(fig);
			resizing = {
				fig: fig, x: e.clientX, w: img.getBoundingClientRect().width, inner: inner || 1,
				dir: /w$/.test(pos) ? -1 : 1,
				// centralizada cresce para os dois lados
				factor: d.align === 'center' ? 2 : 1,
				pct: null
			};
			editor.history && editor.history.snapshot();
			editor.popup.close(true);
			handles.classList.add('dt-resizing');
			doc.addEventListener('pointermove', moveResize);
			doc.addEventListener('pointerup', endResize);
		}

		function moveResize(e) {
			var R = resizing;
			if (!R) {
				return;
			}
			var w = R.w + (e.clientX - R.x) * R.dir * R.factor;
			var pct = Math.max(10, Math.min(100, Math.round(w / R.inner * 100)));
			R.pct = pct;
			if (dom.isTag(R.fig, 'figure')) {
				R.fig.style.width = pct + '%';
				R.fig.style.maxWidth = '100%';
				var img = R.fig.querySelector('img');
				if (img) {
					img.style.width = '100%';
					img.style.display = 'block';
					img.style.height = 'auto';
				}
			}
			placeHandles();
		}

		function endResize() {
			var R = resizing;
			doc.removeEventListener('pointermove', moveResize);
			doc.removeEventListener('pointerup', endResize);
			resizing = null;
			if (handles) {
				handles.classList.remove('dt-resizing');
			}
			if (!R) {
				return;
			}
			var target = R.fig;
			if (R.pct !== null) {
				var d = read(target);
				d.width = R.pct + '%';
				target = editor.execCommand('image', DText.utils.extend(d, { target: target }));
			}
			var img = target.querySelector ? (target.querySelector('img') || target) : target;
			openPopup(img);
		}

		var reposition = function () {
			if (handleFor) {
				placeHandles();
			}
		};
		editor.workplace.addEventListener('scroll', reposition);
		editor.win.addEventListener('resize', reposition);
		editor.events.on('change.dtimageresize afterSetValue.dtimageresize', function () {
			if (handleFor && !handleFor.isConnected) {
				hideHandles();
			} else {
				reposition();
			}
		});
		editor.events.on('keydown.dtimageresize', function () {
			if (!resizing) {
				hideHandles();
			}
		});

		/* ------------------------------------------------------------------ */
		/* Arrastar uma imagem do texto para outro lugar (fase 7)              */
		/* ------------------------------------------------------------------ */

		var moving = null;
		editor.events.on('dragstart.dtimagemove', function (e) {
			var img = e.target;
			var fig = dom.isTag(img, 'img') ? figureOf(img) : null;
			if (!fig || !dom.contains(editor.area, fig)) {
				return;
			}
			moving = fig;
			hideHandles();
			editor.popup.close(true);
			try {
				e.dataTransfer.setData('text/x-dtext-figure', '1');
				e.dataTransfer.effectAllowed = 'move';
			} catch (err) {
				// navegador antigo
			}
		});
		editor.events.on('dragover.dtimagemove', function (e) {
			if (moving) {
				e.preventDefault();
				e.dataTransfer.dropEffect = 'move';
			}
		});
		editor.events.on('drop.dtimagemove', function (e) {
			if (!moving) {
				return;
			}
			var fig = moving;
			moving = null;
			var r = doc.caretRangeFromPoint ? doc.caretRangeFromPoint(e.clientX, e.clientY) :
				(doc.caretPositionFromPoint ? (function () {
					var p = doc.caretPositionFromPoint(e.clientX, e.clientY);
					var rr = doc.createRange();
					rr.setStart(p.offsetNode, p.offset);
					return rr;
				})() : null);
			var node = r && r.startContainer;
			var block = node ? H.topBlockOf(editor, node.nodeType === 1 ? node : node.parentNode) : null;
			if (!block || block === fig || fig.contains(block)) {
				return false;
			}
			editor.history && editor.history.snapshot();
			var br = block.getBoundingClientRect();
			if (e.clientY > br.top + br.height / 2) {
				dom.after(block, fig);
			} else {
				block.parentNode.insertBefore(fig, block);
			}
			editor.synchronize();
			return false;
		});
		editor.events.on('dragend.dtimagemove', function () {
			moving = null;
		});

		editor.events.on('click.dtimage', function (e) {
			var img = e.target;
			if (dom.isTag(img, 'img') && dom.contains(editor.area, img) && !dom.closest(img, function (n) {
				return dom.isElement(n) && n.classList.contains('dt-gallery');
			}, editor.area) && !editor.isReadOnly) {
				openPopup(img);
			}
		});
		editor.events.on('dblclick.dtimage', function (e) {
			var img = e.target;
			if (dom.isTag(img, 'img') && dom.contains(editor.area, img) && !dom.closest(img, function (n) {
				return dom.isElement(n) && n.classList.contains('dt-gallery');
			}, editor.area) && !editor.isReadOnly) {
				editor.popup.close(true);
				dialog(figureOf(img) || img);
				return false;
			}
		});

		return function () {
			editor.events.off('.dtimage .dtimageresize .dtimagemove');
			editor.workplace.removeEventListener('scroll', reposition);
			editor.win.removeEventListener('resize', reposition);
			if (handles) {
				dom.remove(handles);
			}
		};
	});
})(window.DText);;

/* ---- public/gallery-viewer.js ---- */
/**
 * Visualizador das galerias do DText (para o SITE público e também usado pelo editor).
 *
 * No site, inclua uma vez no modelo da página de notícia (não precisa do editor nem de jQuery):
 *   <script src="/assets/dtext/dist/dtext-gallery.js" defer></script>
 * Clicar na capa de uma .dt-gallery abre a galeria em tela cheia: foto grande, setas anterior/próxima, contador,
 * legenda, miniaturas, teclado (← → Esc), deslizar o dedo no celular. Sem este arquivo, a capa abre a 1ª foto (link normal).
 *
 *   DTextGalleryViewer.open(elementoGaleria, indice);
 *   DTextGalleryViewer.labels.close = 'Fechar';   // textos
 *
 * Lê as fotos de: .dt-gallery-item[href] (foto), [data-thumb] (miniatura), [data-alt] (legenda); título em data-title.
 */
(function (factory) {
	'use strict';
	factory(window, document);
})(function dtextGalleryViewer(window, document) {
	'use strict';

	if (window.DTextGalleryViewer && window.DTextGalleryViewer.open) {
		return;
	}

	var labels = {
		close: 'Fechar',
		prev: 'Foto anterior',
		next: 'Próxima foto',
		gallery: 'Galeria de fotos',
		of: 'de'
	};

	var CSS = '' +
		'.dtgv{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:rgba(10,12,16,.96);color:#fff;' +
		'font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;opacity:0;transition:opacity .2s}' +
		'.dtgv.dtgv-on{opacity:1}' +
		'.dtgv *{box-sizing:border-box}' +
		'.dtgv-top{display:flex;align-items:center;gap:12px;padding:12px 16px;flex:none}' +
		'.dtgv-title{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:600;font-size:15px}' +
		'.dtgv-count{opacity:.75;font-variant-numeric:tabular-nums}' +
		'.dtgv-btn{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;' +
		'background:rgba(255,255,255,.1);color:#fff;cursor:pointer;transition:background .15s}' +
		'.dtgv-btn:hover,.dtgv-btn:focus-visible{background:rgba(255,255,255,.25);outline:none}' +
		'.dtgv-btn svg{width:24px;height:24px;fill:currentColor}' +
		'.dtgv-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:0 64px;touch-action:pan-y}' +
		'.dtgv-fig{margin:0;max-width:100%;max-height:100%;display:flex;flex-direction:column;align-items:center}' +
		'.dtgv-img{display:block;max-width:100%;max-height:calc(100vh - 210px);object-fit:contain;border-radius:4px;' +
		'box-shadow:0 10px 40px rgba(0,0,0,.5);transition:opacity .25s,transform .25s;user-select:none;-webkit-user-drag:none}' +
		'.dtgv-img.dtgv-loading{opacity:0;transform:scale(.98)}' +
		'.dtgv-cap{margin-top:10px;max-width:800px;text-align:center;opacity:.85;min-height:1.4em}' +
		'.dtgv-nav{position:absolute;top:50%;transform:translateY(-50%);width:52px;height:52px}' +
		'.dtgv-prev{left:8px}.dtgv-next{right:8px}' +
		'.dtgv-nav[disabled]{opacity:.25;cursor:default}' +
		'.dtgv-thumbs{flex:none;display:flex;gap:6px;padding:10px 16px 16px;overflow-x:auto;scrollbar-width:thin;justify-content:safe center}' +
		'.dtgv-thumb{flex:none;width:64px;height:64px;padding:0;border:2px solid transparent;border-radius:6px;overflow:hidden;' +
		'background:#222;cursor:pointer;opacity:.55;transition:opacity .15s,border-color .15s}' +
		'.dtgv-thumb:hover{opacity:.9}' +
		'.dtgv-thumb.dtgv-active{opacity:1;border-color:#fff}' +
		'.dtgv-thumb img{display:block;width:100%;height:100%;object-fit:cover}' +
		'@media (max-width:600px){.dtgv-stage{padding:0 6px}.dtgv-nav{width:40px;height:40px;background:rgba(0,0,0,.45)}' +
		'.dtgv-thumb{width:52px;height:52px}.dtgv-img{max-height:calc(100vh - 190px)}}';

	var ICONS = {
		close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
		prev: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
		next: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z'
	};

	function el(tag, cls, attrs) {
		var n = document.createElement(tag);
		if (cls) {
			n.className = cls;
		}
		if (attrs) {
			Object.keys(attrs).forEach(function (k) {
				n.setAttribute(k, attrs[k]);
			});
		}
		return n;
	}

	function iconButton(cls, icon, label) {
		var b = el('button', 'dtgv-btn ' + cls, { type: 'button', 'aria-label': label, title: label });
		b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[icon] + '"/></svg>';
		return b;
	}

	function addStyle() {
		if (document.getElementById('dtgv-style')) {
			return;
		}
		var s = el('style', null, { id: 'dtgv-style' });
		s.textContent = CSS;
		(document.head || document.documentElement).appendChild(s);
	}

	/** Fotos de uma galeria (formato novo: âncoras com data-thumb; antigo: âncoras com <img>) */
	function photosOf(gallery) {
		return Array.prototype.map.call(gallery.querySelectorAll('.dt-gallery-item'), function (a) {
			var img = a.querySelector('img');
			return {
				url: a.getAttribute('href') || (img && img.getAttribute('src')) || '',
				thumb: a.getAttribute('data-thumb') || (img && img.getAttribute('src')) || a.getAttribute('href') || '',
				alt: a.getAttribute('data-alt') || (img && img.getAttribute('alt')) || ''
			};
		}).filter(function (p) {
			return p.url;
		});
	}

	var current = null;

	function open(gallery, index) {
		var photos = photosOf(gallery);
		if (!photos.length) {
			return null;
		}
		close();
		addStyle();
		var title = gallery.getAttribute('data-title') || labels.gallery;
		var lastFocus = document.activeElement;
		var bodyOverflow = document.body.style.overflow;
		var pos = Math.max(0, Math.min(photos.length - 1, index || 0));

		var root = el('div', 'dtgv', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
		var top = el('div', 'dtgv-top');
		var tTitle = el('div', 'dtgv-title');
		tTitle.textContent = title;
		var count = el('div', 'dtgv-count', { 'aria-live': 'polite' });
		var btnClose = iconButton('dtgv-close', 'close', labels.close);
		top.appendChild(tTitle);
		top.appendChild(count);
		top.appendChild(btnClose);

		var stage = el('div', 'dtgv-stage');
		var fig = el('figure', 'dtgv-fig');
		var img = el('img', 'dtgv-img', { alt: '' });
		var cap = el('figcaption', 'dtgv-cap');
		fig.appendChild(img);
		fig.appendChild(cap);
		var prev = iconButton('dtgv-nav dtgv-prev', 'prev', labels.prev);
		var next = iconButton('dtgv-nav dtgv-next', 'next', labels.next);
		stage.appendChild(prev);
		stage.appendChild(fig);
		stage.appendChild(next);

		var strip = el('div', 'dtgv-thumbs', { role: 'tablist' });
		var thumbs = photos.map(function (p, i) {
			var b = el('button', 'dtgv-thumb', { type: 'button', 'aria-label': (i + 1) + ' ' + labels.of + ' ' + photos.length });
			var t = el('img', null, { src: p.thumb, alt: '', loading: 'lazy' });
			b.appendChild(t);
			b.addEventListener('click', function () {
				show(i);
			});
			strip.appendChild(b);
			return b;
		});
		if (photos.length < 2) {
			strip.style.display = 'none';
			prev.style.display = next.style.display = 'none';
		}

		root.appendChild(top);
		root.appendChild(stage);
		root.appendChild(strip);

		var preload = function (i) {
			if (photos[i]) {
				(new window.Image()).src = photos[i].url;
			}
		};

		function show(i) {
			if (i < 0 || i >= photos.length) {
				return;
			}
			pos = i;
			var p = photos[i];
			img.classList.add('dtgv-loading');
			var done = function () {
				img.classList.remove('dtgv-loading');
			};
			img.onload = done;
			img.onerror = done;
			img.src = p.url;
			img.alt = p.alt;
			if (img.complete) {
				setTimeout(done, 16);
			}
			cap.textContent = p.alt;
			count.textContent = (i + 1) + ' ' + labels.of + ' ' + photos.length;
			prev.disabled = i === 0;
			next.disabled = i === photos.length - 1;
			thumbs.forEach(function (b, k) {
				b.classList.toggle('dtgv-active', k === i);
				b.setAttribute('aria-selected', k === i ? 'true' : 'false');
			});
			if (thumbs[i] && thumbs[i].scrollIntoView) {
				thumbs[i].scrollIntoView({ block: 'nearest', inline: 'center' });
			}
			preload(i + 1);
			preload(i - 1);
		}

		var onKey = function (e) {
			if (e.key === 'ArrowRight') {
				show(pos + 1);
			} else if (e.key === 'ArrowLeft') {
				show(pos - 1);
			} else if (e.key === 'Escape') {
				close();
			} else if (e.key === 'Tab') {
				// foco preso dentro do visualizador
				var f = Array.prototype.filter.call(root.querySelectorAll('button'), function (b) {
					return !b.disabled && b.offsetParent !== null;
				});
				if (f.length) {
					var first = f[0];
					var last = f[f.length - 1];
					if (e.shiftKey && document.activeElement === first) {
						last.focus();
					} else if (!e.shiftKey && document.activeElement === last) {
						first.focus();
					} else {
						return;
					}
				}
			} else {
				return;
			}
			e.preventDefault();
			e.stopPropagation();
		};

		// deslizar o dedo
		var startX = null;
		var startY = 0;
		stage.addEventListener('touchstart', function (e) {
			if (e.touches.length === 1) {
				startX = e.touches[0].clientX;
				startY = e.touches[0].clientY;
			}
		}, { passive: true });
		stage.addEventListener('touchend', function (e) {
			if (startX === null) {
				return;
			}
			var dx = e.changedTouches[0].clientX - startX;
			var dy = e.changedTouches[0].clientY - startY;
			startX = null;
			if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
				show(pos + (dx < 0 ? 1 : -1));
			}
		});

		prev.addEventListener('click', function () {
			show(pos - 1);
		});
		next.addEventListener('click', function () {
			show(pos + 1);
		});
		btnClose.addEventListener('click', close);
		// clique no fundo (fora da foto e dos botões) fecha
		stage.addEventListener('click', function (e) {
			if (e.target === stage) {
				close();
			}
		});

		document.addEventListener('keydown', onKey, true);
		document.body.appendChild(root);
		document.body.style.overflow = 'hidden';
		show(pos);
		// força o estilo inicial antes da transição
		void root.offsetWidth;
		root.classList.add('dtgv-on');
		btnClose.focus();

		current = {
			root: root,
			show: show,
			destroy: function () {
				document.removeEventListener('keydown', onKey, true);
				document.body.style.overflow = bodyOverflow;
				if (root.parentNode) {
					root.parentNode.removeChild(root);
				}
				if (lastFocus && lastFocus.focus) {
					try {
						lastFocus.focus({ preventScroll: true });
					} catch (err) {
						lastFocus.focus();
					}
				}
			},
			get index() {
				return pos;
			}
		};
		return current;
	}

	function close() {
		if (current) {
			var c = current;
			current = null;
			c.destroy();
		}
	}

	// clique na capa (no site); dentro do editor quem decide é o plugin
	document.addEventListener('click', function (e) {
		if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) {
			return;
		}
		var t = e.target;
		var cover = t && t.closest ? t.closest('.dt-gallery-cover, .dt-gallery-open') : null;
		var gallery = cover ? cover.closest('.dt-gallery') : null;
		if (!gallery || gallery.closest('[contenteditable="true"]')) {
			return;
		}
		e.preventDefault();
		open(gallery, 0);
	});

	window.DTextGalleryViewer = {
		open: open,
		close: close,
		labels: labels,
		photos: photosOf,
		get current() {
			return current;
		},
		/** Código-fonte, para injetar o visualizador em outro documento (ex.: visualização do editor) */
		source: '(' + dtextGalleryViewer.toString() + ')(window, document);'
	};
});;

/* ---- plugins/gallery.js ---- */
/**
 * Plugin "gallery": galeria de fotos com nome, capa e fotos.
 *
 *   editor.execCommand('gallery');                     // diálogo para criar
 *   editor.execCommand('gallery', {
 *       title: 'Enchente no centro',
 *       cover: { url: 'capa.jpg', alt: '…' },            // padrão: a 1ª foto
 *       photos: [{ url: 'foto1.jpg', thumb: 'foto1-p.jpg', alt: '…' }, …]
 *   });
 *   editor.execCommand('gallery', { target: el });      // edita (diálogo com os dados atuais)
 *
 * HTML (na notícia aparecem só o rótulo "Galeria de Fotos" e a capa com o selo "N fotos"; as fotos ficam ocultas):
 *   <div class="dt-gallery" data-title="Nome" style="…">
 *     <p class="dt-gallery-title" style="…">Galeria de Fotos</p>
 *     <a class="dt-gallery-cover" href="foto1.jpg" style="…"><img src="capa.jpg" alt style="…"><span class="dt-gallery-badge" style="…">12 fotos</span></a>
 *     <div class="dt-gallery-items" hidden style="display:none">
 *       <a class="dt-gallery-item" href="foto1.jpg" data-thumb="foto1-p.jpg" data-alt="legenda"></a> …
 *     </div>
 *   </div>
 * No site, dist/dtext-gallery.js (src/public/gallery-viewer.js) abre a galeria em tela cheia ao clicar na capa
 * (setas, contador, legenda, miniaturas, teclado, toque). Sem ele, a capa abre a 1ª foto. Rótulo: opção gallery.label.
 * No editor a galeria é um bloco único (contenteditable="false", retirado do editor.value); clicar abre o popup
 * "Editar galeria / Remover", duplo clique abre o diálogo. As fotos vêm da opção imageBrowser (uploader do CMS) ou por URL.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		gallery: { label: 'Photo gallery' }
	});

	var BOX_STYLE = 'clear:both;margin:0 0 1.5em;';
	var TITLE_STYLE = 'margin:0 0 8px;font-weight:bold;font-size:1.1em;line-height:1.3;';
	var COVER_LINK_STYLE = 'position:relative;display:block;overflow:hidden;border-radius:8px;background:#111;cursor:zoom-in;';
	var COVER_STYLE = 'display:block;width:100%;height:auto;max-height:460px;object-fit:cover;margin:0;';
	var BADGE_STYLE = 'position:absolute;right:12px;bottom:12px;display:inline-block;padding:6px 12px;border-radius:999px;' +
		'background:rgba(0,0,0,0.68);color:#fff;font:600 13px/1.2 system-ui,-apple-system,Segoe UI,Arial,sans-serif;';

	function isGallery(n) {
		return dom.isElement(n) && n.classList.contains('dt-gallery');
	}

	/** Dados de uma galeria do conteúdo */
	function read(el) {
		var coverImg = el.querySelector('.dt-gallery-cover img');
		var t = el.querySelector('.dt-gallery-title');
		var title = el.getAttribute('data-title');
		if (title === null && t) {
			title = (t.firstChild && t.firstChild.nodeType === 3 ? t.firstChild.nodeValue : t.textContent).trim();
		}
		return {
			title: title || '',
			cover: coverImg ? { url: coverImg.getAttribute('src') || '', alt: coverImg.getAttribute('alt') || '' } : null,
			photos: Array.prototype.map.call(el.querySelectorAll('.dt-gallery-item'), function (a) {
				// formato atual: data-thumb/data-alt; antigo: <img> dentro do link
				var img = a.querySelector('img');
				return {
					url: a.getAttribute('href') || (img && img.getAttribute('src')) || '',
					thumb: a.getAttribute('data-thumb') || (img ? img.getAttribute('src') || '' : ''),
					alt: a.getAttribute('data-alt') || (img ? img.getAttribute('alt') || '' : '')
				};
			}).filter(function (p) {
				return p.url;
			})
		};
	}

	DText.plugins.add('gallery', function (editor) {
		var doc = editor.doc;
		var i18n = function (s) {
			return editor.i18n(s);
		};

		/** Monta o elemento da galeria */
		var build = function (data, el) {
			var photos = (data.photos || []).filter(function (p) {
				return p && p.url;
			});
			var cover = data.cover && data.cover.url ? data.cover : photos[0] || null;
			el = el || doc.createElement('div');
			el.innerHTML = '';
			el.className = 'dt-gallery';
			el.style.cssText = BOX_STYLE;
			el.setAttribute('data-title', data.title || '');
			el.setAttribute('contenteditable', 'false');

			var label = (editor.o.gallery && editor.o.gallery.label) || 'Photo gallery';
			el.appendChild(dom.create('p', { class: 'dt-gallery-title', style: TITLE_STYLE }, i18n(label), doc));

			var count = DText.utils.format(i18n(photos.length === 1 ? '%d photo' : '%d photos'), photos.length);
			if (cover) {
				var link = dom.create('a', {
					class: 'dt-gallery-cover', href: photos[0] ? photos[0].url : cover.url, style: COVER_LINK_STYLE,
					title: data.title || i18n(label)
				}, null, doc);
				link.appendChild(dom.create('img', { src: cover.url, alt: cover.alt || data.title || '', style: COVER_STYLE }, null, doc));
				link.appendChild(dom.create('span', { class: 'dt-gallery-badge', style: BADGE_STYLE }, '\u25A6 ' + count, doc));
				el.appendChild(link);
			}
			var items = dom.create('div', { class: 'dt-gallery-items', hidden: '', style: 'display:none;' }, null, doc);
			photos.forEach(function (p) {
				var a = dom.create('a', { class: 'dt-gallery-item', href: p.url }, null, doc);
				if (p.thumb && p.thumb !== p.url) {
					a.setAttribute('data-thumb', p.thumb);
				}
				if (p.alt) {
					a.setAttribute('data-alt', p.alt);
				}
				items.appendChild(a);
			});
			el.appendChild(items);
			return el;
		};

		/* ------------------------------------------------------------------ */
		/* Diálogo                                                             */
		/* ------------------------------------------------------------------ */

		var dialog = function (target) {
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var data = target ? read(target) : { title: '', cover: null, photos: [] };
			var photos = data.photos.slice();
			var cover = data.cover && data.cover.url ? { url: data.cover.url, alt: data.cover.alt } : null;
			var hasBrowser = H.hasImagePicker(editor);
			var f = DText.ui.form;

			var title = f.input(editor, { name: 'title', label: 'Gallery name', value: data.title, placeholder: 'Ex.: Flood downtown' });

			// capa
			var coverBox = dom.create('div', { class: 'dt-gallery-cover-edit' }, null, doc);
			var coverUrl = f.input(editor, { name: 'cover', label: 'Cover image URL', value: cover ? cover.url : '', placeholder: 'https://', type: 'url', hint: 'Empty: the first photo is the cover' });
			var renderCover = function () {
				coverBox.innerHTML = '';
				var u = coverUrl.getValue().trim() || (photos[0] && photos[0].url);
				if (u) {
					coverBox.appendChild(dom.create('img', { src: u, alt: '' }, null, doc));
				} else {
					coverBox.appendChild(dom.create('span', { class: 'dt-muted' }, i18n('No cover yet'), doc));
				}
			};
			coverUrl.onChange(renderCover);
			if (hasBrowser) {
				var pickCover = dom.create('button', { type: 'button', class: 'dt-button' },
					[DText.icons.element('image', doc), dom.create('span', null, i18n('Choose cover'), doc)], doc);
				pickCover.addEventListener('click', function () {
					H.pickImages(editor, { multiple: false, purpose: 'cover' }).then(function (list) {
						if (list && list[0]) {
							coverUrl.setValue(list[0].url);
							renderCover();
						}
					});
				});
				coverUrl.el.appendChild(pickCover);
				coverUrl.el.classList.add('dt-field-with-button');
			}

			// fotos
			var list = dom.create('div', { class: 'dt-gallery-photos' }, null, doc);
			var count = dom.create('span', { class: 'dt-muted' }, null, doc);
			var renderPhotos = function () {
				list.innerHTML = '';
				count.textContent = DText.utils.format(i18n(photos.length === 1 ? '%d photo' : '%d photos'), photos.length);
				if (!photos.length) {
					list.appendChild(dom.create('div', { class: 'dt-gallery-empty' }, i18n('No photos yet'), doc));
				}
				photos.forEach(function (p, i) {
					var tools = dom.create('div', { class: 'dt-gallery-photo-tools' }, null, doc);
					var mk = function (icon, label, fn, disabled) {
						var b = dom.create('button', { type: 'button', class: 'dt-btn', title: i18n(label), 'aria-label': i18n(label), disabled: disabled || null },
							typeof icon === 'string' && icon.length > 2 ? DText.icons.element(icon, doc) : icon, doc);
						b.addEventListener('click', fn);
						tools.appendChild(b);
					};
					mk('‹', 'Move left', function () {
						photos.splice(i - 1, 0, photos.splice(i, 1)[0]);
						renderPhotos();
					}, i === 0);
					mk('★', 'Use as cover', function () {
						coverUrl.setValue(p.url);
						renderCover();
					});
					mk('close', 'Remove photo', function () {
						photos.splice(i, 1);
						renderPhotos();
					});
					mk('›', 'Move right', function () {
						photos.splice(i + 1, 0, photos.splice(i, 1)[0]);
						renderPhotos();
					}, i === photos.length - 1);
					var alt = dom.create('input', { type: 'text', class: 'dt-input dt-gallery-alt', value: p.alt || '', placeholder: i18n('Description'), 'aria-label': i18n('Description') }, null, doc);
					alt.addEventListener('input', function () {
						p.alt = alt.value;
					});
					list.appendChild(dom.create('div', { class: 'dt-gallery-photo' },
						[dom.create('img', { src: p.thumb || p.url, alt: '' }, null, doc), tools, alt], doc));
				});
				renderCover();
			};

			var addUrl = dom.create('input', { type: 'url', class: 'dt-input', placeholder: i18n('Photo URL') + ' (https://…)', 'aria-label': i18n('Photo URL') }, null, doc);
			var addUrlBtn = dom.create('button', { type: 'button', class: 'dt-button' }, i18n('Add'), doc);
			var addFromUrl = function () {
				var u = addUrl.value.trim();
				if (u) {
					photos.push({ url: u, thumb: '', alt: '' });
					addUrl.value = '';
					renderPhotos();
				}
			};
			addUrlBtn.addEventListener('click', addFromUrl);
			addUrl.addEventListener('keydown', function (e) {
				if (e.key === 'Enter') {
					e.preventDefault();
					e.stopPropagation();
					addFromUrl();
				}
			});
			var addRow = dom.create('div', { class: 'dt-gallery-add' }, [addUrl, addUrlBtn], doc);
			if (hasBrowser) {
				var addPhotos = dom.create('button', { type: 'button', class: 'dt-button dt-button-primary' },
					[DText.icons.element('gallery', doc), dom.create('span', null, i18n('Add photos'), doc)], doc);
				addPhotos.addEventListener('click', function () {
					H.pickImages(editor, { multiple: true, purpose: 'gallery' }).then(function (sel) {
						(sel || []).forEach(function (p) {
							photos.push({ url: p.url, thumb: p.thumb || '', alt: p.alt || '' });
						});
						renderPhotos();
					});
				});
				addRow.insertBefore(addPhotos, addRow.firstChild);
			}
			var photosHead = dom.create('div', { class: 'dt-gallery-photos-head' }, [dom.create('span', { class: 'dt-label' }, i18n('Photos'), doc), count], doc);
			var coverHead = dom.create('div', { class: 'dt-label' }, i18n('Cover'), doc);

			var content = dom.create('div', { class: 'dt-gallery-dialog' }, [
				title.el, coverHead, coverBox, coverUrl.el, photosHead, list, addRow
			], doc);
			renderPhotos();

			var d = editor.dialog({
				title: target ? 'Edit gallery' : 'Insert gallery',
				content: content,
				width: 640,
				buttons: [
					{ text: 'Cancel', value: null },
					{ text: target ? 'Save' : 'Insert', value: 'ok', variant: 'primary', action: function () {
						if (!photos.length) {
							editor.message.warning(i18n('Add at least one photo'), 3000);
							return false;
						}
						return true;
					} }
				]
			});
			setTimeout(function () {
				title.input.focus();
			}, 0);
			d.result.then(function (v) {
				if (v !== 'ok') {
					return;
				}
				var cu = coverUrl.getValue().trim();
				editor.execCommand('gallery', {
					title: title.getValue().trim(),
					cover: cu ? { url: cu, alt: '' } : null,
					photos: photos,
					target: target || null,
					_range: range
				});
			});
			return d;
		};

		editor.registerCommand('gallery', {
			exec: function (cmd, value) {
				if (!value || (value.target && !value.photos)) {
					return dialog(value && value.target ? value.target : null);
				}
				if (value.target) {
					return build(value, value.target);
				}
				return H.insertBlock(editor, build(value), value._range);
			},
			isActive: function () {
				return false;
			}
		});

		/* ------------------------------------------------------------------ */
		/* No conteúdo                                                         */
		/* ------------------------------------------------------------------ */

		var closestGallery = function (n) {
			return n ? dom.closest(n, isGallery, editor.area) : null;
		};

		var openPopup = function (el) {
			var bar = dom.create('div', { class: 'dt-media-popup' }, null, doc);
			var edit = dom.create('button', { type: 'button', class: 'dt-button' },
				[DText.icons.element('gallery', doc), dom.create('span', null, i18n('Edit gallery'), doc)], doc);
			edit.addEventListener('click', function () {
				editor.popup.close(true);
				dialog(el);
			});
			var rm = dom.create('button', { type: 'button', class: 'dt-button dt-button-danger' },
				[DText.icons.element('close', doc), dom.create('span', null, i18n('Remove gallery'), doc)], doc);
			rm.addEventListener('click', function () {
				editor.popup.close(true);
				var next = el.nextElementSibling;
				dom.remove(el);
				if (next) {
					editor.s.setCursorIn(next, true);
				}
				editor.synchronize();
			});
			if (window.DTextGalleryViewer) {
				var view = dom.create('button', { type: 'button', class: 'dt-button' },
					[DText.icons.element('preview', doc), dom.create('span', null, i18n('View gallery'), doc)], doc);
				view.addEventListener('click', function () {
					editor.popup.close(true);
					window.DTextGalleryViewer.open(el, 0);
				});
				bar.appendChild(view);
			}
			bar.appendChild(edit);
			bar.appendChild(rm);
			editor.popup.open(el, bar, { placement: 'top-start', className: 'dt-popup-media', restoreSelection: false });
		};

		editor.events.on('click.dtgallery', function (e) {
			var el = closestGallery(e.target);
			if (el && !editor.isReadOnly) {
				e.preventDefault(); // links das miniaturas não abrem no editor
				el.classList.add('dt-selected');
				openPopup(el);
				return false;
			}
		});
		editor.events.on('dblclick.dtgallery', function (e) {
			var el = closestGallery(e.target);
			if (el && !editor.isReadOnly) {
				editor.popup.close(true);
				dialog(el);
				return false;
			}
		});
		editor.events.on('popupClose.dtgallery', function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-gallery.dt-selected'), function (g) {
				g.classList.remove('dt-selected');
			});
		});

		// galerias salvas são reconhecidas pela classe e remontadas (estilos inline, bloco único no editor)
		var prepare = function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-gallery'), function (g) {
				build(read(g), g);
			});
		};
		editor.events.on('afterSetValue.dtgallery', prepare);
		editor.events.on('beforeGetValue.dtgallery', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-gallery'), function (g) {
				g.removeAttribute('contenteditable');
				g.classList.remove('dt-selected');
			});
		});
		prepare();

		return function () {
			editor.events.off('.dtgallery');
		};
	});
})(window.DText);;

/* ---- plugins/preview.js ---- */
/**
 * Plugin "preview": visualiza a notícia como ficará publicada (botão de olho).
 *
 *   editor.execCommand('preview');
 *
 * Abre uma janela com o editor.value dentro de um iframe isolado (sem o CSS do editor e sem scripts),
 * com botões Computador / Tablet / Celular e "Abrir em nova aba".
 * Para ficar idêntico ao site, informe o CSS do site na opção preview:
 *   preview: {
 *       css: ['/assets/site.css'],           // folhas de estilo do site (URLs)
 *       style: '.noticia { … }',             // CSS extra
 *       bodyClass: 'noticia',                // classe no <body> (ou wrapperClass num <article>)
 *       wrapperClass: 'conteudo-noticia',
 *       title: function (editor) { return document.querySelector('#titulo').value; },  // título (ou titleSelector: '#titulo')
 *       template: '<div class="moldura"><h1>{{title}}</h1><div class="texto">{{content}}</div><p>{{date}}</p></div>'
 *   }
 * template reproduz a moldura da página de notícia do site ({{content}} = editor.value, {{title}}, {{date}} = hoje).
 * Todas as opções (menos title como função) cabem em JSON, então podem vir do PHP (dtext_init).
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var u = DText.utils;

	DText.config.define({
		preview: {
			css: [],
			style: '',
			bodyClass: '',
			wrapperClass: '',
			title: null,
			titleSelector: '',
			template: '',
			/** Estilo padrão (usado quando não há CSS do site) */
			baseStyle: 'body{margin:0;background:#fff;color:#1f2328;font:17px/1.7 Georgia,"Times New Roman",serif}' +
				'.dt-preview-page{max-width:760px;margin:0 auto;padding:24px 18px 48px}' +
				'h1,h2,h3,h4{font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;line-height:1.25}' +
				'img{max-width:100%}a{color:#1d4ed8}.dt-preview-title{font-size:2em;margin:0 0 .6em}'
		}
	});

	var DEVICES = [
		{ key: 'desktop', label: 'Desktop', width: '100%' },
		{ key: 'tablet', label: 'Tablet', width: '768px' },
		{ key: 'mobile', label: 'Mobile', width: '375px' }
	];

	/** Tira scripts e atributos perigosos do conteúdo (a visualização roda o visualizador de galeria) */
	function safeBody(editor, html) {
		var tpl = editor.doc.createElement('template');
		tpl.innerHTML = html;
		Array.prototype.forEach.call(tpl.content.querySelectorAll('script,object,embed,base,meta,link'), function (n) {
			n.parentNode.removeChild(n);
		});
		Array.prototype.forEach.call(tpl.content.querySelectorAll('*'), function (n) {
			Array.prototype.slice.call(n.attributes).forEach(function (a) {
				if (/^on/i.test(a.name) || (/^(href|src|action|formaction|xlink:href)$/i.test(a.name) && /^\s*(javascript|vbscript|data:text)/i.test(a.value))) {
					n.removeAttribute(a.name);
				}
			});
		});
		return tpl.innerHTML;
	}

	/** Documento HTML completo da visualização */
	function pageHTML(editor) {
		var o = u.extend({}, DText.defaults.preview, editor.o.preview || {});
		var title = typeof o.title === 'function' ? o.title(editor) : o.title;
		if (!title && o.titleSelector) {
			var t = editor.doc.querySelector(o.titleSelector);
			title = t ? (t.value !== undefined ? t.value : t.textContent) : '';
		}
		var links = u.asArray(o.css).map(function (href) {
			return '<link rel="stylesheet" href="' + u.escapeHtml(href) + '">';
		}).join('');
		var body = safeBody(editor, editor.value);
		if (o.template) {
			var d = new Date();
			var date = ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear();
			var tpl = String(o.template);
			body = tpl.replace(/\{\{\s*(title|date|content)\s*\}\}/g, function (m, k) {
				if (k === 'content') {
					return '\u0000';
				}
				return u.escapeHtml(k === 'title' ? title || '' : date);
			}).split('\u0000').join(body);
		} else {
			if (title) {
				body = '<h1 class="dt-preview-title">' + u.escapeHtml(title) + '</h1>' + body;
			}
			if (o.wrapperClass) {
				body = '<article class="' + u.escapeHtml(o.wrapperClass) + '">' + body + '</article>';
			}
			body = '<div class="dt-preview-page">' + body + '</div>';
		}
		return '<!doctype html><html lang="' + u.escapeHtml(editor.doc.documentElement.lang || 'pt-BR') + '"><head><meta charset="utf-8">' +
			'<meta name="viewport" content="width=device-width,initial-scale=1">' +
			'<base href="' + u.escapeHtml(editor.doc.baseURI) + '" target="_blank">' +
			'<title>' + u.escapeHtml(editor.i18n('Preview')) + '</title>' +
			(o.css && o.css.length ? '' : '<style>' + o.baseStyle + '</style>') + links +
			(o.style ? '<style>' + o.style + '</style>' : '') +
			'</head><body' + (o.bodyClass ? ' class="' + u.escapeHtml(o.bodyClass) + '"' : '') + '>' +
			body +
			// links para âncoras (#nome) rolam a própria página: sem isso o <base> os mandaria para outra aba
			'<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href^=\'#\']");' +
			'if(!a)return;e.preventDefault();var id=decodeURIComponent(a.getAttribute("href").slice(1));' +
			'var el=id?document.getElementById(id):null;if(el){el.scrollIntoView({behavior:"smooth",block:"start"});}' +
			'else if(!id){window.scrollTo({top:0,behavior:"smooth"});}});<\/script>' +
			// visualizador das galerias (o mesmo de dist/dtext-gallery.js no site)
			(/dt-gallery/.test(body) && window.DTextGalleryViewer ? '<script>' + window.DTextGalleryViewer.source.replace(/<\/(script)/gi, '<\\/$1') + '<\/script>' : '') +
			'</body></html>';
	}

	/**
	 * Abre a visualização numa nova aba escrevendo o HTML nela (document.write).
	 * Não usa endereço blob:, porque páginas blob: não enviam o cabeçalho Referer e o YouTube recusa o vídeo (erro 153).
	 * Com document.open a nova aba fica com o endereço da página do editor, como no site.
	 */
	function openInWindow(editor, html) {
		var w = editor.win.open('', '_blank');
		if (!w) {
			editor.message && editor.message.warning(editor.i18n('The browser blocked the new tab'));
			return null;
		}
		try {
			w.opener = null;
		} catch (e) {
			// sem acesso: tudo bem
		}
		w.document.open();
		w.document.write(html);
		w.document.close();
		return w;
	}

	DText.plugins.add('preview', function (editor) {
		var doc = editor.doc;

		var open = function () {
			var html = pageHTML(editor);
			var frame = dom.create('iframe', {
				class: 'dt-preview-frame',
				title: editor.i18n('Preview'),
				// sem scripts: o conteúdo é só exibido
				// scripts só para o visualizador de galeria (o conteúdo passa por safeBody)
				sandbox: 'allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox'
			}, null, doc);
			frame.srcdoc = html;
			var stage = dom.create('div', { class: 'dt-preview-stage' }, frame, doc);

			var bar = dom.create('div', { class: 'dt-preview-bar', role: 'toolbar' }, null, doc);
			var buttons = [];
			DEVICES.forEach(function (d, i) {
				var b = dom.create('button', { type: 'button', class: 'dt-button' + (i === 0 ? ' dt-active' : ''), 'aria-pressed': i === 0 ? 'true' : 'false' },
					editor.i18n(d.label), doc);
				b.addEventListener('click', function () {
					frame.style.width = d.width;
					buttons.forEach(function (x) {
						x.classList.toggle('dt-active', x === b);
						x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
					});
				});
				buttons.push(b);
				bar.appendChild(b);
			});
			var newTab = dom.create('button', { type: 'button', class: 'dt-button dt-preview-newtab' }, editor.i18n('Open in new tab'), doc);
			newTab.addEventListener('click', function () {
				openInWindow(editor, html);
			});
			bar.appendChild(newTab);

			return editor.dialog({
				title: 'Preview',
				content: dom.create('div', { class: 'dt-preview' }, [bar, stage], doc),
				width: '94vw',
				className: 'dt-dialog-preview',
				buttons: [{ text: 'Close', value: null, variant: 'primary' }]
			});
		};

		editor.registerCommand('preview', {
			exec: function () {
				return open();
			}
		});
	});

	DText.preview = { html: pageHTML, openInWindow: openInWindow };

	DText.config.control('preview', { icon: 'preview', tooltip: 'Preview' });
})(window.DText);;

/* ---- plugins/link.js ---- */
/**
 * Plugin "link": insere e edita links (texto exibido + endereço).
 *
 *   editor.execCommand('link');                                        // diálogo (edita o link do cursor, se houver)
 *   editor.execCommand('link', { url: 'https://…', text: 'Veja', blank: true });
 *   editor.execCommand('unlink');                                      // tira o link do cursor (mantém o texto)
 *
 * HTML: <a href="https://…" target="_blank" rel="noopener">texto</a>
 * Seleção dentro de um bloco vira o texto do link (mantendo negrito etc.); sem seleção, o texto do diálogo é inserido.
 * Clicar num link abre um popup: endereço (abre numa nova aba), editar e remover. Atalho: Ctrl+K.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	/** Completa endereços digitados sem protocolo: "site.com" → https://, "a@b.com" → mailto: */
	function normalizeUrl(url) {
		url = String(url || '').trim();
		if (!url) {
			return '';
		}
		if (/^\s*(javascript|data|vbscript):/i.test(url)) {
			return '';
		}
		if (/^([a-z][a-z0-9+.-]*:|\/|#|\?|\.)/i.test(url)) {
			return url;
		}
		if (/^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(url)) {
			return 'mailto:' + url;
		}
		return 'https://' + url;
	}

	function closestLink(editor, node) {
		return node ? dom.closest(node, 'a', editor.area) : null;
	}

	/** O link contém só texto (pode-se trocar o texto sem perder formatação) */
	function plainText(a) {
		return Array.prototype.every.call(a.childNodes, function (n) {
			return n.nodeType === 3;
		});
	}

	function setAttrs(a, data) {
		a.setAttribute('href', data.url);
		if (data.blank) {
			a.setAttribute('target', '_blank');
			a.setAttribute('rel', 'noopener');
		} else {
			a.removeAttribute('target');
			a.removeAttribute('rel');
		}
	}

	DText.plugins.add('link', function (editor) {
		var doc = editor.doc;
		var s = editor.s;

		/** Cria/atualiza o link */
		var apply = function (data, target, range) {
			data.url = normalizeUrl(data.url);
			if (/^#/.test(data.url)) {
				data.blank = false; // âncora na própria notícia: mesma aba
			}
			if (!data.url) {
				return null;
			}
			var text = data.text === undefined ? '' : String(data.text);
			if (target) {
				setAttrs(target, data);
				if (text && text !== target.textContent) {
					if (plainText(target) || !target.textContent) {
						target.textContent = text;
					} else {
						target.innerHTML = '';
						target.appendChild(doc.createTextNode(text));
					}
				}
				s.setCursorAfter(target);
				return target;
			}
			if (range && range.startContainer.isConnected && dom.contains(editor.area, range.startContainer)) {
				s.select(range);
			}
			s._ensure();
			var r = s.range;
			var a = doc.createElement('a');
			setAttrs(a, data);
			var blocks = r.collapsed ? [] : s.getSelectedBlocks();
			var selected = r.toString();
			if (!r.collapsed && blocks.length <= 1 && (!text || text === selected)) {
				// mantém a formatação do trecho selecionado; links antigos dentro dele somem
				var frag = r.extractContents();
				Array.prototype.slice.call(frag.querySelectorAll('a')).forEach(dom.unwrap);
				a.appendChild(frag);
				r.insertNode(a);
			} else {
				if (!r.collapsed) {
					r.collapse(true);
					s.select(r);
				}
				a.textContent = text || selected || data.url.replace(/^mailto:/, '');
				s.insertNode(a);
			}
			s.normalizeInline && s.normalizeInline(a.parentNode);
			s.setCursorAfter(a);
			return a;
		};

		var unlink = function (a) {
			a = a || closestLink(editor, s.current());
			if (a) {
				editor.popup.close(true);
				s.preserve(function () {
					dom.unwrap(a);
				});
			}
		};

		var openDialog = function (target) {
			var f = DText.ui.form;
			var range = s.isInsideEditor() ? s.range.cloneRange() : null;
			var current = target ? target.textContent : (range ? range.toString() : '');
			var text = f.input(editor, { name: 'text', label: 'Text to display', value: current, placeholder: 'Ex.: Leia o edital' });
			var url = f.input(editor, {
				name: 'url', label: 'URL', type: 'url', placeholder: 'https://',
				value: target ? target.getAttribute('href') || '' : ''
			});
			// sugestões: âncoras da notícia (#nome)
			if (DText.anchor) {
				var anchors = DText.anchor.list(editor);
				if (anchors.length) {
					var dl = dom.create('datalist', { id: 'dt-anchors-' + editor.id }, null, editor.doc);
					anchors.forEach(function (a) {
						dl.appendChild(dom.create('option', { value: '#' + a.id }, a.text, editor.doc));
					});
					url.el.appendChild(dl);
					url.input.setAttribute('list', dl.id);
				}
			}
			var blank = f.checkbox(editor, { name: 'blank', label: 'Open in new tab', value: target ? target.getAttribute('target') === '_blank' : true });
			var dialog;
			var form;
			var submit = function () {
				var v = form.values();
				if (!normalizeUrl(v.url)) {
					url.input.classList.add('dt-invalid');
					url.input.focus();
					return false;
				}
				dialog.close();
				editor.execCommand('link', { url: v.url, text: v.text, blank: v.blank, target: target || null, _range: range });
				return true;
			};
			form = f.form(editor, [text, url, blank], { onSubmit: submit });
			var buttons = [];
			if (target) {
				buttons.push({
					text: 'Remove link', variant: 'danger', action: function () {
						dialog.close();
						unlink(target);
						return false;
					}
				});
			}
			buttons.push({ text: 'Cancel', value: null });
			buttons.push({
				text: target ? 'Save' : 'Insert', variant: 'primary', action: function () {
					submit();
					return false;
				}
			});
			dialog = editor.dialog({ title: target ? 'Edit link' : 'Insert link', content: form.el, buttons: buttons, width: 440 });
			setTimeout(function () {
				(current ? url : text).input.focus();
			}, 30);
			return dialog;
		};

		editor.registerCommand('link', {
			exec: function (cmd, value) {
				if (value && typeof value === 'object' && value.url) {
					return apply(value, value.target, value._range);
				}
				var target = value && value.target ? value.target : closestLink(editor, s.current());
				return openDialog(target);
			},
			isActive: function () {
				return !!closestLink(editor, s.current());
			}
		});

		editor.registerCommand('unlink', {
			exec: function (cmd, value) {
				unlink(value && value.target);
			},
			isActive: function () {
				return !!closestLink(editor, s.current());
			}
		});

		/** Popup do link: endereço, editar, remover */
		var openPopup = function (a) {
			var bar = dom.create('div', { class: 'dt-link-popup' }, null, doc);
			var href = a.getAttribute('href') || '';
			var go = dom.create('a', { class: 'dt-link-url', href: href, target: '_blank', rel: 'noopener noreferrer', title: href }, href, doc);
			if (/^#/.test(href)) {
				// âncora da própria notícia: rola o editor até ela, sem abrir outra aba
				go.removeAttribute('target');
				go.addEventListener('click', function (e) {
					e.preventDefault();
					var id = decodeURIComponent(href.slice(1));
					var el = null;
					Array.prototype.some.call(editor.area.querySelectorAll('[id]'), function (x) {
						if (x.id === id) {
							el = x;
							return true;
						}
						return false;
					});
					editor.popup.close(true);
					if (el) {
						el.scrollIntoView({ behavior: 'smooth', block: 'center' });
						s.setCursorIn(el, true);
					} else {
						editor.message && editor.message.warning(editor.i18n('Anchor "%s" not found in the text', id));
					}
				});
			}
			bar.appendChild(go);
			var btn = function (icon, label, fn) {
				var b = dom.create('button', { type: 'button', class: 'dt-btn', title: editor.i18n(label), 'aria-label': editor.i18n(label) },
					DText.icons.element(icon, doc), doc);
				b.addEventListener('click', fn);
				bar.appendChild(b);
			};
			btn('link', 'Edit link', function () {
				editor.popup.close(true);
				openDialog(a);
			});
			btn('unlink', 'Remove link', function () {
				unlink(a);
			});
			editor.popup.open(a, bar, { placement: 'bottom-start', className: 'dt-popup-link' });
		};

		editor.events.on('click.dtlink', function (e) {
			var a = closestLink(editor, e.target);
			if (a && !editor.isReadOnly && !(editor.popup.isOpen && editor.popup.target === a)) {
				openPopup(a);
			}
		});

		editor.events.on('keydown.dtlink', function (e) {
			if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
				editor.execCommand('link');
				return false;
			}
		});

		return function () {
			editor.events.off('.dtlink');
		};
	});

	DText.links = { normalize: normalizeUrl };

	DText.config.control('link', { command: 'link', icon: 'link', tooltip: 'Insert link (Ctrl+K)' });
})(window.DText);;

/* ---- plugins/collapse.js ---- */
/**
 * Plugin "collapse": bloco recolhível — uma linha de destaque que, clicada, mostra/oculta o restante da notícia.
 *
 *   editor.execCommand('collapse');            // envolve os blocos selecionados (ou cria um bloco novo)
 *   editor.execCommand('collapse', 'remove');  // desfaz, mantendo o texto (o título vira parágrafo)
 *
 * HTML (nativo do navegador: abre/fecha no site sem JavaScript e sem o CSS do DText):
 *   <details class="dt-collapse" style="…">
 *     <summary style="…">Leia a notícia completa</summary>
 *     <div class="dt-collapse-body" style="…"><p>…</p></div>
 *   </details>
 * No editor o bloco fica sempre aberto para edição (o atributo "open" não é salvo); o título é editável.
 * Opção collapse: { title, color } — título padrão e cor de destaque.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		collapse: {
			title: 'Read the full story',
			color: '#1d4ed8'
		}
	});

	var BOX_STYLE = 'margin:0 0 1em;border:1px solid #d0d7de;border-radius:6px;overflow:hidden;';
	var BODY_STYLE = 'padding:0.8em 1em 0.2em;';

	function summaryStyle(color) {
		return 'display:list-item;cursor:pointer;padding:0.7em 1em;font-weight:bold;color:' + color +
			';background:#f6f8fa;border-left:4px solid ' + color + ';';
	}

	function isBox(n) {
		return dom.isElement(n) && n.classList.contains('dt-collapse');
	}

	function closestBox(editor, node) {
		return node ? dom.closest(node, isBox, editor.area) : null;
	}

	function bodyOf(box) {
		var b = box.querySelector(':scope > .dt-collapse-body');
		if (!b) {
			b = box.ownerDocument.createElement('div');
			b.className = 'dt-collapse-body';
			Array.prototype.slice.call(box.childNodes).forEach(function (n) {
				if (!dom.isTag(n, 'summary')) {
					b.appendChild(n);
				}
			});
			box.appendChild(b);
		}
		return b;
	}

	/** Reaplica estilos e estrutura (também em HTML colado/salvo) */
	function setup(editor, box) {
		var o = editor.o.collapse || {};
		var doc = editor.doc;
		var sum = box.querySelector(':scope > summary');
		if (!sum) {
			sum = doc.createElement('summary');
			sum.textContent = editor.i18n(o.title || 'Read the full story');
			box.insertBefore(sum, box.firstChild);
		}
		box.style.cssText = BOX_STYLE;
		sum.style.cssText = summaryStyle(o.color || '#1d4ed8');
		var body = bodyOf(box);
		body.style.cssText = BODY_STYLE;
		if (!body.firstChild) {
			body.appendChild(H.emptyBlock(editor));
		}
		box.setAttribute('open', '');
		return box;
	}

	DText.plugins.add('collapse', function (editor) {
		var doc = editor.doc;
		var s = editor.s;

		var wrap = function () {
			var box = doc.createElement('details');
			box.className = 'dt-collapse';
			var body = doc.createElement('div');
			body.className = 'dt-collapse-body';
			box.appendChild(body);
			var blocks = [];
			if (!s.isCollapsed()) {
				blocks = H.topBlocks(editor, function (el) {
					return el === editor.area || (dom.isElement(el) && el.classList.contains('dt-col'));
				});
				blocks = blocks.length ? H.groupSiblings(blocks)[0] : [];
			}
			if (blocks.length) {
				s.preserve(function () {
					blocks[0].parentNode.insertBefore(box, blocks[0]);
					blocks.forEach(function (b) {
						body.appendChild(b);
					});
					setup(editor, box);
				});
				if (!box.nextElementSibling) {
					dom.after(box, H.emptyBlock(editor));
				}
			} else {
				setup(editor, box);
				H.insertBlock(editor, box);
				// cursor no título, já selecionado para digitar por cima
				var r = doc.createRange();
				r.selectNodeContents(box.querySelector('summary'));
				s.select(r);
			}
			return box;
		};

		var unwrapBox = function (box) {
			s.preserve(function () {
				var sum = box.querySelector(':scope > summary');
				if (sum) {
					var p = doc.createElement('p');
					while (sum.firstChild) {
						p.appendChild(sum.firstChild);
					}
					if (p.textContent.trim()) {
						box.parentNode.insertBefore(p, box);
					}
					dom.remove(sum);
				}
				dom.unwrap(bodyOf(box));
				dom.unwrap(box);
			});
		};

		editor.registerCommand('collapse', {
			exec: function (cmd, value) {
				var box = (value && value.target) || closestBox(editor, s.current());
				if (value === 'remove' || (value && value.remove) || (!value && box)) {
					if (box) {
						unwrapBox(box);
					}
					return null;
				}
				return wrap();
			},
			isActive: function () {
				return !!closestBox(editor, s.current());
			}
		});

		// no editor: clicar no título não fecha o bloco (só posiciona o cursor)
		editor.events.on('click.dtcollapse', function (e) {
			var sum = dom.closest(e.target, 'summary', editor.area);
			if (sum && isBox(sum.parentNode)) {
				e.preventDefault();
			}
		});

		editor.events.on('keydown.dtcollapse', function (e) {
			var cur = s.current();
			var sum = cur ? dom.closest(cur, 'summary', editor.area) : null;
			if (!sum || !isBox(sum.parentNode)) {
				return;
			}
			// espaço no título: alguns navegadores fecham o <details> em vez de digitar
			if (e.key === ' ' && !e.ctrlKey && !e.metaKey) {
				s.insertText(' ');
				return false;
			}
			// Enter no título: vai para o começo do conteúdo
			if (e.key === 'Enter') {
				var body = bodyOf(sum.parentNode);
				var first = body.firstElementChild || body.appendChild(H.emptyBlock(editor));
				s.setCursorIn(first, true);
				return false;
			}
			// Backspace com o título vazio: não apaga a estrutura
			if (e.key === 'Backspace' && !sum.textContent && s.isCollapsed()) {
				return false;
			}
		});

		// salvo fechado; no editor sempre aberto
		editor.events.on('afterSetValue.dtcollapse', function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('details.dt-collapse'), function (b) {
				setup(editor, b);
			});
		});
		editor.events.on('beforeGetValue.dtcollapse', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('details.dt-collapse'), function (b) {
				b.removeAttribute('open');
			});
		});

		return function () {
			editor.events.off('.dtcollapse');
		};
	});

	DText.config.control('collapse', {
		command: 'collapse',
		icon: 'collapse',
		tooltip: 'Collapsible block (show/hide)'
	});
})(window.DText);;

/* ---- plugins/table.js ---- */
/**
 * Plugin "table": inserir tabela escolhendo linhas × colunas.
 *
 *   editor.execCommand('inserttable', { rows: 3, cols: 4, header: true });
 *
 * Botão: grade para escolher o formato passando o mouse (até 10 × 10) ou campos Linhas/Colunas para qualquer tamanho
 * (até 50 × 20), com "1ª linha como cabeçalho".
 * HTML (estilos inline, aparece igual no site sem o CSS do DText):
 *   <table class="dt-table" style="…"><thead><tr><th style="…">…</th></tr></thead><tbody><tr><td style="…"><br></td>…</tr></tbody></table>
 * Na tabela: Tab / Shift+Tab andam entre as células (Tab na última cria uma linha); clicar abre um popup para
 * inserir/remover linhas e colunas ou remover a tabela.
 *
 * Fase 8:
 *   - selecionar várias células arrastando o mouse (ou clique + Shift+clique); Delete esvazia; Esc cancela;
 *   - mesclar as células selecionadas (colspan/rowspan; o texto de todas é juntado) e dividir uma célula mesclada;
 *   - inserir/remover linhas e colunas respeita células mescladas (mapa da tabela: editor.table.matrix(t));
 *     com várias células selecionadas, insere/remove tantas linhas/colunas quanto a seleção;
 *   - redimensionar colunas arrastando a borda entre elas (larguras em % num <colgroup>); a borda da direita muda a largura da tabela.
 *
 *   editor.execCommand('table', 'merge' | 'split' | 'rowAbove' | 'rowBelow' | 'colLeft' | 'colRight' | 'delRow' | 'delCol' | 'delTable' | 'clear');
 *   editor.table.select(célulaA, célulaB)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	var GRID = 10;
	var MAX_ROWS = 50;
	var MAX_COLS = 20;
	var TABLE_STYLE = 'width:100%;border-collapse:collapse;margin:0 0 1em;';
	var TD_STYLE = 'border:1px solid #d0d7de;padding:6px 8px;vertical-align:top;';
	var TH_STYLE = 'border:1px solid #d0d7de;padding:6px 8px;vertical-align:top;background:#f6f8fa;font-weight:bold;text-align:left;';

	function cell(doc, tag) {
		var c = doc.createElement(tag);
		c.setAttribute('style', tag === 'th' ? TH_STYLE : TD_STYLE);
		c.appendChild(doc.createElement('br'));
		return c;
	}

	function build(doc, rows, cols, header) {
		var t = doc.createElement('table');
		t.className = 'dt-table';
		t.setAttribute('style', TABLE_STYLE);
		var r;
		var c;
		if (header) {
			var thead = doc.createElement('thead');
			var tr = doc.createElement('tr');
			for (c = 0; c < cols; c++) {
				tr.appendChild(cell(doc, 'th'));
			}
			thead.appendChild(tr);
			t.appendChild(thead);
			rows--;
		}
		var tbody = doc.createElement('tbody');
		for (r = 0; r < rows; r++) {
			var row = doc.createElement('tr');
			for (c = 0; c < cols; c++) {
				row.appendChild(cell(doc, 'td'));
			}
			tbody.appendChild(row);
		}
		t.appendChild(tbody);
		return t;
	}

	function clamp(n, max) {
		n = parseInt(n, 10);
		return Math.max(1, Math.min(max, isNaN(n) ? 1 : n));
	}

	/* ------------------------------------------------------------------ */
	/* Mapa da tabela: posição real de cada célula, contando colspan/rowspan */
	/* ------------------------------------------------------------------ */

	/** {m: [[célula por linha/coluna]], pos: Map célula → {r, c, rs, cs}, width} */
	function matrix(t) {
		var m = [];
		var pos = new Map();
		var width = 0;
		Array.prototype.forEach.call(t.rows, function (tr, r) {
			m[r] = m[r] || [];
			var c = 0;
			Array.prototype.forEach.call(tr.cells, function (td) {
				while (m[r][c]) {
					c++;
				}
				var rs = Math.max(1, parseInt(td.getAttribute('rowspan'), 10) || 1);
				var cs = Math.max(1, parseInt(td.getAttribute('colspan'), 10) || 1);
				pos.set(td, { r: r, c: c, rs: rs, cs: cs });
				for (var i = 0; i < rs; i++) {
					m[r + i] = m[r + i] || [];
					for (var j = 0; j < cs; j++) {
						m[r + i][c + j] = td;
					}
				}
				c += cs;
				width = Math.max(width, c);
			});
		});
		return { m: m, pos: pos, width: width, height: t.rows.length };
	}

	function setSpan(td, attr, n) {
		if (n > 1) {
			td.setAttribute(attr, String(n));
		} else {
			td.removeAttribute(attr);
		}
	}

	/** Insere a célula na linha r, antes da 1ª célula que começa na coluna k ou depois */
	function placeCell(t, mx, r, k, td) {
		var tr = t.rows[r];
		var ref = null;
		for (var i = 0; i < tr.cells.length; i++) {
			var p = mx.pos.get(tr.cells[i]);
			if (p && p.c >= k) {
				ref = tr.cells[i];
				break;
			}
		}
		tr.insertBefore(td, ref);
		return td;
	}

	function isEmptyCell(td) {
		return !td.textContent.replace(/[\s ﻿]/g, '') && !td.querySelector('img,iframe,table,input');
	}

	DText.plugins.add('table', function (editor) {
		var doc = editor.doc;
		var s = editor.s;

		var cellOf = function (n) {
			return n ? dom.closest(n, ['td', 'th'], editor.area) : null;
		};
		var tableOf = function (n) {
			return n ? dom.closest(n, 'table', editor.area) : null;
		};
		var tagFor = function (t, r) {
			var tr = t.rows[r];
			return tr && tr.parentNode.tagName === 'THEAD' ? 'th' : 'td';
		};

		editor.registerCommand('inserttable', {
			exec: function (cmd, value) {
				value = value || {};
				var rows = clamp(value.rows || 2, MAX_ROWS);
				var cols = clamp(value.cols || 2, MAX_COLS);
				var header = !!value.header && rows > 1;
				var t = build(doc, rows, cols, header);
				H.insertBlock(editor, t, value._range);
				s.setCursorIn(t.querySelector('th,td'), true);
				return t;
			}
		});

		/* ---------------- Seleção de várias células ---------------- */

		var selected = [];   // células selecionadas
		var anchor = null;   // célula onde a seleção começou

		function clearSelection() {
			selected.forEach(function (td) {
				td.classList.remove('dt-cell-selected');
				if (!td.getAttribute('class')) {
					td.removeAttribute('class');
				}
			});
			selected = [];
			editor.area.classList.remove('dt-table-selecting');
		}

		/** Retângulo entre duas células, ampliado para conter as células mescladas inteiras */
		function rectBetween(a, b) {
			var t = tableOf(a);
			var mx = matrix(t);
			var pa = mx.pos.get(a);
			var pb = mx.pos.get(b);
			var r1 = Math.min(pa.r, pb.r);
			var c1 = Math.min(pa.c, pb.c);
			var r2 = Math.max(pa.r + pa.rs - 1, pb.r + pb.rs - 1);
			var c2 = Math.max(pa.c + pa.cs - 1, pb.c + pb.cs - 1);
			var changed = true;
			while (changed) {
				changed = false;
				for (var r = r1; r <= r2; r++) {
					for (var c = c1; c <= c2; c++) {
						var p = mx.m[r] && mx.m[r][c] && mx.pos.get(mx.m[r][c]);
						if (!p) {
							continue;
						}
						if (p.r < r1) { r1 = p.r; changed = true; }
						if (p.c < c1) { c1 = p.c; changed = true; }
						if (p.r + p.rs - 1 > r2) { r2 = p.r + p.rs - 1; changed = true; }
						if (p.c + p.cs - 1 > c2) { c2 = p.c + p.cs - 1; changed = true; }
					}
				}
			}
			var cells = [];
			for (var rr = r1; rr <= r2; rr++) {
				for (var cc = c1; cc <= c2; cc++) {
					var td = mx.m[rr] && mx.m[rr][cc];
					if (td && cells.indexOf(td) === -1) {
						cells.push(td);
					}
				}
			}
			return { table: t, r1: r1, c1: c1, r2: r2, c2: c2, cells: cells, mx: mx };
		}

		function selectRect(a, b) {
			clearSelection();
			var rect = rectBetween(a, b);
			if (rect.cells.length < 2) {
				return rect;
			}
			selected = rect.cells;
			selected.forEach(function (td) {
				td.classList.add('dt-cell-selected');
			});
			editor.area.classList.add('dt-table-selecting');
			return rect;
		}

		/** Células que as operações usam: a seleção, ou a célula do cursor */
		function currentRect(c) {
			if (selected.length > 1 && tableOf(selected[0]) === tableOf(c)) {
				return rectBetween(selected[0], selected[selected.length - 1]);
			}
			return rectBetween(c, c);
		}

		var dragging = false;
		editor.events.on('mousedown.dttable', function (e) {
			if (e.button !== 0) {
				return;
			}
			var c = cellOf(e.target);
			if (e.shiftKey && c && anchor && tableOf(anchor) === tableOf(c) && anchor !== c) {
				selectRect(anchor, c);
				return false;
			}
			clearSelection();
			anchor = c;
			dragging = !!c;
		});
		var onMove = function (e) {
			if (!dragging || !anchor || !(e.buttons & 1)) {
				return;
			}
			var c = cellOf(e.target);
			if (c && c !== anchor && tableOf(c) === tableOf(anchor)) {
				selectRect(anchor, c);
				// o navegador não precisa mostrar a seleção de texto por cima
				var r = doc.createRange();
				r.selectNodeContents(c);
				r.collapse(false);
				s.select(r);
			} else if (c === anchor && selected.length) {
				clearSelection();
			}
		};
		var onUp = function () {
			dragging = false;
		};
		editor.area.addEventListener('mousemove', onMove);
		doc.addEventListener('mouseup', onUp);

		// apagar com várias células selecionadas: esvazia as células
		editor.events.on('keydown.dttablesel', function (e) {
			if (!selected.length) {
				return;
			}
			if (e.key === 'Backspace' || e.key === 'Delete') {
				editor.execCommand('table', { op: 'clear' });
				return false;
			}
			if (e.key === 'Escape') {
				clearSelection();
				return false;
			}
			if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 || e.key === 'Enter') {
				clearSelection();
			}
		});
		editor.events.on('beforeGetValue.dttable', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-cell-selected'), function (td) {
				td.classList.remove('dt-cell-selected');
				if (!td.getAttribute('class')) {
					td.removeAttribute('class');
				}
			});
		});
		editor.events.on('afterSetValue.dttable', function () {
			selected = [];
			anchor = null;
		});

		/* ---------------- Operações ---------------- */

		function addRows(c, before) {
			var rect = currentRect(c);
			var t = rect.table;
			// com várias células selecionadas, tantas linhas quanto a seleção; senão, uma
			var count = selected.length > 1 ? rect.r2 - rect.r1 + 1 : 1;
			var first = null;
			for (var n = 0; n < count; n++) {
				var mx = matrix(t);
				var at = before ? rect.r1 : rect.r2 + 1 + n; // índice da linha nova
				var refTr = t.rows[Math.min(at, mx.height - 1)];
				var sec = refTr.parentNode;
				var inHead = sec.tagName === 'THEAD';
				var tr = doc.createElement('tr');
				var done = [];
				for (var k = 0; k < mx.width; k++) {
					var x = at < mx.height ? mx.m[at][k] : null;
					var p = x && mx.pos.get(x);
					if (p && p.r < at) {
						// célula de cima atravessa a linha nova: estica
						if (done.indexOf(x) === -1) {
							setSpan(x, 'rowspan', p.rs + 1);
							done.push(x);
						}
						k += p.cs - 1;
					} else {
						tr.appendChild(cell(doc, inHead && before ? 'th' : 'td'));
					}
				}
				if (at >= mx.height) {
					sec.appendChild(tr);
				} else if (inHead && !before) {
					var body = t.tBodies[0] || t.appendChild(doc.createElement('tbody'));
					body.insertBefore(tr, body.firstChild);
				} else {
					refTr.parentNode.insertBefore(tr, refTr);
				}
				first = first || tr;
				if (before) {
					rect.r1++;
					rect.r2++;
				}
			}
			var target = first && first.cells[0];
			if (target) {
				s.setCursorIn(target, true);
			}
		}

		function addCols(c, before) {
			var rect = currentRect(c);
			var t = rect.table;
			var count = selected.length > 1 ? rect.c2 - rect.c1 + 1 : 1;
			var mine = null;
			for (var n = 0; n < count; n++) {
				var mx = matrix(t);
				var k = before ? rect.c1 : rect.c2 + 1;
				var done = [];
				for (var r = 0; r < mx.height; r++) {
					var x = k < mx.width ? mx.m[r][k] : null;
					var p = x && mx.pos.get(x);
					if (p && p.c < k) {
						if (done.indexOf(x) === -1) {
							setSpan(x, 'colspan', p.cs + 1);
							done.push(x);
						}
					} else if (!p || p.r === r || !x) {
						var nc = placeCell(t, mx, r, k, cell(doc, tagFor(t, r)));
						if (r === rect.r1) {
							mine = mine || nc;
						}
					} else {
						// coluna nova atravessando célula mesclada na vertical: célula própria nesta linha
						placeCell(t, mx, r, k, cell(doc, tagFor(t, r)));
					}
				}
				if (before) {
					rect.c1++;
					rect.c2++;
				} else {
					rect.c2++;
				}
			}
			if (mine) {
				s.setCursorIn(mine, true);
			}
		}

		function delRows(c) {
			var rect = currentRect(c);
			var t = rect.table;
			if (rect.r2 - rect.r1 + 1 >= t.rows.length) {
				return delTable(c);
			}
			for (var r = rect.r2; r >= rect.r1; r--) {
				var mx = matrix(t);
				var tr = t.rows[r];
				var done = [];
				for (var k = 0; k < mx.width; k++) {
					var x = mx.m[r][k];
					var p = x && mx.pos.get(x);
					if (!p || done.indexOf(x) !== -1) {
						continue;
					}
					done.push(x);
					if (p.rs > 1) {
						setSpan(x, 'rowspan', p.rs - 1);
						if (p.r === r) {
							// a célula começa na linha removida: desce para a próxima
							placeCell(t, mx, r + 1, p.c, x);
						}
					}
				}
				var sec = tr.parentNode;
				dom.remove(tr);
				if (!sec.rows.length) {
					dom.remove(sec);
				}
			}
			var row = t.rows[Math.min(rect.r1, t.rows.length - 1)];
			s.setCursorIn(row.cells[0], true);
		}

		function delCols(c) {
			var rect = currentRect(c);
			var t = rect.table;
			if (rect.c2 - rect.c1 + 1 >= matrix(t).width) {
				return delTable(c);
			}
			for (var k = rect.c2; k >= rect.c1; k--) {
				var mx = matrix(t);
				var done = [];
				for (var r = 0; r < mx.height; r++) {
					var x = mx.m[r][k];
					if (!x || done.indexOf(x) !== -1) {
						continue;
					}
					done.push(x);
					var p = mx.pos.get(x);
					if (p.cs > 1) {
						setSpan(x, 'colspan', p.cs - 1);
					} else {
						dom.remove(x);
					}
				}
			}
			// colunas com largura definida (redimensionadas): tira a <col> correspondente
			var cg = t.querySelector('colgroup');
			if (cg) {
				dom.remove(cg);
			}
			var first = t.rows[0].cells[0];
			s.setCursorIn(first, true);
		}

		function delTable(c) {
			var t = tableOf(c);
			var p = H.emptyBlock(editor);
			t.parentNode.replaceChild(p, t);
			clearSelection();
			s.setCursorIn(p, true);
		}

		function merge(c) {
			var rect = currentRect(c);
			if (rect.cells.length < 2) {
				return false;
			}
			var main = rect.mx.m[rect.r1][rect.c1];
			rect.cells.forEach(function (td) {
				if (td === main) {
					return;
				}
				if (!isEmptyCell(td)) {
					if (isEmptyCell(main)) {
						main.innerHTML = '';
					} else {
						main.appendChild(doc.createElement('br'));
					}
					while (td.firstChild) {
						main.appendChild(td.firstChild);
					}
				}
				dom.remove(td);
			});
			setSpan(main, 'colspan', rect.c2 - rect.c1 + 1);
			setSpan(main, 'rowspan', rect.r2 - rect.r1 + 1);
			// linhas que ficaram sem células: tira e diminui o rowspan de quem as atravessava
			Array.prototype.slice.call(rect.table.rows).forEach(function (tr) {
				if (!tr.cells.length) {
					var mx = matrix(rect.table);
					var r = tr.rowIndex;
					var done = [];
					(mx.m[r] || []).forEach(function (x) {
						if (x && done.indexOf(x) === -1) {
							done.push(x);
							setSpan(x, 'rowspan', mx.pos.get(x).rs - 1);
						}
					});
					dom.remove(tr);
				}
			});
			clearSelection();
			s.setCursorIn(main, false);
			return true;
		}

		function split(c) {
			var t = tableOf(c);
			var mx = matrix(t);
			var p = mx.pos.get(c);
			if (!p || (p.rs === 1 && p.cs === 1)) {
				return false;
			}
			c.removeAttribute('rowspan');
			c.removeAttribute('colspan');
			// de baixo para cima e da direita para a esquerda, para as posições continuarem válidas
			for (var r = p.r; r < p.r + p.rs; r++) {
				for (var k = p.c + p.cs - 1; k >= p.c; k--) {
					if (r === p.r && k === p.c) {
						continue;
					}
					var nc = cell(doc, c.tagName.toLowerCase());
					placeCell(t, matrix(t), r, k, nc);
				}
			}
			clearSelection();
			s.setCursorIn(c, true);
			return true;
		}

		function clearCells(c) {
			var rect = currentRect(c);
			rect.cells.forEach(function (td) {
				td.innerHTML = '';
				td.appendChild(doc.createElement('br'));
			});
			s.setCursorIn(rect.cells[0], true);
		}

		var ops = {
			rowAbove: function (c) { addRows(c, true); },
			rowBelow: function (c) { addRows(c, false); },
			colLeft: function (c) { addCols(c, true); },
			colRight: function (c) { addCols(c, false); },
			delRow: delRows,
			delCol: delCols,
			delTable: delTable,
			merge: merge,
			split: split,
			clear: clearCells
		};

		editor.registerCommand('table', {
			exec: function (cmd, value) {
				var op = value && typeof value === 'object' ? value.op : value;
				var c = (value && value.target) || (selected[0] || cellOf(s.current()));
				if (c && ops[op]) {
					editor.popup.close(true);
					return ops[op](c);
				}
			}
		});

		/* ---------------- Redimensionar colunas ---------------- */

		var EDGE = 5;
		var resizing = null;

		/** Borda direita de célula perto do ponteiro? → {table, col} */
		function edgeAt(e) {
			var td = cellOf(e.target);
			if (!td || editor.isReadOnly) {
				return null;
			}
			var rect = td.getBoundingClientRect();
			var t = tableOf(td);
			var mx = matrix(t);
			var p = mx.pos.get(td);
			if (e.clientX >= rect.right - EDGE && e.clientX <= rect.right + 1) {
				return { table: t, col: p.c + p.cs - 1, mx: mx };
			}
			if (e.clientX <= rect.left + EDGE && p.c > 0) {
				return { table: t, col: p.c - 1, mx: mx };
			}
			return null;
		}

		/** Garante <colgroup> com as larguras atuais em % */
		function ensureCols(t, mx) {
			var cg = t.querySelector(':scope > colgroup');
			var total = t.getBoundingClientRect().width || 1;
			if (!cg || cg.children.length !== mx.width) {
				if (cg) {
					dom.remove(cg);
				}
				// larguras medidas na 1ª linha com células simples em cada coluna
				var widths = [];
				for (var k = 0; k < mx.width; k++) {
					var w = 0;
					for (var r = 0; r < mx.height; r++) {
						var x = mx.m[r][k];
						if (x && mx.pos.get(x).cs === 1) {
							w = x.getBoundingClientRect().width;
							break;
						}
					}
					widths.push(w || total / mx.width);
				}
				cg = doc.createElement('colgroup');
				widths.forEach(function (w) {
					var col = doc.createElement('col');
					col.setAttribute('style', 'width:' + (w / total * 100).toFixed(2) + '%');
					cg.appendChild(col);
				});
				t.insertBefore(cg, t.firstChild);
			}
			return cg;
		}

		var onHover = function (e) {
			if (resizing || dragging) {
				return;
			}
			editor.area.classList.toggle('dt-col-resize', !!edgeAt(e));
		};
		editor.area.addEventListener('mousemove', onHover);

		editor.events.on('mousedown.dttableresize', function (e) {
			var edge = e.button === 0 && edgeAt(e);
			if (!edge) {
				return;
			}
			var t = edge.table;
			var cg = ensureCols(t, edge.mx);
			var cols = Array.prototype.slice.call(cg.children);
			var total = t.getBoundingClientRect().width;
			var pct = cols.map(function (col) {
				return parseFloat(col.style.width) || 100 / cols.length;
			});
			resizing = { table: t, cols: cols, pct: pct, i: edge.col, x: e.clientX, total: total, tableW: parseFloat(t.style.width) || 100 };
			editor.history && editor.history.snapshot();
			editor.area.classList.add('dt-col-resize');
			dragging = false;
			anchor = null;
			return false;
		});
		var onResizeMove = function (e) {
			if (!resizing) {
				return;
			}
			var R = resizing;
			var d = (e.clientX - R.x) / R.total * 100;
			var i = R.i;
			if (i < R.cols.length - 1) {
				// entre duas colunas: uma cresce, a outra diminui
				var a = Math.max(3, Math.min(R.pct[i] + R.pct[i + 1] - 3, R.pct[i] + d));
				R.cols[i].style.width = a.toFixed(2) + '%';
				R.cols[i + 1].style.width = (R.pct[i] + R.pct[i + 1] - a).toFixed(2) + '%';
			} else {
				// borda da direita: largura da tabela
				var w = Math.max(20, Math.min(100, R.tableW + d * R.tableW / 100));
				R.table.style.width = w.toFixed(1) + '%';
			}
		};
		var onResizeUp = function () {
			if (!resizing) {
				return;
			}
			resizing = null;
			editor.area.classList.remove('dt-col-resize');
			editor.synchronize();
			editor.history && editor.history.snapshot();
		};
		doc.addEventListener('mousemove', onResizeMove);
		doc.addEventListener('mouseup', onResizeUp);

		/* ---------------- Popup ---------------- */

		var openPopup = function (c) {
			var bar = dom.create('div', { class: 'dt-table-popup' }, null, doc);
			var t = tableOf(c);
			var p = matrix(t).pos.get(c);
			var multi = selected.length > 1;
			var items = [
				['rowAbove', 'Insert row above'], ['rowBelow', 'Insert row below'], '|',
				['colLeft', 'Insert column left'], ['colRight', 'Insert column right'], '|'
			];
			if (multi) {
				items.push(['merge', 'Merge cells']);
			}
			if (p && (p.rs > 1 || p.cs > 1)) {
				items.push(['split', 'Split cell']);
			}
			if (multi || (p && (p.rs > 1 || p.cs > 1))) {
				items.push('|');
			}
			items.push(['delRow', multi ? 'Delete rows' : 'Delete row'], ['delCol', multi ? 'Delete columns' : 'Delete column'], ['delTable', 'Delete table']);
			items.forEach(function (it) {
				if (it === '|') {
					bar.appendChild(dom.create('span', { class: 'dt-separator' }, null, doc));
					return;
				}
				var b = dom.create('button', {
					type: 'button',
					class: 'dt-button' + (it[0] === 'delTable' ? ' dt-button-danger' : '') + (it[0] === 'merge' ? ' dt-button-primary' : ''),
					title: editor.i18n(it[1])
				}, editor.i18n(it[1]), doc);
				b.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				b.addEventListener('click', function () {
					editor.execCommand('table', { op: it[0], target: c });
				});
				bar.appendChild(b);
			});
			if (multi) {
				bar.insertBefore(dom.create('span', { class: 'dt-table-popup-info' }, editor.i18n('%d cells', selected.length), doc), bar.firstChild);
			}
			editor.popup.open(t, bar, { placement: 'top-start', className: 'dt-popup-table', restoreSelection: false });
		};

		editor.events.on('mouseup.dttable', function (e) {
			if (resizing || editor.isReadOnly) {
				return;
			}
			var c = cellOf(e.target);
			if (selected.length > 1) {
				setTimeout(function () {
					openPopup(selected[0]);
				}, 0);
			} else if (c && e.button === 0) {
				openPopup(c);
			}
		});

		/* ---------------- Teclado ---------------- */

		editor.events.on('keydown.dttable', function (e) {
			if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) {
				return;
			}
			var c = cellOf(s.current());
			if (!c) {
				return;
			}
			clearSelection();
			var t = tableOf(c);
			var all = Array.prototype.slice.call(t.querySelectorAll('th,td'));
			var i = all.indexOf(c);
			var next = all[i + (e.shiftKey ? -1 : 1)];
			if (!next && !e.shiftKey) {
				var last = t.rows[t.rows.length - 1];
				addRows(last.cells[last.cells.length - 1], false);
				next = t.rows[t.rows.length - 1].cells[0];
			}
			if (next) {
				editor.popup.close(true);
				var r = doc.createRange();
				r.selectNodeContents(next);
				s.select(r);
			}
			return false;
		});

		editor.table = { matrix: matrix, select: selectRect, selected: function () { return selected.slice(); }, clearSelection: clearSelection };

		return function () {
			editor.events.off('.dttable .dttablesel .dttableresize');
			editor.area.removeEventListener('mousemove', onMove);
			editor.area.removeEventListener('mousemove', onHover);
			doc.removeEventListener('mouseup', onUp);
			doc.removeEventListener('mousemove', onResizeMove);
			doc.removeEventListener('mouseup', onResizeUp);
			clearSelection();
		};
	});

	/** Botão: grade + campos */
	DText.config.control('table', {
		command: 'inserttable',
		icon: 'table',
		tooltip: 'Insert table',
		isActive: function () {
			return false;
		},
		popup: function (editor, def, ctx) {
			var doc = editor.doc;
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var f = DText.ui.form;
			var box = dom.create('div', { class: 'dt-table-picker' }, null, doc);
			var label = dom.create('div', { class: 'dt-table-picker-label' }, editor.i18n('Choose the size'), doc);
			var grid = dom.create('div', { class: 'dt-table-grid', role: 'grid' }, null, doc);
			var cells = [];
			var rows = f.number(editor, { name: 'rows', label: 'Rows', value: 3, min: 1, max: MAX_ROWS });
			var cols = f.number(editor, { name: 'cols', label: 'Columns', value: 3, min: 1, max: MAX_COLS });
			var header = f.checkbox(editor, { name: 'header', label: 'First row as header', value: true });

			var insert = function (r, c) {
				ctx.close();
				editor.execCommand('inserttable', { rows: r, cols: c, header: header.getValue(), _range: range });
			};
			var mark = function (r, c) {
				cells.forEach(function (el) {
					el.classList.toggle('dt-on', +el.getAttribute('data-r') <= r && +el.getAttribute('data-c') <= c);
				});
				label.textContent = r && c ? r + ' × ' + c : editor.i18n('Choose the size');
			};
			for (var r = 1; r <= GRID; r++) {
				for (var c = 1; c <= GRID; c++) {
					var el = dom.create('button', {
						type: 'button', class: 'dt-table-cell', 'data-r': r, 'data-c': c,
						'aria-label': r + ' × ' + c, tabindex: '-1'
					}, null, doc);
					cells.push(el);
					grid.appendChild(el);
				}
			}
			grid.addEventListener('mouseover', function (e) {
				var t = e.target;
				if (t.classList && t.classList.contains('dt-table-cell')) {
					var rr = +t.getAttribute('data-r');
					var cc = +t.getAttribute('data-c');
					mark(rr, cc);
					rows.setValue(rr);
					cols.setValue(cc);
				}
			});
			grid.addEventListener('mouseleave', function () {
				mark(0, 0);
			});
			grid.addEventListener('click', function (e) {
				var t = e.target;
				if (t.classList && t.classList.contains('dt-table-cell')) {
					insert(+t.getAttribute('data-r'), +t.getAttribute('data-c'));
				}
			});
			var ok = dom.create('button', { type: 'button', class: 'dt-button dt-button-primary' }, editor.i18n('Insert'), doc);
			ok.addEventListener('click', function () {
				insert(clamp(rows.getValue(), MAX_ROWS), clamp(cols.getValue(), MAX_COLS));
			});
			var fields = dom.create('div', { class: 'dt-table-fields' }, [rows.el, cols.el], doc);
			box.appendChild(label);
			box.appendChild(grid);
			box.appendChild(fields);
			box.appendChild(header.el);
			box.appendChild(ok);
			return box;
		}
	});
})(window.DText);;

/* ---- plugins/file.js ---- */
/**
 * Plugin "file": anexar arquivos para download (por enquanto ZIP e PDF) com nome e descrição.
 *
 *   editor.execCommand('file');                      // diálogo: Nome, Descrição, Arquivo
 *   editor.execCommand('file', { url, name, description, ext: 'pdf', size: 123456 });
 *   editor.execCommand('file', { target: el });      // edita (troca nome/descrição ou o arquivo)
 *
 * Upload — o CMS escolhe uma das formas:
 *   fileUpload: function (file, editor) { return Promise de { url: '/arquivos/edital.pdf' } }   // uploader próprio
 *   fileUploadUrl: '/cms/upload-arquivo.php'   // POST multipart (campo "file"); resposta JSON { "url": "…" } ou { "error": "…" }
 * Opções: fileTypes (padrão ['pdf', 'zip']), fileMaxSize (bytes, padrão 50 MB).
 *
 * HTML (cartão de download com estilos inline, aparece igual no site sem o CSS do DText):
 *   <div class="dt-file" data-ext="pdf" data-size="123456" style="…">
 *     <span class="dt-file-icon" style="…">PDF</span>
 *     <span class="dt-file-info" style="…">
 *       <a class="dt-file-name" href="…" target="_blank" rel="noopener">Nome</a>
 *       <span class="dt-file-desc" style="…">Descrição</span>
 *       <span class="dt-file-meta" style="…">PDF · 1,2 MB</span>
 *     </span>
 *     <a class="dt-file-download" href="…" target="_blank" rel="noopener" download style="…">Baixar</a>
 *   </div>
 * No editor é um bloco único (contenteditable="false", retirado do editor.value); clique → Editar/Remover.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		fileUpload: null,
		fileUploadUrl: '',
		fileTypes: ['pdf', 'zip'],
		fileMaxSize: 50 * 1024 * 1024
	});

	var TYPES = {
		pdf: { label: 'PDF', color: '#dc2626', mime: ['application/pdf'] },
		zip: { label: 'ZIP', color: '#7c3aed', mime: ['application/zip', 'application/x-zip-compressed', 'application/x-zip', 'multipart/x-zip', 'application/octet-stream', ''] }
	};

	var BOX_STYLE = 'display:flex;align-items:center;gap:14px;margin:0 0 1em;padding:12px 14px;border:1px solid #d0d7de;border-radius:8px;background:#fff;';
	var INFO_STYLE = 'flex:1 1 auto;min-width:0;line-height:1.4;';
	var NAME_STYLE = 'font-weight:bold;text-decoration:none;color:#1d4ed8;word-break:break-word;';
	var DESC_STYLE = 'display:block;margin-top:2px;color:#424a53;font-size:0.92em;';
	var META_STYLE = 'display:block;margin-top:2px;color:#8c959f;font-size:0.8em;';
	var BTN_STYLE = 'flex:none;display:inline-block;padding:7px 14px;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:bold;font-size:0.9em;text-decoration:none;';

	function iconStyle(color) {
		return 'flex:none;display:inline-block;width:44px;height:52px;border-radius:6px;background:' + color +
			';color:#fff;font:bold 12px/52px Arial,sans-serif;text-align:center;letter-spacing:0.5px;';
	}

	function extOf(name) {
		var m = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(String(name || ''));
		return m ? m[1].toLowerCase() : '';
	}

	/** 1234567 → "1,2 MB" */
	function formatSize(bytes) {
		bytes = +bytes;
		if (!(bytes > 0)) {
			return '';
		}
		var units = ['B', 'KB', 'MB', 'GB'];
		var i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
		var v = bytes / Math.pow(1024, i);
		return (i === 0 ? String(bytes) : v.toFixed(v < 10 ? 1 : 0).replace('.', ',')) + ' ' + units[i];
	}

	function isFileBox(n) {
		return dom.isElement(n) && n.classList.contains('dt-file');
	}

	function read(el) {
		var a = el.querySelector('.dt-file-name');
		var d = el.querySelector('.dt-file-desc');
		return {
			url: a ? a.getAttribute('href') || '' : '',
			name: a ? a.textContent : '',
			description: d ? d.textContent : '',
			ext: el.getAttribute('data-ext') || extOf(a && a.getAttribute('href')),
			size: +el.getAttribute('data-size') || 0
		};
	}

	/** Envia o arquivo pelo fileUpload do CMS ou para fileUploadUrl */
	function upload(editor, file) {
		var o = editor.o;
		if (typeof o.fileUpload === 'function') {
			return Promise.resolve(o.fileUpload(file, editor)).then(function (r) {
				return typeof r === 'string' ? { url: r } : r;
			});
		}
		if (o.fileUploadUrl) {
			var fd = new editor.win.FormData();
			fd.append('file', file, file.name);
			return editor.win.fetch(o.fileUploadUrl, { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (res) {
				return res.json().catch(function () {
					return { error: 'HTTP ' + res.status };
				}).then(function (json) {
					if (!res.ok && !json.error) {
						json.error = 'HTTP ' + res.status;
					}
					return json;
				});
			});
		}
		return Promise.reject(new Error(editor.i18n('File upload is not configured (fileUpload or fileUploadUrl option)')));
	}

	DText.plugins.add('file', function (editor) {
		var doc = editor.doc;
		var i18n = function (s) {
			return editor.i18n(s);
		};

		var build = function (data, el) {
			var ext = (data.ext || extOf(data.url) || 'file').toLowerCase();
			var t = TYPES[ext] || { label: ext.toUpperCase().slice(0, 4), color: '#57606a' };
			el = el || doc.createElement('div');
			el.innerHTML = '';
			el.className = 'dt-file';
			el.setAttribute('data-ext', ext);
			if (data.size) {
				el.setAttribute('data-size', String(data.size));
			} else {
				el.removeAttribute('data-size');
			}
			el.setAttribute('style', BOX_STYLE);
			el.setAttribute('contenteditable', 'false');
			el.appendChild(dom.create('span', { class: 'dt-file-icon', style: iconStyle(t.color) }, t.label, doc));
			var info = dom.create('span', { class: 'dt-file-info', style: INFO_STYLE }, null, doc);
			info.appendChild(dom.create('a', { class: 'dt-file-name', href: data.url, target: '_blank', rel: 'noopener', style: NAME_STYLE }, data.name || i18n('File'), doc));
			if (data.description) {
				info.appendChild(dom.create('span', { class: 'dt-file-desc', style: DESC_STYLE }, data.description, doc));
			}
			var meta = [t.label, formatSize(data.size)].filter(Boolean).join(' · ');
			info.appendChild(dom.create('span', { class: 'dt-file-meta', style: META_STYLE }, meta, doc));
			el.appendChild(info);
			el.appendChild(dom.create('a', { class: 'dt-file-download', href: data.url, target: '_blank', rel: 'noopener', download: '', style: BTN_STYLE }, i18n('Download'), doc));
			return el;
		};

		/** Valida extensão, tipo e tamanho; devolve a mensagem de erro ou '' */
		var validate = function (file) {
			var allowed = (editor.o.fileTypes || []).map(function (x) {
				return String(x).toLowerCase();
			});
			var ext = extOf(file.name);
			if (allowed.indexOf(ext) === -1) {
				return DText.utils.format(i18n('Only these file types are allowed: %s'), allowed.join(', ').toUpperCase());
			}
			var t = TYPES[ext];
			if (t && t.mime && file.type && t.mime.indexOf(file.type) === -1) {
				return i18n('The file content does not match its extension');
			}
			if (editor.o.fileMaxSize && file.size > editor.o.fileMaxSize) {
				return DText.utils.format(i18n('File too large (maximum %s)'), formatSize(editor.o.fileMaxSize));
			}
			return '';
		};

		var dialog = function (target) {
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var data = target ? read(target) : { url: '', name: '', description: '', ext: '', size: 0 };
			var chosen = null;
			var f = DText.ui.form;
			var allowed = (editor.o.fileTypes || []);

			var name = f.input(editor, { name: 'name', label: 'Name', value: data.name, placeholder: 'Ex.: Edital 2027' });
			var desc = f.textarea(editor, { name: 'description', label: 'Description', value: data.description, rows: 3, placeholder: 'Optional' });

			var input = dom.create('input', {
				type: 'file', class: 'dt-file-input',
				accept: allowed.map(function (x) {
					return '.' + x;
				}).join(',') + ',' + allowed.map(function (x) {
					return TYPES[x] ? TYPES[x].mime[0] : '';
				}).filter(Boolean).join(',')
			}, null, doc);
			var pick = dom.create('button', { type: 'button', class: 'dt-button' },
				[DText.icons.element('file', doc), dom.create('span', null, i18n(target ? 'Replace file' : 'Choose file'), doc)], doc);
			var info = dom.create('div', { class: 'dt-file-chosen' }, null, doc);
			var error = dom.create('div', { class: 'dt-file-error', role: 'alert' }, null, doc);
			var showInfo = function () {
				info.innerHTML = '';
				if (chosen) {
					info.appendChild(doc.createTextNode(chosen.name + ' · ' + formatSize(chosen.size)));
				} else if (data.url) {
					info.appendChild(doc.createTextNode(i18n('Current file') + ': ' + data.url.split('/').pop()));
				} else {
					info.appendChild(dom.create('span', { class: 'dt-muted' }, DText.utils.format(i18n('No file chosen (%s)'), allowed.join(', ').toUpperCase()), doc));
				}
			};
			var setError = function (msg) {
				error.textContent = msg || '';
				error.style.display = msg ? '' : 'none';
			};
			pick.addEventListener('click', function () {
				input.click();
			});
			input.addEventListener('change', function () {
				var file = input.files && input.files[0];
				input.value = '';
				if (!file) {
					return;
				}
				var msg = validate(file);
				if (msg) {
					setError(msg);
					return;
				}
				setError('');
				chosen = file;
				if (!name.getValue().trim()) {
					name.setValue(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
				}
				showInfo();
			});
			// arrastar o arquivo para o diálogo
			var drop = dom.create('div', { class: 'dt-file-drop' }, [pick, info, input], doc);
			drop.addEventListener('dragover', function (e) {
				e.preventDefault();
				drop.classList.add('dt-over');
			});
			drop.addEventListener('dragleave', function () {
				drop.classList.remove('dt-over');
			});
			drop.addEventListener('drop', function (e) {
				e.preventDefault();
				drop.classList.remove('dt-over');
				var file = e.dataTransfer && e.dataTransfer.files[0];
				if (file) {
					var msg = validate(file);
					setError(msg);
					if (!msg) {
						chosen = file;
						if (!name.getValue().trim()) {
							name.setValue(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
						}
						showInfo();
					}
				}
			});
			var fileField = dom.create('div', { class: 'dt-field' }, [dom.create('label', { class: 'dt-label' }, i18n('File'), doc), drop,
				dom.create('div', { class: 'dt-hint' }, DText.utils.format(i18n('Allowed: %s · maximum %s'), allowed.join(', ').toUpperCase(), formatSize(editor.o.fileMaxSize)), doc)], doc);
			showInfo();
			setError('');

			var form = f.form(editor, [name, desc, fileField, error]);
			var d;
			var busy = false;
			var submit = function () {
				if (busy) {
					return false;
				}
				var vals = { name: name.getValue().trim(), description: desc.getValue().trim() };
				if (!vals.name) {
					name.input.classList.add('dt-invalid');
					name.input.focus();
					return false;
				}
				if (!chosen && !data.url) {
					setError(i18n('Choose a file'));
					return false;
				}
				var finish = function (url, size, ext) {
					d.close('ok');
					editor.execCommand('file', { url: url, name: vals.name, description: vals.description, size: size, ext: ext, target: target || null, _range: range });
				};
				if (!chosen) {
					finish(data.url, data.size, data.ext);
					return false;
				}
				busy = true;
				var okBtn = d.buttons[d.buttons.length - 1].el;
				okBtn.disabled = true;
				okBtn.textContent = i18n('Uploading…');
				setError('');
				upload(editor, chosen).then(function (res) {
					if (!res || res.error || !res.url) {
						throw new Error(res && res.error ? res.error : i18n('The server did not return the file address'));
					}
					finish(res.url, res.size || chosen.size, extOf(chosen.name));
				}).catch(function (err) {
					busy = false;
					okBtn.disabled = false;
					okBtn.textContent = i18n(target ? 'Save' : 'Insert');
					setError(i18n('Upload failed') + ': ' + (err && err.message ? err.message : err));
				});
				return false;
			};

			d = editor.dialog({
				title: target ? 'Edit file' : 'Insert file',
				content: form.el,
				width: 480,
				className: 'dt-file-dialog',
				buttons: [
					{ text: 'Cancel', value: null },
					{ text: target ? 'Save' : 'Insert', value: 'ok', variant: 'primary', action: submit }
				]
			});
			return d;
		};

		editor.registerCommand('file', {
			exec: function (cmd, value) {
				if (value && value.url) {
					if (value.target) {
						return build(value, value.target);
					}
					return H.insertBlock(editor, build(value), value._range);
				}
				return dialog(value && value.target);
			},
			isActive: function () {
				return false;
			}
		});

		var closestBox = function (n) {
			return n ? dom.closest(n, isFileBox, editor.area) : null;
		};

		var openPopup = function (el) {
			var bar = dom.create('div', { class: 'dt-media-popup' }, null, doc);
			var edit = dom.create('button', { type: 'button', class: 'dt-button' },
				[DText.icons.element('file', doc), dom.create('span', null, i18n('Edit file'), doc)], doc);
			edit.addEventListener('click', function () {
				editor.popup.close(true);
				dialog(el);
			});
			var rm = dom.create('button', { type: 'button', class: 'dt-button dt-button-danger' },
				[DText.icons.element('close', doc), dom.create('span', null, i18n('Remove file'), doc)], doc);
			rm.addEventListener('click', function () {
				editor.popup.close(true);
				var next = el.nextElementSibling;
				dom.remove(el);
				if (next) {
					editor.s.setCursorIn(next, true);
				}
				editor.synchronize();
			});
			bar.appendChild(edit);
			bar.appendChild(rm);
			editor.popup.open(el, bar, { placement: 'top-start', className: 'dt-popup-media', restoreSelection: false });
		};

		editor.events.on('click.dtfile', function (e) {
			var el = closestBox(e.target);
			if (el && !editor.isReadOnly) {
				e.preventDefault(); // links não abrem no editor
				openPopup(el);
				return false;
			}
		});
		editor.events.on('dblclick.dtfile', function (e) {
			var el = closestBox(e.target);
			if (el && !editor.isReadOnly) {
				editor.popup.close(true);
				dialog(el);
				return false;
			}
		});

		var prepare = function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-file'), function (el) {
				build(read(el), el);
			});
		};
		editor.events.on('afterSetValue.dtfile', prepare);
		editor.events.on('beforeGetValue.dtfile', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-file'), function (el) {
				el.removeAttribute('contenteditable');
			});
		});
		prepare();

		return function () {
			editor.events.off('.dtfile');
		};
	});

	DText.files = { formatSize: formatSize, extOf: extOf };

	DText.config.control('file', { command: 'file', icon: 'file', tooltip: 'Insert file (PDF, ZIP)' });
})(window.DText);;

/* ---- plugins/video.js ---- */
/**
 * Plugin "video": vídeo do YouTube incorporado (responsivo).
 *
 *   editor.execCommand('video');                                        // diálogo: endereço, legenda, largura
 *   editor.execCommand('video', { url: 'https://youtu.be/ID', caption: '…', width: '100%' });
 *   editor.execCommand('video', { target: el });                        // edita
 *
 * Aceita: youtube.com/watch?v=…, youtu.be/…, /shorts/…, /live/…, /embed/…, m./music., o código <iframe> de "Incorporar"
 * e o ID puro. O tempo inicial (t=1m30s, start=90) é mantido. Shorts ficam em pé (9:16).
 * HTML (estilos inline; usa youtube-nocookie.com, que não grava cookies até o leitor dar play):
 *   <figure class="dt-video" data-provider="youtube" data-id="ID" data-start="90" data-width="100%" style="…">
 *     <div style="position:relative;padding-bottom:56.25%;height:0;…"><iframe src="https://www.youtube-nocookie.com/embed/ID?start=90" …></iframe></div>
 *     <figcaption style="…">Legenda</figcaption>
 *   </figure>
 * No editor é bloco único (o vídeo não toca ali); clique → Editar / Remover; duplo clique → diálogo.
 * Atenção: se o CMS limpa o HTML no servidor, libere <iframe> com src de https://www.youtube-nocookie.com/embed/.
 * Erro 153 do YouTube = o player foi aberto sem o cabeçalho Referer (página aberta por file://, blob:, ou com
 * referrerpolicy="no-referrer"/extensão de privacidade). Por isso o iframe leva referrerpolicy="strict-origin-when-cross-origin".
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	var WIDTHS = ['100%', '75%', '50%'];
	var CAPTION_STYLE = 'margin:0.4em 0 0;font-size:0.85em;line-height:1.4;color:#6b7280;text-align:center;';
	var ID_RE = /^[A-Za-z0-9_-]{11}$/;

	/** "1m30s" | "90" | "90s" | "1h2m3s" → segundos */
	function parseTime(t) {
		t = String(t || '').trim();
		if (!t) {
			return 0;
		}
		if (/^\d+$/.test(t)) {
			return +t;
		}
		var m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(t);
		return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
	}

	/** Endereço/código do YouTube → { id, start, shorts } ou null */
	function parse(input) {
		var s = String(input || '').trim();
		var src = /<iframe[^>]+src=["']([^"']+)["']/i.exec(s);
		if (src) {
			s = src[1];
		}
		if (ID_RE.test(s)) {
			return { id: s, start: 0, shorts: false };
		}
		if (!/^[a-z]+:\/\//i.test(s)) {
			s = 'https://' + s.replace(/^\/\//, '');
		}
		var url;
		try {
			url = new URL(s);
		} catch (e) {
			return null;
		}
		var host = url.hostname.replace(/^(www|m|music)\./, '');
		var id = '';
		var shorts = false;
		var parts = url.pathname.split('/').filter(Boolean);
		if (host === 'youtu.be') {
			id = parts[0] || '';
		} else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
			if (parts[0] === 'watch') {
				id = url.searchParams.get('v') || '';
			} else if (['embed', 'shorts', 'live', 'v', 'e'].indexOf(parts[0]) !== -1) {
				id = parts[1] || '';
				shorts = parts[0] === 'shorts';
			} else {
				id = url.searchParams.get('v') || '';
			}
		} else {
			return null;
		}
		if (!ID_RE.test(id)) {
			return null;
		}
		return { id: id, start: parseTime(url.searchParams.get('t') || url.searchParams.get('start')), shorts: shorts };
	}

	function embedUrl(id, start) {
		return 'https://www.youtube-nocookie.com/embed/' + id + (start ? '?start=' + start : '');
	}

	function isVideo(n) {
		return dom.isElement(n) && n.classList.contains('dt-video');
	}

	function read(el) {
		var cap = el.querySelector('figcaption');
		var iframe = el.querySelector('iframe');
		var info = el.getAttribute('data-id') ? {
			id: el.getAttribute('data-id'),
			start: +el.getAttribute('data-start') || 0,
			shorts: el.getAttribute('data-shorts') === '1'
		} : parse(iframe ? iframe.getAttribute('src') : '');
		return {
			id: info ? info.id : '',
			start: info ? info.start : 0,
			shorts: info ? info.shorts : false,
			title: iframe ? iframe.getAttribute('title') || '' : '',
			caption: cap ? cap.textContent : '',
			width: el.getAttribute('data-width') || '100%'
		};
	}

	DText.plugins.add('video', function (editor) {
		var doc = editor.doc;
		var i18n = function (s) {
			return editor.i18n(s);
		};

		/** Monta (ou atualiza) a figura do vídeo */
		var build = function (data, el) {
			var width = WIDTHS.indexOf(data.width) !== -1 ? data.width : '100%';
			el = el || doc.createElement('figure');
			el.innerHTML = '';
			el.className = 'dt-video';
			el.setAttribute('data-provider', 'youtube');
			el.setAttribute('data-id', data.id);
			el.setAttribute('data-width', width);
			if (data.start) {
				el.setAttribute('data-start', String(data.start));
			} else {
				el.removeAttribute('data-start');
			}
			if (data.shorts) {
				el.setAttribute('data-shorts', '1');
			} else {
				el.removeAttribute('data-shorts');
			}
			// shorts: em pé e mais estreito
			var maxW = data.shorts ? 'max-width:360px;' : 'max-width:' + width + ';';
			el.setAttribute('style', 'clear:both;margin:0 auto 1em;width:100%;' + maxW);
			el.setAttribute('contenteditable', 'false');
			var box = dom.create('div', {
				class: 'dt-video-frame',
				style: 'position:relative;height:0;overflow:hidden;border-radius:8px;background:#000;padding-bottom:' + (data.shorts ? '177.78%' : '56.25%') + ';'
			}, null, doc);
			box.appendChild(dom.create('iframe', {
				src: embedUrl(data.id, data.start),
				title: data.title || data.caption || i18n('YouTube video'),
				style: 'position:absolute;top:0;left:0;width:100%;height:100%;border:0;',
				allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
				allowfullscreen: '',
				loading: 'lazy',
				referrerpolicy: 'strict-origin-when-cross-origin'
			}, null, doc));
			el.appendChild(box);
			if (data.caption) {
				el.appendChild(dom.create('figcaption', { style: CAPTION_STYLE }, data.caption, doc));
			}
			return el;
		};

		var dialog = function (target) {
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var data = target ? read(target) : { id: '', start: 0, shorts: false, caption: '', width: '100%' };
			var f = DText.ui.form;
			var startUrl = data.id ? (data.shorts ? 'https://www.youtube.com/shorts/' + data.id : 'https://www.youtube.com/watch?v=' + data.id + (data.start ? '&t=' + data.start + 's' : '')) : '';

			var url = f.input(editor, {
				name: 'url', label: 'YouTube video address', value: startUrl, placeholder: 'https://www.youtube.com/watch?v=…',
				hint: 'Paste the video link (Share → Copy) or the embed code'
			});
			var preview = dom.create('div', { class: 'dt-video-preview' }, null, doc);
			var caption = f.input(editor, { name: 'caption', label: 'Caption', value: data.caption, placeholder: 'Optional' });
			var width = f.select(editor, {
				name: 'width', label: 'Width',
				options: [{ value: '100%', label: 'Full width' }, { value: '75%', label: '75%' }, { value: '50%', label: '50%' }],
				value: data.width
			});
			var parsed = data.id ? data : null;
			var render = function () {
				parsed = parse(url.getValue());
				preview.innerHTML = '';
				url.input.classList.toggle('dt-invalid', !!url.getValue().trim() && !parsed);
				if (parsed) {
					preview.appendChild(dom.create('img', { src: 'https://i.ytimg.com/vi/' + parsed.id + '/hqdefault.jpg', alt: '' }, null, doc));
					var note = (parsed.shorts ? 'Shorts · ' : '') + (parsed.start ? i18n('Starts at') + ' ' + Math.floor(parsed.start / 60) + ':' + ('0' + parsed.start % 60).slice(-2) : '');
					if (note) {
						preview.appendChild(dom.create('span', { class: 'dt-video-note' }, note, doc));
					}
				} else if (url.getValue().trim()) {
					preview.appendChild(dom.create('span', { class: 'dt-file-error' }, i18n('This is not a valid YouTube address'), doc));
				}
			};
			url.onChange(render);
			url.input.addEventListener('paste', function () {
				setTimeout(render, 0);
			});
			render();

			var form = f.form(editor, [url, preview, caption, width]);
			var d = editor.dialog({
				title: target ? 'Edit video' : 'Insert YouTube video',
				content: form.el,
				width: 480,
				className: 'dt-video-dialog',
				buttons: [
					{ text: 'Cancel', value: null },
					{
						text: target ? 'Save' : 'Insert', value: 'ok', variant: 'primary', action: function () {
							render();
							if (!parsed) {
								url.input.classList.add('dt-invalid');
								url.input.focus();
								return false;
							}
							d.close('ok');
							editor.execCommand('video', {
								id: parsed.id, start: parsed.start, shorts: parsed.shorts,
								caption: caption.getValue().trim(), width: width.getValue(),
								target: target || null, _range: range
							});
							return false;
						}
					}
				]
			});
			setTimeout(function () {
				url.input.focus();
			}, 30);
			return d;
		};

		editor.registerCommand('video', {
			exec: function (cmd, value) {
				if (value && (value.id || value.url)) {
					var data = DText.utils.extend({}, value);
					if (!data.id) {
						var p = parse(value.url);
						if (!p) {
							editor.message && editor.message.warning(i18n('This is not a valid YouTube address'));
							return null;
						}
						data.id = p.id;
						data.start = data.start || p.start;
						data.shorts = data.shorts || p.shorts;
					}
					if (value.target) {
						return build(data, value.target);
					}
					return H.insertBlock(editor, build(data), value._range);
				}
				return dialog(value && value.target);
			},
			isActive: function () {
				return false;
			}
		});

		var closestVideo = function (n) {
			return n ? dom.closest(n, isVideo, editor.area) : null;
		};

		var openPopup = function (el) {
			var bar = dom.create('div', { class: 'dt-media-popup' }, null, doc);
			var edit = dom.create('button', { type: 'button', class: 'dt-button' },
				[DText.icons.element('video', doc), dom.create('span', null, i18n('Edit video'), doc)], doc);
			edit.addEventListener('click', function () {
				editor.popup.close(true);
				dialog(el);
			});
			var rm = dom.create('button', { type: 'button', class: 'dt-button dt-button-danger' },
				[DText.icons.element('close', doc), dom.create('span', null, i18n('Remove video'), doc)], doc);
			rm.addEventListener('click', function () {
				editor.popup.close(true);
				var next = el.nextElementSibling;
				dom.remove(el);
				if (next) {
					editor.s.setCursorIn(next, true);
				}
				editor.synchronize();
			});
			bar.appendChild(edit);
			bar.appendChild(rm);
			editor.popup.open(el, bar, { placement: 'top-start', className: 'dt-popup-media', restoreSelection: false });
		};

		editor.events.on('click.dtvideo', function (e) {
			var el = closestVideo(e.target);
			if (el && !editor.isReadOnly) {
				openPopup(el);
				return false;
			}
		});
		editor.events.on('dblclick.dtvideo', function (e) {
			var el = closestVideo(e.target);
			if (el && !editor.isReadOnly) {
				editor.popup.close(true);
				dialog(el);
				return false;
			}
		});

		var prepare = function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-video'), function (el) {
				var d = read(el);
				if (d.id) {
					build(d, el);
				}
			});
		};
		editor.events.on('afterSetValue.dtvideo', prepare);
		editor.events.on('beforeGetValue.dtvideo', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-video'), function (el) {
				el.removeAttribute('contenteditable');
			});
		});
		prepare();

		return function () {
			editor.events.off('.dtvideo');
		};
	});

	DText.video = { parse: parse };

	DText.config.control('video', { command: 'video', icon: 'video', tooltip: 'Insert YouTube video' });
})(window.DText);;

/* ---- plugins/print.js ---- */
/**
 * Plugin "print": imprime a notícia (ou salva em PDF pela janela de impressão do navegador).
 *
 *   editor.execCommand('print');
 *
 * Usa a mesma página da Visualização (DText.preview.html: CSS e moldura do site, se configurados na opção preview)
 * num iframe oculto e ajusta o conteúdo para o papel:
 *   - blocos "recolher/expandir" saem abertos (a notícia inteira é impressa);
 *   - vídeos viram a miniatura + o endereço do vídeo;
 *   - galerias mostram a capa e as miniaturas das fotos;
 *   - links mostram o endereço entre parênteses (opção print.showLinks).
 * Opção print: { showLinks: true, style: '' (CSS extra só para a impressão) }.
 */
(function (DText) {
	'use strict';

	DText.config.define({
		print: { showLinks: true, style: '' }
	});

	var PRINT_CSS = '@page{margin:16mm 14mm}' +
		'@media print{body{background:#fff!important;padding:0!important}' +
		'img,figure,table,blockquote,.dt-file,.dt-gallery,.dt-callout{break-inside:avoid;page-break-inside:avoid}' +
		'h1,h2,h3,h4{break-after:avoid;page-break-after:avoid}' +
		'.breadcrumb-page{display:none!important}}' +
		'.dt-print-url{font-size:0.8em;color:#555;word-break:break-all}' +
		'.dt-print-thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin-top:6px}' +
		'.dt-print-thumbs img{width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:3px}';

	/** Ajusta o documento de impressão */
	function prepare(editor, doc) {
		var o = DText.utils.extend({}, DText.defaults.print, editor.o.print || {});
		// recolhidos: abertos
		Array.prototype.forEach.call(doc.querySelectorAll('details'), function (d) {
			d.setAttribute('open', '');
		});
		// vídeos: miniatura + endereço
		Array.prototype.forEach.call(doc.querySelectorAll('.dt-video'), function (v) {
			var id = v.getAttribute('data-id');
			var frame = v.querySelector('.dt-video-frame') || v.querySelector('iframe');
			if (!id || !frame) {
				return;
			}
			var url = 'https://www.youtube.com/watch?v=' + id;
			var box = doc.createElement('div');
			box.innerHTML = '<img src="https://i.ytimg.com/vi/' + id + '/hqdefault.jpg" alt="" style="display:block;width:100%;border-radius:6px">' +
				'<div class="dt-print-url">▶ ' + DText.utils.escapeHtml(url) + '</div>';
			frame.parentNode.replaceChild(box, frame);
		});
		// galerias: miniaturas das fotos abaixo da capa
		Array.prototype.forEach.call(doc.querySelectorAll('.dt-gallery'), function (g) {
			var items = g.querySelectorAll('.dt-gallery-item');
			if (!items.length) {
				return;
			}
			var grid = doc.createElement('div');
			grid.className = 'dt-print-thumbs';
			Array.prototype.forEach.call(items, function (a) {
				var img = doc.createElement('img');
				img.src = a.getAttribute('data-thumb') || a.getAttribute('href');
				img.alt = a.getAttribute('data-alt') || '';
				grid.appendChild(img);
			});
			g.appendChild(grid);
		});
		// links: endereço entre parênteses
		if (o.showLinks) {
			Array.prototype.forEach.call(doc.querySelectorAll('a[href]'), function (a) {
				var href = a.getAttribute('href');
				if (!/^(https?:|mailto:)/i.test(href) || a.closest('.dt-gallery') || a.classList.contains('dt-file-download') || a.textContent.trim() === href) {
					return;
				}
				var s = doc.createElement('span');
				s.className = 'dt-print-url';
				s.textContent = ' (' + href.replace(/^mailto:/i, '') + ')';
				a.parentNode.insertBefore(s, a.nextSibling);
			});
			// botão "Baixar" do cartão de arquivo: vira o endereço
			Array.prototype.forEach.call(doc.querySelectorAll('.dt-file-download'), function (a) {
				var s = doc.createElement('span');
				s.className = 'dt-print-url';
				s.textContent = a.getAttribute('href');
				a.parentNode.replaceChild(s, a);
			});
		}
		var st = doc.createElement('style');
		st.textContent = PRINT_CSS + (o.style || '');
		doc.head.appendChild(st);
	}

	/** Espera as imagens carregarem (no máximo ms) */
	function waitImages(doc, ms) {
		var imgs = Array.prototype.filter.call(doc.images, function (i) {
			return !i.complete;
		});
		if (!imgs.length) {
			return Promise.resolve();
		}
		return new Promise(function (resolve) {
			var left = imgs.length;
			var done = function () {
				left--;
				if (left <= 0) {
					resolve();
				}
			};
			imgs.forEach(function (i) {
				i.addEventListener('load', done);
				i.addEventListener('error', done);
			});
			setTimeout(resolve, ms);
		});
	}

	DText.plugins.add('print', function (editor) {
		var busy = false;

		editor.registerCommand('print', {
			exec: function () {
				if (busy || !DText.preview) {
					return null;
				}
				busy = true;
				var doc = editor.doc;
				var frame = doc.createElement('iframe');
				frame.setAttribute('aria-hidden', 'true');
				frame.setAttribute('tabindex', '-1');
				frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
				// o script do visualizador de galeria não é necessário no papel
				frame.srcdoc = DText.preview.html(editor).replace(/<script>[\s\S]*?<\/script>/g, '');
				var cleanup = function () {
					busy = false;
					setTimeout(function () {
						if (frame.parentNode) {
							frame.parentNode.removeChild(frame);
						}
					}, 500);
				};
				frame.onload = function () {
					var w = frame.contentWindow;
					var d = frame.contentDocument;
					prepare(editor, d);
					var fonts = d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve();
					Promise.all([waitImages(d, 4000), fonts]).then(function () {
						w.addEventListener('afterprint', cleanup);
						w.focus();
						w.print();
						// navegadores sem afterprint (ou impressão cancelada sem evento)
						setTimeout(cleanup, 60000);
						busy = false;
					});
				};
				doc.body.appendChild(frame);
				return frame;
			}
		});

		// Ctrl+P dentro do editor imprime a notícia (e não a página do CMS)
		editor.events.on('keydown.dtprint', function (e) {
			if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'p') {
				editor.execCommand('print');
				return false;
			}
		});

		return function () {
			editor.events.off('.dtprint');
		};
	});

	DText.config.control('print', { command: 'print', icon: 'print', tooltip: 'Print (Ctrl+P)' });
})(window.DText);;

/* ---- plugins/clean-html.js ---- */
/**
 * Plugin "cleanhtml": limpeza e sanitização do HTML (fase 6).
 *
 * Proteção contra XSS por lista de permissões: só passam as tags e os atributos conhecidos; endereços só http(s), mailto, tel,
 * relativos e âncoras (imagens também aceitam data:image e blob:). Scripts, estilos, formulários, SVG, eventos on* e
 * javascript: são removidos. Iframes só do YouTube (o vídeo inserido pelo editor).
 *
 *   DText.clean.sanitize(html)             // string → string segura (mantém a formatação)
 *   DText.clean.sanitize(html, {mode: 'clean'})  // estrutura apenas: sem style/class/id/font/span
 *   DText.clean.word(html)                 // limpa o HTML colado do Word (classes Mso, listas, comentários)
 *   DText.clean.isWord(html)
 *   DText.clean.textToHtml(texto)          // texto puro → parágrafos
 *
 * No editor: o valor recebido (editor.value = …, textarea inicial) é sanitizado (opção cleanHTML.sanitize, padrão true)
 * e o HTML salvo nunca leva <script>, on* ou javascript:.
 *
 * Abordagem pesquisada na internet (listas de permissões como as do DOMPurify / OWASP), organizada por Danilo Tomaz.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		cleanHTML: {
			sanitize: true,
			// tags extras permitidas: { tag: ['atributo', …] }
			allowTags: null,
			// tags removidas com o conteúdo, além das padrão
			denyTags: null
		}
	});

	// removidas com todo o conteúdo
	var DROP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OBJECT|EMBED|APPLET|BASE|LINK|META|TITLE|HEAD|FORM|BUTTON|TEXTAREA|SELECT|OPTION|SVG|MATH|FRAME|FRAMESET|XML|AUDIO|VIDEO|SOURCE|TRACK|CANVAS|DIALOG|PORTAL)$/;

	var GLOBAL_ATTRS = ['class', 'style', 'title', 'dir', 'lang', 'id', 'contenteditable', 'hidden', 'role', 'tabindex'];

	// tag → atributos próprios permitidos
	var TAGS = {
		p: [], div: [], span: [], br: [], hr: [], wbr: [],
		b: [], strong: [], i: [], em: [], u: [], s: [], strike: [], del: [], ins: [], sub: [], sup: [], mark: [], small: [], big: [],
		code: [], kbd: [], samp: [], var: [], pre: [], blockquote: ['cite'], q: ['cite'], cite: [], abbr: [], dfn: [], time: ['datetime'],
		h1: [], h2: [], h3: [], h4: [], h5: [], h6: [], address: [],
		ul: ['type'], ol: ['start', 'type', 'reversed'], li: ['value'], dl: [], dt: [], dd: [],
		a: ['href', 'target', 'rel', 'name', 'download'],
		img: ['src', 'alt', 'width', 'height', 'loading'],
		figure: [], figcaption: [], picture: [],
		table: ['border', 'cellpadding', 'cellspacing', 'width', 'align'], caption: [], colgroup: ['span'], col: ['span', 'width'],
		thead: [], tbody: [], tfoot: [], tr: [], td: ['colspan', 'rowspan', 'width', 'align', 'valign'], th: ['colspan', 'rowspan', 'scope', 'width', 'align', 'valign'],
		details: ['open'], summary: [],
		input: ['type', 'checked', 'disabled'],
		iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'loading', 'referrerpolicy', 'title'],
		font: ['color', 'face', 'size'],
		section: [], article: [], header: [], footer: [], aside: [], main: [], nav: [], center: []
	};

	// no modo "clean" (só estrutura) estas tags são desembrulhadas
	var CLEAN_UNWRAP = /^(SPAN|FONT|SMALL|BIG|CENTER|SECTION|ARTICLE|HEADER|FOOTER|ASIDE|MAIN|NAV|INS|ABBR|DFN|TIME|PICTURE|COLGROUP|COL)$/;

	var IFRAME_OK = /^https:\/\/(www\.)?(youtube-nocookie\.com|youtube\.com)\/embed\//i;

	function safeUrl(url, tag) {
		var v = String(url || '').replace(/[\u0000- \u007f-\u009f]/g, '');
		if (!v) {
			return '';
		}
		if (/^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/|\?)/i.test(v)) {
			return url.trim();
		}
		if (tag === 'img' && /^data:image\/(png|jpe?g|gif|webp|avif);/i.test(v)) {
			return url.trim();
		}
		if ((tag === 'img' || tag === 'a') && /^blob:/i.test(v)) {
			return url.trim();
		}
		// sem esquema (ex.: "imagens/foto.jpg"): relativo
		if (!/^[a-z][a-z0-9+.\-]*:/i.test(v)) {
			return url.trim();
		}
		return null;
	}

	/** Limpa um atributo style: tira declarações perigosas */
	function safeStyle(css, dropMso) {
		var all = String(css || '').split(';');
		var kept = all.filter(function (decl) {
			var d = decl.trim();
			if (!d || d.indexOf(':') === -1) {
				return false;
			}
			if (/expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|@import|<\/?\w/i.test(d)) {
				return false;
			}
			// conteúdo fixo na tela poderia cobrir o site (ex.: falso aviso de login)
			if (/^position\s*:\s*(fixed|sticky)/i.test(d)) {
				return false;
			}
			if (/url\s*\(/i.test(d) && !/url\s*\(\s*['"]?(https?:|data:image\/)/i.test(d)) {
				return false;
			}
			if (dropMso && /^(mso-|tab-stops|text-autospace|layout-grid|page:)/i.test(d)) {
				return false;
			}
			return true;
		});
		// nada removido: devolve como veio (não altera o HTML à toa)
		if (kept.length === all.filter(function (d) { return d.trim(); }).length) {
			return String(css || '').trim();
		}
		return kept.map(function (d) {
			return d.trim();
		}).join('; ');
	}

	/** Sanitiza uma árvore DOM no lugar (root não é removido) */
	function sanitizeNode(root, opts) {
		opts = opts || {};
		var clean = opts.mode === 'clean';
		var extra = opts.allowTags || {};
		var deny = opts.denyTags ? new RegExp('^(' + opts.denyTags.join('|') + ')$', 'i') : null;

		var walk = function (parent) {
			var child = parent.firstChild;
			while (child) {
				var next = child.nextSibling;
				if (child.nodeType === 8 || child.nodeType === 7 || child.nodeType === 4) {
					parent.removeChild(child); // comentários, <?xml>, CDATA
				} else if (child.nodeType === 1) {
					var name = child.nodeName.toUpperCase();
					var tag = name.toLowerCase();
					var allowed = TAGS[tag] || extra[tag];
					if (DROP.test(name) || (deny && deny.test(name))) {
						parent.removeChild(child);
					} else if (!allowed || (clean && CLEAN_UNWRAP.test(name))) {
						// tag desconhecida (o:p, w:sdt, custom…): fica o conteúdo
						walk(child);
						dom.unwrap(child);
					} else if (tag === 'iframe' && !IFRAME_OK.test(child.getAttribute('src') || '')) {
						parent.removeChild(child);
					} else if (tag === 'input' && String(child.getAttribute('type')).toLowerCase() !== 'checkbox') {
						parent.removeChild(child);
					} else {
						cleanAttrs(child, tag, allowed, clean);
						if (tag === 'a' || tag === 'img') {
							var attr = tag === 'a' ? 'href' : 'src';
							if (child.hasAttribute(attr) && safeUrl(child.getAttribute(attr), tag) === null) {
								child.removeAttribute(attr);
							}
							if (tag === 'img' && !child.getAttribute('src')) {
								parent.removeChild(child);
								child = next;
								continue;
							}
						}
						walk(child);
					}
				}
				child = next;
			}
		};
		walk(root);
		return root;
	}

	function cleanAttrs(el, tag, allowed, clean) {
		Array.prototype.slice.call(el.attributes).forEach(function (a) {
			var n = a.name.toLowerCase();
			var keep;
			if (clean) {
				// estrutura: links, imagens, tabelas e listas mantêm o essencial
				keep = allowed.indexOf(n) !== -1 && ['width', 'height', 'align', 'valign', 'border', 'cellpadding', 'cellspacing', 'face', 'color', 'size'].indexOf(n) === -1;
			} else {
				keep = GLOBAL_ATTRS.indexOf(n) !== -1 || allowed.indexOf(n) !== -1 || /^(data|aria)-[\w\-]+$/.test(n);
			}
			if (/^on/.test(n) || n === 'srcdoc' || n === 'formaction' || n === 'xmlns' || n.indexOf(':') !== -1) {
				keep = false;
			}
			if (!keep) {
				el.removeAttribute(a.name);
				return;
			}
			if (n === 'style') {
				var st = safeStyle(a.value, true);
				if (st) {
					el.setAttribute('style', st);
				} else {
					el.removeAttribute('style');
				}
			} else if (n === 'class') {
				// classes do Word não servem fora dele
				var cls = a.value.split(/\s+/).filter(function (c) {
					return c && !/^Mso/i.test(c);
				}).join(' ');
				if (cls) {
					el.setAttribute('class', cls);
				} else {
					el.removeAttribute('class');
				}
			} else if (/^data-/.test(n) && /javascript:|vbscript:|<\s*script/i.test(a.value)) {
				el.removeAttribute(a.name);
			}
		});
		if (tag === 'a' && el.getAttribute('target') === '_blank') {
			var rel = (el.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
			if (rel.indexOf('noopener') === -1) {
				rel.push('noopener');
			}
			el.setAttribute('rel', rel.join(' '));
		}
	}

	/** Converte HTML em fragmento sem executar nada (documento inerte) */
	function parse(html) {
		var doc = document.implementation.createHTMLDocument('');
		doc.body.innerHTML = String(html || '');
		return doc.body;
	}

	function sanitize(html, opts) {
		return sanitizeNode(parse(html), opts).innerHTML;
	}

	/* ------------------------------------------------------------------ */
	/* Word                                                                */
	/* ------------------------------------------------------------------ */

	function isWord(html) {
		return /class="?Mso|urn:schemas-microsoft-com:office|<meta[^>]+Word\.Document|mso-list:|<o:p>|xmlns:w=/i.test(String(html || ''));
	}

	/** Listas do Word são parágrafos com mso-list; viram <ul>/<ol> (com níveis) */
	function wordLists(body) {
		var doc = body.ownerDocument;
		var paras = Array.prototype.slice.call(body.querySelectorAll('p'));
		var stack = []; // [{list, level}]
		var lastPara = null;
		paras.forEach(function (p) {
			var style = p.getAttribute('style') || '';
			var m = /mso-list:\s*l(\d+)\s+level(\d+)/i.exec(style);
			var isListPara = m || /MsoListParagraph/i.test(p.className);
			if (!isListPara || !m) {
				stack = [];
				lastPara = null;
				return;
			}
			var level = parseInt(m[2], 10);
			// marcador: span com mso-list:Ignore (ou comentário condicional já removido)
			var marker = '';
			var ign = p.querySelector('[style*="mso-list"]');
			if (ign && /ignore/i.test(ign.getAttribute('style'))) {
				marker = ign.textContent.replace(/\s| /g, '');
				dom.remove(ign);
			}
			var ordered = /^(\(?[0-9]+|[a-z]|[ivxlc]+)[.)]$/i.test(marker);
			if ((lastPara && p.previousElementSibling !== lastPara) || (stack.length && stack[0].lid !== m[1])) {
				stack = [];
			}
			while (stack.length && stack[stack.length - 1].level > level) {
				stack.pop();
			}
			var top = stack[stack.length - 1];
			if (!top || top.level < level) {
				var list = doc.createElement(ordered ? 'ol' : 'ul');
				if (top) {
					var lastLi = top.list.lastElementChild;
					(lastLi || top.list).appendChild(list);
				} else {
					p.parentNode.insertBefore(list, p);
				}
				top = { list: list, level: level, lid: m[1] };
				stack.push(top);
			}
			var li = doc.createElement('li');
			while (p.firstChild) {
				li.appendChild(p.firstChild);
			}
			top.list.appendChild(li);
			lastPara = p;
			// o parágrafo vazio fica até o fim para medir a vizinhança; marca para remover
			p.setAttribute('data-dt-wordlist', '1');
		});
		Array.prototype.forEach.call(body.querySelectorAll('[data-dt-wordlist]'), dom.remove);
	}

	function word(html) {
		var src = String(html || '')
			// comentários condicionais <!--[if …]> … <![endif]--> (marcadores de lista ficam em <![if !supportLists]>)
			.replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '')
			.replace(/<!\[if !supportLists\]>([\s\S]*?)<!\[endif\]>/gi, '$1')
			.replace(/<!\[(end)?if[^\]]*\]>/gi, '');
		// só o conteúdo entre os marcadores de fragmento, se houver
		var a = src.indexOf('<!--StartFragment-->');
		var b = src.indexOf('<!--EndFragment-->');
		if (a !== -1 && b > a) {
			src = src.slice(a + 20, b);
		}
		var body = parse(src);
		wordLists(body);
		sanitizeNode(body, {});
		// spans sem atributos e parágrafos vazios do Word
		Array.prototype.slice.call(body.querySelectorAll('span')).forEach(function (s) {
			if (!s.attributes.length) {
				dom.unwrap(s);
			}
		});
		Array.prototype.slice.call(body.querySelectorAll('p')).forEach(function (p) {
			if (!p.textContent.replace(/[\s ]/g, '') && !p.querySelector('img,br,table')) {
				dom.remove(p);
			}
		});
		// fontes padrão do Word não precisam ir para a notícia
		Array.prototype.forEach.call(body.querySelectorAll('[style]'), function (el) {
			var st = el.getAttribute('style').split(';').filter(function (d) {
				return d.trim() && !/^\s*(font-family|line-height|margin(-\w+)?|text-indent|text-align:\s*justify|font-size:\s*(11|12)(\.0)?pt)\s*:?/i.test(d);
			}).join(';');
			if (st.trim()) {
				el.setAttribute('style', st);
			} else {
				el.removeAttribute('style');
			}
		});
		Array.prototype.slice.call(body.querySelectorAll('span')).forEach(function (s) {
			if (!s.attributes.length) {
				dom.unwrap(s);
			}
		});
		return body.innerHTML.replace(/\s*\n\s*/g, ' ').trim();
	}

	/** Texto puro → HTML (linha em branco separa parágrafos; quebra simples vira <br>) */
	function textToHtml(text) {
		var esc = DText.utils.escapeHtml;
		var t = String(text || '').replace(/\r\n?/g, '\n');
		var paras = t.split(/\n{2,}/);
		if (paras.length === 1 && t.indexOf('\n') === -1) {
			return esc(t);
		}
		return paras.filter(function (p) {
			return p.trim() !== '';
		}).map(function (p) {
			return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
		}).join('');
	}

	DText.clean = {
		sanitize: sanitize,
		sanitizeNode: sanitizeNode,
		safeUrl: safeUrl,
		safeStyle: safeStyle,
		parse: parse,
		word: word,
		isWord: isWord,
		textToHtml: textToHtml
	};

	DText.plugins.add('cleanhtml', function (editor) {
		var o = function () {
			return DText.utils.extend({}, DText.defaults.cleanHTML, editor.o.cleanHTML || {});
		};
		// todo valor que entra no editor é sanitizado
		editor.events.on('beforeSetValue.dtclean', function (data) {
			var opt = o();
			if (opt.sanitize !== false) {
				data.value = sanitize(data.value, { allowTags: opt.allowTags, denyTags: opt.denyTags });
			}
		});
		// e o que sai também (defesa extra)
		editor.events.on('beforeGetValue.dtclean', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('script,style,object,embed,base,meta,link,form'), dom.remove);
			Array.prototype.forEach.call(clone.querySelectorAll('*'), function (el) {
				Array.prototype.slice.call(el.attributes).forEach(function (a) {
					if (/^on/i.test(a.name) || ((a.name === 'href' || a.name === 'src') && safeUrl(a.value, el.nodeName.toLowerCase()) === null)) {
						el.removeAttribute(a.name);
					}
				});
			});
		});
		return function () {
			editor.events.off('.dtclean');
		};
	});
})(window.DText);;

/* ---- plugins/paste.js ---- */
/**
 * Plugin "paste": colar no editor (fase 6).
 *
 *   Ctrl+V        → HTML de páginas web: pergunta "Manter formatação / Limpar formatação / Só texto" (opção pasteMode)
 *                   HTML do Word: limpo automaticamente (classes Mso, listas viram <ul>/<ol>, fontes padrão removidas)
 *                   conteúdo copiado do próprio editor: entra direto (sanitizado)
 *   Ctrl+Shift+V  → sempre texto puro
 *   Imagem colada (print de tela): recusada com aviso (use "Inserir imagem", que envia ao servidor do CMS)
 *
 * Tudo passa por DText.clean.sanitize (sem scripts, eventos on*, javascript:). A inserção não cria blocos dentro de blocos
 * (DText.helpers.insertFragment) e entra no histórico como um passo só (comando inserthtml).
 *
 *   editor.execCommand('inserthtml', '<p>Olá</p>');   // insere HTML sanitizado no cursor
 *   editor.execCommand('paste');                      // botão Colar (pede permissão de área de transferência ao navegador)
 *   editor.execCommand('copy') / ('cut')
 *
 * Opções: pasteMode: 'ask' | 'keep' | 'clean' | 'text'   (padrão 'ask')
 *         pasteWordMode: 'clean' (padrão: limpeza do Word mantendo negrito, listas, tabelas…) | 'ask' | 'text'
 *         pasteImages: false (imagem colada é recusada)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var C = function () {
		return DText.clean;
	};
	var H = function () {
		return DText.helpers;
	};

	DText.config.define({
		pasteMode: 'ask',
		pasteWordMode: 'clean',
		pasteImages: false
	});

	/** Converte conforme o modo */
	function convert(html, text, mode) {
		if (mode === 'text' || !html) {
			return C().textToHtml(text || (html ? C().parse(html).textContent : ''));
		}
		if (mode === 'clean') {
			var body = C().parse(html);
			C().sanitizeNode(body, { mode: 'clean' });
			// <div> de páginas web viram parágrafos; <br> soltos no fim saem
			Array.prototype.slice.call(body.querySelectorAll('div')).forEach(function (d) {
				if (d.querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,figure,pre')) {
					dom.unwrap(d);
				} else {
					var p = body.ownerDocument.createElement('p');
					while (d.firstChild) {
						p.appendChild(d.firstChild);
					}
					d.parentNode.replaceChild(p, d);
				}
			});
			return body.innerHTML;
		}
		return C().sanitize(html);
	}

	/** Só o trecho copiado (navegadores mandam <html><body><!--StartFragment-->…) */
	function fragmentOf(html) {
		var a = html.indexOf('<!--StartFragment-->');
		var b = html.indexOf('<!--EndFragment-->');
		if (a !== -1 && b > a) {
			return html.slice(a + 20, b);
		}
		var m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html);
		return m ? m[1] : html;
	}

	DText.plugins.add('paste', function (editor) {
		var forceText = false;
		var remember = null; // escolha "lembrar nesta sessão"

		editor.registerCommand('inserthtml', {
			exec: function (cmd, html) {
				var safe = C().sanitize(html);
				var frag = editor.doc.createRange().createContextualFragment(safe);
				return H().insertFragment(editor, frag);
			}
		});

		function insert(html) {
			if (!html || !html.replace(/<br\s*\/?>/gi, '').trim()) {
				return;
			}
			editor.execCommand('inserthtml', html);
		}

		function ask(html, text, saved) {
			var choose = function (mode) {
				return function (d) {
					if (d.el && d.el.querySelector('.dt-paste-remember input:checked')) {
						remember = mode;
					}
					setTimeout(function () {
						editor.s.select(saved);
						insert(convert(html, text, mode));
					}, 0);
				};
			};
			var box = editor.doc.createElement('div');
			box.className = 'dt-paste-ask';
			box.innerHTML = '<p>' + editor.i18n('The pasted content has formatting. What do you want to do?') + '</p>' +
				'<ul><li><b>' + editor.i18n('Keep formatting') + '</b> — ' + editor.i18n('colors, sizes and styles of the source') + '</li>' +
				'<li><b>' + editor.i18n('Clean formatting') + '</b> — ' + editor.i18n('keeps bold, italic, links, lists, headings and tables') + '</li>' +
				'<li><b>' + editor.i18n('Text only') + '</b> — ' + editor.i18n('no formatting at all') + '</li></ul>' +
				'<label class="dt-paste-remember"><input type="checkbox"> ' + editor.i18n('Remember my choice while editing') + '</label>';
			editor.dialog({
				title: 'Paste',
				content: box,
				width: 460,
				className: 'dt-paste-dialog',
				buttons: [
					{ text: 'Text only', action: choose('text') },
					{ text: 'Keep formatting', action: choose('keep') },
					{ text: 'Clean formatting', variant: 'primary', action: choose('clean') }
				]
			});
		}

		editor.events.on('keydown.dtpaste', function (e) {
			if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'v') {
				forceText = true;
				setTimeout(function () {
					forceText = false;
				}, 1000);
			}
		});

		editor.events.on('paste.dtpaste', function (e) {
			var cd = e.clipboardData;
			if (!cd || editor.isReadOnly) {
				return;
			}
			// colar dentro de campos de widgets (legenda de imagem etc.) segue o padrão do navegador
			var html = cd.getData('text/html') || '';
			var text = cd.getData('text/plain') || '';
			var files = Array.prototype.filter.call(cd.files || [], function (f) {
				return /^image\//.test(f.type);
			});
			if (!html && !text && files.length) {
				// print de tela colado: envia pelo uploader do DText, se configurado
				if (DText.upload && DText.upload.canUpload(editor)) {
					DText.upload.insertFiles(editor, files);
					return false;
				}
				if (!editor.o.pasteImages) {
					editor.message && editor.message.warning(editor.i18n('To add an image use the "Insert image" button'));
				}
				return false;
			}
			if (!html && !text) {
				return;
			}
			var saved = editor.s.range.cloneRange();
			var mode;
			if (forceText || !html) {
				mode = 'text';
				forceText = false;
			} else {
				html = fragmentOf(html);
				if (C().isWord(html)) {
					var wm = editor.o.pasteWordMode;
					html = C().word(html);
					mode = wm === 'text' ? 'text' : wm === 'ask' ? (remember || 'ask') : 'keep';
				} else if (/class="?[^"]*\bdt-/.test(html) || /data-dt-/.test(html)) {
					mode = 'keep'; // copiado do próprio editor
				} else {
					mode = editor.o.pasteMode === 'ask' ? (remember || 'ask') : editor.o.pasteMode;
				}
			}
			if (mode === 'ask') {
				// sem formatação de verdade? não precisa perguntar
				if (convert(html, text, 'keep').replace(/\s+/g, ' ') === convert(html, text, 'clean').replace(/\s+/g, ' ')) {
					mode = 'keep';
				}
			}
			if (mode === 'ask') {
				ask(html, text, saved);
			} else {
				insert(convert(html, text, mode));
			}
			return false;
		});

		// imagens arrastadas de fora (arquivos) também não entram como data:
		editor.events.on('drop.dtpaste', function (e) {
			var dt = e.dataTransfer;
			if (dt && dt.files && dt.files.length && DText.upload && DText.upload.canUpload(editor)) {
				// fotos arrastadas do computador: envia e insere onde foram soltas
				var at = editor.doc.caretRangeFromPoint ? editor.doc.caretRangeFromPoint(e.clientX, e.clientY) : null;
				DText.upload.insertFiles(editor, dt.files, at);
				return false;
			}
			if (dt && dt.files && dt.files.length && !editor.o.pasteImages) {
				editor.message && editor.message.warning(editor.i18n('To add an image use the "Insert image" button'));
				return false;
			}
			var html = dt && dt.getData('text/html');
			if (html && !(/class="?[^"]*\bdt-/.test(html))) {
				// HTML arrastado de outra página: entra limpo
				var r = editor.doc.caretRangeFromPoint ? editor.doc.caretRangeFromPoint(e.clientX, e.clientY) : null;
				if (r) {
					editor.s.select(r);
				}
				insert(convert(fragmentOf(html), dt.getData('text/plain'), 'clean'));
				return false;
			}
		});

		/* Botões copiar / recortar / colar */
		editor.registerCommand('copy', {
			exec: function () {
				editor.doc.execCommand('copy');
			}
		});
		editor.registerCommand('cut', {
			exec: function () {
				editor.doc.execCommand('cut');
			}
		});
		editor.registerCommand('paste', {
			exec: function () {
				var saved = editor.s.range.cloneRange();
				var nav = editor.win.navigator;
				var fail = function () {
					editor.message && editor.message.info(editor.i18n('Your browser blocked the button. Use Ctrl+V (or Ctrl+Shift+V for plain text)'), 5000);
				};
				if (!nav.clipboard) {
					fail();
					return;
				}
				var done = function (html, text) {
					editor.s.select(saved);
					var mode = html ? (C().isWord(html) ? 'keep' : (editor.o.pasteMode === 'ask' ? (remember || 'ask') : editor.o.pasteMode)) : 'text';
					if (html && C().isWord(html)) {
						html = C().word(html);
					}
					if (mode === 'ask') {
						ask(fragmentOf(html), text, saved);
					} else {
						insert(convert(html ? fragmentOf(html) : '', text, mode));
					}
				};
				if (nav.clipboard.read) {
					nav.clipboard.read().then(function (items) {
						var item = items[0];
						if (!item) {
							return done('', '');
						}
						var get = function (t) {
							return item.types.indexOf(t) !== -1 ? item.getType(t).then(function (b) {
								return b.text();
							}) : Promise.resolve('');
						};
						return Promise.all([get('text/html'), get('text/plain')]).then(function (v) {
							done(v[0], v[1]);
						});
					}).catch(fail);
				} else {
					nav.clipboard.readText().then(function (t) {
						done('', t);
					}).catch(fail);
				}
			}
		});

		return function () {
			editor.events.off('.dtpaste');
		};
	});

	DText.config.control('cut', { command: 'cut', icon: 'cut', tooltip: 'Cut (Ctrl+X)' });
	DText.config.control('copy', { command: 'copy', icon: 'copy', tooltip: 'Copy (Ctrl+C)' });
	DText.config.control('paste', { command: 'paste', icon: 'paste', tooltip: 'Paste (Ctrl+V; Ctrl+Shift+V = plain text)' });
})(window.DText);;

/* ---- plugins/keyboard.js ---- */
/**
 * Plugin "keyboard": teclado e normalização do conteúdo (fase 5).
 *
 * Enter
 *   - parágrafo/título: divide o bloco; no fim de um título o bloco novo é um parágrafo; no início, entra um parágrafo acima
 *   - item de lista: novo item; em item vazio sai da lista (sobe um nível ou vira parágrafo)
 *   - parágrafo vazio no fim de caixa de destaque, citação ou recolher/expandir: sai do bloco
 *   - legenda de imagem: vai para o parágrafo depois da figura
 *   - <pre> e células de tabela: quebra de linha
 *   - Shift+Enter: quebra de linha (<br>) em qualquer lugar
 * Backspace / Delete
 *   - no início de um item de lista: sobe um nível (no 1º nível vira parágrafo)
 *   - junto de imagem, galeria, vídeo, arquivo ou linha horizontal: remove o bloco inteiro (Ctrl+Z desfaz)
 *   - não junta parágrafos com tabelas
 * Tab / Shift+Tab em lista: muda o nível (em tabela: anda entre células, plugin table)
 * Normalização: texto solto vira <p>, <div> sem atributos vira <p>, blocos vazios ganham <br>, editor nunca fica sem parágrafo
 * Placeholder: texto de ajuda com o editor vazio (opção placeholder; '' desativa)
 *
 *   editor.execCommand('enter')          // o mesmo que a tecla Enter
 *   editor.execCommand('normalize')
 *
 * Comportamentos pesquisados na internet (editores de texto e de notícias), organizados por Danilo Tomaz.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = function () {
		return DText.helpers;
	};
	var L = function () {
		return DText.lists;
	};

	DText.config.define({
		placeholder: 'Type something'
	});

	var EXIT_PARENTS = function (el) {
		return el && el.classList && (el.classList.contains('dt-callout') || el.classList.contains('dt-collapse-body')) ||
			dom.isTag(el, 'blockquote') && !el.classList.contains('dt-pullquote');
	};

	function isWidget(el) {
		return !!el && el.nodeType === 1 && (el.getAttribute('contenteditable') === 'false' || dom.isTag(el, ['hr', 'figure']) ||
			/\bdt-(gallery|video|file|image)\b/.test(el.className || ''));
	}

	/** Texto/elementos visíveis entre dois pontos? */
	function hasContent(range) {
		var frag = range.cloneContents();
		if (frag.querySelector && frag.querySelector('img,iframe,input:not(.dt-todo-check),hr,table')) {
			return true;
		}
		return frag.textContent.replace(dom.INVISIBLE_SPACE_REG, '') !== '';
	}

	function atStart(editor, block) {
		var r = editor.s.range;
		var t = editor.doc.createRange();
		t.setStart(block, 0);
		t.setEnd(r.startContainer, r.startOffset);
		return !hasContent(t);
	}

	function atEnd(editor, block) {
		var r = editor.s.range;
		var t = editor.doc.createRange();
		t.setStart(r.endContainer, r.endOffset);
		t.setEnd(block, block.childNodes.length);
		return !hasContent(t);
	}

	function isEmptyBlock(el) {
		var t = el.ownerDocument.createRange();
		t.selectNodeContents(el);
		return !hasContent(t);
	}

	function insideLocked(editor, node) {
		return !!dom.closest(node, function (el) {
			return el.nodeType === 1 && el.getAttribute('contenteditable') === 'false';
		}, editor.area);
	}

	/** Quebra de linha (<br>) no cursor; no fim do bloco precisa de um <br> extra para a linha nova aparecer */
	function lineBreak(editor, block) {
		var s = editor.s;
		var end = atEnd(editor, block);
		var br = editor.doc.createElement('br');
		s.insertNode(br, false);
		if (end && (!br.nextSibling || (br.nextSibling.nodeType === 3 && !br.nextSibling.nodeValue))) {
			dom.after(br, editor.doc.createElement('br'));
		}
		s.setCursorAfter(br);
		return true;
	}

	function enter(editor, shift) {
		var s = editor.s;
		var doc = editor.doc;
		if (!s.isInsideEditor()) {
			return false;
		}
		if (!s.isCollapsed()) {
			doc.execCommand('delete');
		}
		var node = s.current();
		if (!node || insideLocked(editor, node)) {
			return true; // não divide widgets
		}
		var pre = dom.closest(node, 'pre', editor.area);
		if (pre) {
			s.insertText('\n');
			if (atEnd(editor, pre) && !/\n$/.test(pre.textContent.slice(0, -1))) {
				var tn = doc.createTextNode('\n');
				pre.appendChild(tn);
			}
			return true;
		}
		var block = s.getSelectedBlocks(true)[0];
		if (!block || block === editor.area || H().isContainer(block, editor)) {
			return false; // deixa o navegador
		}
		if (shift) {
			return lineBreak(editor, block);
		}
		if (dom.isTag(block, ['td', 'th'])) {
			return lineBreak(editor, block);
		}
		if (dom.isTag(block, 'summary')) {
			return false; // plugin collapse
		}

		// legenda: vai para depois da figura
		if (dom.isTag(block, 'figcaption')) {
			var fig = dom.closest(block, 'figure', editor.area) || block.parentNode;
			var after = fig.nextElementSibling;
			if (!after || !dom.isTag(after, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])) {
				after = H().emptyBlock(editor);
				dom.after(fig, after);
			}
			s.setCursorIn(after, true);
			return true;
		}

		// listas
		var li = L() ? L().closestItem(editor, node) : null;
		if (li) {
			if (isEmptyBlock(li) && !li.querySelector('ul,ol')) {
				editor.execCommand('outdent');
				return true;
			}
			var nextLi = H().splitBlock(editor, li, s.range);
			nextLi.removeAttribute('data-checked');
			if (nextLi.style) {
				nextLi.style.textDecoration = '';
				nextLi.style.color = '';
				if (!nextLi.getAttribute('style')) {
					nextLi.removeAttribute('style');
				}
			}
			s.setCursorIn(nextLi, true);
			return true;
		}

		// parágrafo vazio no fim de caixa/citação/recolher: sai do bloco
		var parent = block.parentNode;
		if (isEmptyBlock(block) && !block.nextElementSibling && block.previousElementSibling && EXIT_PARENTS(parent)) {
			var outer = dom.isTag(parent.parentNode, 'details') ? parent.parentNode : parent;
			dom.after(outer, block);
			s.setCursorIn(block, true);
			return true;
		}

		var heading = /^H[1-6]$/.test(block.nodeName);
		var startH = heading && atStart(editor, block) && !isEmptyBlock(block);
		var next = H().splitBlock(editor, block, s.range);
		var tag = H().defaultBlock(editor);
		if (heading) {
			if (startH) {
				// Enter no início do título: parágrafo vazio acima
				var p = H().emptyBlock(editor);
				block.parentNode.replaceChild(p, block);
				s.setCursorIn(next, true);
				return true;
			}
			if (isEmptyBlock(next)) {
				var np = dom.create(tag, null, doc.createElement('br'), doc);
				next.parentNode.replaceChild(np, next);
				next = np;
			}
		}
		s.setCursorIn(next, true);
		if (next.scrollIntoView) {
			try {
				next.scrollIntoView({ block: 'nearest' });
			} catch (e) {
				// navegadores antigos
			}
		}
		return true;
	}

	/** Backspace (back=true) / Delete; devolve true se tratou */
	function erase(editor, back) {
		var s = editor.s;
		if (!s.isInsideEditor() || !s.isCollapsed()) {
			return false;
		}
		var node = s.current();
		var block = s.currentBlock();
		if (!block || block === editor.area) {
			return false;
		}
		var li = L() ? L().closestItem(editor, node) : null;
		if (back && li && atStart(editor, li) && dom.closestBlock(node, editor.area) === li) {
			editor.execCommand('outdent');
			return true;
		}
		var top = H().topBlockOf(editor, block) || block;
		if (back ? !atStart(editor, block) : !atEnd(editor, block)) {
			return false;
		}
		// só no 1º/último bloco do topo
		if (top !== block) {
			var edge = back ? top.firstElementChild : top.lastElementChild;
			while (edge && edge !== block && dom.isBlock(edge) && !dom.isTag(edge, ['ul', 'ol', 'table'])) {
				if (edge.contains(block)) {
					edge = back ? edge.firstElementChild : edge.lastElementChild;
				} else {
					break;
				}
			}
			if (edge !== block && !(dom.isTag(top, ['ul', 'ol']))) {
				return false;
			}
		}
		var sib = back ? top.previousElementSibling : top.nextElementSibling;
		if (!sib) {
			return false;
		}
		if (isWidget(sib)) {
			dom.remove(sib);
			if (isEmptyBlock(block) && !back && block.nextElementSibling) {
				// nada
			}
			return true;
		}
		if (dom.isTag(sib, 'table')) {
			// não puxa o parágrafo para dentro da tabela; parágrafo vazio some e o cursor vai para a célula
			if (isEmptyBlock(block) && top === block) {
				var cell = back ? sib.querySelector('tr:last-child > :last-child') || sib : sib.querySelector('td,th') || sib;
				dom.remove(block);
				s.setCursorIn(cell, !back);
			}
			return true;
		}
		return false;
	}

	/** Normaliza o 1º nível da área (e de colunas/caixas): texto solto → <p>, <div> nu → <p>, vazios com <br> */
	function needsNormalize(editor) {
		var area = editor.area;
		if (!area.firstChild) {
			return true;
		}
		for (var n = area.firstChild; n; n = n.nextSibling) {
			if (n.nodeType === 3 ? /\S/.test(n.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '')) : n.nodeType === 1 && !n.hasAttribute('data-dt-temp') &&
				(!dom.isBlock(n) && !isWidget(n) && !dom.isTag(n, 'details') || (dom.isTag(n, 'div') && !n.attributes.length) || (dom.isTag(n, 'p') && !n.firstChild))) {
				return true;
			}
		}
		return false;
	}

	function normalize(editor) {
		var area = editor.area;
		var doc = editor.doc;
		var tag = H().defaultBlock(editor);
		var run = function () {
			var group = null;
			Array.prototype.slice.call(area.childNodes).forEach(function (n) {
				var inline = n.nodeType === 3 || (n.nodeType === 1 && !dom.isBlock(n) && !isWidget(n) && !dom.isTag(n, 'details') && !n.hasAttribute('data-dt-temp'));
				if (n.nodeType === 1 && n.hasAttribute('data-dt-temp')) {
					if (group) {
						group.appendChild(n); // marcador de seleção fica no lugar
					}
					return;
				}
				if (n.nodeType === 8) {
					return;
				}
				if (inline) {
					if (n.nodeType === 3 && !/\S/.test(n.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '')) && !group) {
						area.removeChild(n);
						return;
					}
					if (dom.isTag(n, 'br') && !group) {
						area.removeChild(n);
						return;
					}
					if (!group) {
						group = doc.createElement(tag);
						area.insertBefore(group, n);
					}
					group.appendChild(n);
					return;
				}
				group = null;
				if (dom.isTag(n, 'div') && !n.attributes.length && !n.querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,figure,pre')) {
					var p = doc.createElement(tag);
					while (n.firstChild) {
						p.appendChild(n.firstChild);
					}
					area.replaceChild(p, n);
					n = p;
				}
				if (dom.isTag(n, ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']) && !n.firstChild) {
					n.appendChild(doc.createElement('br'));
				}
			});
			if (!area.querySelector('*:not([data-dt-temp])') && !/\S/.test(area.textContent)) {
				area.innerHTML = '';
				area.appendChild(H().emptyBlock(editor));
			}
		};
		if (editor.s.isInsideEditor()) {
			editor.s.preserve(run);
		} else {
			run();
		}
	}

	/* ------------------------------------------------------------------ */
	/* Placeholder                                                         */
	/* ------------------------------------------------------------------ */

	function isEmptyArea(area) {
		return !area.querySelector('img,iframe,table,hr,ul,ol,figure,blockquote,input,.dt-gallery,.dt-file,.dt-video,details') &&
			!area.textContent.replace(dom.INVISIBLE_SPACE_REG, '').trim() && area.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,pre').length <= 1;
	}

	DText.plugins.add('keyboard', function (editor) {
		editor.registerCommand('enter', {
			exec: function (cmd, shift) {
				return enter(editor, shift === true || shift === 'shift');
			}
		});
		editor.registerCommand('normalize', {
			exec: function () {
				normalize(editor);
			}
		});

		editor.events.on('keydown.dtkeyboard', function (e) {
			if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.altKey || e.metaKey || editor.isReadOnly) {
				return;
			}
			if (e.key === 'Enter') {
				if (editor.execCommand('enter', e.shiftKey) !== false) {
					return false;
				}
				return;
			}
			if (e.key === 'Backspace' || e.key === 'Delete') {
				if (erase(editor, e.key === 'Backspace')) {
					editor.execCommand('normalize'); // passo próprio no histórico
					return false;
				}
				// união de blocos feita pelo navegador: o que foi digitado antes vira um passo separado no histórico
				var b = editor.s.isCollapsed() && editor.s.currentBlock();
				if (b && b !== editor.area && editor.history && (e.key === 'Backspace' ? atStart(editor, b) : atEnd(editor, b))) {
					editor.history.snapshot();
				}
				return;
			}
			if (e.key === 'Tab') {
				var node = editor.s.current();
				var li = node && L() ? L().closestItem(editor, node) : null;
				if (li && !dom.closest(node, ['td', 'th'], editor.area)) {
					editor.execCommand(e.shiftKey ? 'outdent' : 'indent');
					return false;
				}
			}
		});

		// Chrome às vezes cria <div> ou texto solto (ex.: apagar tudo e digitar)
		var lazy = DText.utils.debounce(function () {
			if (needsNormalize(editor)) {
				normalize(editor);
			}
		}, 250);
		editor.events.on('input.dtkeyboard', function () {
			if (!editor.area.firstElementChild || needsNormalize(editor)) {
				// editor ficou vazio: corrige já, para o próximo caractere entrar num <p>
				if (!editor.area.firstElementChild) {
					normalize(editor);
				} else {
					lazy();
				}
			}
			updatePlaceholder();
		});
		editor.events.on('afterSetValue.dtkeyboard', function () {
			if (needsNormalize(editor)) {
				normalize(editor);
			}
			updatePlaceholder();
		});

		/* Placeholder */
		var ph = null;
		function updatePlaceholder() {
			var text = editor.o.placeholder;
			if (!text) {
				if (ph) {
					ph.style.display = 'none';
				}
				return;
			}
			if (!ph) {
				ph = dom.create('div', { class: 'dt-placeholder', 'aria-hidden': 'true' }, null, editor.doc);
				editor.workplace.appendChild(ph);
			}
			ph.textContent = editor.i18n(text);
			var show = isEmptyArea(editor.area);
			ph.style.display = show ? '' : 'none';
			if (!show) {
				return;
			}
			var first = editor.area.firstElementChild || editor.area;
			var wr = editor.workplace.getBoundingClientRect();
			var fr = first.getBoundingClientRect();
			var cs = editor.win.getComputedStyle(first);
			ph.style.top = (fr.top - wr.top + editor.workplace.scrollTop + (parseFloat(cs.paddingTop) || 0)) + 'px';
			ph.style.left = (fr.left - wr.left + (parseFloat(cs.paddingLeft) || 0)) + 'px';
			ph.style.right = '16px';
			ph.style.font = cs.font;
			ph.style.lineHeight = cs.lineHeight;
			ph.style.textAlign = cs.textAlign;
		}
		editor.events.on('change.dtkeyboard focus.dtkeyboard blur.dtkeyboard afterCommand.dtkeyboard resize.dtkeyboard', function () {
			updatePlaceholder();
		});
		editor.placeholder = { update: updatePlaceholder };

		if (needsNormalize(editor)) {
			normalize(editor);
		}
		setTimeout(updatePlaceholder, 0);

		return function () {
			editor.events.off('.dtkeyboard');
			lazy.cancel();
			if (ph && ph.parentNode) {
				ph.parentNode.removeChild(ph);
			}
		};
	});

	DText.keyboard = { enter: enter, normalize: normalize, needsNormalize: needsNormalize };
})(window.DText);;

/* ---- plugins/source.js ---- */
/**
 * Plugin "source": modo código-fonte (fase 10).
 *
 *   editor.execCommand('source');        // alterna entre texto formatado e HTML
 *   editor.setMode('source' | 'wysiwyg'); editor.mode
 *   DText.source.format(html)            // HTML com um bloco por linha e recuo
 *
 * - O HTML aparece formatado (um bloco por linha, recuo de 2 espaços), com números de linha.
 * - Tab insere recuo; Shift+Tab remove; Ctrl+Shift+U (ou o botão) volta ao texto formatado.
 * - Enquanto edita o código, editor.value e o <textarea> do formulário já refletem o HTML digitado (sanitizado):
 *   salvar a notícia no modo código-fonte funciona.
 * - Ao voltar, o HTML passa pela limpeza anti-XSS (plugin cleanhtml); se algo for removido, aparece um aviso.
 *   A troca entra no histórico: Ctrl+Z desfaz a edição feita no código.
 * - Na barra, só ficam ativos os botões de allowCommandsInSource (código-fonte, tela cheia, visualizar, imprimir).
 *
 * Idealizado por Danilo Tomaz. Licença MIT.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		allowCommandsInSource: ['source', 'fullsize', 'preview', 'print'],
		sourceIndent: '  '
	});

	var INLINE_KEEP = /^(A|ABBR|B|BR|CITE|CODE|DEL|EM|FONT|I|IMG|INPUT|INS|KBD|MARK|Q|S|SAMP|SMALL|SPAN|STRIKE|STRONG|SUB|SUP|TIME|U|VAR|WBR|IFRAME)$/;
	var VOID = /^(AREA|BASE|BR|COL|EMBED|HR|IMG|INPUT|LINK|META|SOURCE|TRACK|WBR)$/;

	function escText(t) {
		return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');
	}

	function openTag(el) {
		var s = '<' + el.nodeName.toLowerCase();
		Array.prototype.forEach.call(el.attributes, function (a) {
			s += ' ' + a.name + (a.value === '' && /^(hidden|checked|disabled|open|allowfullscreen|reversed)$/.test(a.name) ? '' :
				'="' + a.value.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '"');
		});
		return s + '>';
	}

	/** Um bloco tem só conteúdo inline? (fica numa linha só) */
	function inlineOnly(el) {
		for (var n = el.firstChild; n; n = n.nextSibling) {
			if (n.nodeType === 1 && !INLINE_KEEP.test(n.nodeName)) {
				return false;
			}
		}
		return true;
	}

	/** Formata o HTML: blocos em linhas próprias com recuo; conteúdo inline fica junto */
	function format(html, indent) {
		indent = indent === undefined ? '  ' : indent;
		var root = DText.clean ? DText.clean.parse(html) : (function () {
			var d = document.implementation.createHTMLDocument('');
			d.body.innerHTML = html;
			return d.body;
		})();
		var out = [];
		var inlineHtml = function (node) {
			if (node.nodeType === 3) {
				return escText(node.nodeValue);
			}
			if (node.nodeType === 8) {
				return '<!--' + node.nodeValue + '-->';
			}
			if (node.nodeType !== 1) {
				return '';
			}
			if (VOID.test(node.nodeName)) {
				return openTag(node);
			}
			if (/^(PRE|TEXTAREA)$/.test(node.nodeName)) {
				return node.outerHTML;
			}
			var s = openTag(node);
			for (var c = node.firstChild; c; c = c.nextSibling) {
				s += inlineHtml(c);
			}
			return s + '</' + node.nodeName.toLowerCase() + '>';
		};
		var walk = function (parent, depth) {
			var pad = new Array(depth + 1).join(indent);
			var line = '';
			var flush = function () {
				if (line.trim()) {
					out.push(pad + line.trim());
				}
				line = '';
			};
			for (var n = parent.firstChild; n; n = n.nextSibling) {
				if (n.nodeType === 1 && !INLINE_KEEP.test(n.nodeName)) {
					flush();
					var tag = n.nodeName.toLowerCase();
					if (VOID.test(n.nodeName)) {
						out.push(pad + openTag(n));
					} else if (n.nodeName === 'PRE' || inlineOnly(n)) {
						out.push(pad + inlineHtml(n));
					} else {
						out.push(pad + openTag(n));
						walk(n, depth + 1);
						out.push(pad + '</' + tag + '>');
					}
				} else {
					line += n.nodeType === 3 ? escText(n.nodeValue).replace(/\s*\n\s*/g, ' ') : inlineHtml(n);
				}
			}
			flush();
		};
		walk(root, 0);
		return out.join('\n');
	}

	/** Desfaz a formatação: tira as quebras de linha e o recuo entre blocos (dentro de <pre> fica tudo) */
	function tidy(html) {
		var root = DText.clean ? DText.clean.parse(html) : null;
		if (!root) {
			return html;
		}
		var isBlockish = function (n) {
			return n && n.nodeType === 1 && !INLINE_KEEP.test(n.nodeName);
		};
		var walk = function (el) {
			Array.prototype.slice.call(el.childNodes).forEach(function (n) {
				if (n.nodeType === 3) {
					if (!/[\r\n]/.test(n.nodeValue)) {
						return;
					}
					if (!/\S/.test(n.nodeValue) && (isBlockish(n.previousSibling) || isBlockish(n.nextSibling) || !n.previousSibling || !n.nextSibling)) {
						el.removeChild(n);
						return;
					}
					var v = n.nodeValue.replace(/\s*[\r\n]\s*/g, ' ');
					if (!n.previousSibling || isBlockish(n.previousSibling)) {
						v = v.replace(/^ /, '');
					}
					if (!n.nextSibling || isBlockish(n.nextSibling)) {
						v = v.replace(/ $/, '');
					}
					n.nodeValue = v;
				} else if (n.nodeType === 1 && !/^(PRE|TEXTAREA)$/.test(n.nodeName)) {
					walk(n);
				}
			});
		};
		walk(root);
		return root.innerHTML;
	}

	DText.plugins.add('source', function (editor) {
		var doc = editor.doc;
		var wrap = null;
		var ta = null;
		var gutter = null;
		var reading = false; // lendo o valor da área (ignora o textarea)

		editor.mode = 'wysiwyg';

		function sanitize(html) {
			html = tidy(html);
			return DText.clean ? DText.clean.sanitize(html) : html;
		}

		function build() {
			wrap = dom.create('div', { class: 'dt-source' }, null, doc);
			gutter = dom.create('div', { class: 'dt-source-gutter', 'aria-hidden': 'true' }, null, doc);
			ta = dom.create('textarea', {
				class: 'dt-source-input',
				spellcheck: 'false',
				wrap: 'off',
				autocomplete: 'off',
				autocapitalize: 'off',
				'aria-label': editor.i18n('HTML source code')
			}, null, doc);
			wrap.appendChild(gutter);
			wrap.appendChild(ta);
			editor.workplace.appendChild(wrap);

			var sync = DText.utils.debounce(function () {
				editor.synchronize();
			}, 300);
			ta.addEventListener('input', function () {
				numbers();
				sync();
			});
			ta.addEventListener('scroll', function () {
				gutter.scrollTop = ta.scrollTop;
			});
			ta.addEventListener('keydown', function (e) {
				if (e.key === 'Tab') {
					e.preventDefault();
					indentLines(e.shiftKey);
				} else if (e.key === 'Escape' && !editor.isFullSize) {
					// nada: Esc no código não sai do modo (evita perder o foco sem querer)
				} else if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'u') {
					e.preventDefault();
					editor.execCommand('source');
				}
			});
			// botões que usam a seleção do editor não funcionam aqui (a barra já os desativa)
			editor._sourceSync = sync;
		}

		function numbers() {
			var n = ta.value.split('\n').length;
			if (gutter.childNodes.length === n) {
				return;
			}
			var s = '';
			for (var i = 1; i <= n; i++) {
				s += i + '\n';
			}
			gutter.textContent = s;
		}

		/** Tab/Shift+Tab: recua as linhas selecionadas */
		function indentLines(back) {
			var ind = editor.o.sourceIndent || '  ';
			var v = ta.value;
			var a = ta.selectionStart;
			var b = ta.selectionEnd;
			if (a === b && !back) {
				ta.setRangeText(ind, a, b, 'end');
			} else {
				var ls = v.lastIndexOf('\n', a - 1) + 1;
				var block = v.slice(ls, b);
				var changed = block.split('\n').map(function (l) {
					return back ? l.replace(new RegExp('^( {1,' + ind.length + '}|\\t)'), '') : ind + l;
				}).join('\n');
				ta.setRangeText(changed, ls, b, 'select');
			}
			ta.dispatchEvent(new editor.win.Event('input'));
		}

		function setMode(mode) {
			mode = mode === 'source' ? 'source' : 'wysiwyg';
			if (mode === editor.mode) {
				return;
			}
			if (mode === 'source') {
				if (!wrap) {
					build();
				}
				var h = Math.max(editor.area.offsetHeight, 200);
				reading = true;
				ta.value = format(editor.value, editor.o.sourceIndent);
				reading = false;
				wrap.style.minHeight = h + 'px';
				editor.mode = 'source';
				editor.container.classList.add('dt-mode-source');
				numbers();
				ta.scrollTop = 0;
				gutter.scrollTop = 0;
				ta.focus();
				ta.setSelectionRange(0, 0);
			} else {
				editor._sourceSync && editor._sourceSync.cancel();
				var raw = ta.value;
				var clean = sanitize(raw);
				var unsafe = /<\s*(script|object|embed|form|svg|style|base|meta|link|iframe(?![^>]*youtube))\b|\son[a-z]+\s*=|(javascript|vbscript)\s*:/i.test(raw);
				editor.mode = 'wysiwyg';
				editor.container.classList.remove('dt-mode-source');
				// aplica o código (com afterSetValue: galerias, citações etc. voltam a funcionar) sem zerar o histórico
				editor.history && editor.history.snapshot();
				editor._keepHistory = true;
				try {
					editor.value = clean;
				} finally {
					editor._keepHistory = false;
				}
				editor.history && editor.history.snapshot();
				if (unsafe && editor.message) {
					editor.message.warning(editor.i18n('Unsafe code (scripts, events, javascript: links) was removed'), 5000);
				}
				editor.focus();
			}
			var btn = editor.toolbar && editor.toolbar.getButton && editor.toolbar.getButton('source');
			if (btn) {
				btn.setActive(editor.mode === 'source');
			}
			editor.events.fire('changeMode', editor.mode);
			editor.toolbar && editor.toolbar.update && editor.toolbar.update();
		}

		editor.setMode = setMode;

		editor.registerCommand('source', {
			exec: function () {
				setMode(editor.mode === 'source' ? 'wysiwyg' : 'source');
			},
			isActive: function () {
				return editor.mode === 'source';
			}
		});

		// no modo código-fonte o valor vem do que está digitado
		editor.events.on('afterGetValue.dtsource', function (data) {
			if (editor.mode === 'source' && ta && !reading) {
				data.value = sanitize(ta.value);
			}
		});
		// valor trocado por fora (ex.: CMS carregou outra notícia) com o código aberto
		editor.events.on('afterSetValue.dtsource', function () {
			if (editor.mode === 'source' && ta && !editor._keepHistory) {
				reading = true;
				ta.value = format(editor.value, editor.o.sourceIndent);
				reading = false;
				numbers();
			}
		});
		editor.events.on('keydown.dtsource', function (e) {
			if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'u') {
				editor.execCommand('source');
				return false;
			}
		});

		return function () {
			editor.events.off('.dtsource');
			if (wrap) {
				dom.remove(wrap);
			}
		};
	});

	DText.config.control('source', { command: 'source', icon: 'source', tooltip: 'Source code (Ctrl+Shift+U)' });

	DText.source = { format: format, tidy: tidy };
})(window.DText);;

/* ---- plugins/fullsize.js ---- */
/**
 * Plugin "fullsize": tela cheia (fase 10).
 *
 *   editor.execCommand('fullsize');        // alterna
 *   editor.toggleFullSize(true|false);  editor.isFullSize
 *
 * O editor ocupa a janela inteira (a página do CMS não rola por trás), com a barra no topo e o texto centralizado numa
 * coluna confortável de leitura (opção fullsize.maxWidth; '' usa a largura toda). Esc ou Ctrl+Shift+F saem.
 * Funciona junto com o modo código-fonte. Evento: toggleFullSize(ligado).
 */
(function (DText) {
	'use strict';

	DText.config.define({
		fullsize: { maxWidth: '860px' }
	});

	DText.plugins.add('fullsize', function (editor) {
		var doc = editor.doc;
		var scrollY = 0;
		var lockedBody = false;

		editor.isFullSize = false;

		function toggle(on) {
			on = on === undefined ? !editor.isFullSize : !!on;
			if (on === editor.isFullSize) {
				return;
			}
			var o = DText.utils.extend({}, DText.defaults.fullsize, editor.o.fullsize || {});
			editor.isFullSize = on;
			editor.container.classList.toggle('dt-fullsize', on);
			if (on) {
				scrollY = editor.win.pageYOffset;
				editor.container.style.setProperty('--dt-fullsize-width', o.maxWidth || 'none');
				// trava a rolagem da página do CMS (contando quantos editores estão em tela cheia)
				var n = parseInt(doc.documentElement.getAttribute('data-dt-fullsize') || '0', 10) + 1;
				doc.documentElement.setAttribute('data-dt-fullsize', String(n));
				doc.documentElement.classList.add('dt-fullsize-lock');
				lockedBody = true;
			} else {
				if (lockedBody) {
					var m = parseInt(doc.documentElement.getAttribute('data-dt-fullsize') || '1', 10) - 1;
					if (m <= 0) {
						doc.documentElement.removeAttribute('data-dt-fullsize');
						doc.documentElement.classList.remove('dt-fullsize-lock');
					} else {
						doc.documentElement.setAttribute('data-dt-fullsize', String(m));
					}
					lockedBody = false;
				}
				editor.win.scrollTo(0, scrollY);
			}
			var btn = editor.toolbar && editor.toolbar.getButton && editor.toolbar.getButton('fullsize');
			if (btn) {
				btn.setIcon(on ? 'shrink' : 'fullsize');
				btn.setActive(on);
				var tip = editor.i18n(on ? 'Exit full size (Esc)' : 'Full size (Ctrl+Shift+F)');
				btn.button.title = tip;
				btn.button.setAttribute('aria-label', tip);
			}
			editor.events.fire('toggleFullSize', on);
			editor.events.fire('resize');
			editor.toolbar && editor.toolbar.layout && editor.toolbar.layout();
			if (editor.mode !== 'source') {
				editor.focus();
			}
		}

		editor.toggleFullSize = toggle;

		editor.registerCommand('fullsize', {
			exec: function () {
				toggle();
			},
			isActive: function () {
				return editor.isFullSize;
			}
		});

		// Esc/Ctrl+Shift+F em qualquer lugar do editor (área, código-fonte, barra)
		// na janela (depois de document): popups e diálogos tratam o Esc antes e interrompem o evento
		var onKey = function (e) {
			if (e.defaultPrevented) {
				return;
			}
			if (e.key === 'Escape' && editor.isFullSize) {
				e.preventDefault();
				toggle(false);
			} else if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'f' && editor.container.contains(e.target)) {
				e.preventDefault();
				toggle();
			}
		};
		editor.win.addEventListener('keydown', onKey);

		return function () {
			toggle(false);
			editor.win.removeEventListener('keydown', onKey);
		};
	});

	DText.config.control('fullsize', { command: 'fullsize', icon: 'fullsize', tooltip: 'Full size (Ctrl+Shift+F)' });
})(window.DText);;

/* ---- plugins/stat.js ---- */
/**
 * Plugin "stat": barra de status com contadores, caminho do elemento e "sobre" (fase 11).
 *
 *   Esquerda: caminho do cursor (ex.: "corpo › p › strong"); clicar num item seleciona o elemento.
 *   Direita:  "320 palavras · 1.840 caracteres · 2 min de leitura"; com texto selecionado, mostra também a seleção.
 *             Passar o mouse mostra o detalhe (caracteres sem espaços, parágrafos, tamanho do HTML).
 *   "DText" no canto abre o diálogo Sobre.
 *
 *   editor.stat.count()   // {words, chars, charsNoSpaces, paragraphs, readingMinutes, html}
 *   editor.stat.countText(texto)
 *   editor.execCommand('about')
 *
 * Opções: showWordsCounter, showCharsCounter, showReadingTime (true), readingWpm (200 palavras/min),
 *         showXPath (true), showAbout (true).
 * Conta só o texto da notícia: blocos fixos (galeria, vídeo, arquivo, aspa decorativa) não entram.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		showWordsCounter: true,
		showCharsCounter: true,
		showReadingTime: true,
		readingWpm: 200,
		showXPath: true,
		showAbout: true
	});

	var WORD = /[\p{L}\p{N}]/u;
	var BLOCKS = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th,figcaption,summary,div';

	/** Palavras e caracteres de um texto */
	function countText(text) {
		var t = String(text || '').replace(dom.INVISIBLE_SPACE_REG, '').replace(/ /g, ' ');
		var words = t.split(/\s+/).filter(function (w) {
			return WORD.test(w);
		}).length;
		var oneLine = t.replace(/[\r\n]+/g, ' ');
		return {
			words: words,
			chars: oneLine.replace(/\s+/g, ' ').trim().length,
			charsNoSpaces: oneLine.replace(/\s+/g, '').length
		};
	}

	/** Texto "de leitura" de uma árvore: sem widgets; blocos separados por quebra de linha */
	function readableText(root) {
		var clone = root.cloneNode(true);
		Array.prototype.forEach.call(clone.querySelectorAll('[contenteditable="false"],.dt-gallery,.dt-video,.dt-file,.dt-pullquote-mark,[data-dt-temp],script,style'), dom.remove);
		Array.prototype.forEach.call(clone.querySelectorAll(BLOCKS + ',br'), function (b) {
			b.appendChild(clone.ownerDocument.createTextNode('\n'));
		});
		return clone.textContent;
	}

	function fmt(n) {
		return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	}

	DText.plugins.add('stat', function (editor) {
		var doc = editor.doc;
		var o = editor.o;
		var bar = editor.statusbar;
		var pathEl = null;
		var countEl = null;
		var aboutEl = null;
		var last = null;

		function source() {
			// no código-fonte conta o HTML digitado
			if (editor.mode === 'source' && DText.clean) {
				return DText.clean.parse(editor.value);
			}
			return editor.area;
		}

		function count() {
			var root = source();
			var c = countText(readableText(root));
			var paras = Array.prototype.filter.call(root.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li'), function (p) {
				return WORD.test(p.textContent) && !dom.closest(p, function (el) {
					return el.nodeType === 1 && el.getAttribute('contenteditable') === 'false';
				}, root);
			}).length;
			c.paragraphs = paras;
			c.readingMinutes = c.words ? Math.max(1, Math.round(c.words / (o.readingWpm || 200))) : 0;
			c.html = editor.value.length;
			return c;
		}

		function selectionCount() {
			if (editor.mode === 'source' || !editor.s.isInsideEditor() || editor.s.isCollapsed()) {
				return null;
			}
			var frag = editor.s.range.cloneContents();
			var box = doc.createElement('div');
			box.appendChild(frag);
			var c = countText(readableText(box));
			return c.words || c.chars ? c : null;
		}

		function plural(n, one, many) {
			return fmt(n) + ' ' + editor.i18n(n === 1 ? one : many);
		}

		function renderCount() {
			if (!countEl) {
				return;
			}
			var c = count();
			last = c;
			var parts = [];
			var sel = selectionCount();
			if (sel) {
				parts.push('<b>' + editor.i18n('Selection') + ':</b> ' + plural(sel.words, 'word', 'words') + ', ' + plural(sel.chars, 'character', 'characters'));
			}
			// com limite, o próprio limite já mostra o número (não repete)
			var lim = editor.limit && editor.limit.state ? editor.limit.state() : null;
			if (o.showWordsCounter && !(lim && lim.type === 'words')) {
				parts.push(plural(c.words, 'word', 'words'));
			}
			if (o.showCharsCounter && !(lim && lim.type === 'chars')) {
				parts.push('<span class="dt-stat-chars">' + plural(c.chars, 'character', 'characters') + '</span>');
			}
			if (o.showReadingTime && c.words) {
				parts.push(editor.i18n('%d min read', c.readingMinutes));
			}
			countEl.innerHTML = parts.join(' <span class="dt-stat-sep">·</span> ');
			countEl.title = [
				plural(c.words, 'word', 'words'),
				plural(c.chars, 'character', 'characters'),
				editor.i18n('Characters without spaces: %d', fmt(c.charsNoSpaces)),
				plural(c.paragraphs, 'paragraph', 'paragraphs'),
				editor.i18n('HTML size: %d', DText.files ? DText.files.formatSize(c.html) : c.html + ' B')
			].join('\n');
			editor.events.fire('afterCount', c);
		}

		/* Caminho do elemento */
		function renderPath() {
			if (!pathEl) {
				return;
			}
			pathEl.innerHTML = '';
			if (editor.mode === 'source') {
				pathEl.textContent = editor.i18n('HTML source code');
				return;
			}
			var node = editor.s.isInsideEditor() ? editor.s.current() : null;
			if (!node) {
				return;
			}
			var chain = [];
			for (var n = node.nodeType === 1 ? node : node.parentNode; n && n !== editor.area; n = n.parentNode) {
				if (n.nodeType === 1 && !n.hasAttribute('data-dt-temp')) {
					chain.unshift(n);
				}
			}
			var root = dom.create('span', { class: 'dt-path-item dt-path-root' }, editor.i18n('body'), doc);
			pathEl.appendChild(root);
			chain.forEach(function (el) {
				pathEl.appendChild(dom.create('span', { class: 'dt-path-sep', 'aria-hidden': 'true' }, '›', doc));
				var name = el.nodeName.toLowerCase();
				var cls = (el.getAttribute('class') || '').split(/\s+/).filter(function (c) {
					return c && !/^dt-(todo-item|col|cell-selected)$/.test(c);
				})[0];
				var item = dom.create('button', { type: 'button', class: 'dt-path-item', title: editor.i18n('Select this element') },
					name + (cls ? '.' + cls.replace(/^dt-/, '') : ''), doc);
				item.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				item.addEventListener('click', function () {
					var r = doc.createRange();
					r.selectNodeContents(el);
					editor.s.select(r);
					editor.events.fire('changeSelection');
				});
				pathEl.appendChild(item);
			});
		}

		/* Sobre */
		editor.registerCommand('about', {
			exec: function () {
				var box = doc.createElement('div');
				box.className = 'dt-about';
				box.innerHTML = '<div class="dt-about-logo">D</div>' +
					'<div class="dt-about-name">DText <span>v' + DText.version + '</span></div>' +
					'<p>' + editor.i18n('WYSIWYG editor in pure HTML, CSS and JavaScript, made for writing news.') + '</p>' +
					'<p>' + editor.i18n('Conceived by %s. MIT License.', '<b>' + (DText.author || 'Danilo Tomaz') + '</b>') + '</p>' +
					'<p class="dt-about-keys">' + editor.i18n('Shortcuts') + ': Ctrl+B/I/U · Ctrl+K link · Ctrl+Z/Y · Ctrl+Shift+V ' + editor.i18n('plain text') +
					' · Ctrl+Shift+U ' + editor.i18n('source') + ' · Ctrl+Shift+F ' + editor.i18n('full size') + ' · Ctrl+P ' + editor.i18n('print') + '</p>';
				editor.dialog({ title: 'About DText', content: box, width: 420, buttons: [{ text: 'Close', variant: 'primary', value: true }] });
			}
		});

		if (o.statusbar && bar.add) {
			if (o.showXPath) {
				pathEl = bar.add(dom.create('div', { class: 'dt-path', 'aria-label': editor.i18n('Element path') }, null, doc), 'left');
			}
			if (o.showWordsCounter || o.showCharsCounter || o.showReadingTime) {
				countEl = bar.add(dom.create('div', { class: 'dt-stat', 'aria-live': 'polite' }, null, doc), 'right');
			}
			if (o.showAbout) {
				aboutEl = bar.add(dom.create('button', { type: 'button', class: 'dt-about-btn', title: editor.i18n('About DText') }, 'DText', doc), 'right');
				aboutEl.addEventListener('click', function () {
					editor.execCommand('about');
				});
			}
		}

		var lazyCount = DText.utils.debounce(renderCount, 250);
		var lazyPath = DText.utils.debounce(function () {
			renderPath();
			// seleção mudou: atualiza a contagem da seleção
			lazyCount();
		}, 60);

		editor.events.on('change.dtstat afterSetValue.dtstat input.dtstat changeMode.dtstat', lazyCount);
		editor.events.on('changeSelection.dtstat mouseup.dtstat keyup.dtstat changeMode.dtstat afterCommand.dtstat', lazyPath);

		editor.stat = { count: count, countText: countText, update: renderCount, last: function () { return last; } };
		renderCount();
		renderPath();

		return function () {
			editor.events.off('.dtstat');
			lazyCount.cancel();
			lazyPath.cancel();
			[pathEl, countEl, aboutEl].forEach(function (el) {
				if (el) {
					bar.remove(el);
				}
			});
		};
	});

	DText.stat = { countText: countText, readableText: readableText };
})(window.DText);;

/* ---- plugins/limit.js ---- */
/**
 * Plugin "limit": limite de caracteres, palavras ou tamanho do HTML (fase 11).
 *
 *   DText.make('#conteudo', { limitChars: 5000 });        // caracteres do texto (como no contador)
 *   DText.make('#conteudo', { limitWords: 800 });
 *   DText.make('#conteudo', { limitHTML: 65535 });        // tamanho do HTML salvo (ex.: coluna TEXT do MySQL)
 *
 * - No limite, digitar é bloqueado (apagar, mover e formatar continuam); colar/inserir que passaria do limite é recusado
 *   com aviso dizendo quanto falta.
 * - O contador da barra de status mostra "1.840 / 5.000 caracteres": amarelo a partir de 90%, vermelho acima do limite.
 * - Conteúdo carregado já acima do limite não é cortado; o contador fica vermelho e o envio do formulário é barrado
 *   (opção limitBlockSubmit, padrão true) até o texto ser reduzido.
 *
 *   editor.limit.state()   // {type, max, used, remaining, over}
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		limitChars: 0,
		limitWords: 0,
		limitHTML: 0,
		limitBlockSubmit: true,
		limitWarnAt: 0.9
	});

	DText.plugins.add('limit', function (editor) {
		var o = editor.o;
		var type = o.limitHTML ? 'html' : o.limitWords ? 'words' : o.limitChars ? 'chars' : null;
		var max = o.limitHTML || o.limitWords || o.limitChars || 0;
		if (!type) {
			editor.limit = { state: function () { return null; } };
			return;
		}
		var countText = function (t) {
			return DText.stat ? DText.stat.countText(t) : { words: t.split(/\s+/).filter(Boolean).length, chars: t.length };
		};
		var textOf = function (root) {
			return DText.stat ? DText.stat.readableText(root) : root.textContent;
		};

		function measure(htmlOrRoot) {
			if (type === 'html') {
				return typeof htmlOrRoot === 'string' ? htmlOrRoot.length : editor.value.length;
			}
			var root = typeof htmlOrRoot === 'string' ? DText.clean.parse(htmlOrRoot) : htmlOrRoot;
			var c = countText(textOf(root));
			return type === 'words' ? c.words : c.chars;
		}

		function used() {
			return editor.mode === 'source' || type === 'html' ? measure(editor.value) : measure(editor.area);
		}

		function state() {
			var u = used();
			return { type: type, max: max, used: u, remaining: max - u, over: u > max };
		}

		function unit(n) {
			var one = type === 'words' ? 'word' : type === 'html' ? 'byte of HTML' : 'character';
			var many = type === 'words' ? 'words' : type === 'html' ? 'bytes of HTML' : 'characters';
			return editor.i18n(n === 1 ? one : many);
		}

		function fmt(n) {
			return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
		}

		function warn(extra) {
			var st = state();
			var msg = st.remaining > 0 ?
				editor.i18n('Limit of %s %s: only %s left', fmt(max), unit(max), fmt(st.remaining)) :
				editor.i18n('Limit of %s %s reached', fmt(max), unit(max));
			editor.message && editor.message.warning(extra ? extra + ' ' + msg : msg, 4000);
			flash();
		}

		var box = null;
		function flash() {
			if (box) {
				box.classList.remove('dt-limit-flash');
				void box.offsetWidth;
				box.classList.add('dt-limit-flash');
			}
		}

		/* Digitação */
		editor.events.on('beforeinput.dtlimit', function (e) {
			var t = e.inputType || '';
			if (!/^insert/.test(t) || /^insert(Paragraph|LineBreak|OrderedList|UnorderedList|HorizontalRule)$/.test(t) || t === 'insertFromPaste' || t === 'insertFromDrop') {
				return;
			}
			var st = state();
			var add = e.data ? measure(DText.utils.escapeHtml(e.data)) : 1;
			if (type === 'words') {
				// palavra nova só conta ao digitar o 1º caractere depois de um espaço; espaço não conta
				add = e.data && /\S/.test(e.data) && st.used >= max ? 1 : 0;
				if (add && editor.s.isCollapsed()) {
					var r = editor.s.range;
					var before = r.startContainer.nodeType === 3 ? r.startContainer.nodeValue.slice(0, r.startOffset) : '';
					if (before && /\S$/.test(before)) {
						add = 0; // continua a mesma palavra
					}
				}
				if (add) {
					warn();
					return false;
				}
				return;
			}
			if (editor.s.isCollapsed() && st.used + add > max) {
				warn();
				return false;
			}
		});

		/* Colar / inserir HTML */
		editor.events.on('beforeCommand.dtlimit', function (name, html) {
			if (name !== 'inserthtml' || typeof html !== 'string') {
				return;
			}
			var st = state();
			var add = measure(html);
			if (type !== 'html' && editor.s.isInsideEditor() && !editor.s.isCollapsed()) {
				var holder = editor.doc.createElement('div');
				holder.appendChild(editor.s.range.cloneContents());
				add -= measure(holder);
			}
			if (st.used + add > max) {
				warn(editor.i18n('The pasted content is too long.'));
				return false;
			}
		});

		/* Contador da barra de status */
		editor.events.on('afterCount.dtlimit', function () {
			var el = editor.statusbar.querySelector('.dt-stat');
			if (!el) {
				return;
			}
			box = el;
			var st = state();
			var tag = el.querySelector('.dt-limit');
			if (!tag) {
				tag = dom.create('span', { class: 'dt-limit' }, null, editor.doc);
				el.insertBefore(tag, el.firstChild);
				el.insertBefore(dom.create('span', { class: 'dt-stat-sep' }, ' · ', editor.doc), tag.nextSibling);
			}
			tag.textContent = fmt(st.used) + ' / ' + fmt(max) + ' ' + unit(max);
			tag.title = st.over ? editor.i18n('Over the limit by %s', fmt(-st.remaining)) : editor.i18n('%s left', fmt(st.remaining));
			el.classList.toggle('dt-limit-warn', !st.over && st.used >= max * (o.limitWarnAt || 0.9));
			el.classList.toggle('dt-limit-over', st.over);
			editor.container.classList.toggle('dt-is-over-limit', st.over);
		});

		/* Envio do formulário */
		var form = editor.element && editor.element.form;
		var onSubmit = function (e) {
			editor.synchronize();
			var st = state();
			if (st.over && o.limitBlockSubmit) {
				e.preventDefault();
				editor.message && editor.message.error(editor.i18n('The text is over the limit by %s %s. Reduce it before saving.', fmt(-st.remaining), unit(-st.remaining)), 6000);
				flash();
			}
		};
		if (form) {
			form.addEventListener('submit', onSubmit);
		}

		editor.limit = { state: state };
		editor.stat && editor.stat.update();

		return function () {
			editor.events.off('.dtlimit');
			if (form) {
				form.removeEventListener('submit', onSubmit);
			}
		};
	});
})(window.DText);;

/* ---- plugins/uploader.js ---- */
/**
 * Plugin "uploader": envio de imagens do próprio DText (fase 13).
 *
 * Basta indicar o endereço que recebe as imagens (exemplo pronto em php/upload-imagem.php):
 *
 *   DText.make('#conteudo', { imageUploadUrl: '/dtext/php/upload-imagem.php' });
 *
 * Com isso:
 *   - "Inserir imagem" e a galeria ganham o botão "Enviar do computador", que abre o uploader: área para arrastar as fotos,
 *     miniaturas com barra de progresso, descrição (alt) por foto, remover antes de inserir;
 *   - arrastar fotos do computador para dentro do texto, ou colar um print de tela, envia e insere a imagem no lugar
 *     (enquanto envia, ela aparece com a barra de progresso e não vai para o HTML salvo).
 *
 * Antes de enviar, fotos maiores que imageMaxWidth são reduzidas no navegador (envio mais rápido; GIF não é alterado).
 *
 * Opções:
 *   imageUploadUrl   ''         POST multipart (campo uploadFieldName, padrão "file") → JSON {url, thumb?, width?, height?} ou {error}
 *   imageUpload      null       função própria: (file, editor, onProgress(0..1)) → Promise<{url, thumb?}> (substitui o POST)
 *   uploadHeaders    {}         cabeçalhos extras do POST (ex.: token CSRF do CMS)
 *   uploadFieldName  'file'
 *   imageTypes       ['jpg','jpeg','png','gif','webp']
 *   imageMaxSize     10 MB (depois da redução)
 *   imageMaxWidth    1920 px (0 = não reduz)
 *   imageQuality     0.85 (JPEG/WebP)
 * Se a opção imageBrowser (uploader do CMS) existir, ela continua tendo prioridade nos botões "Procurar".
 *
 *   DText.upload.dialog(editor, {multiple}) → Promise<[{url, thumb, alt}]>
 *   DText.upload.send(editor, file, onProgress) → Promise<{url, thumb, width, height}>
 *   DText.upload.insertFiles(editor, files, range)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		imageUploadUrl: '',
		imageUpload: null,
		uploadHeaders: {},
		uploadFieldName: 'file',
		imageTypes: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
		imageMaxSize: 10 * 1024 * 1024,
		imageMaxWidth: 1920,
		imageQuality: 0.85
	});

	function canUpload(editor) {
		return !!(editor.o.imageUploadUrl || typeof editor.o.imageUpload === 'function');
	}

	function extOf(name) {
		var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
		return m ? m[1].toLowerCase() : '';
	}

	function sizeText(n) {
		return DText.files ? DText.files.formatSize(n) : Math.round(n / 1024) + ' KB';
	}

	/** Valida tipo; devolve mensagem de erro ou '' */
	function check(editor, file) {
		var ext = extOf(file.name) || (file.type.split('/')[1] || '').replace('jpeg', 'jpg');
		var types = (editor.o.imageTypes || []).map(function (t) {
			return String(t).toLowerCase();
		});
		if (!/^image\//.test(file.type) || (ext && types.indexOf(ext) === -1 && !(ext === 'jpg' && types.indexOf('jpeg') !== -1))) {
			return editor.i18n('Unsupported file type. Allowed: %s', types.join(', '));
		}
		return '';
	}

	/** Reduz fotos grandes no navegador (canvas). GIF e imagens pequenas passam direto. */
	function prepare(editor, file) {
		var max = editor.o.imageMaxWidth;
		if (!max || /gif|svg/i.test(file.type) || !editor.win.createImageBitmap) {
			return Promise.resolve(file);
		}
		return editor.win.createImageBitmap(file).then(function (bmp) {
			if (bmp.width <= max) {
				bmp.close && bmp.close();
				return file;
			}
			var w = max;
			var h = Math.round(bmp.height * max / bmp.width);
			var canvas = editor.doc.createElement('canvas');
			canvas.width = w;
			canvas.height = h;
			canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
			bmp.close && bmp.close();
			var type = /png/i.test(file.type) ? 'image/png' : (/webp/i.test(file.type) ? 'image/webp' : 'image/jpeg');
			return new Promise(function (resolve) {
				canvas.toBlob(function (blob) {
					if (!blob || blob.size >= file.size) {
						resolve(file);
						return;
					}
					var name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/png' ? '.png' : type === 'image/webp' ? '.webp' : '.jpg');
					try {
						resolve(new File([blob], name, { type: type }));
					} catch (e) {
						blob.name = name;
						resolve(blob);
					}
				}, type, editor.o.imageQuality || 0.85);
			});
		}).catch(function () {
			return file;
		});
	}

	/** Envia um arquivo (já validado). onProgress(0..1) */
	function send(editor, file, onProgress) {
		onProgress = onProgress || function () {};
		return prepare(editor, file).then(function (f) {
			if (editor.o.imageMaxSize && f.size > editor.o.imageMaxSize) {
				throw new Error(editor.i18n('File too large (%s). Maximum: %s', sizeText(f.size), sizeText(editor.o.imageMaxSize)));
			}
			if (typeof editor.o.imageUpload === 'function') {
				return Promise.resolve(editor.o.imageUpload(f, editor, onProgress));
			}
			return new Promise(function (resolve, reject) {
				var xhr = new editor.win.XMLHttpRequest();
				xhr.open('POST', editor.o.imageUploadUrl);
				var headers = editor.o.uploadHeaders || {};
				Object.keys(headers).forEach(function (k) {
					xhr.setRequestHeader(k, headers[k]);
				});
				xhr.upload.onprogress = function (e) {
					if (e.lengthComputable) {
						onProgress(e.loaded / e.total);
					}
				};
				xhr.onload = function () {
					var data = null;
					try {
						data = JSON.parse(xhr.responseText);
					} catch (e) {
						// resposta não é JSON
					}
					if (xhr.status >= 200 && xhr.status < 300 && data && data.url) {
						resolve(data);
					} else {
						reject(new Error(data && data.error ? data.error : editor.i18n('Upload failed: HTTP %d', xhr.status)));
					}
				};
				xhr.onerror = function () {
					reject(new Error(editor.i18n('Upload failed: network error')));
				};
				var fd = new editor.win.FormData();
				fd.append(editor.o.uploadFieldName || 'file', f, f.name || 'imagem');
				xhr.send(fd);
			});
		}).then(function (res) {
			if (!res || !res.url) {
				throw new Error(editor.i18n('Upload failed'));
			}
			onProgress(1);
			return res;
		});
	}

	/* ------------------------------------------------------------------ */
	/* Diálogo do uploader                                                 */
	/* ------------------------------------------------------------------ */

	function dialog(editor, opts) {
		opts = opts || {};
		var doc = editor.doc;
		var multiple = !!opts.multiple;
		var items = []; // {file, el, bar, status, alt, result, error, busy, url}

		return new Promise(function (resolve) {
			var done = false;
			var finish = function (list) {
				if (!done) {
					done = true;
					items.forEach(function (it) {
						if (it.preview) {
							URL.revokeObjectURL(it.preview);
						}
					});
					resolve(list);
				}
			};
			var box = dom.create('div', { class: 'dt-uploader' }, null, doc);
			var input = dom.create('input', { type: 'file', accept: (editor.o.imageTypes || []).map(function (t) {
				return '.' + t;
			}).join(',') + ',image/*', class: 'dt-hidden' }, null, doc);
			if (multiple) {
				input.multiple = true;
			}
			var zone = dom.create('div', { class: 'dt-uploader-zone', tabindex: '0', role: 'button' }, [
				DText.icons.element('upload', doc),
				dom.create('div', { class: 'dt-uploader-zone-title' }, editor.i18n(multiple ? 'Drag the photos here or click to choose' : 'Drag the photo here or click to choose'), doc),
				dom.create('div', { class: 'dt-uploader-zone-hint' }, (editor.o.imageTypes || []).join(', ').toUpperCase() + ' · ' +
					editor.i18n('up to %s', sizeText(editor.o.imageMaxSize)) + (editor.o.imageMaxWidth ? ' · ' + editor.i18n('large photos are reduced to %d px', editor.o.imageMaxWidth) : ''), doc)
			], doc);
			var grid = dom.create('div', { class: 'dt-uploader-grid' }, null, doc);
			box.appendChild(input);
			box.appendChild(zone);
			box.appendChild(grid);

			var okBtn = null;
			var refresh = function () {
				var ready = items.filter(function (it) {
					return it.result;
				});
				var busy = items.some(function (it) {
					return it.busy;
				});
				if (okBtn) {
					okBtn.disabled = !ready.length || busy;
					okBtn.textContent = editor.i18n('Insert') + (multiple && ready.length ? ' (' + ready.length + ')' : '');
				}
				box.classList.toggle('dt-uploader-has-items', items.length > 0);
			};

			var add = function (files) {
				Array.prototype.forEach.call(files, function (file) {
					if (!multiple) {
						items.slice().forEach(remove);
					}
					var it = { file: file, busy: true };
					var err = check(editor, file);
					it.preview = URL.createObjectURL(file);
					var img = dom.create('img', { src: it.preview, alt: '' }, null, doc);
					it.bar = dom.create('div', { class: 'dt-uploader-bar' }, dom.create('span', null, null, doc), doc);
					it.status = dom.create('div', { class: 'dt-uploader-status' }, editor.i18n('Sending…'), doc);
					it.alt = dom.create('input', { type: 'text', class: 'dt-input dt-uploader-alt', placeholder: editor.i18n('Description (alt)'),
						value: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') }, null, doc);
					var del = dom.create('button', { type: 'button', class: 'dt-uploader-remove', title: editor.i18n('Remove'), 'aria-label': editor.i18n('Remove') },
						DText.icons.element('close', doc), doc);
					del.addEventListener('click', function () {
						remove(it);
					});
					it.el = dom.create('div', { class: 'dt-uploader-item' }, [
						dom.create('div', { class: 'dt-uploader-thumb' }, [img, it.bar, del], doc), it.status, it.alt
					], doc);
					grid.appendChild(it.el);
					items.push(it);
					if (err) {
						fail(it, err);
						return;
					}
					send(editor, file, function (p) {
						it.bar.firstChild.style.width = Math.round(p * 100) + '%';
						it.status.textContent = editor.i18n('Sending… %d%', Math.round(p * 100));
					}).then(function (res) {
						it.busy = false;
						it.result = res;
						it.el.classList.add('dt-uploader-done');
						it.status.textContent = '✓ ' + editor.i18n('Sent');
						refresh();
					}, function (e) {
						fail(it, e && e.message ? e.message : String(e));
					});
				});
				refresh();
			};
			var fail = function (it, msg) {
				it.busy = false;
				it.error = msg;
				it.el.classList.add('dt-uploader-error');
				it.status.textContent = msg;
				it.status.title = msg;
				refresh();
			};
			var remove = function (it) {
				var i = items.indexOf(it);
				if (i !== -1) {
					items.splice(i, 1);
				}
				dom.remove(it.el);
				if (it.preview) {
					URL.revokeObjectURL(it.preview);
					it.preview = null;
				}
				refresh();
			};

			zone.addEventListener('click', function () {
				input.click();
			});
			zone.addEventListener('keydown', function (e) {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					input.click();
				}
			});
			input.addEventListener('change', function () {
				add(input.files);
				input.value = '';
			});
			['dragenter', 'dragover'].forEach(function (ev) {
				box.addEventListener(ev, function (e) {
					e.preventDefault();
					zone.classList.add('dt-uploader-over');
				});
			});
			['dragleave', 'drop'].forEach(function (ev) {
				box.addEventListener(ev, function (e) {
					e.preventDefault();
					if (ev === 'drop' || !box.contains(e.relatedTarget)) {
						zone.classList.remove('dt-uploader-over');
					}
					if (ev === 'drop' && e.dataTransfer && e.dataTransfer.files.length) {
						add(e.dataTransfer.files);
					}
				});
			});
			// colar um print de tela dentro do uploader
			box.addEventListener('paste', function (e) {
				var files = e.clipboardData && e.clipboardData.files;
				if (files && files.length) {
					e.preventDefault();
					add(files);
				}
			});

			var d = editor.dialog({
				title: opts.title || (multiple ? 'Send photos' : 'Send image'),
				content: box,
				width: 640,
				className: 'dt-uploader-dialog',
				buttons: [
					{ text: 'Cancel', value: false },
					{ text: 'Insert', variant: 'primary', action: function () {
						finish(items.filter(function (it) {
							return it.result;
						}).map(function (it) {
							return { url: it.result.url, thumb: it.result.thumb || it.result.url, alt: it.alt.value.trim(), width: it.result.width, height: it.result.height };
						}));
					} }
				],
				onClose: function () {
					finish([]);
				}
			});
			okBtn = d.buttons && d.buttons[1] && d.buttons[1].el;
			refresh();
			setTimeout(function () {
				zone.focus();
			}, 30);
			if (opts.files && opts.files.length) {
				add(opts.files);
			}
		});
	}

	/* ------------------------------------------------------------------ */
	/* Arrastar/colar fotos direto no texto                                */
	/* ------------------------------------------------------------------ */

	function insertFiles(editor, files, range) {
		var doc = editor.doc;
		var H = DText.helpers;
		var list = Array.prototype.filter.call(files || [], function (f) {
			return /^image\//.test(f.type);
		});
		if (!list.length) {
			return;
		}
		if (range) {
			editor.s.select(range);
		}
		list.forEach(function (file) {
			var err = check(editor, file);
			if (err) {
				editor.message && editor.message.error(err, 5000);
				return;
			}
			var preview = URL.createObjectURL(file);
			// figura provisória: data-dt-temp não vai para o HTML salvo
			var fig = dom.create('figure', { class: 'dt-image dt-uploading', 'data-dt-temp': '1', contenteditable: 'false', style: 'margin:0 0 1em' }, [
				dom.create('img', { src: preview, alt: '', style: 'max-width:100%;height:auto;opacity:.55' }, null, doc),
				dom.create('div', { class: 'dt-uploader-bar' }, dom.create('span', null, null, doc), doc)
			], doc);
			H.insertBlock(editor, fig);
			send(editor, file, function (p) {
				fig.querySelector('.dt-uploader-bar span').style.width = Math.round(p * 100) + '%';
			}).then(function (res) {
				URL.revokeObjectURL(preview);
				if (!fig.isConnected) {
					return;
				}
				fig.removeAttribute('data-dt-temp');
				fig.removeAttribute('contenteditable');
				fig.classList.remove('dt-uploading');
				editor.execCommand('image', { url: res.url, alt: '', target: fig });
			}, function (e) {
				URL.revokeObjectURL(preview);
				dom.remove(fig);
				editor.message && editor.message.error((e && e.message) || editor.i18n('Upload failed'), 6000);
			});
		});
	}

	DText.upload = { canUpload: canUpload, send: send, dialog: dialog, insertFiles: insertFiles, prepare: prepare, check: check };
})(window.DText);;

/* ---- plugins/anchor.js ---- */
/**
 * Plugin "anchor": âncoras dentro da notícia (fase 7).
 *
 *   editor.execCommand('anchor');                 // diálogo: nome da âncora no bloco do cursor
 *   editor.execCommand('anchor', 'nome');         // define direto
 *   editor.execCommand('anchor', '');             // remove a âncora do bloco
 *   DText.anchor.slug('Inscrições abertas!')      // → 'inscricoes-abertas'
 *
 * A âncora é o atributo id do bloco (título ou parágrafo): <h2 id="inscricoes">. O link para ela é "#inscricoes";
 * o diálogo de link sugere as âncoras da notícia. No editor, blocos com âncora mostram "⚓ nome" na margem.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	function slug(text) {
		return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
			.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
	}

	/** Âncoras existentes: [{id, text}] */
	function list(editor) {
		return Array.prototype.filter.call(editor.area.querySelectorAll('[id]'), function (el) {
			return !el.hasAttribute('data-dt-temp') && el.id;
		}).map(function (el) {
			return { id: el.id, text: el.textContent.trim().slice(0, 60) };
		});
	}

	DText.plugins.add('anchor', function (editor) {
		var doc = editor.doc;

		function blockAt() {
			var n = editor.s.isInsideEditor() ? editor.s.current() : null;
			var b = n ? dom.closestBlock(n, editor.area) : null;
			// em lista, a âncora vai no item; em células, na célula
			return b && b !== editor.area ? b : null;
		}

		function unique(id, self) {
			var base = id;
			var i = 2;
			var other = function (x) {
				var el = doc.getElementById(x);
				return el && el !== self && editor.area.contains(el);
			};
			while (other(id)) {
				id = base + '-' + i++;
			}
			return id;
		}

		function apply(block, name) {
			if (!block) {
				return null;
			}
			var id = slug(name);
			if (!id) {
				block.removeAttribute('id');
				return '';
			}
			if (/^[0-9]/.test(id)) {
				id = 'a-' + id;
			}
			id = unique(id, block);
			block.id = id;
			return id;
		}

		editor.registerCommand('anchor', {
			exec: function (cmd, value) {
				var block = (value && value.target) || blockAt();
				if (typeof value === 'string') {
					return apply(block, value);
				}
				if (!block) {
					editor.message && editor.message.info(editor.i18n('Place the cursor in the heading or paragraph that will receive the anchor'));
					return null;
				}
				var f = DText.ui.form;
				var name = f.input(editor, {
					name: 'anchor', label: 'Anchor name', value: block.id || slug(block.textContent.trim().split(/\s+/).slice(0, 6).join(' ')),
					placeholder: 'ex.: inscricoes'
				});
				var hint = dom.create('p', { class: 'dt-anchor-hint' }, null, doc);
				var upd = function () {
					var v = slug(name.getValue());
					hint.textContent = v ? editor.i18n('Link to it with: %s', '#' + v) : editor.i18n('Empty name removes the anchor');
				};
				name.input.addEventListener('input', upd);
				upd();
				var form = f.form(editor, [name, hint], {
					onSubmit: function () {
						d.close();
						apply(block, name.getValue());
						editor.synchronize();
					}
				});
				var buttons = [];
				if (block.id) {
					buttons.push({ text: 'Remove anchor', variant: 'danger', action: function () {
						block.removeAttribute('id');
						editor.synchronize();
					} });
				}
				buttons.push({ text: 'Cancel', value: false }, { text: 'Save', variant: 'primary', action: function () {
					apply(block, name.getValue());
					editor.synchronize();
				} });
				var d = editor.dialog({ title: 'Anchor', content: form.el, buttons: buttons, width: 400 });
				setTimeout(function () {
					name.input.focus();
					name.input.select();
				}, 30);
				return block;
			},
			isActive: function () {
				var b = blockAt();
				return !!(b && b.id);
			}
		});

		return function () {};
	});

	DText.config.control('anchor', { command: 'anchor', icon: 'anchor', tooltip: 'Anchor' });

	DText.anchor = { slug: slug, list: list };
})(window.DText);;

/* ---- plugins/inline-popup.js ---- */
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
})(window.DText);;

/* ---- plugins/search.js ---- */
/**
 * Plugin "search": buscar e substituir (fase 12).
 *
 *   Ctrl+F            abre a barra de busca (dentro do editor)
 *   Ctrl+H            abre com o campo "Substituir"
 *   Enter / Shift+Enter, F3 / Shift+F3   próximo / anterior
 *   Esc               fecha e deixa selecionado o trecho encontrado
 *
 *   editor.execCommand('search');                       // abre a barra
 *   editor.execCommand('search', { replace: true });
 *   editor.search.find('edital', {caseSensitive, wholeWord}) → [Range]
 *   editor.search.replaceAll('edital', 'Edital nº 12') → quantidade trocada
 *
 * Os resultados são destacados sem mexer no HTML (CSS Custom Highlight API; nos navegadores sem ela,
 * só o resultado atual fica selecionado). A busca ignora acentos e maiúsculas, a não ser que se marque "Aa".
 * Não procura dentro de widgets (galeria, vídeo, arquivo). "Substituir tudo" é um passo só no Ctrl+Z.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	/** Tira acentos mantendo o mesmo tamanho (1 caractere → 1 caractere) */
	function fold(s, caseSensitive) {
		var out = '';
		for (var i = 0; i < s.length; i++) {
			var c = s.charAt(i);
			var f = c.normalize('NFD').charAt(0);
			out += caseSensitive ? f : f.toLowerCase().charAt(0) || f;
		}
		return out;
	}

	function escapeReg(s) {
		return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	DText.plugins.add('search', function (editor) {
		var doc = editor.doc;
		var win = editor.win;
		var hlSupported = !!(win.CSS && win.CSS.highlights && win.Highlight);
		var hlAll = hlSupported ? new win.Highlight() : null;
		var hlCur = hlSupported ? new win.Highlight() : null;
		var bar = null;
		var ui = {};
		var results = [];
		var current = -1;
		var opts = { caseSensitive: false, wholeWord: false };

		/** Nós de texto pesquisáveis, com quebra entre blocos */
		function textMap() {
			var parts = [];
			var text = '';
			var lastBlock = null;
			var walker = doc.createTreeWalker(editor.area, 4, {
				acceptNode: function (n) {
					var p = n.parentNode;
					if (dom.closest(p, function (x) {
						return dom.isElement(x) && (x.getAttribute('contenteditable') === 'false' || x.hasAttribute('data-dt-temp') ||
							/^(SCRIPT|STYLE)$/.test(x.nodeName));
					}, editor.area)) {
						return 2;
					}
					return 1;
				}
			});
			var n;
			while ((n = walker.nextNode())) {
				var b = dom.closestBlock(n.parentNode, editor.area) || editor.area;
				if (lastBlock && b !== lastBlock) {
					text += '\n';
				}
				lastBlock = b;
				parts.push({ node: n, start: text.length });
				text += n.nodeValue;
			}
			return { text: text, parts: parts };
		}

		function locate(map, pos, isEnd) {
			for (var i = map.parts.length - 1; i >= 0; i--) {
				var p = map.parts[i];
				if (pos > p.start || (!isEnd && pos === p.start) || (pos === p.start && i === 0)) {
					return { node: p.node, offset: Math.min(pos - p.start, p.node.nodeValue.length) };
				}
			}
			return null;
		}

		function find(query, o) {
			o = DText.utils.extend({}, opts, o || {});
			if (!query) {
				return [];
			}
			var map = textMap();
			var hay = fold(map.text, o.caseSensitive);
			var needle = fold(String(query), o.caseSensitive);
			var reg = new RegExp((o.wholeWord ? '(^|[^\\p{L}\\p{N}_])(' : '()(') + escapeReg(needle) + ')' + (o.wholeWord ? '(?![\\p{L}\\p{N}_])' : ''), 'gu');
			var res = [];
			var m;
			while ((m = reg.exec(hay)) && res.length < 2000) {
				var start = m.index + m[1].length;
				var end = start + m[2].length;
				if (end === start) {
					reg.lastIndex++;
					continue;
				}
				var a = locate(map, start, false);
				var z = locate(map, end, true);
				if (a && z) {
					var r = doc.createRange();
					r.setStart(a.node, a.offset);
					r.setEnd(z.node, z.offset);
					res.push(r);
				}
				reg.lastIndex = end;
			}
			return res;
		}

		function paint() {
			if (!hlSupported) {
				return;
			}
			hlAll.clear();
			hlCur.clear();
			results.forEach(function (r, i) {
				(i === current ? hlCur : hlAll).add(r);
			});
			win.CSS.highlights.set('dt-search', hlAll);
			win.CSS.highlights.set('dt-search-current', hlCur);
		}

		function unpaint() {
			if (hlSupported) {
				win.CSS.highlights.delete('dt-search');
				win.CSS.highlights.delete('dt-search-current');
			}
		}

		function counter() {
			if (!ui.count) {
				return;
			}
			var q = ui.find.value;
			ui.count.textContent = !q ? '' : (results.length ? editor.i18n('%d of %d', current + 1, results.length) : editor.i18n('No results'));
			bar.classList.toggle('dt-search-none', !!q && !results.length);
		}

		function scrollTo(r) {
			var rect = r.getBoundingClientRect();
			var wp = editor.workplace.getBoundingClientRect();
			if (rect.top < wp.top + 40 || rect.bottom > wp.bottom - 10) {
				editor.workplace.scrollTop += rect.top - wp.top - wp.height / 3;
			}
			var el = r.startContainer.parentNode;
			if (el && el.scrollIntoView && (rect.top < 0 || rect.bottom > win.innerHeight)) {
				el.scrollIntoView({ block: 'center' });
			}
		}

		function run(keepIndex) {
			var q = ui.find ? ui.find.value : '';
			var anchor = results[current];
			results = find(q);
			if (!results.length) {
				current = -1;
			} else if (keepIndex && anchor) {
				// continua do mesmo ponto do texto
				current = 0;
				for (var i = 0; i < results.length; i++) {
					if (results[i].compareBoundaryPoints(Range.START_TO_START, anchor) >= 0) {
						current = i;
						break;
					}
				}
			} else {
				// primeiro resultado depois do cursor
				current = 0;
				var sel = editor.s.isInsideEditor() ? editor.s.range : null;
				if (sel) {
					for (var j = 0; j < results.length; j++) {
						if (results[j].compareBoundaryPoints(Range.START_TO_START, sel) >= 0) {
							current = j;
							break;
						}
					}
				}
			}
			paint();
			counter();
			if (current >= 0) {
				scrollTo(results[current]);
			}
		}

		function go(step) {
			if (!results.length) {
				run(false);
				return;
			}
			current = (current + step + results.length) % results.length;
			paint();
			counter();
			scrollTo(results[current]);
		}

		/** Remove formatação que ficou vazia (ex.: <b></b> quando a troca atravessou o negrito) */
		function dropEmpty(node) {
			var el = node && (node.nodeType === 1 ? node : node.parentNode);
			while (el && el !== editor.area && /^(B|STRONG|I|EM|U|S|STRIKE|SPAN|CODE|MARK|SUB|SUP|SMALL|FONT|A)$/.test(el.nodeName) &&
				!el.textContent && !el.querySelector('img,br,iframe,input')) {
				var p = el.parentNode;
				dom.remove(el);
				el = p;
			}
		}

		function replaceRange(r, text) {
			var a = r.startContainer;
			var z = r.endContainer;
			r.deleteContents();
			dropEmpty(z);
			if (a !== z) {
				dropEmpty(a);
			}
			if (text) {
				var t = doc.createTextNode(text);
				r.insertNode(t);
				r.setStartAfter(t);
				r.collapse(true);
			}
		}

		function replaceOne() {
			if (current < 0 || !results[current]) {
				return;
			}
			editor.history && editor.history.snapshot();
			replaceRange(results[current], ui.replace.value);
			editor.synchronize();
			run(true);
		}

		function replaceAll(query, text, o) {
			var list = find(query, o);
			if (!list.length) {
				return 0;
			}
			editor.history && editor.history.snapshot();
			// de trás para frente, para não invalidar os outros intervalos
			for (var i = list.length - 1; i >= 0; i--) {
				replaceRange(list[i], text);
			}
			editor.area.normalize();
			editor.synchronize();
			editor.history && editor.history.snapshot();
			return list.length;
		}

		function build() {
			var I = function (icon) {
				return DText.icons.element(icon, doc);
			};
			var btn = function (icon, label, fn, cls) {
				var b = dom.create('button', { type: 'button', class: 'dt-btn ' + (cls || ''), title: editor.i18n(label), 'aria-label': editor.i18n(label) },
					icon ? I(icon) : editor.i18n(label), doc);
				b.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				b.addEventListener('click', fn);
				return b;
			};
			var toggle = function (text, label, key) {
				var b = btn(null, label, function () {
					opts[key] = !opts[key];
					b.classList.toggle('dt-active', opts[key]);
					b.setAttribute('aria-pressed', String(opts[key]));
					run(false);
				}, 'dt-search-opt');
				b.textContent = text;
				return b;
			};
			ui.find = dom.create('input', { type: 'search', class: 'dt-input dt-search-find', placeholder: editor.i18n('Find'), 'aria-label': editor.i18n('Find') }, null, doc);
			ui.replace = dom.create('input', { type: 'text', class: 'dt-input dt-search-replace', placeholder: editor.i18n('Replace with'), 'aria-label': editor.i18n('Replace with') }, null, doc);
			ui.count = dom.create('span', { class: 'dt-search-count', 'aria-live': 'polite' }, null, doc);
			var expand = btn('down', 'Replace', function () {
				setReplace(!bar.classList.contains('dt-search-with-replace'));
			}, 'dt-search-expand');
			var row1 = dom.create('div', { class: 'dt-search-row' }, [
				expand, ui.find, ui.count, toggle('Aa', 'Match case', 'caseSensitive'), toggle('ab|', 'Whole word', 'wholeWord'),
				btn('up', 'Previous (Shift+Enter)', function () {
					go(-1);
				}),
				btn('down', 'Next (Enter)', function () {
					go(1);
				}),
				btn('close', 'Close (Esc)', function () {
					close(true);
				})
			], doc);
			var row2 = dom.create('div', { class: 'dt-search-row dt-search-row-replace' }, [
				dom.create('span', { class: 'dt-search-spacer' }, null, doc), ui.replace,
				btn(null, 'Replace', replaceOne, 'dt-search-text-btn'),
				btn(null, 'Replace all', function () {
					var n = replaceAll(ui.find.value, ui.replace.value);
					editor.message && editor.message.info(editor.i18n('%d replacements', n), 2500);
					run(false);
				}, 'dt-search-text-btn')
			], doc);
			bar = dom.create('div', { class: 'dt-search', role: 'search' }, [row1, row2], doc);

			var t = 0;
			ui.find.addEventListener('input', function () {
				clearTimeout(t);
				t = setTimeout(function () {
					run(false);
				}, 120);
			});
			bar.addEventListener('keydown', function (e) {
				if (e.key === 'Escape') {
					e.preventDefault();
					e.stopPropagation();
					close(true);
				} else if (e.key === 'Enter' || e.key === 'F3') {
					e.preventDefault();
					if (e.target === ui.replace && e.key === 'Enter') {
						replaceOne();
					} else {
						go(e.shiftKey ? -1 : 1);
					}
				} else if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'h')) {
					e.preventDefault();
					setReplace(e.key === 'h' || bar.classList.contains('dt-search-with-replace'));
					ui.find.select();
				}
			});
			editor.container.insertBefore(bar, editor.workplace);
		}

		function setReplace(on) {
			bar.classList.toggle('dt-search-with-replace', on);
			var ex = bar.querySelector('.dt-search-expand');
			ex.classList.toggle('dt-active', on);
		}

		function open(withReplace) {
			if (!bar) {
				build();
			}
			bar.style.display = '';
			setReplace(!!withReplace);
			// texto selecionado vira a busca
			if (editor.s.isInsideEditor() && !editor.s.isCollapsed()) {
				var sel = editor.s.range.toString();
				if (sel && sel.length < 100 && sel.indexOf('\n') === -1) {
					ui.find.value = sel;
				}
			}
			ui.find.focus();
			ui.find.select();
			if (ui.find.value) {
				run(false);
			}
			editor.events.fire('searchOpen');
		}

		function close(selectCurrent) {
			if (!bar || bar.style.display === 'none') {
				return;
			}
			bar.style.display = 'none';
			unpaint();
			var r = results[current];
			results = [];
			current = -1;
			if (selectCurrent && r && editor.area.contains(r.startContainer)) {
				editor.area.focus();
				editor.s.select(r);
			} else {
				editor.area.focus();
			}
		}

		editor.registerCommand('search', {
			exec: function (cmd, value) {
				open(value && value.replace);
			}
		});

		editor.events.on('keydown.dtsearch', function (e) {
			if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'f' || e.key === 'F' || e.key === 'h' || e.key === 'H') && !e.shiftKey) {
				open(e.key.toLowerCase() === 'h');
				return false;
			}
			if (e.key === 'F3' && bar && bar.style.display !== 'none') {
				go(e.shiftKey ? -1 : 1);
				return false;
			}
		});
		// texto mudou: refaz a busca (os intervalos antigos podem ter ficado inválidos)
		var again = 0;
		editor.events.on('change.dtsearch', function () {
			if (bar && bar.style.display !== 'none' && ui.find.value) {
				clearTimeout(again);
				again = setTimeout(function () {
					run(true);
				}, 200);
			}
		});
		editor.events.on('changeMode.dtsearch', function () {
			close(false);
		});

		editor.search = { find: find, replaceAll: replaceAll, open: open, close: close };

		return function () {
			editor.events.off('.dtsearch');
			unpaint();
			if (bar) {
				dom.remove(bar);
			}
		};
	});

	DText.config.control('search', { command: 'search', icon: 'search', tooltip: 'Find and replace (Ctrl+F)' });
	DText.search = { fold: fold };
})(window.DText);;

/* ---- icons/icons.js ---- */
/**
 * Ícones padrão (SVG, viewBox 24x24).
 *
 * Atribuição: a maior parte dos desenhos vem do Material Design Icons / Material Icons
 * (Google — https://github.com/google/material-design-icons — licença Apache 2.0).
 * Ícones marcados com "(DText)" foram desenhados para este projeto.
 * Ícones desenhados para o DText (SVG 24×24).
 *
 * Para trocar ou acrescentar: DText.icons.set('nome', '<svg ...>').
 */
(function (DText) {
	'use strict';

	function svg(path, evenodd) {
		return '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"' + (evenodd ? ' fill-rule="evenodd"' : '') + '><path d="' + path + '"/></svg>';
	}

	var LINK = 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z';

	DText.icons.setAll({
		// Formatação inline
		bold: svg('M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z'),
		italic: svg('M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z'),
		underline: svg('M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z'),
		strikethrough: svg('M10 19h4v-3h-4v3zM5 4v3h5v3h4V7h5V4H5zM3 14h18v-2H3v2z'),
		subscript: svg('M3 5h2.6l3.4 5.2L12.4 5H15l-4.7 7L15 19h-2.6L9 13.8 5.6 19H3l4.7-7zM22 21h-5v-1.1l2.6-2.6c.6-.6.9-1.1.9-1.6 0-.5-.4-.8-.9-.8s-.9.3-1 .9l-1.5-.2c.2-1.3 1.2-2 2.5-2 1.5 0 2.5.8 2.5 2 0 .9-.5 1.6-1.4 2.4l-1.3 1.3H22z'), // (DText)
		superscript: svg('M3 7h2.6l3.4 5.2L12.4 7H15l-4.7 7 4.7 7h-2.6L9 15.8 5.6 21H3l4.7-7zM22 11h-5V9.9l2.6-2.6c.6-.6.9-1.1.9-1.6 0-.5-.4-.8-.9-.8s-.9.3-1 .9L17.1 5.6c.2-1.3 1.2-2 2.5-2 1.5 0 2.5.8 2.5 2 0 .9-.5 1.6-1.4 2.4l-1.3 1.3H22z'), // (DText)
		code: svg('M4 7v2c0 .55-.45 1-1 1H2v4h1c.55 0 1 .45 1 1v2c0 1.65 1.35 3 3 3h3v-2H7c-.55 0-1-.45-1-1v-2c0-1.3-.84-2.42-2-2.83v-.34C5.16 11.42 6 10.3 6 9V7c0-.55.45-1 1-1h3V4H7C5.35 4 4 5.35 4 7zm17 3c-.55 0-1-.45-1-1V7c0-1.65-1.35-3-3-3h-3v2h3c.55 0 1 .45 1 1v2c0 1.3.84 2.42 2 2.83v.34c-1.16.41-2 1.52-2 2.83v2c0 .55-.45 1-1 1h-3v2h3c1.65 0 3-1.35 3-3v-2c0-.55.45-1 1-1h1v-4h-1z'),
		changecase: svg('M2 19 6.5 6h2.2L13 19h-2.2l-1-3H5.3l-1 3H2zm3.9-4.8h3.3L7.6 9.3 5.9 14.2zM18 9c2 0 3.2 1 3.2 2.9V19h-1.9v-1c-.5.8-1.4 1.2-2.5 1.2-1.6 0-2.8-.9-2.8-2.4s1.1-2.4 3.3-2.5l1.9-.1v-.4c0-.9-.6-1.4-1.5-1.4-.8 0-1.4.4-1.6 1h-1.9C14.4 10 15.9 9 18 9zm1.3 6.1-1.6.1c-1 .1-1.5.4-1.5 1.1 0 .6.5 1 1.3 1 1 0 1.8-.7 1.8-1.6v-.6z'), // (DText)
		font: svg('M9.93 13.5h4.14L12 7.98 9.93 13.5zM20 2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-4.05 16.5l-1.14-3H9.17l-1.12 3H5.96l5.11-13h1.86l5.11 13h-2.09z'),
		fontsizedown: svg('M7.4 4h2.2l4.9 14h-2.2l-1.2-3.6H5.9L4.7 18H2.5L7.4 4zm-.8 8.4h3.8L8.5 6.6l-1.9 5.8zM15.5 10h7v2h-7z'), // (DText)
		fontsizeup: svg('M7.4 4h2.2l4.9 14h-2.2l-1.2-3.6H5.9L4.7 18H2.5L7.4 4zm-.8 8.4h3.8L8.5 6.6l-1.9 5.8zM18 6.5h2v3h3v2h-3v3h-2v-3h-3v-2h3z'), // (DText)
		gallery: svg('M22 16V4c0-1.1-.9-2-2-2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2zm-11-4l2.03 2.71L16 11l4 5H8l3-4zM2 6v14c0 1.1.9 2 2 2h14v-2H4V6H2z'),
		collapse: svg('M3 3h18v6H3V3zm2 2v2h14V5H5zm-2 6h18v10H3V11zm2 2v6h14v-6H5zm3-7.6L9.4 5 12 7.2 14.6 5 16 5.4 12 8.6 8 5.4z'),
		fontsize: svg('M9 4v3h5v12h3V7h5V4H9zm-6 8h3v7h3v-7h3V9H3v3z'),
		forecolor: svg('M2 20h20v4H2v-4zm3.49-3h2.42l1.27-3.58h5.65L16.09 17h2.42L13.25 3h-2.5L5.49 17zm4.42-5.61l2.03-5.79h.12l2.03 5.79H9.91z'),
		backcolor: svg('M16.56 8.94L7.62 0 6.21 1.41l2.38 2.38-5.15 5.15c-.59.59-.59 1.54 0 2.12l5.5 5.5c.29.29.68.44 1.06.44s.77-.15 1.06-.44l5.5-5.5c.59-.58.59-1.53 0-2.12zM5.21 10L10 5.21 14.79 10H5.21zM19 11.5s-2 2.17-2 3.5c0 1.1.9 2 2 2s2-.9 2-2c0-1.33-2-3.5-2-3.5zM2 20h20v4H2v-4z'),
		brush: svg('M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9c-.83 0-1.5-.67-1.5-1.5S5.67 9 6.5 9 8 9.67 8 10.5 7.33 12 6.5 12zm3-4C8.67 8 8 7.33 8 6.5S8.67 5 9.5 5s1.5.67 1.5 1.5S10.33 8 9.5 8zm5 0c-.83 0-1.5-.67-1.5-1.5S13.67 5 14.5 5s1.5.67 1.5 1.5S15.33 8 14.5 8zm3 4c-.83 0-1.5-.67-1.5-1.5S16.67 9 17.5 9s1.5.67 1.5 1.5-.67 1.5-1.5 1.5z'),
		highlight: svg('M15.2 2.3l4.5 4.5-8.5 8.5H6.7v-4.5zM5 17h7l-2 2H3zM2 21h20v3H2z'), // (DText) marca-texto
		eraser: svg('M3.27 5L2 6.27l6.97 6.97L6.5 19h3l1.57-3.66L16.73 21 18 19.73 3.55 5.27 3.27 5zM6 5v.18L8.82 8h2.4l-.72 1.68 2.1 2.1L14.21 8H20V5H6z'),
		copyformat: svg('M18 4V3c0-.55-.45-1-1-1H5c-.55 0-1 .45-1 1v4c0 .55.45 1 1 1h12c.55 0 1-.45 1-1V6h1v4H9v11c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-9h8V4h-3z'),

		// Blocos
		paragraph: svg('M10 3h10v2h-2v16h-2V5h-2v16h-2v-8a5 5 0 0 1 0-10z'), // (DText) ¶
		quote: svg('M6 17h3l2-4V7H5v6h3zm8 0h3l2-4V7h-6v6h3z'),
		pullquote: svg('M3 5h6v6l-2.2 4H4l2-4H3zM12 6h9v2h-9zm0 4h9v2h-9zM3 17h18v2H3z'), // (DText) aspa grande + linhas
		callout: svg('M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm0 2v12h16V6zm7 2h2v2h-2zm0 3h2v5h-2z', true), // (DText) caixa de destaque
		columns: svg('M10 18h5V5h-5v13zm-6 0h5V5H4v13zM16 5v13h5V5h-5z'),
		hr: svg('M4 11h16v2H4z'),
		lineheight: svg('M6 7h2.5L5 3.5 1.5 7H4v10H1.5L5 20.5 8.5 17H6V7zm4-2v2h12V5H10zm0 14h12v-2H10v2zm0-6h12v-2H10v2z'),

		// Alinhamento, listas e recuo
		left: svg('M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z'),
		center: svg('M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z'),
		right: svg('M3 21h18v-2H3v2zm6-4h12v-2H9v2zm-6-4h18v-2H3v2zm6-4h12V7H9v2zM3 3v2h18V3H3z'),
		justify: svg('M3 21h18v-2H3v2zm0-4h18v-2H3v2zm0-4h18v-2H3v2zm0-4h18V7H3v2zm0-6v2h18V3H3z'),
		ul: svg('M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z'),
		ol: svg('M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z'),
		todolist: svg('M22 7h-9v2h9V7zm0 8h-9v2h9v-2zM5.54 11L2 7.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 11zm0 8L2 15.46l1.41-1.41 2.12 2.12 4.24-4.24 1.41 1.41L5.54 19z'),
		indent: svg('M3 21h18v-2H3v2zM3 8v8l4-4-4-4zm8 9h10v-2H11v2zM3 3v2h18V3H3zm8 6h10V7H11v2zm0 4h10v-2H11v2z'),
		outdent: svg('M11 17h10v-2H11v2zm-8-5l4 4V8l-4 4zm0 9h18v-2H3v2zM3 3v2h18V3H3zm8 6h10V7H11v2zm0 4h10v-2H11v2z'),

		// Inserções
		link: svg(LINK),
		unlink: svg('M17 7h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1 0 1.43-.98 2.63-2.31 2.98l1.46 1.46C20.88 15.61 22 13.95 22 12c0-2.76-2.24-5-5-5zm-1 4h-2.19l2 2H16zM2 4.27l3.11 3.11C3.29 8.12 2 9.91 2 12c0 2.76 2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1 0-1.59 1.21-2.9 2.76-3.07L8.73 11H8v2h2.73L13 15.27V17h1.73l4.01 4L20 19.74 3.27 3 2 4.27z'),
		image: svg('M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z'),
		video: svg('M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z'),
		file: svg('M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5c0-1.38 1.12-2.5 2.5-2.5s2.5 1.12 2.5 2.5v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z'),
		table: svg('M20 2H4c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM8 20H4v-4h4v4zm0-6H4v-4h4v4zm0-6H4V4h4v4zm6 12h-4v-4h4v4zm0-6h-4v-4h4v4zm0-6h-4V4h4v4zm6 12h-4v-4h4v4zm0-6h-4v-4h4v4zm0-6h-4V4h4v4z'),
		symbols: svg('M12 4a7 7 0 0 0-4.2 12.6H5V19h5.5v-3.2A4.6 4.6 0 0 1 7.4 11a4.6 4.6 0 0 1 9.2 0 4.6 4.6 0 0 1-3.1 4.8V19H19v-2.4h-2.8A7 7 0 0 0 12 4z'), // (DText) Ω

		// Edição, modos
		undo: svg('M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z'),
		redo: svg('M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z'),
		selectall: svg('M3 5h2V3c-1.1 0-2 .9-2 2zm0 8h2v-2H3v2zm4 8h2v-2H7v2zM3 9h2V7H3v2zm10-6h-2v2h2V3zm6 0v2h2c0-1.1-.9-2-2-2zM5 21v-2H3c0 1.1.9 2 2 2zm-2-4h2v-2H3v2zM9 3H7v2h2V3zm2 18h2v-2h-2v2zm8-8h2v-2h-2v2zm0 8c1.1 0 2-.9 2-2h-2v2zm0-12h2V7h-2v2zm0 8h2v-2h-2v2zm-4 4h2v-2h-2v2zm0-16h2V3h-2v2zM7 17h10V7H7v10zm2-8h6v6H9V9z'),
		source: svg('M9.4 16.6 4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0 4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z'),
		fullsize: svg('M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z'),
		shrink: svg('M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z'),
		preview: svg('M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z'),
		anchor: svg('M17 15l1.55 1.55c-.96 1.69-3.33 3.04-5.55 3.37V11h3V9h-3V7.82C14.16 7.4 15 6.3 15 5c0-1.65-1.35-3-3-3S9 3.35 9 5c0 1.3.84 2.4 2 2.82V9H8v2h3v8.92c-2.22-.33-4.59-1.68-5.55-3.37L7 15l-4-3v3c0 3.88 4.92 7 9 7s9-3.12 9-7v-3l-4 3zM12 4c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1z'),
		search: svg('M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z'),
		upload: svg('M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z'),
		up: svg('M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z'),
		down: svg('M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z'),
		print: svg('M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z'),
		cut: svg('M9.64 7.64c.23-.5.36-1.05.36-1.64 0-2.21-1.79-4-4-4S2 3.79 2 6s1.79 4 4 4c.59 0 1.14-.13 1.64-.36L10 12l-2.36 2.36C7.14 14.13 6.59 14 6 14c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4c0-.59-.13-1.14-.36-1.64L12 14l7 7h3v-1L9.64 7.64zM6 8c-1.1 0-2-.89-2-2s.9-2 2-2 2 .89 2 2-.9 2-2 2zm0 12c-1.1 0-2-.89-2-2s.9-2 2-2 2 .89 2 2-.9 2-2 2zm6-7.5c-.28 0-.5-.22-.5-.5s.22-.5.5-.5.5.22.5.5-.22.5-.5.5zM19 3l-6 6 2 2 7-7V3z'),
		copy: svg('M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z'),
		paste: svg('M19 2h-4.18C14.4.84 13.3 0 12 0c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 18H5V4h2v3h10V4h2v16z'),

		// Interface
		dots: svg('M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z'),
		chevron: svg('M7 10l5 5 5-5z'),
		close: svg('M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z'),
		check: svg('M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z'),
		plus: svg('M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z'),
		minus: svg('M19 13H5v-2h14v2z'),
		nocolor: svg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 0 1 6.32 12.9L7.1 5.68A7.96 7.96 0 0 1 12 4zM4 12c0-1.85.63-3.55 1.68-4.9L16.9 18.32A8 8 0 0 1 4 12z', true) // (DText)
	});
})(window.DText);;

/* ---- langs/pt_br.js ---- */
/**
 * Português (Brasil). Chaves em inglês.
 * Novas chaves são acrescentadas conforme as fases forem implementadas.
 */
DText.i18n.add('pt_br', {
	'Rich text editor': 'Editor de texto',
	'Type something': 'Digite algo',

	// Formatação
	'Bold': 'Negrito',
	'Italic': 'Itálico',
	'Underline': 'Sublinhado',
	'Strike through': 'Tachado',
	'Superscript': 'Sobrescrito',
	'Subscript': 'Subscrito',
	'Font family': 'Fonte',
	'Font size': 'Tamanho da fonte',
	'Text color': 'Cor do texto',
	'Background color': 'Cor de fundo',
	'Clear formatting': 'Limpar formatação',
	'Copy format': 'Copiar formatação',
	'Line height': 'Altura da linha',
	'Insert class': 'Aplicar classe',

	// Blocos
	'Paragraph': 'Parágrafo',
	'Heading 1': 'Título 1',
	'Heading 2': 'Título 2',
	'Heading 3': 'Título 3',
	'Heading 4': 'Título 4',
	'Heading 5': 'Título 5',
	'Heading 6': 'Título 6',
	'Quote': 'Citação',
	'Code': 'Código',
	'Normal': 'Normal',
	'Insert format block': 'Formato do bloco',

	// Alinhamento / recuo / listas
	'Align': 'Alinhar',
	'Align left': 'Alinhar à esquerda',
	'Align center': 'Centralizar',
	'Align right': 'Alinhar à direita',
	'Align justify': 'Justificar',
	'Increase indent': 'Aumentar recuo',
	'Decrease indent': 'Diminuir recuo',
	'Insert unordered list': 'Lista com marcadores',
	'Insert ordered list': 'Lista numerada',
	'Default': 'Padrão',

	// Inserções
	'Insert link': 'Inserir link',
	'Edit link': 'Editar link',
	'Unlink': 'Remover link',
	'Open in new tab': 'Abrir em nova aba',
	'Remove link': 'Remover link',
	'Text to display': 'Texto exibido',
	'URL': 'Endereço (URL)',
	'Insert link (Ctrl+K)': 'Inserir link (Ctrl+K)',
	'Ex.: Leia o edital': 'Ex.: Leia o edital',
	'4 columns': '4 colunas',
	'5 columns': '5 colunas',
	'6 columns': '6 colunas',
	'Collapsible block (show/hide)': 'Recolher/expandir (mostrar e ocultar texto)',
	'Read the full story': 'Leia a notícia completa',
	'News title': 'Título da notícia',
	'No follow': 'Não seguir (nofollow)',
	'Insert image': 'Inserir imagem',
	'Image properties': 'Propriedades da imagem',
	'Insert video': 'Inserir vídeo',
	'Insert file': 'Inserir arquivo',
	'Insert table': 'Inserir tabela',
	'Insert horizontal line': 'Inserir linha horizontal',
	'Insert special character': 'Inserir caractere especial',
	'Anchor': 'Âncora',
	'Caption': 'Legenda',
	'Alternative text': 'Texto alternativo',
	'Title': 'Título',
	'Width': 'Largura',
	'Height': 'Altura',
	'Upload': 'Enviar',
	'Browse': 'Procurar',
	'Drop file here': 'Solte o arquivo aqui',
	'or click': 'ou clique',

	// Área de transferência
	'Cut': 'Recortar',
	'Copy': 'Copiar',
	'Paste': 'Colar',
	'Select all': 'Selecionar tudo',
	'Paste as HTML': 'Colar como HTML',
	'Keep': 'Manter',
	'Clean': 'Limpar',
	'Insert only text': 'Inserir apenas texto',
	'Your code is similar to HTML. Keep as HTML?': 'O conteúdo parece HTML. Manter como HTML?',
	'The pasted content is coming from a Microsoft Word/Excel document. Do you want to keep the format or clean it up?':
	'O conteúdo colado vem de um documento do Word/Excel. Deseja manter a formatação ou limpá-la?',
	'Word Paste Detected': 'Conteúdo do Word detectado',

	// Histórico / modos
	'Undo': 'Desfazer',
	'Redo': 'Refazer',
	'Undo (Ctrl+Z)': 'Desfazer (Ctrl+Z)',
	'Redo (Ctrl+Y)': 'Refazer (Ctrl+Y)',
	'Choose the size': 'Escolha o tamanho',
	'Rows': 'Linhas',
	'First row as header': '1ª linha como cabeçalho',
	'Insert row above': 'Linha acima',
	'Insert row below': 'Linha abaixo',
	'Insert column left': 'Coluna à esquerda',
	'Insert column right': 'Coluna à direita',
	'Delete row': 'Excluir linha',
	'Delete column': 'Excluir coluna',
	'Delete table': 'Excluir tabela',
	'Source code': 'Código-fonte',
	'Full size': 'Tela cheia',
	'Preview': 'Visualizar',
	'Print': 'Imprimir',

	// Diálogos genéricos
	'Ok': 'Ok',
	'Cancel': 'Cancelar',
	'Apply': 'Aplicar',
	'Padding': 'Preenchimento',
	'Insert file (PDF, ZIP)': 'Inserir arquivo (PDF, ZIP)',
	'Edit file': 'Editar arquivo',
	'Remove file': 'Remover arquivo',
	'File': 'Arquivo',
	'Name': 'Nome',
	'Description': 'Descrição',
	'Optional': 'Opcional',
	'Ex.: Edital 2027': 'Ex.: Edital 2027',
	'Choose file': 'Escolher arquivo',
	'Replace file': 'Trocar arquivo',
	'Current file': 'Arquivo atual',
	'No file chosen (%s)': 'Nenhum arquivo escolhido (%s)',
	'Allowed: %s · maximum %s': 'Permitidos: %s · máximo %s',
	'Only these file types are allowed: %s': 'Só são permitidos arquivos: %s',
	'The file content does not match its extension': 'O conteúdo do arquivo não corresponde à extensão',
	'File too large (maximum %s)': 'Arquivo grande demais (máximo %s)',
	'Choose a file': 'Escolha um arquivo',
	'Uploading…': 'Enviando…',
	'Upload failed': 'Falha no envio',
	'The server did not return the file address': 'O servidor não devolveu o endereço do arquivo',
	'File upload is not configured (fileUpload or fileUploadUrl option)': 'O envio de arquivos não está configurado (opção fileUpload ou fileUploadUrl)',
	'Download': 'Baixar',
	'Insert YouTube video': 'Inserir vídeo do YouTube',
	'Edit video': 'Editar vídeo',
	'Remove video': 'Remover vídeo',
	'YouTube video': 'Vídeo do YouTube',
	'YouTube video address': 'Endereço do vídeo no YouTube',
	'Paste the video link (Share → Copy) or the embed code': 'Cole o link do vídeo (Compartilhar → Copiar) ou o código de incorporação',
	'This is not a valid YouTube address': 'Este não é um endereço válido do YouTube',
	'Starts at': 'Começa em',
	'Full width': 'Largura total',
	'The browser blocked the new tab': 'O navegador bloqueou a nova aba (permita pop-ups para este site)',
	'Tight': 'Justo',
	'Half line': '½ linha',
	'One line': '1 linha',
	'%s line': '%s linha',
	'%s lines': '%s linhas',
	'Save': 'Salvar',
	'Delete': 'Excluir',
	'Close': 'Fechar',
	'Yes': 'Sim',
	'No': 'Não',
	'Edit': 'Editar',
	'Remove': 'Remover',
	'Replace': 'Substituir',

	// Interface (fase 2)
	'Toolbar': 'Barra de ferramentas',
	'More': 'Mais',
	'Tools': 'Ferramentas',
	'More options': 'Mais opções',
	'Message': 'Mensagem',
	'Confirm': 'Confirmar',
	'Prompt': 'Informe',
	'Increase': 'Aumentar',
	'Decrease': 'Diminuir',
	'Color': 'Cor',
	'Text': 'Texto',
	'Background': 'Fundo',
	'Remove color': 'Remover cor',
	'Recent colors': 'Cores recentes',
	'Custom color': 'Cor personalizada',
	'Hex or rgb color': 'Cor em hex ou rgb',
	'Size': 'Tamanho',
	'Lines': 'Linhas',

	// Fase 4
	'Highlight': 'Marca-texto',
	'Inline code': 'Código em linha',
	'Change case': 'Maiúsculas/minúsculas',
	'UPPERCASE': 'MAIÚSCULAS',
	'lowercase': 'minúsculas',
	'Title Case': 'Primeira Letra Maiúscula',
	'Sentence case': 'Primeira letra da frase',
	'Task list': 'Lista de tarefas',
	'Pull quote': 'Citação em destaque',
	'Quote text': 'Texto da citação',
	'Author': 'Autor',
	'Add author': 'Adicionar autor',
	'Remove author': 'Remover autor',
	'Remove quote': 'Remover citação',
	'Callout box': 'Caixa de destaque',
	'Information': 'Informação',
	'Warning': 'Aviso',
	'Success': 'Sucesso',
	'Danger': 'Perigo',
	'Tip': 'Dica',
	'Remove box': 'Remover caixa',
	'Columns': 'Colunas',
	'2 columns': '2 colunas',
	'3 columns': '3 colunas',
	'Remove columns': 'Remover colunas',
	'Disc': 'Disco',
	'Circle': 'Círculo',
	'Square': 'Quadrado',
	'Search': 'Buscar',
	'Nothing found': 'Nada encontrado',
	'Lead': 'Destaque (lead)',
	'Small': 'Pequeno',
	'Muted': 'Discreto',
	'Type': 'Tipo',
	'Font': 'Fonte',
	'Decrease font size': 'Diminuir fonte (A−)',
	'Increase font size': 'Aumentar fonte (A+)',

	// Imagens e galeria
	'Image URL': 'URL da imagem',
	'Describes the image for accessibility and search engines': 'Descreve a imagem para leitores de tela e buscadores',
	'Left (text around)': 'Esquerda (texto em volta)',
	'Right (text around)': 'Direita (texto em volta)',
	'Empty: natural size (up to the full width)': 'Vazio: tamanho natural (até a largura toda)',
	'Remove image': 'Remover imagem',
	'Insert gallery': 'Inserir galeria',
	'Edit gallery': 'Editar galeria',
	'Remove gallery': 'Remover galeria',
	'Gallery': 'Galeria',
	'Photo gallery': 'Galeria de Fotos',
	'Font size (px)': 'Tamanho do texto (px)',
	'View gallery': 'Ver galeria',
	'Gallery name': 'Nome da galeria',
	'Ex.: Flood downtown': 'Ex.: Enchente no centro',
	'Cover': 'Capa',
	'Cover image URL': 'URL da capa',
	'Empty: the first photo is the cover': 'Vazio: a 1ª foto é a capa',
	'Choose cover': 'Escolher capa',
	'No cover yet': 'Sem capa ainda',
	'Photos': 'Fotos',
	'Photo URL': 'URL da foto',
	'Add photos': 'Adicionar fotos',
	'Add': 'Adicionar',
	'No photos yet': 'Nenhuma foto ainda — use "Adicionar fotos" ou cole uma URL',
	'Add at least one photo': 'Adicione pelo menos uma foto',
	'Move left': 'Mover para a esquerda',
	'Move right': 'Mover para a direita',
	'Use as cover': 'Usar como capa',
	'Remove photo': 'Remover foto',
	'%d photo': '%d foto',
	'%d photos': '%d fotos',
	'Insert': 'Inserir',
	'Select images': 'Selecionar imagens',
	'Select': 'Selecionar',
	'Original size': 'Tamanho original',
	'Desktop': 'Computador',
	'Tablet': 'Tablet',
	'Mobile': 'Celular',

	// Status
	'Chars: %d': 'Caracteres: %d',
	'Words: %d': 'Palavras: %d',

	// Imprimir, colar
	'Print (Ctrl+P)': 'Imprimir (Ctrl+P)',
	'The pasted content has formatting. What do you want to do?': 'O conteúdo colado tem formatação. O que você quer fazer?',
	'Keep formatting': 'Manter formatação',
	'colors, sizes and styles of the source': 'cores, tamanhos e estilos da origem',
	'Clean formatting': 'Limpar formatação',
	'keeps bold, italic, links, lists, headings and tables': 'mantém negrito, itálico, links, listas, títulos e tabelas',
	'Text only': 'Só texto',
	'no formatting at all': 'sem nenhuma formatação',
	'Remember my choice while editing': 'Lembrar minha escolha durante a edição',
	'To add an image use the "Insert image" button': 'Para adicionar uma imagem, use o botão "Inserir imagem"',
	'Cut (Ctrl+X)': 'Recortar (Ctrl+X)',
	'Copy (Ctrl+C)': 'Copiar (Ctrl+C)',
	'Paste (Ctrl+V; Ctrl+Shift+V = plain text)': 'Colar (Ctrl+V; Ctrl+Shift+V = só texto)',
	'Your browser blocked the button. Use Ctrl+V (or Ctrl+Shift+V for plain text)': 'O navegador bloqueou o botão. Use Ctrl+V (ou Ctrl+Shift+V para só texto)',

	// Código-fonte, tela cheia
	'HTML source code': 'Código-fonte HTML',
	'Unsafe code (scripts, events, javascript: links) was removed': 'Código inseguro (scripts, eventos, links javascript:) foi removido',
	'Source code (Ctrl+Shift+U)': 'Código-fonte (Ctrl+Shift+U)',
	'Exit full size (Esc)': 'Sair da tela cheia (Esc)',
	'Full size (Ctrl+Shift+F)': 'Tela cheia (Ctrl+Shift+F)',

	// Barra de status, limites
	'Selection': 'Seleção',
	'word': 'palavra',
	'words': 'palavras',
	'character': 'caractere',
	'characters': 'caracteres',
	'%d min read': '%d min de leitura',
	'Characters without spaces: %d': 'Caracteres sem espaços: %d',
	'paragraph': 'parágrafo',
	'paragraphs': 'parágrafos',
	'HTML size: %d': 'Tamanho do HTML: %d',
	'body': 'corpo',
	'Select this element': 'Selecionar este elemento',
	'Element path': 'Caminho do elemento',
	'About DText': 'Sobre o DText',
	'WYSIWYG editor in pure HTML, CSS and JavaScript, made for writing news.': 'Editor WYSIWYG em HTML, CSS e JavaScript puros, feito para escrever notícias.',
	'Conceived by %s. MIT License.': 'Idealizado por %s. Licença MIT.',
	'Shortcuts': 'Atalhos',
	'plain text': 'só texto',
	'source': 'código-fonte',
	'full size': 'tela cheia',
	'print': 'imprimir',
	'byte of HTML': 'byte de HTML',
	'bytes of HTML': 'bytes de HTML',
	'Limit of %s %s: only %s left': 'Limite de %s %s: faltam só %s',
	'Limit of %s %s reached': 'Limite de %s %s atingido',
	'The pasted content is too long.': 'O conteúdo colado é grande demais.',
	'Over the limit by %s': 'Acima do limite em %s',
	'%s left': 'Faltam %s',
	'The text is over the limit by %s %s. Reduce it before saving.': 'O texto passou do limite em %s %s. Reduza antes de salvar.',

	// Tabelas (fase 8)
	'Merge cells': 'Mesclar células',
	'Split cell': 'Dividir célula',
	'Delete rows': 'Excluir linhas',
	'Delete columns': 'Excluir colunas',
	'%d cells': '%d células',
	'Anchor name': 'Nome da âncora',
	'Remove anchor': 'Remover âncora',
	'Link to it with: %s': 'Para criar um link até aqui, use: %s',
	'Empty name removes the anchor': 'Nome vazio remove a âncora',
	'Place the cursor in the heading or paragraph that will receive the anchor': 'Coloque o cursor no título ou parágrafo que vai receber a âncora',
	'Unsupported file type. Allowed: %s': 'Tipo de arquivo não permitido. Aceitos: %s',
	'File too large (%s). Maximum: %s': 'Arquivo grande demais (%s). Máximo: %s',
	'Upload failed: HTTP %d': 'Falha no envio: HTTP %d',
	'Upload failed: network error': 'Falha no envio: erro de rede',
	'Drag the photos here or click to choose': 'Arraste as fotos para cá ou clique para escolher',
	'Drag the photo here or click to choose': 'Arraste a foto para cá ou clique para escolher',
	'up to %s': 'até %s',
	'large photos are reduced to %d px': 'fotos grandes são reduzidas para %d px',
	'Sending…': 'Enviando…',
	'Sending… %d%': 'Enviando… %d%',
	'Sent': 'Enviada',
	'Description (alt)': 'Descrição (alt)',
	'Send photos': 'Enviar fotos',
	'Send image': 'Enviar imagem',
	'Find': 'Buscar',
	'Replace with': 'Substituir por',
	'Replace all': 'Substituir tudo',
	'Match case': 'Diferenciar maiúsculas',
	'Whole word': 'Palavra inteira',
	'Previous (Shift+Enter)': 'Anterior (Shift+Enter)',
	'Next (Enter)': 'Próximo (Enter)',
	'Close (Esc)': 'Fechar (Esc)',
	'%d of %d': '%d de %d',
	'No results': 'Nenhum resultado',
	'%d replacements': '%d substituições',
	'Find and replace (Ctrl+F)': 'Buscar e substituir (Ctrl+F)',
	'Anchor "%s" not found in the text': 'Âncora "%s" não encontrada no texto'
});;

/* ---- langs/en.js ---- */
/**
 * English. As chaves já estão em inglês; aqui só entram textos que diferem da chave.
 */
DText.i18n.add('en', {
	'Strike through': 'Strikethrough'
});
