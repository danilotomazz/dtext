/**
 * DText.dom — utilitários de DOM usados pelo núcleo e pelos plugins.
 */
(function (DText) {
	'use strict';

	var BLOCK_TAGS = /^(ADDRESS|ARTICLE|ASIDE|BLOCKQUOTE|BODY|CANVAS|DD|DETAILS|DIV|DL|DT|FIELDSET|FIGCAPTION|FIGURE|FOOTER|FORM|H[1-6]|HEADER|HR|LI|MAIN|NAV|NOSCRIPT|OL|OUTPUT|P|PRE|SECTION|SUMMARY|TABLE|TBODY|TD|TFOOT|TH|THEAD|TR|UL|VIDEO)$/;
	var VOID_TAGS = /^(AREA|BASE|BR|COL|EMBED|HR|IMG|INPUT|LINK|META|PARAM|SOURCE|TRACK|WBR)$/;
	/** Elementos que contam como "conteúdo" mesmo sem texto */
	var CONTENT_TAGS = /^(IMG|IFRAME|VIDEO|AUDIO|OBJECT|EMBED|HR|TABLE|INPUT|SELECT|TEXTAREA|CANVAS|SVG)$/;

	var INVISIBLE_SPACE = '﻿';
	var INVISIBLE_SPACE_REG = /﻿/g;

	var dom = {
		INVISIBLE_SPACE: INVISIBLE_SPACE,
		INVISIBLE_SPACE_REG: INVISIBLE_SPACE_REG,
		ELEMENT: 1,
		TEXT: 3,

		/**
		 * create('a', {href: '#', class: 'x', style: {color: 'red'}, dataset: {id: 1}}, ['texto', nó], doc)
		 */
		create: function (tag, attrs, children, doc) {
			doc = doc || document;
			var el = doc.createElement(tag);
			if (attrs) {
				Object.keys(attrs).forEach(function (k) {
					var v = attrs[k];
					if (v === null || v === undefined || v === false) {
						return;
					}
					if (k === 'style' && typeof v === 'object') {
						DText.utils.css(el, v);
					} else if (k === 'dataset' && typeof v === 'object') {
						Object.keys(v).forEach(function (d) {
							el.dataset[d] = v[d];
						});
					} else if (k === 'className' || k === 'class') {
						el.className = v;
					} else {
						el.setAttribute(k, v === true ? '' : v);
					}
				});
			}
			dom.appendAll(el, children, doc);
			return el;
		},

		appendAll: function (parent, children, doc) {
			if (children === null || children === undefined) {
				return parent;
			}
			if (!Array.isArray(children)) {
				children = [children];
			}
			children.forEach(function (c) {
				if (c === null || c === undefined || c === false) {
					return;
				}
				parent.appendChild(dom.isNode(c) ? c : (doc || document).createTextNode(String(c)));
			});
			return parent;
		},

		/** HTML -> DocumentFragment (scripts não executam) */
		fromHTML: function (html, doc) {
			var t = (doc || document).createElement('template');
			t.innerHTML = html;
			return t.content;
		},

		isNode: function (n) {
			return !!n && typeof n === 'object' && typeof n.nodeType === 'number';
		},

		isElement: function (n) {
			return !!n && n.nodeType === 1;
		},

		isText: function (n) {
			return !!n && n.nodeType === 3;
		},

		/** isTag(node, 'p') | isTag(node, ['h1','h2']) */
		isTag: function (n, tags) {
			if (!dom.isElement(n)) {
				return false;
			}
			var name = n.nodeName.toLowerCase();
			return Array.isArray(tags) ? tags.indexOf(name) !== -1 : name === String(tags).toLowerCase();
		},

		isBlock: function (n) {
			return dom.isElement(n) && BLOCK_TAGS.test(n.nodeName);
		},

		isInline: function (n) {
			return dom.isText(n) || (dom.isElement(n) && !BLOCK_TAGS.test(n.nodeName));
		},

		isVoid: function (n) {
			return dom.isElement(n) && VOID_TAGS.test(n.nodeName);
		},

		/** Texto sem espaços invisíveis */
		text: function (n) {
			return (n.textContent || '').replace(INVISIBLE_SPACE_REG, '');
		},

		/** Vazio = sem texto visível e sem elementos de conteúdo (img, tabela, vídeo...) */
		isEmpty: function (n) {
			if (!n) {
				return true;
			}
			if (dom.isText(n)) {
				return dom.text(n).replace(/[\s ]/g, '') === '';
			}
			if (!dom.isElement(n)) {
				return true;
			}
			if (CONTENT_TAGS.test(n.nodeName)) {
				return false;
			}
			if (dom.text(n).replace(/[\s ]/g, '') !== '') {
				return false;
			}
			return !n.querySelector('img,iframe,video,audio,object,embed,hr,table,input,select,textarea,canvas,svg');
		},

		/**
		 * Sobe a partir de `node` (inclusive) até `root` (exclusive) procurando um nó que satisfaça `cond`.
		 * cond: função(nó) | nome de tag | lista de tags
		 */
		closest: function (node, cond, root) {
			var test = dom._condition(cond);
			var n = node;
			while (n && n !== root) {
				if (test(n)) {
					return n;
				}
				n = n.parentNode;
			}
			return null;
		},

		/** Bloco mais próximo dentro de root */
		closestBlock: function (node, root) {
			return dom.closest(node, dom.isBlock, root);
		},

		_condition: function (cond) {
			if (typeof cond === 'function') {
				return cond;
			}
			return function (n) {
				return dom.isTag(n, cond);
			};
		},

		/** root contém node (ou é o próprio node) */
		contains: function (root, node) {
			return !!root && !!node && (root === node || root.contains(node));
		},

		/** Percorre a árvore em profundidade. Se fn devolver false, interrompe. */
		each: function (root, fn) {
			var n = root.firstChild;
			while (n) {
				var next = n.nextSibling;
				if (fn(n) === false) {
					return false;
				}
				if (n.parentNode && n.firstChild && dom.each(n, fn) === false) {
					return false;
				}
				n = next;
			}
			return true;
		},

		after: function (ref, node) {
			ref.parentNode.insertBefore(node, ref.nextSibling);
			return node;
		},

		before: function (ref, node) {
			ref.parentNode.insertBefore(node, ref);
			return node;
		},

		prepend: function (parent, node) {
			parent.insertBefore(node, parent.firstChild);
			return node;
		},

		remove: function (node) {
			if (node && node.parentNode) {
				node.parentNode.removeChild(node);
			}
		},

		/** Envolve node com um novo elemento (tag ou elemento pronto) */
		wrap: function (node, wrapper, doc) {
			var w = typeof wrapper === 'string' ? (doc || node.ownerDocument).createElement(wrapper) : wrapper;
			node.parentNode.insertBefore(w, node);
			w.appendChild(node);
			return w;
		},

		/** Remove o elemento mantendo os filhos no lugar */
		unwrap: function (el) {
			var parent = el.parentNode;
			if (!parent) {
				return;
			}
			while (el.firstChild) {
				parent.insertBefore(el.firstChild, el);
			}
			parent.removeChild(el);
		},

		/** Troca a tag do elemento mantendo filhos (e atributos, se copyAttrs) */
		replaceTag: function (el, tag, copyAttrs) {
			var n = el.ownerDocument.createElement(tag);
			if (copyAttrs !== false) {
				Array.prototype.forEach.call(el.attributes, function (a) {
					n.setAttribute(a.name, a.value);
				});
			}
			while (el.firstChild) {
				n.appendChild(el.firstChild);
			}
			if (el.parentNode) {
				el.parentNode.replaceChild(n, el);
			}
			return n;
		},

		/** attr(el, 'x') lê;  attr(el, 'x', 'v') define;  attr(el, 'x', null) remove */
		attr: function (el, name, value) {
			if (value === undefined) {
				return el.getAttribute(name);
			}
			if (value === null || value === false) {
				el.removeAttribute(name);
			} else {
				el.setAttribute(name, value === true ? '' : value);
			}
			return el;
		},

		toggleClass: function (el, cls, force) {
			el.classList.toggle(cls, force);
			return el;
		}
	};

	DText.dom = dom;
})(window.DText);
