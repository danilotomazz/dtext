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
})(window.DText);
