/**
 * Plugin "symbols": diálogo de caracteres especiais com busca.
 *
 *   editor.execCommand('symbols');          // abre o diálogo
 *   editor.execCommand('symbols', '©');     // insere direto
 *
 * Opção: symbols — lista de [caractere, 'palavras de busca'] (a busca também aceita o próprio caractere e o código U+XXXX).
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		symbols: [
			['“', 'aspas abre citação quote left double'], ['”', 'aspas fecha citação quote right double'], ['‘', 'aspas simples abre quote single left'],
			['’', 'aspas simples fecha apostrofo quote single right'], ['«', 'aspas angulares guillemet left'], ['»', 'aspas angulares guillemet right'],
			['–', 'travessão meia risca en dash'], ['—', 'travessão em dash'], ['…', 'reticências ellipsis'], ['•', 'marcador bullet'],
			['·', 'ponto médio middle dot'], ['§', 'parágrafo seção section'], ['¶', 'pilcrow parágrafo paragraph'], ['†', 'adaga dagger'],
			['‡', 'adaga dupla double dagger'], ['©', 'copyright direitos autorais'], ['®', 'registrado registered'], ['™', 'marca trademark'],
			['°', 'grau degree'], ['º', 'ordinal masculino numero'], ['ª', 'ordinal feminino'], ['¹', 'sobrescrito um superscript one'],
			['²', 'ao quadrado sobrescrito dois superscript two'], ['³', 'ao cubo sobrescrito três superscript three'], ['½', 'meio metade half'],
			['¼', 'um quarto quarter'], ['¾', 'três quartos three quarters'], ['‰', 'por mil per mille'], ['%', 'por cento percent'],
			['€', 'euro moeda currency'], ['£', 'libra pound moeda currency'], ['¥', 'iene yen moeda currency'], ['¢', 'centavo cent'],
			['$', 'dólar real cifrão dollar'], ['₿', 'bitcoin moeda'], ['¤', 'moeda currency'], ['±', 'mais ou menos plus minus'],
			['×', 'vezes multiplicação multiply times'], ['÷', 'divisão divide'], ['≈', 'aproximadamente almost equal'], ['≠', 'diferente not equal'],
			['≤', 'menor ou igual less equal'], ['≥', 'maior ou igual greater equal'], ['∞', 'infinito infinity'], ['√', 'raiz quadrada square root'],
			['∑', 'somatório soma sum sigma'], ['∏', 'produtório product'], ['∫', 'integral'], ['∂', 'derivada parcial partial'], ['∆', 'delta incremento'],
			['π', 'pi'], ['µ', 'micro mu'], ['Ω', 'ohm omega'], ['α', 'alfa alpha'], ['β', 'beta'], ['γ', 'gama gamma'], ['λ', 'lambda'],
			['θ', 'teta theta'], ['σ', 'sigma'], ['φ', 'fi phi'], ['∈', 'pertence element'], ['∉', 'não pertence not element'], ['∩', 'interseção intersection'],
			['∪', 'união union'], ['⊂', 'subconjunto subset'], ['∀', 'para todo for all'], ['∃', 'existe exists'], ['¬', 'negação not'],
			['←', 'seta esquerda arrow left'], ['→', 'seta direita arrow right'], ['↑', 'seta cima arrow up'], ['↓', 'seta baixo arrow down'],
			['↔', 'seta dupla arrow both'], ['⇐', 'seta dupla esquerda implies'], ['⇒', 'seta dupla direita implica implies'], ['⇔', 'equivalente iff'],
			['↵', 'enter retorno return'], ['✓', 'check visto ok'], ['✔', 'check visto ok negrito'], ['✗', 'xis errado cross'], ['✘', 'xis errado cross'],
			['★', 'estrela cheia star'], ['☆', 'estrela vazia star'], ['♥', 'coração heart'], ['♦', 'ouros diamond'], ['♣', 'paus club'], ['♠', 'espadas spade'],
			['☐', 'caixa vazia checkbox ballot'], ['☑', 'caixa marcada checkbox ballot'], ['☎', 'telefone phone'], ['✉', 'envelope email carta'],
			['☀', 'sol sun'], ['☁', 'nuvem cloud'], ['☂', 'guarda-chuva umbrella chuva'], ['❄', 'floco neve snow'], ['⚠', 'atenção aviso warning'],
			['♪', 'nota musical music'], ['♫', 'notas musicais music'], ['¿', 'interrogação invertida question inverted'], ['¡', 'exclamação invertida'],
			['À', 'a crase grave'], ['Á', 'a agudo acute'], ['Â', 'a circunflexo'], ['Ã', 'a til tilde'], ['Ç', 'c cedilha cedilla'], ['É', 'e agudo acute'],
			['Ê', 'e circunflexo'], ['Í', 'i agudo acute'], ['Ó', 'o agudo acute'], ['Ô', 'o circunflexo'], ['Õ', 'o til tilde'], ['Ú', 'u agudo acute'],
			['Ü', 'u trema umlaut'], ['Ñ', 'n til eñe'], ['ß', 'eszett sharp s'], ['Æ', 'ae ligadura'], ['Ø', 'o cortado'], ['Å', 'a anel'],
			['ä', 'a trema umlaut'], ['ö', 'o trema umlaut'], ['ü', 'u trema umlaut'], ['ñ', 'n til eñe'], ['ç', 'c cedilha cedilla'], ['ø', 'o cortado'],
			[' ', 'espaço não separável nbsp non-breaking space'], ['‹', 'aspa angular simples'], ['›', 'aspa angular simples'], ['‚', 'aspa baixa low quote'],
			['„', 'aspas baixas low quote double'], ['′', 'linha primo minutos prime'], ['″', 'duas linhas segundos double prime']
		]
	});

	function code(ch) {
		var hex = ch.codePointAt(0).toString(16).toUpperCase();
		return 'U+' + ('0000' + hex).slice(-Math.max(4, hex.length));
	}

	function norm(s) {
		return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
	}

	DText.plugins.add('symbols', function (editor) {
		var insert = function (ch, range) {
			if (range && range.startContainer.isConnected && dom.contains(editor.area, range.startContainer)) {
				editor.s.select(range);
			} else {
				editor.s.focus();
			}
			// seleção que atravessa blocos: o insertNode da fase 1 deixaria o texto entre os blocos
			var r = editor.s.range;
			if (!r.collapsed && dom.closestBlock(r.startContainer, editor.area) !== dom.closestBlock(r.endContainer, editor.area)) {
				r.collapse(true);
				editor.s.select(r);
			}
			editor.s.insertText(ch);
			editor.synchronize();
		};

		var open = function () {
			var doc = editor.doc;
			var range = editor.s.isInsideEditor() ? editor.s.range.cloneRange() : null;
			var list = editor.o.symbols || [];

			var search = dom.create('input', {
				type: 'search', class: 'dt-input dt-symbols-search',
				placeholder: editor.i18n('Search'), 'aria-label': editor.i18n('Search')
			}, null, doc);
			var grid = dom.create('div', { class: 'dt-symbols-grid', role: 'grid' }, null, doc);
			var preview = dom.create('div', { class: 'dt-symbols-preview', 'aria-live': 'polite' }, null, doc);
			var box = dom.create('div', { class: 'dt-symbols' }, [search, grid, preview], doc);
			var dialog;

			var show = function (item) {
				preview.textContent = item ? item[0] + '  ' + code(item[0]) + ' — ' + item[1] : '';
			};
			var render = function () {
				var q = norm(search.value.trim());
				grid.innerHTML = '';
				var found = list.filter(function (it) {
					return !q || it[0] === search.value.trim() || norm(it[1]).indexOf(q) !== -1 || norm(code(it[0])).indexOf(q) !== -1;
				});
				found.forEach(function (it) {
					var b = dom.create('button', {
						type: 'button', class: 'dt-symbol', title: it[1], 'aria-label': it[1]
					}, it[0] === ' ' ? '⍽' : it[0], doc);
					b.addEventListener('click', function () {
						dialog.close();
						insert(it[0], range);
					});
					b.addEventListener('mouseenter', function () {
						show(it);
					});
					b.addEventListener('focus', function () {
						show(it);
					});
					grid.appendChild(b);
				});
				if (!found.length) {
					grid.appendChild(dom.create('div', { class: 'dt-symbols-empty' }, editor.i18n('Nothing found'), doc));
				}
			};
			search.addEventListener('input', render);
			search.addEventListener('keydown', function (e) {
				if (e.key === 'Enter') {
					e.preventDefault();
					e.stopPropagation();
					var first = grid.querySelector('.dt-symbol');
					if (first) {
						first.click();
					}
				}
			});
			render();

			dialog = editor.dialog({
				title: editor.i18n('Insert special character'),
				content: box,
				width: 440,
				buttons: [{ text: 'Close', value: null }]
			});
			setTimeout(function () {
				search.focus();
			}, 0);
			return dialog;
		};

		editor.registerCommand('symbols', {
			exec: function (cmd, value) {
				if (value) {
					insert(String(value), null);
					return undefined;
				}
				return open();
			}
		});
	});
})(window.DText);
