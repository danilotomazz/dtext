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
})(window.DText);
