/** Página Utilização: formulário de notícias com o DText e lista das cadastradas. Os dados ficam em NoticiasStore. */
(function () {
	'use strict';

	var S = window.NoticiasStore;
	var CATEGORIAS = ['Cultura', 'Editais', 'Ensino', 'Esporte', 'Eventos', 'Extensão', 'Institucional', 'Meio ambiente', 'Pesquisa', 'Saúde', 'Tecnologia'];
	var $ = function (id) { return document.getElementById(id); };
	var atual = null; // notícia em edição
	var capa = null; // {url, alt}
	var escolhidas = [];
	var inicial = ''; // estado do formulário ao abrir, para saber se há algo não salvo

	var el = function (tag, attrs, children) {
		var e = document.createElement(tag);
		Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
		(Array.isArray(children) ? children : [children]).forEach(function (c) {
			if (c) { e.append(c); }
		});
		return e;
	};
	var button = function (text, cls, fn) {
		var b = el('button', { type: 'button', class: 'btn ' + (cls || '') }, text);
		b.addEventListener('click', fn);
		return b;
	};

	var editor = window.editor = DText.make('#descricao', {
		language: 'pt_br',
		minHeight: 320,
		// no celular o texto cresce com a página, sem rolagem dentro de rolagem
		maxHeight: window.matchMedia('(pointer: coarse)').matches ? null : 640,
		// num CMS: imageUploadUrl / fileUploadUrl apontando para php/upload-imagem.php e php/upload-arquivo.php
		imageUpload: window.DTextFakeImageUpload,
		imageMaxWidth: 1600,
		fileUpload: window.DTextFakeFileUpload,
		// Visualizar mostra a notícia como em noticia.html
		preview: {
			css: [new URL('site/site.css', location.href).href],
			titleSelector: '#assunto',
			template: '<main><article class="article"><h1>{{title}}</h1><p class="article-meta">Publicada em {{date}}</p><div class="article-text">{{content}}</div></article></main>'
		}
	});

	/* ---------- categorias ---------- */

	var busca = $('categoria');
	var opcoes = $('opcoes');
	var marcada = 0;
	var semAcento = function (t) { return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };

	function desenharTags() {
		Array.prototype.forEach.call($('categorias').querySelectorAll('.tag'), function (t) { t.remove(); });
		escolhidas.forEach(function (c) {
			var x = el('button', { type: 'button', 'aria-label': 'Remover ' + c }, '×');
			x.addEventListener('click', function () {
				escolhidas.splice(escolhidas.indexOf(c), 1);
				desenharTags();
				busca.focus();
			});
			$('categorias').insertBefore(el('span', { class: 'tag' }, [c, x]), busca);
		});
		busca.placeholder = escolhidas.length ? '' : 'Busque as categorias';
	}

	function encontradas() {
		var q = semAcento(busca.value.trim());
		return CATEGORIAS.filter(function (c) { return escolhidas.indexOf(c) === -1 && semAcento(c).indexOf(q) !== -1; });
	}

	function abrirOpcoes(abrir) {
		opcoes.hidden = !abrir;
		busca.setAttribute('aria-expanded', String(abrir));
		busca.removeAttribute('aria-activedescendant');
		if (!abrir) {
			return;
		}
		var lista = encontradas();
		marcada = Math.max(0, Math.min(marcada, lista.length - 1));
		opcoes.replaceChildren.apply(opcoes, lista.length ? lista.map(function (c, i) {
			var li = el('li', { role: 'option', id: 'op-' + i, 'aria-selected': String(i === marcada) }, c);
			li.addEventListener('mousedown', function (e) {
				e.preventDefault(); // mantém o foco no campo
				escolher(c);
			});
			return li;
		}) : [el('li', { class: 'none' }, 'Nenhuma categoria encontrada')]);
		if (lista.length) {
			busca.setAttribute('aria-activedescendant', 'op-' + marcada);
			opcoes.children[marcada].scrollIntoView({ block: 'nearest' });
		}
	}

	function escolher(c) {
		escolhidas.push(c);
		busca.value = '';
		marcada = 0;
		desenharTags();
		abrirOpcoes(true);
	}

	busca.addEventListener('focus', function () { abrirOpcoes(true); });
	busca.addEventListener('click', function () { abrirOpcoes(true); });
	busca.addEventListener('blur', function () {
		busca.value = '';
		abrirOpcoes(false);
	});
	busca.addEventListener('input', function () {
		marcada = 0;
		abrirOpcoes(true);
	});
	busca.addEventListener('keydown', function (e) {
		var lista = encontradas();
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!opcoes.hidden && lista.length) {
				marcada = (marcada + (e.key === 'ArrowDown' ? 1 : -1) + lista.length) % lista.length;
			}
			abrirOpcoes(true);
		} else if (e.key === 'Enter') {
			e.preventDefault(); // não envia o formulário
			if (!opcoes.hidden && lista.length) {
				escolher(lista[marcada]);
			}
		} else if (e.key === 'Escape') {
			abrirOpcoes(false);
		} else if (e.key === 'Backspace' && !busca.value && escolhidas.length) {
			escolhidas.pop();
			desenharTags();
			abrirOpcoes(true);
		}
	});
	$('categorias').addEventListener('click', function (e) {
		if (e.target === this) {
			busca.focus();
		}
	});

	/* ---------- capa ---------- */

	function desenharCapa() {
		$('capa-img').replaceChildren(capa ? el('img', { src: capa.url, alt: capa.alt || '' }) : 'Sem capa');
		$('capa-enviar').textContent = capa ? 'Trocar imagem' : 'Escolher imagem';
		$('capa-remover').hidden = !capa;
	}
	$('capa-enviar').addEventListener('click', function () {
		DText.upload.dialog(editor, { multiple: false, title: 'Imagem de capa' }).then(function (fotos) {
			if (fotos[0]) {
				capa = { url: fotos[0].url, alt: fotos[0].alt };
				desenharCapa();
			}
		});
	});
	$('capa-remover').addEventListener('click', function () {
		capa = null;
		desenharCapa();
	});

	/* ---------- formulário ---------- */

	function contar() {
		Array.prototype.forEach.call(document.querySelectorAll('.count'), function (c) {
			var campo = $(c.getAttribute('data-for'));
			c.textContent = campo.value.length + ' de ' + campo.maxLength + ' caracteres';
		});
	}

	function hoje() {
		var d = new Date();
		d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
		return d.toISOString().slice(0, 10);
	}

	function ler() {
		return {
			id: atual ? atual.id : '',
			criada: atual ? atual.criada : 0,
			assunto: $('assunto').value.trim(),
			resumo: $('resumo').value.trim(),
			inclusao: $('inclusao').value,
			publicacao: $('publicacao').value,
			categorias: escolhidas.slice(),
			capa: capa,
			// num CMS a limpeza é repetida no servidor: dtext_sanitize($_POST['descricao'])
			html: DText.clean.sanitize(editor.value)
		};
	}

	function alterado() {
		return JSON.stringify(ler()) !== inicial;
	}

	/** Preenche o formulário com a notícia n, ou deixa pronto para uma nova */
	function preencher(n) {
		atual = n || null;
		n = n || { assunto: '', resumo: '', inclusao: hoje(), publicacao: '', categorias: [], capa: null, html: '' };
		['assunto', 'resumo', 'inclusao', 'publicacao'].forEach(function (k) { $(k).value = n[k] || ''; });
		escolhidas = n.categorias.slice();
		capa = n.capa;
		editor.value = n.html;
		Array.prototype.forEach.call(document.querySelectorAll('.invalid'), function (f) { f.classList.remove('invalid'); });
		desenharTags();
		desenharCapa();
		contar();
		$('titulo').textContent = atual ? 'Editar notícia' : 'Editor de notícias';
		$('salvar').textContent = atual ? 'Salvar alterações' : 'Salvar notícia';
		$('limpar').textContent = atual ? 'Cancelar edição' : 'Limpar formulário';
		inicial = JSON.stringify(ler());
		// o endereço acompanha a edição: recarregar a página volta para a mesma notícia
		history.replaceState(null, '', location.pathname + (atual ? '?editar=' + encodeURIComponent(atual.id) : ''));
	}

	function avisar(tipo, conteudo) {
		var a = $('aviso');
		a.className = 'notice ' + tipo;
		a.replaceChildren.apply(a, conteudo);
		a.hidden = false;
	}

	/** Pergunta antes de perder o que não foi salvo */
	function podeDescartar() {
		return alterado() ? editor.confirm('Há alterações que não foram salvas. Descartar?') : Promise.resolve(true);
	}

	function subir() {
		window.scrollTo({ top: 0 });
	}

	function editar(id) {
		podeDescartar().then(function (ok) {
			return ok && S.get(id).then(function (n) {
				if (n) {
					preencher(n);
					$('aviso').hidden = true;
					subir();
					$('assunto').focus({ preventScroll: true });
				}
			});
		});
	}

	function validar(n) {
		var temTexto = /[^\s​﻿]/.test(editor.area.textContent) || editor.area.querySelector('img,iframe,.dt-video,.dt-gallery,.dt-file');
		var erros = [['f-assunto', !n.assunto], ['f-inclusao', !n.inclusao], ['f-descricao', !temTexto]].filter(function (x) {
			$(x[0]).classList.toggle('invalid', x[1]);
			return x[1];
		});
		if (!erros.length) {
			return true;
		}
		if (erros[0][0] === 'f-descricao') {
			$('f-descricao').scrollIntoView({ block: 'start' });
			editor.focus();
		} else {
			$(erros[0][0]).querySelector('.input').focus();
		}
		return false;
	}

	$('form').addEventListener('submit', function (e) {
		e.preventDefault();
		var n = ler();
		if (!validar(n)) {
			return;
		}
		$('salvar').disabled = true;
		S.save(n).then(function (id) {
			avisar('', [
				S.isScheduled(n) ? 'Notícia programada para ' + S.dateText(n, true) + '.' : 'Notícia salva e publicada.',
				el('a', { href: 'noticia.html?id=' + id, target: '_blank', rel: 'noopener' }, 'Ver notícia'),
				el('a', { href: 'noticias.html' }, 'Ir para Notícias')
			]);
			preencher(null);
			subir();
			return listar();
		}).catch(function (err) {
			avisar('error', [err && err.name === 'QuotaExceededError' ?
				'Não há espaço neste navegador para guardar a notícia. Exclua alguma ou use imagens menores.' :
				'Não foi possível salvar a notícia neste navegador. O texto continua no formulário.']);
			subir();
		}).then(function () {
			$('salvar').disabled = false;
		});
	});

	$('limpar').addEventListener('click', function () {
		podeDescartar().then(function (ok) {
			if (ok) {
				preencher(null);
				$('aviso').hidden = true;
				subir();
			}
		});
	});

	['assunto', 'resumo'].forEach(function (k) { $(k).addEventListener('input', contar); });
	$('form').addEventListener('input', function (e) {
		var f = e.target.closest('.invalid');
		if (f) {
			f.classList.remove('invalid');
		}
	});
	window.addEventListener('beforeunload', function (e) {
		if (alterado()) {
			e.preventDefault();
			e.returnValue = '';
		}
	});

	/* ---------- lista ---------- */

	function excluir(n) {
		editor.confirm('Excluir a notícia “' + n.assunto + '”? Não dá para desfazer.').then(function (ok) {
			return ok && S.remove(n.id).then(function () {
				$('aviso').hidden = true; // pode ter um link para a notícia excluída
				if (atual && atual.id === n.id) {
					preencher(null);
				}
				return listar();
			});
		});
	}

	function listar() {
		return S.list().then(function (all) {
			$('lista').replaceChildren.apply($('lista'), all.map(function (n) {
				var c = S.cover(n);
				var futura = S.isScheduled(n);
				return el('li', { class: 'row' }, [
					el('span', { class: 'row-img' }, c && el('img', { src: c.url, alt: '', loading: 'lazy' })),
					el('div', { class: 'row-main' }, [
						el('strong', {}, n.assunto),
						el('span', futura ? { class: 'soon' } : {}, (futura ? 'Programada para ' : 'Publicada em ') + S.dateText(n, true))
					]),
					el('div', { class: 'row-actions' }, [
						button('Editar', '', function () { editar(n.id); }),
						el('a', { class: 'btn', href: 'noticia.html?id=' + encodeURIComponent(n.id), target: '_blank', rel: 'noopener' }, 'Ver'),
						button('Excluir', 'danger', function () { excluir(n); })
					])
				]);
			}));
			$('lista').hidden = !all.length;
			$('vazio').hidden = all.length > 0;
		});
	}
	$('exemplos').addEventListener('click', function () {
		S.examples().then(listar);
	});

	// utilizacao.html?editar=ID abre a notícia no formulário (engrenagem da página Notícias)
	var pedida = new URLSearchParams(location.search).get('editar');
	preencher(null);
	if (pedida) {
		S.get(pedida).then(function (n) {
			if (n) {
				preencher(n);
			} else {
				avisar('error', ['A notícia que você quer editar não existe mais.']);
			}
		}).catch(function () {}); // armazenamento bloqueado: listar() já avisa
	}
	listar().catch(function () {
		avisar('error', ['Este navegador bloqueou o armazenamento do site (modo anônimo ou dados de sites bloqueados). Dá para usar o editor, mas não para salvar.']);
	});
})();
