// index.html'deki asıl kodu, tarayıcı olmadan çalıştırır. Kod kopyalanmaz: her çalıştırmada index.html okunur.
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const YOL = fileURLToPath(new URL('../index.html', import.meta.url));
const DISA = ['ekNum', 'parseEkstre', 'ekPdfPages', 'egPlan', 'egCmp', 'egFile', 'egApply', 'calc'];

const html = readFileSync(YOL, 'utf8');
const bas = html.indexOf('<script>\n') + '<script>'.length;
const son = html.lastIndexOf('</script>');
if (bas < '<script>'.length || son < bas) throw Error('index.html içinde <script> bulunamadı');
// Satır numaraları index.html ile aynı kalsın diye baştaki satır sayısı korunur.
const kod = new vm.Script(
  html.slice(bas, son) + `\n;globalThis.__aty={${DISA.join(',')},firma:()=>S.firms[S.cur]};`,
  {filename: YOL, lineOffset: html.slice(0, bas).split('\n').length - 1,
    importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER});

// Her özelliği ve çağrıyı sessizce karşılayan sahte sayfa öğesi
function oge() {
  const o = {innerHTML: '', textContent: '', value: '', hidden: false, open: false, checked: false, files: []};
  o.showModal = () => { o.open = true; };
  o.close = () => { o.open = false; };
  const bos = new Proxy(function () {}, {get: (_, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? [][Symbol.iterator] : bos, apply: () => bos, set: () => true});
  return new Proxy(o, {get: (t, k) => k in t ? t[k] : bos, set: (t, k, v) => { t[k] = v; return true; }});
}
function depo(ilk = {}) {
  const m = new Map(Object.entries(ilk));
  return {getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }};
}

/** Uygulamayı verilen firma kayıtlarıyla açar. Döner: uygulama işlevleri + pencere(), uyarilar */
export function ac(firma = {}) {
  const ogeler = new Map(), uyarilar = [];
  const bul = s => { if (!ogeler.has(s)) ogeler.set(s, oge()); return ogeler.get(s); };
  const f = {name: 'Deneme Firması', products: [], cari: [], docs: [], quotes: [], orders: [], recs: [],
    depots: [{id: 'ana', name: 'Ana depo'}], agenda: [], staff: [], info: {title: 'Deneme Firması'}, checks: [],
    accounts: [{id: 'kasa', name: 'Nakit kasa', type: 'kasa', opening: 0}], ...structuredClone(firma)};
  const g = {
    console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, structuredClone,
    URL, Blob, TextEncoder, TextDecoder, crypto, AbortController, requestAnimationFrame: () => 0,
    localStorage: depo({'atym.v1': JSON.stringify({cur: 'f1', seeded: 1, firms: {f1: f}})}), sessionStorage: depo(),
    document: Object.assign(oge(), {querySelector: bul, getElementById: i => bul('#' + i), querySelectorAll: () => [], createElement: oge,
      addEventListener() {}, body: oge(), documentElement: oge()}),
    navigator: {userAgent: 'test', onLine: false}, location: {protocol: 'file:', hash: '', search: '', href: 'file:///', reload() {}},
    matchMedia: () => ({matches: false, addEventListener() {}}), addEventListener() {}, scrollTo() {}, scrollY: 0,
    innerWidth: 1200, innerHeight: 800, fetch: () => Promise.reject(Error('ağ yok')),
    alert: m => { uyarilar.push(m); }, confirm: () => true, prompt: () => null};
  g.window = g;
  kod.runInContext(vm.createContext(g));
  return {...g.__aty, pencere: () => bul('#dlg').innerHTML, durum: () => bul('#ekm').textContent, uyarilar};
}
