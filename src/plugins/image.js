/**
 * Plugin "image": imagem estática na notícia (URL digitada ou escolhida no uploader do CMS).
 *
 *   editor.execCommand('image');                                   // abre o diálogo
 *   editor.execCommand('image', { url, alt, caption, align, width }); // insere direto
 *   editor.execCommand('image', { target: figura });               // edita (diálogo com os valores atuais)
 *
 * align: '' (normal) | 'left' | 'center' | 'right' — esquerda/direita deixam o texto em volta.
 * width: '' (tamanho natural, até 100%) | '50%' | '400px'...
 *
 * HTML (estilos inline, aparece igual no site):
 *   <figure class="dt-image" data-align="center" style="…"><img src alt style="…"><figcaption style="…">Legenda</figcaption></figure>
 *
 * Opção imageBrowser(editor, {multiple}) → Promise<[{url, thumb, alt}]>: integra o uploader do CMS
 * (botão "Procurar" do diálogo). Sem ela, o diálogo aceita só a URL.
 * Clicar numa imagem do conteúdo abre um popup: editar, alinhar e remover.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		/** Uploader/seletor de imagens do CMS: function (editor, {multiple}) → Promise<[{url, thumb, alt}]> */
		imageBrowser: null
	});

	var ALIGNS = ['', 'left', 'center', 'right'];

	function figureStyle(align, width) {
		var st = 'margin:0 0 1em;';
		if (align === 'left') {
			st = 'float:left;margin:0.3em 1.2em 1em 0;' + (width ? '' : 'max-width:50%;');
		} else if (align === 'right') {
			st = 'float:right;margin:0.3em 0 1em 1.2em;' + (width ? '' : 'max-width:50%;');
		} else if (align === 'center') {
			st = 'margin:0 auto 1em;text-align:center;';
		}
		if (width) {
			st += 'width:' + width + ';max-width:100%;';
		}
		return st;
	}

	function imgStyle(width) {
		return width ? 'display:block;width:100%;height:auto;' : 'max-width:100%;height:auto;';
	}

	var CAPTION_STYLE = 'margin:0.4em 0 0;font-size:0.85em;line-height:1.4;color:#6b7280;text-align:center;';

	/** Normaliza a largura digitada: '50' → '50%', '400px' fica */
	function cleanWidth(w) {
		w = String(w || '').trim();
		if (/^\d+(\.\d+)?$/.test(w)) {
			return w + (parseFloat(w) <= 100 ? '%' : 'px');
		}
		return /^\d+(\.\d+)?(px|%|em|rem)$/.test(w) ? w : '';
	}

	/** Dados {url, alt, caption, align, width} de uma figura/imagem do conteúdo */
	function read(el) {
		var fig = dom.isTag(el, 'figure') ? el : null;
		var img = fig ? fig.querySelector('img') : el;
		var cap = fig ? fig.querySelector('figcaption') : null;
		return {
			url: img ? img.getAttribute('src') || '' : '',
			alt: img ? img.getAttribute('alt') || '' : '',
			caption: cap ? cap.textContent : '',
			align: (fig && fig.getAttribute('data-align')) || '',
			width: (fig && fig.style.width) || (img && img.getAttribute('width') ? img.getAttribute('width') + 'px' : '')
		};
	}

	/** Cria (ou atualiza) a figura; a <img> existente é reaproveitada (popups ancorados nela continuam abertos) */
	function build(editor, data, fig, oldImg) {
		var doc = editor.doc;
		var align = ALIGNS.indexOf(data.align) !== -1 ? data.align : '';
		var width = cleanWidth(data.width);
		fig = fig || doc.createElement('figure');
		var img = oldImg || fig.querySelector('img') || doc.createElement('img');
		fig.innerHTML = '';
		fig.className = 'dt-image';
		if (align) {
			fig.setAttribute('data-align', align);
		} else {
			fig.removeAttribute('data-align');
		}
		fig.style.cssText = figureStyle(align, width);
		img.setAttribute('src', data.url);
		img.setAttribute('alt', data.alt || '');
		img.removeAttribute('width');
		img.removeAttribute('height');
		img.style.cssText = imgStyle(width);
		fig.appendChild(img);
		if (data.caption) {
			fig.appendChild(dom.create('figcaption', { style: CAPTION_STYLE }, data.caption, doc));
		}
		return fig;
	}

	/** Largura salva → porcentagem do slider (px vira % da largura da área; vazio = automático) */
	function toPercent(editor, w) {
		w = String(w || '');
		if (/%$/.test(w)) {
			return Math.round(parseFloat(w));
		}
		if (/px$/.test(w)) {
			var area = editor.area.clientWidth || 800;
			return Math.max(10, Math.min(100, Math.round(parseFloat(w) / area * 100)));
		}
		return null;
	}

	/**
	 * Controle de largura: slider de 10% a 100% + "Tamanho original" (sem largura).
	 * @returns {{el, getValue(): string, setValue(w), onChange(fn)}}
	 */
	function widthControl(editor, width) {
		var doc = editor.doc;
		var f = DText.ui.form;
		var pct = toPercent(editor, width);
		var slider = f.slider(editor, { name: 'widthPercent', label: 'Width', min: 10, max: 100, step: 5, unit: '%', value: pct || 100 });
		var auto = f.checkbox(editor, { name: 'widthAuto', label: 'Original size', value: pct === null });
		var listeners = [];
		var sync = function () {
			slider.input.disabled = !!auto.getValue();
			slider.el.classList.toggle('dt-disabled-field', !!auto.getValue());
		};
		var api = {
			el: dom.create('div', { class: 'dt-image-width' }, [slider.el, auto.el], doc),
			getValue: function () {
				return auto.getValue() ? '' : slider.getValue() + '%';
			},
			onChange: function (fn) {
				listeners.push(fn);
			}
		};
		var fire = function () {
			sync();
			listeners.forEach(function (fn) {
				fn(api.getValue());
			});
		};
		slider.input.addEventListener('input', fire);
		auto.input.addEventListener('change', fire);
		sync();
		return api;
	}

	DText.plugins.add('image', function (editor) {
		var doc = editor.doc;

		/** Figura que contém a imagem (uma <img> solta é trocada por figura ao editar) */
		var figureOf = function (img) {
			var f = dom.closest(img, 'figure', editor.area);
			return f && f.classList.contains('dt-image') ? f : null;
		};

		var dialog = function (target) {
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var data = target ? read(target) : { url: '', alt: '', caption: '', align: '', width: '' };
			var f = DText.ui.form;
			var url = f.input(editor, { name: 'url', label: 'Image URL', value: data.url, placeholder: 'https://', type: 'url' });
			var preview = dom.create('div', { class: 'dt-image-preview' }, null, doc);
			var showPreview = function () {
				preview.innerHTML = '';
				var u = url.getValue().trim();
				if (u) {
					preview.appendChild(dom.create('img', { src: u, alt: '' }, null, doc));
				}
			};
			url.onChange(showPreview);
			showPreview();

			var picker = H.hasImagePicker(editor);
			if (picker) {
				var browse = dom.create('button', { type: 'button', class: 'dt-button' },
					[DText.icons.element('image', doc), dom.create('span', null, editor.i18n('Browse'), doc)], doc);
				browse.addEventListener('click', function () {
					H.pickImages(editor, { multiple: false }).then(function (list) {
						if (list && list[0]) {
							url.setValue(list[0].url);
							if (list[0].alt && !alt.getValue()) {
								alt.setValue(list[0].alt);
							}
							showPreview();
						}
					});
				});
				url.el.appendChild(browse);
				url.el.classList.add('dt-field-with-button');
			}
			var alt = f.input(editor, { name: 'alt', label: 'Alternative text', value: data.alt, hint: 'Describes the image for accessibility and search engines' });
			var caption = f.input(editor, { name: 'caption', label: 'Caption', value: data.caption });
			var align = f.select(editor, { name: 'align', label: 'Align', value: data.align, options: [
				{ value: '', label: 'Normal' }, { value: 'left', label: 'Left (text around)' },
				{ value: 'center', label: 'Align center' }, { value: 'right', label: 'Right (text around)' }
			] });
			var widthCtl = widthControl(editor, data.width);
			var form = f.form(editor, [url, preview, alt, caption, align, widthCtl.el]);

			var d = editor.dialog({
				title: target ? 'Image properties' : 'Insert image',
				content: form.el,
				width: 480,
				buttons: [
					{ text: 'Cancel', value: null },
					{ text: target ? 'Save' : 'Insert', value: 'ok', variant: 'primary', action: function () {
						if (!url.getValue().trim()) {
							url.input.classList.add('dt-invalid');
							url.input.focus();
							return false;
						}
						return true;
					} }
				]
			});
			setTimeout(function () {
				url.input.focus();
			}, 0);
			d.result.then(function (v) {
				if (v !== 'ok') {
					return;
				}
				var vals = form.values();
				vals.url = vals.url.trim();
				vals.width = widthCtl.getValue();
				editor.execCommand('image', DText.utils.extend(vals, { target: target || null, _range: range }));
			});
			return d;
		};

		editor.registerCommand('image', {
			exec: function (cmd, value) {
				if (!value || (value.target && !value.url)) {
					return dialog(value && value.target ? (figureOf(value.target) || value.target) : null);
				}
				if (value.target) {
					var t = figureOf(value.target) || value.target;
					var isFig = dom.isTag(t, 'figure');
					var parent = t.parentNode;
					var next = t.nextSibling;
					var fig = build(editor, value, isFig ? t : null, isFig ? null : t);
					if (!isFig) {
						parent.insertBefore(fig, next);
					}
					return fig;
				}
				return H.insertBlock(editor, build(editor, value), value._range);
			},
			isActive: function () {
				var n = editor.s.current();
				return !!(n && dom.closest(n, 'figure', editor.area));
			}
		});

		/** Popup ao clicar numa imagem: editar, alinhar, remover */
		var openPopup = function (img) {
			var target = figureOf(img) || img;
			var bar = dom.create('div', { class: 'dt-media-popup' }, null, doc);
			var btn = function (icon, label, fn, active) {
				var b = dom.create('button', { type: 'button', class: 'dt-btn' + (active ? ' dt-active' : ''), title: editor.i18n(label), 'aria-label': editor.i18n(label) },
					DText.icons.element(icon, doc), doc);
				b.addEventListener('click', fn);
				bar.appendChild(b);
			};
			var cur = read(target);
			btn('image', 'Image properties', function () {
				editor.popup.close(true);
				dialog(target);
			});
			[['left', 'Left (text around)'], ['center', 'Align center'], ['right', 'Right (text around)']].forEach(function (a) {
				btn(a[0], a[1], function () {
					var d = read(target);
					d.align = d.align === a[0] ? '' : a[0];
					var fig = editor.execCommand('image', DText.utils.extend(d, { target: target }));
					editor.popup.close(true);
					openPopup(fig.querySelector('img'));
				}, cur.align === a[0]);
			});
			// largura ao vivo
			var wc = widthControl(editor, cur.width);
			wc.onChange(function (w) {
				var d = read(target);
				d.width = w;
				target = editor.execCommand('image', DText.utils.extend(d, { target: target }));
				editor.popup.update();
			});
			wc.el.classList.add('dt-image-width-popup');
			bar.appendChild(wc.el);
			btn('close', 'Remove image', function () {
				editor.popup.close(true);
				dom.remove(target);
				editor.synchronize();
			});
			editor.popup.open(img, bar, { placement: 'top-start', className: 'dt-popup-media', restoreSelection: false, onClose: function () {
				if (!resizing) {
					hideHandles();
				}
			} });
			showHandles(target);
		};

		/* ------------------------------------------------------------------ */
		/* Redimensionar arrastando (fase 7)                                   */
		/* ------------------------------------------------------------------ */

		var handles = null;
		var handleFor = null;
		var resizing = null;

		function placeHandles() {
			if (!handles || !handleFor || !handleFor.isConnected) {
				hideHandles();
				return;
			}
			var img = handleFor.querySelector ? (handleFor.querySelector('img') || handleFor) : handleFor;
			var wr = editor.workplace.getBoundingClientRect();
			var r = img.getBoundingClientRect();
			handles.style.left = (r.left - wr.left + editor.workplace.scrollLeft) + 'px';
			handles.style.top = (r.top - wr.top + editor.workplace.scrollTop) + 'px';
			handles.style.width = r.width + 'px';
			handles.style.height = r.height + 'px';
			var label = handles.querySelector('.dt-resizer-size');
			var w = (dom.isTag(handleFor, 'figure') && handleFor.style.width) || '';
			label.textContent = w ? w.replace(/\.\d+%$/, '%') : Math.round(r.width) + ' px';
		}

		function showHandles(target) {
			if (!handles) {
				handles = dom.create('div', { class: 'dt-resizer', 'aria-hidden': 'true' }, null, doc);
				['nw', 'ne', 'sw', 'se'].forEach(function (pos) {
					var h = dom.create('span', { class: 'dt-resizer-handle dt-resizer-' + pos, 'data-pos': pos }, null, doc);
					h.addEventListener('pointerdown', startResize);
					handles.appendChild(h);
				});
				handles.appendChild(dom.create('span', { class: 'dt-resizer-size' }, null, doc));
				editor.workplace.appendChild(handles);
			}
			handleFor = target;
			handles.style.display = '';
			placeHandles();
		}

		function hideHandles() {
			if (handles) {
				handles.style.display = 'none';
			}
			handleFor = null;
		}

		function startResize(e) {
			if (!handleFor) {
				return;
			}
			e.preventDefault();
			e.stopPropagation();
			var fig = handleFor;
			var img = fig.querySelector ? (fig.querySelector('img') || fig) : fig;
			var box = (dom.isTag(fig, 'figure') ? fig.parentNode : img.parentNode) || editor.area;
			var cs = editor.win.getComputedStyle(box);
			var inner = box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
			var pos = e.target.getAttribute('data-pos');
			var d = read(fig);
			resizing = {
				fig: fig, x: e.clientX, w: img.getBoundingClientRect().width, inner: inner || 1,
				dir: /w$/.test(pos) ? -1 : 1,
				// centralizada cresce para os dois lados
				factor: d.align === 'center' ? 2 : 1,
				pct: null
			};
			editor.history && editor.history.snapshot();
			editor.popup.close(true);
			handles.classList.add('dt-resizing');
			doc.addEventListener('pointermove', moveResize);
			doc.addEventListener('pointerup', endResize);
		}

		function moveResize(e) {
			var R = resizing;
			if (!R) {
				return;
			}
			var w = R.w + (e.clientX - R.x) * R.dir * R.factor;
			var pct = Math.max(10, Math.min(100, Math.round(w / R.inner * 100)));
			R.pct = pct;
			if (dom.isTag(R.fig, 'figure')) {
				R.fig.style.width = pct + '%';
				R.fig.style.maxWidth = '100%';
				var img = R.fig.querySelector('img');
				if (img) {
					img.style.width = '100%';
					img.style.display = 'block';
					img.style.height = 'auto';
				}
			}
			placeHandles();
		}

		function endResize() {
			var R = resizing;
			doc.removeEventListener('pointermove', moveResize);
			doc.removeEventListener('pointerup', endResize);
			resizing = null;
			if (handles) {
				handles.classList.remove('dt-resizing');
			}
			if (!R) {
				return;
			}
			var target = R.fig;
			if (R.pct !== null) {
				var d = read(target);
				d.width = R.pct + '%';
				target = editor.execCommand('image', DText.utils.extend(d, { target: target }));
			}
			var img = target.querySelector ? (target.querySelector('img') || target) : target;
			openPopup(img);
		}

		var reposition = function () {
			if (handleFor) {
				placeHandles();
			}
		};
		editor.workplace.addEventListener('scroll', reposition);
		editor.win.addEventListener('resize', reposition);
		editor.events.on('change.dtimageresize afterSetValue.dtimageresize', function () {
			if (handleFor && !handleFor.isConnected) {
				hideHandles();
			} else {
				reposition();
			}
		});
		editor.events.on('keydown.dtimageresize', function () {
			if (!resizing) {
				hideHandles();
			}
		});

		/* ------------------------------------------------------------------ */
		/* Arrastar uma imagem do texto para outro lugar (fase 7)              */
		/* ------------------------------------------------------------------ */

		var moving = null;
		editor.events.on('dragstart.dtimagemove', function (e) {
			var img = e.target;
			var fig = dom.isTag(img, 'img') ? figureOf(img) : null;
			if (!fig || !dom.contains(editor.area, fig)) {
				return;
			}
			moving = fig;
			hideHandles();
			editor.popup.close(true);
			try {
				e.dataTransfer.setData('text/x-dtext-figure', '1');
				e.dataTransfer.effectAllowed = 'move';
			} catch (err) {
				// navegador antigo
			}
		});
		editor.events.on('dragover.dtimagemove', function (e) {
			if (moving) {
				e.preventDefault();
				e.dataTransfer.dropEffect = 'move';
			}
		});
		editor.events.on('drop.dtimagemove', function (e) {
			if (!moving) {
				return;
			}
			var fig = moving;
			moving = null;
			var r = doc.caretRangeFromPoint ? doc.caretRangeFromPoint(e.clientX, e.clientY) :
				(doc.caretPositionFromPoint ? (function () {
					var p = doc.caretPositionFromPoint(e.clientX, e.clientY);
					var rr = doc.createRange();
					rr.setStart(p.offsetNode, p.offset);
					return rr;
				})() : null);
			var node = r && r.startContainer;
			var block = node ? H.topBlockOf(editor, node.nodeType === 1 ? node : node.parentNode) : null;
			if (!block || block === fig || fig.contains(block)) {
				return false;
			}
			editor.history && editor.history.snapshot();
			var br = block.getBoundingClientRect();
			if (e.clientY > br.top + br.height / 2) {
				dom.after(block, fig);
			} else {
				block.parentNode.insertBefore(fig, block);
			}
			editor.synchronize();
			return false;
		});
		editor.events.on('dragend.dtimagemove', function () {
			moving = null;
		});

		editor.events.on('click.dtimage', function (e) {
			var img = e.target;
			if (dom.isTag(img, 'img') && dom.contains(editor.area, img) && !dom.closest(img, function (n) {
				return dom.isElement(n) && n.classList.contains('dt-gallery');
			}, editor.area) && !editor.isReadOnly) {
				openPopup(img);
			}
		});
		editor.events.on('dblclick.dtimage', function (e) {
			var img = e.target;
			if (dom.isTag(img, 'img') && dom.contains(editor.area, img) && !dom.closest(img, function (n) {
				return dom.isElement(n) && n.classList.contains('dt-gallery');
			}, editor.area) && !editor.isReadOnly) {
				editor.popup.close(true);
				dialog(figureOf(img) || img);
				return false;
			}
		});

		return function () {
			editor.events.off('.dtimage .dtimageresize .dtimagemove');
			editor.workplace.removeEventListener('scroll', reposition);
			editor.win.removeEventListener('resize', reposition);
			if (handles) {
				dom.remove(handles);
			}
		};
	});
})(window.DText);
