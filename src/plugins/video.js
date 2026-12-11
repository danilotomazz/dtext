/**
 * Plugin "video": vídeo do YouTube incorporado (responsivo).
 *
 *   editor.execCommand('video');                                        // diálogo: endereço, legenda, largura
 *   editor.execCommand('video', { url: 'https://youtu.be/ID', caption: '…', width: '100%' });
 *   editor.execCommand('video', { target: el });                        // edita
 *
 * Aceita: youtube.com/watch?v=…, youtu.be/…, /shorts/…, /live/…, /embed/…, m./music., o código <iframe> de "Incorporar"
 * e o ID puro. O tempo inicial (t=1m30s, start=90) é mantido. Shorts ficam em pé (9:16).
 * HTML (estilos inline; usa youtube-nocookie.com, que não grava cookies até o leitor dar play):
 *   <figure class="dt-video" data-provider="youtube" data-id="ID" data-start="90" data-width="100%" style="…">
 *     <div style="position:relative;padding-bottom:56.25%;height:0;…"><iframe src="https://www.youtube-nocookie.com/embed/ID?start=90" …></iframe></div>
 *     <figcaption style="…">Legenda</figcaption>
 *   </figure>
 * No editor é bloco único (o vídeo não toca ali); clique → Editar / Remover; duplo clique → diálogo.
 * Atenção: se o CMS limpa o HTML no servidor, libere <iframe> com src de https://www.youtube-nocookie.com/embed/.
 * Erro 153 do YouTube = o player foi aberto sem o cabeçalho Referer (página aberta por file://, blob:, ou com
 * referrerpolicy="no-referrer"/extensão de privacidade). Por isso o iframe leva referrerpolicy="strict-origin-when-cross-origin".
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	var WIDTHS = ['100%', '75%', '50%'];
	var CAPTION_STYLE = 'margin:0.4em 0 0;font-size:0.85em;line-height:1.4;color:#6b7280;text-align:center;';
	var ID_RE = /^[A-Za-z0-9_-]{11}$/;

	/** "1m30s" | "90" | "90s" | "1h2m3s" → segundos */
	function parseTime(t) {
		t = String(t || '').trim();
		if (!t) {
			return 0;
		}
		if (/^\d+$/.test(t)) {
			return +t;
		}
		var m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(t);
		return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
	}

	/** Endereço/código do YouTube → { id, start, shorts } ou null */
	function parse(input) {
		var s = String(input || '').trim();
		var src = /<iframe[^>]+src=["']([^"']+)["']/i.exec(s);
		if (src) {
			s = src[1];
		}
		if (ID_RE.test(s)) {
			return { id: s, start: 0, shorts: false };
		}
		if (!/^[a-z]+:\/\//i.test(s)) {
			s = 'https://' + s.replace(/^\/\//, '');
		}
		var url;
		try {
			url = new URL(s);
		} catch (e) {
			return null;
		}
		var host = url.hostname.replace(/^(www|m|music)\./, '');
		var id = '';
		var shorts = false;
		var parts = url.pathname.split('/').filter(Boolean);
		if (host === 'youtu.be') {
			id = parts[0] || '';
		} else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
			if (parts[0] === 'watch') {
				id = url.searchParams.get('v') || '';
			} else if (['embed', 'shorts', 'live', 'v', 'e'].indexOf(parts[0]) !== -1) {
				id = parts[1] || '';
				shorts = parts[0] === 'shorts';
			} else {
				id = url.searchParams.get('v') || '';
			}
		} else {
			return null;
		}
		if (!ID_RE.test(id)) {
			return null;
		}
		return { id: id, start: parseTime(url.searchParams.get('t') || url.searchParams.get('start')), shorts: shorts };
	}

	function embedUrl(id, start) {
		return 'https://www.youtube-nocookie.com/embed/' + id + (start ? '?start=' + start : '');
	}

	function isVideo(n) {
		return dom.isElement(n) && n.classList.contains('dt-video');
	}

	function read(el) {
		var cap = el.querySelector('figcaption');
		var iframe = el.querySelector('iframe');
		var info = el.getAttribute('data-id') ? {
			id: el.getAttribute('data-id'),
			start: +el.getAttribute('data-start') || 0,
			shorts: el.getAttribute('data-shorts') === '1'
		} : parse(iframe ? iframe.getAttribute('src') : '');
		return {
			id: info ? info.id : '',
			start: info ? info.start : 0,
			shorts: info ? info.shorts : false,
			title: iframe ? iframe.getAttribute('title') || '' : '',
			caption: cap ? cap.textContent : '',
			width: el.getAttribute('data-width') || '100%'
		};
	}

	DText.plugins.add('video', function (editor) {
		var doc = editor.doc;
		var i18n = function (s) {
			return editor.i18n(s);
		};

		/** Monta (ou atualiza) a figura do vídeo */
		var build = function (data, el) {
			var width = WIDTHS.indexOf(data.width) !== -1 ? data.width : '100%';
			el = el || doc.createElement('figure');
			el.innerHTML = '';
			el.className = 'dt-video';
			el.setAttribute('data-provider', 'youtube');
			el.setAttribute('data-id', data.id);
			el.setAttribute('data-width', width);
			if (data.start) {
				el.setAttribute('data-start', String(data.start));
			} else {
				el.removeAttribute('data-start');
			}
			if (data.shorts) {
				el.setAttribute('data-shorts', '1');
			} else {
				el.removeAttribute('data-shorts');
			}
			// shorts: em pé e mais estreito
			var maxW = data.shorts ? 'max-width:360px;' : 'max-width:' + width + ';';
			el.setAttribute('style', 'clear:both;margin:0 auto 1em;width:100%;' + maxW);
			el.setAttribute('contenteditable', 'false');
			var box = dom.create('div', {
				class: 'dt-video-frame',
				style: 'position:relative;height:0;overflow:hidden;border-radius:8px;background:#000;padding-bottom:' + (data.shorts ? '177.78%' : '56.25%') + ';'
			}, null, doc);
			box.appendChild(dom.create('iframe', {
				src: embedUrl(data.id, data.start),
				title: data.title || data.caption || i18n('YouTube video'),
				style: 'position:absolute;top:0;left:0;width:100%;height:100%;border:0;',
				allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
				allowfullscreen: '',
				loading: 'lazy',
				referrerpolicy: 'strict-origin-when-cross-origin'
			}, null, doc));
			el.appendChild(box);
			if (data.caption) {
				el.appendChild(dom.create('figcaption', { style: CAPTION_STYLE }, data.caption, doc));
			}
			return el;
		};

		var dialog = function (target) {
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var data = target ? read(target) : { id: '', start: 0, shorts: false, caption: '', width: '100%' };
			var f = DText.ui.form;
			var startUrl = data.id ? (data.shorts ? 'https://www.youtube.com/shorts/' + data.id : 'https://www.youtube.com/watch?v=' + data.id + (data.start ? '&t=' + data.start + 's' : '')) : '';

			var url = f.input(editor, {
				name: 'url', label: 'YouTube video address', value: startUrl, placeholder: 'https://www.youtube.com/watch?v=…',
				hint: 'Paste the video link (Share → Copy) or the embed code'
			});
			var preview = dom.create('div', { class: 'dt-video-preview' }, null, doc);
			var caption = f.input(editor, { name: 'caption', label: 'Caption', value: data.caption, placeholder: 'Optional' });
			var width = f.select(editor, {
				name: 'width', label: 'Width',
				options: [{ value: '100%', label: 'Full width' }, { value: '75%', label: '75%' }, { value: '50%', label: '50%' }],
				value: data.width
			});
			var parsed = data.id ? data : null;
			var render = function () {
				parsed = parse(url.getValue());
				preview.innerHTML = '';
				url.input.classList.toggle('dt-invalid', !!url.getValue().trim() && !parsed);
				if (parsed) {
					preview.appendChild(dom.create('img', { src: 'https://i.ytimg.com/vi/' + parsed.id + '/hqdefault.jpg', alt: '' }, null, doc));
					var note = (parsed.shorts ? 'Shorts · ' : '') + (parsed.start ? i18n('Starts at') + ' ' + Math.floor(parsed.start / 60) + ':' + ('0' + parsed.start % 60).slice(-2) : '');
					if (note) {
						preview.appendChild(dom.create('span', { class: 'dt-video-note' }, note, doc));
					}
				} else if (url.getValue().trim()) {
					preview.appendChild(dom.create('span', { class: 'dt-file-error' }, i18n('This is not a valid YouTube address'), doc));
				}
			};
			url.onChange(render);
			url.input.addEventListener('paste', function () {
				setTimeout(render, 0);
			});
			render();

			var form = f.form(editor, [url, preview, caption, width]);
			var d = editor.dialog({
				title: target ? 'Edit video' : 'Insert YouTube video',
				content: form.el,
				width: 480,
				className: 'dt-video-dialog',
				buttons: [
					{ text: 'Cancel', value: null },
					{
						text: target ? 'Save' : 'Insert', value: 'ok', variant: 'primary', action: function () {
							render();
							if (!parsed) {
								url.input.classList.add('dt-invalid');
								url.input.focus();
								return false;
							}
							d.close('ok');
							editor.execCommand('video', {
								id: parsed.id, start: parsed.start, shorts: parsed.shorts,
								caption: caption.getValue().trim(), width: width.getValue(),
								target: target || null, _range: range
							});
							return false;
						}
					}
				]
			});
			setTimeout(function () {
				url.input.focus();
			}, 30);
			return d;
		};

		editor.registerCommand('video', {
			exec: function (cmd, value) {
				if (value && (value.id || value.url)) {
					var data = DText.utils.extend({}, value);
					if (!data.id) {
						var p = parse(value.url);
						if (!p) {
							editor.message && editor.message.warning(i18n('This is not a valid YouTube address'));
							return null;
						}
						data.id = p.id;
						data.start = data.start || p.start;
						data.shorts = data.shorts || p.shorts;
					}
					if (value.target) {
						return build(data, value.target);
					}
					return H.insertBlock(editor, build(data), value._range);
				}
				return dialog(value && value.target);
			},
			isActive: function () {
				return false;
			}
		});

		var closestVideo = function (n) {
			return n ? dom.closest(n, isVideo, editor.area) : null;
		};

		var openPopup = function (el) {
			var bar = dom.create('div', { class: 'dt-media-popup' }, null, doc);
			var edit = dom.create('button', { type: 'button', class: 'dt-button' },
				[DText.icons.element('video', doc), dom.create('span', null, i18n('Edit video'), doc)], doc);
			edit.addEventListener('click', function () {
				editor.popup.close(true);
				dialog(el);
			});
			var rm = dom.create('button', { type: 'button', class: 'dt-button dt-button-danger' },
				[DText.icons.element('close', doc), dom.create('span', null, i18n('Remove video'), doc)], doc);
			rm.addEventListener('click', function () {
				editor.popup.close(true);
				var next = el.nextElementSibling;
				dom.remove(el);
				if (next) {
					editor.s.setCursorIn(next, true);
				}
				editor.synchronize();
			});
			bar.appendChild(edit);
			bar.appendChild(rm);
			editor.popup.open(el, bar, { placement: 'top-start', className: 'dt-popup-media', restoreSelection: false });
		};

		editor.events.on('click.dtvideo', function (e) {
			var el = closestVideo(e.target);
			if (el && !editor.isReadOnly) {
				openPopup(el);
				return false;
			}
		});
		editor.events.on('dblclick.dtvideo', function (e) {
			var el = closestVideo(e.target);
			if (el && !editor.isReadOnly) {
				editor.popup.close(true);
				dialog(el);
				return false;
			}
		});

		var prepare = function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-video'), function (el) {
				var d = read(el);
				if (d.id) {
					build(d, el);
				}
			});
		};
		editor.events.on('afterSetValue.dtvideo', prepare);
		editor.events.on('beforeGetValue.dtvideo', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-video'), function (el) {
				el.removeAttribute('contenteditable');
			});
		});
		prepare();

		return function () {
			editor.events.off('.dtvideo');
		};
	});

	DText.video = { parse: parse };

	DText.config.control('video', { command: 'video', icon: 'video', tooltip: 'Insert YouTube video' });
})(window.DText);
