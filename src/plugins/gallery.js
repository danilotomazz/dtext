/**
 * Plugin "gallery": galeria de fotos com nome, capa e fotos.
 *
 *   editor.execCommand('gallery');                     // diálogo para criar
 *   editor.execCommand('gallery', {
 *       title: 'Enchente no centro',
 *       cover: { url: 'capa.jpg', alt: '…' },            // padrão: a 1ª foto
 *       photos: [{ url: 'foto1.jpg', thumb: 'foto1-p.jpg', alt: '…' }, …]
 *   });
 *   editor.execCommand('gallery', { target: el });      // edita (diálogo com os dados atuais)
 *
 * HTML (na notícia aparecem só o rótulo "Galeria de Fotos" e a capa com o selo "N fotos"; as fotos ficam ocultas):
 *   <div class="dt-gallery" data-title="Nome" style="…">
 *     <p class="dt-gallery-title" style="…">Galeria de Fotos</p>
 *     <a class="dt-gallery-cover" href="foto1.jpg" style="…"><img src="capa.jpg" alt style="…"><span class="dt-gallery-badge" style="…">12 fotos</span></a>
 *     <div class="dt-gallery-items" hidden style="display:none">
 *       <a class="dt-gallery-item" href="foto1.jpg" data-thumb="foto1-p.jpg" data-alt="legenda"></a> …
 *     </div>
 *   </div>
 * No site, dist/dtext-gallery.js (src/public/gallery-viewer.js) abre a galeria em tela cheia ao clicar na capa
 * (setas, contador, legenda, miniaturas, teclado, toque). Sem ele, a capa abre a 1ª foto. Rótulo: opção gallery.label.
 * No editor a galeria é um bloco único (contenteditable="false", retirado do editor.value); clicar abre o popup
 * "Editar galeria / Remover", duplo clique abre o diálogo. As fotos vêm da opção imageBrowser (uploader do CMS) ou por URL.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		gallery: { label: 'Photo gallery' }
	});

	var BOX_STYLE = 'clear:both;margin:0 0 1.5em;';
	var TITLE_STYLE = 'margin:0 0 8px;font-weight:bold;font-size:1.1em;line-height:1.3;';
	var COVER_LINK_STYLE = 'position:relative;display:block;overflow:hidden;border-radius:8px;background:#111;cursor:zoom-in;';
	var COVER_STYLE = 'display:block;width:100%;height:auto;max-height:460px;object-fit:cover;margin:0;';
	var BADGE_STYLE = 'position:absolute;right:12px;bottom:12px;display:inline-block;padding:6px 12px;border-radius:999px;' +
		'background:rgba(0,0,0,0.68);color:#fff;font:600 13px/1.2 system-ui,-apple-system,Segoe UI,Arial,sans-serif;';

	function isGallery(n) {
		return dom.isElement(n) && n.classList.contains('dt-gallery');
	}

	/** Dados de uma galeria do conteúdo */
	function read(el) {
		var coverImg = el.querySelector('.dt-gallery-cover img');
		var t = el.querySelector('.dt-gallery-title');
		var title = el.getAttribute('data-title');
		if (title === null && t) {
			title = (t.firstChild && t.firstChild.nodeType === 3 ? t.firstChild.nodeValue : t.textContent).trim();
		}
		return {
			title: title || '',
			cover: coverImg ? { url: coverImg.getAttribute('src') || '', alt: coverImg.getAttribute('alt') || '' } : null,
			photos: Array.prototype.map.call(el.querySelectorAll('.dt-gallery-item'), function (a) {
				// formato atual: data-thumb/data-alt; antigo: <img> dentro do link
				var img = a.querySelector('img');
				return {
					url: a.getAttribute('href') || (img && img.getAttribute('src')) || '',
					thumb: a.getAttribute('data-thumb') || (img ? img.getAttribute('src') || '' : ''),
					alt: a.getAttribute('data-alt') || (img ? img.getAttribute('alt') || '' : '')
				};
			}).filter(function (p) {
				return p.url;
			})
		};
	}

	DText.plugins.add('gallery', function (editor) {
		var doc = editor.doc;
		var i18n = function (s) {
			return editor.i18n(s);
		};

		/** Monta o elemento da galeria */
		var build = function (data, el) {
			var photos = (data.photos || []).filter(function (p) {
				return p && p.url;
			});
			var cover = data.cover && data.cover.url ? data.cover : photos[0] || null;
			el = el || doc.createElement('div');
			el.innerHTML = '';
			el.className = 'dt-gallery';
			el.style.cssText = BOX_STYLE;
			el.setAttribute('data-title', data.title || '');
			el.setAttribute('contenteditable', 'false');

			var label = (editor.o.gallery && editor.o.gallery.label) || 'Photo gallery';
			el.appendChild(dom.create('p', { class: 'dt-gallery-title', style: TITLE_STYLE }, i18n(label), doc));

			var count = DText.utils.format(i18n(photos.length === 1 ? '%d photo' : '%d photos'), photos.length);
			if (cover) {
				var link = dom.create('a', {
					class: 'dt-gallery-cover', href: photos[0] ? photos[0].url : cover.url, style: COVER_LINK_STYLE,
					title: data.title || i18n(label)
				}, null, doc);
				link.appendChild(dom.create('img', { src: cover.url, alt: cover.alt || data.title || '', style: COVER_STYLE }, null, doc));
				link.appendChild(dom.create('span', { class: 'dt-gallery-badge', style: BADGE_STYLE }, '\u25A6 ' + count, doc));
				el.appendChild(link);
			}
			var items = dom.create('div', { class: 'dt-gallery-items', hidden: '', style: 'display:none;' }, null, doc);
			photos.forEach(function (p) {
				var a = dom.create('a', { class: 'dt-gallery-item', href: p.url }, null, doc);
				if (p.thumb && p.thumb !== p.url) {
					a.setAttribute('data-thumb', p.thumb);
				}
				if (p.alt) {
					a.setAttribute('data-alt', p.alt);
				}
				items.appendChild(a);
			});
			el.appendChild(items);
			return el;
		};

		/* ------------------------------------------------------------------ */
		/* Diálogo                                                             */
		/* ------------------------------------------------------------------ */

		var dialog = function (target) {
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var data = target ? read(target) : { title: '', cover: null, photos: [] };
			var photos = data.photos.slice();
			var cover = data.cover && data.cover.url ? { url: data.cover.url, alt: data.cover.alt } : null;
			var hasBrowser = H.hasImagePicker(editor);
			var f = DText.ui.form;

			var title = f.input(editor, { name: 'title', label: 'Gallery name', value: data.title, placeholder: 'Ex.: Flood downtown' });

			// capa
			var coverBox = dom.create('div', { class: 'dt-gallery-cover-edit' }, null, doc);
			var coverUrl = f.input(editor, { name: 'cover', label: 'Cover image URL', value: cover ? cover.url : '', placeholder: 'https://', type: 'url', hint: 'Empty: the first photo is the cover' });
			var renderCover = function () {
				coverBox.innerHTML = '';
				var u = coverUrl.getValue().trim() || (photos[0] && photos[0].url);
				if (u) {
					coverBox.appendChild(dom.create('img', { src: u, alt: '' }, null, doc));
				} else {
					coverBox.appendChild(dom.create('span', { class: 'dt-muted' }, i18n('No cover yet'), doc));
				}
			};
			coverUrl.onChange(renderCover);
			if (hasBrowser) {
				var pickCover = dom.create('button', { type: 'button', class: 'dt-button' },
					[DText.icons.element('image', doc), dom.create('span', null, i18n('Choose cover'), doc)], doc);
				pickCover.addEventListener('click', function () {
					H.pickImages(editor, { multiple: false, purpose: 'cover' }).then(function (list) {
						if (list && list[0]) {
							coverUrl.setValue(list[0].url);
							renderCover();
						}
					});
				});
				coverUrl.el.appendChild(pickCover);
				coverUrl.el.classList.add('dt-field-with-button');
			}

			// fotos
			var list = dom.create('div', { class: 'dt-gallery-photos' }, null, doc);
			var count = dom.create('span', { class: 'dt-muted' }, null, doc);
			var renderPhotos = function () {
				list.innerHTML = '';
				count.textContent = DText.utils.format(i18n(photos.length === 1 ? '%d photo' : '%d photos'), photos.length);
				if (!photos.length) {
					list.appendChild(dom.create('div', { class: 'dt-gallery-empty' }, i18n('No photos yet'), doc));
				}
				photos.forEach(function (p, i) {
					var tools = dom.create('div', { class: 'dt-gallery-photo-tools' }, null, doc);
					var mk = function (icon, label, fn, disabled) {
						var b = dom.create('button', { type: 'button', class: 'dt-btn', title: i18n(label), 'aria-label': i18n(label), disabled: disabled || null },
							typeof icon === 'string' && icon.length > 2 ? DText.icons.element(icon, doc) : icon, doc);
						b.addEventListener('click', fn);
						tools.appendChild(b);
					};
					mk('‹', 'Move left', function () {
						photos.splice(i - 1, 0, photos.splice(i, 1)[0]);
						renderPhotos();
					}, i === 0);
					mk('★', 'Use as cover', function () {
						coverUrl.setValue(p.url);
						renderCover();
					});
					mk('close', 'Remove photo', function () {
						photos.splice(i, 1);
						renderPhotos();
					});
					mk('›', 'Move right', function () {
						photos.splice(i + 1, 0, photos.splice(i, 1)[0]);
						renderPhotos();
					}, i === photos.length - 1);
					var alt = dom.create('input', { type: 'text', class: 'dt-input dt-gallery-alt', value: p.alt || '', placeholder: i18n('Description'), 'aria-label': i18n('Description') }, null, doc);
					alt.addEventListener('input', function () {
						p.alt = alt.value;
					});
					list.appendChild(dom.create('div', { class: 'dt-gallery-photo' },
						[dom.create('img', { src: p.thumb || p.url, alt: '' }, null, doc), tools, alt], doc));
				});
				renderCover();
			};

			var addUrl = dom.create('input', { type: 'url', class: 'dt-input', placeholder: i18n('Photo URL') + ' (https://…)', 'aria-label': i18n('Photo URL') }, null, doc);
			var addUrlBtn = dom.create('button', { type: 'button', class: 'dt-button' }, i18n('Add'), doc);
			var addFromUrl = function () {
				var u = addUrl.value.trim();
				if (u) {
					photos.push({ url: u, thumb: '', alt: '' });
					addUrl.value = '';
					renderPhotos();
				}
			};
			addUrlBtn.addEventListener('click', addFromUrl);
			addUrl.addEventListener('keydown', function (e) {
				if (e.key === 'Enter') {
					e.preventDefault();
					e.stopPropagation();
					addFromUrl();
				}
			});
			var addRow = dom.create('div', { class: 'dt-gallery-add' }, [addUrl, addUrlBtn], doc);
			if (hasBrowser) {
				var addPhotos = dom.create('button', { type: 'button', class: 'dt-button dt-button-primary' },
					[DText.icons.element('gallery', doc), dom.create('span', null, i18n('Add photos'), doc)], doc);
				addPhotos.addEventListener('click', function () {
					H.pickImages(editor, { multiple: true, purpose: 'gallery' }).then(function (sel) {
						(sel || []).forEach(function (p) {
							photos.push({ url: p.url, thumb: p.thumb || '', alt: p.alt || '' });
						});
						renderPhotos();
					});
				});
				addRow.insertBefore(addPhotos, addRow.firstChild);
			}
			var photosHead = dom.create('div', { class: 'dt-gallery-photos-head' }, [dom.create('span', { class: 'dt-label' }, i18n('Photos'), doc), count], doc);
			var coverHead = dom.create('div', { class: 'dt-label' }, i18n('Cover'), doc);

			var content = dom.create('div', { class: 'dt-gallery-dialog' }, [
				title.el, coverHead, coverBox, coverUrl.el, photosHead, list, addRow
			], doc);
			renderPhotos();

			var d = editor.dialog({
				title: target ? 'Edit gallery' : 'Insert gallery',
				content: content,
				width: 640,
				buttons: [
					{ text: 'Cancel', value: null },
					{ text: target ? 'Save' : 'Insert', value: 'ok', variant: 'primary', action: function () {
						if (!photos.length) {
							editor.message.warning(i18n('Add at least one photo'), 3000);
							return false;
						}
						return true;
					} }
				]
			});
			setTimeout(function () {
				title.input.focus();
			}, 0);
			d.result.then(function (v) {
				if (v !== 'ok') {
					return;
				}
				var cu = coverUrl.getValue().trim();
				editor.execCommand('gallery', {
					title: title.getValue().trim(),
					cover: cu ? { url: cu, alt: '' } : null,
					photos: photos,
					target: target || null,
					_range: range
				});
			});
			return d;
		};

		editor.registerCommand('gallery', {
			exec: function (cmd, value) {
				if (!value || (value.target && !value.photos)) {
					return dialog(value && value.target ? value.target : null);
				}
				if (value.target) {
					return build(value, value.target);
				}
				return H.insertBlock(editor, build(value), value._range);
			},
			isActive: function () {
				return false;
			}
		});

		/* ------------------------------------------------------------------ */
		/* No conteúdo                                                         */
		/* ------------------------------------------------------------------ */

		var closestGallery = function (n) {
			return n ? dom.closest(n, isGallery, editor.area) : null;
		};

		var openPopup = function (el) {
			var bar = dom.create('div', { class: 'dt-media-popup' }, null, doc);
			var edit = dom.create('button', { type: 'button', class: 'dt-button' },
				[DText.icons.element('gallery', doc), dom.create('span', null, i18n('Edit gallery'), doc)], doc);
			edit.addEventListener('click', function () {
				editor.popup.close(true);
				dialog(el);
			});
			var rm = dom.create('button', { type: 'button', class: 'dt-button dt-button-danger' },
				[DText.icons.element('close', doc), dom.create('span', null, i18n('Remove gallery'), doc)], doc);
			rm.addEventListener('click', function () {
				editor.popup.close(true);
				var next = el.nextElementSibling;
				dom.remove(el);
				if (next) {
					editor.s.setCursorIn(next, true);
				}
				editor.synchronize();
			});
			if (window.DTextGalleryViewer) {
				var view = dom.create('button', { type: 'button', class: 'dt-button' },
					[DText.icons.element('preview', doc), dom.create('span', null, i18n('View gallery'), doc)], doc);
				view.addEventListener('click', function () {
					editor.popup.close(true);
					window.DTextGalleryViewer.open(el, 0);
				});
				bar.appendChild(view);
			}
			bar.appendChild(edit);
			bar.appendChild(rm);
			editor.popup.open(el, bar, { placement: 'top-start', className: 'dt-popup-media', restoreSelection: false });
		};

		editor.events.on('click.dtgallery', function (e) {
			var el = closestGallery(e.target);
			if (el && !editor.isReadOnly) {
				e.preventDefault(); // links das miniaturas não abrem no editor
				el.classList.add('dt-selected');
				openPopup(el);
				return false;
			}
		});
		editor.events.on('dblclick.dtgallery', function (e) {
			var el = closestGallery(e.target);
			if (el && !editor.isReadOnly) {
				editor.popup.close(true);
				dialog(el);
				return false;
			}
		});
		editor.events.on('popupClose.dtgallery', function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-gallery.dt-selected'), function (g) {
				g.classList.remove('dt-selected');
			});
		});

		// galerias salvas são reconhecidas pela classe e remontadas (estilos inline, bloco único no editor)
		var prepare = function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-gallery'), function (g) {
				build(read(g), g);
			});
		};
		editor.events.on('afterSetValue.dtgallery', prepare);
		editor.events.on('beforeGetValue.dtgallery', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-gallery'), function (g) {
				g.removeAttribute('contenteditable');
				g.classList.remove('dt-selected');
			});
		});
		prepare();

		return function () {
			editor.events.off('.dtgallery');
		};
	});
})(window.DText);
