/**
 * DText.Style — motor de aplicação de estilos (commitStyle),
 * sem document.execCommand.
 *
 *   editor.s.commitStyle({ element: 'strong' });                  // alterna negrito
 *   editor.s.commitStyle({ style: { color: 'red' } }, { toggle: false });
 *   editor.s.commitStyle({ element: 'h2' });                      // bloco (alterna com <p>)
 *   editor.s.commitStyle({ style: { textAlign: 'center' } });     // estilo de bloco
 *   editor.s.isActive({ element: 'strong' });                     // cursor está em negrito?
 *   editor.s.removeFormat();
 *
 * Opções do estilo: element, style ({prop: valor}), className, attributes ({nome: valor}), block (força modo bloco).
 * Opções do commit: toggle (padrão true), mode: 'apply' | 'remove' (força).
 *
 * Eventos: beforeCommitStyle(opcoes, cfg) — devolver false cancela;  afterCommitStyle(opcoes, cfg)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var u = DText.utils;
	var Selection = DText.Selection;
	var INV = dom.INVISIBLE_SPACE;

	/** Tags consideradas iguais */
	var EQUIVALENT = [['strong', 'b'], ['em', 'i'], ['s', 'strike', 'del']];

	/** CSS que equivale à tag (ex.: <span style="font-weight:bold"> conta como negrito) */
	var EQUIV_CSS = {
		strong: ['fontWeight', /^(bold|bolder|[6-9]00)$/],
		em: ['fontStyle', /^(italic|oblique)$/]
	};

	/** Tags de formatação inline (removidas pelo removeFormat, normalizadas, mescladas) */
	var FORMAT_TAGS = /^(STRONG|B|EM|I|U|S|STRIKE|DEL|INS|SUB|SUP|SPAN|FONT|MARK|SMALL|BIG|CODE|KBD|SAMP|VAR|TT)$/;

	/** Tags de bloco que o commitStyle pode aplicar (formatblock) */
	var BLOCK_FORMAT = /^(p|h[1-6]|blockquote|pre|div|address)$/i;

	/** Propriedades CSS que só fazem sentido em blocos */
	var BLOCK_PROPS = /^(textAlign|lineHeight|textIndent|margin.*|padding.*)$/;

	/** Blocos cuja tag não pode ser trocada (o conteúdo é envolvido) */
	var FIXED_BLOCKS = /^(LI|TD|TH|DT|DD|BODY)$/;

	var CONTENT_SELECTOR = 'img,iframe,video,audio,object,embed,hr,table,input,select,textarea,canvas,svg,br';

	var probe = null;
	function normCss(prop, value) {
		if (!probe) {
			probe = document.createElement('span');
		}
		probe.removeAttribute('style');
		probe.style[prop] = value;
		return probe.style[prop];
	}

	function isMarker(n) {
		return dom.isElement(n) && n.hasAttribute('data-dt-marker');
	}

	/** Parte sem texto visível nem conteúdo (img, br...) e sem marcadores */
	function isEmptyPart(n) {
		return dom.text(n) === '' && !n.querySelector(CONTENT_SELECTOR + ',[data-dt-marker]');
	}

	class Style {
		constructor(options) {
			options = options || {};
			var self = this;
			this.options = options;
			this.element = options.element ? String(options.element).toLowerCase() : null;
			this.style = {};
			Object.keys(options.style || {}).forEach(function (k) {
				self.style[u.camelCase(k)] = options.style[k];
			});
			this.keys = Object.keys(this.style);
			this.classes = options.className ? String(options.className).split(/\s+/).filter(Boolean) : [];
			this.attributes = options.attributes || {};

			this.isBlock = options.block === true ||
				(!!this.element && BLOCK_FORMAT.test(this.element)) ||
				(!this.element && this.keys.length > 0 && this.keys.every(function (k) {
					return BLOCK_PROPS.test(k);
				}));
			this.tag = this.element || (this.isBlock ? null : 'span');
		}

		/** Tags equivalentes à tag do estilo */
		get tags() {
			var t = this.element;
			var group = EQUIVALENT.filter(function (g) {
				return g.indexOf(t) !== -1;
			})[0];
			return group || [t];
		}

		matchStyle(el) {
			var self = this;
			return this.keys.every(function (k) {
				var v = self.style[k];
				return v !== null && v !== undefined && v !== '' && el.style[k] === normCss(k, v);
			});
		}

		matchExtras(el) {
			var self = this;
			return this.classes.every(function (c) {
				return el.classList.contains(c);
			}) && Object.keys(this.attributes).every(function (a) {
				return el.getAttribute(a) === String(self.attributes[a]);
			});
		}

		/**
		 * O elemento tem este estilo?
		 * @returns {false|'tag'|'css'} 'tag' = mesma tag (ou equivalente); 'css' = casa pelo CSS/atributos
		 */
		match(el) {
			if (!dom.isElement(el) || isMarker(el)) {
				return false;
			}
			if (this.element) {
				if (this.tags.indexOf(el.nodeName.toLowerCase()) === -1) {
					var eq = EQUIV_CSS[this.tags[0]];
					return eq && !this.keys.length && eq[1].test(el.style[eq[0]] || '') ? 'css' : false;
				}
				return this.matchStyle(el) && this.matchExtras(el) ? 'tag' : false;
			}
			if (!this.keys.length && !this.classes.length && !Object.keys(this.attributes).length) {
				return false;
			}
			return this.matchStyle(el) && this.matchExtras(el) ? 'css' : false;
		}

		applyTo(el) {
			var self = this;
			this.keys.forEach(function (k) {
				var v = self.style[k];
				el.style[k] = v === null || v === undefined ? '' : v;
			});
			this.classes.forEach(function (c) {
				el.classList.add(c);
			});
			Object.keys(this.attributes).forEach(function (a) {
				dom.attr(el, a, self.attributes[a]);
			});
			Style.cleanAttrs(el);
			return el;
		}

		create(doc) {
			return this.applyTo(doc.createElement(this.tag));
		}

		/** Tira o estilo do elemento: desembrulha (tag) ou remove CSS/classes/atributos */
		removeFrom(el, how) {
			if (how === 'tag' && this.element && !dom.isBlock(el)) {
				dom.unwrap(el);
				return;
			}
			if (this.element && how === 'css') {
				el.style[EQUIV_CSS[this.tags[0]][0]] = '';
			} else {
				this.removeProps(el);
			}
			Style.cleanAttrs(el);
			Style.unwrapBareSpan(el);
		}

		/** Remove as propriedades CSS, classes e atributos deste estilo (sem desembrulhar) */
		removeProps(el) {
			var self = this;
			this.keys.forEach(function (k) {
				el.style[k] = '';
			});
			this.classes.forEach(function (c) {
				el.classList.remove(c);
			});
			Object.keys(this.attributes).forEach(function (a) {
				el.removeAttribute(a);
			});
			Style.cleanAttrs(el);
		}

		static cleanAttrs(el) {
			if (el.hasAttribute('style') && !el.style.length) {
				el.removeAttribute('style');
			}
			if (el.hasAttribute('class') && !el.className.trim()) {
				el.removeAttribute('class');
			}
		}

		static unwrapBareSpan(el) {
			if (dom.isTag(el, ['span', 'font']) && !el.attributes.length && el.parentNode) {
				dom.unwrap(el);
				return true;
			}
			return false;
		}
	}

	Style.FORMAT_TAGS = FORMAT_TAGS;
	Style.EQUIVALENT = EQUIVALENT;
	DText.Style = Style;

	/* ---------------------------------------------------------------------- */
	/* Métodos acrescentados ao editor.s                                       */
	/* ---------------------------------------------------------------------- */

	var proto = Selection.prototype;

	/** Raiz para buscas de estilo inline: o bloco do nó, ou a área */
	proto._inlineRoot = function (node) {
		return dom.closestBlock(node, this.area) || this.area;
	};

	/** Ancestrais (de dentro para fora, até o bloco) que satisfazem fn */
	proto._ancestors = function (node, fn) {
		var root = this._inlineRoot(node);
		var res = [];
		for (var n = node; n && n !== root; n = n.parentNode) {
			if (dom.isElement(n) && !dom.isBlock(n) && fn(n)) {
				res.push(n);
			}
		}
		return res;
	};

	/** Textos selecionados entre os marcadores */
	proto._markedTexts = function (m) {
		var self = this;
		return this.textsBetween(m.start, m.end).filter(function (t) {
			return t.nodeValue.length && !self.isFormattingSpace(t);
		});
	};

	/**
	 * Aplica ou remove um estilo na seleção.
	 * @param {object} options { element, style, className, attributes, block }
	 * @param {object} [cfg] { toggle: true, mode: 'apply'|'remove' }
	 */
	proto.commitStyle = function (options, cfg) {
		cfg = u.extend({ toggle: true }, cfg || {});
		var editor = this.editor;
		if (editor.events.fire('beforeCommitStyle', options, cfg) === false) {
			return;
		}
		this._ensure();
		var st = new Style(options);

		if (st.isBlock) {
			this._commitBlock(st, cfg);
		} else if (this.isCollapsed()) {
			this._commitCollapsed(st, cfg);
		} else {
			this._commitInline(st, cfg);
		}
		editor.events.fire('afterCommitStyle', options, cfg);
	};

	/** Cursor colapsado: sai do estilo (dividindo o elemento) ou cria um elemento vazio para digitar */
	proto._commitCollapsed = function (st, cfg) {
		var node = this.range.startContainer;
		var found = this._ancestors(node, function (n) {
			return st.match(n);
		});
		var inside = found.length > 0;

		if (inside && (cfg.mode === 'remove' || (cfg.mode !== 'apply' && cfg.toggle !== false))) {
			this._exit(function (n) {
				return !!st.match(n);
			});
			return;
		}
		if (cfg.mode === 'remove' || (inside && !st.keys.length)) {
			return;
		}
		// Span vazio (criado agora há pouco): aplica o estilo nele mesmo
		if (st.tag === 'span') {
			var empty = this._ancestors(node, function (n) {
				return dom.isTag(n, 'span') && isEmptyPart(n);
			})[0];
			if (empty) {
				st.applyTo(empty);
				return;
			}
		}
		var doc = this.doc;
		this.wrapInTag(function () {
			return st.create(doc);
		});
	};

	/**
	 * Tira o cursor de dentro dos elementos que satisfazem matchFn: divide o mais externo
	 * na posição do cursor e insere um texto invisível entre as partes (mantendo os
	 * elementos intermediários que não casam, ex.: itálico ao sair do negrito).
	 */
	proto._exit = function (matchFn) {
		var r = this.range;
		var container = r.startContainer;
		var found = this._ancestors(container, matchFn);
		var M = found[found.length - 1];
		if (!M) {
			return;
		}
		var chain = [];
		for (var n = dom.isText(container) ? container.parentNode : container; n && n !== M; n = n.parentNode) {
			if (!matchFn(n)) {
				chain.unshift(n.cloneNode(false));
			}
		}

		var after = this.doc.createRange();
		after.setStart(r.startContainer, r.startOffset);
		after.setEnd(M, M.childNodes.length);
		var frag = after.extractContents();

		var text = this.doc.createTextNode(INV);
		var middle = text;
		if (chain.length) {
			middle = chain[0];
			var deepest = chain.reduce(function (parent, child) {
				parent.appendChild(child);
				return child;
			});
			deepest.appendChild(text);
		}
		dom.after(M, middle);

		if (!isEmptyPart(frag)) {
			var clone = M.cloneNode(false);
			clone.removeAttribute('id');
			clone.appendChild(frag);
			dom.after(middle, clone);
		}
		if (isEmptyPart(M)) {
			dom.remove(M);
		}
		this._collapseAt(text, 1);
	};

	/** Seleção com conteúdo: aplica ou remove em todos os textos selecionados */
	proto._commitInline = function (st, cfg) {
		var self = this;
		var doc = this.doc;
		var matchFn = function (n) {
			return st.match(n);
		};

		this.preserve(function (m) {
			var texts = self._markedTexts(m);
			if (!texts.length) {
				return;
			}
			var matched = texts.map(function (t) {
				return self._ancestors(t.parentNode, matchFn);
			});
			var all = matched.every(function (list) {
				return list.length > 0;
			});
			var remove = cfg.mode === 'remove' || (cfg.mode !== 'apply' && cfg.toggle !== false && all);

			if (remove) {
				var ms = [];
				matched.forEach(function (list) {
					list.forEach(function (el) {
						if (ms.indexOf(el) === -1) {
							ms.push(el);
						}
					});
				});
				ms.forEach(function (M) {
					var how = st.match(M);
					self._splitOut(M, texts, m);
					st.removeFrom(M, how);
				});
			} else {
				// Com tag (strong...), os textos já formatados também entram: assim trechos vizinhos
				// viram um elemento só e o duplicado interno é removido na limpeza.
				var targets = st.element ? texts : texts.filter(function (t, i) {
					return !matched[i].length;
				});
				var wrappers = self.wrapNodes(targets, function () {
					return st.create(doc);
				}, st.tag === 'span' ? function (el) {
					if (dom.isTag(el, 'span')) {
						st.applyTo(el);
						return true;
					}
					return false;
				} : null);

				// Dentro do novo elemento, o mesmo estilo nos descendentes fica redundante
				wrappers.forEach(function (w) {
					Array.prototype.slice.call(w.querySelectorAll('*')).forEach(function (d) {
						if (isMarker(d)) {
							return;
						}
						var how = st.match(d);
						if (how) {
							st.removeFrom(d, how);
						} else if (st.keys.length && !st.element) {
							st.keys.forEach(function (k) {
								d.style[k] = '';
							});
							Style.cleanAttrs(d);
							Style.unwrapBareSpan(d);
						}
					});
				});
			}

			var roots = [];
			texts.forEach(function (t) {
				var root = t.isConnected ? self._inlineRoot(t) : null;
				if (root && roots.indexOf(root) === -1) {
					roots.push(root);
				}
			});
			roots.forEach(function (root) {
				self.normalizeInline(root);
			});
		});
	};

	/**
	 * Divide o elemento M para que só a parte com os textos selecionados fique nele:
	 * o que vem antes/depois vai para cópias de M.
	 */
	proto._splitOut = function (M, texts, m) {
		if (!M.parentNode) {
			return;
		}
		var inside = texts.filter(function (t) {
			return dom.contains(M, t);
		});
		if (!inside.length) {
			return;
		}
		var bStart = m.start && dom.contains(M, m.start) ? m.start : inside[0];
		var bEnd = m.end && dom.contains(M, m.end) ? m.end : inside[inside.length - 1];

		var r1 = this.doc.createRange();
		r1.setStart(M, 0);
		r1.setEndBefore(bStart);
		var before = r1.extractContents();
		if (!isEmptyPart(before)) {
			var c1 = M.cloneNode(false);
			c1.removeAttribute('id');
			c1.appendChild(before);
			dom.before(M, c1);
		}

		var r2 = this.doc.createRange();
		r2.setStartAfter(bEnd);
		r2.setEnd(M, M.childNodes.length);
		var after = r2.extractContents();
		if (!isEmptyPart(after)) {
			var c2 = M.cloneNode(false);
			c2.removeAttribute('id');
			c2.appendChild(after);
			dom.after(M, c2);
		}
	};

	/**
	 * Limpa a formatação inline dentro de root: elementos duplicados aninhados
	 * (<strong><b>), elementos vazios, spans sem atributos e vizinhos iguais (mescla).
	 */
	proto.normalizeInline = function (root) {
		var list = function () {
			return Array.prototype.slice.call(root.querySelectorAll('*')).filter(function (el) {
				return FORMAT_TAGS.test(el.nodeName) && !isMarker(el);
			});
		};
		var groupOf = function (el) {
			var name = el.nodeName.toLowerCase();
			var g = EQUIVALENT.filter(function (x) {
				return x.indexOf(name) !== -1;
			})[0];
			return g ? g[0] : name;
		};

		// 1. aninhados duplicados
		list().forEach(function (el) {
			if (dom.isTag(el, 'span') || !el.parentNode) {
				return;
			}
			var g = groupOf(el);
			for (var p = el.parentNode; p && p !== root; p = p.parentNode) {
				if (dom.isElement(p) && FORMAT_TAGS.test(p.nodeName) && groupOf(p) === g && !el.attributes.length) {
					dom.unwrap(el);
					return;
				}
			}
		});

		// 2. vazios e spans sem atributos (de dentro para fora)
		list().reverse().forEach(function (el) {
			if (!el.parentNode) {
				return;
			}
			if (dom.text(el) === '' && !el.querySelector(CONTENT_SELECTOR)) {
				if (el.querySelector('[data-dt-marker]')) {
					dom.unwrap(el);
				} else {
					dom.remove(el);
				}
				return;
			}
			Style.unwrapBareSpan(el);
		});

		// 3. mescla vizinhos iguais
		list().forEach(function (el) {
			if (!el.parentNode) {
				return;
			}
			var prev = Selection.prevMeaningful(el);
			if (!dom.isElement(prev) || prev.nodeName !== el.nodeName || !sameAttrs(prev, el)) {
				return;
			}
			while (prev.nextSibling !== el) {
				prev.appendChild(prev.nextSibling);
			}
			while (el.firstChild) {
				prev.appendChild(el.firstChild);
			}
			dom.remove(el);
		});
	};

	function sameAttrs(a, b) {
		if (a.attributes.length !== b.attributes.length) {
			return false;
		}
		return Array.prototype.every.call(a.attributes, function (attr) {
			if (attr.name === 'style') {
				return a.style.cssText === b.style.cssText;
			}
			return b.getAttribute(attr.name) === attr.value;
		});
	}

	/** Estilos de bloco: troca a tag dos blocos (p, h1...) ou aplica CSS (text-align...) */
	proto._commitBlock = function (st, cfg) {
		var self = this;
		var editor = this.editor;
		var defTag = editor.o.enter && editor.o.enter !== 'br' ? editor.o.enter : 'p';

		this.preserve(function () {
			var blocks = self.getSelectedBlocks(true).filter(function (b) {
				return b !== self.area;
			});
			if (!blocks.length) {
				return;
			}

			if (st.element) {
				var tag = st.element;
				var all = blocks.every(function (b) {
					return dom.isTag(b, tag) || (FIXED_BLOCKS.test(b.nodeName) && tag === defTag);
				});
				if (cfg.mode === 'remove' || (cfg.mode !== 'apply' && cfg.toggle !== false && all)) {
					tag = defTag;
				}
				blocks.forEach(function (b) {
					var target = b;
					if (dom.isTag(b, tag)) {
						target = b;
					} else if (FIXED_BLOCKS.test(b.nodeName)) {
						if (tag === defTag) {
							return;
						}
						target = self.doc.createElement(tag);
						while (b.firstChild) {
							target.appendChild(b.firstChild);
						}
						b.appendChild(target);
					} else if (FIXED_BLOCKS.test(b.parentNode.nodeName) && tag === defTag && b.parentNode.childNodes.length === 1) {
						// <li><h2>..</h2></li> → volta a <li>..</li>
						dom.unwrap(b);
						return;
					} else {
						target = dom.replaceTag(b, tag, true);
					}
					if (tag === st.element) {
						st.applyTo(target);
					}
				});
				return;
			}

			var allHave = blocks.every(function (b) {
				return st.matchStyle(b) && st.matchExtras(b);
			});
			var remove = cfg.mode === 'remove' || (cfg.mode !== 'apply' && cfg.toggle !== false && allHave);
			blocks.forEach(function (b) {
				if (remove) {
					st.removeProps(b);
				} else {
					st.applyTo(b);
				}
			});
		});
	};

	/**
	 * O cursor (início da seleção) está dentro deste estilo?
	 * Para estilos de bloco, todos os blocos selecionados precisam tê-lo.
	 */
	proto.isActive = function (options) {
		if (!this.isInsideEditor()) {
			return false;
		}
		var st = options instanceof Style ? options : new Style(options);
		if (st.isBlock) {
			var blocks = this.getSelectedBlocks(false);
			return blocks.length > 0 && blocks.every(function (b) {
				if (st.element) {
					return dom.isTag(b, st.element) && st.matchStyle(b) && st.matchExtras(b);
				}
				return st.matchStyle(b) && st.matchExtras(b);
			});
		}
		var r = this.range;
		var node = r.startContainer;
		// Seleção começando entre elementos: desce até o primeiro nó selecionado
		if (!r.collapsed && dom.isElement(node) && node.childNodes[r.startOffset]) {
			node = node.childNodes[r.startOffset];
			while (dom.isElement(node) && node.firstChild && !dom.isBlock(node.firstChild)) {
				node = node.firstChild;
			}
		}
		// Seleção começando no fim de um texto: considera o próximo texto
		if (!r.collapsed && node === r.startContainer && dom.isText(node) && r.startOffset === node.nodeValue.length) {
			var walker = this.doc.createTreeWalker(this.area, 4);
			walker.currentNode = node;
			var next = walker.nextNode();
			if (next && r.intersectsNode(next)) {
				node = next;
			}
		}
		return this._ancestors(node, function (n) {
			return st.match(n);
		}).length > 0;
	};

	/**
	 * Remove a formatação inline da seleção (b, i, u, span, font...). Links são mantidos,
	 * só perdem o atributo style. Com o cursor colapsado, sai de toda a formatação.
	 */
	proto.removeFormat = function () {
		this._ensure();
		var self = this;
		var isFormat = function (n) {
			return FORMAT_TAGS.test(n.nodeName) && !isMarker(n);
		};
		if (this.isCollapsed()) {
			if (this._ancestors(this.range.startContainer, isFormat).length) {
				this._exit(isFormat);
			}
			return;
		}
		this.preserve(function (m) {
			var texts = self._markedTexts(m);
			var ms = [];
			var styled = [];
			texts.forEach(function (t) {
				self._ancestors(t.parentNode, function (n) {
					return !isMarker(n);
				}).forEach(function (el) {
					var list = isFormat(el) ? ms : styled;
					if (list.indexOf(el) === -1) {
						list.push(el);
					}
				});
			});
			ms.forEach(function (M) {
				self._splitOut(M, texts, m);
				dom.unwrap(M);
			});
			styled.forEach(function (el) {
				el.removeAttribute('style');
			});
			// formatação dentro de elementos totalmente selecionados (ex.: <a><b>x</b></a>)
			texts.forEach(function (t) {
				var root = self._inlineRoot(t);
				if (root.isConnected) {
					self.normalizeInline(root);
				}
			});
		});
	};
})(window.DText);
