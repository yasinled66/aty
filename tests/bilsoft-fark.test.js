// Bilsoft fark ayrıntısı testi. Bütün cariler ve tutarlar uydurmadır.
// Çalıştırma: node --test tests/*.test.js   (playwright ve chromium gerekir)
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const {chromium} = require('playwright');
const ROOT = path.join(__dirname, '..');
let srv, br, page, errs = [];

before(async () => {
  srv = http.createServer((q, r) => {
    const p = path.join(ROOT, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
    if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html' : p.endsWith('js') ? 'text/javascript' : 'application/octet-stream'});
    fs.createReadStream(p).pipe(r);
  });
  await new Promise(r => srv.listen(0, r));
  br = await chromium.launch();
  const cx = await br.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'});
  // Yalnızca yerel dosyalar: test sırasında dışarıya istek gitmesin.
  await cx.route(u => u.hostname !== 'localhost', r => r.abort());
  page = await cx.newPage();
  page.setDefaultTimeout(3000);
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${srv.address().port}/`);
  await page.evaluate(fixture);
});
after(async () => { await br?.close(); srv?.close(); });

function fixture() {
  const N = v => ({v, tr: false, tol: 0});
  const row = (date, desc, b, a, o = {}) => ({date, vade: date, pay: 'Nakit', desc, evr: '', cur: 'TRY', b: N(b), a: N(a), bal: N(0), lines: [], ...o});
  const kart = (name, rows, tots) => ({grp: 'MÜŞTERİ', name, phone: '', yetkili: '', rows, tots: tots || [{cur: 'TRY', ttr: false, b: 0, a: 0, t: rows.filter(r => r.cur == 'TRY').reduce((s, r) => s + r.b.v - r.a.v, 0)}]});
  const D = (id, cari, date, type, amount, o = {}) => ({id, cari, date, type, amount, src: 'eks', note: '', acc: 'kasa', ...o});
  const ac = {pay: 'Açık Hesap'}, satir = [{code: 'X1', name: 'Örnek Ürün', qty: 2, unit: 'adet', price: 100, total: 200}];
  window.T = {
    P: {warn: [], cari: [
      kart('Eksik Ltd', [row('2026-01-05', 'Tahsilat', 0, 100), row('2026-01-09', 'Satış faturası', 200, 0, {...ac, lines: satir})]),
      kart('Değişen Ltd', [row('2026-02-01', 'Tahsilat', 0, 350)]),
      kart('Elle Ltd', [row('2026-02-01', 'Tahsilat', 0, 50), row('2026-02-02', 'Tahsilat', 0, 75)]),
      kart('Çift Ltd', [row('2026-03-01', 'Tahsilat', 0, 500, {evr: '11'}), row('2026-03-01', 'Tahsilat', 0, 500, {evr: '12'})]),
      kart('Döviz Ltd', [row('2026-04-01', 'Tahsilat', 0, 40), row('2026-04-02', 'Tahsilat', 0, 999, {cur: 'USD'})]),
      kart('Geç Ltd', [row('2026-05-01', 'Devir Bakiyesi', 300, 0), row('2026-05-04', 'Tahsilat', 0, 20)]),
      kart('Tevkifat Ltd', [row('2026-06-01', 'Satış faturası', 240, 0, {...ac, lines: [{...satir[0], price: 120, total: 240}]})]),
      kart('Bozuk Ltd', [row('2026-06-01', 'Tahsilat', 0, 10)], [{cur: 'TRY', ttr: false, b: 0, a: 0, t: -90}]),
      kart('Kartsız <b>Ltd</b>', [row('2026-06-01', 'Tahsilat', 0, 15)]),
      kart('Tutan Ltd', [row('2026-06-01', 'Tahsilat', 0, 15)])]},
  };
  const f = F(), ad = ['Eksik Ltd', 'Değişen Ltd', 'Elle Ltd', 'Çift Ltd', 'Döviz Ltd', 'Geç Ltd', 'Tevkifat Ltd', 'Bozuk Ltd', 'Tutan Ltd', 'ELLE LTD.'];
  f.cari = ad.map((name, i) => ({id: 'c' + i, name, type: 'musteri'}));
  f.products = [{id: 'p1', name: 'Örnek Ürün', code: 'X1', unit: 'adet', parts: []}];
  f.docs = [
    D('e1', 'c0', '2026-01-05', 'tahsilat', 100),
    D('d1', 'c1', '2026-02-01', 'tahsilat', 300),
    D('m0', 'c2', '2026-02-01', 'tahsilat', 50, {src: undefined}), // Bilsoft'ta da var: listelenmemeli
    D('e2', 'c2', '2026-02-02', 'tahsilat', 75),
    D('m1', 'c2', '2026-02-10', 'odeme', 25, {src: undefined, note: 'elden'}),
    D('m2', 'c9', '2026-02-11', 'tahsilat', 5, {src: undefined}), // aynı adlı ikinci kart
    D('k2', 'c3', '2026-03-01', 'tahsilat', 500, {note: 'Tahsilat · Evr. 12'}),
    D('u1', 'c4', '2026-04-01', 'tahsilat', 40),
    {id: 'u2', cari: 'c4', date: '2026-04-02', type: 'satis', cur: 'USD', rate: 40, kdv: 0, lines: [{pid: 'p1', qty: 1, price: 10}]},
    D('g1', 'c5', '2025-12-01', 'odeme', 200), D('g2', 'c5', '2026-01-01', 'odeme', 60), D('g3', 'c5', '2026-05-04', 'tahsilat', 20),
    {id: 't1', cari: 'c6', date: '2026-06-01', type: 'satis', cur: 'TRY', rate: 1, kdv: 20, tev: 5, lines: [{pid: 'p1', qty: 2, price: 100}]},
    D('x1', 'c8', '2026-06-01', 'tahsilat', 15)];
  f.checks = [{id: 'q1', cari: 'c2', dir: 'alinan', kind: Object.keys(CK)[0], no: '7', amount: 60, date: '2026-02-12', events: []}];
  window.T.det = n => { const R = egCmp(F(), T.P); return egDet(R, R.bad.find(b => b.name == n)); };
}
const det = async n => {
  const d = await page.evaluate(n => { const R = egCmp(F(), T.P), b = R.bad.find(b => b.name == n); return {...egDet(R, b), fark: b.bal - b.v}; }, n);
  // Her caride: listelenen etkiler + açıklanamayan = fark
  const top = [...d.yok, ...d.fazla, ...d.elle, ...(d.once ? [d.once] : [])].reduce((a, x) => a + x.v, 0);
  assert.ok(Math.abs(top + d.kalan - d.fark) < 1e-6, `${n}: ${top} + ${d.kalan} != ${d.fark}`);
  return d;
};
const oz = L => L.map(x => [x.date, x.v]);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} != ${b}`);

test('Bilsoft\'ta olup programda olmayan satış listelenir', async () => {
  const d = await det('Eksik Ltd');
  assert.deepEqual(oz(d.yok), [['2026-01-09', -200]]);
  assert.match(d.yok[0].ad, /^Satış/);
  assert.equal(d.fazla.length + d.elle.length, 0); near(d.kalan, 0);
});
test('değişmiş hareketin eski ve yeni hali ayrı ayrı görünür', async () => {
  const d = await det('Değişen Ltd');
  assert.deepEqual(oz(d.yok), [['2026-02-01', 350]]);
  assert.deepEqual(oz(d.fazla), [['2026-02-01', -300]]); near(d.kalan, 0);
});
test('elle girilenler, çek ve aynı adlı ikinci kart listelenir; Bilsoft\'ta olan listelenmez', async () => {
  const d = await det('Elle Ltd');
  assert.deepEqual(oz(d.elle), [['2026-02-10', 25], ['2026-02-11', -5], ['2026-02-12', -60]]);
  assert.equal(d.yok.length + d.fazla.length, 0); near(d.kalan, 0);
});
test('aynı gün aynı tutarlı iki hareketten yalnızca eksik olan listelenir', async () => {
  const d = await det('Çift Ltd');
  assert.deepEqual(oz(d.yok), [['2026-03-01', 500]]);
  assert.match(d.yok[0].ad, /Evr\. 11/); near(d.kalan, 0);
});
test('döviz hareketi TL farkına katılmaz, ayrıca bildirilir', async () => {
  const d = await det('Döviz Ltd');
  assert.deepEqual(oz(d.elle), [['2026-04-02', 400]]);
  assert.match(d.elle[0].ad, /USD/);
  assert.deepEqual(d.doviz, [{cur: 'USD', n: 1, v: -999}]);
  assert.equal(d.yok.length, 0); near(d.kalan, 0);
});
test('PDF geç başlıyorsa önceki dönem tek satırda devirle karşılaştırılır', async () => {
  const d = await det('Geç Ltd');
  assert.equal(d.yok.length + d.fazla.length, 0);
  assert.equal(d.once.date, '2026-05-01'); near(d.once.v, -40); near(d.kalan, 0);
});
test('eşleşen hareketin tutar farkı açıklanamayan kalan olarak kalır', async () => {
  const d = await det('Tevkifat Ltd');
  assert.equal(d.yok.length + d.fazla.length + d.elle.length, 0);
  near(d.kalan, -20);
});
test('toplamı tutmayan PDF işaretlenir', async () => {
  assert.equal((await det('Bozuk Ltd')).bozuk, true);
  assert.equal((await det('Eksik Ltd')).bozuk, false);
});
test('ayrıntı hesabı kayıtları değiştirmez', async () => {
  const [a, b] = await page.evaluate(() => { const j = () => JSON.stringify([F(), T.P]), a = j(); for (const b of egCmp(F(), T.P).bad) T.det(b.name); return [a, j()]; });
  assert.equal(a, b);
});
test('satır açılıp kapanır, ad güvenli yazılır, telefonda taşmaz', async () => {
  await page.evaluate(() => { egP = {P: T.P, f: S.cur}; egShow(); });
  const b = page.locator('#dlg button', {hasText: 'Eksik Ltd'});
  assert.equal(await b.getAttribute('aria-expanded'), 'false');
  await b.click();
  assert.equal(await b.getAttribute('aria-expanded'), 'true');
  const t = await page.locator('#dlg .egd').innerText();
  assert.match(t, /Bilsoft'ta var, programda yok/); assert.match(t, /09\.01\.2026/); assert.match(t, /200,00/); assert.match(t, /Açıklanamayan/);
  const g = await page.locator('#dlg .egd').evaluate(e => { const r = e.getBoundingClientRect(), w = e.closest('.tw').getBoundingClientRect(); return [r.left >= w.left - 1, r.right <= w.right + 1, e.scrollWidth <= e.clientWidth + 1]; });
  assert.deepEqual(g, [true, true, true]);
  await b.click();
  assert.equal(await page.locator('#dlg .egd').count(), 0);
  await page.locator('#dlg button', {hasText: 'Kartsız'}).click();
  await page.locator('#dlg button', {hasText: 'Döviz Ltd'}).click();
  assert.match(await page.locator('#dlg').innerText(), /1 hareket, 999,00 USD A/);
  assert.equal(await page.locator('#dlg .egd b b, #dlg td button b').count(), 0);
});
test('güncelleme sonrası sonuç ekranında da ayrıntı açılır', async () => {
  await page.evaluate(() => { backup = () => {}; egP = {P: T.P, f: S.cur}; egApply(); });
  assert.match(await page.locator('#dlg h3').innerText(), /Güncellendi/);
  const b = page.locator('#dlg button', {hasText: 'Elle Ltd'});
  await b.click();
  assert.match(await page.locator('#dlg .egd').innerText(), /Programa elle girilmiş/);
});
test('sayfada JavaScript hatası yok', () => assert.deepEqual(errs, []));
