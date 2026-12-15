/**
 * Definições padrão dos botões da toolbar (DText.defaults.controls) e a lista padrão `buttons`.
 *
 * Botões cujo `command` ainda não existe ficam ocultos: os nomes das fases seguintes
 * (fonte, cores, alinhamento, aspa decorativa, link, imagem...) já estão previstos aqui
 * e aparecem sozinhos quando o plugin correspondente registrar o comando.
 * Um plugin pode completar a definição: DText.config.control('forecolor', { popup: fn, split: true }).
 */
(function (DText) {
	'use strict';

	var control = DText.config.control;

	function simple(name, command, tooltip, icon) {
		control(name, { command: command, tooltip: tooltip, icon: icon || name });
	}

	// Fase 1 — formatação inline e blocos
	simple('bold', 'bold', 'Bold');
	simple('italic', 'italic', 'Italic');
	simple('underline', 'underline', 'Underline');
	simple('strikethrough', 'strikethrough', 'Strike through');
	simple('subscript', 'subscript', 'Subscript');
	simple('superscript', 'superscript', 'Superscript');
	simple('eraser', 'removeformat', 'Clear formatting');
	simple('selectall', 'selectall', 'Select all');

	control('paragraph', {
		command: 'formatblock',
		tooltip: 'Insert format block',
		icon: 'paragraph',
		text: 'Type', // rótulo fixo; o item atual aparece marcado na lista
		list: [
			{ value: 'p', label: 'Paragraph', tag: 'p' },
			{ value: 'h1', label: 'Heading 1', tag: 'h1' },
			{ value: 'h2', label: 'Heading 2', tag: 'h2' },
			{ value: 'h3', label: 'Heading 3', tag: 'h3' },
			{ value: 'h4', label: 'Heading 4', tag: 'h4' },
			{ value: 'h5', label: 'Heading 5', tag: 'h5' },
			{ value: 'h6', label: 'Heading 6', tag: 'h6' },
			{ value: 'blockquote', label: 'Quote', tag: 'blockquote' },
			{ value: 'pre', label: 'Code', tag: 'pre' }
		]
	});

	// Fase 3 — histórico
	simple('undo', 'undo', 'Undo');
	simple('redo', 'redo', 'Redo');

	// Fase 4 — formatação (ocultos até os comandos existirem)
	simple('font', 'fontname', 'Font family');
	simple('fontsize', 'fontsize', 'Font size');
	control('fontsizedown', { command: 'fontsize', value: 'decrease', tooltip: 'Decrease font size', icon: 'fontsizedown' });
	control('fontsizeup', { command: 'fontsize', value: 'increase', tooltip: 'Increase font size', icon: 'fontsizeup' });
	simple('forecolor', 'forecolor', 'Text color');
	simple('backcolor', 'backcolor', 'Background color');
	simple('highlight', 'highlight', 'Highlight');
	simple('code', 'inlinecode', 'Inline code');
	simple('changecase', 'changecase', 'Change case');
	simple('lineheight', 'lineheight', 'Line height');
	simple('ul', 'insertunorderedlist', 'Insert unordered list');
	simple('ol', 'insertorderedlist', 'Insert ordered list');
	simple('todolist', 'todolist', 'Task list');
	simple('outdent', 'outdent', 'Decrease indent');
	simple('indent', 'indent', 'Increase indent');
	simple('left', 'justifyleft', 'Align left');
	simple('center', 'justifycenter', 'Align center');
	simple('right', 'justifyright', 'Align right');
	simple('justify', 'justifyfull', 'Align justify');
	control('align', {
		command: 'justifyleft',
		tooltip: 'Align',
		icon: 'left',
		list: [
			{ value: 'left', label: 'Align left', icon: 'left', command: 'justifyleft' },
			{ value: 'center', label: 'Align center', icon: 'center', command: 'justifycenter' },
			{ value: 'right', label: 'Align right', icon: 'right', command: 'justifyright' },
			{ value: 'justify', label: 'Align justify', icon: 'justify', command: 'justifyfull' }
		]
	});
	simple('pullquote', 'pullquote', 'Pull quote');
	simple('callout', 'callout', 'Callout box');
	simple('columns', 'columns', 'Columns');
	simple('hr', 'inserthorizontalrule', 'Insert horizontal line');
	simple('symbols', 'symbols', 'Insert special character');
	simple('copyformat', 'copyformat', 'Copy format');

	// Fases 7 e 8 — inserções
	simple('link', 'link', 'Insert link');
	simple('image', 'image', 'Insert image');
	simple('gallery', 'gallery', 'Insert gallery');
	simple('video', 'video', 'Insert video');
	simple('file', 'file', 'Insert file');
	simple('table', 'inserttable', 'Insert table');

	// Fase 10 — modos
	simple('source', 'source', 'Source code');
	simple('fullsize', 'fullsize', 'Full size');
	simple('preview', 'preview', 'Preview');
	simple('print', 'print', 'Print');

	DText.config.define({
		// 2 linhas: 1ª = texto (tipo, fonte, estilo, cores); 2ª = parágrafo, listas, inserções e modos
		buttons: [
			'undo', 'redo', '|',
			'paragraph', 'font', 'fontsizedown', 'fontsizeup', 'fontsizepx', 'lineheight', '|',
			'bold', 'italic', 'underline', 'strikethrough', 'superscript', 'subscript', 'code', '|',
			'forecolor', 'backcolor', 'highlight', 'changecase', '|',
			'eraser', 'copyformat', 'classspan',
			'\n',
			'align', 'outdent', 'indent', '|',
			'ul', 'ol', 'todolist', '|',
			'image', 'gallery', 'video', 'file', 'link', 'anchor', 'table', '|',
			'pullquote', 'callout', 'collapse', 'columns', 'hr', 'symbols', '|',
			'search', 'preview', 'selectall', 'source', 'fullsize', 'print'
		],
		buttonsMD: [
			'undo', 'redo', '|', 'paragraph', 'fontsizedown', 'fontsizeup', '|', 'bold', 'italic', 'underline', '|',
			'forecolor', 'highlight', '\n', 'ul', 'ol', '|', 'align', '|', 'link', 'image', 'gallery', 'table', '|',
			'pullquote', '|', 'eraser', '|', 'preview', 'source', 'fullsize'
		],
		buttonsSM: ['paragraph', '|', 'bold', 'italic', '|', 'forecolor', '|', 'ul', 'ol', '|', 'link', 'image', 'gallery', '|', 'preview', 'fullsize'],
		buttonsXS: ['bold', 'italic', '|', 'paragraph', '|', 'link', 'image'],
		// Modo de toque: em ordem de importância, porque o fim da lista é o que vai para o painel "…"
		buttonsTouch: ['bold', 'italic', 'paragraph', 'link', 'image', 'undo', 'redo', 'ul', 'ol', 'forecolor', 'align', 'gallery', 'table', 'pullquote', 'preview'],
		touchGroups: [
			{ label: 'Text', buttons: [
				'bold', 'italic', 'underline', 'strikethrough', 'forecolor', 'backcolor', 'highlight', 'font', 'fontsize', 'fontsizepx',
				'fontsizedown', 'fontsizeup', 'changecase', 'superscript', 'subscript', 'code', 'classspan', 'copyformat', 'eraser'
			] },
			{ label: 'Paragraph', buttons: ['paragraph', 'align', 'left', 'center', 'right', 'justify', 'ul', 'ol', 'todolist', 'outdent', 'indent', 'lineheight'] },
			{ label: 'Insert', buttons: ['image', 'gallery', 'video', 'file', 'link', 'anchor', 'table', 'pullquote', 'callout', 'collapse', 'columns', 'hr', 'symbols'] },
			{ label: 'Tools', buttons: ['preview', 'search', 'selectall', 'source', 'fullsize', 'print'] }
		]
	});
})(window.DText);
