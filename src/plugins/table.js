/**
 * Plugin "table": inserir tabela escolhendo linhas × colunas.
 *
 *   editor.execCommand('inserttable', { rows: 3, cols: 4, header: true });
 *
 * Botão: grade para escolher o formato passando o mouse (até 10 × 10) ou campos Linhas/Colunas para qualquer tamanho
 * (até 50 × 20), com "1ª linha como cabeçalho".
 * HTML (estilos inline, aparece igual no site sem o CSS do DText):
 *   <table class="dt-table" style="…"><thead><tr><th style="…">…</th></tr></thead><tbody><tr><td style="…"><br></td>…</tr></tbody></table>
 * Na tabela: Tab / Shift+Tab andam entre as células (Tab na última cria uma linha); clicar abre um popup para
 * inserir/remover linhas e colunas ou remover a tabela.
 *
 * Fase 8:
 *   - selecionar várias células arrastando o mouse (ou clique + Shift+clique); Delete esvazia; Esc cancela;
 *   - mesclar as células selecionadas (colspan/rowspan; o texto de todas é juntado) e dividir uma célula mesclada;
 *   - inserir/remover linhas e colunas respeita células mescladas (mapa da tabela: editor.table.matrix(t));
 *     com várias células selecionadas, insere/remove tantas linhas/colunas quanto a seleção;
 *   - redimensionar colunas arrastando a borda entre elas (larguras em % num <colgroup>); a borda da direita muda a largura da tabela.
 *
 *   editor.execCommand('table', 'merge' | 'split' | 'rowAbove' | 'rowBelow' | 'colLeft' | 'colRight' | 'delRow' | 'delCol' | 'delTable' | 'clear');
 *   editor.table.select(célulaA, célulaB)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	var GRID = 10;
	var MAX_ROWS = 50;
	var MAX_COLS = 20;
	var TABLE_STYLE = 'width:100%;border-collapse:collapse;margin:0 0 1em;';
	var TD_STYLE = 'border:1px solid #d0d7de;padding:6px 8px;vertical-align:top;';
	var TH_STYLE = 'border:1px solid #d0d7de;padding:6px 8px;vertical-align:top;background:#f6f8fa;font-weight:bold;text-align:left;';

	function cell(doc, tag) {
		var c = doc.createElement(tag);
		c.setAttribute('style', tag === 'th' ? TH_STYLE : TD_STYLE);
		c.appendChild(doc.createElement('br'));
		return c;
	}

	function build(doc, rows, cols, header) {
		var t = doc.createElement('table');
		t.className = 'dt-table';
		t.setAttribute('style', TABLE_STYLE);
		var r;
		var c;
		if (header) {
			var thead = doc.createElement('thead');
			var tr = doc.createElement('tr');
			for (c = 0; c < cols; c++) {
				tr.appendChild(cell(doc, 'th'));
			}
			thead.appendChild(tr);
			t.appendChild(thead);
			rows--;
		}
		var tbody = doc.createElement('tbody');
		for (r = 0; r < rows; r++) {
			var row = doc.createElement('tr');
			for (c = 0; c < cols; c++) {
				row.appendChild(cell(doc, 'td'));
			}
			tbody.appendChild(row);
		}
		t.appendChild(tbody);
		return t;
	}

	function clamp(n, max) {
		n = parseInt(n, 10);
		return Math.max(1, Math.min(max, isNaN(n) ? 1 : n));
	}

	/* ------------------------------------------------------------------ */
	/* Mapa da tabela: posição real de cada célula, contando colspan/rowspan */
	/* ------------------------------------------------------------------ */

	/** {m: [[célula por linha/coluna]], pos: Map célula → {r, c, rs, cs}, width} */
	function matrix(t) {
		var m = [];
		var pos = new Map();
		var width = 0;
		Array.prototype.forEach.call(t.rows, function (tr, r) {
			m[r] = m[r] || [];
			var c = 0;
			Array.prototype.forEach.call(tr.cells, function (td) {
				while (m[r][c]) {
					c++;
				}
				var rs = Math.max(1, parseInt(td.getAttribute('rowspan'), 10) || 1);
				var cs = Math.max(1, parseInt(td.getAttribute('colspan'), 10) || 1);
				pos.set(td, { r: r, c: c, rs: rs, cs: cs });
				for (var i = 0; i < rs; i++) {
					m[r + i] = m[r + i] || [];
					for (var j = 0; j < cs; j++) {
						m[r + i][c + j] = td;
					}
				}
				c += cs;
				width = Math.max(width, c);
			});
		});
		return { m: m, pos: pos, width: width, height: t.rows.length };
	}

	function setSpan(td, attr, n) {
		if (n > 1) {
			td.setAttribute(attr, String(n));
		} else {
			td.removeAttribute(attr);
		}
	}

	/** Insere a célula na linha r, antes da 1ª célula que começa na coluna k ou depois */
	function placeCell(t, mx, r, k, td) {
		var tr = t.rows[r];
		var ref = null;
		for (var i = 0; i < tr.cells.length; i++) {
			var p = mx.pos.get(tr.cells[i]);
			if (p && p.c >= k) {
				ref = tr.cells[i];
				break;
			}
		}
		tr.insertBefore(td, ref);
		return td;
	}

	function isEmptyCell(td) {
		return !td.textContent.replace(/[\s ﻿]/g, '') && !td.querySelector('img,iframe,table,input');
	}

	DText.plugins.add('table', function (editor) {
		var doc = editor.doc;
		var s = editor.s;

		var cellOf = function (n) {
			return n ? dom.closest(n, ['td', 'th'], editor.area) : null;
		};
		var tableOf = function (n) {
			return n ? dom.closest(n, 'table', editor.area) : null;
		};
		var tagFor = function (t, r) {
			var tr = t.rows[r];
			return tr && tr.parentNode.tagName === 'THEAD' ? 'th' : 'td';
		};

		editor.registerCommand('inserttable', {
			exec: function (cmd, value) {
				value = value || {};
				var rows = clamp(value.rows || 2, MAX_ROWS);
				var cols = clamp(value.cols || 2, MAX_COLS);
				var header = !!value.header && rows > 1;
				var t = build(doc, rows, cols, header);
				H.insertBlock(editor, t, value._range);
				s.setCursorIn(t.querySelector('th,td'), true);
				return t;
			}
		});

		/* ---------------- Seleção de várias células ---------------- */

		var selected = [];   // células selecionadas
		var anchor = null;   // célula onde a seleção começou

		function clearSelection() {
			selected.forEach(function (td) {
				td.classList.remove('dt-cell-selected');
				if (!td.getAttribute('class')) {
					td.removeAttribute('class');
				}
			});
			selected = [];
			editor.area.classList.remove('dt-table-selecting');
		}

		/** Retângulo entre duas células, ampliado para conter as células mescladas inteiras */
		function rectBetween(a, b) {
			var t = tableOf(a);
			var mx = matrix(t);
			var pa = mx.pos.get(a);
			var pb = mx.pos.get(b);
			var r1 = Math.min(pa.r, pb.r);
			var c1 = Math.min(pa.c, pb.c);
			var r2 = Math.max(pa.r + pa.rs - 1, pb.r + pb.rs - 1);
			var c2 = Math.max(pa.c + pa.cs - 1, pb.c + pb.cs - 1);
			var changed = true;
			while (changed) {
				changed = false;
				for (var r = r1; r <= r2; r++) {
					for (var c = c1; c <= c2; c++) {
						var p = mx.m[r] && mx.m[r][c] && mx.pos.get(mx.m[r][c]);
						if (!p) {
							continue;
						}
						if (p.r < r1) { r1 = p.r; changed = true; }
						if (p.c < c1) { c1 = p.c; changed = true; }
						if (p.r + p.rs - 1 > r2) { r2 = p.r + p.rs - 1; changed = true; }
						if (p.c + p.cs - 1 > c2) { c2 = p.c + p.cs - 1; changed = true; }
					}
				}
			}
			var cells = [];
			for (var rr = r1; rr <= r2; rr++) {
				for (var cc = c1; cc <= c2; cc++) {
					var td = mx.m[rr] && mx.m[rr][cc];
					if (td && cells.indexOf(td) === -1) {
						cells.push(td);
					}
				}
			}
			return { table: t, r1: r1, c1: c1, r2: r2, c2: c2, cells: cells, mx: mx };
		}

		function selectRect(a, b) {
			clearSelection();
			var rect = rectBetween(a, b);
			if (rect.cells.length < 2) {
				return rect;
			}
			selected = rect.cells;
			selected.forEach(function (td) {
				td.classList.add('dt-cell-selected');
			});
			editor.area.classList.add('dt-table-selecting');
			return rect;
		}

		/** Células que as operações usam: a seleção, ou a célula do cursor */
		function currentRect(c) {
			if (selected.length > 1 && tableOf(selected[0]) === tableOf(c)) {
				return rectBetween(selected[0], selected[selected.length - 1]);
			}
			return rectBetween(c, c);
		}

		var dragging = false;
		editor.events.on('mousedown.dttable', function (e) {
			if (e.button !== 0) {
				return;
			}
			var c = cellOf(e.target);
			if (e.shiftKey && c && anchor && tableOf(anchor) === tableOf(c) && anchor !== c) {
				selectRect(anchor, c);
				return false;
			}
			clearSelection();
			anchor = c;
			dragging = !!c;
		});
		var onMove = function (e) {
			if (!dragging || !anchor || !(e.buttons & 1)) {
				return;
			}
			var c = cellOf(e.target);
			if (c && c !== anchor && tableOf(c) === tableOf(anchor)) {
				selectRect(anchor, c);
				// o navegador não precisa mostrar a seleção de texto por cima
				var r = doc.createRange();
				r.selectNodeContents(c);
				r.collapse(false);
				s.select(r);
			} else if (c === anchor && selected.length) {
				clearSelection();
			}
		};
		var onUp = function () {
			dragging = false;
		};
		editor.area.addEventListener('mousemove', onMove);
		doc.addEventListener('mouseup', onUp);

		// apagar com várias células selecionadas: esvazia as células
		editor.events.on('keydown.dttablesel', function (e) {
			if (!selected.length) {
				return;
			}
			if (e.key === 'Backspace' || e.key === 'Delete') {
				editor.execCommand('table', { op: 'clear' });
				return false;
			}
			if (e.key === 'Escape') {
				clearSelection();
				return false;
			}
			if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 || e.key === 'Enter') {
				clearSelection();
			}
		});
		editor.events.on('beforeGetValue.dttable', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-cell-selected'), function (td) {
				td.classList.remove('dt-cell-selected');
				if (!td.getAttribute('class')) {
					td.removeAttribute('class');
				}
			});
		});
		editor.events.on('afterSetValue.dttable', function () {
			selected = [];
			anchor = null;
		});

		/* ---------------- Operações ---------------- */

		function addRows(c, before) {
			var rect = currentRect(c);
			var t = rect.table;
			// com várias células selecionadas, tantas linhas quanto a seleção; senão, uma
			var count = selected.length > 1 ? rect.r2 - rect.r1 + 1 : 1;
			var first = null;
			for (var n = 0; n < count; n++) {
				var mx = matrix(t);
				var at = before ? rect.r1 : rect.r2 + 1 + n; // índice da linha nova
				var refTr = t.rows[Math.min(at, mx.height - 1)];
				var sec = refTr.parentNode;
				var inHead = sec.tagName === 'THEAD';
				var tr = doc.createElement('tr');
				var done = [];
				for (var k = 0; k < mx.width; k++) {
					var x = at < mx.height ? mx.m[at][k] : null;
					var p = x && mx.pos.get(x);
					if (p && p.r < at) {
						// célula de cima atravessa a linha nova: estica
						if (done.indexOf(x) === -1) {
							setSpan(x, 'rowspan', p.rs + 1);
							done.push(x);
						}
						k += p.cs - 1;
					} else {
						tr.appendChild(cell(doc, inHead && before ? 'th' : 'td'));
					}
				}
				if (at >= mx.height) {
					sec.appendChild(tr);
				} else if (inHead && !before) {
					var body = t.tBodies[0] || t.appendChild(doc.createElement('tbody'));
					body.insertBefore(tr, body.firstChild);
				} else {
					refTr.parentNode.insertBefore(tr, refTr);
				}
				first = first || tr;
				if (before) {
					rect.r1++;
					rect.r2++;
				}
			}
			var target = first && first.cells[0];
			if (target) {
				s.setCursorIn(target, true);
			}
		}

		function addCols(c, before) {
			var rect = currentRect(c);
			var t = rect.table;
			var count = selected.length > 1 ? rect.c2 - rect.c1 + 1 : 1;
			var mine = null;
			for (var n = 0; n < count; n++) {
				var mx = matrix(t);
				var k = before ? rect.c1 : rect.c2 + 1;
				var done = [];
				for (var r = 0; r < mx.height; r++) {
					var x = k < mx.width ? mx.m[r][k] : null;
					var p = x && mx.pos.get(x);
					if (p && p.c < k) {
						if (done.indexOf(x) === -1) {
							setSpan(x, 'colspan', p.cs + 1);
							done.push(x);
						}
					} else if (!p || p.r === r || !x) {
						var nc = placeCell(t, mx, r, k, cell(doc, tagFor(t, r)));
						if (r === rect.r1) {
							mine = mine || nc;
						}
					} else {
						// coluna nova atravessando célula mesclada na vertical: célula própria nesta linha
						placeCell(t, mx, r, k, cell(doc, tagFor(t, r)));
					}
				}
				if (before) {
					rect.c1++;
					rect.c2++;
				} else {
					rect.c2++;
				}
			}
			if (mine) {
				s.setCursorIn(mine, true);
			}
		}

		function delRows(c) {
			var rect = currentRect(c);
			var t = rect.table;
			if (rect.r2 - rect.r1 + 1 >= t.rows.length) {
				return delTable(c);
			}
			for (var r = rect.r2; r >= rect.r1; r--) {
				var mx = matrix(t);
				var tr = t.rows[r];
				var done = [];
				for (var k = 0; k < mx.width; k++) {
					var x = mx.m[r][k];
					var p = x && mx.pos.get(x);
					if (!p || done.indexOf(x) !== -1) {
						continue;
					}
					done.push(x);
					if (p.rs > 1) {
						setSpan(x, 'rowspan', p.rs - 1);
						if (p.r === r) {
							// a célula começa na linha removida: desce para a próxima
							placeCell(t, mx, r + 1, p.c, x);
						}
					}
				}
				var sec = tr.parentNode;
				dom.remove(tr);
				if (!sec.rows.length) {
					dom.remove(sec);
				}
			}
			var row = t.rows[Math.min(rect.r1, t.rows.length - 1)];
			s.setCursorIn(row.cells[0], true);
		}

		function delCols(c) {
			var rect = currentRect(c);
			var t = rect.table;
			if (rect.c2 - rect.c1 + 1 >= matrix(t).width) {
				return delTable(c);
			}
			for (var k = rect.c2; k >= rect.c1; k--) {
				var mx = matrix(t);
				var done = [];
				for (var r = 0; r < mx.height; r++) {
					var x = mx.m[r][k];
					if (!x || done.indexOf(x) !== -1) {
						continue;
					}
					done.push(x);
					var p = mx.pos.get(x);
					if (p.cs > 1) {
						setSpan(x, 'colspan', p.cs - 1);
					} else {
						dom.remove(x);
					}
				}
			}
			// colunas com largura definida (redimensionadas): tira a <col> correspondente
			var cg = t.querySelector('colgroup');
			if (cg) {
				dom.remove(cg);
			}
			var first = t.rows[0].cells[0];
			s.setCursorIn(first, true);
		}

		function delTable(c) {
			var t = tableOf(c);
			var p = H.emptyBlock(editor);
			t.parentNode.replaceChild(p, t);
			clearSelection();
			s.setCursorIn(p, true);
		}

		function merge(c) {
			var rect = currentRect(c);
			if (rect.cells.length < 2) {
				return false;
			}
			var main = rect.mx.m[rect.r1][rect.c1];
			rect.cells.forEach(function (td) {
				if (td === main) {
					return;
				}
				if (!isEmptyCell(td)) {
					if (isEmptyCell(main)) {
						main.innerHTML = '';
					} else {
						main.appendChild(doc.createElement('br'));
					}
					while (td.firstChild) {
						main.appendChild(td.firstChild);
					}
				}
				dom.remove(td);
			});
			setSpan(main, 'colspan', rect.c2 - rect.c1 + 1);
			setSpan(main, 'rowspan', rect.r2 - rect.r1 + 1);
			// linhas que ficaram sem células: tira e diminui o rowspan de quem as atravessava
			Array.prototype.slice.call(rect.table.rows).forEach(function (tr) {
				if (!tr.cells.length) {
					var mx = matrix(rect.table);
					var r = tr.rowIndex;
					var done = [];
					(mx.m[r] || []).forEach(function (x) {
						if (x && done.indexOf(x) === -1) {
							done.push(x);
							setSpan(x, 'rowspan', mx.pos.get(x).rs - 1);
						}
					});
					dom.remove(tr);
				}
			});
			clearSelection();
			s.setCursorIn(main, false);
			return true;
		}

		function split(c) {
			var t = tableOf(c);
			var mx = matrix(t);
			var p = mx.pos.get(c);
			if (!p || (p.rs === 1 && p.cs === 1)) {
				return false;
			}
			c.removeAttribute('rowspan');
			c.removeAttribute('colspan');
			// de baixo para cima e da direita para a esquerda, para as posições continuarem válidas
			for (var r = p.r; r < p.r + p.rs; r++) {
				for (var k = p.c + p.cs - 1; k >= p.c; k--) {
					if (r === p.r && k === p.c) {
						continue;
					}
					var nc = cell(doc, c.tagName.toLowerCase());
					placeCell(t, matrix(t), r, k, nc);
				}
			}
			clearSelection();
			s.setCursorIn(c, true);
			return true;
		}

		function clearCells(c) {
			var rect = currentRect(c);
			rect.cells.forEach(function (td) {
				td.innerHTML = '';
				td.appendChild(doc.createElement('br'));
			});
			s.setCursorIn(rect.cells[0], true);
		}

		var ops = {
			rowAbove: function (c) { addRows(c, true); },
			rowBelow: function (c) { addRows(c, false); },
			colLeft: function (c) { addCols(c, true); },
			colRight: function (c) { addCols(c, false); },
			delRow: delRows,
			delCol: delCols,
			delTable: delTable,
			merge: merge,
			split: split,
			clear: clearCells
		};

		editor.registerCommand('table', {
			exec: function (cmd, value) {
				var op = value && typeof value === 'object' ? value.op : value;
				var c = (value && value.target) || (selected[0] || cellOf(s.current()));
				if (c && ops[op]) {
					editor.popup.close(true);
					return ops[op](c);
				}
			}
		});

		/* ---------------- Redimensionar colunas ---------------- */

		var EDGE = 5;
		var resizing = null;

		/** Borda direita de célula perto do ponteiro? → {table, col} */
		function edgeAt(e) {
			var td = cellOf(e.target);
			if (!td || editor.isReadOnly) {
				return null;
			}
			var rect = td.getBoundingClientRect();
			var t = tableOf(td);
			var mx = matrix(t);
			var p = mx.pos.get(td);
			if (e.clientX >= rect.right - EDGE && e.clientX <= rect.right + 1) {
				return { table: t, col: p.c + p.cs - 1, mx: mx };
			}
			if (e.clientX <= rect.left + EDGE && p.c > 0) {
				return { table: t, col: p.c - 1, mx: mx };
			}
			return null;
		}

		/** Garante <colgroup> com as larguras atuais em % */
		function ensureCols(t, mx) {
			var cg = t.querySelector(':scope > colgroup');
			var total = t.getBoundingClientRect().width || 1;
			if (!cg || cg.children.length !== mx.width) {
				if (cg) {
					dom.remove(cg);
				}
				// larguras medidas na 1ª linha com células simples em cada coluna
				var widths = [];
				for (var k = 0; k < mx.width; k++) {
					var w = 0;
					for (var r = 0; r < mx.height; r++) {
						var x = mx.m[r][k];
						if (x && mx.pos.get(x).cs === 1) {
							w = x.getBoundingClientRect().width;
							break;
						}
					}
					widths.push(w || total / mx.width);
				}
				cg = doc.createElement('colgroup');
				widths.forEach(function (w) {
					var col = doc.createElement('col');
					col.setAttribute('style', 'width:' + (w / total * 100).toFixed(2) + '%');
					cg.appendChild(col);
				});
				t.insertBefore(cg, t.firstChild);
			}
			return cg;
		}

		var onHover = function (e) {
			if (resizing || dragging) {
				return;
			}
			editor.area.classList.toggle('dt-col-resize', !!edgeAt(e));
		};
		editor.area.addEventListener('mousemove', onHover);

		editor.events.on('mousedown.dttableresize', function (e) {
			var edge = e.button === 0 && edgeAt(e);
			if (!edge) {
				return;
			}
			var t = edge.table;
			var cg = ensureCols(t, edge.mx);
			var cols = Array.prototype.slice.call(cg.children);
			var total = t.getBoundingClientRect().width;
			var pct = cols.map(function (col) {
				return parseFloat(col.style.width) || 100 / cols.length;
			});
			resizing = { table: t, cols: cols, pct: pct, i: edge.col, x: e.clientX, total: total, tableW: parseFloat(t.style.width) || 100 };
			editor.history && editor.history.snapshot();
			editor.area.classList.add('dt-col-resize');
			dragging = false;
			anchor = null;
			return false;
		});
		var onResizeMove = function (e) {
			if (!resizing) {
				return;
			}
			var R = resizing;
			var d = (e.clientX - R.x) / R.total * 100;
			var i = R.i;
			if (i < R.cols.length - 1) {
				// entre duas colunas: uma cresce, a outra diminui
				var a = Math.max(3, Math.min(R.pct[i] + R.pct[i + 1] - 3, R.pct[i] + d));
				R.cols[i].style.width = a.toFixed(2) + '%';
				R.cols[i + 1].style.width = (R.pct[i] + R.pct[i + 1] - a).toFixed(2) + '%';
			} else {
				// borda da direita: largura da tabela
				var w = Math.max(20, Math.min(100, R.tableW + d * R.tableW / 100));
				R.table.style.width = w.toFixed(1) + '%';
			}
		};
		var onResizeUp = function () {
			if (!resizing) {
				return;
			}
			resizing = null;
			editor.area.classList.remove('dt-col-resize');
			editor.synchronize();
			editor.history && editor.history.snapshot();
		};
		doc.addEventListener('mousemove', onResizeMove);
		doc.addEventListener('mouseup', onResizeUp);

		/* ---------------- Popup ---------------- */

		var openPopup = function (c) {
			var bar = dom.create('div', { class: 'dt-table-popup' }, null, doc);
			var t = tableOf(c);
			var p = matrix(t).pos.get(c);
			var multi = selected.length > 1;
			var items = [
				['rowAbove', 'Insert row above'], ['rowBelow', 'Insert row below'], '|',
				['colLeft', 'Insert column left'], ['colRight', 'Insert column right'], '|'
			];
			if (multi) {
				items.push(['merge', 'Merge cells']);
			}
			if (p && (p.rs > 1 || p.cs > 1)) {
				items.push(['split', 'Split cell']);
			}
			if (multi || (p && (p.rs > 1 || p.cs > 1))) {
				items.push('|');
			}
			items.push(['delRow', multi ? 'Delete rows' : 'Delete row'], ['delCol', multi ? 'Delete columns' : 'Delete column'], ['delTable', 'Delete table']);
			items.forEach(function (it) {
				if (it === '|') {
					bar.appendChild(dom.create('span', { class: 'dt-separator' }, null, doc));
					return;
				}
				var b = dom.create('button', {
					type: 'button',
					class: 'dt-button' + (it[0] === 'delTable' ? ' dt-button-danger' : '') + (it[0] === 'merge' ? ' dt-button-primary' : ''),
					title: editor.i18n(it[1])
				}, editor.i18n(it[1]), doc);
				b.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				b.addEventListener('click', function () {
					editor.execCommand('table', { op: it[0], target: c });
				});
				bar.appendChild(b);
			});
			if (multi) {
				bar.insertBefore(dom.create('span', { class: 'dt-table-popup-info' }, editor.i18n('%d cells', selected.length), doc), bar.firstChild);
			}
			editor.popup.open(t, bar, { placement: 'top-start', className: 'dt-popup-table', restoreSelection: false });
		};

		editor.events.on('mouseup.dttable', function (e) {
			if (resizing || editor.isReadOnly) {
				return;
			}
			var c = cellOf(e.target);
			if (selected.length > 1) {
				setTimeout(function () {
					openPopup(selected[0]);
				}, 0);
			} else if (c && e.button === 0) {
				openPopup(c);
			}
		});

		/* ---------------- Teclado ---------------- */

		editor.events.on('keydown.dttable', function (e) {
			if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) {
				return;
			}
			var c = cellOf(s.current());
			if (!c) {
				return;
			}
			clearSelection();
			var t = tableOf(c);
			var all = Array.prototype.slice.call(t.querySelectorAll('th,td'));
			var i = all.indexOf(c);
			var next = all[i + (e.shiftKey ? -1 : 1)];
			if (!next && !e.shiftKey) {
				var last = t.rows[t.rows.length - 1];
				addRows(last.cells[last.cells.length - 1], false);
				next = t.rows[t.rows.length - 1].cells[0];
			}
			if (next) {
				editor.popup.close(true);
				var r = doc.createRange();
				r.selectNodeContents(next);
				s.select(r);
			}
			return false;
		});

		editor.table = { matrix: matrix, select: selectRect, selected: function () { return selected.slice(); }, clearSelection: clearSelection };

		return function () {
			editor.events.off('.dttable .dttablesel .dttableresize');
			editor.area.removeEventListener('mousemove', onMove);
			editor.area.removeEventListener('mousemove', onHover);
			doc.removeEventListener('mouseup', onUp);
			doc.removeEventListener('mousemove', onResizeMove);
			doc.removeEventListener('mouseup', onResizeUp);
			clearSelection();
		};
	});

	/** Botão: grade + campos */
	DText.config.control('table', {
		command: 'inserttable',
		icon: 'table',
		tooltip: 'Insert table',
		isActive: function () {
			return false;
		},
		popup: function (editor, def, ctx) {
			var doc = editor.doc;
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var f = DText.ui.form;
			var box = dom.create('div', { class: 'dt-table-picker' }, null, doc);
			var label = dom.create('div', { class: 'dt-table-picker-label' }, editor.i18n('Choose the size'), doc);
			var grid = dom.create('div', { class: 'dt-table-grid', role: 'grid' }, null, doc);
			var cells = [];
			var rows = f.number(editor, { name: 'rows', label: 'Rows', value: 3, min: 1, max: MAX_ROWS });
			var cols = f.number(editor, { name: 'cols', label: 'Columns', value: 3, min: 1, max: MAX_COLS });
			var header = f.checkbox(editor, { name: 'header', label: 'First row as header', value: true });

			var insert = function (r, c) {
				ctx.close();
				editor.execCommand('inserttable', { rows: r, cols: c, header: header.getValue(), _range: range });
			};
			var mark = function (r, c) {
				cells.forEach(function (el) {
					el.classList.toggle('dt-on', +el.getAttribute('data-r') <= r && +el.getAttribute('data-c') <= c);
				});
				label.textContent = r && c ? r + ' × ' + c : editor.i18n('Choose the size');
			};
			for (var r = 1; r <= GRID; r++) {
				for (var c = 1; c <= GRID; c++) {
					var el = dom.create('button', {
						type: 'button', class: 'dt-table-cell', 'data-r': r, 'data-c': c,
						'aria-label': r + ' × ' + c, tabindex: '-1'
					}, null, doc);
					cells.push(el);
					grid.appendChild(el);
				}
			}
			grid.addEventListener('mouseover', function (e) {
				var t = e.target;
				if (t.classList && t.classList.contains('dt-table-cell')) {
					var rr = +t.getAttribute('data-r');
					var cc = +t.getAttribute('data-c');
					mark(rr, cc);
					rows.setValue(rr);
					cols.setValue(cc);
				}
			});
			grid.addEventListener('mouseleave', function () {
				mark(0, 0);
			});
			grid.addEventListener('click', function (e) {
				var t = e.target;
				if (t.classList && t.classList.contains('dt-table-cell')) {
					insert(+t.getAttribute('data-r'), +t.getAttribute('data-c'));
				}
			});
			var ok = dom.create('button', { type: 'button', class: 'dt-button dt-button-primary' }, editor.i18n('Insert'), doc);
			ok.addEventListener('click', function () {
				insert(clamp(rows.getValue(), MAX_ROWS), clamp(cols.getValue(), MAX_COLS));
			});
			var fields = dom.create('div', { class: 'dt-table-fields' }, [rows.el, cols.el], doc);
			box.appendChild(label);
			box.appendChild(grid);
			box.appendChild(fields);
			box.appendChild(header.el);
			box.appendChild(ok);
			return box;
		}
	});
})(window.DText);
