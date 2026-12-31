// Void Traveler – mod sürüm API'si (Cloudflare Worker)
// CurseForge'dan McModder modlarının en son sürümünü ve değişiklik notunu çeker, sade bir JSON olarak döndürür.
// Sadece aşağıdaki listede bulunan (kendi) modlar okunur; diğer istekler reddedilir.
// API anahtarı koda YAZILMAZ: Cloudflare'de "CF_API_KEY" adlı gizli değişken (secret) olarak eklenir.

// İzin verilen modlar: adres → CurseForge'daki proje kısa adı
const MODS = {
  'coloredblocks': 'coloredblocks-by-mcmodder',
  'horsestats': 'horse-stats-by-mcmodder',
};
const MINECRAFT_GAME_ID = 432;   // CurseForge'da Minecraft'ın oyun numarası
const MODS_CLASS_ID = 6;         // "Mods" kategorisi
const CACHE_SECONDS = 3600;      // Yanıt 1 saat önbellekte tutulur
const LOADERS = ['NeoForge', 'Forge', 'Fabric', 'Quilt'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS, ...extra },
  });
}

// Yapıştırırken karışan boşluk, tırnak ve görünmez karakterleri temizler
function cleanKey(raw) {
  return String(raw).replace(/[\s\u200B-\u200D\uFEFF"'`]/g, '');
}

function cfFetch(path, env) {
  return fetch(`https://api.curseforge.com${path}`, {
    headers: {
      'Accept': 'application/json',
      'User-Agent': 'VoidTraveler-ModAPI/1.0',
      'x-api-key': cleanKey(env.CF_API_KEY),
    },
  });
}

// /kontrol: anahtarı göstermeden sorunun nerede olduğunu bildirir
async function diagnose(env) {
  const raw = String(env.CF_API_KEY), key = cleanKey(raw);
  const istekler = {};
  for (const [ad, path] of [
    ['oyun', `/v1/games/${MINECRAFT_GAME_ID}`],
    ['arama', `/v1/mods/search?gameId=${MINECRAFT_GAME_ID}&classId=${MODS_CLASS_ID}&slug=${MODS.coloredblocks}`],
  ]) {
    try {
      const res = await cfFetch(path, env);
      const text = res.ok ? 'tamam' : (await res.text()).split(key).join('***').slice(0, 300);
      istekler[ad] = { durum: res.status, sunucu: res.headers.get('server'), cevap: text };
    } catch (e) {
      istekler[ad] = { hata: String(e.message || e).split(key).join('***') };
    }
  }
  return {
    anahtar: {
      uzunluk: key.length,
      dogruBasliyor: key.startsWith('$2a$10$'),
      boslukVeyaTirnakVardi: raw !== key,
      gecersizKarakterVar: /[^A-Za-z0-9$./]/.test(key),
    },
    istekler,
  };
}

async function cf(path, env) {
  const res = await cfFetch(path, env);
  if (!res.ok) throw new Error(`CurseForge ${res.status}`);
  return res.json();
}

// Changelog HTML'ini düz metin satırlarına çevirir (sitede güvenle gösterilsin diye)
function htmlToLines(html) {
  if (!html) return [];
  const text = html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
  return text.split('\n')
    .map(l => l.replace(/^[\s•\-*]+/, '').trim())
    .filter(Boolean)
    .slice(0, 40);
}

function versionFrom(file) {
  const m = (file.fileName || '').match(/-(\d+\.\d+(?:\.\d+)*)[-+]/) || (file.displayName || '').match(/(\d+\.\d+(?:\.\d+)*)/);
  return m ? m[1] : (file.displayName || file.fileName);
}

async function buildData(env, MOD_SLUG) {
  const search = await cf(`/v1/mods/search?gameId=${MINECRAFT_GAME_ID}&classId=${MODS_CLASS_ID}&slug=${MOD_SLUG}`, env);
  const mod = search.data?.[0];
  if (!mod) throw new Error('Mod bulunamadı');

  // En yeni dosya: önce "Release" olanlar, sonra tarihe göre
  const files = [...(mod.latestFiles || [])].sort((a, b) =>
    (a.releaseType === 1 ? 0 : 1) - (b.releaseType === 1 ? 0 : 1) || new Date(b.fileDate) - new Date(a.fileDate));
  const file = files[0];
  if (!file) throw new Error('Dosya bulunamadı');

  let changelog = [];
  try {
    const cl = await cf(`/v1/mods/${mod.id}/files/${file.id}/changelog`, env);
    changelog = htmlToLines(cl.data);
  } catch (e) { /* changelog alınamazsa boş kalır */ }

  const gv = file.gameVersions || [];
  return {
    name: mod.name,
    modUrl: mod.links?.websiteUrl || `https://www.curseforge.com/minecraft/mc-mods/${MOD_SLUG}`,
    totalDownloads: mod.downloadCount || 0,
    version: versionFrom(file),
    fileName: file.fileName,
    fileUrl: `https://www.curseforge.com/minecraft/mc-mods/${MOD_SLUG}/files/${file.id}`,
    fileDate: file.fileDate,
    releaseType: ({ 1: 'Release', 2: 'Beta', 3: 'Alpha' })[file.releaseType] || 'Release',
    mcVersions: gv.filter(v => /^\d+\.\d+(\.\d+)?$/.test(v)),
    loaders: gv.filter(v => LOADERS.includes(v)),
    changelog,
    updatedAt: new Date().toISOString(),
  };
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (request.method !== 'GET') return json({ error: 'Yalnızca GET' }, 405);
    if (!env.CF_API_KEY) return json({ error: 'CF_API_KEY tanımlı değil' }, 500);

    const cache = caches.default;
    // Adres: /coloredblocks, /horsestats (ya da /mod/coloredblocks gibi)
    const key = new URL(request.url).pathname.replace(/^\/(mod\/)?/, '').replace(/\/$/, '').toLowerCase();
    if (key === 'kontrol') {
      const checkKey = new Request(new URL('/kontrol', request.url).toString());
      const old = await cache.match(checkKey);
      if (old) return old;
      const res = json(await diagnose(env), 200, { 'Cache-Control': 'public, max-age=20' });
      ctx.waitUntil(cache.put(checkKey, res.clone()));
      return res;
    }
    const slug = MODS[key];
    if (!slug) return json({ error: 'Bilinmeyen mod', mods: Object.keys(MODS) }, 404);

    const cacheKey = new Request(new URL('/' + key, request.url).toString());
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    try {
      const data = await buildData(env, slug);
      const res = json(data, 200, { 'Cache-Control': `public, max-age=${CACHE_SECONDS}` });
      ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    } catch (err) {
      return json({ error: String(err.message || err) }, 502);
    }
  },
};
