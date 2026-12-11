/**
 * Plugin "uploader": envio de imagens do próprio DText (fase 13).
 *
 * Basta indicar o endereço que recebe as imagens (exemplo pronto em php/upload-imagem.php):
 *
 *   DText.make('#conteudo', { imageUploadUrl: '/dtext/php/upload-imagem.php' });
 *
 * Com isso:
 *   - "Inserir imagem" e a galeria ganham o botão "Enviar do computador", que abre o uploader: área para arrastar as fotos,
 *     miniaturas com barra de progresso, descrição (alt) por foto, remover antes de inserir;
 *   - arrastar fotos do computador para dentro do texto, ou colar um print de tela, envia e insere a imagem no lugar
 *     (enquanto envia, ela aparece com a barra de progresso e não vai para o HTML salvo).
 *
 * Antes de enviar, fotos maiores que imageMaxWidth são reduzidas no navegador (envio mais rápido; GIF não é alterado).
 *
 * Opções:
 *   imageUploadUrl   ''         POST multipart (campo uploadFieldName, padrão "file") → JSON {url, thumb?, width?, height?} ou {error}
 *   imageUpload      null       função própria: (file, editor, onProgress(0..1)) → Promise<{url, thumb?}> (substitui o POST)
 *   uploadHeaders    {}         cabeçalhos extras do POST (ex.: token CSRF do CMS)
 *   uploadFieldName  'file'
 *   imageTypes       ['jpg','jpeg','png','gif','webp']
 *   imageMaxSize     10 MB (depois da redução)
 *   imageMaxWidth    1920 px (0 = não reduz)
 *   imageQuality     0.85 (JPEG/WebP)
 * Se a opção imageBrowser (uploader do CMS) existir, ela continua tendo prioridade nos botões "Procurar".
 *
 *   DText.upload.dialog(editor, {multiple}) → Promise<[{url, thumb, alt}]>
 *   DText.upload.send(editor, file, onProgress) → Promise<{url, thumb, width, height}>
 *   DText.upload.insertFiles(editor, files, range)
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		imageUploadUrl: '',
		imageUpload: null,
		uploadHeaders: {},
		uploadFieldName: 'file',
		imageTypes: ['jpg', 'jpeg', 'png', 'gif', 'webp'],
		imageMaxSize: 10 * 1024 * 1024,
		imageMaxWidth: 1920,
		imageQuality: 0.85
	});

	function canUpload(editor) {
		return !!(editor.o.imageUploadUrl || typeof editor.o.imageUpload === 'function');
	}

	function extOf(name) {
		var m = /\.([a-z0-9]+)$/i.exec(String(name || ''));
		return m ? m[1].toLowerCase() : '';
	}

	function sizeText(n) {
		return DText.files ? DText.files.formatSize(n) : Math.round(n / 1024) + ' KB';
	}

	/** Valida tipo; devolve mensagem de erro ou '' */
	function check(editor, file) {
		var ext = extOf(file.name) || (file.type.split('/')[1] || '').replace('jpeg', 'jpg');
		var types = (editor.o.imageTypes || []).map(function (t) {
			return String(t).toLowerCase();
		});
		if (!/^image\//.test(file.type) || (ext && types.indexOf(ext) === -1 && !(ext === 'jpg' && types.indexOf('jpeg') !== -1))) {
			return editor.i18n('Unsupported file type. Allowed: %s', types.join(', '));
		}
		return '';
	}

	/** Reduz fotos grandes no navegador (canvas). GIF e imagens pequenas passam direto. */
	function prepare(editor, file) {
		var max = editor.o.imageMaxWidth;
		if (!max || /gif|svg/i.test(file.type) || !editor.win.createImageBitmap) {
			return Promise.resolve(file);
		}
		return editor.win.createImageBitmap(file).then(function (bmp) {
			if (bmp.width <= max) {
				bmp.close && bmp.close();
				return file;
			}
			var w = max;
			var h = Math.round(bmp.height * max / bmp.width);
			var canvas = editor.doc.createElement('canvas');
			canvas.width = w;
			canvas.height = h;
			canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
			bmp.close && bmp.close();
			var type = /png/i.test(file.type) ? 'image/png' : (/webp/i.test(file.type) ? 'image/webp' : 'image/jpeg');
			return new Promise(function (resolve) {
				canvas.toBlob(function (blob) {
					if (!blob || blob.size >= file.size) {
						resolve(file);
						return;
					}
					var name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/png' ? '.png' : type === 'image/webp' ? '.webp' : '.jpg');
					try {
						resolve(new File([blob], name, { type: type }));
					} catch (e) {
						blob.name = name;
						resolve(blob);
					}
				}, type, editor.o.imageQuality || 0.85);
			});
		}).catch(function () {
			return file;
		});
	}

	/** Envia um arquivo (já validado). onProgress(0..1) */
	function send(editor, file, onProgress) {
		onProgress = onProgress || function () {};
		return prepare(editor, file).then(function (f) {
			if (editor.o.imageMaxSize && f.size > editor.o.imageMaxSize) {
				throw new Error(editor.i18n('File too large (%s). Maximum: %s', sizeText(f.size), sizeText(editor.o.imageMaxSize)));
			}
			if (typeof editor.o.imageUpload === 'function') {
				return Promise.resolve(editor.o.imageUpload(f, editor, onProgress));
			}
			return new Promise(function (resolve, reject) {
				var xhr = new editor.win.XMLHttpRequest();
				xhr.open('POST', editor.o.imageUploadUrl);
				var headers = editor.o.uploadHeaders || {};
				Object.keys(headers).forEach(function (k) {
					xhr.setRequestHeader(k, headers[k]);
				});
				xhr.upload.onprogress = function (e) {
					if (e.lengthComputable) {
						onProgress(e.loaded / e.total);
					}
				};
				xhr.onload = function () {
					var data = null;
					try {
						data = JSON.parse(xhr.responseText);
					} catch (e) {
						// resposta não é JSON
					}
					if (xhr.status >= 200 && xhr.status < 300 && data && data.url) {
						resolve(data);
					} else {
						reject(new Error(data && data.error ? data.error : editor.i18n('Upload failed: HTTP %d', xhr.status)));
					}
				};
				xhr.onerror = function () {
					reject(new Error(editor.i18n('Upload failed: network error')));
				};
				var fd = new editor.win.FormData();
				fd.append(editor.o.uploadFieldName || 'file', f, f.name || 'imagem');
				xhr.send(fd);
			});
		}).then(function (res) {
			if (!res || !res.url) {
				throw new Error(editor.i18n('Upload failed'));
			}
			onProgress(1);
			return res;
		});
	}

	/* ------------------------------------------------------------------ */
	/* Diálogo do uploader                                                 */
	/* ------------------------------------------------------------------ */

	function dialog(editor, opts) {
		opts = opts || {};
		var doc = editor.doc;
		var multiple = !!opts.multiple;
		var items = []; // {file, el, bar, status, alt, result, error, busy, url}

		return new Promise(function (resolve) {
			var done = false;
			var finish = function (list) {
				if (!done) {
					done = true;
					items.forEach(function (it) {
						if (it.preview) {
							URL.revokeObjectURL(it.preview);
						}
					});
					resolve(list);
				}
			};
			var box = dom.create('div', { class: 'dt-uploader' }, null, doc);
			var input = dom.create('input', { type: 'file', accept: (editor.o.imageTypes || []).map(function (t) {
				return '.' + t;
			}).join(',') + ',image/*', class: 'dt-hidden' }, null, doc);
			if (multiple) {
				input.multiple = true;
			}
			var zone = dom.create('div', { class: 'dt-uploader-zone', tabindex: '0', role: 'button' }, [
				DText.icons.element('upload', doc),
				dom.create('div', { class: 'dt-uploader-zone-title' }, editor.i18n(multiple ? 'Drag the photos here or click to choose' : 'Drag the photo here or click to choose'), doc),
				dom.create('div', { class: 'dt-uploader-zone-hint' }, (editor.o.imageTypes || []).join(', ').toUpperCase() + ' · ' +
					editor.i18n('up to %s', sizeText(editor.o.imageMaxSize)) + (editor.o.imageMaxWidth ? ' · ' + editor.i18n('large photos are reduced to %d px', editor.o.imageMaxWidth) : ''), doc)
			], doc);
			var grid = dom.create('div', { class: 'dt-uploader-grid' }, null, doc);
			box.appendChild(input);
			box.appendChild(zone);
			box.appendChild(grid);

			var okBtn = null;
			var refresh = function () {
				var ready = items.filter(function (it) {
					return it.result;
				});
				var busy = items.some(function (it) {
					return it.busy;
				});
				if (okBtn) {
					okBtn.disabled = !ready.length || busy;
					okBtn.textContent = editor.i18n('Insert') + (multiple && ready.length ? ' (' + ready.length + ')' : '');
				}
				box.classList.toggle('dt-uploader-has-items', items.length > 0);
			};

			var add = function (files) {
				Array.prototype.forEach.call(files, function (file) {
					if (!multiple) {
						items.slice().forEach(remove);
					}
					var it = { file: file, busy: true };
					var err = check(editor, file);
					it.preview = URL.createObjectURL(file);
					var img = dom.create('img', { src: it.preview, alt: '' }, null, doc);
					it.bar = dom.create('div', { class: 'dt-uploader-bar' }, dom.create('span', null, null, doc), doc);
					it.status = dom.create('div', { class: 'dt-uploader-status' }, editor.i18n('Sending…'), doc);
					it.alt = dom.create('input', { type: 'text', class: 'dt-input dt-uploader-alt', placeholder: editor.i18n('Description (alt)'),
						value: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') }, null, doc);
					var del = dom.create('button', { type: 'button', class: 'dt-uploader-remove', title: editor.i18n('Remove'), 'aria-label': editor.i18n('Remove') },
						DText.icons.element('close', doc), doc);
					del.addEventListener('click', function () {
						remove(it);
					});
					it.el = dom.create('div', { class: 'dt-uploader-item' }, [
						dom.create('div', { class: 'dt-uploader-thumb' }, [img, it.bar, del], doc), it.status, it.alt
					], doc);
					grid.appendChild(it.el);
					items.push(it);
					if (err) {
						fail(it, err);
						return;
					}
					send(editor, file, function (p) {
						it.bar.firstChild.style.width = Math.round(p * 100) + '%';
						it.status.textContent = editor.i18n('Sending… %d%', Math.round(p * 100));
					}).then(function (res) {
						it.busy = false;
						it.result = res;
						it.el.classList.add('dt-uploader-done');
						it.status.textContent = '✓ ' + editor.i18n('Sent');
						refresh();
					}, function (e) {
						fail(it, e && e.message ? e.message : String(e));
					});
				});
				refresh();
			};
			var fail = function (it, msg) {
				it.busy = false;
				it.error = msg;
				it.el.classList.add('dt-uploader-error');
				it.status.textContent = msg;
				it.status.title = msg;
				refresh();
			};
			var remove = function (it) {
				var i = items.indexOf(it);
				if (i !== -1) {
					items.splice(i, 1);
				}
				dom.remove(it.el);
				if (it.preview) {
					URL.revokeObjectURL(it.preview);
					it.preview = null;
				}
				refresh();
			};

			zone.addEventListener('click', function () {
				input.click();
			});
			zone.addEventListener('keydown', function (e) {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					input.click();
				}
			});
			input.addEventListener('change', function () {
				add(input.files);
				input.value = '';
			});
			['dragenter', 'dragover'].forEach(function (ev) {
				box.addEventListener(ev, function (e) {
					e.preventDefault();
					zone.classList.add('dt-uploader-over');
				});
			});
			['dragleave', 'drop'].forEach(function (ev) {
				box.addEventListener(ev, function (e) {
					e.preventDefault();
					if (ev === 'drop' || !box.contains(e.relatedTarget)) {
						zone.classList.remove('dt-uploader-over');
					}
					if (ev === 'drop' && e.dataTransfer && e.dataTransfer.files.length) {
						add(e.dataTransfer.files);
					}
				});
			});
			// colar um print de tela dentro do uploader
			box.addEventListener('paste', function (e) {
				var files = e.clipboardData && e.clipboardData.files;
				if (files && files.length) {
					e.preventDefault();
					add(files);
				}
			});

			var d = editor.dialog({
				title: opts.title || (multiple ? 'Send photos' : 'Send image'),
				content: box,
				width: 640,
				className: 'dt-uploader-dialog',
				buttons: [
					{ text: 'Cancel', value: false },
					{ text: 'Insert', variant: 'primary', action: function () {
						finish(items.filter(function (it) {
							return it.result;
						}).map(function (it) {
							return { url: it.result.url, thumb: it.result.thumb || it.result.url, alt: it.alt.value.trim(), width: it.result.width, height: it.result.height };
						}));
					} }
				],
				onClose: function () {
					finish([]);
				}
			});
			okBtn = d.buttons && d.buttons[1] && d.buttons[1].el;
			refresh();
			setTimeout(function () {
				zone.focus();
			}, 30);
			if (opts.files && opts.files.length) {
				add(opts.files);
			}
		});
	}

	/* ------------------------------------------------------------------ */
	/* Arrastar/colar fotos direto no texto                                */
	/* ------------------------------------------------------------------ */

	function insertFiles(editor, files, range) {
		var doc = editor.doc;
		var H = DText.helpers;
		var list = Array.prototype.filter.call(files || [], function (f) {
			return /^image\//.test(f.type);
		});
		if (!list.length) {
			return;
		}
		if (range) {
			editor.s.select(range);
		}
		list.forEach(function (file) {
			var err = check(editor, file);
			if (err) {
				editor.message && editor.message.error(err, 5000);
				return;
			}
			var preview = URL.createObjectURL(file);
			// figura provisória: data-dt-temp não vai para o HTML salvo
			var fig = dom.create('figure', { class: 'dt-image dt-uploading', 'data-dt-temp': '1', contenteditable: 'false', style: 'margin:0 0 1em' }, [
				dom.create('img', { src: preview, alt: '', style: 'max-width:100%;height:auto;opacity:.55' }, null, doc),
				dom.create('div', { class: 'dt-uploader-bar' }, dom.create('span', null, null, doc), doc)
			], doc);
			H.insertBlock(editor, fig);
			send(editor, file, function (p) {
				fig.querySelector('.dt-uploader-bar span').style.width = Math.round(p * 100) + '%';
			}).then(function (res) {
				URL.revokeObjectURL(preview);
				if (!fig.isConnected) {
					return;
				}
				fig.removeAttribute('data-dt-temp');
				fig.removeAttribute('contenteditable');
				fig.classList.remove('dt-uploading');
				editor.execCommand('image', { url: res.url, alt: '', target: fig });
			}, function (e) {
				URL.revokeObjectURL(preview);
				dom.remove(fig);
				editor.message && editor.message.error((e && e.message) || editor.i18n('Upload failed'), 6000);
			});
		});
	}

	DText.upload = { canUpload: canUpload, send: send, dialog: dialog, insertFiles: insertFiles, prepare: prepare, check: check };
})(window.DText);
