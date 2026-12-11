/**
 * Plugin "history": desfazer / refazer (Ctrl+Z, Ctrl+Y ou Ctrl+Shift+Z).
 *
 *   editor.execCommand('undo');   editor.execCommand('redo');
 *   editor.history.canUndo() · canRedo() · clear() · snapshot()   // snapshot() grava o estado atual já
 *
 * Funciona por "fotos" do conteúdo (HTML da área + posição do cursor):
 *   - cada comando (negrito, inserir tabela…) vira um passo;
 *   - a digitação vira um passo a cada pausa (opção history.delay, ms);
 *   - editor.value = '…' (carregar outra notícia) zera o histórico.
 * Opção history: { maxDepth: 100, delay: 700 }.
 */
(function (DText) {
	'use strict';

	var u = DText.utils;

	DText.config.define({
		history: { maxDepth: 100, delay: 700 }
	});

	/** Caminho de índices da área até o nó */
	function pathOf(root, node) {
		var path = [];
		while (node && node !== root) {
			var p = node.parentNode;
			if (!p) {
				return null;
			}
			path.unshift(Array.prototype.indexOf.call(p.childNodes, node));
			node = p;
		}
		return node === root ? path : null;
	}

	function nodeAt(root, path) {
		var n = root;
		for (var i = 0; i < path.length; i++) {
			if (!n.childNodes[path[i]]) {
				return null;
			}
			n = n.childNodes[path[i]];
		}
		return n;
	}

	DText.plugins.add('history', function (editor) {
		var o = u.extend({}, DText.defaults.history, editor.o.history || {});
		var area = editor.area;
		var undoStack = [];
		var redoStack = [];
		var current = null;
		var restoring = false;

		var selection = function () {
			if (!editor.s.isInsideEditor()) {
				return null;
			}
			var r = editor.s.range;
			var sp = pathOf(area, r.startContainer);
			var ep = pathOf(area, r.endContainer);
			return sp && ep ? { sp: sp, so: r.startOffset, ep: ep, eo: r.endOffset } : null;
		};

		var take = function () {
			return { html: area.innerHTML, value: editor.value, sel: selection() };
		};

		var changed = function () {
			editor.events.fire('historyChange', api);
		};

		/** Grava o estado atual se mudou desde o último passo */
		var record = function () {
			if (restoring || editor.isDestroyed) {
				return false;
			}
			var snap = take();
			if (current && snap.value === current.value) {
				current.sel = snap.sel || current.sel; // só o cursor mudou
				return false;
			}
			if (current) {
				undoStack.push(current);
				if (undoStack.length > o.maxDepth) {
					undoStack.shift();
				}
			}
			current = snap;
			redoStack = [];
			changed();
			return true;
		};

		var pending = u.debounce(record, o.delay);

		var restore = function (snap) {
			restoring = true;
			editor.popup && editor.popup.close(true);
			area.innerHTML = snap.html;
			Array.prototype.forEach.call(area.querySelectorAll('.dt-selected'), function (n) {
				n.classList.remove('dt-selected');
			});
			if (snap.sel) {
				var sn = nodeAt(area, snap.sel.sp);
				var en = nodeAt(area, snap.sel.ep);
				if (sn && en) {
					try {
						var r = editor.doc.createRange();
						r.setStart(sn, Math.min(snap.sel.so, sn.nodeType === 3 ? sn.length : sn.childNodes.length));
						r.setEnd(en, Math.min(snap.sel.eo, en.nodeType === 3 ? en.length : en.childNodes.length));
						area.focus({ preventScroll: true });
						editor.s.select(r);
					} catch (e) {
						// posição antiga inválida: só foca
					}
				}
			}
			current = { html: snap.html, value: editor.value, sel: snap.sel };
			// as mutações acima chegam ao observer depois; libera em seguida
			setTimeout(function () {
				restoring = false;
			}, 0);
			editor.synchronize();
			changed();
		};

		var flush = function () {
			pending.cancel ? pending.cancel() : null;
			record();
		};

		var api = editor.history = {
			undo: function () {
				flush();
				if (!undoStack.length) {
					return false;
				}
				redoStack.push(current);
				restore(undoStack.pop());
				return true;
			},
			redo: function () {
				flush();
				if (!redoStack.length) {
					return false;
				}
				undoStack.push(current);
				restore(redoStack.pop());
				return true;
			},
			canUndo: function () {
				return undoStack.length > 0 || (!!current && !restoring && editor.value !== current.value);
			},
			canRedo: function () {
				return redoStack.length > 0;
			},
			clear: function () {
				undoStack = [];
				redoStack = [];
				current = take();
				changed();
			},
			snapshot: flush
		};

		editor.registerCommand('undo', {
			exec: function () {
				return api.undo();
			}
		});
		editor.registerCommand('redo', {
			exec: function () {
				return api.redo();
			}
		});

		// mudanças no conteúdo (digitação, colar, arrastar…): um passo por pausa
		var observer = new editor.win.MutationObserver(function () {
			if (!restoring) {
				pending();
			}
		});
		observer.observe(area, { childList: true, subtree: true, characterData: true, attributes: true });

		// comandos: o que vinha sendo digitado vira um passo; o comando vira outro
		editor.events.on('beforeCommand.dthistory', function (name) {
			if (name !== 'undo' && name !== 'redo') {
				flush();
			}
		});
		editor.events.on('afterCommand.dthistory', function (name) {
			if (name !== 'undo' && name !== 'redo') {
				// diálogos inserem depois; o observer cuida disso
				flush();
			}
		});
		editor.events.on('afterSetValue.dthistory', function () {
			if (!restoring && !editor._keepHistory) {
				api.clear();
			}
		});
		editor.events.on('blur.dthistory', flush);

		editor.events.on('keydown.dthistory', function (e) {
			if (!(e.ctrlKey || e.metaKey) || e.altKey) {
				return;
			}
			var k = String(e.key).toLowerCase();
			if (k === 'z' && !e.shiftKey) {
				editor.execCommand('undo');
				return false;
			}
			if (k === 'y' || (k === 'z' && e.shiftKey)) {
				editor.execCommand('redo');
				return false;
			}
		});
		// desfazer pelo menu do navegador
		editor.events.on('beforeinput.dthistory', function (e) {
			if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
				editor.execCommand(e.inputType === 'historyUndo' ? 'undo' : 'redo');
				return false;
			}
		});

		current = take();

		return function () {
			observer.disconnect();
			editor.events.off('.dthistory');
			delete editor.history;
		};
	});

	DText.config.control('undo', {
		command: 'undo', icon: 'undo', tooltip: 'Undo (Ctrl+Z)',
		isActive: function () {
			return false;
		},
		isDisabled: function (editor) {
			return !editor.history || !editor.history.canUndo();
		}
	});
	DText.config.control('redo', {
		command: 'redo', icon: 'redo', tooltip: 'Redo (Ctrl+Y)',
		isActive: function () {
			return false;
		},
		isDisabled: function (editor) {
			return !editor.history || !editor.history.canRedo();
		}
	});
})(window.DText);
