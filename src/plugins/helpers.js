/**
 * DText.helpers — utilitários compartilhados pelos plugins da fase 4.
 *
 *   DText.helpers.removeStyleProp(editor, 'color')     // tira uma propriedade CSS inline da seleção
 *   DText.helpers.inlineValue(editor, 'fontSize')      // valor inline mais próximo do cursor ('' se nenhum)
 *   DText.helpers.topBlocks(editor, isContainer)       // blocos selecionados "subidos" até o filho de um contêiner
 *   DText.helpers.groupSiblings(nós)                    // agrupa nós irmãos contíguos
 *   DText.helpers.isContainer(el, editor)              // área, coluna (.dt-col) ou caixa de destaque
 *   DText.helpers.defaultBlock(editor)                  // tag padrão de parágrafo (opção enter)
 *   DText.helpers.insertBlock(editor, nó, range)        // insere um bloco (figura, galeria...) depois do bloco do cursor
 *   DText.helpers.pickImages(editor, {multiple})        // chama a opção imageBrowser (uploader do CMS) → Promise<[{url, thumb, alt}]>
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var Style = DText.Style;

	var helpers = {
		/** Tag padrão de bloco */
		defaultBlock: function (editor) {
			return editor.o.enter && editor.o.enter !== 'br' ? editor.o.enter : 'p';
		},

		/** Contêineres que podem receber blocos soltos: a área, colunas e caixas de destaque */
		isContainer: function (el, editor) {
			return el === editor.area || (dom.isElement(el) && (el.classList.contains('dt-col') || el.classList.contains('dt-callout') || el.classList.contains('dt-collapse-body')));
		},

		/**
		 * Blocos selecionados, cada um trocado pelo ancestral que é filho direto de um contêiner.
		 * @param {Editor} editor
		 * @param {function(Element): boolean} [isContainer] padrão: helpers.isContainer
		 */
		topBlocks: function (editor, isContainer) {
			isContainer = isContainer || function (el) {
				return helpers.isContainer(el, editor);
			};
			var res = [];
			editor.s.getSelectedBlocks(true).forEach(function (b) {
				var n = b;
				while (n && n !== editor.area && !isContainer(n.parentNode)) {
					n = n.parentNode;
				}
				if (n && n !== editor.area && res.indexOf(n) === -1) {
					res.push(n);
				}
			});
			// descarta os que estão dentro de outro da lista
			return res.filter(function (n) {
				return !res.some(function (o) {
					return o !== n && dom.contains(o, n);
				});
			});
		},

		/** [[a, b], [d]] — grupos de irmãos contíguos (ignora textos só de espaço entre eles) */
		groupSiblings: function (nodes) {
			var groups = [];
			nodes.forEach(function (n) {
				var g = groups[groups.length - 1];
				if (g) {
					var last = g[g.length - 1];
					var p = n.previousSibling;
					while (p && dom.isText(p) && !/\S/.test(p.nodeValue)) {
						p = p.previousSibling;
					}
					if (last.parentNode === n.parentNode && p === last) {
						g.push(n);
						return;
					}
				}
				groups.push([n]);
			});
			return groups;
		},

		/** Valor inline de uma propriedade CSS no ancestral mais próximo do cursor (dentro do bloco) */
		inlineValue: function (editor, prop) {
			var node = editor.s.current();
			if (!node) {
				return '';
			}
			var block = dom.closestBlock(node, editor.area) || editor.area;
			for (var n = node; n && n !== block; n = n.parentNode) {
				if (dom.isElement(n) && n.style && n.style[prop]) {
					return n.style[prop];
				}
			}
			return '';
		},

		/**
		 * Remove uma propriedade CSS inline (ex.: 'color') dos elementos que envolvem a seleção.
		 * Os elementos são divididos para que só a parte selecionada perca o estilo.
		 */
		removeStyleProp: function (editor, prop) {
			var s = editor.s;
			var has = function (n) {
				return !!(n.style && n.style[prop]);
			};
			if (s.isCollapsed()) {
				if (s._ancestors(s.range.startContainer, has).length) {
					s._exit(has);
				}
				return;
			}
			s.preserve(function (m) {
				var texts = s._markedTexts(m);
				var list = [];
				texts.forEach(function (t) {
					s._ancestors(t.parentNode, has).forEach(function (el) {
						if (list.indexOf(el) === -1) {
							list.push(el);
						}
					});
				});
				list.forEach(function (el) {
					s._splitOut(el, texts, m);
					el.style[prop] = '';
					Style.cleanAttrs(el);
					Style.unwrapBareSpan(el);
				});
				texts.forEach(function (t) {
					if (t.isConnected) {
						s.normalizeInline(s._inlineRoot(t));
					}
				});
			});
		},

		/** Cria um parágrafo vazio (<p><br></p>) */
		emptyBlock: function (editor) {
			return dom.create(helpers.defaultBlock(editor), null, editor.doc.createElement('br'), editor.doc);
		},

		/**
		 * Insere um elemento de bloco na posição do cursor: substitui um parágrafo vazio ou entra depois
		 * do bloco atual (subindo até o filho da área/coluna/caixa). Garante um parágrafo depois.
		 * @param {Range} [range] posição salva (ex.: antes de abrir um diálogo)
		 */
		insertBlock: function (editor, node, range) {
			var s = editor.s;
			if (range && range.startContainer.isConnected && dom.contains(editor.area, range.startContainer)) {
				s.select(range);
			}
			s._ensure();
			var block = s.getSelectedBlocks(true)[0];
			var n = block;
			while (n && n !== editor.area && !helpers.isContainer(n.parentNode, editor) && !dom.isTag(n.parentNode, ['td', 'th'])) {
				n = n.parentNode;
			}
			if (!n || n === editor.area) {
				editor.area.appendChild(node);
			} else if (dom.isEmpty(n) && dom.isTag(n, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])) {
				n.parentNode.replaceChild(node, n);
			} else {
				dom.after(n, node);
			}
			var next = node.nextElementSibling;
			if (!next || !dom.isTag(next, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol'])) {
				next = helpers.emptyBlock(editor);
				dom.after(node, next);
			}
			s.setCursorIn(next, true);
			return node;
		},

		/**
		 * Abre o seletor de imagens do CMS (opção imageBrowser). Devolve Promise com a lista
		 * [{url, thumb, alt}] (vazia se cancelado) ou null se a opção não existe.
		 */
		/** Há como escolher imagens do computador/servidor? (uploader do CMS ou o do DText) */
		hasImagePicker: function (editor) {
			return typeof editor.o.imageBrowser === 'function' || !!(DText.upload && DText.upload.canUpload(editor));
		},

		pickImages: function (editor, opts) {
			var fn = editor.o.imageBrowser;
			if (typeof fn !== 'function') {
				// sem uploader do CMS: usa o uploader do DText (opção imageUploadUrl)
				if (DText.upload && DText.upload.canUpload(editor)) {
					fn = function (ed, o) {
						return DText.upload.dialog(ed, o);
					};
				} else {
					return null;
				}
			}
			return Promise.resolve(fn(editor, opts || {})).then(function (list) {
				list = Array.isArray(list) ? list : (list ? [list] : []);
				return list.map(function (x) {
					return typeof x === 'string' ? { url: x } : x;
				}).filter(function (x) {
					return x && x.url;
				});
			});
		},

		/** Lê uma variável CSS do tema do editor (ex.: '--dt-accent') */
		themeVar: function (editor, name, fallback) {
			try {
				var v = editor.win.getComputedStyle(editor.container).getPropertyValue(name).trim();
				return v || fallback;
			} catch (e) {
				return fallback;
			}
		},
		/** Bloco vazio ganha <br> (para ter altura e aceitar o cursor) */
		fillEmpty: function (block) {
			if (block && dom.isEmpty(block) && !block.querySelector('br,img,iframe,input,hr,table')) {
				block.innerHTML = '';
				block.appendChild(block.ownerDocument.createElement('br'));
			}
			return block;
		},

		/** Remove elementos inline que ficaram sem conteúdo (ex.: <b></b> depois de dividir um bloco) */
		dropEmptyInline: function (root) {
			Array.prototype.slice.call(root.querySelectorAll('b,strong,i,em,u,s,strike,del,sub,sup,span,font,mark,code,a')).reverse().forEach(function (el) {
				if (!el.firstChild || (dom.isEmpty(el) && !el.querySelector('br,img,iframe,input'))) {
					if (!el.firstChild || !/\S/.test(el.textContent.replace(dom.INVISIBLE_SPACE_REG, ''))) {
						dom.unwrap(el);
					}
				}
			});
		},

		/**
		 * Divide o bloco na posição do range: o que vem depois do cursor vai para um bloco novo (mesma tag e atributos, sem id),
		 * inserido logo depois. Devolve o bloco novo. Os dois lados vazios recebem <br>.
		 */
		splitBlock: function (editor, block, range) {
			var doc = editor.doc;
			var r = doc.createRange();
			r.setStart(range.startContainer, range.startOffset);
			r.setEnd(block, block.childNodes.length);
			var frag = r.extractContents();
			var next = block.cloneNode(false);
			next.removeAttribute('id');
			next.appendChild(frag);
			block.parentNode.insertBefore(next, block.nextSibling);
			helpers.dropEmptyInline(block);
			helpers.dropEmptyInline(next);
			// <br> final que sobrou sozinho no 1º bloco não conta
			helpers.fillEmpty(block);
			helpers.fillEmpty(next);
			return next;
		},

		/** Bloco "de topo" do cursor: sobe até o filho direto da área, coluna, caixa ou corpo recolhível */
		topBlockOf: function (editor, node) {
			var n = node;
			while (n && n !== editor.area && !helpers.isContainer(n.parentNode, editor)) {
				n = n.parentNode;
			}
			return n === editor.area ? null : n;
		},

		/**
		 * Insere um fragmento (HTML colado) no cursor sem criar blocos dentro de blocos:
		 * só inline → entra no meio do texto; com blocos → divide o parágrafo atual e os blocos entram entre as duas partes.
		 * Em item de lista, célula de tabela e <pre>, os blocos viram linhas (<br>).
		 */
		insertFragment: function (editor, frag) {
			var s = editor.s;
			var doc = editor.doc;
			s._ensure();
			var r = s.range;
			if (!r.collapsed) {
				r.deleteContents();
				r.collapse(true);
			}
			var kids = Array.prototype.slice.call(frag.childNodes);
			var hasBlock = kids.some(function (n) {
				return dom.isBlock(n);
			});
			if (!kids.length) {
				return null;
			}
			var cur = s.current();
			var block = cur && (cur.nodeType === 1 ? cur : cur.parentNode);
			block = block ? dom.closestBlock(block, editor.area) : null;
			var inLine = block && (dom.isTag(block, ['li', 'td', 'th', 'pre']) || dom.closest(block, ['li', 'td', 'th', 'pre'], editor.area));

			// um único parágrafo colado: entra como texto do parágrafo atual
			if (hasBlock && kids.length === 1 && dom.isTag(kids[0], ['p', 'div']) && !kids[0].querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,figure')) {
				var only = kids[0];
				frag = doc.createDocumentFragment();
				while (only.firstChild) {
					frag.appendChild(only.firstChild);
				}
				hasBlock = false;
			}
			if (!hasBlock || inLine) {
				if (hasBlock) {
					// blocos viram linhas
					var flat = doc.createDocumentFragment();
					kids.forEach(function (n, i) {
						if (i) {
							flat.appendChild(doc.createElement('br'));
						}
						if (dom.isBlock(n)) {
							while (n.firstChild) {
								flat.appendChild(n.firstChild);
							}
						} else {
							flat.appendChild(n);
						}
					});
					frag = flat;
				}
				return s.insertNode(frag);
			}

			// agrupa inline solto do fragmento em <p>
			var tag = helpers.defaultBlock(editor);
			var blocks = [];
			var pending = null;
			kids.forEach(function (n) {
				if (dom.isBlock(n)) {
					pending = null;
					blocks.push(n);
				} else if (!(dom.isText(n) && !/\S/.test(n.nodeValue))) {
					if (!pending) {
						pending = doc.createElement(tag);
						blocks.push(pending);
					}
					pending.appendChild(n);
				}
			});

			var top = block ? helpers.topBlockOf(editor, block) : null;
			var last = null;
			// cursor entre blocos (na área ou num contêiner): os blocos entram ali mesmo
			var rc = s.range.startContainer;
			if (rc === editor.area || (rc.nodeType === 1 && helpers.isContainer(rc, editor))) {
				var ref = rc.childNodes[s.range.startOffset] || null;
				blocks.forEach(function (b) {
					rc.insertBefore(b, ref);
					last = b;
				});
				top = 'done';
			}
			if (top === 'done') {
				// já inserido
			} else if (!top) {
				// área vazia ou cursor solto
				var parent = cur && cur !== editor.area && helpers.isContainer(cur, editor) ? cur : editor.area;
				blocks.forEach(function (b) {
					parent.appendChild(b);
					last = b;
				});
			} else {
				var second = helpers.splitBlock(editor, top, s.range);
				var plain = function (el) {
					return el && dom.isTag(el, ['p', 'div']) && !el.querySelector('p,div,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote,figure,pre');
				};
				var textBlock = function (el) {
					return dom.isTag(el, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote']);
				};
				var topEmpty = dom.isEmpty(top) && !top.querySelector('img,iframe,input');
				var secondEmpty = dom.isEmpty(second) && !second.querySelector('img,iframe,input');
				blocks.forEach(function (b) {
					second.parentNode.insertBefore(b, second);
				});
				// 1º parágrafo colado continua a linha do cursor
				if (!topEmpty && textBlock(top) && plain(blocks[0])) {
					var head = blocks.shift();
					if (dom.isTag(top.lastChild, 'br')) {
						top.removeChild(top.lastChild);
					}
					while (head.firstChild) {
						top.appendChild(head.firstChild);
					}
					dom.remove(head);
				}
				last = blocks.length ? blocks[blocks.length - 1] : top;
				var anchor = null;
				// o que estava depois do cursor continua no último parágrafo colado
				if (!secondEmpty && textBlock(second) && (plain(last) || (last === top && textBlock(top)))) {
					if (dom.isTag(last.lastChild, 'br')) {
						last.removeChild(last.lastChild);
					}
					anchor = last.lastChild;
					while (second.firstChild) {
						last.appendChild(second.firstChild);
					}
					dom.remove(second);
					secondEmpty = true;
					if (!anchor) {
						anchor = last; // cursor no início do último bloco
					}
				}
				if (topEmpty && top.parentNode) {
					dom.remove(top);
				}
				if (secondEmpty && second.parentNode && second.nextSibling) {
					dom.remove(second);
				} else if (secondEmpty && second.parentNode && plain(last) && last !== top) {
					dom.remove(second);
				}
				if (anchor === last) {
					s.setCursorIn(last, true);
					return last;
				}
				if (anchor) {
					s.setCursorAfter(anchor);
					return last;
				}
			}
			if (last) {
				if (last.getAttribute && last.getAttribute('contenteditable') === 'false' || dom.isTag(last, ['table', 'hr', 'figure', 'ul', 'ol'])) {
					if (!last.nextElementSibling) {
						dom.after(last, helpers.emptyBlock(editor));
					}
					if (dom.isTag(last, ['ul', 'ol']) && last.lastElementChild) {
						s.setCursorIn(last.lastElementChild, false);
					} else {
						s.setCursorIn(last.nextElementSibling, true);
					}
				} else {
					s.setCursorIn(last, false);
				}
			}
			return last;
		}
	};

	DText.helpers = helpers;
})(window.DText);
