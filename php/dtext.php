<?php
/**
 * Helper de integração do DText com o CMS (compatível com PHP 7.4+).
 *
 * Uso no template:
 *
 *   require_once __DIR__ . '/caminho/dtext/php/dtext.php';
 *
 *   // no <head>:
 *   echo dtext_assets('/assets/dtext');          // produção: dist/dtext(.min).js/.css
 *   echo dtext_assets('/assets/dtext', true);    // desenvolvimento: arquivos de src/
 *
 *   // depois do <textarea id="conteudo" name="conteudo">:
 *   echo dtext_init('#conteudo', ['language' => 'pt_br', 'height' => 400]);
 *
 *   // ao salvar (OBRIGATÓRIO): limpa o HTML no servidor — ver php/dtext-sanitize.php
 *   $html = dtext_sanitize($_POST['conteudo'] ?? '');
 */

require_once __DIR__ . '/dtext-sanitize.php';

if (!function_exists('dtext_assets')) {
    /**
     * Gera as tags <link> e <script> do editor.
     *
     * @param string $baseUrl URL pública da pasta dtext (ex.: '/assets/dtext')
     * @param bool   $dev     true = carrega os arquivos de src/ individualmente
     */
    function dtext_assets(string $baseUrl, bool $dev = false): string
    {
        $baseUrl = rtrim($baseUrl, '/');
        $root = dirname(__DIR__);
        $tags = [];

        if ($dev) {
            $manifestFile = $root . '/src/files.json';
            $manifest = json_decode((string) file_get_contents($manifestFile), true);
            if (!is_array($manifest)) {
                return '<!-- DText: não foi possível ler src/files.json -->';
            }
            foreach ($manifest['css'] as $file) {
                $tags[] = dtext_link_tag($baseUrl . '/src/' . $file, $root . '/src/' . $file);
            }
            foreach ($manifest['js'] as $file) {
                $tags[] = dtext_script_tag($baseUrl . '/src/' . $file, $root . '/src/' . $file);
            }
            return implode("\n", $tags) . "\n";
        }

        $css = is_file($root . '/dist/dtext.min.css') ? 'dtext.min.css' : 'dtext.css';
        $js = is_file($root . '/dist/dtext.min.js') ? 'dtext.min.js' : 'dtext.js';

        $tags[] = dtext_link_tag($baseUrl . '/dist/' . $css, $root . '/dist/' . $css);
        $tags[] = dtext_script_tag($baseUrl . '/dist/' . $js, $root . '/dist/' . $js);

        return implode("\n", $tags) . "\n";
    }

    /**
     * Gera o <script> que cria o editor.
     *
     * @param string $selector Seletor CSS do textarea (ex.: '#conteudo')
     * @param array  $options  Opções do DText (convertidas para JSON)
     */
    function dtext_init(string $selector, array $options = []): string
    {
        $flags = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE;
        $json = $options ? json_encode($options, $flags) : '{}';

        return '<script>DText.make(' . json_encode($selector, $flags) . ', ' . $json . ');</script>' . "\n";
    }

    /** @internal Acrescenta ?v=data_de_modificação para evitar cache antigo */
    function dtext_version_query(string $path): string
    {
        return is_file($path) ? '?v=' . filemtime($path) : '';
    }

    /** @internal */
    function dtext_link_tag(string $url, string $path): string
    {
        return '<link rel="stylesheet" href="' . htmlspecialchars($url . dtext_version_query($path), ENT_QUOTES, 'UTF-8') . '">';
    }

    /** @internal */
    function dtext_script_tag(string $url, string $path): string
    {
        return '<script src="' . htmlspecialchars($url . dtext_version_query($path), ENT_QUOTES, 'UTF-8') . '"></script>';
    }
}
