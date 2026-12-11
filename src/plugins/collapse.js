/**
 * Plugin "collapse": bloco recolhível — uma linha de destaque que, clicada, mostra/oculta o restante da notícia.
 *
 *   editor.execCommand('collapse');            // envolve os blocos selecionados (ou cria um bloco novo)
 *   editor.execCommand('collapse', 'remove');  // desfaz, mantendo o texto (o título vira parágrafo)
 *
 * HTML (nativo do navegador: abre/fecha no site sem JavaScript e sem o CSS do DText):
 *   <details class="dt-collapse" style="…">
 *     <summary style="…">Leia a notícia completa</summary>
 *     <div class="dt-collapse-body" style="…"><p>…</p></div>
 *   </details>
 * No editor o bloco fica sempre aberto para edição (o atributo "open" não é salvo); o título é editável.
 * Opção collapse: { title, color } — título padrão e cor de destaque.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		collapse: {
			title: 'Read the full story',
			color: '#1d4ed8'
		}
	});

	var BOX_STYLE = 'margin:0 0 1em;border:1px solid #d0d7de;border-radius:6px;overflow:hidden;';
	var BODY_STYLE = 'padding:0.8em 1em 0.2em;';

	function summaryStyle(color) {
		return 'display:list-item;cursor:pointer;padding:0.7em 1em;font-weight:bold;color:' + color +
			';background:#f6f8fa;border-left:4px solid ' + color + ';';
	}

	function isBox(n) {
		return dom.isElement(n) && n.classList.contains('dt-collapse');
	}

	function closestBox(editor, node) {
		return node ? dom.closest(node, isBox, editor.area) : null;
	}

	function bodyOf(box) {
		var b = box.querySelector(':scope > .dt-collapse-body');
		if (!b) {
			b = box.ownerDocument.createElement('div');
			b.className = 'dt-collapse-body';
			Array.prototype.slice.call(box.childNodes).forEach(function (n) {
				if (!dom.isTag(n, 'summary')) {
					b.appendChild(n);
				}
			});
			box.appendChild(b);
		}
		return b;
	}

	/** Reaplica estilos e estrutura (também em HTML colado/salvo) */
	function setup(editor, box) {
		var o = editor.o.collapse || {};
		var doc = editor.doc;
		var sum = box.querySelector(':scope > summary');
		if (!sum) {
			sum = doc.createElement('summary');
			sum.textContent = editor.i18n(o.title || 'Read the full story');
			box.insertBefore(sum, box.firstChild);
		}
		box.style.cssText = BOX_STYLE;
		sum.style.cssText = summaryStyle(o.color || '#1d4ed8');
		var body = bodyOf(box);
		body.style.cssText = BODY_STYLE;
		if (!body.firstChild) {
			body.appendChild(H.emptyBlock(editor));
		}
		box.setAttribute('open', '');
		return box;
	}

	DText.plugins.add('collapse', function (editor) {
		var doc = editor.doc;
		var s = editor.s;

		var wrap = function () {
			var box = doc.createElement('details');
			box.className = 'dt-collapse';
			var body = doc.createElement('div');
			body.className = 'dt-collapse-body';
			box.appendChild(body);
			var blocks = [];
			if (!s.isCollapsed()) {
				blocks = H.topBlocks(editor, function (el) {
					return el === editor.area || (dom.isElement(el) && el.classList.contains('dt-col'));
				});
				blocks = blocks.length ? H.groupSiblings(blocks)[0] : [];
			}
			if (blocks.length) {
				s.preserve(function () {
					blocks[0].parentNode.insertBefore(box, blocks[0]);
					blocks.forEach(function (b) {
						body.appendChild(b);
					});
					setup(editor, box);
				});
				if (!box.nextElementSibling) {
					dom.after(box, H.emptyBlock(editor));
				}
			} else {
				setup(editor, box);
				H.insertBlock(editor, box);
				// cursor no título, já selecionado para digitar por cima
				var r = doc.createRange();
				r.selectNodeContents(box.querySelector('summary'));
				s.select(r);
			}
			return box;
		};

		var unwrapBox = function (box) {
			s.preserve(function () {
				var sum = box.querySelector(':scope > summary');
				if (sum) {
					var p = doc.createElement('p');
					while (sum.firstChild) {
						p.appendChild(sum.firstChild);
					}
					if (p.textContent.trim()) {
						box.parentNode.insertBefore(p, box);
					}
					dom.remove(sum);
				}
				dom.unwrap(bodyOf(box));
				dom.unwrap(box);
			});
		};

		editor.registerCommand('collapse', {
			exec: function (cmd, value) {
				var box = (value && value.target) || closestBox(editor, s.current());
				if (value === 'remove' || (value && value.remove) || (!value && box)) {
					if (box) {
						unwrapBox(box);
					}
					return null;
				}
				return wrap();
			},
			isActive: function () {
				return !!closestBox(editor, s.current());
			}
		});

		// no editor: clicar no título não fecha o bloco (só posiciona o cursor)
		editor.events.on('click.dtcollapse', function (e) {
			var sum = dom.closest(e.target, 'summary', editor.area);
			if (sum && isBox(sum.parentNode)) {
				e.preventDefault();
			}
		});

		editor.events.on('keydown.dtcollapse', function (e) {
			var cur = s.current();
			var sum = cur ? dom.closest(cur, 'summary', editor.area) : null;
			if (!sum || !isBox(sum.parentNode)) {
				return;
			}
			// espaço no título: alguns navegadores fecham o <details> em vez de digitar
			if (e.key === ' ' && !e.ctrlKey && !e.metaKey) {
				s.insertText(' ');
				return false;
			}
			// Enter no título: vai para o começo do conteúdo
			if (e.key === 'Enter') {
				var body = bodyOf(sum.parentNode);
				var first = body.firstElementChild || body.appendChild(H.emptyBlock(editor));
				s.setCursorIn(first, true);
				return false;
			}
			// Backspace com o título vazio: não apaga a estrutura
			if (e.key === 'Backspace' && !sum.textContent && s.isCollapsed()) {
				return false;
			}
		});

		// salvo fechado; no editor sempre aberto
		editor.events.on('afterSetValue.dtcollapse', function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('details.dt-collapse'), function (b) {
				setup(editor, b);
			});
		});
		editor.events.on('beforeGetValue.dtcollapse', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('details.dt-collapse'), function (b) {
				b.removeAttribute('open');
			});
		});

		return function () {
			editor.events.off('.dtcollapse');
		};
	});

	DText.config.control('collapse', {
		command: 'collapse',
		icon: 'collapse',
		tooltip: 'Collapsible block (show/hide)'
	});
})(window.DText);
