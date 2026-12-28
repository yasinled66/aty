// Bilsoft ekstresini okuma ve "Bilsoft karşılaştırması" ekranı. Çalıştırmak için: node --test test/*.test.mjs
import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {ac} from './uygulama.mjs';
import {ekstre, hareket, urun, pdf} from './ekstre-verisi.mjs';

const AD = 'ÖRNEK IŞIK LTD ŞTİ', AD2 = 'HAYALİ YAPI A.Ş.';
const tek = (...hareketler) => [{ad: AD, hareketler}];
const satis = (tarih, tutar, ek) => hareket(tarih, 'Satış', {b: tutar, urunler: [urun('ÖR-1', 'Deneme lamba', 1, 'Adet', tutar)], ...ek});
const tahsilat = (tarih, tutar, ek) => hareket(tarih, 'Tahsilat', {a: tutar, odeme: 'Nakit', ...ek});
/** vm içinden gelen nesneleri karşılaştırılabilir hale getirir */
const duz = v => JSON.parse(JSON.stringify(v));

const oku = (u, cariler) => u.parseEkstre(ekstre(cariler));
/** Dosya seçilmiş gibi: asıl PDF okuyucu, çözümleyici ve ekran birlikte çalışır */
async function sec(u, cariler) {
  globalThis.pdfjsWorker ??= await import('../lib/pdf.worker.min.mjs');
  await u.egFile(new Blob([pdf(ekstre(cariler))]));
  assert.ok(u.pencere().includes('Bilsoft karşılaştırması'), 'ekran açılmadı: ' + u.durum());
  return kutular(u.pencere());
}
/** Ekrandaki sayı kutuları: {'Bakiyesi tutan': '1', ...} */
const kutular = h => Object.fromEntries([...h.matchAll(/<div class="k"><small>(.*?)<\/small><b[^>]*>(.*?)<\/b>/g)].map(m => [m[1], m[2]]));
/** İçinde verilen ekstre zaten aktarılmış bir uygulama açar */
async function aktarilmis(cariler) {
  const u = ac();
  await sec(u, cariler);
  u.egApply();
  assert.deepEqual(u.uyarilar, []);
  return u;
}

describe('ekstre okuma', () => {
  test('ürün satırları koduyla, miktarıyla ve fiyatıyla okunur', () => {
    const P = oku(ac(), tek(hareket('05.01.2026', 'Satış', {b: 1750.5, vade: '04.02.2026', urunler: [
      urun('ÖR-1', 'Deneme şerit led', 5, 'Mt', 250), urun('', 'Kodsuz ürün', 2, 'Adet', 250.25)]})));
    assert.equal(P.cari.length, 1);
    assert.equal(P.cari[0].name, AD);
    const [r] = P.cari[0].rows;
    assert.deepEqual([r.date, r.vade, r.b.v, r.a.v, r.bal.v], ['2026-01-05', '2026-02-04', 1750.5, 0, 1750.5]);
    assert.deepEqual(duz(r.lines.map(l => [l.code, l.name, l.qty, l.unit, l.price, l.total])),
      [['ÖR-1', 'Deneme şerit led', 5, 'Mt', 250, 1250], ['', 'Kodsuz ürün', 2, 'Adet', 250.25, 500.5]]);
    assert.deepEqual(duz(P.warn), []);
  });

  test('borç sütununa taşan evrak numarası tutar sayılmaz', () => {
    const P = oku(ac(), tek(satis('05.01.2026', 1250, {evrak: '48213', yer: {evrak: 368}}),
      tahsilat('06.01.2026', 400, {evrak: '77145', yer: {evrak: 368}})));
    assert.deepEqual(duz(P.cari[0].rows.map(r => [r.evr, r.b.v, r.a.v])), [['48213', 1250, 0], ['77145', 0, 400]]);
  });

  test('"…" ile kesilen tutar yürüyen bakiyeden tamamlanır', () => {
    const P = oku(ac(), tek(satis('05.01.2026', 100), tahsilat('06.01.2026', 60.75, {aYazi: '₺60,7…'})));
    assert.equal(P.cari[0].rows[1].a.v, 60.75);
    assert.deepEqual(duz(P.warn), []);
  });

  test('miktarda nokta ondalık ayırıcıdır', () => {
    // Gerçek Bilsoft PDF'inde binlik ayırıcı yazılmıyor: 1.250 metre bir metre 25 santimdir.
    const P = oku(ac(), tek(hareket('05.01.2026', 'Satış', {b: 125, urunler: [{...urun('ÖR-3', 'Deneme kablo', 1.25, 'Mt', 100), miktar: '1.250'}]})));
    assert.equal(P.cari[0].rows[0].lines[0].qty, 1.25);
  });

  test('her cari kendi hareketlerini ve toplamını alır', () => {
    const P = oku(ac(), [{ad: AD, hareketler: [satis('05.01.2026', 100)]}, {ad: AD2, hareketler: [satis('06.01.2026', 200), tahsilat('07.01.2026', 50)]}]);
    assert.deepEqual(duz(P.cari.map(c => [c.name, c.rows.length, c.tots[0].t])), [[AD, 1, 100], [AD2, 2, 150]]);
  });

  test('ekPdfPages PDF dosyasını yerleri ve Türkçe harfleriyle okur', async () => {
    globalThis.pdfjsWorker ??= await import('../lib/pdf.worker.min.mjs');
    const u = ac(), veri = [{ad: AD, hareketler: [satis('05.01.2026', 1250)]}, {ad: AD2, hareketler: [tahsilat('07.01.2026', 50)]}], ilerleme = [];
    const sayfalar = await u.ekPdfPages(new Blob([pdf(ekstre(veri))]), (p, n) => ilerleme.push([p, n]));
    assert.deepEqual(ilerleme, [[1, 2], [2, 2]]);
    assert.deepEqual(duz(u.parseEkstre(sayfalar)), duz(oku(u, veri)));
  });
});

describe('Bilsoft karşılaştırması ekranı', () => {
  const ilk = tek(satis('05.01.2026', 1000), tahsilat('10.01.2026', 400));

  test('bakiye tutuyorsa eklenecek ve kaldırılacak hareket çıkmaz', async () => {
    const u = await aktarilmis(ilk);
    assert.deepEqual(await sec(u, ilk), {'Bakiyesi tutan': '1', 'Tutmayan': '0', 'Eklenecek hareket': '0', 'Kaldırılacak eski hareket': '0'});
    assert.ok(!u.pencere().includes('egApply()'), 'yapılacak iş yokken güncelle düğmesi görünmemeli');
  });

  test('programa elle girilen kayıt bakiyeyi bozarsa cari, tutarları ve nedeniyle listelenir', async () => {
    const u = await aktarilmis(ilk), f = u.firma();
    f.docs.push({id: 'elle1', type: 'tahsilat', date: '2026-01-15', cari: f.cari[0].id, amount: 100, acc: 'kasa'});
    const k = await sec(u, ilk), h = u.pencere();
    assert.deepEqual([k['Bakiyesi tutan'], k['Tutmayan']], ['0', '1']);
    assert.deepEqual([k['Eklenecek hareket'], k['Kaldırılacak eski hareket']], ['0', '0']);
    for (const s of [AD, '600,00 TL B', '500,00 TL B', '-100,00 TL', '1 kayıt programa elle girilmiş']) assert.ok(h.includes(s), 'ekranda yok: ' + s);
  });

  test('Bilsoft\'taki yeni hareket eklenecek olarak görünür; güncelleyince bakiye tutar', async () => {
    const u = await aktarilmis(ilk), yeni = tek(...ilk[0].hareketler, satis('20.01.2026', 250));
    assert.deepEqual(await sec(u, yeni), {'Bakiyesi tutan': '0', 'Tutmayan': '1', 'Eklenecek hareket': '1', 'Kaldırılacak eski hareket': '0'});
    u.egApply();
    assert.ok(u.pencere().includes('1 carinin hepsinde bakiye Bilsoft ile aynı.'));
    assert.equal(u.calc(u.firma()).cari[u.firma().cari[0].id], 850);
  });

  test('Bilsoft\'ta silinen hareket kaldırılacak olarak görünür; güncelleyince silinir', async () => {
    const u = await aktarilmis(ilk), yeni = tek(ilk[0].hareketler[0]);
    assert.deepEqual(await sec(u, yeni), {'Bakiyesi tutan': '0', 'Tutmayan': '1', 'Eklenecek hareket': '0', 'Kaldırılacak eski hareket': '1'});
    u.egApply();
    assert.deepEqual(duz(u.firma().docs.map(d => d.type)), ['satis']);
    assert.ok(u.pencere().includes('1 carinin hepsinde bakiye Bilsoft ile aynı.'));
  });

  test('tutarı değişen hareketin eskisi kaldırılır, yenisi eklenir', async () => {
    const u = await aktarilmis(ilk);
    const k = await sec(u, tek(satis('05.01.2026', 1100), ilk[0].hareketler[1]));
    assert.deepEqual([k['Eklenecek hareket'], k['Kaldırılacak eski hareket']], ['1', '1']);
  });

  test('elle girilmiş aynı hareket ikinci kez eklenmez', async () => {
    const u = await aktarilmis(ilk), f = u.firma();
    f.docs.push({id: 'elle1', type: 'tahsilat', date: '2026-01-20', cari: f.cari[0].id, amount: 150, acc: 'kasa'});
    const k = await sec(u, tek(...ilk[0].hareketler, tahsilat('20.01.2026', 150)));
    assert.deepEqual([k['Bakiyesi tutan'], k['Eklenecek hareket']], ['1', '0']);
    assert.ok(u.pencere().includes('1 hareket programa elle girilmiş'));
  });

  test('daha geç başlayan PDF eski hareketleri kaldırmaz', async () => {
    const u = await aktarilmis(ilk);
    const k = await sec(u, tek(hareket('08.01.2026', 'Devir Bakiyesi', {b: 1000}), ilk[0].hareketler[1]));
    assert.deepEqual([k['Eklenecek hareket'], k['Kaldırılacak eski hareket']], ['0', '0']);
    assert.ok(u.pencere().includes('daha geç bir tarihte başlıyor'));
  });

  test('ürün kartları birleştirilince belge değişmiş sayılmaz', async () => {
    const e = tek(satis('05.01.2026', 100), hareket('06.01.2026', 'Satış', {b: 60, urunler: [urun('', 'Deneme lamba beyaz', 1, 'Adet', 60)]}));
    const u = await aktarilmis(e), f = u.firma(), [a, b] = f.products;
    for (const d of f.docs) for (const l of d.lines || []) if (l.pid === b.id) l.pid = a.id;
    f.products.splice(1, 1);
    const k = await sec(u, e);
    assert.deepEqual([k['Eklenecek hareket'], k['Kaldırılacak eski hareket']], ['0', '0']);
  });

  test('okunan hareketler PDF toplamını tutmuyorsa cari atlanır', async () => {
    const u = ac(), k = await sec(u, [{ad: AD, toplam: 999, hareketler: [satis('05.01.2026', 1000)]}]);
    assert.equal(k['Eklenecek hareket'], '0');
    assert.ok(u.pencere().includes(`1 cari atlanacak: PDF'ten okunan hareketler Bilsoft'un kendi toplamını tutmuyor. (${AD})`));
  });
});

// Aşağıdakiler doğru davranışı anlatır ve bugün tutmaz. "todo" oldukları için testleri kırmızıya düşürmezler.
// Hata index.html'de düzelince ilgili testteki todo kaldırılmalı.
describe('bilinen hatalar', () => {
  test('ilk hareketi Bilsoft\'ta silinen cari de güncellenir', {todo: 'PDF daha geç başlıyor sanılıp cari atlanıyor'}, async () => {
    // Öteki carinin 02.01 hareketi, PDF'in silinen hareketin tarihini kapsadığını gösterir.
    const oteki = {ad: AD2, hareketler: [satis('02.01.2026', 70)]};
    const u = await aktarilmis([...tek(satis('05.01.2026', 1000), satis('10.01.2026', 200)), oteki]);
    const k = await sec(u, [...tek(satis('10.01.2026', 200)), oteki]);
    assert.equal(k['Kaldırılacak eski hareket'], '1');
    u.egApply();
    assert.ok(u.pencere().includes('2 carinin hepsinde bakiye Bilsoft ile aynı.'));
  });

  test('küsuratlı birim fiyat bakiyeyi kaydırmaz', {todo: 'fiyat 4 haneye yuvarlanıyor, küçük farklar birikiyor'}, async () => {
    const e = tek(...Array.from({length: 10}, (_, i) => hareket(`${10 + i}.01.2026`, 'Satış', {b: 50, urunler: [urun('ÖR-2', 'Deneme vida', 150, 'Adet', 0.33, 50)]})));
    const k = await sec(await aktarilmis(e), e);
    assert.equal(k['Tutmayan'], '0');
  });

  test('bütün hareketleri Bilsoft\'ta silinen cari ekranda belirtilir', {todo: 'yeni PDF\'te olmayan cari hiç gösterilmiyor'}, async () => {
    const a = {ad: AD, hareketler: [satis('05.01.2026', 100)]}, b = {ad: AD2, hareketler: [satis('06.01.2026', 70)]};
    const u = await aktarilmis([a, b]);
    await sec(u, [a]);
    assert.ok(u.pencere().includes(AD2));
  });

  test('tutarı aynı kalıp ürünü değişen belge yenilenir', {todo: 'yalnız tür, tarih ve tutar karşılaştırılıyor'}, async () => {
    const u = await aktarilmis(tek(satis('05.01.2026', 100)));
    const k = await sec(u, tek(hareket('05.01.2026', 'Satış', {b: 100, urunler: [urun('ÖR-3', 'Deneme kablo', 2, 'Metre', 50)]})));
    assert.deepEqual([k['Eklenecek hareket'], k['Kaldırılacak eski hareket']], ['1', '1']);
  });

  test('euro tutarı okunur', {todo: 'ekNum € işaretini temizlemiyor, tutar 0 oluyor'}, () => {
    const P = oku(ac(), tek(hareket('05.01.2026', 'Satış', {bYazi: '€100,00', aYazi: '€0,00'})));
    assert.equal(P.cari[0].rows[0].b.v, 100);
  });

  test('borç sütunu boşsa evrak numarası borç sayılmaz', {todo: 'borç hücresi boşken evrak numarası borç oluyor'}, () => {
    const P = oku(ac(), tek(tahsilat('05.01.2026', 100, {evrak: '48213', bYazi: '', yer: {evrak: 368}})));
    assert.equal(P.cari[0].rows[0].b.v, 0);
  });
});
