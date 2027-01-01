// Void's Mail'den alınan kopya (https://gitmail-td5d.onrender.com/gir.js). Burada durur ki site uyurken de düğme hemen çıksın.
// "Void's Mail ile gir" düğmesi. Başka sitelere konur, kullanımı:
//   <div id="gitmail-gir"></div>
//   <script type="module">
//     import { girisKur } from 'https://gitmail-td5d.onrender.com/gir.js';
//     girisKur({ istemci: 'UYGULAMA NUMARASI', yer: '#gitmail-gir', girince: (kisi) => alert('Hoş geldin ' + kisi.name) });
//   </script>
// girince(kisi, anahtar): kisi = { sub, name, picture }. Kalıcı kimlik sub'dır, ad değişebilir. Anahtar 30 gün geçerlidir.
// kayitOku(anahtar) → { veri, surum }, kayitYaz(anahtar, veri, surum) → { surum }: kişi başına en çok 200 KB ilerleme saklar.
// surum verilirse, kayıt o arada başka cihazda değiştiyse yazmaz ve durum 409 olur: yeniden oku, birleştir, yaz.
// Kendi sunucun varsa ona kisi'yi değil anahtar'ı yolla; sunucun /oauth/kisi adresinden kimliği sorup istemci'yi karşılaştırsın.
const AD = "Void's Mail", SITE = 'https://gitmail-td5d.onrender.com';
const DEPO = 'gitmail-giris';
const b64 = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const rastgele = () => b64(crypto.getRandomValues(new Uint8Array(32)));

export async function sor(yol, anahtar, ek = {}) {
  const c = await fetch(SITE + '/oauth/' + yol, { ...ek, headers: { ...(anahtar && { authorization: 'Bearer ' + anahtar }), ...ek.headers } });
  // durum 401: yeniden giriş gerekir; kod: sunucunun verdiği kısa neden
  if (!c.ok) throw Object.assign(new Error(AD + ': ' + c.status), { durum: c.status, kod: (await c.json().catch(() => null))?.error });
  return c.json();
}
export const kisiOku = (anahtar) => sor('kisi', anahtar);
export const kayitOku = (anahtar) => sor('kayit', anahtar);
export const kayitYaz = (anahtar, veri, surum) => sor('kayit' + (surum === undefined ? '' : '?surum=' + surum), anahtar, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(veri) });
export const cikis = (anahtar) => sor('anahtar', anahtar, { method: 'DELETE' });

// Giriş sayfasına gönderir
export async function girisBaslat({ istemci, donus = location.origin + location.pathname }) {
  const dogrulayici = rastgele(), durum = rastgele();
  sessionStorage.setItem(DEPO, JSON.stringify({ dogrulayici, durum, istemci, donus }));
  const ozet = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dogrulayici)));
  location.assign(`${SITE}/oauth/giris?` + new URLSearchParams({ response_type: 'code', client_id: istemci, redirect_uri: donus, state: durum, code_challenge: ozet, code_challenge_method: 'S256' }));
}
// Sayfa açılınca çağrılır. Girişten dönüldüyse { kisi, anahtar }, değilse null verir; adres çubuğundaki kodu siler.
export async function giristenDon({ istemci }) {
  const p = new URLSearchParams(location.search), kayit = JSON.parse(sessionStorage.getItem(DEPO) || 'null');
  if (!kayit || kayit.istemci !== istemci || p.get('state') !== kayit.durum) return null;
  sessionStorage.removeItem(DEPO);
  const kod = p.get('code');
  for (const x of ['code', 'state', 'error']) p.delete(x);
  history.replaceState(null, '', location.pathname + (p.size ? '?' + p : '') + location.hash);
  if (!kod) return null; // vazgeçti
  const { access_token: anahtar } = await sor('anahtar', null, { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: kod, client_id: istemci, redirect_uri: kayit.donus, code_verifier: kayit.dogrulayici }) });
  return { kisi: await kisiOku(anahtar), anahtar };
}

// Hazır düğme
export async function girisKur({ istemci, yer, girince, olmayinca = console.error, donus }) {
  const d = document.createElement('button');
  d.type = 'button';
  const g = document.createElement('span');
  g.textContent = AD[0];
  Object.assign(g.style, { display: 'inline-grid', placeItems: 'center', width: '24px', height: '24px', borderRadius: '8px', color: '#fff', background: 'linear-gradient(150deg, #5b67e8, #8b5cf0)', fontWeight: '700', fontSize: '14px' });
  d.append(g, AD + ' ile gir');
  Object.assign(d.style, { display: 'inline-flex', alignItems: 'center', gap: '10px', padding: '10px 16px', border: '1px solid #3a4090', borderRadius: '10px', background: '#13163c', color: '#eef0ff', font: '600 15px system-ui, sans-serif', cursor: 'pointer' });
  d.addEventListener('click', () => girisBaslat({ istemci, donus }));
  (typeof yer === 'string' ? document.querySelector(yer) : yer).replaceChildren(d);
  d.disabled = true;
  try {
    const s = await giristenDon({ istemci });
    if (s) await girince(s.kisi, s.anahtar);
  } catch (h) { olmayinca(h); } finally { d.disabled = false; }
}
