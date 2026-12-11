# DText

Editor de texto **WYSIWYG** para notícias, escrito em **JavaScript puro** (sem jQuery, sem frameworks, sem dependências),
com integração pronta para **PHP 7.4+**. Interface em português (e inglês), pensado para quem escreve notícias num CMS.

> Idealizado por **Danilo Tomaz**, construído com base em pesquisas na internet. Licença MIT.

## Recursos

- **Texto:** negrito, itálico, sublinhado, tachado, sobrescrito/subscrito, código, cores, marca-texto, fonte e tamanho,
  altura de linha, alinhamento, recuo, títulos, maiúsculas/minúsculas, copiar formatação, limpar formatação.
- **Listas:** com marcadores, numeradas e de tarefas (com caixas de seleção), em vários níveis (Tab / Shift+Tab).
- **Blocos de notícia:** citação em destaque, caixa de destaque, recolher/expandir, colunas (2 a 6), linha horizontal, símbolos.
- **Imagens:** inserir por envio ou URL, legenda, alinhamento com texto ao redor, largura por slider ou **arrastando as alças**,
  mover arrastando, envio direto arrastando fotos do computador ou colando um print.
- **Galeria de fotos** com capa, ordem, descrições e visualizador para o site público (`dtext-gallery.js`).
- **Vídeo do YouTube**, **arquivos** (PDF/ZIP para baixar), **links** e **âncoras** dentro da notícia.
- **Tabelas:** inserir pela grade, selecionar várias células, mesclar/dividir, inserir/excluir linhas e colunas,
  redimensionar colunas arrastando.
- **Colar do Word e de sites** com limpeza automática (ou perguntando: manter / limpar / só texto).
- **Buscar e substituir** (Ctrl+F / Ctrl+H), ignorando acentos.
- **Barra flutuante** ao selecionar texto.
- **Código-fonte** HTML formatado, **tela cheia**, **visualizar** com o layout do seu site (computador / tablet / celular), **imprimir**.
- **Barra de status:** caminho do cursor, palavras, caracteres, tempo de leitura; **limites** de caracteres/palavras.
- Desfazer/refazer, atalhos de teclado, tema claro/escuro, modo somente leitura.
- **Segurança:** o HTML é limpo no navegador **e no servidor** (`dtext_sanitize()` em PHP): sem scripts, eventos `on*`,
  `javascript:`, iframes de fora do YouTube, etc.

Funciona nos navegadores atuais (Chrome, Edge, Firefox, Safari). Não funciona no Internet Explorer.

## Instalação

### 1. Baixar

Baixe o ZIP da [página de versões (Releases)](../../releases) ou clone o repositório:

```bash
git clone https://github.com/danilotomazz/dtext.git
```

Para usar, só a pasta **`dist/`** é necessária (e a pasta `php/`, se o site for em PHP). Não é preciso compilar nada.

### 2. Usar numa página HTML

```html
<link rel="stylesheet" href="/assets/dtext/dist/dtext.css">
<script src="/assets/dtext/dist/dtext.js"></script>

<textarea id="conteudo" name="conteudo"><p>Texto inicial</p></textarea>

<script>
  var editor = DText.make('#conteudo', {
    language: 'pt_br',
    minHeight: 400,
    imageUploadUrl: '/assets/dtext/php/upload-imagem.php',   // opcional: envio de imagens
    fileUploadUrl: '/assets/dtext/php/upload-arquivo.php'    // opcional: envio de PDF/ZIP
  });
</script>
```

O `<textarea>` é atualizado sozinho, então o formulário envia o HTML normalmente. Também dá para ler e alterar o conteúdo
por código: `editor.value` / `editor.value = '<p>…</p>'`.

Ou direto de uma CDN, sem baixar nada (troque a versão, se quiser outra):

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/danilotomazz/dtext@v1.0.0/dist/dtext.css">
<script src="https://cdn.jsdelivr.net/gh/danilotomazz/dtext@v1.0.0/dist/dtext.js"></script>
```

### 3. Usar num CMS em PHP

```php
<?php require_once __DIR__ . '/assets/dtext/php/dtext.php'; ?>

<head>
  <?= dtext_assets('/assets/dtext') ?>
</head>

<form method="post">
  <textarea id="conteudo" name="conteudo"><?= htmlspecialchars($conteudo, ENT_QUOTES, 'UTF-8') ?></textarea>
  <?= dtext_init('#conteudo', ['language' => 'pt_br', 'minHeight' => 400]) ?>
  <button>Salvar</button>
</form>
```

Ao salvar, **sempre** limpe o HTML no servidor (o formulário pode ser enviado sem passar pelo editor):

```php
$html = dtext_sanitize($_POST['conteudo'] ?? '');
// opcional: mesma contagem da barra de status → ['words' => …, 'chars' => …]
$stats = dtext_text_stats($html);
```

Exemplo completo: [`examples/cms-exemplo.php`](examples/cms-exemplo.php).

### 4. Na página pública da notícia

Se usar galerias de fotos, inclua o visualizador (pequeno, independente do editor):

```html
<script src="/assets/dtext/dist/dtext-gallery.js" defer></script>
```

As imagens, colunas, caixas de destaque etc. já saem com estilos embutidos e aparecem certas mesmo sem o CSS do DText.

## Envio de imagens e arquivos

| Arquivo | Opção do editor | Recebe | Responde |
|---|---|---|---|
| `php/upload-imagem.php` | `imageUploadUrl` | JPG, PNG, GIF, WebP (campo `file`) | `{"url", "thumb", "width", "height"}` |
| `php/upload-arquivo.php` | `fileUploadUrl` | PDF e ZIP (campo `file`) | `{"url", "size"}` |

Os dois conferem o conteúdo real do arquivo (não só a extensão), criam nomes novos em pastas `ano/mês`, e o de imagens
regrava a foto (corrige a rotação de celular, reduz para no máximo 2560 px, remove metadados) e cria uma miniatura.

**Antes de publicar:** ative a autenticação do seu CMS no início dos dois arquivos (há um exemplo comentado) e ajuste as
constantes de pasta/URL. Sem isso, qualquer pessoa poderia enviar arquivos para o servidor.

Se o CMS já tem um gerenciador de imagens próprio, use a opção `imageBrowser` no lugar (veja `examples/fake-uploader.js`).

## Principais opções

| Opção | Padrão | Descrição |
|---|---|---|
| `language` | `'auto'` | idioma do navegador; `'pt_br'` ou `'en'` para fixar |
| `theme` | `'default'` | `'dark'` (escuro) ou `'auto'` (segue o sistema) |
| `height` / `minHeight` / `maxHeight` | — | altura da área de texto |
| `buttons` | (todos) | lista dos botões da barra; `'|'` separa grupos e `'\n'` quebra a linha |
| `placeholder` | `'Type something'` | texto que aparece com o editor vazio |
| `readonly` | `false` | somente leitura |
| `preview` | — | `{css: [...], style, template}` para visualizar com o layout do site (ver `examples/site-preview.js`) |
| `imageUploadUrl` / `imageUpload` | — | envio de imagens (URL do PHP ou função própria) |
| `imageMaxWidth` | `1920` | fotos maiores são reduzidas no navegador antes do envio |
| `fileUploadUrl` | — | envio de PDF/ZIP |
| `limitChars` / `limitWords` | — | limite de tamanho do texto |
| `pasteMode` | `'ask'` | colar de sites: `'ask'`, `'keep'`, `'clean'` ou `'text'` |
| `toolbarInline` | `true` | barra flutuante ao selecionar texto |

A lista completa de opções, comandos e eventos aparece no **playground** (abaixo), em "Opções do editor" e "Comandos registrados";
cada arquivo em `src/plugins/` também começa com a documentação do recurso.

## Atalhos

| Atalho | Ação |
|---|---|
| Ctrl+B / Ctrl+I / Ctrl+U | negrito / itálico / sublinhado |
| Ctrl+K | inserir link |
| Ctrl+Z / Ctrl+Y | desfazer / refazer |
| Ctrl+F / Ctrl+H | buscar / substituir |
| Ctrl+Shift+V | colar só o texto |
| Ctrl+Shift+U | código-fonte |
| Ctrl+Shift+F | tela cheia |
| Ctrl+P | imprimir |
| Tab / Shift+Tab | aumentar / diminuir nível da lista; próxima célula da tabela |

## Desenvolvimento

O código-fonte fica em `src/` (núcleo, interface, plugins, estilos e traduções), sem etapa de compilação para testar:

```bash
node tools/serve.js 8080
# abra http://localhost:8080/examples/playground.html
```

O **playground** traz exemplos prontos, a saída do HTML em tempo real, a lista de verificação de cada recurso
e um botão para alternar entre `src/` e o `dist/` gerado.

Para gerar a pasta `dist/` depois de mudar algo em `src/`:

```bash
node tools/build.js            # ou, no Windows: .\build.ps1
node tools/build.js --minify   # também gera dtext.min.js / dtext.min.css (usa esbuild via npx)
```

Ao criar um arquivo novo em `src/`, inclua-o em `src/files.json` (a ordem importa).

Testes da limpeza no servidor:

```bash
php php/tests/test-sanitize.php
```

A pasta `php/tests/` é só para desenvolvimento: **não** a envie para o servidor de produção.

## Estrutura

```
dist/        arquivos prontos para usar (dtext.js, dtext.css, dtext-gallery.js)
src/         código-fonte: core/, ui/, plugins/, icons/, css/, langs/, public/
php/         integração PHP: dtext.php, dtext-sanitize.php, upload-imagem.php, upload-arquivo.php
examples/    playground, exemplo simples e exemplo de CMS em PHP
tools/       servidor local e build multiplataforma
```

## Licença

[MIT](LICENSE) © 2026 Danilo Tomaz
