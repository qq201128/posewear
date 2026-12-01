const VERSION = 'posewear-depth-access-v3';
const PRECACHE = ['./','index.html','theme.js','style.css','shell.css','workspace.css','studio-board.css','studio-result.css','studio-empty.css','studio-empty.js','studio-choices.css','studio-choices.js','studio-composer.css','studio-composer.js','library-controls.css','library-choices.js','studio-empty-art.png','account.css','account-guest.css','account-member.css','account-api-art.png','reference-ui.css','reference-overlays.css','lightbox.css','api-settings.css','command-palette.css','sketch.css','empty-search.css','age-privacy.css','mobile-shell.css','mobile-library.css','mobile-library.js','mobile-studio.css','mobile-studio.js','mobile-account.css','mobile-account.js','ui-consistency.css','age-confirm-brand.png','empty-search-art.png','pose-library.css','costume-library.css','costume-library.js','costume-library-brand.png','portrait-library.css','portrait-library.js','scene-library.css','scene-library.js','recent.css','recent.js','favorites.css','favorites.js','pose-library-brand.png','pose-library-sketch.png','i18n.js','catalog.js','content-access.js','account-storage.js','references.js','palette.js','app.js','sketch.js','command-palette.js','zip.js','extras.js','image-providers.js','board-export.js','studio.js','studio-panels.js','history.js','history.css','history-empty-art.png','account-sync.js','account-client.js','account-ui.js','favicon.svg'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('posewear-') && key !== VERSION).map(key => caches.delete(key))
  )));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin/') || /^\/(p|c|a|r|e|h|y|s|l|t|f|o|d)\//.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    let response;
    try { response = await fetch(request); }
    catch (error) { return await cache.match(request) || Promise.reject(error); }
    if (response.ok && response.status === 200 && !response.redirected && !/no-store|private/i.test(response.headers.get('cache-control') || '')) {
      event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
    }
    return response;
  })());
});
