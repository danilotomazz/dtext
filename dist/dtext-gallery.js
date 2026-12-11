/*! DText v1.0.0 | idealizado por Danilo Tomaz | MIT | gerado em 2026-12-11 11:38 */
/**
 * Visualizador das galerias do DText (para o SITE público e também usado pelo editor).
 *
 * No site, inclua uma vez no modelo da página de notícia (não precisa do editor nem de jQuery):
 *   <script src="/assets/dtext/dist/dtext-gallery.js" defer></script>
 * Clicar na capa de uma .dt-gallery abre a galeria em tela cheia: foto grande, setas anterior/próxima, contador,
 * legenda, miniaturas, teclado (← → Esc), deslizar o dedo no celular. Sem este arquivo, a capa abre a 1ª foto (link normal).
 *
 *   DTextGalleryViewer.open(elementoGaleria, indice);
 *   DTextGalleryViewer.labels.close = 'Fechar';   // textos
 *
 * Lê as fotos de: .dt-gallery-item[href] (foto), [data-thumb] (miniatura), [data-alt] (legenda); título em data-title.
 */
(function (factory) {
	'use strict';
	factory(window, document);
})(function dtextGalleryViewer(window, document) {
	'use strict';

	if (window.DTextGalleryViewer && window.DTextGalleryViewer.open) {
		return;
	}

	var labels = {
		close: 'Fechar',
		prev: 'Foto anterior',
		next: 'Próxima foto',
		gallery: 'Galeria de fotos',
		of: 'de'
	};

	var CSS = '' +
		'.dtgv{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;background:rgba(10,12,16,.96);color:#fff;' +
		'font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;opacity:0;transition:opacity .2s}' +
		'.dtgv.dtgv-on{opacity:1}' +
		'.dtgv *{box-sizing:border-box}' +
		'.dtgv-top{display:flex;align-items:center;gap:12px;padding:12px 16px;flex:none}' +
		'.dtgv-title{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:600;font-size:15px}' +
		'.dtgv-count{opacity:.75;font-variant-numeric:tabular-nums}' +
		'.dtgv-btn{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;' +
		'background:rgba(255,255,255,.1);color:#fff;cursor:pointer;transition:background .15s}' +
		'.dtgv-btn:hover,.dtgv-btn:focus-visible{background:rgba(255,255,255,.25);outline:none}' +
		'.dtgv-btn svg{width:24px;height:24px;fill:currentColor}' +
		'.dtgv-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:0 64px;touch-action:pan-y}' +
		'.dtgv-fig{margin:0;max-width:100%;max-height:100%;display:flex;flex-direction:column;align-items:center}' +
		'.dtgv-img{display:block;max-width:100%;max-height:calc(100vh - 210px);object-fit:contain;border-radius:4px;' +
		'box-shadow:0 10px 40px rgba(0,0,0,.5);transition:opacity .25s,transform .25s;user-select:none;-webkit-user-drag:none}' +
		'.dtgv-img.dtgv-loading{opacity:0;transform:scale(.98)}' +
		'.dtgv-cap{margin-top:10px;max-width:800px;text-align:center;opacity:.85;min-height:1.4em}' +
		'.dtgv-nav{position:absolute;top:50%;transform:translateY(-50%);width:52px;height:52px}' +
		'.dtgv-prev{left:8px}.dtgv-next{right:8px}' +
		'.dtgv-nav[disabled]{opacity:.25;cursor:default}' +
		'.dtgv-thumbs{flex:none;display:flex;gap:6px;padding:10px 16px 16px;overflow-x:auto;scrollbar-width:thin;justify-content:safe center}' +
		'.dtgv-thumb{flex:none;width:64px;height:64px;padding:0;border:2px solid transparent;border-radius:6px;overflow:hidden;' +
		'background:#222;cursor:pointer;opacity:.55;transition:opacity .15s,border-color .15s}' +
		'.dtgv-thumb:hover{opacity:.9}' +
		'.dtgv-thumb.dtgv-active{opacity:1;border-color:#fff}' +
		'.dtgv-thumb img{display:block;width:100%;height:100%;object-fit:cover}' +
		'@media (max-width:600px){.dtgv-stage{padding:0 6px}.dtgv-nav{width:40px;height:40px;background:rgba(0,0,0,.45)}' +
		'.dtgv-thumb{width:52px;height:52px}.dtgv-img{max-height:calc(100vh - 190px)}}';

	var ICONS = {
		close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
		prev: 'M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z',
		next: 'M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z'
	};

	function el(tag, cls, attrs) {
		var n = document.createElement(tag);
		if (cls) {
			n.className = cls;
		}
		if (attrs) {
			Object.keys(attrs).forEach(function (k) {
				n.setAttribute(k, attrs[k]);
			});
		}
		return n;
	}

	function iconButton(cls, icon, label) {
		var b = el('button', 'dtgv-btn ' + cls, { type: 'button', 'aria-label': label, title: label });
		b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[icon] + '"/></svg>';
		return b;
	}

	function addStyle() {
		if (document.getElementById('dtgv-style')) {
			return;
		}
		var s = el('style', null, { id: 'dtgv-style' });
		s.textContent = CSS;
		(document.head || document.documentElement).appendChild(s);
	}

	/** Fotos de uma galeria (formato novo: âncoras com data-thumb; antigo: âncoras com <img>) */
	function photosOf(gallery) {
		return Array.prototype.map.call(gallery.querySelectorAll('.dt-gallery-item'), function (a) {
			var img = a.querySelector('img');
			return {
				url: a.getAttribute('href') || (img && img.getAttribute('src')) || '',
				thumb: a.getAttribute('data-thumb') || (img && img.getAttribute('src')) || a.getAttribute('href') || '',
				alt: a.getAttribute('data-alt') || (img && img.getAttribute('alt')) || ''
			};
		}).filter(function (p) {
			return p.url;
		});
	}

	var current = null;

	function open(gallery, index) {
		var photos = photosOf(gallery);
		if (!photos.length) {
			return null;
		}
		close();
		addStyle();
		var title = gallery.getAttribute('data-title') || labels.gallery;
		var lastFocus = document.activeElement;
		var bodyOverflow = document.body.style.overflow;
		var pos = Math.max(0, Math.min(photos.length - 1, index || 0));

		var root = el('div', 'dtgv', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
		var top = el('div', 'dtgv-top');
		var tTitle = el('div', 'dtgv-title');
		tTitle.textContent = title;
		var count = el('div', 'dtgv-count', { 'aria-live': 'polite' });
		var btnClose = iconButton('dtgv-close', 'close', labels.close);
		top.appendChild(tTitle);
		top.appendChild(count);
		top.appendChild(btnClose);

		var stage = el('div', 'dtgv-stage');
		var fig = el('figure', 'dtgv-fig');
		var img = el('img', 'dtgv-img', { alt: '' });
		var cap = el('figcaption', 'dtgv-cap');
		fig.appendChild(img);
		fig.appendChild(cap);
		var prev = iconButton('dtgv-nav dtgv-prev', 'prev', labels.prev);
		var next = iconButton('dtgv-nav dtgv-next', 'next', labels.next);
		stage.appendChild(prev);
		stage.appendChild(fig);
		stage.appendChild(next);

		var strip = el('div', 'dtgv-thumbs', { role: 'tablist' });
		var thumbs = photos.map(function (p, i) {
			var b = el('button', 'dtgv-thumb', { type: 'button', 'aria-label': (i + 1) + ' ' + labels.of + ' ' + photos.length });
			var t = el('img', null, { src: p.thumb, alt: '', loading: 'lazy' });
			b.appendChild(t);
			b.addEventListener('click', function () {
				show(i);
			});
			strip.appendChild(b);
			return b;
		});
		if (photos.length < 2) {
			strip.style.display = 'none';
			prev.style.display = next.style.display = 'none';
		}

		root.appendChild(top);
		root.appendChild(stage);
		root.appendChild(strip);

		var preload = function (i) {
			if (photos[i]) {
				(new window.Image()).src = photos[i].url;
			}
		};

		function show(i) {
			if (i < 0 || i >= photos.length) {
				return;
			}
			pos = i;
			var p = photos[i];
			img.classList.add('dtgv-loading');
			var done = function () {
				img.classList.remove('dtgv-loading');
			};
			img.onload = done;
			img.onerror = done;
			img.src = p.url;
			img.alt = p.alt;
			if (img.complete) {
				setTimeout(done, 16);
			}
			cap.textContent = p.alt;
			count.textContent = (i + 1) + ' ' + labels.of + ' ' + photos.length;
			prev.disabled = i === 0;
			next.disabled = i === photos.length - 1;
			thumbs.forEach(function (b, k) {
				b.classList.toggle('dtgv-active', k === i);
				b.setAttribute('aria-selected', k === i ? 'true' : 'false');
			});
			if (thumbs[i] && thumbs[i].scrollIntoView) {
				thumbs[i].scrollIntoView({ block: 'nearest', inline: 'center' });
			}
			preload(i + 1);
			preload(i - 1);
		}

		var onKey = function (e) {
			if (e.key === 'ArrowRight') {
				show(pos + 1);
			} else if (e.key === 'ArrowLeft') {
				show(pos - 1);
			} else if (e.key === 'Escape') {
				close();
			} else if (e.key === 'Tab') {
				// foco preso dentro do visualizador
				var f = Array.prototype.filter.call(root.querySelectorAll('button'), function (b) {
					return !b.disabled && b.offsetParent !== null;
				});
				if (f.length) {
					var first = f[0];
					var last = f[f.length - 1];
					if (e.shiftKey && document.activeElement === first) {
						last.focus();
					} else if (!e.shiftKey && document.activeElement === last) {
						first.focus();
					} else {
						return;
					}
				}
			} else {
				return;
			}
			e.preventDefault();
			e.stopPropagation();
		};

		// deslizar o dedo
		var startX = null;
		var startY = 0;
		stage.addEventListener('touchstart', function (e) {
			if (e.touches.length === 1) {
				startX = e.touches[0].clientX;
				startY = e.touches[0].clientY;
			}
		}, { passive: true });
		stage.addEventListener('touchend', function (e) {
			if (startX === null) {
				return;
			}
			var dx = e.changedTouches[0].clientX - startX;
			var dy = e.changedTouches[0].clientY - startY;
			startX = null;
			if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
				show(pos + (dx < 0 ? 1 : -1));
			}
		});

		prev.addEventListener('click', function () {
			show(pos - 1);
		});
		next.addEventListener('click', function () {
			show(pos + 1);
		});
		btnClose.addEventListener('click', close);
		// clique no fundo (fora da foto e dos botões) fecha
		stage.addEventListener('click', function (e) {
			if (e.target === stage) {
				close();
			}
		});

		document.addEventListener('keydown', onKey, true);
		document.body.appendChild(root);
		document.body.style.overflow = 'hidden';
		show(pos);
		// força o estilo inicial antes da transição
		void root.offsetWidth;
		root.classList.add('dtgv-on');
		btnClose.focus();

		current = {
			root: root,
			show: show,
			destroy: function () {
				document.removeEventListener('keydown', onKey, true);
				document.body.style.overflow = bodyOverflow;
				if (root.parentNode) {
					root.parentNode.removeChild(root);
				}
				if (lastFocus && lastFocus.focus) {
					try {
						lastFocus.focus({ preventScroll: true });
					} catch (err) {
						lastFocus.focus();
					}
				}
			},
			get index() {
				return pos;
			}
		};
		return current;
	}

	function close() {
		if (current) {
			var c = current;
			current = null;
			c.destroy();
		}
	}

	// clique na capa (no site); dentro do editor quem decide é o plugin
	document.addEventListener('click', function (e) {
		if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) {
			return;
		}
		var t = e.target;
		var cover = t && t.closest ? t.closest('.dt-gallery-cover, .dt-gallery-open') : null;
		var gallery = cover ? cover.closest('.dt-gallery') : null;
		if (!gallery || gallery.closest('[contenteditable="true"]')) {
			return;
		}
		e.preventDefault();
		open(gallery, 0);
	});

	window.DTextGalleryViewer = {
		open: open,
		close: close,
		labels: labels,
		photos: photosOf,
		get current() {
			return current;
		},
		/** Código-fonte, para injetar o visualizador em outro documento (ex.: visualização do editor) */
		source: '(' + dtextGalleryViewer.toString() + ')(window, document);'
	};
});
