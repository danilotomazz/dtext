/**
 * Plugin "anchor": âncoras dentro da notícia (fase 7).
 *
 *   editor.execCommand('anchor');                 // diálogo: nome da âncora no bloco do cursor
 *   editor.execCommand('anchor', 'nome');         // define direto
 *   editor.execCommand('anchor', '');             // remove a âncora do bloco
 *   DText.anchor.slug('Inscrições abertas!')      // → 'inscricoes-abertas'
 *
 * A âncora é o atributo id do bloco (título ou parágrafo): <h2 id="inscricoes">. O link para ela é "#inscricoes";
 * o diálogo de link sugere as âncoras da notícia. No editor, blocos com âncora mostram "⚓ nome" na margem.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	function slug(text) {
		return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
			.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
	}

	/** Âncoras existentes: [{id, text}] */
	function list(editor) {
		return Array.prototype.filter.call(editor.area.querySelectorAll('[id]'), function (el) {
			return !el.hasAttribute('data-dt-temp') && el.id;
		}).map(function (el) {
			return { id: el.id, text: el.textContent.trim().slice(0, 60) };
		});
	}

	DText.plugins.add('anchor', function (editor) {
		var doc = editor.doc;

		function blockAt() {
			var n = editor.s.isInsideEditor() ? editor.s.current() : null;
			var b = n ? dom.closestBlock(n, editor.area) : null;
			// em lista, a âncora vai no item; em células, na célula
			return b && b !== editor.area ? b : null;
		}

		function unique(id, self) {
			var base = id;
			var i = 2;
			var other = function (x) {
				var el = doc.getElementById(x);
				return el && el !== self && editor.area.contains(el);
			};
			while (other(id)) {
				id = base + '-' + i++;
			}
			return id;
		}

		function apply(block, name) {
			if (!block) {
				return null;
			}
			var id = slug(name);
			if (!id) {
				block.removeAttribute('id');
				return '';
			}
			if (/^[0-9]/.test(id)) {
				id = 'a-' + id;
			}
			id = unique(id, block);
			block.id = id;
			return id;
		}

		editor.registerCommand('anchor', {
			exec: function (cmd, value) {
				var block = (value && value.target) || blockAt();
				if (typeof value === 'string') {
					return apply(block, value);
				}
				if (!block) {
					editor.message && editor.message.info(editor.i18n('Place the cursor in the heading or paragraph that will receive the anchor'));
					return null;
				}
				var f = DText.ui.form;
				var name = f.input(editor, {
					name: 'anchor', label: 'Anchor name', value: block.id || slug(block.textContent.trim().split(/\s+/).slice(0, 6).join(' ')),
					placeholder: 'ex.: inscricoes'
				});
				var hint = dom.create('p', { class: 'dt-anchor-hint' }, null, doc);
				var upd = function () {
					var v = slug(name.getValue());
					hint.textContent = v ? editor.i18n('Link to it with: %s', '#' + v) : editor.i18n('Empty name removes the anchor');
				};
				name.input.addEventListener('input', upd);
				upd();
				var form = f.form(editor, [name, hint], {
					onSubmit: function () {
						d.close();
						apply(block, name.getValue());
						editor.synchronize();
					}
				});
				var buttons = [];
				if (block.id) {
					buttons.push({ text: 'Remove anchor', variant: 'danger', action: function () {
						block.removeAttribute('id');
						editor.synchronize();
					} });
				}
				buttons.push({ text: 'Cancel', value: false }, { text: 'Save', variant: 'primary', action: function () {
					apply(block, name.getValue());
					editor.synchronize();
				} });
				var d = editor.dialog({ title: 'Anchor', content: form.el, buttons: buttons, width: 400 });
				setTimeout(function () {
					name.input.focus();
					name.input.select();
				}, 30);
				return block;
			},
			isActive: function () {
				var b = blockAt();
				return !!(b && b.id);
			}
		});

		return function () {};
	});

	DText.config.control('anchor', { command: 'anchor', icon: 'anchor', tooltip: 'Anchor' });

	DText.anchor = { slug: slug, list: list };
})(window.DText);
