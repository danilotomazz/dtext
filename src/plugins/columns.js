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
})(window.DText);
