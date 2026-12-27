// Uydurma Bilsoft ekstresi üretir. Sütun yerleri index.html'deki parseEkstre'nin beklediği x aralıklarıdır.
// Buradaki bütün adlar, numaralar ve tutarlar hayalîdir; gerçek müşteri verisi eklemeyin (depo herkese açık).
const X = {tarih: 30, vade: 85, odeme: 135, aciklama: 195, evrak: 310, borc: 385, alacak: 440, bakiye: 510};

export const tl = v => '₺' + v.toLocaleString('tr-TR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
/** Ürün satırı */
export const urun = (kod, ad, miktar, birim, fiyat, tutar = miktar * fiyat) => ({kod, ad, miktar, birim, fiyat, tutar});
/** Hareket satırı: b borç, a alacak */
export const hareket = (tarih, aciklama, {b = 0, a = 0, ...ek} = {}) => ({tarih, aciklama, b, a, odeme: 'Açık Hesap', evrak: '0', urunler: [], ...ek});

/** cariler: [{ad, grup, hareketler, toplam?}] -> parseEkstre'nin aldığı sayfalar: [[{x,y,s}]] */
export function ekstre(cariler) {
  const sayfalar = [];
  for (const c of cariler) {
    let y = 800, bakiye = 0, B = 0, A = 0;
    const sayfa = [], satir = (...h) => { for (const [x, s] of h) sayfa.push({x, y, s}); y -= 12; };
    satir([30, 'Grup : ' + (c.grup || 'MÜŞTERİ')], [370, 'Telefon : -']);
    satir([30, 'Ünvan : ' + c.ad]);
    satir([30, 'Yetkili : -']);
    satir([X.tarih, 'Tarih'], [X.vade, 'Vade'], [X.borc, 'Borç'], [X.alacak, 'Alacak'], [X.bakiye, 'Bakiye']);
    for (const h of c.hareketler) {
      bakiye += h.b - h.a; B += h.b; A += h.a;
      const yer = {...X, ...h.yer};
      satir([yer.tarih, h.tarih], [yer.vade, h.vade || h.tarih], [yer.odeme, h.odeme], [yer.aciklama, h.aciklama], [yer.evrak, h.evrak],
        [yer.borc, h.bYazi ?? tl(h.b)], [yer.alacak, h.aYazi ?? tl(h.a)], [yer.bakiye, tl(bakiye)]);
      for (const u of h.urunler) satir([30, 'Kod'], [60, u.kod || '0'], [110, 'Ürün Adı'], [155, u.ad], [285, 'Miktar : ' + u.miktar + ' ' + u.birim],
        [400, 'Birim F:'], [445, tl(u.fiyat)], [515, tl(u.tutar)]);
    }
    satir([30, 'TÜR : TRY'], [150, 'BORÇ: ' + tl(B)], [280, 'ALACAK: ' + tl(A)], [430, 'TOPLAM: ' + tl(c.toplam ?? B - A)]);
    sayfalar.push(sayfa);
  }
  return sayfalar;
}

// PDF'te Türkçe harfler için tek baytlık kodlar
const HARF = {'Ğ': [128, 'Gbreve'], 'ğ': [129, 'gbreve'], 'İ': [130, 'Idotaccent'], 'ı': [131, 'dotlessi'], 'Ş': [132, 'Scedilla'], 'ş': [133, 'scedilla'],
  '₺': [134, 'uni20BA']};
const yazi = s => '<' + [...s].map(h => (HARF[h]?.[0] ?? h.charCodeAt(0)).toString(16).padStart(2, '0')).join('') + '>';
/** Aynı sayfalardan gerçek bir PDF dosyası üretir (Uint8Array) */
export function pdf(sayfalar) {
  const n = sayfalar.length, nesne = [];
  nesne[1] = '<</Type/Catalog/Pages 2 0 R>>';
  nesne[2] = `<</Type/Pages/Count ${n}/Kids[${sayfalar.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}]>>`;
  nesne[3] = `<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding<</Type/Encoding/BaseEncoding/WinAnsiEncoding/Differences[${Object.values(HARF).map(([k, a]) => `${k}/${a}`).join(' ')}]>>>>`;
  sayfalar.forEach((s, i) => {
    const icerik = s.map(o => `BT /F1 6 Tf 1 0 0 1 ${o.x} ${o.y} Tm ${yazi(o.s)} Tj ET`).join('\n');
    nesne[4 + 2 * i] = `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R>>>>/Contents ${5 + 2 * i} 0 R>>`;
    nesne[5 + 2 * i] = `<</Length ${icerik.length}>>\nstream\n${icerik}\nendstream`;
  });
  let d = '%PDF-1.4\n';
  const yer = [];
  for (let i = 1; i < nesne.length; i++) { yer[i] = d.length; d += `${i} 0 obj\n${nesne[i]}\nendobj\n`; }
  const xref = d.length;
  d += `xref\n0 ${nesne.length}\n0000000000 65535 f \n` + yer.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('');
  d += `trailer\n<</Size ${nesne.length}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(d, 'latin1'));
}
