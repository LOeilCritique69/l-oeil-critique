/* L'Œil Critique · service worker réservé à calendrier.html.
 * Aucun push, aucune synchronisation de données personnelles, aucun cache API.
 * Incrémenter CACHE_VERSION après une modification de la stratégie de cache.
 */
'use strict';
const CACHE_VERSION = 'v3-catalogue';
const CACHE_PREFIX = 'loeil-calendar-pwa-static-';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const PAGE = new URL('./calendrier.html', self.location.href).href;
const PAGE_PATH = new URL(PAGE).pathname;
const ORIGIN = self.location.origin;
const ASSET_PATHS = new Set([
  '/l_oeil_critique/css/calendrier-v3.css',
  '/l_oeil_critique/assets/js/calendrier-v3.js',
  '/l_oeil_critique/assets/js/transfert-v3.js',
  '/l_oeil_critique/css/chef_d_oeuvre.css',
  '/l_oeil_critique/assets/js/main.js',
  '/l_oeil_critique/assets/js/header.js',
  '/l_oeil_critique/assets/img/logo_chef_doeuvre_processed_copy.jpg',
  '/l_oeil_critique/logo_chef_doeuvre_processed_copy.jpg',
  '/l_oeil_critique/pages/calendar-install.js',
  '/l_oeil_critique/pages/calendar.webmanifest',
  '/l_oeil_critique/pages/calendar-icon-192.png',
  '/l_oeil_critique/pages/calendar-icon-512.png',
  '/l_oeil_critique/pages/calendar-maskable-512.png'
]);
const ASSET_URLS = [...ASSET_PATHS].map(path => new URL(path, ORIGIN).href);
const HTML_FALLBACK = '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Calendrier hors connexion</title><body style="font:1rem system-ui;background:#0d0e12;color:#f2ede2;padding:2rem"><h1>L’Œil Critique</h1><p>Le calendrier n’a pas encore été téléchargé. Connecte-toi à Internet pour le consulter une première fois.</p><a style="color:#ecc875" href="./calendrier.html">Réessayer</a></body></html>';

const isCacheable = (response) => {
  if (!response || !response.ok || response.redirected || response.type === 'opaque') return false;
  const policy = response.headers.get('Cache-Control') || '';
  const vary = response.headers.get('Vary') || '';
  return !/(?:private|no-store)/i.test(policy) && !/(?:cookie|authorization|\*)/i.test(vary);
};
const isHtml = (response) => /^text\/html\b/i.test(response.headers.get('Content-Type') || '');
const offlinePage = () => new Response(HTML_FALLBACK, {
  status: 503,
  headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}
});
async function precache(url, cache, mustBeHtml = false) {
  const request = new Request(url, {credentials: 'omit', cache: 'reload'});
  const response = await fetch(request);
  if (!isCacheable(response) || (mustBeHtml && !isHtml(response))) {
    throw new Error('Ressource non disponible pour le cache : ' + url);
  }
  await cache.put(url, response);
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // L'interface est essentielle, les ressources graphiques/CSS sont facultatives.
    await precache(PAGE, cache, true);
    await Promise.allSettled(ASSET_URLS.map(url => precache(url, cache)));
    // Pas de skipWaiting : la nouvelle version entre en vigueur une fois
    // les onglets existants fermés, sans mélanger leurs fichiers.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name =>
      name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME
    ).map(name => caches.delete(name)));
    // Ne jamais nettoyer les caches globaux du site, ni réclamer les autres pages.
  })());
});
async function servePage(request, url) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request, {cache: 'no-cache', credentials: 'omit'});
    if (response.ok && isHtml(response)) {
      // Ne pas conserver les variantes de navigation (filtres dans l'URL).
      // Pour la copie hors-ligne : seule l'URL canonique statique sans query.
      if (!url.search && isCacheable(response)) {
        try { await cache.put(PAGE, response.clone()); } catch (_) {}
      }
      return response;
    }
    // Une vraie 4xx n'est pas masquée : l'adresse a éventuellement été retirée.
    if (response.status < 500) return response;
    return (await cache.match(PAGE)) || response;
  } catch (_) {
    return (await cache.match(PAGE)) || offlinePage();
  }
}
async function serveAsset(request, url) {
  const cache = await caches.open(CACHE_NAME);
  // Aucun cache pour les variantes avec paramètres, même sur une ressource connue.
  if (url.search) return fetch(request);
  try {
    const response = await fetch(request, {cache: 'no-cache', credentials: 'omit'});
    if (isCacheable(response)) {
      try { await cache.put(url.href, response.clone()); } catch (_) {}
    }
    return response;
  } catch (error) {
    const cached = await cache.match(url.href);
    if (cached) return cached;
    throw error;
  }
}
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('authorization')) return;
  const url = new URL(request.url);
  if (url.origin !== ORIGIN) return;
  if (request.mode === 'navigate' && url.pathname === PAGE_PATH) {
    event.respondWith(servePage(request, url));
    return;
  }
  if (request.mode !== 'navigate' && ASSET_PATHS.has(url.pathname)) {
    event.respondWith(serveAsset(request, url));
  }
  // Rien d'autre n'est géré : Sheets, affiches, API, formulaires, analytics, etc.
});
