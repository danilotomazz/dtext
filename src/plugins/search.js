/**
 * Plugin "search": buscar e substituir (fase 12).
 *
 *   Ctrl+F            abre a barra de busca (dentro do editor)
 *   Ctrl+H            abre com o campo "Substituir"
 *   Enter / Shift+Enter, F3 / Shift+F3   próximo / anterior
 *   Esc               fecha e deixa selecionado o trecho encontrado
 *
 *   editor.execCommand('search');                       // abre a barra
 *   editor.execCommand('search', { replace: true });
 *   editor.search.find('edital', {caseSensitive, wholeWord}) → [Range]
 *   editor.search.replaceAll('edital', 'Edital nº 12') → quantidade trocada
 *
 * Os resultados são destacados sem mexer no HTML (CSS Custom Highlight API; nos navegadores sem ela,
 * só o resultado atual fica selecionado). A busca ignora acentos e maiúsculas, a não ser que se marque "Aa".
 * Não procura dentro de widgets (galeria, vídeo, arquivo). "Substituir tudo" é um passo só no Ctrl+Z.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	/** Tira acentos mantendo o mesmo tamanho (1 caractere → 1 caractere) */
	function fold(s, caseSensitive) {
		var out = '';
		for (var i = 0; i < s.length; i++) {
			var c = s.charAt(i);
			var f = c.normalize('NFD').charAt(0);
			out += caseSensitive ? f : f.toLowerCase().charAt(0) || f;
		}
		return out;
	}

	function escapeReg(s) {
		return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	DText.plugins.add('search', function (editor) {
		var doc = editor.doc;
		var win = editor.win;
		var hlSupported = !!(win.CSS && win.CSS.highlights && win.Highlight);
		var hlAll = hlSupported ? new win.Highlight() : null;
		var hlCur = hlSupported ? new win.Highlight() : null;
		var bar = null;
		var ui = {};
		var results = [];
		var current = -1;
		var opts = { caseSensitive: false, wholeWord: false };

		/** Nós de texto pesquisáveis, com quebra entre blocos */
		function textMap() {
			var parts = [];
			var text = '';
			var lastBlock = null;
			var walker = doc.createTreeWalker(editor.area, 4, {
				acceptNode: function (n) {
					var p = n.parentNode;
					if (dom.closest(p, function (x) {
						return dom.isElement(x) && (x.getAttribute('contenteditable') === 'false' || x.hasAttribute('data-dt-temp') ||
							/^(SCRIPT|STYLE)$/.test(x.nodeName));
					}, editor.area)) {
						return 2;
					}
					return 1;
				}
			});
			var n;
			while ((n = walker.nextNode())) {
				var b = dom.closestBlock(n.parentNode, editor.area) || editor.area;
				if (lastBlock && b !== lastBlock) {
					text += '\n';
				}
				lastBlock = b;
				parts.push({ node: n, start: text.length });
				text += n.nodeValue;
			}
			return { text: text, parts: parts };
		}

		function locate(map, pos, isEnd) {
			for (var i = map.parts.length - 1; i >= 0; i--) {
				var p = map.parts[i];
				if (pos > p.start || (!isEnd && pos === p.start) || (pos === p.start && i === 0)) {
					return { node: p.node, offset: Math.min(pos - p.start, p.node.nodeValue.length) };
				}
			}
			return null;
		}

		function find(query, o) {
			o = DText.utils.extend({}, opts, o || {});
			if (!query) {
				return [];
			}
			var map = textMap();
			var hay = fold(map.text, o.caseSensitive);
			var needle = fold(String(query), o.caseSensitive);
			var reg = new RegExp((o.wholeWord ? '(^|[^\\p{L}\\p{N}_])(' : '()(') + escapeReg(needle) + ')' + (o.wholeWord ? '(?![\\p{L}\\p{N}_])' : ''), 'gu');
			var res = [];
			var m;
			while ((m = reg.exec(hay)) && res.length < 2000) {
				var start = m.index + m[1].length;
				var end = start + m[2].length;
				if (end === start) {
					reg.lastIndex++;
					continue;
				}
				var a = locate(map, start, false);
				var z = locate(map, end, true);
				if (a && z) {
					var r = doc.createRange();
					r.setStart(a.node, a.offset);
					r.setEnd(z.node, z.offset);
					res.push(r);
				}
				reg.lastIndex = end;
			}
			return res;
		}

		function paint() {
			if (!hlSupported) {
				return;
			}
			hlAll.clear();
			hlCur.clear();
			results.forEach(function (r, i) {
				(i === current ? hlCur : hlAll).add(r);
			});
			win.CSS.highlights.set('dt-search', hlAll);
			win.CSS.highlights.set('dt-search-current', hlCur);
		}

		function unpaint() {
			if (hlSupported) {
				win.CSS.highlights.delete('dt-search');
				win.CSS.highlights.delete('dt-search-current');
			}
		}

		function counter() {
			if (!ui.count) {
				return;
			}
			var q = ui.find.value;
			ui.count.textContent = !q ? '' : (results.length ? editor.i18n('%d of %d', current + 1, results.length) : editor.i18n('No results'));
			bar.classList.toggle('dt-search-none', !!q && !results.length);
		}

		function scrollTo(r) {
			var rect = r.getBoundingClientRect();
			var wp = editor.workplace.getBoundingClientRect();
			if (rect.top < wp.top + 40 || rect.bottom > wp.bottom - 10) {
				editor.workplace.scrollTop += rect.top - wp.top - wp.height / 3;
			}
			var el = r.startContainer.parentNode;
			if (el && el.scrollIntoView && (rect.top < 0 || rect.bottom > win.innerHeight)) {
				el.scrollIntoView({ block: 'center' });
			}
		}

		function run(keepIndex) {
			var q = ui.find ? ui.find.value : '';
			var anchor = results[current];
			results = find(q);
			if (!results.length) {
				current = -1;
			} else if (keepIndex && anchor) {
				// continua do mesmo ponto do texto
				current = 0;
				for (var i = 0; i < results.length; i++) {
					if (results[i].compareBoundaryPoints(Range.START_TO_START, anchor) >= 0) {
						current = i;
						break;
					}
				}
			} else {
				// primeiro resultado depois do cursor
				current = 0;
				var sel = editor.s.isInsideEditor() ? editor.s.range : null;
				if (sel) {
					for (var j = 0; j < results.length; j++) {
						if (results[j].compareBoundaryPoints(Range.START_TO_START, sel) >= 0) {
							current = j;
							break;
						}
					}
				}
			}
			paint();
			counter();
			if (current >= 0) {
				scrollTo(results[current]);
			}
		}

		function go(step) {
			if (!results.length) {
				run(false);
				return;
			}
			current = (current + step + results.length) % results.length;
			paint();
			counter();
			scrollTo(results[current]);
		}

		/** Remove formatação que ficou vazia (ex.: <b></b> quando a troca atravessou o negrito) */
		function dropEmpty(node) {
			var el = node && (node.nodeType === 1 ? node : node.parentNode);
			while (el && el !== editor.area && /^(B|STRONG|I|EM|U|S|STRIKE|SPAN|CODE|MARK|SUB|SUP|SMALL|FONT|A)$/.test(el.nodeName) &&
				!el.textContent && !el.querySelector('img,br,iframe,input')) {
				var p = el.parentNode;
				dom.remove(el);
				el = p;
			}
		}

		function replaceRange(r, text) {
			var a = r.startContainer;
			var z = r.endContainer;
			r.deleteContents();
			dropEmpty(z);
			if (a !== z) {
				dropEmpty(a);
			}
			if (text) {
				var t = doc.createTextNode(text);
				r.insertNode(t);
				r.setStartAfter(t);
				r.collapse(true);
			}
		}

		function replaceOne() {
			if (current < 0 || !results[current]) {
				return;
			}
			editor.history && editor.history.snapshot();
			replaceRange(results[current], ui.replace.value);
			editor.synchronize();
			run(true);
		}

		function replaceAll(query, text, o) {
			var list = find(query, o);
			if (!list.length) {
				return 0;
			}
			editor.history && editor.history.snapshot();
			// de trás para frente, para não invalidar os outros intervalos
			for (var i = list.length - 1; i >= 0; i--) {
				replaceRange(list[i], text);
			}
			editor.area.normalize();
			editor.synchronize();
			editor.history && editor.history.snapshot();
			return list.length;
		}

		function build() {
			var I = function (icon) {
				return DText.icons.element(icon, doc);
			};
			var btn = function (icon, label, fn, cls) {
				var b = dom.create('button', { type: 'button', class: 'dt-btn ' + (cls || ''), title: editor.i18n(label), 'aria-label': editor.i18n(label) },
					icon ? I(icon) : editor.i18n(label), doc);
				b.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				b.addEventListener('click', fn);
				return b;
			};
			var toggle = function (text, label, key) {
				var b = btn(null, label, function () {
					opts[key] = !opts[key];
					b.classList.toggle('dt-active', opts[key]);
					b.setAttribute('aria-pressed', String(opts[key]));
					run(false);
				}, 'dt-search-opt');
				b.textContent = text;
				return b;
			};
			ui.find = dom.create('input', { type: 'search', class: 'dt-input dt-search-find', placeholder: editor.i18n('Find'), 'aria-label': editor.i18n('Find') }, null, doc);
			ui.replace = dom.create('input', { type: 'text', class: 'dt-input dt-search-replace', placeholder: editor.i18n('Replace with'), 'aria-label': editor.i18n('Replace with') }, null, doc);
			ui.count = dom.create('span', { class: 'dt-search-count', 'aria-live': 'polite' }, null, doc);
			var expand = btn('down', 'Replace', function () {
				setReplace(!bar.classList.contains('dt-search-with-replace'));
			}, 'dt-search-expand');
			var row1 = dom.create('div', { class: 'dt-search-row' }, [
				expand, ui.find, ui.count, toggle('Aa', 'Match case', 'caseSensitive'), toggle('ab|', 'Whole word', 'wholeWord'),
				btn('up', 'Previous (Shift+Enter)', function () {
					go(-1);
				}),
				btn('down', 'Next (Enter)', function () {
					go(1);
				}),
				btn('close', 'Close (Esc)', function () {
					close(true);
				})
			], doc);
			var row2 = dom.create('div', { class: 'dt-search-row dt-search-row-replace' }, [
				dom.create('span', { class: 'dt-search-spacer' }, null, doc), ui.replace,
				btn(null, 'Replace', replaceOne, 'dt-search-text-btn'),
				btn(null, 'Replace all', function () {
					var n = replaceAll(ui.find.value, ui.replace.value);
					editor.message && editor.message.info(editor.i18n('%d replacements', n), 2500);
					run(false);
				}, 'dt-search-text-btn')
			], doc);
			bar = dom.create('div', { class: 'dt-search', role: 'search' }, [row1, row2], doc);

			var t = 0;
			ui.find.addEventListener('input', function () {
				clearTimeout(t);
				t = setTimeout(function () {
					run(false);
				}, 120);
			});
			bar.addEventListener('keydown', function (e) {
				if (e.key === 'Escape') {
					e.preventDefault();
					e.stopPropagation();
					close(true);
				} else if (e.key === 'Enter' || e.key === 'F3') {
					e.preventDefault();
					if (e.target === ui.replace && e.key === 'Enter') {
						replaceOne();
					} else {
						go(e.shiftKey ? -1 : 1);
					}
				} else if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'h')) {
					e.preventDefault();
					setReplace(e.key === 'h' || bar.classList.contains('dt-search-with-replace'));
					ui.find.select();
				}
			});
			editor.container.insertBefore(bar, editor.workplace);
		}

		function setReplace(on) {
			bar.classList.toggle('dt-search-with-replace', on);
			var ex = bar.querySelector('.dt-search-expand');
			ex.classList.toggle('dt-active', on);
		}

		function open(withReplace) {
			if (!bar) {
				build();
			}
			bar.style.display = '';
			setReplace(!!withReplace);
			// texto selecionado vira a busca
			if (editor.s.isInsideEditor() && !editor.s.isCollapsed()) {
				var sel = editor.s.range.toString();
				if (sel && sel.length < 100 && sel.indexOf('\n') === -1) {
					ui.find.value = sel;
				}
			}
			ui.find.focus();
			ui.find.select();
			if (ui.find.value) {
				run(false);
			}
			editor.events.fire('searchOpen');
		}

		function close(selectCurrent) {
			if (!bar || bar.style.display === 'none') {
				return;
			}
			bar.style.display = 'none';
			unpaint();
			var r = results[current];
			results = [];
			current = -1;
			if (selectCurrent && r && editor.area.contains(r.startContainer)) {
				editor.area.focus();
				editor.s.select(r);
			} else {
				editor.area.focus();
			}
		}

		editor.registerCommand('search', {
			exec: function (cmd, value) {
				open(value && value.replace);
			}
		});

		editor.events.on('keydown.dtsearch', function (e) {
			if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'f' || e.key === 'F' || e.key === 'h' || e.key === 'H') && !e.shiftKey) {
				open(e.key.toLowerCase() === 'h');
				return false;
			}
			if (e.key === 'F3' && bar && bar.style.display !== 'none') {
				go(e.shiftKey ? -1 : 1);
				return false;
			}
		});
		// texto mudou: refaz a busca (os intervalos antigos podem ter ficado inválidos)
		var again = 0;
		editor.events.on('change.dtsearch', function () {
			if (bar && bar.style.display !== 'none' && ui.find.value) {
				clearTimeout(again);
				again = setTimeout(function () {
					run(true);
				}, 200);
			}
		});
		editor.events.on('changeMode.dtsearch', function () {
			close(false);
		});

		editor.search = { find: find, replaceAll: replaceAll, open: open, close: close };

		return function () {
			editor.events.off('.dtsearch');
			unpaint();
			if (bar) {
				dom.remove(bar);
			}
		};
	});

	DText.config.control('search', { command: 'search', icon: 'search', tooltip: 'Find and replace (Ctrl+F)' });
	DText.search = { fold: fold };
})(window.DText);
