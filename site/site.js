/** Menu do celular (barra principal das páginas de demonstração). */
(function () {
	'use strict';
	var btn = document.querySelector('.menu-btn');
	var menu = document.querySelector('.menu');
	var set = function (open) {
		menu.classList.toggle('open', open);
		btn.setAttribute('aria-expanded', String(open));
	};
	btn.addEventListener('click', function () {
		set(!menu.classList.contains('open'));
	});
	menu.addEventListener('click', function (e) {
		if (e.target.closest('a')) {
			set(false);
		}
	});
	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && menu.classList.contains('open')) {
			set(false);
			btn.focus();
		}
	});
})();
