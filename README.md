# DText

Editor de texto **WYSIWYG** ("o que você vê é o que você obtém") para notícias, escrito em **JavaScript puro**
(sem jQuery, sem frameworks, sem dependências), com integração pronta para **PHP 7.4+**.
A interface é em português (e inglês) e foi pensada para quem escreve notícias num CMS.

Abra **https://danilotomazz.github.io/dtext/** e use o editor direto no navegador, sem instalar nada. A página traz uma
notícia de exemplo para editar e explica cada recurso, com botões que colocam exemplos prontos no editor.

> Idealizado por **Danilo Tomaz**. Licença MIT.

## Recursos

Todos os recursos abaixo podem ser testados no [playground](https://danilotomazz.github.io/dtext/).
Para ver o editor num formulário como o de um CMS, abra a página [Utilização](https://danilotomazz.github.io/dtext/utilizacao.html):
o que você cadastra nela aparece em [Notícias](https://danilotomazz.github.io/dtext/noticias.html) (fica guardado só no seu navegador).

### Escrever e formatar

- **Formatação do texto** — negrito, itálico, sublinhado, tachado, sobrescrito (x²), subscrito (H₂O) e código em linha
  (letra de máquina de escrever, para nomes de arquivos e comandos). Atalhos: `Ctrl+B`, `Ctrl+I`, `Ctrl+U`.
- **Títulos e parágrafos** — o botão "Tipo" transforma o parágrafo em Título 1 a 6, citação ou bloco de código,
  mostrando uma prévia de cada estilo.
- **Fonte, tamanho e espaçamento** — escolha a fonte, aumente ou diminua o texto com A+ / A−, digite um tamanho exato
  em px e ajuste a altura das linhas.
- **Maiúsculas/minúsculas** — converte o trecho selecionado para MAIÚSCULAS, minúsculas, Primeira Letra De Cada Palavra ou só a primeira letra da frase.
- **Cores e marca-texto** — cor do texto, cor de fundo e marca-texto amarelo para destacar números e informações importantes.
- **Copiar formatação** — copia o estilo de um trecho (cor, tamanho, negrito…) e aplica em outro com um clique,
  como o "pincel" dos editores de texto.
- **Limpar formatação** — tira todos os estilos do trecho selecionado, deixando só o texto.
- **Alinhamento e recuo** — esquerda, centro, direita e justificado; aumentar ou diminuir o recuo dos parágrafos.
- **Listas** — com marcadores, numeradas (vários estilos: 1, a, i…) e listas de tarefas com caixas de seleção.
  `Tab` desce um nível, `Shift+Tab` sobe e `Enter` numa linha vazia sai da lista.
- **Barra flutuante** — ao selecionar um trecho aparece logo acima uma barra pequena com negrito, itálico, sublinhado,
  tachado, link, código e limpar, sem precisar subir até a barra de ferramentas.
- **Teclado inteligente** — `Enter` no fim de um título cria um parágrafo normal; `Enter` numa linha vazia sai de listas,
  citações e caixas; `Shift+Enter` quebra a linha sem criar parágrafo novo; o texto sempre fica organizado em parágrafos.

### Blocos para notícias

- **Citação em destaque** — destaca uma frase da notícia em letras grandes, com aspas decorativas, autor, cor e linhas
  de acabamento à escolha.
- **Caixa de destaque** — caixas de informação, aviso, sucesso, perigo ou dica para datas, prazos e orientações.
  Clique na caixa para trocar o tipo ou o espaçamento interno.
- **Recolher / expandir** — esconde um conteúdo longo atrás de uma linha clicável, ótimo para editais, regulamentos
  e perguntas frequentes. O texto da linha também é editável.
- **Colunas** — divide um trecho em 2 a 6 colunas. No celular elas ficam uma embaixo da outra automaticamente.
- **Linha horizontal** — separa assuntos dentro da notícia.
- **Símbolos** — seletor de caracteres especiais (©, →, º, €, ½…) com busca por nome.

### Imagens, mídia e links

- **Imagens** — insira por envio do computador ou por endereço, com legenda e descrição para leitores de tela (alt).
  Alinhe à esquerda ou à direita com o texto ao redor, ou centralize.
- **Redimensionar e mover imagens** — clique na imagem e arraste as alças dos cantos para mudar o tamanho (em %, para
  se adaptar ao celular), ou use o controle deslizante. Arraste a foto para movê-la para outro ponto do texto.
- **Envio de fotos** — janela de envio no estilo da galeria: arraste várias fotos ou clique para escolher, veja a
  miniatura com barra de progresso e escreva a descrição de cada uma. Também dá para arrastar fotos direto para o texto
  ou colar um print de tela. Fotos muito grandes são reduzidas no navegador antes do envio.
- **Galeria de fotos** — monte uma galeria com nome, capa, ordem e descrição das fotos. Na notícia aparece só a capa com
  o número de fotos; ao clicar, abre um visualizador com setas, miniaturas e teclado (← → Esc).
- **Vídeo do YouTube** — cole o link do vídeo (normal, curto `youtu.be`, Shorts ou código de incorporação), com legenda
  e largura.
- **Arquivos para baixar** — anexe PDF ou ZIP com nome e descrição; na notícia aparece um cartão com o botão "Baixar".
- **Links** — selecione o texto e use `Ctrl+K`. Endereços digitados sem `https://` e e-mails são completados sozinhos.
  Clique num link para abrir, editar ou remover.
- **Âncoras** — marque um título ou parágrafo com o botão de âncora e crie links que levam o leitor direto até ele,
  como um sumário ou um "voltar ao topo". No campo de endereço do link, digite `#` para ver as âncoras da notícia.

### Tabelas

- **Inserir tabelas** — escolha o número de linhas e colunas passando o mouse sobre a grade, ou digitando os números.
- **Editar linhas e colunas** — clique numa célula para inserir linha acima/abaixo, coluna à esquerda/direita, ou
  excluir linha, coluna ou a tabela inteira. `Tab` passa para a próxima célula (na última, cria uma linha nova).
- **Selecionar várias células** — arraste o mouse de uma célula a outra (ou clique e use `Shift+clique`).
  `Delete` esvazia as células selecionadas.
- **Mesclar e dividir** — com várias células selecionadas, clique em "Mesclar células"; numa célula mesclada,
  "Dividir célula" desfaz.
- **Redimensionar colunas** — arraste a borda entre duas colunas para mudar a largura; a borda da direita muda a
  largura da tabela inteira.

### Produtividade

- **Colar do Word e de sites** — texto do Word chega limpo, mantendo listas, negritos e títulos. De sites, o DText
  pergunta se você quer manter a formatação, limpar ou colar só o texto. `Ctrl+Shift+V` cola só o texto.
- **Buscar e substituir** — `Ctrl+F` abre a busca, que destaca todos os resultados, mostra "2 de 5" e ignora acentos
  ("acao" encontra "Ação"). `Ctrl+H` abre o substituir: troque um a um ou tudo de uma vez.
- **Desfazer e refazer** — `Ctrl+Z` e `Ctrl+Y` desfazem e refazem a digitação e qualquer comando (mesclar células,
  inserir galeria, substituir tudo…).
- **Código-fonte** — veja e edite o HTML formatado, com números de linha (`Ctrl+Shift+U`). Ao voltar para o editor,
  o código passa pela mesma limpeza de segurança.
- **Tela cheia** — escreva sem distrações, com o texto numa coluna confortável de leitura (`Ctrl+Shift+F`, `Esc` sai).
- **Modo de toque** — em celular e tablet os botões ficam maiores, a barra acompanha a rolagem e o botão "…" abre um painel
  com o nome de cada ferramenta. Liga sozinho; use `touchMode: false` para desligar ou `true` para forçar. Se o site tem
  cabeçalho fixo, informe a altura dele no CSS: `--dt-toolbar-top: 64px`.
- **Visualizar** — veja a notícia como ficará publicada, no computador, tablet ou celular, com o CSS e a moldura do
  seu site. Também abre numa nova aba.
- **Imprimir** — `Ctrl+P` imprime a notícia já arrumada para o papel: recolhidos abertos, galeria em miniaturas,
  vídeos como imagem com o endereço e o endereço dos links entre parênteses.
- **Barra de status** — mostra onde está o cursor (ex.: corpo › parágrafo › negrito, com cada parte clicável), número de
  palavras e caracteres, tempo de leitura e, com texto selecionado, a contagem da seleção.
- **Limites de tamanho** — o site pode definir um limite de caracteres ou de palavras. O contador avisa quando está
  perto, impede passar do limite e bloqueia o envio do formulário se o texto passar.
- **Aparência** — tema claro, escuro ou automático (segue o sistema), modo somente leitura e barra de ferramentas que se
  adapta à largura da tela (botões que não cabem vão para o menu "…").

### Segurança

- **HTML sempre limpo** — scripts, eventos `on…`, links `javascript:`, estilos perigosos e vídeos que não sejam do
  YouTube são removidos no navegador e de novo no servidor, com a função PHP `dtext_sanitize()`.
- **Envios conferidos** — os arquivos PHP de envio conferem o conteúdo real de cada arquivo (não só a extensão),
  criam nomes novos e regravam as imagens, descartando metadados e código escondido.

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
<link rel="stylesheet" href="/assets/dtext/dist/dtext.css" />
<script src="/assets/dtext/dist/dtext.js"></script>

<textarea id="conteudo" name="conteudo"><p>Texto inicial</p></textarea>

<script>
  var editor = DText.make("#conteudo", {
    language: "pt_br",
    minHeight: 400,
    imageUploadUrl: "/assets/dtext/php/upload-imagem.php", // opcional: envio de imagens
    fileUploadUrl: "/assets/dtext/php/upload-arquivo.php", // opcional: envio de PDF/ZIP
  });
</script>
```

O `<textarea>` é atualizado sozinho, então o formulário envia o HTML normalmente. Também dá para ler e alterar o conteúdo
por código: `editor.value` / `editor.value = '<p>…</p>'`.

Ou direto de uma CDN, sem baixar nada (troque a versão, se quiser outra):

```html
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/gh/danilotomazz/dtext@v1.0.0/dist/dtext.css"
/>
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

| Arquivo                  | Opção do editor  | Recebe                             | Responde                              |
| ------------------------ | ---------------- | ---------------------------------- | ------------------------------------- |
| `php/upload-imagem.php`  | `imageUploadUrl` | JPG, PNG, GIF, WebP (campo `file`) | `{"url", "thumb", "width", "height"}` |
| `php/upload-arquivo.php` | `fileUploadUrl`  | PDF e ZIP (campo `file`)           | `{"url", "size"}`                     |

Os dois conferem o conteúdo real do arquivo (não só a extensão), criam nomes novos em pastas `ano/mês`, e o de imagens
regrava a foto (corrige a rotação de celular, reduz para no máximo 2560 px, remove metadados) e cria uma miniatura.

**Antes de publicar:** ative a autenticação do seu CMS no início dos dois arquivos (há um exemplo comentado) e ajuste as
constantes de pasta/URL. Sem isso, qualquer pessoa poderia enviar arquivos para o servidor.

Se o CMS já tem um gerenciador de imagens próprio, use a opção `imageBrowser` no lugar (veja `examples/fake-uploader.js`).

## Principais opções

| Opção                                | Padrão             | Descrição                                                                                             |
| ------------------------------------ | ------------------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `language`                           | `'auto'`           | idioma do navegador; `'pt_br'` ou `'en'` para fixar                                                   |
| `theme`                              | `'default'`        | `'dark'` (escuro) ou `'auto'` (segue o sistema)                                                       |
| `height` / `minHeight` / `maxHeight` | —                  | altura da área de texto                                                                               |
| `buttons`                            | (todos)            | lista dos botões da barra; `'                                                                         | '`separa grupos e`'\n'` quebra a linha |
| `placeholder`                        | `'Type something'` | texto que aparece com o editor vazio                                                                  |
| `readonly`                           | `false`            | somente leitura                                                                                       |
| `preview`                            | —                  | `{css: [...], style, template}` para visualizar com o layout do site (ver `examples/site-preview.js`) |
| `imageUploadUrl` / `imageUpload`     | —                  | envio de imagens (URL do PHP ou função própria)                                                       |
| `imageMaxWidth`                      | `1920`             | fotos maiores são reduzidas no navegador antes do envio                                               |
| `fileUploadUrl`                      | —                  | envio de PDF/ZIP                                                                                      |
| `limitChars` / `limitWords`          | —                  | limite de tamanho do texto                                                                            |
| `pasteMode`                          | `'ask'`            | colar de sites: `'ask'`, `'keep'`, `'clean'` ou `'text'`                                              |
| `toolbarInline`                      | `true`             | barra flutuante ao selecionar texto                                                                   |

A lista completa de opções, comandos e eventos aparece no **playground** (abaixo), em "Opções do editor" e "Comandos registrados";
cada arquivo em `src/plugins/` também começa com a documentação do recurso.

## Atalhos

| Atalho                   | Ação                                                         |
| ------------------------ | ------------------------------------------------------------ |
| Ctrl+B / Ctrl+I / Ctrl+U | negrito / itálico / sublinhado                               |
| Ctrl+K                   | inserir link                                                 |
| Ctrl+Z / Ctrl+Y          | desfazer / refazer                                           |
| Ctrl+F / Ctrl+H          | buscar / substituir                                          |
| Ctrl+Shift+V             | colar só o texto                                             |
| Ctrl+Shift+U             | código-fonte                                                 |
| Ctrl+Shift+F             | tela cheia                                                   |
| Ctrl+P                   | imprimir                                                     |
| Tab / Shift+Tab          | aumentar / diminuir nível da lista; próxima célula da tabela |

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
site/        estilo e scripts das páginas de demonstração (index, utilizacao, noticias, noticia)
examples/    playground, exemplo simples e exemplo de CMS em PHP
tools/       servidor local e build multiplataforma
```

## Licença

[MIT](LICENSE) © 2026 Danilo Tomaz
