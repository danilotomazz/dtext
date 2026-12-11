/*!
 * DText — editor WYSIWYG em HTML, CSS e JavaScript puro.
 * Idealizado por Danilo Tomaz. Licença MIT.
 * Namespace global. Deve ser o primeiro arquivo carregado.
 */
(function (window) {
	'use strict';

	if (window.DText) {
		return;
	}

	window.DText = {
		version: '1.0.0',
		author: 'Danilo Tomaz',

		/** Instâncias ativas, por id */
		instances: {},

		/** Dicionários de idioma: DText.lang.pt_br = { 'Bold': 'Negrito', ... } */
		lang: {},

		/** Preenchidos pelos demais arquivos do núcleo */
		utils: null,
		dom: null,
		EventEmitter: null,
		defaults: null,
		plugins: null,
		icons: null,
		Editor: null
	};
})(window);
