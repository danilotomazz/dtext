<?php
/**
 * DText — endpoint de upload de arquivos (PDF e ZIP) para a opção fileUploadUrl do editor. PHP 7.4+.
 *
 *   DText.make('#conteudo', { fileUploadUrl: '/cms/upload-arquivo.php' });
 *
 * Recebe POST multipart com o campo "file" e responde JSON: { "url": "/uploads/arquivos/2026/12/edital-ab12cd.pdf", "size": 12345 }
 * ou { "error": "mensagem" } com status 4xx/5xx.
 *
 * IMPORTANTE: antes de usar em produção, ligue a autenticação do CMS (só usuários logados podem enviar)
 * e ajuste as constantes abaixo.
 */

const DTEXT_UPLOAD_DIR = __DIR__ . '/../uploads/arquivos';   // pasta no disco (precisa permitir escrita)
const DTEXT_UPLOAD_URL = '/uploads/arquivos';                // mesma pasta vista pela web
const DTEXT_MAX_SIZE = 50 * 1024 * 1024;                     // 50 MB (confira upload_max_filesize e post_max_size no php.ini)
const DTEXT_TYPES = [
    'pdf' => ['application/pdf'],
    'zip' => ['application/zip', 'application/x-zip-compressed', 'application/x-zip', 'multipart/x-zip'],
];

header('Content-Type: application/json; charset=utf-8');

function dtext_upload_fail(int $status, string $message): void
{
    http_response_code($status);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

// Autenticação do CMS — exemplo:
// session_start();
// if (empty($_SESSION['usuario_id'])) { dtext_upload_fail(403, 'Acesso negado.'); }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    dtext_upload_fail(405, 'Use POST.');
}
if (empty($_FILES['file']) || !is_array($_FILES['file'])) {
    dtext_upload_fail(400, 'Nenhum arquivo recebido (o arquivo pode ser maior que o limite do servidor).');
}

$file = $_FILES['file'];
if ($file['error'] !== UPLOAD_ERR_OK) {
    $errors = [
        UPLOAD_ERR_INI_SIZE => 'Arquivo maior que o limite do servidor.',
        UPLOAD_ERR_FORM_SIZE => 'Arquivo maior que o limite.',
        UPLOAD_ERR_PARTIAL => 'O envio foi interrompido.',
        UPLOAD_ERR_NO_FILE => 'Nenhum arquivo enviado.',
    ];
    dtext_upload_fail(400, $errors[$file['error']] ?? 'Erro no envio (código ' . (int) $file['error'] . ').');
}
if (!is_uploaded_file($file['tmp_name'])) {
    dtext_upload_fail(400, 'Envio inválido.');
}
if ($file['size'] <= 0 || $file['size'] > DTEXT_MAX_SIZE) {
    dtext_upload_fail(413, 'Arquivo vazio ou maior que ' . round(DTEXT_MAX_SIZE / 1048576) . ' MB.');
}

$ext = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));
if (!isset(DTEXT_TYPES[$ext])) {
    dtext_upload_fail(415, 'Tipo não permitido. Envie apenas: ' . strtoupper(implode(', ', array_keys(DTEXT_TYPES))) . '.');
}

// confere o conteúdo real (não confia na extensão nem no tipo informado pelo navegador)
$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = (string) $finfo->file($file['tmp_name']);
if (!in_array($mime, DTEXT_TYPES[$ext], true)) {
    dtext_upload_fail(415, 'O conteúdo do arquivo não corresponde à extensão .' . $ext . '.');
}

// nome seguro: texto do nome original + sufixo aleatório, em pastas ano/mês
$base = pathinfo((string) $file['name'], PATHINFO_FILENAME);
$base = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $base) ?: 'arquivo';
$base = strtolower(trim((string) preg_replace('/[^A-Za-z0-9]+/', '-', $base), '-')) ?: 'arquivo';
$base = substr($base, 0, 60);
$sub = date('Y') . '/' . date('m');
$dir = rtrim(DTEXT_UPLOAD_DIR, '/\\') . '/' . $sub;
if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
    dtext_upload_fail(500, 'Não foi possível criar a pasta de destino.');
}
$name = $base . '-' . bin2hex(random_bytes(4)) . '.' . $ext;
if (!move_uploaded_file($file['tmp_name'], $dir . '/' . $name)) {
    dtext_upload_fail(500, 'Não foi possível salvar o arquivo.');
}

echo json_encode([
    'url' => rtrim(DTEXT_UPLOAD_URL, '/') . '/' . $sub . '/' . $name,
    'size' => (int) $file['size'],
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
