<?php
/**
 * SÓ PARA TESTE LOCAL: recebe {"html": "..."} e devolve {"clean": "...", "stats": {...}}.
 * Recusa qualquer acesso que não venha da própria máquina. Não publique esta pasta (php/tests) no servidor.
 */
if (!in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)) {
    http_response_code(403);
    exit;
}
require __DIR__ . '/../dtext-sanitize.php';
header('Content-Type: application/json; charset=utf-8');
$in = json_decode((string) file_get_contents('php://input'), true);
$html = is_array($in) && isset($in['html']) ? (string) $in['html'] : '';
echo json_encode(['clean' => dtext_sanitize($html), 'stats' => dtext_text_stats($html)], JSON_UNESCAPED_UNICODE);
