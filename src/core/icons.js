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
})(window.DText);
