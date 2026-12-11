/**
 * Plugin "cleanhtml": limpeza e sanitização do HTML (fase 6).
 *
 * Proteção contra XSS por lista de permissões: só passam as tags e os atributos conhecidos; endereços só http(s), mailto, tel,
 * relativos e âncoras (imagens também aceitam data:image e blob:). Scripts, estilos, formulários, SVG, eventos on* e
 * javascript: são removidos. Iframes só do YouTube (o vídeo inserido pelo editor).
 *
 *   DText.clean.sanitize(html)             // string → string segura (mantém a formatação)
 *   DText.clean.sanitize(html, {mode: 'clean'})  // estrutura apenas: sem style/class/id/font/span
 *   DText.clean.word(html)                 // limpa o HTML colado do Word (classes Mso, listas, comentários)
 *   DText.clean.isWord(html)
 *   DText.clean.textToHtml(texto)          // texto puro → parágrafos
 *
 * No editor: o valor recebido (editor.value = …, textarea inicial) é sanitizado (opção cleanHTML.sanitize, padrão true)
 * e o HTML salvo nunca leva <script>, on* ou javascript:.
 *
 * Abordagem pesquisada na internet (listas de permissões como as do DOMPurify / OWASP), organizada por Danilo Tomaz.
 */
(function (DText) {
	'use strict';

	var dom = DText.dom;

	DText.config.define({
		cleanHTML: {
			sanitize: true,
			// tags extras permitidas: { tag: ['atributo', …] }
			allowTags: null,
			// tags removidas com o conteúdo, além das padrão
			denyTags: null
		}
	});

	// removidas com todo o conteúdo
	var DROP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OBJECT|EMBED|APPLET|BASE|LINK|META|TITLE|HEAD|FORM|BUTTON|TEXTAREA|SELECT|OPTION|SVG|MATH|FRAME|FRAMESET|XML|AUDIO|VIDEO|SOURCE|TRACK|CANVAS|DIALOG|PORTAL)$/;

	var GLOBAL_ATTRS = ['class', 'style', 'title', 'dir', 'lang', 'id', 'contenteditable', 'hidden', 'role', 'tabindex'];

	// tag → atributos próprios permitidos
	var TAGS = {
		p: [], div: [], span: [], br: [], hr: [], wbr: [],
		b: [], strong: [], i: [], em: [], u: [], s: [], strike: [], del: [], ins: [], sub: [], sup: [], mark: [], small: [], big: [],
		code: [], kbd: [], samp: [], var: [], pre: [], blockquote: ['cite'], q: ['cite'], cite: [], abbr: [], dfn: [], time: ['datetime'],
		h1: [], h2: [], h3: [], h4: [], h5: [], h6: [], address: [],
		ul: ['type'], ol: ['start', 'type', 'reversed'], li: ['value'], dl: [], dt: [], dd: [],
		a: ['href', 'target', 'rel', 'name', 'download'],
		img: ['src', 'alt', 'width', 'height', 'loading'],
		figure: [], figcaption: [], picture: [],
		table: ['border', 'cellpadding', 'cellspacing', 'width', 'align'], caption: [], colgroup: ['span'], col: ['span', 'width'],
		thead: [], tbody: [], tfoot: [], tr: [], td: ['colspan', 'rowspan', 'width', 'align', 'valign'], th: ['colspan', 'rowspan', 'scope', 'width', 'align', 'valign'],
		details: ['open'], summary: [],
		input: ['type', 'checked', 'disabled'],
		iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'frameborder', 'loading', 'referrerpolicy', 'title'],
		font: ['color', 'face', 'size'],
		section: [], article: [], header: [], footer: [], aside: [], main: [], nav: [], center: []
	};

	// no modo "clean" (só estrutura) estas tags são desembrulhadas
	var CLEAN_UNWRAP = /^(SPAN|FONT|SMALL|BIG|CENTER|SECTION|ARTICLE|HEADER|FOOTER|ASIDE|MAIN|NAV|INS|ABBR|DFN|TIME|PICTURE|COLGROUP|COL)$/;

	var IFRAME_OK = /^https:\/\/(www\.)?(youtube-nocookie\.com|youtube\.com)\/embed\//i;

	function safeUrl(url, tag) {
		var v = String(url || '').replace(/[\u0000- \u007f-\u009f]/g, '');
		if (!v) {
			return '';
		}
		if (/^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/|\?)/i.test(v)) {
			return url.trim();
		}
		if (tag === 'img' && /^data:image\/(png|jpe?g|gif|webp|avif);/i.test(v)) {
			return url.trim();
		}
		if ((tag === 'img' || tag === 'a') && /^blob:/i.test(v)) {
			return url.trim();
		}
		// sem esquema (ex.: "imagens/foto.jpg"): relativo
		if (!/^[a-z][a-z0-9+.\-]*:/i.test(v)) {
			return url.trim();
		}
		return null;
	}

	/** Limpa um atributo style: tira declarações perigosas */
	function safeStyle(css, dropMso) {
		var all = String(css || '').split(';');
		var kept = all.filter(function (decl) {
			var d = decl.trim();
			if (!d || d.indexOf(':') === -1) {
				return false;
			}
			if (/expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding|@import|<\/?\w/i.test(d)) {
				return false;
			}
			// conteúdo fixo na tela poderia cobrir o site (ex.: falso aviso de login)
			if (/^position\s*:\s*(fixed|sticky)/i.test(d)) {
				return false;
			}
			if (/url\s*\(/i.test(d) && !/url\s*\(\s*['"]?(https?:|data:image\/)/i.test(d)) {
				return false;
			}
			if (dropMso && /^(mso-|tab-stops|text-autospace|layout-grid|page:)/i.test(d)) {
				return false;
			}
			return true;
		});
		// nada removido: devolve como veio (não altera o HTML à toa)
		if (kept.length === all.filter(function (d) { return d.trim(); }).length) {
			return String(css || '').trim();
		}
		return kept.map(function (d) {
			return d.trim();
		}).join('; ');
	}

	/** Sanitiza uma árvore DOM no lugar (root não é removido) */
	function sanitizeNode(root, opts) {
		opts = opts || {};
		var clean = opts.mode === 'clean';
		var extra = opts.allowTags || {};
		var deny = opts.denyTags ? new RegExp('^(' + opts.denyTags.join('|') + ')$', 'i') : null;

		var walk = function (parent) {
			var child = parent.firstChild;
			while (child) {
				var next = child.nextSibling;
				if (child.nodeType === 8 || child.nodeType === 7 || child.nodeType === 4) {
					parent.removeChild(child); // comentários, <?xml>, CDATA
				} else if (child.nodeType === 1) {
					var name = child.nodeName.toUpperCase();
					var tag = name.toLowerCase();
					var allowed = TAGS[tag] || extra[tag];
					if (DROP.test(name) || (deny && deny.test(name))) {
						parent.removeChild(child);
					} else if (!allowed || (clean && CLEAN_UNWRAP.test(name))) {
						// tag desconhecida (o:p, w:sdt, custom…): fica o conteúdo
						walk(child);
						dom.unwrap(child);
					} else if (tag === 'iframe' && !IFRAME_OK.test(child.getAttribute('src') || '')) {
						parent.removeChild(child);
					} else if (tag === 'input' && String(child.getAttribute('type')).toLowerCase() !== 'checkbox') {
						parent.removeChild(child);
					} else {
						cleanAttrs(child, tag, allowed, clean);
						if (tag === 'a' || tag === 'img') {
							var attr = tag === 'a' ? 'href' : 'src';
							if (child.hasAttribute(attr) && safeUrl(child.getAttribute(attr), tag) === null) {
								child.removeAttribute(attr);
							}
							if (tag === 'img' && !child.getAttribute('src')) {
								parent.removeChild(child);
								child = next;
								continue;
							}
						}
						walk(child);
					}
				}
				child = next;
			}
		};
		walk(root);
		return root;
	}

	function cleanAttrs(el, tag, allowed, clean) {
		Array.prototype.slice.call(el.attributes).forEach(function (a) {
			var n = a.name.toLowerCase();
			var keep;
			if (clean) {
				// estrutura: links, imagens, tabelas e listas mantêm o essencial
				keep = allowed.indexOf(n) !== -1 && ['width', 'height', 'align', 'valign', 'border', 'cellpadding', 'cellspacing', 'face', 'color', 'size'].indexOf(n) === -1;
			} else {
				keep = GLOBAL_ATTRS.indexOf(n) !== -1 || allowed.indexOf(n) !== -1 || /^(data|aria)-[\w\-]+$/.test(n);
			}
			if (/^on/.test(n) || n === 'srcdoc' || n === 'formaction' || n === 'xmlns' || n.indexOf(':') !== -1) {
				keep = false;
			}
			if (!keep) {
				el.removeAttribute(a.name);
				return;
			}
			if (n === 'style') {
				var st = safeStyle(a.value, true);
				if (st) {
					el.setAttribute('style', st);
				} else {
					el.removeAttribute('style');
				}
			} else if (n === 'class') {
				// classes do Word não servem fora dele
				var cls = a.value.split(/\s+/).filter(function (c) {
					return c && !/^Mso/i.test(c);
				}).join(' ');
				if (cls) {
					el.setAttribute('class', cls);
				} else {
					el.removeAttribute('class');
				}
			} else if (/^data-/.test(n) && /javascript:|vbscript:|<\s*script/i.test(a.value)) {
				el.removeAttribute(a.name);
			}
		});
		if (tag === 'a' && el.getAttribute('target') === '_blank') {
			var rel = (el.getAttribute('rel') || '').split(/\s+/).filter(Boolean);
			if (rel.indexOf('noopener') === -1) {
				rel.push('noopener');
			}
			el.setAttribute('rel', rel.join(' '));
		}
	}

	/** Converte HTML em fragmento sem executar nada (documento inerte) */
	function parse(html) {
		var doc = document.implementation.createHTMLDocument('');
		doc.body.innerHTML = String(html || '');
		return doc.body;
	}

	function sanitize(html, opts) {
		return sanitizeNode(parse(html), opts).innerHTML;
	}

	/* ------------------------------------------------------------------ */
	/* Word                                                                */
	/* ------------------------------------------------------------------ */

	function isWord(html) {
		return /class="?Mso|urn:schemas-microsoft-com:office|<meta[^>]+Word\.Document|mso-list:|<o:p>|xmlns:w=/i.test(String(html || ''));
	}

	/** Listas do Word são parágrafos com mso-list; viram <ul>/<ol> (com níveis) */
	function wordLists(body) {
		var doc = body.ownerDocument;
		var paras = Array.prototype.slice.call(body.querySelectorAll('p'));
		var stack = []; // [{list, level}]
		var lastPara = null;
		paras.forEach(function (p) {
			var style = p.getAttribute('style') || '';
			var m = /mso-list:\s*l(\d+)\s+level(\d+)/i.exec(style);
			var isListPara = m || /MsoListParagraph/i.test(p.className);
			if (!isListPara || !m) {
				stack = [];
				lastPara = null;
				return;
			}
			var level = parseInt(m[2], 10);
			// marcador: span com mso-list:Ignore (ou comentário condicional já removido)
			var marker = '';
			var ign = p.querySelector('[style*="mso-list"]');
			if (ign && /ignore/i.test(ign.getAttribute('style'))) {
				marker = ign.textContent.replace(/\s| /g, '');
				dom.remove(ign);
			}
			var ordered = /^(\(?[0-9]+|[a-z]|[ivxlc]+)[.)]$/i.test(marker);
			if ((lastPara && p.previousElementSibling !== lastPara) || (stack.length && stack[0].lid !== m[1])) {
				stack = [];
			}
			while (stack.length && stack[stack.length - 1].level > level) {
				stack.pop();
			}
			var top = stack[stack.length - 1];
			if (!top || top.level < level) {
				var list = doc.createElement(ordered ? 'ol' : 'ul');
				if (top) {
					var lastLi = top.list.lastElementChild;
					(lastLi || top.list).appendChild(list);
				} else {
					p.parentNode.insertBefore(list, p);
				}
				top = { list: list, level: level, lid: m[1] };
				stack.push(top);
			}
			var li = doc.createElement('li');
			while (p.firstChild) {
				li.appendChild(p.firstChild);
			}
			top.list.appendChild(li);
			lastPara = p;
			// o parágrafo vazio fica até o fim para medir a vizinhança; marca para remover
			p.setAttribute('data-dt-wordlist', '1');
		});
		Array.prototype.forEach.call(body.querySelectorAll('[data-dt-wordlist]'), dom.remove);
	}

	function word(html) {
		var src = String(html || '')
			// comentários condicionais <!--[if …]> … <![endif]--> (marcadores de lista ficam em <![if !supportLists]>)
			.replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, '')
			.replace(/<!\[if !supportLists\]>([\s\S]*?)<!\[endif\]>/gi, '$1')
			.replace(/<!\[(end)?if[^\]]*\]>/gi, '');
		// só o conteúdo entre os marcadores de fragmento, se houver
		var a = src.indexOf('<!--StartFragment-->');
		var b = src.indexOf('<!--EndFragment-->');
		if (a !== -1 && b > a) {
			src = src.slice(a + 20, b);
		}
		var body = parse(src);
		wordLists(body);
		sanitizeNode(body, {});
		// spans sem atributos e parágrafos vazios do Word
		Array.prototype.slice.call(body.querySelectorAll('span')).forEach(function (s) {
			if (!s.attributes.length) {
				dom.unwrap(s);
			}
		});
		Array.prototype.slice.call(body.querySelectorAll('p')).forEach(function (p) {
			if (!p.textContent.replace(/[\s ]/g, '') && !p.querySelector('img,br,table')) {
				dom.remove(p);
			}
		});
		// fontes padrão do Word não precisam ir para a notícia
		Array.prototype.forEach.call(body.querySelectorAll('[style]'), function (el) {
			var st = el.getAttribute('style').split(';').filter(function (d) {
				return d.trim() && !/^\s*(font-family|line-height|margin(-\w+)?|text-indent|text-align:\s*justify|font-size:\s*(11|12)(\.0)?pt)\s*:?/i.test(d);
			}).join(';');
			if (st.trim()) {
				el.setAttribute('style', st);
			} else {
				el.removeAttribute('style');
			}
		});
		Array.prototype.slice.call(body.querySelectorAll('span')).forEach(function (s) {
			if (!s.attributes.length) {
				dom.unwrap(s);
			}
		});
		return body.innerHTML.replace(/\s*\n\s*/g, ' ').trim();
	}

	/** Texto puro → HTML (linha em branco separa parágrafos; quebra simples vira <br>) */
	function textToHtml(text) {
		var esc = DText.utils.escapeHtml;
		var t = String(text || '').replace(/\r\n?/g, '\n');
		var paras = t.split(/\n{2,}/);
		if (paras.length === 1 && t.indexOf('\n') === -1) {
			return esc(t);
		}
		return paras.filter(function (p) {
			return p.trim() !== '';
		}).map(function (p) {
			return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
		}).join('');
	}

	DText.clean = {
		sanitize: sanitize,
		sanitizeNode: sanitizeNode,
		safeUrl: safeUrl,
		safeStyle: safeStyle,
		parse: parse,
		word: word,
		isWord: isWord,
		textToHtml: textToHtml
	};

	DText.plugins.add('cleanhtml', function (editor) {
		var o = function () {
			return DText.utils.extend({}, DText.defaults.cleanHTML, editor.o.cleanHTML || {});
		};
		// todo valor que entra no editor é sanitizado
		editor.events.on('beforeSetValue.dtclean', function (data) {
			var opt = o();
			if (opt.sanitize !== false) {
				data.value = sanitize(data.value, { allowTags: opt.allowTags, denyTags: opt.denyTags });
			}
		});
		// e o que sai também (defesa extra)
		editor.events.on('beforeGetValue.dtclean', function (clone) {
			Array.prototype.forEach.call(clone.querySelectorAll('script,style,object,embed,base,meta,link,form'), dom.remove);
			Array.prototype.forEach.call(clone.querySelectorAll('*'), function (el) {
				Array.prototype.slice.call(el.attributes).forEach(function (a) {
					if (/^on/i.test(a.name) || ((a.name === 'href' || a.name === 'src') && safeUrl(a.value, el.nodeName.toLowerCase()) === null)) {
						el.removeAttribute(a.name);
					}
				});
			});
		});
		return function () {
			editor.events.off('.dtclean');
		};
	});
})(window.DText);
