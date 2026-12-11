/**
 * Plugin "keyboard": teclado e normalização do conteúdo (fase 5).
 *
 * Enter
 *   - parágrafo/título: divide o bloco; no fim de um título o bloco novo é um parágrafo; no início, entra um parágrafo acima
 *   - item de lista: novo item; em item vazio sai da lista (sobe um nível ou vira parágrafo)
 *   - parágrafo vazio no fim de caixa de destaque, citação ou recolher/expandir: sai do bloco
 *   - legenda de imagem: vai para o parágrafo depois da figura
 *   - <pre> e células de tabela: quebra de linha
 *   - Shift+Enter: quebra de linha (<br>) em qualquer lugar
 * Backspace / Delete
 *   - no início de um item de lista: sobe um nível (no 1º nível vira parágrafo)
 *   - junto de imagem, galeria, vídeo, arquivo ou linha horizontal: remove o bloco inteiro (Ctrl+Z desfaz)
 *   - não junta parágrafos com tabelas
 * Tab / Shift+Tab em lista: muda o nível (em tabela: anda entre células, plugin table)
 * Normalização: texto solto vira <p>, <div> sem atributos vira <p>, blocos vazios ganham <br>, editor nunca fica sem parágrafo
 * Placeholder: texto de ajuda com o editor vazio (opção placeholder; '' desativa)
 *
 *   editor.execCommand('enter')          // o mesmo que a tecla Enter
 *   editor.execCommand('normalize')
 *
 * Comportamentos pesquisados na internet (editores de texto e de notícias), organizados por Danilo Tomaz.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = function () {
		return DText.helpers;
	};
	var L = function () {
		return DText.lists;
	};

	DText.config.define({
		placeholder: 'Type something'
	});

	var EXIT_PARENTS = function (el) {
		return el && el.classList && (el.classList.contains('dt-callout') || el.classList.contains('dt-collapse-body')) ||
			dom.isTag(el, 'blockquote') && !el.classList.contains('dt-pullquote');
	};

	function isWidget(el) {
		return !!el && el.nodeType === 1 && (el.getAttribute('contenteditable') === 'false' || dom.isTag(el, ['hr', 'figure']) ||
			/\bdt-(gallery|video|file|image)\b/.test(el.className || ''));
	}

	/** Texto/elementos visíveis entre dois pontos? */
	function hasContent(range) {
		var frag = range.cloneContents();
		if (frag.querySelector && frag.querySelector('img,iframe,input:not(.dt-todo-check),hr,table')) {
			return true;
		}
		return frag.textContent.replace(dom.INVISIBLE_SPACE_REG, '') !== '';
	}

	function atStart(editor, block) {
		var r = editor.s.range;
		var t = editor.doc.createRange();
		t.setStart(block, 0);
		t.setEnd(r.startContainer, r.startOffset);
		return !hasContent(t);
	}

	function atEnd(editor, block) {
		var r = editor.s.range;
		var t = editor.doc.createRange();
		t.setStart(r.endContainer, r.endOffset);
		t.setEnd(block, block.childNodes.length);
		return !hasContent(t);
	}

	function isEmptyBlock(el) {
		var t = el.ownerDocument.createRange();
		t.selectNodeContents(el);
		return !hasContent(t);
	}

	function insideLocked(editor, node) {
		return !!dom.closest(node, function (el) {
			return el.nodeType === 1 && el.getAttribute('contenteditable') === 'false';
		}, editor.area);
	}

	/** Quebra de linha (<br>) no cursor; no fim do bloco precisa de um <br> extra para a linha nova aparecer */
	function lineBreak(editor, block) {
		var s = editor.s;
		var end = atEnd(editor, block);
		var br = editor.doc.createElement('br');
		s.insertNode(br, false);
		if (end && (!br.nextSibling || (br.nextSibling.nodeType === 3 && !br.nextSibling.nodeValue))) {
			dom.after(br, editor.doc.createElement('br'));
		}
		s.setCursorAfter(br);
		return true;
	}

	function enter(editor, shift) {
		var s = editor.s;
		var doc = editor.doc;
		if (!s.isInsideEditor()) {
			return false;
		}
		if (!s.isCollapsed()) {
			doc.execCommand('delete');
		}
		var node = s.current();
		if (!node || insideLocked(editor, node)) {
			return true; // não divide widgets
		}
		var pre = dom.closest(node, 'pre', editor.area);
		if (pre) {
			s.insertText('\n');
			if (atEnd(editor, pre) && !/\n$/.test(pre.textContent.slice(0, -1))) {
				var tn = doc.createTextNode('\n');
				pre.appendChild(tn);
			}
			return true;
		}
		var block = s.getSelectedBlocks(true)[0];
		if (!block || block === editor.area || H().isContainer(block, editor)) {
			return false; // deixa o navegador
		}
		if (shift) {
			return lineBreak(editor, block);
		}
		if (dom.isTag(block, ['td', 'th'])) {
			return lineBreak(editor, block);
		}
		if (dom.isTag(block, 'summary')) {
			return false; // plugin collapse
		}

		// legenda: vai para depois da figura
		if (dom.isTag(block, 'figcaption')) {
			var fig = dom.closest(block, 'figure', editor.area) || block.parentNode;
			var after = fig.nextElementSibling;
			if (!after || !dom.isTag(after, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])) {
				after = H().emptyBlock(editor);
				dom.after(fig, after);
			}
			s.setCursorIn(after, true);
			return true;
		}

		// listas
		var li = L() ? L().closestItem(editor, node) : null;
		if (li) {
			if (isEmptyBlock(li) && !li.querySelector('ul,ol')) {
				editor.execCommand('outdent');
				return true;
			}
			var nextLi = H().splitBlock(editor, li, s.range);
			nextLi.removeAttribute('data-checked');
			if (nextLi.style) {
				nextLi.style.textDecoration = '';
				nextLi.style.color = '';
				if (!nextLi.getAttribute('style')) {
					nextLi.removeAttribute('style');
				}
			}
			s.setCursorIn(nextLi, true);
			return true;
		}

		// parágrafo vazio no fim de caixa/citação/recolher: sai do bloco
		var parent = block.parentNode;
		if (isEmptyBlock(block) && !block.nextElementSibling && block.previousElementSibling && EXIT_PARENTS(parent)) {
			var outer = dom.isTag(parent.parentNode, 'details') ? parent.parentNode : parent;
			dom.after(outer, block);
			s.setCursorIn(block, true);
			return true;
		}

		var heading = /^H[1-6]$/.test(block.nodeName);
		var startH = heading && atStart(editor, block) && !isEmptyBlock(block);
		var next = H().splitBlock(editor, block, s.range);
		var tag = H().defaultBlock(editor);
		if (heading) {
			if (startH) {
				// Enter no início do título: parágrafo vazio acima
				var p = H().emptyBlock(editor);
				block.parentNode.replaceChild(p, block);
				s.setCursorIn(next, true);
				return true;
			}
			if (isEmptyBlock(next)) {
				var np = dom.create(tag, null, doc.createElement('br'), doc);
				next.parentNode.replaceChild(np, next);
				next = np;
			}
		}
		s.setCursorIn(next, true);
		if (next.scrollIntoView) {
			try {
				next.scrollIntoView({ block: 'nearest' });
			} catch (e) {
				// navegadores antigos
			}
		}
		return true;
	}

	/** Backspace (back=true) / Delete; devolve true se tratou */
	function erase(editor, back) {
		var s = editor.s;
		if (!s.isInsideEditor() || !s.isCollapsed()) {
			return false;
		}
		var node = s.current();
		var block = s.currentBlock();
		if (!block || block === editor.area) {
			return false;
		}
		var li = L() ? L().closestItem(editor, node) : null;
		if (back && li && atStart(editor, li) && dom.closestBlock(node, editor.area) === li) {
			editor.execCommand('outdent');
			return true;
		}
		var top = H().topBlockOf(editor, block) || block;
		if (back ? !atStart(editor, block) : !atEnd(editor, block)) {
			return false;
		}
		// só no 1º/último bloco do topo
		if (top !== block) {
			var edge = back ? top.firstElementChild : top.lastElementChild;
			while (edge && edge !== block && dom.isBlock(edge) && !dom.isTag(edge, ['ul', 'ol', 'table'])) {
				if (edge.contains(block)) {
					edge = back ? edge.firstElementChild : edge.lastElementChild;
				} else {
					break;
				}
			}
			if (edge !== block && !(dom.isTag(top, ['ul', 'ol']))) {
				return false;
			}
		}
		var sib = back ? top.previousElementSibling : top.nextElementSibling;
		if (!sib) {
			return false;
		}
		if (isWidget(sib)) {
			dom.remove(sib);
			if (isEmptyBlock(block) && !back && block.nextElementSibling) {
				// nada
			}
			return true;
		}
		if (dom.isTag(sib, 'table')) {
			// não puxa o parágrafo para dentro da tabela; parágrafo vazio some e o cursor vai para a célula
			if (isEmptyBlock(block) && top === block) {
				var cell = back ? sib.querySelector('tr:last-child > :last-child') || sib : sib.querySelector('td,th') || sib;
				dom.remove(block);
				s.setCursorIn(cell, !back);
			}
			return true;
		}
		return false;
	}

	/** Normaliza o 1º nível da área (e de colunas/caixas): texto solto → <p>, <div> nu → <p>, vazios com <br> */
	function needsNormalize(editor) {
		var area = editor.area;
		if (!area.firstChild) {
			return true;
		}
		for (var n = area.firstChild; n; n = n.nextSibling) {
			if (n.nodeType === 3 ? /\S/.test(n.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '')) : n.nodeType === 1 && !n.hasAttribute('data-dt-temp') &&
				(!dom.isBlock(n) && !isWidget(n) && !dom.isTag(n, 'details') || (dom.isTag(n, 'div') && !n.attributes.length) || (dom.isTag(n, 'p') && !n.firstChild))) {
				return true;
			}
		}
		return false;
	}

	function normalize(editor) {
		var area = editor.area;
		var doc = editor.doc;
		var tag = H().defaultBlock(editor);
		var run = function () {
			var group = null;
			Array.prototype.slice.call(area.childNodes).forEach(function (n) {
				var inline = n.nodeType === 3 || (n.nodeType === 1 && !dom.isBlock(n) && !isWidget(n) && !dom.isTag(n, 'details') && !n.hasAttribute('data-dt-temp'));
				if (n.nodeType === 1 && n.hasAttribute('data-dt-temp')) {
					if (group) {
						group.appendChild(n); // marcador de seleção fica no lugar
					}
					return;
				}
				if (n.nodeType === 8) {
					return;
				}
				if (inline) {
					if (n.nodeType === 3 && !/\S/.test(n.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '')) && !group) {
						area.removeChild(n);
						return;
					}
					if (dom.isTag(n, 'br') && !group) {
						area.removeChild(n);
						return;
					}
					if (!group) {
						group = doc.createElement(tag);
						area.insertBefore(group, n);
					}
					group.appendChild(n);
					return;
				}
				group = null;
				if (dom.isTag(n, 'div') && !n.attributes.length && !n.querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,figure,pre')) {
					var p = doc.createElement(tag);
					while (n.firstChild) {
						p.appendChild(n.firstChild);
					}
					area.replaceChild(p, n);
					n = p;
				}
				if (dom.isTag(n, ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']) && !n.firstChild) {
					n.appendChild(doc.createElement('br'));
				}
			});
			if (!area.querySelector('*:not([data-dt-temp])') && !/\S/.test(area.textContent)) {
				area.innerHTML = '';
				area.appendChild(H().emptyBlock(editor));
			}
		};
		if (editor.s.isInsideEditor()) {
			editor.s.preserve(run);
		} else {
			run();
		}
	}

	/* ------------------------------------------------------------------ */
	/* Placeholder                                                         */
	/* ------------------------------------------------------------------ */

	function isEmptyArea(area) {
		return !area.querySelector('img,iframe,table,hr,ul,ol,figure,blockquote,input,.dt-gallery,.dt-file,.dt-video,details') &&
			!area.textContent.replace(dom.INVISIBLE_SPACE_REG, '').trim() && area.querySelectorAll('p,div,h1,h2,h3,h4,h5,h6,pre').length <= 1;
	}

	DText.plugins.add('keyboard', function (editor) {
		editor.registerCommand('enter', {
			exec: function (cmd, shift) {
				return enter(editor, shift === true || shift === 'shift');
			}
		});
		editor.registerCommand('normalize', {
			exec: function () {
				normalize(editor);
			}
		});

		editor.events.on('keydown.dtkeyboard', function (e) {
			if (e.isComposing || e.keyCode === 229 || e.ctrlKey || e.altKey || e.metaKey || editor.isReadOnly) {
				return;
			}
			if (e.key === 'Enter') {
				if (editor.execCommand('enter', e.shiftKey) !== false) {
					return false;
				}
				return;
			}
			if (e.key === 'Backspace' || e.key === 'Delete') {
				if (erase(editor, e.key === 'Backspace')) {
					editor.execCommand('normalize'); // passo próprio no histórico
					return false;
				}
				// união de blocos feita pelo navegador: o que foi digitado antes vira um passo separado no histórico
				var b = editor.s.isCollapsed() && editor.s.currentBlock();
				if (b && b !== editor.area && editor.history && (e.key === 'Backspace' ? atStart(editor, b) : atEnd(editor, b))) {
					editor.history.snapshot();
				}
				return;
			}
			if (e.key === 'Tab') {
				var node = editor.s.current();
				var li = node && L() ? L().closestItem(editor, node) : null;
				if (li && !dom.closest(node, ['td', 'th'], editor.area)) {
					editor.execCommand(e.shiftKey ? 'outdent' : 'indent');
					return false;
				}
			}
		});

		// Chrome às vezes cria <div> ou texto solto (ex.: apagar tudo e digitar)
		var lazy = DText.utils.debounce(function () {
			if (needsNormalize(editor)) {
				normalize(editor);
			}
		}, 250);
		editor.events.on('input.dtkeyboard', function () {
			if (!editor.area.firstElementChild || needsNormalize(editor)) {
				// editor ficou vazio: corrige já, para o próximo caractere entrar num <p>
				if (!editor.area.firstElementChild) {
					normalize(editor);
				} else {
					lazy();
				}
			}
			updatePlaceholder();
		});
		editor.events.on('afterSetValue.dtkeyboard', function () {
			if (needsNormalize(editor)) {
				normalize(editor);
			}
			updatePlaceholder();
		});

		/* Placeholder */
		var ph = null;
		function updatePlaceholder() {
			var text = editor.o.placeholder;
			if (!text) {
				if (ph) {
					ph.style.display = 'none';
				}
				return;
			}
			if (!ph) {
				ph = dom.create('div', { class: 'dt-placeholder', 'aria-hidden': 'true' }, null, editor.doc);
				editor.workplace.appendChild(ph);
			}
			ph.textContent = editor.i18n(text);
			var show = isEmptyArea(editor.area);
			ph.style.display = show ? '' : 'none';
			if (!show) {
				return;
			}
			var first = editor.area.firstElementChild || editor.area;
			var wr = editor.workplace.getBoundingClientRect();
			var fr = first.getBoundingClientRect();
			var cs = editor.win.getComputedStyle(first);
			ph.style.top = (fr.top - wr.top + editor.workplace.scrollTop + (parseFloat(cs.paddingTop) || 0)) + 'px';
			ph.style.left = (fr.left - wr.left + (parseFloat(cs.paddingLeft) || 0)) + 'px';
			ph.style.right = '16px';
			ph.style.font = cs.font;
			ph.style.lineHeight = cs.lineHeight;
			ph.style.textAlign = cs.textAlign;
		}
		editor.events.on('change.dtkeyboard focus.dtkeyboard blur.dtkeyboard afterCommand.dtkeyboard resize.dtkeyboard', function () {
			updatePlaceholder();
		});
		editor.placeholder = { update: updatePlaceholder };

		if (needsNormalize(editor)) {
			normalize(editor);
		}
		setTimeout(updatePlaceholder, 0);

		return function () {
			editor.events.off('.dtkeyboard');
			lazy.cancel();
			if (ph && ph.parentNode) {
				ph.parentNode.removeChild(ph);
			}
		};
	});

	DText.keyboard = { enter: enter, normalize: normalize, needsNormalize: needsNormalize };
})(window.DText);
