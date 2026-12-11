/**
 * DText.Selection — seleção e cursor dentro da área editável (editor.s).
 *
 *   editor.s.save();              // marca a seleção com <span data-dt-temp data-dt-marker>
 *   ... altera o DOM ...
 *   editor.s.restore();           // volta a seleção e remove os marcadores
 *   editor.s.insertHTML('<b>oi</b>');
 *   editor.s.getSelectedBlocks(); // blocos tocados pela seleção
 *
 * Eventos disparados em editor.events:
 *   changeSelection                 — a seleção mudou dentro do editor
 *   beforeInsertNode(nó) / afterInsertNode(nó) — devolver false no before cancela
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var u = DText.utils;
	var INV = dom.INVISIBLE_SPACE;

	/** Elementos onde texto só de espaços é formatação do HTML, não conteúdo */
	var NO_TEXT_PARENT = /^(UL|OL|TABLE|TBODY|THEAD|TFOOT|TR|DL)$/;

	class Selection {
		constructor(editor) {
			this.editor = editor;
			this.area = editor.area;
			this.doc = editor.doc;
			this.win = editor.win;

			var self = this;
			editor.listen(this.doc, 'selectionchange', function () {
				if (!editor.isDestroyed && self.isInsideEditor()) {
					editor.events.fire('changeSelection');
				}
			});

			// Elementos inline que só têm espaço invisível (ex.: <strong> criado com o cursor colapsado
			// e nunca preenchido) não vão para o valor final.
			editor.events.on('beforeGetValue.dtselection', function (clone) {
				var all = clone.querySelectorAll('*');
				for (var i = all.length - 1; i >= 0; i--) {
					var el = all[i];
					if (!dom.isBlock(el) && !dom.isVoid(el) && el.textContent.length &&
						dom.text(el) === '' && !el.querySelector('img,iframe,video,audio,object,embed,table,input,select,textarea,canvas,svg,br')) {
						dom.remove(el);
					}
				}
			});
		}

		/** window.getSelection() */
		get sel() {
			return this.win.getSelection();
		}

		/** Range atual (o primeiro). Se não houver seleção, um range novo no início da área. */
		get range() {
			var sel = this.sel;
			if (sel && sel.rangeCount) {
				return sel.getRangeAt(0);
			}
			var r = this.doc.createRange();
			r.setStart(this.area, 0);
			return r;
		}

		/** Seleção (ou cursor) está dentro da área editável */
		isInsideEditor() {
			var sel = this.sel;
			if (!sel || !sel.rangeCount) {
				return false;
			}
			var r = sel.getRangeAt(0);
			return dom.contains(this.area, r.startContainer) && dom.contains(this.area, r.endContainer);
		}

		isCollapsed() {
			var sel = this.sel;
			return !sel || !sel.rangeCount || sel.getRangeAt(0).collapsed;
		}

		/** Foca o editor (se o cursor estiver fora, vai para o fim do texto) */
		focus() {
			this.editor.focus();
			return this;
		}

		/** Garante seleção dentro do editor antes de operar */
		_ensure() {
			if (!this.isInsideEditor()) {
				this.focus();
			}
		}

		/** Nó onde está o cursor (início da seleção) ou null se fora do editor */
		current() {
			if (!this.isInsideEditor()) {
				return null;
			}
			var r = this.range;
			var node = r.startContainer;
			if (dom.isElement(node) && node.childNodes.length) {
				node = node.childNodes[r.startOffset] || node.childNodes[r.startOffset - 1] || node;
			}
			return node;
		}

		/** Sobe a partir do cursor procurando um elemento: closest('a'), closest(['h1','h2']), closest(fn) */
		closest(cond) {
			var node = this.current();
			return node ? dom.closest(node, cond, this.area) : null;
		}

		/** Bloco onde está o cursor (p, h1, li, td...) ou null */
		currentBlock() {
			var node = this.current();
			return node ? dom.closestBlock(node, this.area) : null;
		}

		/* ------------------------------------------------------------------ */
		/* Seleção                                                             */
		/* ------------------------------------------------------------------ */

		/**
		 * Seleciona um Range ou um nó.
		 * @param {Range|Node} target
		 * @param {boolean} [inward] seleciona só o conteúdo do nó
		 */
		select(target, inward) {
			var r;
			if (target instanceof this.win.Range) {
				r = target;
			} else {
				r = this.doc.createRange();
				if (inward && !dom.isVoid(target)) {
					r.selectNodeContents(target);
				} else {
					r.selectNode(target);
				}
			}
			var sel = this.sel;
			if (!this.editor.isFocused) {
				this.area.focus({ preventScroll: true });
			}
			sel.removeAllRanges();
			sel.addRange(r);
			return this;
		}

		selectAll() {
			var r = this.doc.createRange();
			r.selectNodeContents(this.area);
			return this.select(r);
		}

		_collapseAt(container, offset) {
			var r = this.doc.createRange();
			r.setStart(container, offset);
			r.collapse(true);
			this.select(r);
			return r;
		}

		/**
		 * Coloca o cursor depois do nó. Depois de um elemento inline (ex.: <strong>), cria um
		 * texto invisível para o navegador não continuar digitando dentro dele.
		 */
		setCursorAfter(node) {
			if (dom.isText(node)) {
				return this._collapseAt(node, node.nodeValue.length);
			}
			if (!dom.isBlock(node) && !dom.isTag(node, 'br')) {
				var next = node.nextSibling;
				if (!dom.isText(next)) {
					next = dom.after(node, this.doc.createTextNode(INV));
					return this._collapseAt(next, 1);
				}
				return this._collapseAt(next, 0);
			}
			var r = this.doc.createRange();
			r.setStartAfter(node);
			r.collapse(true);
			this.select(r);
			return r;
		}

		/** Coloca o cursor antes do nó (mesma lógica de setCursorAfter) */
		setCursorBefore(node) {
			if (dom.isText(node)) {
				return this._collapseAt(node, 0);
			}
			if (!dom.isBlock(node) && !dom.isTag(node, 'br')) {
				var prev = node.previousSibling;
				if (!dom.isText(prev)) {
					prev = dom.before(node, this.doc.createTextNode(INV));
					return this._collapseAt(prev, 0);
				}
				return this._collapseAt(prev, prev.nodeValue.length);
			}
			var r = this.doc.createRange();
			r.setStartBefore(node);
			r.collapse(true);
			this.select(r);
			return r;
		}

		/** Cursor dentro do nó: no fim (padrão) ou no início (atStart) */
		setCursorIn(node, atStart) {
			if (dom.isVoid(node)) {
				return atStart ? this.setCursorBefore(node) : this.setCursorAfter(node);
			}
			var leaf = node;
			while (dom.isElement(leaf) && leaf.firstChild) {
				var c = atStart ? leaf.firstChild : leaf.lastChild;
				if (dom.isVoid(c)) {
					break;
				}
				leaf = c;
			}
			if (dom.isText(leaf)) {
				return this._collapseAt(leaf, atStart ? 0 : leaf.nodeValue.length);
			}
			return this._collapseAt(leaf, atStart ? 0 : leaf.childNodes.length);
		}

		/* ------------------------------------------------------------------ */
		/* Salvar / restaurar                                                  */
		/* ------------------------------------------------------------------ */

		_marker(kind) {
			return dom.create('span', {
				'data-dt-temp': true,
				'data-dt-marker': kind,
				style: 'display:none;line-height:0'
			}, INV, this.doc);
		}

		/** Marcadores atuais { start, end } (end pode ser null quando o cursor está colapsado) */
		markers() {
			return {
				start: this.area.querySelector('[data-dt-marker="start"]'),
				end: this.area.querySelector('[data-dt-marker="end"]')
			};
		}

		/**
		 * Marca a seleção atual com spans temporários. Devolve { start, end } ou null.
		 * Os marcadores nunca aparecem em editor.value.
		 */
		save() {
			this.removeMarkers();
			if (!this.isInsideEditor()) {
				return null;
			}
			var r = this.range;
			var start = this._marker('start');
			var end = null;
			if (!r.collapsed) {
				end = this._marker('end');
				var re = r.cloneRange();
				re.collapse(false);
				re.insertNode(end);
			}
			var rs = r.cloneRange();
			rs.collapse(true);
			rs.insertNode(start);
			return { start: start, end: end };
		}

		/** Restaura a seleção salva por save() e remove os marcadores */
		restore() {
			var m = this.markers();
			if (!m.start) {
				this.removeMarkers();
				return false;
			}
			var r = this.doc.createRange();
			r.setStartAfter(m.start);
			if (m.end) {
				r.setEndBefore(m.end);
			} else {
				r.collapse(true);
			}
			var parents = [m.start.parentNode, m.end && m.end.parentNode];
			this.removeMarkers();
			// junta textos vizinhos que os marcadores separaram (o Range é atualizado pelo DOM)
			parents.forEach(function (p) {
				if (p && p.isConnected) {
					p.normalize();
				}
			});
			this.select(r);
			return true;
		}

		removeMarkers() {
			Array.prototype.forEach.call(this.area.querySelectorAll('[data-dt-marker]'), dom.remove);
		}

		/** Executa fn mantendo a seleção (save → fn → restore) */
		preserve(fn) {
			var saved = this.save();
			try {
				return fn.call(this.editor, saved);
			} finally {
				if (saved) {
					this.restore();
				}
			}
		}

		/* ------------------------------------------------------------------ */
		/* Inserção                                                            */
		/* ------------------------------------------------------------------ */

		/**
		 * Insere um nó (ou DocumentFragment) no lugar da seleção e põe o cursor depois dele.
		 * @param {Node} node
		 * @param {boolean} [select] seleciona o nó inserido em vez de colocar o cursor depois
		 */
		insertNode(node, select) {
			this._ensure();
			if (this.editor.events.fire('beforeInsertNode', node) === false) {
				return null;
			}
			var isFrag = node.nodeType === 11;
			var first = isFrag ? node.firstChild : node;
			var last = isFrag ? node.lastChild : node;
			if (!last) {
				return null;
			}
			var r = this.range;
			r.deleteContents();
			r.insertNode(node);

			if (select) {
				var rs = this.doc.createRange();
				rs.setStartBefore(first);
				rs.setEndAfter(last);
				this.select(rs);
			} else {
				this.setCursorAfter(last);
			}
			this.editor.events.fire('afterInsertNode', isFrag ? last : node);
			return isFrag ? last : node;
		}

		/** Insere HTML no lugar da seleção */
		insertHTML(html) {
			var frag = dom.fromHTML(String(html), this.doc);
			return this.insertNode(this.doc.importNode(frag, true));
		}

		/** Insere texto puro no lugar da seleção */
		insertText(text) {
			return this.insertNode(this.doc.createTextNode(String(text)));
		}

		/* ------------------------------------------------------------------ */
		/* Nós e blocos da seleção                                             */
		/* ------------------------------------------------------------------ */

		/** Texto de espaços que é só formatação do HTML (entre blocos, dentro de ul/table...) */
		isFormattingSpace(t) {
			if (!dom.isText(t) || /\S/.test(t.nodeValue)) {
				return false;
			}
			var p = t.parentNode;
			if (!p || p === this.area || NO_TEXT_PARENT.test(p.nodeName)) {
				return true;
			}
			return dom.isBlock(p) && (dom.isBlock(t.previousSibling) || dom.isBlock(t.nextSibling));
		}

		/** Textos entre dois nós (em ordem do documento), ignorando os de dentro de marcadores */
		textsBetween(from, to) {
			var res = [];
			var walker = this.doc.createTreeWalker(this.area, 4 /* SHOW_TEXT */);
			var n;
			while ((n = walker.nextNode())) {
				if (from.compareDocumentPosition(n) & 4 && to.compareDocumentPosition(n) & 2 &&
					!dom.contains(from, n) && !dom.closest(n, function (x) {
						return dom.isElement(x) && x.hasAttribute('data-dt-marker');
					}, this.area)) {
					res.push(n);
				}
			}
			return res;
		}

		/**
		 * Nós de texto dentro da seleção. Textos parcialmente selecionados são divididos,
		 * de modo que cada nó devolvido esteja inteiro na seleção (que é mantida).
		 */
		getSelectedNodes() {
			if (!this.isInsideEditor() || this.isCollapsed()) {
				return [];
			}
			var self = this;
			return this.preserve(function (m) {
				return self.textsBetween(m.start, m.end).filter(function (t) {
					return t.nodeValue.length && !self.isFormattingSpace(t);
				});
			});
		}

		/**
		 * Blocos tocados pela seleção, em ordem. Com create=true, texto solto direto na área
		 * é envolvido num bloco (opção `enter`, padrão <p>).
		 */
		getSelectedBlocks(create) {
			var area = this.area;
			if (!this.isInsideEditor()) {
				return [];
			}
			var r = this.range;
			var nodes = [];
			var start = this.current();

			if (r.collapsed) {
				nodes.push(start);
			} else {
				var walker = this.doc.createTreeWalker(area, 1 | 4);
				var n;
				while ((n = walker.nextNode())) {
					if (!r.intersectsNode(n)) {
						continue;
					}
					if (dom.isText(n)) {
						if (this.isFormattingSpace(n) ||
							(n === r.endContainer && r.endOffset === 0) ||
							(n === r.startContainer && r.startOffset === n.nodeValue.length)) {
							continue;
						}
						nodes.push(n);
					} else if (dom.isVoid(n) || (dom.isBlock(n) && !n.firstChild)) {
						nodes.push(n);
					}
				}
				if (!nodes.length) {
					nodes.push(start);
				}
			}

			var blocks = [];
			nodes.forEach(function (node) {
				if (!node) {
					return;
				}
				var b = node === area ? null : dom.closestBlock(node, area);
				if (!b && create) {
					b = this._wrapOrphan(node === area ? null : node);
				}
				if (b && blocks.indexOf(b) === -1) {
					blocks.push(b);
				}
			}, this);
			return blocks;
		}

		/** Envolve o trecho de nós inline soltos na área (em volta de node) num bloco novo */
		_wrapOrphan(node) {
			var area = this.area;
			var tag = this.editor.o.enter && this.editor.o.enter !== 'br' ? this.editor.o.enter : 'p';
			var block = this.doc.createElement(tag);
			if (!node) {
				if (!area.firstChild) {
					block.appendChild(this.doc.createElement('br'));
					area.appendChild(block);
					this.setCursorIn(block, true);
					return block;
				}
				node = area.firstChild;
			}
			while (node.parentNode !== area) {
				node = node.parentNode;
			}
			var first = node;
			var last = node;
			while (first.previousSibling && !dom.isBlock(first.previousSibling)) {
				first = first.previousSibling;
			}
			while (last.nextSibling && !dom.isBlock(last.nextSibling)) {
				last = last.nextSibling;
			}
			area.insertBefore(block, first);
			var n = first;
			while (n) {
				var next = n === last ? null : n.nextSibling;
				block.appendChild(n);
				n = next;
			}
			return block;
		}

		/* ------------------------------------------------------------------ */
		/* Envolver / desembrulhar                                             */
		/* ------------------------------------------------------------------ */

		/**
		 * Envolve o conteúdo selecionado num elemento (um por trecho contínuo dentro de cada bloco).
		 * Com o cursor colapsado, insere um elemento vazio (com espaço invisível) e põe o cursor dentro.
		 * @param {string|function(): Element} tagOrFn
		 * @returns {Element[]} elementos criados
		 */
		wrapInTag(tagOrFn) {
			this._ensure();
			var self = this;
			var make = u.isFunction(tagOrFn) ? tagOrFn : function () {
				return self.doc.createElement(tagOrFn);
			};
			if (this.isCollapsed()) {
				var el = make();
				el.appendChild(this.doc.createTextNode(INV));
				var r = this.range;
				r.insertNode(el);
				this._collapseAt(el.firstChild, 1);
				return [el];
			}
			return this.preserve(function (m) {
				var texts = self.textsBetween(m.start, m.end).filter(function (t) {
					return t.nodeValue.length && !self.isFormattingSpace(t);
				});
				return self.wrapNodes(texts, make);
			});
		}

		/**
		 * Envolve uma lista de textos (contínua, em ordem) agrupando vizinhos.
		 * Sobe para o pai inline quando todo o texto dele está na lista.
		 * @param {Text[]} texts
		 * @param {function(): Element} make cria o elemento envolvente
		 * @param {function(Element): boolean} [reuse] se devolver true para um nó de topo, ele é
		 *        aproveitado (não é envolvido) — usado pelo commitStyle para spans
		 * @returns {Element[]}
		 */
		wrapNodes(texts, make, reuse) {
			var area = this.area;
			var set = new Set(texts);
			var covered = function (el) {
				var ok = true;
				dom.each(el, function (n) {
					if (dom.isText(n) && n.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '').length && !set.has(n)) {
						ok = false;
						return false;
					}
				});
				return ok;
			};

			var tops = [];
			texts.forEach(function (t) {
				var node = t;
				while (node.parentNode && node.parentNode !== area && !dom.isBlock(node.parentNode) &&
					!node.parentNode.hasAttribute('data-dt-marker') && covered(node.parentNode)) {
					node = node.parentNode;
				}
				if (tops.indexOf(node) === -1 && !tops.some(function (x) {
					return dom.contains(x, node);
				})) {
					tops.push(node);
				}
			});

			var result = [];
			var current = null;
			tops.forEach(function (top) {
				if (reuse && dom.isElement(top) && reuse(top)) {
					result.push(top);
					current = null;
					return;
				}
				if (current && Selection.prevMeaningful(top) === current) {
					while (current.nextSibling !== top) {
						current.appendChild(current.nextSibling);
					}
					current.appendChild(top);
					return;
				}
				current = make();
				top.parentNode.insertBefore(current, top);
				current.appendChild(top);
				result.push(current);
			});
			return result;
		}

		/** Irmão anterior ignorando marcadores e textos vazios */
		static prevMeaningful(node) {
			var p = node.previousSibling;
			while (p && ((dom.isText(p) && !p.nodeValue.length) || (dom.isElement(p) && p.hasAttribute('data-dt-marker')))) {
				p = p.previousSibling;
			}
			return p;
		}

		/** Remove o elemento mantendo os filhos e a seleção */
		unwrap(el) {
			if (!el || !el.parentNode) {
				return this;
			}
			var self = this;
			if (this.isInsideEditor()) {
				this.preserve(function () {
					dom.unwrap(el);
				});
			} else {
				dom.unwrap(el);
			}
			return self;
		}
	}

	DText.Selection = Selection;
})(window.DText);
