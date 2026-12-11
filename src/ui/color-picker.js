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
})(window.DText);
