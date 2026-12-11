/**
 * Plugin "fullsize": tela cheia (fase 10).
 *
 *   editor.execCommand('fullsize');        // alterna
 *   editor.toggleFullSize(true|false);  editor.isFullSize
 *
 * O editor ocupa a janela inteira (a página do CMS não rola por trás), com a barra no topo e o texto centralizado numa
 * coluna confortável de leitura (opção fullsize.maxWidth; '' usa a largura toda). Esc ou Ctrl+Shift+F saem.
 * Funciona junto com o modo código-fonte. Evento: toggleFullSize(ligado).
 */
(function (DText) {
	'use strict';

	DText.config.define({
		fullsize: { maxWidth: '860px' }
	});

	DText.plugins.add('fullsize', function (editor) {
		var doc = editor.doc;
		var scrollY = 0;
		var lockedBody = false;

		editor.isFullSize = false;

		function toggle(on) {
			on = on === undefined ? !editor.isFullSize : !!on;
			if (on === editor.isFullSize) {
				return;
			}
			var o = DText.utils.extend({}, DText.defaults.fullsize, editor.o.fullsize || {});
			editor.isFullSize = on;
			editor.container.classList.toggle('dt-fullsize', on);
			if (on) {
				scrollY = editor.win.pageYOffset;
				editor.container.style.setProperty('--dt-fullsize-width', o.maxWidth || 'none');
				// trava a rolagem da página do CMS (contando quantos editores estão em tela cheia)
				var n = parseInt(doc.documentElement.getAttribute('data-dt-fullsize') || '0', 10) + 1;
				doc.documentElement.setAttribute('data-dt-fullsize', String(n));
				doc.documentElement.classList.add('dt-fullsize-lock');
				lockedBody = true;
			} else {
				if (lockedBody) {
					var m = parseInt(doc.documentElement.getAttribute('data-dt-fullsize') || '1', 10) - 1;
					if (m <= 0) {
						doc.documentElement.removeAttribute('data-dt-fullsize');
						doc.documentElement.classList.remove('dt-fullsize-lock');
					} else {
						doc.documentElement.setAttribute('data-dt-fullsize', String(m));
					}
					lockedBody = false;
				}
				editor.win.scrollTo(0, scrollY);
			}
			var btn = editor.toolbar && editor.toolbar.getButton && editor.toolbar.getButton('fullsize');
			if (btn) {
				btn.setIcon(on ? 'shrink' : 'fullsize');
				btn.setActive(on);
				var tip = editor.i18n(on ? 'Exit full size (Esc)' : 'Full size (Ctrl+Shift+F)');
				btn.button.title = tip;
				btn.button.setAttribute('aria-label', tip);
			}
			editor.events.fire('toggleFullSize', on);
			editor.events.fire('resize');
			editor.toolbar && editor.toolbar.layout && editor.toolbar.layout();
			if (editor.mode !== 'source') {
				editor.focus();
			}
		}

		editor.toggleFullSize = toggle;

		editor.registerCommand('fullsize', {
			exec: function () {
				toggle();
			},
			isActive: function () {
				return editor.isFullSize;
			}
		});

		// Esc/Ctrl+Shift+F em qualquer lugar do editor (área, código-fonte, barra)
		// na janela (depois de document): popups e diálogos tratam o Esc antes e interrompem o evento
		var onKey = function (e) {
			if (e.defaultPrevented) {
				return;
			}
			if (e.key === 'Escape' && editor.isFullSize) {
				e.preventDefault();
				toggle(false);
			} else if ((e.ctrlKey || e.metaKey) && e.shiftKey && String(e.key).toLowerCase() === 'f' && editor.container.contains(e.target)) {
				e.preventDefault();
				toggle();
			}
		};
		editor.win.addEventListener('keydown', onKey);

		return function () {
			toggle(false);
			editor.win.removeEventListener('keydown', onKey);
		};
	});

	DText.config.control('fullsize', { command: 'fullsize', icon: 'fullsize', tooltip: 'Full size (Ctrl+Shift+F)' });
})(window.DText);
