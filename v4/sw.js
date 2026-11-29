// GitHub版（試し。2026-11-28）：入口ページと読み込む部品を端末に取っておき、開くときは取っておいた分をすぐ出して、裏でネットから新しくする（次に開くときに効く）。
// 画面の束（*.bin）と latest.json は v4.js が自分で扱うので、ここでは触らない
const C = 'swapp-v4-page-2';
const FILES = ['./', './v4.js', '../v3/off.js', '../apple-touch-icon.png', '../favicon-32.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('swapp-v4-page-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET' || /\.bin$|latest\.json$/.test(u.pathname)) return;
  const root = new URL('./', self.registration.scope).pathname, isRoot = u.pathname === root || u.pathname === root + 'index.html';
  const key = e.request.mode === 'navigate' && isRoot ? new Request(new URL('./', self.registration.scope).href) : new Request(u.origin + u.pathname);
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(key, cp)); } return r; });
  // 入口ページ（ナビゲーション）だけは取っておいた分を先に出す。ほかの部品（v4.js など）はネットを先に見て、つながらないときだけ取っておいた分（2026-11-28 iPhoneのSafariで古い v4.js が出続けたため）
  if (!(e.request.mode === 'navigate' && isRoot)) { e.respondWith(net.catch(() => caches.match(key).then(r => r || Promise.reject()))
    .catch(() => new Response('オフラインです', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))); return; }
  e.respondWith(caches.match(key).then(r => { if (r) { e.waitUntil(net.catch(() => { })); return r; } return net; })
    .catch(() => new Response('オフラインです', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })));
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
