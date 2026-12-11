<?php
/**
 * DText — limpeza do HTML no servidor (PHP 7.4+, extensões dom e mbstring).
 *
 * A limpeza feita no editor (plugin cleanhtml) protege quem usa o editor, mas quem envia o formulário
 * direto ao servidor passa por fora dela. Por isso o CMS deve limpar o HTML ANTES DE GRAVAR no banco:
 *
 *   require_once __DIR__ . '/caminho/dtext/php/dtext-sanitize.php';
 *
 *   $html = dtext_sanitize($_POST['conteudo'] ?? '');
 *
 *   // limite no servidor (mesma contagem da barra de status do editor)
 *   $st = dtext_text_stats($html);   // ['words' => 320, 'chars' => 1840, 'charsNoSpaces' => 1520, 'html' => 5400]
 *   if ($st['chars'] > 5000) { ...erro... }
 *
 * Usa as MESMAS regras do editor (lista de permissões de tags e atributos), para que galeria, vídeo, arquivo,
 * colunas, caixas, recolher/expandir e citações continuem funcionando no site:
 *   - tags fora da lista são desembrulhadas (fica o texto); script, style, form, svg, object, iframe de outros sites… saem inteiros;
 *   - atributos on*, srcdoc, formaction, xmlns e com ":" saem; href/src só http(s), mailto, tel, relativos, âncoras
 *     (imagens também data:image e blob:); data-thumb/data-src/data-url passam pela mesma verificação;
 *   - style sem expression(), javascript:, url() que não seja http(s)/data:image, behavior, -moz-binding, @import,
 *     position:fixed/sticky; classes "Mso…" do Word saem; contenteditable sai (só existe dentro do editor);
 *   - iframe só do YouTube (youtube-nocookie.com / youtube.com /embed/);
 *   - link com target="_blank" ganha rel="noopener".
 *
 * Por que não HTML Purifier: ele remove data-*, display:flex, object-fit, <details>/<summary>, <figure> e outros recursos
 * usados pelos blocos do editor. Pode ser usado como camada extra, desde que configurado para aceitar esses recursos.
 *
 * Ideias reunidas em pesquisas na internet (OWASP, DOMPurify), organizadas por Danilo Tomaz.
 */

if (!function_exists('dtext_sanitize')) {

    /** Tags removidas com todo o conteúdo */
    define('DTEXT_DROP_TAGS', [
        'script', 'style', 'noscript', 'template', 'object', 'embed', 'applet', 'base', 'link', 'meta', 'title', 'head',
        'form', 'button', 'textarea', 'select', 'option', 'svg', 'math', 'frame', 'frameset', 'xml', 'audio', 'video',
        'source', 'track', 'canvas', 'dialog', 'portal',
    ]);

    /** Atributos aceitos em qualquer tag permitida (além de data-* e aria-*) */
    define('DTEXT_GLOBAL_ATTRS', ['class', 'style', 'title', 'dir', 'lang', 'id', 'hidden', 'role', 'tabindex']);

    /** Tag permitida => atributos próprios aceitos */
    define('DTEXT_TAGS', [
        'p' => [], 'div' => [], 'span' => [], 'br' => [], 'hr' => [], 'wbr' => [],
        'b' => [], 'strong' => [], 'i' => [], 'em' => [], 'u' => [], 's' => [], 'strike' => [], 'del' => [], 'ins' => [],
        'sub' => [], 'sup' => [], 'mark' => [], 'small' => [], 'big' => [],
        'code' => [], 'kbd' => [], 'samp' => [], 'var' => [], 'pre' => [], 'blockquote' => ['cite'], 'q' => ['cite'],
        'cite' => [], 'abbr' => [], 'dfn' => [], 'time' => ['datetime'],
        'h1' => [], 'h2' => [], 'h3' => [], 'h4' => [], 'h5' => [], 'h6' => [], 'address' => [],
        'ul' => ['type'], 'ol' => ['start', 'type', 'reversed'], 'li' => ['value'], 'dl' => [], 'dt' => [], 'dd' => [],
        'a' => ['href', 'target', 'rel', 'name', 'download'],
        'img' => ['src', 'alt', 'width', 'height', 'loading'],
        'figure' => [], 'figcaption' => [], 'picture' => [],
        'table' => ['border', 'cellpadding', 'cellspacing', 'width', 'align'], 'caption' => [], 'colgroup' => ['span'],
        'col' => ['span', 'width'], 'thead' => [], 'tbody' => [], 'tfoot' => [], 'tr' => [],
        'td' => ['colspan', 'rowspan', 'width', 'align', 'valign'], 'th' => ['colspan', 'rowspan', 'scope', 'width', 'align', 'valign'],
        'details' => ['open'], 'summary' => [],
        'input' => ['type', 'checked', 'disabled'],
        'iframe' => ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'loading', 'referrerpolicy', 'title'],
        'font' => ['color', 'face', 'size'],
        'section' => [], 'article' => [], 'header' => [], 'footer' => [], 'aside' => [], 'main' => [], 'nav' => [], 'center' => [],
    ]);

    /** data-* que guardam endereços (visualizador da galeria) */
    define('DTEXT_URL_DATA_ATTRS', ['data-thumb', 'data-src', 'data-url', 'data-href', 'data-full']);

    /**
     * Endereço seguro? Devolve o endereço (aparado) ou null se for perigoso.
     */
    function dtext_safe_url(string $url, string $tag = 'a'): ?string
    {
        // remove caracteres de controle e espaços que o navegador ignora (ex.: "java\tscript:")
        $v = preg_replace('/[\x00-\x20\x7f]|\xc2[\x80-\x9f]/', '', $url);
        if ($v === '' || $v === null) {
            return '';
        }
        if (preg_match('~^(https?:|mailto:|tel:|#|/|\./|\.\./|\?)~i', $v)) {
            return trim($url);
        }
        if ($tag === 'img' && preg_match('~^data:image/(png|jpe?g|gif|webp|avif);~i', $v)) {
            return trim($url);
        }
        if (($tag === 'img' || $tag === 'a') && preg_match('~^blob:~i', $v)) {
            return trim($url);
        }
        // sem esquema (ex.: "imagens/foto.jpg"): relativo
        if (!preg_match('~^[a-z][a-z0-9+.\-]*:~i', $v)) {
            return trim($url);
        }
        return null;
    }

    /**
     * Limpa um atributo style. Sem nada perigoso, devolve como veio.
     */
    function dtext_safe_style(string $css): string
    {
        $all = array_filter(explode(';', $css), function ($d) {
            return trim($d) !== '';
        });
        $kept = array_filter($all, function ($decl) {
            $d = trim($decl);
            if (strpos($d, ':') === false) {
                return false;
            }
            // entidades/escapes CSS usados para esconder palavras (ex.: "j\61vascript")
            $plain = preg_replace('/\\\\[0-9a-f]{1,6}\s?|\\\\/i', '', html_entity_decode($d, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
            if (preg_match('~expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|@import|</?\w~i', $plain)) {
                return false;
            }
            if (preg_match('~^position\s*:\s*(fixed|sticky)~i', $plain)) {
                return false;
            }
            if (preg_match('~url\s*\(~i', $plain) && !preg_match('~url\s*\(\s*[\'"]?(https?:|data:image/)~i', $plain)) {
                return false;
            }
            if (preg_match('~^(mso-|tab-stops|text-autospace|layout-grid|page:)~i', $plain)) {
                return false;
            }
            return true;
        });
        if (count($kept) === count($all)) {
            return trim($css);
        }
        return implode('; ', array_map('trim', $kept));
    }

    /**
     * Limpa o HTML vindo do editor (ou de qualquer lugar).
     *
     * @param string $html
     * @param array  $opts ['allowTags' => ['tag' => ['atributo', ...]], 'denyTags' => ['tag', ...]]
     */
    function dtext_sanitize(string $html, array $opts = []): string
    {
        if (trim($html) === '') {
            return '';
        }
        $root = dtext_parse_html($html, $doc);
        if (!$root) {
            // não deu para interpretar: nenhum HTML passa
            return htmlspecialchars(strip_tags($html), ENT_QUOTES, 'UTF-8');
        }
        dtext_sanitize_node($root, $opts);
        return dtext_inner_html($root);
    }

    /**
     * Interpreta um trecho de HTML (UTF-8) e devolve o elemento que o contém.
     * @param DOMDocument|null $doc (saída)
     */
    function dtext_parse_html(string $html, &$doc = null): ?DOMElement
    {
        // invalida bytes UTF-8 quebrados antes de entregar ao libxml
        if (function_exists('mb_convert_encoding')) {
            $html = mb_convert_encoding($html, 'UTF-8', 'UTF-8');
        }
        $doc = new DOMDocument('1.0', 'UTF-8');
        $prev = libxml_use_internal_errors(true);
        $ok = $doc->loadHTML(
            '<!DOCTYPE html><html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"></head>'
            . '<body><div id="dtext-sanitize-root">' . $html . '</div></body></html>',
            LIBXML_NONET | LIBXML_COMPACT | (defined('LIBXML_HTML_NODEFDTD') ? LIBXML_HTML_NODEFDTD : 0)
        );
        libxml_clear_errors();
        libxml_use_internal_errors($prev);
        if (!$ok) {
            return null;
        }
        $root = $doc->getElementById('dtext-sanitize-root');
        if (!$root) {
            $xp = new DOMXPath($doc);
            $list = $xp->query('//div[@id="dtext-sanitize-root"]');
            $root = $list && $list->length ? $list->item(0) : null;
        }
        return $root instanceof DOMElement ? $root : null;
    }

    /** HTML dos filhos de um elemento, em UTF-8 */
    function dtext_inner_html(DOMNode $node): string
    {
        $out = '';
        foreach ($node->childNodes as $child) {
            $out .= $node->ownerDocument->saveHTML($child);
        }
        return $out;
    }

    /** Desembrulha um elemento (os filhos ficam no lugar dele) */
    function dtext_unwrap(DOMNode $el): void
    {
        $parent = $el->parentNode;
        if (!$parent) {
            return;
        }
        while ($el->firstChild) {
            $parent->insertBefore($el->firstChild, $el);
        }
        $parent->removeChild($el);
    }

    /** Sanitiza a árvore no lugar (o próprio $parent é mantido) */
    function dtext_sanitize_node(DOMNode $parent, array $opts = []): void
    {
        $extra = isset($opts['allowTags']) && is_array($opts['allowTags']) ? $opts['allowTags'] : [];
        $deny = isset($opts['denyTags']) && is_array($opts['denyTags']) ? array_map('strtolower', $opts['denyTags']) : [];

        $child = $parent->firstChild;
        while ($child) {
            $next = $child->nextSibling;
            if ($child instanceof DOMComment || $child instanceof DOMProcessingInstruction || $child instanceof DOMCdataSection) {
                $parent->removeChild($child);
            } elseif ($child instanceof DOMElement) {
                $tag = strtolower($child->nodeName);
                $allowed = DTEXT_TAGS[$tag] ?? ($extra[$tag] ?? null);
                if (in_array($tag, DTEXT_DROP_TAGS, true) || in_array($tag, $deny, true)) {
                    $parent->removeChild($child);
                } elseif ($allowed === null) {
                    // tag desconhecida (o:p, custom…): fica o conteúdo, já limpo
                    dtext_sanitize_node($child, $opts);
                    dtext_unwrap($child);
                } elseif ($tag === 'iframe' && !preg_match('~^https://(www\.)?(youtube-nocookie\.com|youtube\.com)/embed/~i', $child->getAttribute('src'))) {
                    $parent->removeChild($child);
                } elseif ($tag === 'input' && strtolower($child->getAttribute('type')) !== 'checkbox') {
                    $parent->removeChild($child);
                } else {
                    dtext_clean_attrs($child, $tag, $allowed);
                    if ($tag === 'img' && $child->getAttribute('src') === '') {
                        $parent->removeChild($child);
                    } else {
                        if ($tag === 'input') {
                            // caixa da lista de tarefas: no site é só leitura
                            $child->setAttribute('disabled', '');
                        }
                        dtext_sanitize_node($child, $opts);
                    }
                }
            }
            $child = $next;
        }
    }

    function dtext_clean_attrs(DOMElement $el, string $tag, array $allowed): void
    {
        $names = [];
        foreach ($el->attributes as $a) {
            $names[] = $a->nodeName;
        }
        foreach ($names as $name) {
            $n = strtolower($name);
            $value = $el->getAttribute($name);
            $keep = in_array($n, DTEXT_GLOBAL_ATTRS, true) || in_array($n, $allowed, true) || preg_match('/^(data|aria)-[\w\-]+$/', $n);
            if (strpos($n, 'on') === 0 || in_array($n, ['srcdoc', 'formaction', 'xmlns', 'contenteditable'], true) || strpos($n, ':') !== false) {
                $keep = false;
            }
            if (!$keep) {
                $el->removeAttribute($name);
                continue;
            }
            if ($n === 'style') {
                $st = dtext_safe_style($value);
                if ($st === '') {
                    $el->removeAttribute($name);
                } elseif ($st !== $value) {
                    $el->setAttribute($name, $st);
                }
            } elseif ($n === 'class') {
                $cls = implode(' ', array_filter(preg_split('/\s+/', $value), function ($c) {
                    return $c !== '' && stripos($c, 'Mso') !== 0;
                }));
                if ($cls === '') {
                    $el->removeAttribute($name);
                } elseif ($cls !== $value) {
                    $el->setAttribute($name, $cls);
                }
            } elseif ($n === 'href' || $n === 'src' || $n === 'cite' || in_array($n, DTEXT_URL_DATA_ATTRS, true)) {
                $safe = dtext_safe_url($value, $n === 'src' || in_array($n, DTEXT_URL_DATA_ATTRS, true) ? 'img' : 'a');
                if ($safe === null) {
                    $el->removeAttribute($name);
                }
            } elseif (strpos($n, 'data-') === 0 && preg_match('~javascript:|vbscript:|<\s*script~i', $value)) {
                $el->removeAttribute($name);
            }
        }
        if ($tag === 'a' && $el->getAttribute('target') === '_blank') {
            $rel = preg_split('/\s+/', trim($el->getAttribute('rel')), -1, PREG_SPLIT_NO_EMPTY);
            if (!in_array('noopener', $rel, true)) {
                $rel[] = 'noopener';
            }
            $el->setAttribute('rel', implode(' ', $rel));
        }
    }

    /**
     * Contagem igual à da barra de status do editor: só o texto da notícia
     * (galeria, vídeo, arquivo e a aspa decorativa não contam).
     *
     * @return array{words:int, chars:int, charsNoSpaces:int, html:int}
     */
    function dtext_text_stats(string $html): array
    {
        $result = ['words' => 0, 'chars' => 0, 'charsNoSpaces' => 0, 'html' => strlen($html)];
        $root = dtext_parse_html($html, $doc);
        if (!$root) {
            return $result;
        }
        $xp = new DOMXPath($doc);
        $skip = $xp->query('.//*[contains(concat(" ", normalize-space(@class), " "), " dt-gallery ")'
            . ' or contains(concat(" ", normalize-space(@class), " "), " dt-video ")'
            . ' or contains(concat(" ", normalize-space(@class), " "), " dt-file ")'
            . ' or contains(concat(" ", normalize-space(@class), " "), " dt-pullquote-mark ")'
            . ' or self::script or self::style]', $root);
        $remove = [];
        foreach ($skip as $n) {
            $remove[] = $n;
        }
        foreach ($remove as $n) {
            if ($n->parentNode) {
                $n->parentNode->removeChild($n);
            }
        }
        // quebra de linha depois de cada bloco (palavras de parágrafos vizinhos não se juntam)
        $blocks = $xp->query('.//p|.//h1|.//h2|.//h3|.//h4|.//h5|.//h6|.//li|.//blockquote|.//pre|.//td|.//th|.//figcaption|.//summary|.//div|.//br', $root);
        foreach ($blocks as $b) {
            $b->appendChild($doc->createTextNode("\n"));
        }
        $text = str_replace(["\u{FEFF}", "\u{00A0}"], ['', ' '], $root->textContent);
        $words = 0;
        foreach (preg_split('/\s+/u', $text, -1, PREG_SPLIT_NO_EMPTY) as $w) {
            if (preg_match('/[\p{L}\p{N}]/u', $w)) {
                $words++;
            }
        }
        $oneLine = trim(preg_replace('/\s+/u', ' ', $text));
        $result['words'] = $words;
        $result['chars'] = mb_strlen($oneLine, 'UTF-8');
        $result['charsNoSpaces'] = mb_strlen(preg_replace('/\s+/u', '', $text), 'UTF-8');
        return $result;
    }
}
