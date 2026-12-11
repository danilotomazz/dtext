/**
 * editor.message — avisos rápidos (toasts) no canto inferior do editor.
 *
 *   editor.message.info('Texto');                // some em 3 s
 *   editor.message.success('Salvo', 5000);
 *   editor.message.error('Falhou', 0);           // 0 = só fecha ao clicar
 *   editor.message.warning('Atenção');
 *   editor.message.show('Texto', 'info', 3000);  // devolve o elemento
 *   editor.message.clear();
 *
 * Os textos passam por editor.i18n. Clique no aviso para fechar.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	class Messages {
		constructor(editor) {
			this.editor = editor;
			this.box = dom.create('div', { class: 'dt-messages', role: 'status', 'aria-live': 'polite' }, null, editor.doc);
			editor.container.appendChild(this.box);
		}

		show(text, type, ms) {
			var editor = this.editor;
			type = type || 'info';
			var el = dom.create('div', {
				class: 'dt-message dt-message-' + type,
				role: type === 'error' ? 'alert' : null,
				title: editor.i18n('Close')
			}, editor.i18n(String(text)), editor.doc);
			var self = this;
			var close = function () {
				self.remove(el);
			};
			el.addEventListener('click', close);
			this.box.appendChild(el);
			ms = ms === undefined ? 3000 : ms;
			if (ms > 0) {
				el._dtTimer = setTimeout(close, ms);
			}
			editor.events.fire('message', text, type);
			return el;
		}

		info(text, ms) {
			return this.show(text, 'info', ms);
		}

		success(text, ms) {
			return this.show(text, 'success', ms);
		}

		error(text, ms) {
			return this.show(text, 'error', ms);
		}

		warning(text, ms) {
			return this.show(text, 'warning', ms);
		}

		remove(el) {
			clearTimeout(el._dtTimer);
			el.classList.add('dt-message-out');
			setTimeout(function () {
				dom.remove(el);
			}, 200);
		}

		clear() {
			Array.prototype.slice.call(this.box.children).forEach(this.remove, this);
		}

		destroy() {
			Array.prototype.forEach.call(this.box.children, function (el) {
				clearTimeout(el._dtTimer);
			});
			dom.remove(this.box);
		}
	}

	DText.ui.Messages = Messages;
	DText.ui.lazy('message', function (editor) {
		return new Messages(editor);
	});
})(window.DText);
