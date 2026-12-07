/* SimMov — Service Worker (funciona offline após o 1º acesso).
   A versão vem de js/versao.js: ao publicar, aumente APP_VERSAO lá. */
importScripts('js/versao.js');
var VERSAO = 'simmov-v' + APP_VERSAO;
var ARQUIVOS = [
  './', 'index.html', 'css/app.css', 'js/versao.js', 'js/catalogo.js', 'js/pdf.js', 'js/app.js', 'manifest.webmanifest',
  'marca/movement-branco.svg', 'marca/simbolo-verde.svg', 'marca/simbolo-preto.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'js/imagens.js'
];
// fotos dos equipamentos (ficam disponíveis offline)
try {
  importScripts('js/imagens.js');
  Object.keys(IMAGENS).forEach(function (k) {
    var f = 'img/equip/' + IMAGENS[k] + '.webp';
    if (ARQUIVOS.indexOf(f) < 0) ARQUIVOS.push(f);
  });
} catch (e) {}

self.addEventListener('install', function (e) {
  // cache: 'reload' ignora o cache do navegador e baixa tudo direto do site
  e.waitUntil(caches.open(VERSAO).then(function (c) {
    return c.addAll(ARQUIVOS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSAO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // Fontes do Google: cache primeiro
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.open(VERSAO + '-fontes').then(function (c) {
      return c.match(req).then(function (r) {
        return r || fetch(req).then(function (resp) { c.put(req, resp.clone()); return resp; });
      });
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  // Arquivos do app: rede primeiro (pega atualizações), cache se offline.
  // Fotos usam o cache normal; o resto sempre confere com o site.
  var foto = url.pathname.indexOf('/img/') >= 0;
  e.respondWith(fetch(req, foto ? undefined : { cache: 'no-cache' }).then(function (resp) {
    var copia = resp.clone();
    caches.open(VERSAO).then(function (c) { c.put(req, copia); });
    return resp;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (r) { return r || caches.match('index.html'); });
  }));
});
