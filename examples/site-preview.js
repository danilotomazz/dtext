/**
 * Exemplo de visualização com o layout do SEU site (opção preview).
 *
 * Troque os endereços de CSS pelos do seu portal e o template pela moldura da página de notícia,
 * deixando {{content}} onde entra o texto do editor ({{title}} e {{date}} também estão disponíveis).
 *
 *   DText.make('#conteudo', { preview: DTextSitePreview });
 *
 * No PHP (dtext_init) a mesma configuração vai como array — ver examples/cms-exemplo.php.
 */
window.DTextSitePreview = {
	css: [
		// 'https://www.meusite.com.br/css/main.css'
	],
	style:
		'body{margin:0;background:#f3f4f6;font:17px/1.7 Georgia,"Times New Roman",serif;color:#1f2937}' +
		'.site-top{background:#1e3a8a;color:#fff;font:600 15px/1 system-ui,sans-serif;padding:16px 24px}' +
		'.site-news{max-width:760px;margin:24px auto;background:#fff;padding:28px 32px 40px;border-radius:8px;box-shadow:0 1px 3px rgba(0,0,0,.08)}' +
		'.site-crumb{font:13px system-ui,sans-serif;color:#6b7280;margin-bottom:12px}' +
		'.site-date{margin-top:28px;font:13px system-ui,sans-serif;color:#6b7280}' +
		'img{max-width:100%;height:auto}a{color:#1d4ed8}',
	template:
		'<div class="site-top">Meu Portal</div>' +
		'<article class="site-news"><div class="site-crumb">Página inicial › Notícias</div>' +
		'<div class="site-text">{{content}}</div>' +
		'<div class="site-date">Notícia publicada em {{date}}</div></article>'
};
