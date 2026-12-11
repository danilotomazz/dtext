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
})(window.DText);
