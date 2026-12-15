/**
 * DText.defaults — opções padrão. Plugins acrescentam as suas com DText.config.define({...}).
 * As opções do usuário em DText.make(el, opcoes) são mescladas por cima destas.
 */
(function (DText) {
	'use strict';

	DText.defaults = {
		/** Idioma da interface: 'auto' (usa <html lang> / navegador), 'pt_br', 'en' ... */
		language: 'auto',
		/** Idioma usado quando o detectado não existe */
		defaultLanguage: 'pt_br',
		/** Sobrescreve traduções: { pt_br: { 'Bold': 'Negrito' } } */
		i18n: {},

		/** 'default' | 'dark' | 'auto' (segue o sistema operacional) */
		theme: 'default',

		/** Largura do editor: número (px) ou string CSS. */
		width: 'auto',
		/** Altura: 'auto' cresce com o conteúdo; número (px) fixa a altura. */
		height: 'auto',
		minHeight: 200,
		maxHeight: null,
		minWidth: null,

		/** Classes extras para o contêiner e para a área de edição */
		className: '',
		editorClassName: '',
		/** Estilo inline aplicado à área de edição: { fontFamily: 'Arial' } */
		style: null,

		/** 'ltr' | 'rtl' | '' */
		direction: '',

		readonly: false,
		disabled: false,
		/** Comandos permitidos em modo somente leitura */
		allowCommandsInReadOnly: ['selectall', 'preview', 'print'],

		autofocus: false,
		/** Corretor ortográfico nativo do navegador */
		spellcheck: true,
		tabIndex: null,

		/** Tag usada para novos parágrafos */
		enter: 'p',

		/** Plugins */
		disablePlugins: [],
		extraPlugins: [],

		/** Barra de ferramentas (desenhada a partir da fase 2) */
		toolbar: true,
		/** Modo de toque (botões de 44 px, painéis na parte de baixo): 'auto' liga em celular e tablet; true | false força */
		touchMode: 'auto',
		buttons: [],
		removeButtons: [],
		extraButtons: [],
		/** Definições de botões: { nome: { icon, tooltip, command, exec, list, isActive, isDisabled } } */
		controls: {},

		/** Barra de status */
		statusbar: true,

		/** Atraso (ms) para sincronizar o textarea depois de uma alteração */
		syncDelay: 100,
		/** Dispara o evento nativo 'change' no textarea a cada sincronização (útil para scripts do CMS) */
		triggerChangeEvent: true,

		/** Handlers de eventos: { change: function (novo, antigo) {...} } */
		events: {}
	};

	DText.config = {
		/** Acrescenta/mescla opções padrão (uso pelos plugins) */
		define: function (opts) {
			DText.utils.extend(DText.defaults, opts);
			return DText.defaults;
		},

		/** Define (ou mescla) a definição de um botão */
		control: function (name, def) {
			DText.defaults.controls[name] = DText.utils.extend({}, DText.defaults.controls[name] || {}, def);
			return DText.defaults.controls[name];
		}
	};
})(window.DText);
