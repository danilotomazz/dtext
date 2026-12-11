/**
 * Plugin "link": insere e edita links (texto exibido + endereço).
 *
 *   editor.execCommand('link');                                        // diálogo (edita o link do cursor, se houver)
 *   editor.execCommand('link', { url: 'https://…', text: 'Veja', blank: true });
 *   editor.execCommand('unlink');                                      // tira o link do cursor (mantém o texto)
 *
 * HTML: <a href="https://…" target="_blank" rel="noopener">texto</a>
 * Seleção dentro de um bloco vira o texto do link (mantendo negrito etc.); sem seleção, o texto do diálogo é inserido.
 * Clicar num link abre um popup: endereço (abre numa nova aba), editar e remover. Atalho: Ctrl+K.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	/** Completa endereços digitados sem protocolo: "site.com" → https://, "a@b.com" → mailto: */
	function normalizeUrl(url) {
		url = String(url || '').trim();
		if (!url) {
			return '';
		}
		if (/^\s*(javascript|data|vbscript):/i.test(url)) {
			return '';
		}
		if (/^([a-z][a-z0-9+.-]*:|\/|#|\?|\.)/i.test(url)) {
			return url;
		}
		if (/^[^\s@\/]+@[^\s@\/]+\.[^\s@\/]+$/.test(url)) {
			return 'mailto:' + url;
		}
		return 'https://' + url;
	}

	function closestLink(editor, node) {
		return node ? dom.closest(node, 'a', editor.area) : null;
	}

	/** O link contém só texto (pode-se trocar o texto sem perder formatação) */
	function plainText(a) {
		return Array.prototype.every.call(a.childNodes, function (n) {
			return n.nodeType === 3;
		});
	}

	function setAttrs(a, data) {
		a.setAttribute('href', data.url);
		if (data.blank) {
			a.setAttribute('target', '_blank');
			a.setAttribute('rel', 'noopener');
		} else {
			a.removeAttribute('target');
			a.removeAttribute('rel');
		}
	}

	DText.plugins.add('link', function (editor) {
		var doc = editor.doc;
		var s = editor.s;

		/** Cria/atualiza o link */
		var apply = function (data, target, range) {
			data.url = normalizeUrl(data.url);
			if (/^#/.test(data.url)) {
				data.blank = false; // âncora na própria notícia: mesma aba
			}
			if (!data.url) {
				return null;
			}
			var text = data.text === undefined ? '' : String(data.text);
			if (target) {
				setAttrs(target, data);
				if (text && text !== target.textContent) {
					if (plainText(target) || !target.textContent) {
						target.textContent = text;
					} else {
						target.innerHTML = '';
						target.appendChild(doc.createTextNode(text));
					}
				}
				s.setCursorAfter(target);
				return target;
			}
			if (range && range.startContainer.isConnected && dom.contains(editor.area, range.startContainer)) {
				s.select(range);
			}
			s._ensure();
			var r = s.range;
			var a = doc.createElement('a');
			setAttrs(a, data);
			var blocks = r.collapsed ? [] : s.getSelectedBlocks();
			var selected = r.toString();
			if (!r.collapsed && blocks.length <= 1 && (!text || text === selected)) {
				// mantém a formatação do trecho selecionado; links antigos dentro dele somem
				var frag = r.extractContents();
				Array.prototype.slice.call(frag.querySelectorAll('a')).forEach(dom.unwrap);
				a.appendChild(frag);
				r.insertNode(a);
			} else {
				if (!r.collapsed) {
					r.collapse(true);
					s.select(r);
				}
				a.textContent = text || selected || data.url.replace(/^mailto:/, '');
				s.insertNode(a);
			}
			s.normalizeInline && s.normalizeInline(a.parentNode);
			s.setCursorAfter(a);
			return a;
		};

		var unlink = function (a) {
			a = a || closestLink(editor, s.current());
			if (a) {
				editor.popup.close(true);
				s.preserve(function () {
					dom.unwrap(a);
				});
			}
		};

		var openDialog = function (target) {
			var f = DText.ui.form;
			var range = s.isInsideEditor() ? s.range.cloneRange() : null;
			var current = target ? target.textContent : (range ? range.toString() : '');
			var text = f.input(editor, { name: 'text', label: 'Text to display', value: current, placeholder: 'Ex.: Leia o edital' });
			var url = f.input(editor, {
				name: 'url', label: 'URL', type: 'url', placeholder: 'https://',
				value: target ? target.getAttribute('href') || '' : ''
			});
			// sugestões: âncoras da notícia (#nome)
			if (DText.anchor) {
				var anchors = DText.anchor.list(editor);
				if (anchors.length) {
					var dl = dom.create('datalist', { id: 'dt-anchors-' + editor.id }, null, editor.doc);
					anchors.forEach(function (a) {
						dl.appendChild(dom.create('option', { value: '#' + a.id }, a.text, editor.doc));
					});
					url.el.appendChild(dl);
					url.input.setAttribute('list', dl.id);
				}
			}
			var blank = f.checkbox(editor, { name: 'blank', label: 'Open in new tab', value: target ? target.getAttribute('target') === '_blank' : true });
			var dialog;
			var form;
			var submit = function () {
				var v = form.values();
				if (!normalizeUrl(v.url)) {
					url.input.classList.add('dt-invalid');
					url.input.focus();
					return false;
				}
				dialog.close();
				editor.execCommand('link', { url: v.url, text: v.text, blank: v.blank, target: target || null, _range: range });
				return true;
			};
			form = f.form(editor, [text, url, blank], { onSubmit: submit });
			var buttons = [];
			if (target) {
				buttons.push({
					text: 'Remove link', variant: 'danger', action: function () {
						dialog.close();
						unlink(target);
						return false;
					}
				});
			}
			buttons.push({ text: 'Cancel', value: null });
			buttons.push({
				text: target ? 'Save' : 'Insert', variant: 'primary', action: function () {
					submit();
					return false;
				}
			});
			dialog = editor.dialog({ title: target ? 'Edit link' : 'Insert link', content: form.el, buttons: buttons, width: 440 });
			setTimeout(function () {
				(current ? url : text).input.focus();
			}, 30);
			return dialog;
		};

		editor.registerCommand('link', {
			exec: function (cmd, value) {
				if (value && typeof value === 'object' && value.url) {
					return apply(value, value.target, value._range);
				}
				var target = value && value.target ? value.target : closestLink(editor, s.current());
				return openDialog(target);
			},
			isActive: function () {
				return !!closestLink(editor, s.current());
			}
		});

		editor.registerCommand('unlink', {
			exec: function (cmd, value) {
				unlink(value && value.target);
			},
			isActive: function () {
				return !!closestLink(editor, s.current());
			}
		});

		/** Popup do link: endereço, editar, remover */
		var openPopup = function (a) {
			var bar = dom.create('div', { class: 'dt-link-popup' }, null, doc);
			var href = a.getAttribute('href') || '';
			var go = dom.create('a', { class: 'dt-link-url', href: href, target: '_blank', rel: 'noopener noreferrer', title: href }, href, doc);
			if (/^#/.test(href)) {
				// âncora da própria notícia: rola o editor até ela, sem abrir outra aba
				go.removeAttribute('target');
				go.addEventListener('click', function (e) {
					e.preventDefault();
					var id = decodeURIComponent(href.slice(1));
					var el = null;
					Array.prototype.some.call(editor.area.querySelectorAll('[id]'), function (x) {
						if (x.id === id) {
							el = x;
							return true;
						}
						return false;
					});
					editor.popup.close(true);
					if (el) {
						el.scrollIntoView({ behavior: 'smooth', block: 'center' });
						s.setCursorIn(el, true);
					} else {
						editor.message && editor.message.warning(editor.i18n('Anchor "%s" not found in the text', id));
					}
				});
			}
			bar.appendChild(go);
			var btn = function (icon, label, fn) {
				var b = dom.create('button', { type: 'button', class: 'dt-btn', title: editor.i18n(label), 'aria-label': editor.i18n(label) },
					DText.icons.element(icon, doc), doc);
				b.addEventListener('click', fn);
				bar.appendChild(b);
			};
			btn('link', 'Edit link', function () {
				editor.popup.close(true);
				openDialog(a);
			});
			btn('unlink', 'Remove link', function () {
				unlink(a);
			});
			editor.popup.open(a, bar, { placement: 'bottom-start', className: 'dt-popup-link' });
		};

		editor.events.on('click.dtlink', function (e) {
			var a = closestLink(editor, e.target);
			if (a && !editor.isReadOnly && !(editor.popup.isOpen && editor.popup.target === a)) {
				openPopup(a);
			}
		});

		editor.events.on('keydown.dtlink', function (e) {
			if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
				editor.execCommand('link');
				return false;
			}
		});

		return function () {
			editor.events.off('.dtlink');
		};
	});

	DText.links = { normalize: normalizeUrl };

	DText.config.control('link', { command: 'link', icon: 'link', tooltip: 'Insert link (Ctrl+K)' });
})(window.DText);
