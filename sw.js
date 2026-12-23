/**
 * Fitbit データ CSV 変換 - sw.js（Service Worker。オフライン対応にするツールだけ使う）
 * hoshizora-sanpo の sw.js と同じ方針:
 * - ネットワーク優先。オンラインなら常に最新を取得してキャッシュも更新し、オフライン（または応答が遅い）ときだけキャッシュを返す
 * - yorozu-craft.com の各ツールは同じオリジンでキャッシュ領域を共有するため、
 *   キャッシュ名には必ず "fitbit-export-" を付け、ほかのツールのキャッシュには触れない
 * - 自分のパス配下だけを扱う。広告・アクセス解析など別オリジンや、ほかのツールのファイルは横取りしない
 */

'use strict';

const CACHE_PREFIX = 'fitbit-export-';
const CACHE_NAME   = `${CACHE_PREFIX}v8`; // キャッシュする中身の構成を変えたら上げる（v2: 英語のページと text.js、v3: 共通の部品 yorozu-common v1、v4: 削除の告知と使い方の直し、v5: 英語の使い方から 1 文を外す、v6: 2 つの項目を点で並べる図、v7: zip.js を ai-log と同じ 1 本に）

/** 初回インストール時に取得しておくファイル */
const PRECACHE_URLS = [
  './',
  './index.html',
  './guide.html',
  './en/',
  './en/index.html',
  './en/guide.html',
  './style.css',
  './skin-v3.css',
  './screen-v3.js',
  './constants.js',
  './text.js',
  './calc.js',
  './screen.js',
  './zip.js',
  './main.js',
  './manifest.webmanifest',
  './favicon.svg',
  './apple-touch-icon.png',
];

/* yorozu-common:begin sw — Service Worker の取り方。正本は youheioonuki.github.io の tools/common/sw-frame.js。この begin〜end の間は手で直さない（tools/sync-common.mjs で配る。名前と一覧は枠の外） */
/** この時間ネットワークが応答しなければ、キャッシュがあればそちらを返す */
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)   // 自分のキャッシュだけ掃除する
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 同じオリジンでも、ほかのツールのファイルには手を出さない
  if (!url.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;

  const fromNetwork = fetch(request);
  event.waitUntil(
    fromNetwork
      .then((response) => {
        if (!response.ok || response.redirected) return undefined;
        const copy = response.clone();
        return caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      })
      .catch(() => undefined),
  );
  event.respondWith(networkFirst(request, fromNetwork));
});

async function networkFirst(request, fromNetwork) {
  try {
    const response = await Promise.race([fromNetwork, delay(NETWORK_TIMEOUT_MS)]);
    if (response) return response;
  } catch {
    // オフライン: 下でキャッシュを探す
  }
  const cache = await caches.open(CACHE_NAME);
  if (request.mode !== 'navigate') return (await cache.match(request)) || fromNetwork;
  // ページ遷移はクエリを無視して探し、無ければ本体を返す。英語のページ（./en/ の下）は、英語の本体を取ってあればそちら
  const inEn = new URL(request.url).pathname.startsWith(new URL('./en/', self.registration.scope).pathname);
  const cached = (await cache.match(request, { ignoreSearch: true }))
    || (inEn && await cache.match('./en/'))
    || await cache.match('./');
  return cached || fromNetwork;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms, null));
}
/* yorozu-common:end */
