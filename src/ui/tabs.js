/**
 * DText.ui.Tabs — abas.
 *
 *   var tabs = new DText.ui.Tabs(editor, [
 *       { name: 'text', title: 'Text', icon: 'forecolor', content: nó | function () { return nó; } },
 *       { name: 'bg', title: 'Background', content: outroNó }
 *   ], { active: 'text', onChange: function (nome, tabs) {} });
 *   tabs.el; tabs.select('bg'); tabs.active
 *
 * Conteúdo em função é criado só quando a aba é aberta pela 1ª vez. Setas ←/→ trocam de aba.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	class Tabs {
		constructor(editor, tabs, opts) {
			this.editor = editor;
			this.o = opts = opts || {};
			this.tabs = [];
			var doc = editor.doc;
			var self = this;

			this.el = dom.create('div', { class: 'dt-tabs' }, null, doc);
			this.bar = dom.create('div', { class: 'dt-tabs-bar', role: 'tablist' }, null, doc);
			this.panels = dom.create('div', { class: 'dt-tabs-panels' }, null, doc);
			this.el.appendChild(this.bar);
			this.el.appendChild(this.panels);

			(tabs || []).forEach(function (t, i) {
				var name = t.name || String(i);
				var id = DText.utils.uid('dt-tab');
				var btn = dom.create('button', {
					type: 'button', class: 'dt-tab', role: 'tab', id: id,
					'aria-selected': 'false', tabindex: '-1'
				}, null, doc);
				if (t.icon) {
					btn.appendChild(DText.icons.element(t.icon, doc));
				}
				btn.appendChild(dom.create('span', null, editor.i18n(t.title || name), doc));
				var panel = dom.create('div', { class: 'dt-tab-panel dt-hidden', role: 'tabpanel', 'aria-labelledby': id }, null, doc);
				btn.addEventListener('mousedown', function (e) {
					e.preventDefault();
				});
				btn.addEventListener('click', function () {
					self.select(name);
				});
				btn.addEventListener('keydown', function (e) {
					var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
					if (k) {
						e.preventDefault();
						var idx = (self.indexOf(self.active) + k + self.tabs.length) % self.tabs.length;
						self.select(self.tabs[idx].name);
						self.tabs[idx].button.focus();
					}
				});
				self.bar.appendChild(btn);
				self.panels.appendChild(panel);
				self.tabs.push({ name: name, button: btn, panel: panel, content: t.content, built: false });
			});

			this.select(opts.active !== undefined ? opts.active : this.tabs.length ? this.tabs[0].name : null, true);
		}

		indexOf(name) {
			for (var i = 0; i < this.tabs.length; i++) {
				if (this.tabs[i].name === name) {
					return i;
				}
			}
			return -1;
		}

		select(name, silent) {
			var self = this;
			var found = false;
			this.tabs.forEach(function (t) {
				var on = t.name === name;
				found = found || on;
				t.button.setAttribute('aria-selected', on ? 'true' : 'false');
				t.button.setAttribute('tabindex', on ? '0' : '-1');
				t.button.classList.toggle('dt-active', on);
				t.panel.classList.toggle('dt-hidden', !on);
				if (on && !t.built) {
					t.built = true;
					var c = typeof t.content === 'function' ? t.content(self) : t.content;
					if (typeof c === 'string') {
						t.panel.innerHTML = c;
					} else if (c) {
						t.panel.appendChild(c);
					}
				}
			});
			if (!found) {
				return this;
			}
			this.active = name;
			if (!silent && this.o.onChange) {
				this.o.onChange(name, this);
			}
			return this;
		}
	}

	DText.ui.Tabs = Tabs;
})(window.DText);
