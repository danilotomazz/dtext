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
})(window.DText);
