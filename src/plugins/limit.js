/**
 * Plugin "limit": limite de caracteres, palavras ou tamanho do HTML (fase 11).
 *
 *   DText.make('#conteudo', { limitChars: 5000 });        // caracteres do texto (como no contador)
 *   DText.make('#conteudo', { limitWords: 800 });
 *   DText.make('#conteudo', { limitHTML: 65535 });        // tamanho do HTML salvo (ex.: coluna TEXT do MySQL)
 *
 * - No limite, digitar é bloqueado (apagar, mover e formatar continuam); colar/inserir que passaria do limite é recusado
 *   com aviso dizendo quanto falta.
 * - O contador da barra de status mostra "1.840 / 5.000 caracteres": amarelo a partir de 90%, vermelho acima do limite.
 * - Conteúdo carregado já acima do limite não é cortado; o contador fica vermelho e o envio do formulário é barrado
 *   (opção limitBlockSubmit, padrão true) até o texto ser reduzido.
 *
 *   editor.limit.state()   // {type, max, used, remaining, over}
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		limitChars: 0,
		limitWords: 0,
		limitHTML: 0,
		limitBlockSubmit: true,
		limitWarnAt: 0.9
	});

	DText.plugins.add('limit', function (editor) {
		var o = editor.o;
		var type = o.limitHTML ? 'html' : o.limitWords ? 'words' : o.limitChars ? 'chars' : null;
		var max = o.limitHTML || o.limitWords || o.limitChars || 0;
		if (!type) {
			editor.limit = { state: function () { return null; } };
			return;
		}
		var countText = function (t) {
			return DText.stat ? DText.stat.countText(t) : { words: t.split(/\s+/).filter(Boolean).length, chars: t.length };
		};
		var textOf = function (root) {
			return DText.stat ? DText.stat.readableText(root) : root.textContent;
		};

		function measure(htmlOrRoot) {
			if (type === 'html') {
				return typeof htmlOrRoot === 'string' ? htmlOrRoot.length : editor.value.length;
			}
			var root = typeof htmlOrRoot === 'string' ? DText.clean.parse(htmlOrRoot) : htmlOrRoot;
			var c = countText(textOf(root));
			return type === 'words' ? c.words : c.chars;
		}

		function used() {
			return editor.mode === 'source' || type === 'html' ? measure(editor.value) : measure(editor.area);
		}

		function state() {
			var u = used();
			return { type: type, max: max, used: u, remaining: max - u, over: u > max };
		}

		function unit(n) {
			var one = type === 'words' ? 'word' : type === 'html' ? 'byte of HTML' : 'character';
			var many = type === 'words' ? 'words' : type === 'html' ? 'bytes of HTML' : 'characters';
			return editor.i18n(n === 1 ? one : many);
		}

		function fmt(n) {
			return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
		}

		function warn(extra) {
			var st = state();
			var msg = st.remaining > 0 ?
				editor.i18n('Limit of %s %s: only %s left', fmt(max), unit(max), fmt(st.remaining)) :
				editor.i18n('Limit of %s %s reached', fmt(max), unit(max));
			editor.message && editor.message.warning(extra ? extra + ' ' + msg : msg, 4000);
			flash();
		}

		var box = null;
		function flash() {
			if (box) {
				box.classList.remove('dt-limit-flash');
				void box.offsetWidth;
				box.classList.add('dt-limit-flash');
			}
		}

		/* Digitação */
		editor.events.on('beforeinput.dtlimit', function (e) {
			var t = e.inputType || '';
			if (!/^insert/.test(t) || /^insert(Paragraph|LineBreak|OrderedList|UnorderedList|HorizontalRule)$/.test(t) || t === 'insertFromPaste' || t === 'insertFromDrop') {
				return;
			}
			var st = state();
			var add = e.data ? measure(DText.utils.escapeHtml(e.data)) : 1;
			if (type === 'words') {
				// palavra nova só conta ao digitar o 1º caractere depois de um espaço; espaço não conta
				add = e.data && /\S/.test(e.data) && st.used >= max ? 1 : 0;
				if (add && editor.s.isCollapsed()) {
					var r = editor.s.range;
					var before = r.startContainer.nodeType === 3 ? r.startContainer.nodeValue.slice(0, r.startOffset) : '';
					if (before && /\S$/.test(before)) {
						add = 0; // continua a mesma palavra
					}
				}
				if (add) {
					warn();
					return false;
				}
				return;
			}
			if (editor.s.isCollapsed() && st.used + add > max) {
				warn();
				return false;
			}
		});

		/* Colar / inserir HTML */
		editor.events.on('beforeCommand.dtlimit', function (name, html) {
			if (name !== 'inserthtml' || typeof html !== 'string') {
				return;
			}
			var st = state();
			var add = measure(html);
			if (type !== 'html' && editor.s.isInsideEditor() && !editor.s.isCollapsed()) {
				var holder = editor.doc.createElement('div');
				holder.appendChild(editor.s.range.cloneContents());
				add -= measure(holder);
			}
			if (st.used + add > max) {
				warn(editor.i18n('The pasted content is too long.'));
				return false;
			}
		});

		/* Contador da barra de status */
		editor.events.on('afterCount.dtlimit', function () {
			var el = editor.statusbar.querySelector('.dt-stat');
			if (!el) {
				return;
			}
			box = el;
			var st = state();
			var tag = el.querySelector('.dt-limit');
			if (!tag) {
				tag = dom.create('span', { class: 'dt-limit' }, null, editor.doc);
				el.insertBefore(tag, el.firstChild);
				el.insertBefore(dom.create('span', { class: 'dt-stat-sep' }, ' · ', editor.doc), tag.nextSibling);
			}
			tag.textContent = fmt(st.used) + ' / ' + fmt(max) + ' ' + unit(max);
			tag.title = st.over ? editor.i18n('Over the limit by %s', fmt(-st.remaining)) : editor.i18n('%s left', fmt(st.remaining));
			el.classList.toggle('dt-limit-warn', !st.over && st.used >= max * (o.limitWarnAt || 0.9));
			el.classList.toggle('dt-limit-over', st.over);
			editor.container.classList.toggle('dt-is-over-limit', st.over);
		});

		/* Envio do formulário */
		var form = editor.element && editor.element.form;
		var onSubmit = function (e) {
			editor.synchronize();
			var st = state();
			if (st.over && o.limitBlockSubmit) {
				e.preventDefault();
				editor.message && editor.message.error(editor.i18n('The text is over the limit by %s %s. Reduce it before saving.', fmt(-st.remaining), unit(-st.remaining)), 6000);
				flash();
			}
		};
		if (form) {
			form.addEventListener('submit', onSubmit);
		}

		editor.limit = { state: state };
		editor.stat && editor.stat.update();

		return function () {
			editor.events.off('.dtlimit');
			if (form) {
				form.removeEventListener('submit', onSubmit);
			}
		};
	});
})(window.DText);
