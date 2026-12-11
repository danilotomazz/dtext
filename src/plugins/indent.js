/**
 * Plugin "indent": recuo dos blocos.
 *
 *   editor.execCommand('indent');    // em listas: o item desce um nível; fora delas: margin-left + indentStep
 *   editor.execCommand('outdent');   // em listas: sobe um nível (no 1º nível vira parágrafo)
 *
 * Opção: indentStep (px, padrão 40).
 */
(function (DText) {
	'use strict';

	var L = function () {
		return DText.lists;
	};

	DText.config.define({
		indentStep: 40
	});

	/** <li> selecionados (do mais externo; ignora os que estão dentro de outro selecionado) */
	function selectedItems(editor) {
		var items = [];
		editor.s.getSelectedBlocks(false).forEach(function (b) {
			var li = L().closestItem(editor, b);
			if (li && items.indexOf(li) === -1) {
				items.push(li);
			}
		});
		return items;
	}

	function marginOf(b) {
		return parseFloat(b.style.marginLeft) || 0;
	}

	DText.plugins.add('indent', {
		requires: ['list'],
		init: function (editor) {
			var step = editor.o.indentStep || 40;

			var blocksOutsideLists = function () {
				return editor.s.getSelectedBlocks(true).filter(function (b) {
					return b !== editor.area && !L().closestItem(editor, b);
				});
			};

			editor.registerCommand('indent', {
				exec: function () {
					editor.s.preserve(function () {
						var items = selectedItems(editor);
						if (items.length) {
							items.forEach(function (li) {
								L().sink(li);
							});
							return;
						}
						blocksOutsideLists().forEach(function (b) {
							b.style.marginLeft = (marginOf(b) + step) + 'px';
						});
					});
				}
			});

			editor.registerCommand('outdent', {
				exec: function () {
					editor.s.preserve(function () {
						var items = selectedItems(editor);
						if (items.length) {
							items.slice().reverse().forEach(function (li) {
								L().lift(editor, li);
							});
							return;
						}
						blocksOutsideLists().forEach(function (b) {
							var m = marginOf(b) - step;
							b.style.marginLeft = m > 0 ? m + 'px' : '';
							DText.Style.cleanAttrs(b);
						});
					});
				}
			});
		}
	});

	DText.config.control('outdent', {
		isDisabled: function (editor) {
			if (!editor.s.isInsideEditor()) {
				return false;
			}
			var b = editor.s.currentBlock();
			return !(b && (DText.lists.closestItem(editor, b) || marginOf(b) > 0));
		}
	});

})(window.DText);
