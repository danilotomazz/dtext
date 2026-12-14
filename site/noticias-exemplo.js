/** Notícias de exemplo (fictícias), no HTML que o editor gera. As datas são relativas ao dia da primeira visita. */
(function () {
	'use strict';

	var pad = function (n) { return ('0' + n).slice(-2); };
	var day = function (offset) {
		var d = new Date();
		d.setDate(d.getDate() + offset);
		return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
	};
	var foto = function (id, w, h) { return 'https://picsum.photos/id/' + id + '/' + w + '/' + h; };
	var info = function (html) {
		return '<div class="dt-callout dt-callout-info" data-callout="info" style="background:#e7f1ff;border-left:4px solid #2563eb;color:#1e3a5f;padding:12px 16px;margin:0 0 1em;border-radius:6px;"><p>' + html + '</p></div>';
	};
	var galeria = function (ids) {
		return '<div class="dt-gallery" data-title="Fotos da oficina" style="clear:both;margin:0 0 1.5em;">' +
			'<p class="dt-gallery-title" style="margin:0 0 8px;font-weight:bold;font-size:1.1em;line-height:1.3;">Galeria de Fotos</p>' +
			'<a class="dt-gallery-cover" href="' + foto(ids[0], 1200, 800) + '" style="position:relative;display:block;overflow:hidden;border-radius:8px;background:#111;cursor:zoom-in;">' +
			'<img src="' + foto(ids[0], 1200, 800) + '" alt="Paisagem fotografada na oficina" style="display:block;width:100%;height:auto;max-height:460px;object-fit:cover;margin:0;">' +
			'<span class="dt-gallery-badge" style="position:absolute;right:12px;bottom:12px;display:inline-block;padding:6px 12px;border-radius:999px;background:rgba(0,0,0,0.68);color:#fff;font:600 13px/1.2 system-ui,-apple-system,Segoe UI,Arial,sans-serif;">' + ids.length + ' fotos</span></a>' +
			'<div class="dt-gallery-items" hidden style="display:none">' + ids.map(function (id, i) {
				return '<a class="dt-gallery-item" href="' + foto(id, 1200, 800) + '" data-thumb="' + foto(id, 300, 300) + '" data-alt="Foto ' + (i + 1) + ' da oficina"></a>';
			}).join('') + '</div></div>';
	};
	var n = function (id, dias, hora, dados) {
		dados.id = 'exemplo' + id;
		dados.criada = id;
		dados.inclusao = day(Math.min(dias, 0));
		dados.publicacao = hora ? day(dias) + 'T' + hora : '';
		return dados;
	};

	window.NOTICIAS_EXEMPLO = [
		n(6, -1, '09:00', {
			assunto: 'Biblioteca passa a abrir também aos sábados',
			resumo: 'O novo horário atende quem estuda e trabalha durante a semana. O empréstimo de livros funciona normalmente no fim de semana.',
			categorias: ['Cultura', 'Institucional'],
			capa: { url: foto(24, 1200, 675), alt: 'Livro aberto sobre a mesa' },
			html: '<p>A biblioteca municipal amplia o horário de atendimento e passa a receber leitores também aos sábados. A mudança era um pedido antigo de quem só consegue estudar fora do horário comercial.</p>' +
				'<h3>Novos horários</h3><table><thead><tr><th>Dia</th><th>Abertura</th><th>Fechamento</th></tr></thead><tbody><tr><td>Segunda a sexta</td><td>8h</td><td>21h</td></tr><tr><td>Sábado</td><td>9h</td><td>15h</td></tr></tbody></table>' +
				info('<strong>Primeira visita?</strong> Leve um documento com foto e um comprovante de endereço para fazer a carteirinha na hora.') +
				'<p>O salão de leitura, os computadores e o empréstimo de livros funcionam nos dois turnos.</p>'
		}),
		n(5, -3, '14:30', {
			assunto: 'Trilha do lago reabre com sinalização nova',
			resumo: 'Percurso de quatro quilômetros recebeu placas, corrimãos e dois mirantes depois de três meses de obras.',
			categorias: ['Meio ambiente'],
			capa: { url: foto(10, 1200, 675), alt: 'Vista do lago cercado pela mata' },
			html: '<p>Quem gosta de caminhar já pode voltar à trilha do lago. O percurso ficou fechado por três meses para a recuperação do piso e a instalação de placas de orientação.</p>' +
				'<h3>O que mudou</h3><ul><li>Placas com distância e tempo de caminhada</li><li>Corrimãos nos trechos mais íngremes</li><li>Dois mirantes com bancos</li></ul>' +
				'<p>A entrada é gratuita, das 6h às 18h. Cães são bem-vindos, desde que na guia.</p>'
		}),
		n(4, -6, '', {
			assunto: 'Inscrições abertas para o curso gratuito de programação',
			resumo: 'São 60 vagas para iniciantes, com aulas à noite e certificado. Não é preciso ter computador em casa.',
			categorias: ['Ensino', 'Tecnologia'],
			capa: { url: foto(180, 1200, 675), alt: 'Notebook e caderno de anotações sobre a mesa' },
			html: '<p>O curso ensina a criar páginas para a internet do zero, em encontros de duas horas no laboratório de informática. As turmas são formadas por ordem de inscrição.</p>' +
				'<p><strong>Para se inscrever, você precisa:</strong></p><ol><li>Ter 16 anos ou mais</li><li>Preencher a ficha na recepção</li><li>Apresentar um documento com foto</li></ol>' +
				'<details class="dt-collapse"><summary>Preciso saber alguma coisa antes?</summary><div class="dt-collapse-body"><p>Não. O curso começa pelo básico: ligar o computador, organizar arquivos e usar o navegador.</p></div></details>'
		}),
		n(3, -9, '10:00', {
			assunto: 'Oficina de fotografia leva moradores a campo',
			resumo: 'Durante dois dias, a turma aprendeu a usar a luz natural e registrou as paisagens da região.',
			categorias: ['Cultura'],
			capa: { url: foto(250, 1200, 675), alt: 'Câmera fotográfica antiga' },
			html: '<p>A oficina reuniu vinte participantes, de adolescentes a aposentados. Muitos fotografaram com o próprio celular.</p>' +
				'<p>As melhores imagens farão parte de uma exposição no centro cultural. Veja uma seleção abaixo.</p>' + galeria([1015, 1016, 1018, 1035])
		}),
		n(2, -13, '', {
			assunto: 'Horta comunitária distribui a primeira colheita',
			resumo: 'Verduras e legumes cultivados por voluntários foram entregues a 80 famílias do bairro.',
			categorias: ['Extensão', 'Saúde'],
			capa: { url: foto(292, 1200, 675), alt: 'Legumes e temperos frescos' },
			html: '<p>Seis meses depois de preparar o terreno, os voluntários da horta comunitária entregaram a primeira colheita. Cada família recebeu uma sacola com folhas, legumes e temperos.</p>' +
				'<p>O próximo plantio está marcado, e qualquer morador pode ajudar. <mark style="background-color:#fff59d">Não é preciso ter experiência.</mark></p>'
		}),
		n(1, 7, '08:00', {
			assunto: 'Café com ciência recebe pesquisadores para conversa aberta',
			resumo: 'Encontro informal discute como a pesquisa chega ao dia a dia. A entrada é gratuita e não exige inscrição.',
			categorias: ['Pesquisa', 'Eventos'],
			capa: { url: foto(42, 1200, 675), alt: 'Xícaras de café sobre a mesa' },
			html: '<p>Esta notícia está <strong>programada</strong>: ela só aparece na página Notícias quando chegar a data de publicação.</p>' +
				'<p>O encontro começa com uma apresentação curta e segue com perguntas do público.</p>'
		})
	];
})();
