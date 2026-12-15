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
})(window.DText);
