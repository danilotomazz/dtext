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
})(window.DText);
