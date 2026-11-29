// 見るだけの控え（2026-11-20）：ネットがないときも、この入口のページ（と控えを出す off.js）が開けるように取っておく。
// 2026-11-29 から、この v3 の控えは Dropbox の SWAPP_GitHub版/v3/sw.js が元（build.mjs が置き場の v3/sw.js へ写す）。置き場を直接直さない
// いつもはネットから読み（5秒で返らなければ取っておいた分）、ネットがなければ取っておいた分を出す。アプリ本体（Googleの画面）はここでは扱わない
const C = 'swapp-v3-off-4';
const FILES = ['./', './off.js', '../apple-touch-icon.png', '../favicon-32.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && k.indexOf('swapp-v3-off-') === 0).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  if (u.pathname.indexOf('/v4/') >= 0) return; // 新しい仕組み（v4）の束・v4.js・latest.json は v4 の控えに任せる（ここに溜めない・古いものを出さない。2026-11-29）
  if (e.request.mode === 'navigate' && /oauth\.html$/.test(u.pathname)) return; // Googleの確認の窓は取っておかない（2026-11-20）
  const root = new URL('./', self.registration.scope).pathname, isRoot = u.pathname === root || u.pathname === root + 'index.html';
  const key = e.request.mode === 'navigate' && isRoot ? new Request(new URL('./', self.registration.scope).href) : e.request;
  const fromCache = () => caches.match(key, { ignoreSearch: true });
  const net = fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(key, cp)); } return r; });
  e.respondWith(new Promise(ok => {
    let done = false;
    const t = setTimeout(() => fromCache().then(r => { if (r && !done) { done = true; ok(r); } }), 5000);
    net.then(r => { if (!done) { done = true; clearTimeout(t); ok(r); } })
      .catch(() => fromCache().then(r => { if (!done) { done = true; clearTimeout(t); ok(r || new Response('オフラインです', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })); } }));
  }));
});

// ===== iPhoneのホーム画面のアイコンに未読の数と通知（2026-11-29 天田さん）。送るのは自宅Mac の写す係（cfsync.mjs）=====
// 届く中身：{ t: 題, b: 本文（ふつうは空）, n: アイコンの数, id: 1件のときの案件ID, u: 開く入口のアドレス }。名前・お客さまの文は入れない
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (er) { d = { t: '新しい連絡が届きました' }; }
  const n = Number(d.n || 0), nav = self.navigator;
  /* n がない通知（SNS予約の「上げる時間です」など）はアイコンの数を変えない（2026-11-29） */
  const badge = nav && nav.setAppBadge && d.n !== undefined ? (n > 0 ? nav.setAppBadge(n) : nav.clearAppBadge()).catch(() => { }) : Promise.resolve();
  // iPhoneは届いたら必ず通知を出す決まり（出さないと宛先が止められる）。前の通知は同じ tag で置き換え、ロック画面に溜めない
  e.waitUntil(Promise.all([badge, self.registration.showNotification(d.t || '新しい連絡が届きました', { body: d.b || '', tag: d.tag || 'swapp-new', renotify: true, icon: '../apple-touch-icon.png', data: { id: d.id || '', u: d.u || '' } })]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {}, base = d.u || new URL('./', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.indexOf(new URL('./', self.registration.scope).href) === 0) || cs[0];
    if (c) { c.postMessage({ t: 'swapp:push-open', id: d.id || '' }); return c.focus ? c.focus() : c; } // 開いていれば、その画面で案件（何件かならチャット）を開く
    const u = new URL(base); if (d.id) u.searchParams.set('id', d.id); return self.clients.openWindow(u.href);
  }));
});
