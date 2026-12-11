/**
 * Plugin "todolist": lista de tarefas com caixas de seleção clicáveis.
 *
 *   editor.execCommand('todolist');   // alterna a lista de tarefas nos blocos selecionados
 *
 * HTML salvo (aparece no site sem o CSS do editor; o estado marcado fica no atributo checked):
 *   <ul class="dt-todo" style="list-style:none;padding-left:0.2em">
 *     <li class="dt-todo-item" data-checked="true" style="text-decoration:line-through;color:#6b7280">
 *       <input type="checkbox" class="dt-todo-check" checked disabled style="margin:0 0.5em 0 0"> Texto</li>
 *   </ul>
 * No editor a caixa não é desativada (disabled só vai para o editor.value) e o clique alterna o estado.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var CHECK_STYLE = 'margin:0 0.5em 0 0;vertical-align:middle;';
	var DONE_STYLE = { textDecoration: 'line-through', color: '#6b7280' };

	function isTodo(list) {
		return dom.isTag(list, 'ul') && list.classList.contains('dt-todo');
	}

	function checkbox(doc) {
		return dom.create('input', { type: 'checkbox', class: 'dt-todo-check', style: CHECK_STYLE }, null, doc);
	}

	/** Marca/desmarca o item */
	function setChecked(li, on) {
		var box = firstCheck(li);
		if (box) {
			box.checked = on;
			if (on) {
				box.setAttribute('checked', '');
			} else {
				box.removeAttribute('checked');
			}
		}
		li.setAttribute('data-checked', on ? 'true' : 'false');
		li.style.textDecoration = on ? DONE_STYLE.textDecoration : '';
		li.style.color = on ? DONE_STYLE.color : '';
		DText.Style.cleanAttrs(li);
	}

	/** A caixa do item: o primeiro nó (ignorando textos vazios), se for a caixa */
	function firstCheck(li) {
		var c = li.firstChild;
		while (c && dom.isText(c) && !c.nodeValue.replace(dom.INVISIBLE_SPACE_REG, '').trim()) {
			c = c.nextSibling;
		}
		return dom.isElement(c) && c.classList.contains('dt-todo-check') ? c : null;
	}

	/** Garante uma caixa (só uma) no início de cada item da lista */
	function normalizeList(list) {
		var doc = list.ownerDocument;
		list.style.listStyle = 'none';
		list.style.paddingLeft = '0.2em';
		Array.prototype.forEach.call(list.children, function (li) {
			if (!dom.isTag(li, 'li')) {
				return;
			}
			li.classList.add('dt-todo-item');
			// caixas fora do lugar (ex.: depois de Enter) são removidas
			Array.prototype.slice.call(li.querySelectorAll('.dt-todo-check')).forEach(function (c) {
				if (c.parentNode.closest('li') === li && c !== firstCheck(li)) {
					dom.remove(c);
				}
			});
			var box = firstCheck(li);
			if (!box) {
				box = checkbox(doc);
				li.insertBefore(box, li.firstChild);
				setChecked(li, false); // item novo (Enter copia os atributos do anterior)
			}
			box.removeAttribute('disabled');
			box.checked = box.hasAttribute('checked');
			li.setAttribute('data-checked', box.checked ? 'true' : 'false');
		});
	}

	function teardown(list) {
		list.classList.remove('dt-todo');
		list.style.listStyle = '';
		list.style.paddingLeft = '';
		DText.Style.cleanAttrs(list);
		Array.prototype.forEach.call(list.children, function (li) {
			var box = firstCheck(li);
			if (box) {
				dom.remove(box);
			}
			li.classList.remove('dt-todo-item');
			li.removeAttribute('data-checked');
			li.style.textDecoration = '';
			li.style.color = '';
			DText.Style.cleanAttrs(li);
		});
	}

	DText.plugins.add('todolist', {
		requires: ['list'],
		init: function (editor) {
			var kind = {
				tag: 'ul',
				match: isTodo,
				setup: function (list) {
					list.classList.add('dt-todo');
					normalizeList(list);
				},
				teardown: teardown
			};
			DText.lists.kinds.todo = kind;

			editor.registerCommand('todolist', {
				exec: function () {
					DText.lists.toggle(editor, kind);
				},
				isActive: function () {
					var l = DText.lists.closestList(editor, editor.s.current());
					return !!l && isTodo(l);
				}
			});

			var all = function (root) {
				Array.prototype.forEach.call(root.querySelectorAll('ul.dt-todo'), normalizeList);
			};

			// clique na caixa: alterna (sem mover o cursor)
			editor.events.on('mousedown.dttodo', function (e) {
				if (e.target && e.target.classList && e.target.classList.contains('dt-todo-check')) {
					e.preventDefault();
					if (editor.isReadOnly || editor.isDisabled) {
						return;
					}
					var li = e.target.parentNode;
					setChecked(li, !e.target.hasAttribute('checked'));
					editor.synchronize();
					editor.events.fire('afterCommand', 'todolist');
				}
			});
			editor.events.on('click.dttodo', function (e) {
				if (e.target && e.target.classList && e.target.classList.contains('dt-todo-check')) {
					e.preventDefault(); // o estado já foi trocado no mousedown
				}
			});

			// Enter/colar podem criar itens sem caixa ou com caixa duplicada
			editor.events.on('keyup.dttodo', function (e) {
				var l = DText.lists.closestList(editor, editor.s.current());
				if ((e.key === 'Enter' || e.key === 'Backspace' || e.key === 'Delete') && l && isTodo(l)) {
					normalizeList(l);
				}
			});
			editor.events.on('afterSetValue.dttodo', function () {
				all(editor.area);
			});
			// no HTML salvo a caixa fica desativada (no site o leitor não muda o estado)
			editor.events.on('beforeGetValue.dttodo', function (clone) {
				Array.prototype.forEach.call(clone.querySelectorAll('ul.dt-todo .dt-todo-check'), function (c) {
					c.setAttribute('disabled', '');
				});
			});
			all(editor.area);
		},
		destroy: function (editor) {
			editor.events.off('.dttodo');
		}
	});
})(window.DText);
