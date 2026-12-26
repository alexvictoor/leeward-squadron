/* Offline support. Change VERSION whenever any file below changes, so that installed copies update. */
const VERSION = '3', PREFIX = 'leeward-', CACHE = PREFIX + VERSION;
const FILES = [
  './', 'manifest.json', ...['main', 'world', 'models', 'fx', 'audio', 'noise'].map(f => `js/${f}.js`),
  'vendor/three/three.module.js', 'vendor/three/three.core.js',
  ...['EffectComposer', 'RenderPass', 'ShaderPass', 'UnrealBloomPass', 'OutputPass', 'Pass', 'MaskPass'].map(f => `vendor/three/addons/postprocessing/${f}.js`),
  ...['CopyShader', 'LuminosityHighPassShader', 'OutputShader'].map(f => `vendor/three/addons/shaders/${f}.js`),
  'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/big-shoulders-display-latin-800-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-180.png'
];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c =>
    (e.request.mode === 'navigate' ? await c.match('./') : await c.match(e.request, {ignoreSearch: true})) || fetch(e.request)));
});
