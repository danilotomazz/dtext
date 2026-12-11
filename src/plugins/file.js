/**
 * Plugin "file": anexar arquivos para download (por enquanto ZIP e PDF) com nome e descrição.
 *
 *   editor.execCommand('file');                      // diálogo: Nome, Descrição, Arquivo
 *   editor.execCommand('file', { url, name, description, ext: 'pdf', size: 123456 });
 *   editor.execCommand('file', { target: el });      // edita (troca nome/descrição ou o arquivo)
 *
 * Upload — o CMS escolhe uma das formas:
 *   fileUpload: function (file, editor) { return Promise de { url: '/arquivos/edital.pdf' } }   // uploader próprio
 *   fileUploadUrl: '/cms/upload-arquivo.php'   // POST multipart (campo "file"); resposta JSON { "url": "…" } ou { "error": "…" }
 * Opções: fileTypes (padrão ['pdf', 'zip']), fileMaxSize (bytes, padrão 50 MB).
 *
 * HTML (cartão de download com estilos inline, aparece igual no site sem o CSS do DText):
 *   <div class="dt-file" data-ext="pdf" data-size="123456" style="…">
 *     <span class="dt-file-icon" style="…">PDF</span>
 *     <span class="dt-file-info" style="…">
 *       <a class="dt-file-name" href="…" target="_blank" rel="noopener">Nome</a>
 *       <span class="dt-file-desc" style="…">Descrição</span>
 *       <span class="dt-file-meta" style="…">PDF · 1,2 MB</span>
 *     </span>
 *     <a class="dt-file-download" href="…" target="_blank" rel="noopener" download style="…">Baixar</a>
 *   </div>
 * No editor é um bloco único (contenteditable="false", retirado do editor.value); clique → Editar/Remover.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;
	var H = DText.helpers;

	DText.config.define({
		fileUpload: null,
		fileUploadUrl: '',
		fileTypes: ['pdf', 'zip'],
		fileMaxSize: 50 * 1024 * 1024
	});

	var TYPES = {
		pdf: { label: 'PDF', color: '#dc2626', mime: ['application/pdf'] },
		zip: { label: 'ZIP', color: '#7c3aed', mime: ['application/zip', 'application/x-zip-compressed', 'application/x-zip', 'multipart/x-zip', 'application/octet-stream', ''] }
	};

	var BOX_STYLE = 'display:flex;align-items:center;gap:14px;margin:0 0 1em;padding:12px 14px;border:1px solid #d0d7de;border-radius:8px;background:#fff;';
	var INFO_STYLE = 'flex:1 1 auto;min-width:0;line-height:1.4;';
	var NAME_STYLE = 'font-weight:bold;text-decoration:none;color:#1d4ed8;word-break:break-word;';
	var DESC_STYLE = 'display:block;margin-top:2px;color:#424a53;font-size:0.92em;';
	var META_STYLE = 'display:block;margin-top:2px;color:#8c959f;font-size:0.8em;';
	var BTN_STYLE = 'flex:none;display:inline-block;padding:7px 14px;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:bold;font-size:0.9em;text-decoration:none;';

	function iconStyle(color) {
		return 'flex:none;display:inline-block;width:44px;height:52px;border-radius:6px;background:' + color +
			';color:#fff;font:bold 12px/52px Arial,sans-serif;text-align:center;letter-spacing:0.5px;';
	}

	function extOf(name) {
		var m = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(String(name || ''));
		return m ? m[1].toLowerCase() : '';
	}

	/** 1234567 → "1,2 MB" */
	function formatSize(bytes) {
		bytes = +bytes;
		if (!(bytes > 0)) {
			return '';
		}
		var units = ['B', 'KB', 'MB', 'GB'];
		var i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
		var v = bytes / Math.pow(1024, i);
		return (i === 0 ? String(bytes) : v.toFixed(v < 10 ? 1 : 0).replace('.', ',')) + ' ' + units[i];
	}

	function isFileBox(n) {
		return dom.isElement(n) && n.classList.contains('dt-file');
	}

	function read(el) {
		var a = el.querySelector('.dt-file-name');
		var d = el.querySelector('.dt-file-desc');
		return {
			url: a ? a.getAttribute('href') || '' : '',
			name: a ? a.textContent : '',
			description: d ? d.textContent : '',
			ext: el.getAttribute('data-ext') || extOf(a && a.getAttribute('href')),
			size: +el.getAttribute('data-size') || 0
		};
	}

	/** Envia o arquivo pelo fileUpload do CMS ou para fileUploadUrl */
	function upload(editor, file) {
		var o = editor.o;
		if (typeof o.fileUpload === 'function') {
			return Promise.resolve(o.fileUpload(file, editor)).then(function (r) {
				return typeof r === 'string' ? { url: r } : r;
			});
		}
		if (o.fileUploadUrl) {
			var fd = new editor.win.FormData();
			fd.append('file', file, file.name);
			return editor.win.fetch(o.fileUploadUrl, { method: 'POST', body: fd, credentials: 'same-origin' }).then(function (res) {
				return res.json().catch(function () {
					return { error: 'HTTP ' + res.status };
				}).then(function (json) {
					if (!res.ok && !json.error) {
						json.error = 'HTTP ' + res.status;
					}
					return json;
				});
			});
		}
		return Promise.reject(new Error(editor.i18n('File upload is not configured (fileUpload or fileUploadUrl option)')));
	}

	DText.plugins.add('file', function (editor) {
		var doc = editor.doc;
		var i18n = function (s) {
			return editor.i18n(s);
		};

		var build = function (data, el) {
			var ext = (data.ext || extOf(data.url) || 'file').toLowerCase();
			var t = TYPES[ext] || { label: ext.toUpperCase().slice(0, 4), color: '#57606a' };
			el = el || doc.createElement('div');
			el.innerHTML = '';
			el.className = 'dt-file';
			el.setAttribute('data-ext', ext);
			if (data.size) {
				el.setAttribute('data-size', String(data.size));
			} else {
				el.removeAttribute('data-size');
			}
			el.setAttribute('style', BOX_STYLE);
			el.setAttribute('contenteditable', 'false');
			el.appendChild(dom.create('span', { class: 'dt-file-icon', style: iconStyle(t.color) }, t.label, doc));
			var info = dom.create('span', { class: 'dt-file-info', style: INFO_STYLE }, null, doc);
			info.appendChild(dom.create('a', { class: 'dt-file-name', href: data.url, target: '_blank', rel: 'noopener', style: NAME_STYLE }, data.name || i18n('File'), doc));
			if (data.description) {
				info.appendChild(dom.create('span', { class: 'dt-file-desc', style: DESC_STYLE }, data.description, doc));
			}
			var meta = [t.label, formatSize(data.size)].filter(Boolean).join(' · ');
			info.appendChild(dom.create('span', { class: 'dt-file-meta', style: META_STYLE }, meta, doc));
			el.appendChild(info);
			el.appendChild(dom.create('a', { class: 'dt-file-download', href: data.url, target: '_blank', rel: 'noopener', download: '', style: BTN_STYLE }, i18n('Download'), doc));
			return el;
		};

		/** Valida extensão, tipo e tamanho; devolve a mensagem de erro ou '' */
		var validate = function (file) {
			var allowed = (editor.o.fileTypes || []).map(function (x) {
				return String(x).toLowerCase();
			});
			var ext = extOf(file.name);
			if (allowed.indexOf(ext) === -1) {
				return DText.utils.format(i18n('Only these file types are allowed: %s'), allowed.join(', ').toUpperCase());
			}
			var t = TYPES[ext];
			if (t && t.mime && file.type && t.mime.indexOf(file.type) === -1) {
				return i18n('The file content does not match its extension');
			}
			if (editor.o.fileMaxSize && file.size > editor.o.fileMaxSize) {
				return DText.utils.format(i18n('File too large (maximum %s)'), formatSize(editor.o.fileMaxSize));
			}
			return '';
		};

		var dialog = function (target) {
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var data = target ? read(target) : { url: '', name: '', description: '', ext: '', size: 0 };
			var chosen = null;
			var f = DText.ui.form;
			var allowed = (editor.o.fileTypes || []);

			var name = f.input(editor, { name: 'name', label: 'Name', value: data.name, placeholder: 'Ex.: Edital 2027' });
			var desc = f.textarea(editor, { name: 'description', label: 'Description', value: data.description, rows: 3, placeholder: 'Optional' });

			var input = dom.create('input', {
				type: 'file', class: 'dt-file-input',
				accept: allowed.map(function (x) {
					return '.' + x;
				}).join(',') + ',' + allowed.map(function (x) {
					return TYPES[x] ? TYPES[x].mime[0] : '';
				}).filter(Boolean).join(',')
			}, null, doc);
			var pick = dom.create('button', { type: 'button', class: 'dt-button' },
				[DText.icons.element('file', doc), dom.create('span', null, i18n(target ? 'Replace file' : 'Choose file'), doc)], doc);
			var info = dom.create('div', { class: 'dt-file-chosen' }, null, doc);
			var error = dom.create('div', { class: 'dt-file-error', role: 'alert' }, null, doc);
			var showInfo = function () {
				info.innerHTML = '';
				if (chosen) {
					info.appendChild(doc.createTextNode(chosen.name + ' · ' + formatSize(chosen.size)));
				} else if (data.url) {
					info.appendChild(doc.createTextNode(i18n('Current file') + ': ' + data.url.split('/').pop()));
				} else {
					info.appendChild(dom.create('span', { class: 'dt-muted' }, DText.utils.format(i18n('No file chosen (%s)'), allowed.join(', ').toUpperCase()), doc));
				}
			};
			var setError = function (msg) {
				error.textContent = msg || '';
				error.style.display = msg ? '' : 'none';
			};
			pick.addEventListener('click', function () {
				input.click();
			});
			input.addEventListener('change', function () {
				var file = input.files && input.files[0];
				input.value = '';
				if (!file) {
					return;
				}
				var msg = validate(file);
				if (msg) {
					setError(msg);
					return;
				}
				setError('');
				chosen = file;
				if (!name.getValue().trim()) {
					name.setValue(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
				}
				showInfo();
			});
			// arrastar o arquivo para o diálogo
			var drop = dom.create('div', { class: 'dt-file-drop' }, [pick, info, input], doc);
			drop.addEventListener('dragover', function (e) {
				e.preventDefault();
				drop.classList.add('dt-over');
			});
			drop.addEventListener('dragleave', function () {
				drop.classList.remove('dt-over');
			});
			drop.addEventListener('drop', function (e) {
				e.preventDefault();
				drop.classList.remove('dt-over');
				var file = e.dataTransfer && e.dataTransfer.files[0];
				if (file) {
					var msg = validate(file);
					setError(msg);
					if (!msg) {
						chosen = file;
						if (!name.getValue().trim()) {
							name.setValue(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
						}
						showInfo();
					}
				}
			});
			var fileField = dom.create('div', { class: 'dt-field' }, [dom.create('label', { class: 'dt-label' }, i18n('File'), doc), drop,
				dom.create('div', { class: 'dt-hint' }, DText.utils.format(i18n('Allowed: %s · maximum %s'), allowed.join(', ').toUpperCase(), formatSize(editor.o.fileMaxSize)), doc)], doc);
			showInfo();
			setError('');

			var form = f.form(editor, [name, desc, fileField, error]);
			var d;
			var busy = false;
			var submit = function () {
				if (busy) {
					return false;
				}
				var vals = { name: name.getValue().trim(), description: desc.getValue().trim() };
				if (!vals.name) {
					name.input.classList.add('dt-invalid');
					name.input.focus();
					return false;
				}
				if (!chosen && !data.url) {
					setError(i18n('Choose a file'));
					return false;
				}
				var finish = function (url, size, ext) {
					d.close('ok');
					editor.execCommand('file', { url: url, name: vals.name, description: vals.description, size: size, ext: ext, target: target || null, _range: range });
				};
				if (!chosen) {
					finish(data.url, data.size, data.ext);
					return false;
				}
				busy = true;
				var okBtn = d.buttons[d.buttons.length - 1].el;
				okBtn.disabled = true;
				okBtn.textContent = i18n('Uploading…');
				setError('');
				upload(editor, chosen).then(function (res) {
					if (!res || res.error || !res.url) {
						throw new Error(res && res.error ? res.error : i18n('The server did not return the file address'));
					}
					finish(res.url, res.size || chosen.size, extOf(chosen.name));
				}).catch(function (err) {
					busy = false;
					okBtn.disabled = false;
					okBtn.textContent = i18n(target ? 'Save' : 'Insert');
					setError(i18n('Upload failed') + ': ' + (err && err.message ? err.message : err));
				});
				return false;
			};

			d = editor.dialog({
				title: target ? 'Edit file' : 'Insert file',
				content: form.el,
				width: 480,
				className: 'dt-file-dialog',
				buttons: [
					{ text: 'Cancel', value: null },
					{ text: target ? 'Save' : 'Insert', value: 'ok', variant: 'primary', action: submit }
				]
			});
			return d;
		};

		editor.registerCommand('file', {
			exec: function (cmd, value) {
				if (value && value.url) {
					if (value.target) {
						return build(value, value.target);
					}
					return H.insertBlock(editor, build(value), value._range);
				}
				return dialog(value && value.target);
			},
			isActive: function () {
				return false;
			}
		});

		var closestBox = function (n) {
			return n ? dom.closest(n, isFileBox, editor.area) : null;
		};

		var openPopup = function (el) {
			var bar = dom.create('div', { class: 'dt-media-popup' }, null, doc);
			var edit = dom.create('button', { type: 'button', class: 'dt-button' },
				[DText.icons.element('file', doc), dom.create('span', null, i18n('Edit file'), doc)], doc);
			edit.addEventListener('click', function () {
				editor.popup.close(true);
				dialog(el);
			});
			var rm = dom.create('button', { type: 'button', class: 'dt-button dt-button-danger' },
				[DText.icons.element('close', doc), dom.create('span', null, i18n('Remove file'), doc)], doc);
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

		editor.events.on('click.dtfile', function (e) {
			var el = closestBox(e.target);
			if (el && !editor.isReadOnly) {
				e.preventDefault(); // links não abrem no editor
				openPopup(el);
				return false;
			}
		});
		editor.events.on('dblclick.dtfile', function (e) {
			var el = closestBox(e.target);
			if (el && !editor.isReadOnly) {
				editor.popup.close(true);
				dialog(el);
				return false;
			}
		});

		var prepare = function () {
			Array.prototype.forEach.call(editor.area.querySelectorAll('.dt-file'), function (el) {
				build(read(el), el);
			});
		};
		editor.events.on('afterSetValue.dtfile', prepare);
		editor.events.on('beforeGetValue.dtfile', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('.dt-file'), function (el) {
				el.removeAttribute('contenteditable');
			});
		});
		prepare();

		return function () {
			editor.events.off('.dtfile');
		};
	});

	DText.files = { formatSize: formatSize, extOf: extOf };

	DText.config.control('file', { command: 'file', icon: 'file', tooltip: 'Insert file (PDF, ZIP)' });
})(window.DText);
