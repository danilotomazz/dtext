/**
 * Banco de notícias da demonstração, guardado no navegador do visitante (IndexedDB). Num CMS real, isto é o servidor.
 *
 *   NoticiasStore.list()      → Promise<[noticia]>  (mais recente primeiro; inclui as programadas)
 *   NoticiasStore.get(id)     → Promise<noticia|null>
 *   NoticiasStore.save(n)     → Promise<id>         (sem n.id cria; com n.id altera)
 *   NoticiasStore.remove(id)
 *   NoticiasStore.examples()  recoloca as notícias de exemplo
 *   NoticiasStore.date(n) → Date    .isScheduled(n)    .dateText(n, comHora)    .cover(n) → {url, alt} | null
 *
 * noticia = { id, assunto, resumo, inclusao 'AAAA-MM-DD', publicacao 'AAAA-MM-DDTHH:mm' | '', categorias [], capa {url, alt} | null, html }
 *
 * Fotos e anexos enviados têm endereço blob:, que some ao fechar a página. Ao salvar, cada arquivo vai para a
 * tabela "midias" e o endereço vira dtmidia:ID; ao ler, volta a ser um endereço blob: válido.
 */
(function () {
	'use strict';

	var dbPromise = null;
	var urlToId = {}; // blob: → id da mídia já guardada
	var idToUrl = {};

	function wait(req) {
		return new Promise(function (resolve, reject) {
			req.onsuccess = function () { resolve(req.result); };
			req.onerror = function () { reject(req.error); };
		});
	}

	function done(tx) {
		return new Promise(function (resolve, reject) {
			tx.oncomplete = function () { resolve(); };
			tx.onerror = tx.onabort = function () { reject(tx.error); };
		});
	}

	function open() {
		if (!dbPromise) {
			dbPromise = new Promise(function (resolve, reject) {
				var created = false;
				var req = indexedDB.open('dtext-noticias', 1);
				req.onupgradeneeded = function () {
					created = true;
					req.result.createObjectStore('noticias', { keyPath: 'id' });
					req.result.createObjectStore('midias', { keyPath: 'id' });
				};
				req.onerror = function () { reject(req.error); };
				req.onsuccess = function () {
					var db = req.result;
					(created ? putExamples(db) : Promise.resolve()).then(function () { resolve(db); }, reject);
				};
			});
		}
		return dbPromise;
	}

	function putExamples(db) {
		var tx = db.transaction('noticias', 'readwrite');
		(window.NOTICIAS_EXEMPLO || []).forEach(function (n) {
			tx.objectStore('noticias').put(n);
		});
		return done(tx);
	}

	function newId() {
		return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
	}

	/** Troca os endereços blob: por dtmidia:ID. Devolve {text, blobs: [{id, blob}]} */
	function pack(text) {
		var urls = (text.match(/blob:[^"'\s<>)&\\]+/g) || []).filter(function (u, i, all) {
			return all.indexOf(u) === i;
		});
		return Promise.all(urls.map(function (u) {
			if (urlToId[u]) {
				return { url: u, id: urlToId[u] };
			}
			return fetch(u).then(function (r) { return r.blob(); }).then(function (blob) {
				return { url: u, id: newId(), blob: blob };
			});
		})).then(function (list) {
			list.forEach(function (m) {
				text = text.split(m.url).join('dtmidia:' + m.id);
			});
			return { text: text, media: list };
		});
	}

	function unpack(db, n) {
		var raw = JSON.stringify(n);
		var ids = (raw.match(/dtmidia:[a-z0-9]+/g) || []).map(function (x) { return x.slice(8); }).filter(function (id, i, all) {
			return all.indexOf(id) === i;
		});
		return Promise.all(ids.map(function (id) {
			if (idToUrl[id]) {
				return null;
			}
			return wait(db.transaction('midias').objectStore('midias').get(id)).then(function (m) {
				if (m && !idToUrl[id]) {
					idToUrl[id] = URL.createObjectURL(m.blob);
					urlToId[idToUrl[id]] = id;
				}
			});
		})).then(function () {
			return JSON.parse(raw.replace(/dtmidia:([a-z0-9]+)/g, function (all, id) { return idToUrl[id] || all; }));
		});
	}

	/** Apaga as mídias que nenhuma notícia usa mais */
	function sweep(db) {
		return wait(db.transaction('noticias').objectStore('noticias').getAll()).then(function (all) {
			var used = JSON.stringify(all);
			var tx = db.transaction('midias', 'readwrite');
			var st = tx.objectStore('midias');
			st.getAllKeys().onsuccess = function () {
				this.result.forEach(function (id) {
					if (used.indexOf('dtmidia:' + id) === -1) {
						st.delete(id);
						delete urlToId[idToUrl[id]];
						delete idToUrl[id];
					}
				});
			};
			return done(tx);
		});
	}

	function date(n) {
		// com hora: local; só a data: meio-dia, para não mudar de dia por causa do fuso
		return new Date(n.publicacao || n.inclusao + 'T12:00');
	}

	var Store = {
		list: function () {
			return open().then(function (db) {
				return wait(db.transaction('noticias').objectStore('noticias').getAll()).then(function (all) {
					all.sort(function (a, b) {
						return date(b) - date(a) || b.criada - a.criada;
					});
					return Promise.all(all.map(function (n) { return unpack(db, n); }));
				});
			});
		},

		get: function (id) {
			return open().then(function (db) {
				return wait(db.transaction('noticias').objectStore('noticias').get(id)).then(function (n) {
					return n ? unpack(db, n) : null;
				});
			});
		},

		save: function (n) {
			return open().then(function (db) {
				n.id = n.id || newId();
				n.criada = n.criada || Date.now();
				return pack(JSON.stringify(n)).then(function (p) {
					var tx = db.transaction(['noticias', 'midias'], 'readwrite');
					p.media.forEach(function (m) {
						if (m.blob) {
							tx.objectStore('midias').put({ id: m.id, blob: m.blob });
						}
					});
					tx.objectStore('noticias').put(JSON.parse(p.text));
					return done(tx).then(function () {
						p.media.forEach(function (m) {
							urlToId[m.url] = m.id;
							idToUrl[m.id] = idToUrl[m.id] || m.url;
						});
						return sweep(db);
					});
				}).then(function () {
					return n.id;
				});
			});
		},

		remove: function (id) {
			return open().then(function (db) {
				var tx = db.transaction('noticias', 'readwrite');
				tx.objectStore('noticias').delete(id);
				return done(tx).then(function () { return sweep(db); });
			});
		},

		examples: function () {
			return open().then(putExamples);
		},

		date: date,

		isScheduled: function (n) {
			return !!n.publicacao && date(n) > new Date();
		},

		dateText: function (n, withTime) {
			var d = date(n);
			var t = d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
			return withTime && n.publicacao ? t + ', ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : t;
		},

		/** Imagem de capa; sem ela, a primeira imagem do texto */
		cover: function (n) {
			if (n.capa && n.capa.url) {
				return n.capa;
			}
			var img = new DOMParser().parseFromString(n.html || '', 'text/html').querySelector('img[src]');
			return img ? { url: img.getAttribute('src'), alt: img.getAttribute('alt') || '', fromText: true } : null;
		}
	};

	window.NoticiasStore = Store;
})();
