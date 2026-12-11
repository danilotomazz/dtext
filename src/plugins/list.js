/**
 * Plugin "list": listas com marcadores e numeradas, com estilos.
 *
 *   editor.execCommand('insertunorderedlist');            // alterna <ul>
 *   editor.execCommand('insertunorderedlist', 'square');  // disc | circle | square | default
 *   editor.execCommand('insertorderedlist', 'upper-roman'); // decimal | lower-alpha | upper-alpha | lower-roman | upper-roman | default
 *
 * Com estilo: se o cursor já está numa lista do mesmo tipo, só troca o estilo.
 * DText.lists (usado também pela lista de tarefas e pelo recuo):
 *   DText.lists.toggle(editor, tipo, estilo)  — tipo: DText.lists.kinds.ul | .ol | .todo (definido pelo plugin todolist)
 *   DText.lists.closestItem(editor, nó) · closestList(editor, nó) · unlistItems(editor, lis) · sink(li) · lift(editor, li)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	var KEEP_AS_CHILD = /^(H[1-6]|BLOCKQUOTE|PRE|TABLE|FIGURE)$/;

	/** Tipos de lista: { tag, match(lista), setup(lista, editor), teardown(lista) } */
	var kinds = {
		ul: {
			tag: 'ul',
			match: function (l) {
				return dom.isTag(l, 'ul') && !l.classList.contains('dt-todo');
			}
		},
		ol: {
			tag: 'ol',
			match: function (l) {
				return dom.isTag(l, 'ol');
			}
		}
	};

	function closestItem(editor, node) {
		return node ? dom.closest(node, 'li', editor.area) : null;
	}

	function closestList(editor, node) {
		return node ? dom.closest(node, ['ul', 'ol'], editor.area) : null;
	}

	function kindOf(list) {
		var found = null;
		Object.keys(kinds).some(function (k) {
			if (kinds[k].match(list)) {
				found = kinds[k];
				return true;
			}
			return false;
		});
		return found;
	}

	function setStyle(list, style) {
		if (style === undefined || style === null) {
			return;
		}
		list.style.listStyleType = style === 'default' || style === '' ? '' : style;
		DText.Style.cleanAttrs(list);
	}

	/** Troca o tipo da lista (ul <-> ol <-> tarefas) */
	function convert(editor, list, kind) {
		var old = kindOf(list);
		if (old && old.teardown) {
			old.teardown(list, editor);
		}
		list.style.listStyleType = '';
		DText.Style.cleanAttrs(list);
		if (!dom.isTag(list, kind.tag)) {
			list = dom.replaceTag(list, kind.tag, true);
		}
		if (kind.setup) {
			kind.setup(list, editor);
		}
		return list;
	}

	/** Remove os <li> da lista, transformando-os em parágrafos (divide a lista se preciso) */
	function unlistItems(editor, items) {
		var doc = editor.doc;
		var tag = H.defaultBlock(editor);
		items.forEach(function (li) {
			var list = li.parentNode;
			if (!list || !dom.isTag(list, ['ul', 'ol'])) {
				return;
			}
			// irmãos depois do li vão para uma lista nova
			var after = list.cloneNode(false);
			after.removeAttribute('id');
			while (li.nextSibling) {
				after.appendChild(li.nextSibling);
			}
			var frag = doc.createDocumentFragment();
			var block = null;
			var nested = [];
			Array.prototype.slice.call(li.childNodes).forEach(function (c) {
				if (dom.isTag(c, ['ul', 'ol'])) {
					nested.push(c);
				} else if (dom.isElement(c) && c.classList.contains('dt-todo-check')) {
					return; // caixa da lista de tarefas
				} else if (dom.isBlock(c)) {
					block = null;
					frag.appendChild(c);
				} else {
					if (!block) {
						block = doc.createElement(tag);
						frag.appendChild(block);
					}
					block.appendChild(c);
				}
			});
			if (!frag.firstChild) {
				frag.appendChild(H.emptyBlock(editor));
			}
			nested.forEach(function (n) {
				frag.appendChild(n);
			});
			// lista aninhada dentro de outro li: o conteúdo fica no li de cima
			dom.after(list, after);
			list.parentNode.insertBefore(frag, after);
			dom.remove(li);
			[list, after].forEach(function (l) {
				if (!l.querySelector('li')) {
					dom.remove(l);
				}
			});
		});
	}

	/** Coloca os blocos (não-lista) numa lista nova, agrupando os vizinhos */
	function wrapBlocks(editor, blocks, kind, style) {
		var doc = editor.doc;
		H.groupSiblings(blocks).forEach(function (group) {
			var list = doc.createElement(kind.tag);
			group[0].parentNode.insertBefore(list, group[0]);
			group.forEach(function (b) {
				var li = doc.createElement('li');
				if (KEEP_AS_CHILD.test(b.nodeName) || dom.isTag(b, ['ul', 'ol'])) {
					li.appendChild(b);
				} else {
					while (b.firstChild) {
						li.appendChild(b.firstChild);
					}
					if (b.style && b.style.textAlign) {
						li.style.textAlign = b.style.textAlign;
					}
					dom.remove(b);
				}
				if (!li.firstChild) {
					li.appendChild(doc.createElement('br'));
				}
				list.appendChild(li);
			});
			if (kind.setup) {
				kind.setup(list, editor);
			}
			setStyle(list, style);
			// junta com uma lista igual logo antes
			var prev = list.previousElementSibling;
			if (prev && kind.match(prev) && prev.style.listStyleType === list.style.listStyleType) {
				while (list.firstChild) {
					prev.appendChild(list.firstChild);
				}
				dom.remove(list);
			}
		});
	}

	/**
	 * Alterna a lista na seleção.
	 * @param {Editor} editor
	 * @param {object} kind DText.lists.kinds.*
	 * @param {string} [style] list-style-type ('default' remove)
	 */
	function toggle(editor, kind, style) {
		editor.s.preserve(function () {
			var blocks = editor.s.getSelectedBlocks(true).filter(function (b) {
				return b !== editor.area;
			});
			if (!blocks.length) {
				return;
			}
			var items = [];
			var plain = [];
			blocks.forEach(function (b) {
				var li = closestItem(editor, b);
				if (li) {
					if (items.indexOf(li) === -1) {
						items.push(li);
					}
				} else {
					plain.push(b);
				}
			});
			var lists = [];
			items.forEach(function (li) {
				if (lists.indexOf(li.parentNode) === -1) {
					lists.push(li.parentNode);
				}
			});

			if (!plain.length && lists.length && lists.every(kind.match)) {
				if (style !== undefined && style !== null) {
					lists.forEach(function (l) {
						setStyle(l, style);
					});
				} else {
					unlistItems(editor, items);
				}
				return;
			}
			lists.forEach(function (l) {
				if (!kind.match(l)) {
					l = convert(editor, l, kind);
				}
				setStyle(l, style);
			});
			if (plain.length) {
				// blocos soltos sobem até o filho do contêiner (ex.: <p> dentro de coluna/caixa)
				var tops = [];
				plain.forEach(function (b) {
					var n = b;
					while (n.parentNode && n.parentNode !== editor.area && !H.isContainer(n.parentNode, editor) &&
						!dom.isTag(n.parentNode, ['td', 'th', 'li', 'blockquote'])) {
						n = n.parentNode;
					}
					if (tops.indexOf(n) === -1) {
						tops.push(n);
					}
				});
				wrapBlocks(editor, tops, kind, style);
			}
		});
	}

	/** Recuo em lista: o li passa para uma sublista do item anterior */
	function sink(li) {
		var prev = li.previousElementSibling;
		if (!prev || !dom.isTag(prev, 'li')) {
			return false;
		}
		var list = li.parentNode;
		var sub = prev.lastElementChild;
		if (!sub || !dom.isTag(sub, ['ul', 'ol'])) {
			sub = list.cloneNode(false);
			sub.removeAttribute('id');
			sub.removeAttribute('style');
			prev.appendChild(sub);
		}
		sub.appendChild(li);
		// a sublista do próprio li vem junto (fica no mesmo nível)
		var own = li.lastElementChild;
		if (own && dom.isTag(own, ['ul', 'ol'])) {
			while (own.firstChild) {
				sub.appendChild(own.firstChild);
			}
			dom.remove(own);
		}
		return true;
	}

	/** Diminui o nível: o li sobe para a lista de cima (ou vira parágrafo no 1º nível) */
	function lift(editor, li) {
		var list = li.parentNode;
		var parentLi = list && list.parentNode;
		if (!parentLi || !dom.isTag(parentLi, 'li')) {
			unlistItems(editor, [li]);
			return;
		}
		// irmãos seguintes viram sublista do li
		if (li.nextElementSibling) {
			var rest = list.cloneNode(false);
			rest.removeAttribute('id');
			while (li.nextSibling) {
				rest.appendChild(li.nextSibling);
			}
			li.appendChild(rest);
		}
		dom.after(parentLi, li);
		if (!list.querySelector('li')) {
			dom.remove(list);
		}
	}

	DText.lists = {
		kinds: kinds,
		kindOf: kindOf,
		closestItem: closestItem,
		closestList: closestList,
		toggle: toggle,
		convert: convert,
		unlistItems: unlistItems,
		sink: sink,
		lift: lift
	};

	DText.plugins.add('list', function (editor) {
		[['insertunorderedlist', 'ul'], ['insertorderedlist', 'ol']].forEach(function (x) {
			var kind = kinds[x[1]];
			editor.registerCommand(x[0], {
				exec: function (cmd, style) {
					toggle(editor, kind, style);
				},
				isActive: function (cmd, style) {
					var l = closestList(editor, editor.s.current());
					if (!l || !kind.match(l)) {
						return false;
					}
					if (style === undefined || style === null) {
						return true;
					}
					return style === 'default' ? !l.style.listStyleType : l.style.listStyleType === style;
				}
			});
		});
	});

	/** Botão dividido: o clique alterna a lista; a seta escolhe o estilo */
	function listControl(command, styles) {
		return {
			split: true,
			exec: function (editor) {
				editor.execCommand(command);
			},
			list: styles.map(function (s) {
				return { value: s[0], label: s[1], command: command };
			})
		};
	}

	DText.config.control('ul', listControl('insertunorderedlist', [
		['default', 'Default'], ['disc', 'Disc'], ['circle', 'Circle'], ['square', 'Square']
	]));
	DText.config.control('ol', listControl('insertorderedlist', [
		['default', 'Default'], ['decimal', '1. 2. 3.'], ['lower-alpha', 'a. b. c.'], ['upper-alpha', 'A. B. C.'],
		['lower-roman', 'i. ii. iii.'], ['upper-roman', 'I. II. III.']
	]));
})(window.DText);
