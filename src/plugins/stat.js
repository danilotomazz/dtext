/**
 * Plugin "stat": barra de status com contadores, caminho do elemento e "sobre" (fase 11).
 *
 *   Esquerda: caminho do cursor (ex.: "corpo › p › strong"); clicar num item seleciona o elemento.
 *   Direita:  "320 palavras · 1.840 caracteres · 2 min de leitura"; com texto selecionado, mostra também a seleção.
 *             Passar o mouse mostra o detalhe (caracteres sem espaços, parágrafos, tamanho do HTML).
 *   "DText" no canto abre o diálogo Sobre.
 *
 *   editor.stat.count()   // {words, chars, charsNoSpaces, paragraphs, readingMinutes, html}
 *   editor.stat.countText(texto)
 *   editor.execCommand('about')
 *
 * Opções: showWordsCounter, showCharsCounter, showReadingTime (true), readingWpm (200 palavras/min),
 *         showXPath (true), showAbout (true).
 * Conta só o texto da notícia: blocos fixos (galeria, vídeo, arquivo, aspa decorativa) não entram.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		showWordsCounter: true,
		showCharsCounter: true,
		showReadingTime: true,
		readingWpm: 200,
		showXPath: true,
		showAbout: true
	});

	var WORD = /[\p{L}\p{N}]/u;
	var BLOCKS = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th,figcaption,summary,div';

	/** Palavras e caracteres de um texto */
	function countText(text) {
		var t = String(text || '').replace(dom.INVISIBLE_SPACE_REG, '').replace(/ /g, ' ');
		var words = t.split(/\s+/).filter(function (w) {
			return WORD.test(w);
		}).length;
		var oneLine = t.replace(/[\r\n]+/g, ' ');
		return {
			words: words,
			chars: oneLine.replace(/\s+/g, ' ').trim().length,
			charsNoSpaces: oneLine.replace(/\s+/g, '').length
		};
	}

	/** Texto "de leitura" de uma árvore: sem widgets; blocos separados por quebra de linha */
	function readableText(root) {
		var clone = root.cloneNode(true);
		Array.prototype.forEach.call(clone.querySelectorAll('[contenteditable="false"],.dt-gallery,.dt-video,.dt-file,.dt-pullquote-mark,[data-dt-temp],script,style'), dom.remove);
		Array.prototype.forEach.call(clone.querySelectorAll(BLOCKS + ',br'), function (b) {
			b.appendChild(clone.ownerDocument.createTextNode('\n'));
		});
		return clone.textContent;
	}

	function fmt(n) {
		return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	}

	DText.plugins.add('stat', function (editor) {
		var doc = editor.doc;
		var o = editor.o;
		var bar = editor.statusbar;
		var pathEl = null;
		var countEl = null;
		var aboutEl = null;
		var last = null;

		function source() {
			// no código-fonte conta o HTML digitado
			if (editor.mode === 'source' && DText.clean) {
				return DText.clean.parse(editor.value);
			}
			return editor.area;
		}

		function count() {
			var root = source();
			var c = countText(readableText(root));
			var paras = Array.prototype.filter.call(root.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li'), function (p) {
				return WORD.test(p.textContent) && !dom.closest(p, function (el) {
					return el.nodeType === 1 && el.getAttribute('contenteditable') === 'false';
				}, root);
			}).length;
			c.paragraphs = paras;
			c.readingMinutes = c.words ? Math.max(1, Math.round(c.words / (o.readingWpm || 200))) : 0;
			c.html = editor.value.length;
			return c;
		}

		function selectionCount() {
			if (editor.mode === 'source' || !editor.s.isInsideEditor() || editor.s.isCollapsed()) {
				return null;
			}
			var frag = editor.s.range.cloneContents();
			var box = doc.createElement('div');
			box.appendChild(frag);
			var c = countText(readableText(box));
			return c.words || c.chars ? c : null;
		}

		function plural(n, one, many) {
			return fmt(n) + ' ' + editor.i18n(n === 1 ? one : many);
		}

		function renderCount() {
			if (!countEl) {
				return;
			}
			var c = count();
			last = c;
			var parts = [];
			var sel = selectionCount();
			if (sel) {
				parts.push('<b>' + editor.i18n('Selection') + ':</b> ' + plural(sel.words, 'word', 'words') + ', ' + plural(sel.chars, 'character', 'characters'));
			}
			// com limite, o próprio limite já mostra o número (não repete)
			var lim = editor.limit && editor.limit.state ? editor.limit.state() : null;
			if (o.showWordsCounter && !(lim && lim.type === 'words')) {
				parts.push(plural(c.words, 'word', 'words'));
			}
			if (o.showCharsCounter && !(lim && lim.type === 'chars')) {
				parts.push('<span class="dt-stat-chars">' + plural(c.chars, 'character', 'characters') + '</span>');
			}
			if (o.showReadingTime && c.words) {
				parts.push(editor.i18n('%d min read', c.readingMinutes));
			}
			countEl.innerHTML = parts.join(' <span class="dt-stat-sep">·</span> ');
			countEl.title = [
				plural(c.words, 'word', 'words'),
				plural(c.chars, 'character', 'characters'),
				editor.i18n('Characters without spaces: %d', fmt(c.charsNoSpaces)),
				plural(c.paragraphs, 'paragraph', 'paragraphs'),
				editor.i18n('HTML size: %d', DText.files ? DText.files.formatSize(c.html) : c.html + ' B')
			].join('\n');
			editor.events.fire('afterCount', c);
		}

		/* Caminho do elemento */
		function renderPath() {
			if (!pathEl) {
				return;
			}
			pathEl.innerHTML = '';
			if (editor.mode === 'source') {
				pathEl.textContent = editor.i18n('HTML source code');
				return;
			}
			var node = editor.s.isInsideEditor() ? editor.s.current() : null;
			if (!node) {
				return;
			}
			var chain = [];
			for (var n = node.nodeType === 1 ? node : node.parentNode; n && n !== editor.area; n = n.parentNode) {
				if (n.nodeType === 1 && !n.hasAttribute('data-dt-temp')) {
					chain.unshift(n);
				}
			}
			var root = dom.create('span', { class: 'dt-path-item dt-path-root' }, editor.i18n('body'), doc);
			pathEl.appendChild(root);
			chain.forEach(function (el) {
				pathEl.appendChild(dom.create('span', { class: 'dt-path-sep', 'aria-hidden': 'true' }, '›', doc));
				var name = el.nodeName.toLowerCase();
				var cls = (el.getAttribute('class') || '').split(/\s+/).filter(function (c) {
					return c && !/^dt-(todo-item|col|cell-selected)$/.test(c);
				})[0];
				var item = dom.create('button', { type: 'button', class: 'dt-path-item', title: editor.i18n('Select this element') },
					name + (cls ? '.' + cls.replace(/^dt-/, '') : ''), doc);
				item.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				item.addEventListener('click', function () {
					var r = doc.createRange();
					r.selectNodeContents(el);
					editor.s.select(r);
					editor.events.fire('changeSelection');
				});
				pathEl.appendChild(item);
			});
		}

		/* Sobre */
		editor.registerCommand('about', {
			exec: function () {
				var box = doc.createElement('div');
				box.className = 'dt-about';
				box.innerHTML = '<div class="dt-about-logo">D</div>' +
					'<div class="dt-about-name">DText <span>v' + DText.version + '</span></div>' +
					'<p>' + editor.i18n('WYSIWYG editor in pure HTML, CSS and JavaScript, made for writing news.') + '</p>' +
					'<p>' + editor.i18n('Conceived by %s, from research on the internet.', '<b>' + (DText.author || 'Danilo Tomaz') + '</b>') + '</p>' +
					'<p class="dt-about-keys">' + editor.i18n('Shortcuts') + ': Ctrl+B/I/U · Ctrl+K link · Ctrl+Z/Y · Ctrl+Shift+V ' + editor.i18n('plain text') +
					' · Ctrl+Shift+U ' + editor.i18n('source') + ' · Ctrl+Shift+F ' + editor.i18n('full size') + ' · Ctrl+P ' + editor.i18n('print') + '</p>';
				editor.dialog({ title: 'About DText', content: box, width: 420, buttons: [{ text: 'Close', variant: 'primary', value: true }] });
			}
		});

		if (o.statusbar && bar.add) {
			if (o.showXPath) {
				pathEl = bar.add(dom.create('div', { class: 'dt-path', 'aria-label': editor.i18n('Element path') }, null, doc), 'left');
			}
			if (o.showWordsCounter || o.showCharsCounter || o.showReadingTime) {
				countEl = bar.add(dom.create('div', { class: 'dt-stat', 'aria-live': 'polite' }, null, doc), 'right');
			}
			if (o.showAbout) {
				aboutEl = bar.add(dom.create('button', { type: 'button', class: 'dt-about-btn', title: editor.i18n('About DText') }, 'DText', doc), 'right');
				aboutEl.addEventListener('click', function () {
					editor.execCommand('about');
				});
			}
		}

		var lazyCount = DText.utils.debounce(renderCount, 250);
		var lazyPath = DText.utils.debounce(function () {
			renderPath();
			// seleção mudou: atualiza a contagem da seleção
			lazyCount();
		}, 60);

		editor.events.on('change.dtstat afterSetValue.dtstat input.dtstat changeMode.dtstat', lazyCount);
		editor.events.on('changeSelection.dtstat mouseup.dtstat keyup.dtstat changeMode.dtstat afterCommand.dtstat', lazyPath);

		editor.stat = { count: count, countText: countText, update: renderCount, last: function () { return last; } };
		renderCount();
		renderPath();

		return function () {
			editor.events.off('.dtstat');
			lazyCount.cancel();
			lazyPath.cancel();
			[pathEl, countEl, aboutEl].forEach(function (el) {
				if (el) {
					bar.remove(el);
				}
			});
		};
	});

	DText.stat = { countText: countText, readableText: readableText };
})(window.DText);
