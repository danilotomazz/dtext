<?php
/**
 * Exemplo de integração num formulário PHP (PHP 7.4+).
 * Coloque a pasta dtext acessível pela web (ex.: /assets/dtext) e ajuste $dtextUrl.
 */
require_once __DIR__ . '/../php/dtext.php';

$dtextUrl = '/assets/dtext';
$conteudo = $_POST['conteudo'] ?? '<p>Texto inicial vindo do banco de dados.</p>';

// Visualizar (olho): CSS do seu portal + moldura da página de notícia, onde o conteúdo é encaixado
$previewSite = [
    'css' => [
        // 'https://www.meusite.com.br/css/main.css',
    ],
    'style' => 'body{background:#fff;padding:20px}',
    'template' => '<article class="noticia"><div class="noticia-texto">{{content}}</div>'
        . '<p class="noticia-data">Notícia publicada em {{date}}</p></article>',
];

$erro = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // 1) Limpeza no servidor (obrigatória): o formulário pode ser enviado sem passar pelo editor.
    $conteudo = dtext_sanitize($conteudo);

    // 2) Limite opcional, com a mesma contagem da barra de status do editor (opção limitChars no dtext_init).
    $limite = 20000;
    $stats = dtext_text_stats($conteudo);
    if ($stats['chars'] > $limite) {
        $erro = 'O texto tem ' . $stats['chars'] . ' caracteres; o limite é ' . $limite . '.';
    }

    // 3) Aqui o CMS salvaria $conteudo no banco (com prepared statement), se não houver $erro.
}
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    <title>DText no CMS</title>
    <?= dtext_assets($dtextUrl) ?>
    <!-- No modelo da página PÚBLICA da notícia inclua o visualizador das galerias:
         <script src="/assets/dtext/dist/dtext-gallery.js" defer></script> -->
</head>
<body>
    <?php if ($erro): ?>
        <p style="color:#b91c1c"><?= htmlspecialchars($erro, ENT_QUOTES, 'UTF-8') ?></p>
    <?php endif; ?>
    <form method="post">
        <textarea id="conteudo" name="conteudo"><?= htmlspecialchars($conteudo, ENT_QUOTES, 'UTF-8') ?></textarea>
        <?= dtext_init('#conteudo', [
            'language' => 'pt_br',
            'minHeight' => 300,
            'preview' => $previewSite,
            'limitChars' => 20000,
            // envio de imagens e arquivos (ative a autenticação do CMS nesses dois arquivos antes de publicar)
            'imageUploadUrl' => $dtextUrl . '/php/upload-imagem.php',
            'fileUploadUrl' => $dtextUrl . '/php/upload-arquivo.php',
        ]) ?>
        <button type="submit">Salvar</button>
    </form>

    <?php if ($_SERVER['REQUEST_METHOD'] === 'POST'): ?>
        <h2>Recebido pelo PHP (já limpo):</h2>
        <pre><?= htmlspecialchars($conteudo, ENT_QUOTES, 'UTF-8') ?></pre>
    <?php endif; ?>
</body>
</html>
