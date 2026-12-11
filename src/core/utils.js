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
})(window.DText);
