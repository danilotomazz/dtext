<?php
/**
 * DText — endpoint de upload de imagens para a opção imageUploadUrl do editor. PHP 7.4+ (extensões fileinfo e gd).
 *
 *   DText.make('#conteudo', { imageUploadUrl: '/cms/upload-imagem.php' });
 *
 * Recebe POST multipart com o campo "file" e responde JSON:
 *   { "url": "/uploads/imagens/2026/12/foto-ab12cd.jpg", "thumb": "/uploads/imagens/2026/12/foto-ab12cd-thumb.jpg",
 *     "width": 1920, "height": 1080 }
 * ou { "error": "mensagem" } com status 4xx/5xx.
 *
 * Segurança: confere o conteúdo real (finfo + getimagesize), aceita só JPG/PNG/GIF/WebP, grava com nome novo
 * e extensão correta, e (com GD) regrava a imagem — o que descarta metadados e qualquer código escondido no arquivo.
 *
 * IMPORTANTE: antes de usar em produção, ligue a autenticação do CMS (só usuários logados podem enviar)
 * e ajuste as constantes abaixo.
 */

define('DTEXT_IMG_DIR', __DIR__ . '/../uploads/imagens');   // pasta no disco (precisa permitir escrita)
define('DTEXT_IMG_URL', '/uploads/imagens');                // mesma pasta vista pela web
define('DTEXT_IMG_MAX_SIZE', 10 * 1024 * 1024);              // 10 MB (confira upload_max_filesize e post_max_size)
define('DTEXT_IMG_MAX_WIDTH', 2560);                         // reduz imagens mais largas (0 = não reduz)
define('DTEXT_IMG_THUMB_WIDTH', 480);                        // miniatura para galerias (0 = sem miniatura)
define('DTEXT_IMG_QUALITY', 85);                             // JPEG/WebP

header('Content-Type: application/json; charset=utf-8');

function dtext_img_fail(int $status, string $message): void
{
    http_response_code($status);
    echo json_encode(['error' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

// Autenticação do CMS — exemplo:
// session_start();
// if (empty($_SESSION['usuario_id'])) { dtext_img_fail(403, 'Acesso negado.'); }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    dtext_img_fail(405, 'Use POST.');
}
if (empty($_FILES['file']) || !is_array($_FILES['file'])) {
    dtext_img_fail(400, 'Nenhuma imagem recebida (ela pode ser maior que o limite do servidor).');
}

$file = $_FILES['file'];
if ($file['error'] !== UPLOAD_ERR_OK) {
    $errors = [
        UPLOAD_ERR_INI_SIZE => 'Imagem maior que o limite do servidor.',
        UPLOAD_ERR_FORM_SIZE => 'Imagem maior que o limite.',
        UPLOAD_ERR_PARTIAL => 'O envio foi interrompido.',
        UPLOAD_ERR_NO_FILE => 'Nenhuma imagem enviada.',
    ];
    dtext_img_fail(400, $errors[$file['error']] ?? 'Erro no envio (código ' . (int) $file['error'] . ').');
}
if (!is_uploaded_file($file['tmp_name'])) {
    dtext_img_fail(400, 'Envio inválido.');
}
if ($file['size'] <= 0 || $file['size'] > DTEXT_IMG_MAX_SIZE) {
    dtext_img_fail(413, 'Imagem vazia ou maior que ' . round(DTEXT_IMG_MAX_SIZE / 1048576) . ' MB.');
}

// tipo real pelo conteúdo (não confia na extensão nem no que o navegador informou)
$types = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/gif' => 'gif', 'image/webp' => 'webp'];
$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = (string) $finfo->file($file['tmp_name']);
if (!isset($types[$mime])) {
    dtext_img_fail(415, 'Tipo não permitido. Envie JPG, PNG, GIF ou WebP.');
}
$info = @getimagesize($file['tmp_name']);
if (!$info || $info[0] < 1 || $info[1] < 1 || $info[0] * $info[1] > 50000000) {
    dtext_img_fail(415, 'O arquivo não é uma imagem válida (ou é grande demais).');
}
$ext = $types[$mime];
$width = (int) $info[0];
$height = (int) $info[1];

// nome seguro: texto do nome original + sufixo aleatório, em pastas ano/mês
$base = pathinfo((string) $file['name'], PATHINFO_FILENAME);
$base = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $base) ?: 'imagem';
$base = strtolower(trim((string) preg_replace('/[^A-Za-z0-9]+/', '-', $base), '-')) ?: 'imagem';
$base = substr($base, 0, 60) . '-' . bin2hex(random_bytes(4));
$sub = date('Y') . '/' . date('m');
$dir = rtrim(DTEXT_IMG_DIR, '/\\') . '/' . $sub;
if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
    dtext_img_fail(500, 'Não foi possível criar a pasta de destino.');
}
$name = $base . '.' . $ext;
$target = $dir . '/' . $name;

/** Abre a imagem com GD (null se não der) */
function dtext_img_open(string $path, string $ext)
{
    if (!function_exists('imagecreatetruecolor')) {
        return null;
    }
    switch ($ext) {
        case 'jpg':
            $im = @imagecreatefromjpeg($path);
            // corrige a rotação das fotos de celular
            if ($im && function_exists('exif_read_data')) {
                $exif = @exif_read_data($path);
                $rot = [3 => 180, 6 => -90, 8 => 90];
                if (!empty($exif['Orientation']) && isset($rot[$exif['Orientation']])) {
                    $r = imagerotate($im, $rot[$exif['Orientation']], 0);
                    if ($r) {
                        imagedestroy($im);
                        $im = $r;
                    }
                }
            }
            return $im ?: null;
        case 'png':
            return @imagecreatefrompng($path) ?: null;
        case 'webp':
            return function_exists('imagecreatefromwebp') ? (@imagecreatefromwebp($path) ?: null) : null;
    }
    return null; // GIF não é regravado (preserva a animação)
}

/** Redimensiona (se maior que $max) e grava */
function dtext_img_save($im, string $path, string $ext, int $max): array
{
    $w = imagesx($im);
    $h = imagesy($im);
    if ($max > 0 && $w > $max) {
        $nh = (int) round($h * $max / $w);
        $dst = imagecreatetruecolor($max, $nh);
        if ($ext === 'png' || $ext === 'webp') {
            imagealphablending($dst, false);
            imagesavealpha($dst, true);
        }
        imagecopyresampled($dst, $im, 0, 0, 0, 0, $max, $nh, $w, $h);
        $im = $dst;
        $w = $max;
        $h = $nh;
    }
    if ($ext === 'png') {
        imagesavealpha($im, true);
        $ok = imagepng($im, $path, 6);
    } elseif ($ext === 'webp') {
        $ok = imagewebp($im, $path, DTEXT_IMG_QUALITY);
    } else {
        imageinterlace($im, true);
        $ok = imagejpeg($im, $path, DTEXT_IMG_QUALITY);
    }
    return [$ok, $w, $h];
}

$thumbUrl = null;
$im = dtext_img_open($file['tmp_name'], $ext);
if ($im) {
    list($ok, $width, $height) = dtext_img_save($im, $target, $ext, DTEXT_IMG_MAX_WIDTH);
    if (!$ok) {
        dtext_img_fail(500, 'Não foi possível salvar a imagem.');
    }
    if (DTEXT_IMG_THUMB_WIDTH > 0 && $width > DTEXT_IMG_THUMB_WIDTH) {
        $thumbName = $base . '-thumb.' . $ext;
        list($tok) = dtext_img_save($im, $dir . '/' . $thumbName, $ext, DTEXT_IMG_THUMB_WIDTH);
        if ($tok) {
            $thumbUrl = rtrim(DTEXT_IMG_URL, '/') . '/' . $sub . '/' . $thumbName;
        }
    }
    imagedestroy($im);
    @unlink($file['tmp_name']);
} elseif (!move_uploaded_file($file['tmp_name'], $target)) {
    dtext_img_fail(500, 'Não foi possível salvar a imagem.');
}

$url = rtrim(DTEXT_IMG_URL, '/') . '/' . $sub . '/' . $name;
echo json_encode([
    'url' => $url,
    'thumb' => $thumbUrl ?: $url,
    'width' => $width,
    'height' => $height,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
