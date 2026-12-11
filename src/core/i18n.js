/**
 * Internacionalização.
 *
 * As chaves são o texto em inglês: editor.i18n('Bold') -> 'Negrito'.
 * Parâmetros: editor.i18n('Chars: %d', 10) -> 'Caracteres: 10'.
 */
(function (DText) {
	'use strict';

	var i18n = {
		/** 'pt-BR' -> 'pt_br' */
		normalize: function (code) {
			return String(code || '')
				.trim()
				.toLowerCase()
				.replace('-', '_');
		},

		/** Escolhe o idioma disponível mais próximo do pedido */
		resolve: function (requested, fallback) {
			var code = i18n.normalize(requested);

			if (!code || code === 'auto') {
				var docLang = document.documentElement.getAttribute('lang');
				code = i18n.normalize(docLang || (navigator.languages && navigator.languages[0]) || navigator.language);
			}

			if (DText.lang[code]) {
				return code;
			}

			// 'pt' -> 'pt_br';  'en_us' -> 'en'
			var base = code.split('_')[0];
			if (DText.lang[base]) {
				return base;
			}
			var similar = Object.keys(DText.lang).filter(function (k) {
				return k.split('_')[0] === base;
			})[0];
			if (similar) {
				return similar;
			}

			fallback = i18n.normalize(fallback);
			return DText.lang[fallback] ? fallback : 'en';
		},

		/**
		 * Traduz `key` para `lang`, consultando primeiro as sobrescritas (overrides).
		 */
		translate: function (key, params, lang, overrides) {
			var text = key;
			var own = overrides && overrides[lang];
			if (own && Object.prototype.hasOwnProperty.call(own, key)) {
				text = own[key];
			} else if (DText.lang[lang] && Object.prototype.hasOwnProperty.call(DText.lang[lang], key)) {
				text = DText.lang[lang][key];
			}
			if (params && params.length) {
				text = DText.utils.format.apply(null, [text].concat(params));
			}
			return text;
		}
	};

	/** Registra ou completa um idioma */
	i18n.add = function (code, dict) {
		code = i18n.normalize(code);
		DText.lang[code] = Object.assign(DText.lang[code] || {}, dict);
	};

	DText.i18n = i18n;
})(window.DText);
