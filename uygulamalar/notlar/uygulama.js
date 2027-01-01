/* =========================================================
   Void's Notes — uygulama.js
   Renkli not kartları, yapılacak listeli not, sabitleme, etiket,
   arama, arşiv, çöp kutusu, yedek.

   Kayıt anahtarları (hepsi depo.js üzerinden):
     notlar:not:<id>      her not ayrı kayıt
     notlar:etiket:<id>   her etiket ayrı kayıt
     notlar:ayarlar       görünüm ve sıralama tercihi
     ortak:tema           koyu/açık tema (bütün uygulamalarla ortak)
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var depo = window.depo;
  var el = V.el;

  /* ---------- Sabitler ---------- */
  var UYGULAMA = "voids-notlar";
  var ONEK_NOT = "notlar:not:";
  var ONEK_ETIKET = "notlar:etiket:";
  var ANAHTAR_AYAR = "notlar:ayarlar";
  var SINIR = { baslik: 300, metin: 20000, madde: 1000, maddeSayisi: 300, etiketAdi: 50, etiketSayisi: 100, notEtiketi: 20 };
  var COP_GUN = 30;
  var KART_METIN = 600;   /* kartta gösterilen en çok harf */
  var KART_MADDE = 8;     /* kartta gösterilen en çok madde */

  var RENKLER = [
    ["varsayilan", "Varsayılan"], ["kirmizi", "Kırmızı"], ["turuncu", "Turuncu"], ["sari", "Sarı"],
    ["yesil", "Yeşil"], ["turkuaz", "Turkuaz"], ["mavi", "Mavi"], ["lacivert", "Lacivert"],
    ["mor", "Mor"], ["pembe", "Pembe"], ["gri", "Gri"]
  ];
  var RENK_ADLARI = {};
  RENKLER.forEach(function (r) { RENK_ADLARI[r[0]] = r[1]; });

  var SIRALAMALAR = [["olusturma", "Yeni eklenen önce"], ["degisme", "Son düzenlenen önce"], ["baslik", "Başlığa göre (A–Z)"]];

  /* ---------- Durum ---------- */
  var durum = {
    notlar: new Map(),     /* id -> not */
    etiketler: new Map(),  /* id -> etiket */
    ayarlar: { gorunum: "izgara", siralama: "olusturma" },
    bolum: "notlar",       /* notlar | arsiv | cop | etiket */
    etiketId: null,
    arama: ""
  };

  var dom = {};

  /* =========================================================
     1. Veri doğrulama (yüklerken ve yedekten dönerken)
     ========================================================= */
  function metinMi(s, en) { return typeof s === "string" && s.length <= en; }

  function notTemizle(v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    if (!metinMi(v.id, 60) || !v.id) return null;
    if (!V.gecerliTarihMi(v.olusturma) || !V.gecerliTarihMi(v.degisme)) return null;
    var n = {
      id: v.id,
      olusturma: v.olusturma,
      degisme: v.degisme,
      baslik: metinMi(v.baslik, SINIR.baslik) ? v.baslik : "",
      metin: metinMi(v.metin, SINIR.metin) ? v.metin : "",
      liste: v.liste === true,
      maddeler: [],
      renk: RENK_ADLARI[v.renk] ? v.renk : "varsayilan",
      sabit: v.sabit === true,
      etiketler: [],
      durum: (v.durum === "arsiv" || v.durum === "cop") ? v.durum : "aktif",
      copaAtilma: null
    };
    if (typeof v.baslik === "string" && v.baslik.length > SINIR.baslik) n.baslik = v.baslik.slice(0, SINIR.baslik);
    if (typeof v.metin === "string" && v.metin.length > SINIR.metin) n.metin = v.metin.slice(0, SINIR.metin);
    if (Array.isArray(v.maddeler)) {
      v.maddeler.slice(0, SINIR.maddeSayisi).forEach(function (m) {
        if (m && typeof m === "object" && metinMi(m.id, 60) && m.id && typeof m.metin === "string") {
          n.maddeler.push({ id: m.id, metin: m.metin.slice(0, SINIR.madde), bitti: m.bitti === true });
        }
      });
    }
    if (Array.isArray(v.etiketler)) {
      v.etiketler.forEach(function (e) {
        if (metinMi(e, 60) && e && n.etiketler.indexOf(e) < 0 && n.etiketler.length < SINIR.notEtiketi) n.etiketler.push(e);
      });
    }
    if (n.durum === "cop") n.copaAtilma = V.gecerliTarihMi(v.copaAtilma) ? v.copaAtilma : n.degisme;
    return n;
  }

  function etiketTemizle(v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    if (!metinMi(v.id, 60) || !v.id) return null;
    if (!V.gecerliTarihMi(v.olusturma) || !V.gecerliTarihMi(v.degisme)) return null;
    var ad = typeof v.ad === "string" ? v.ad.trim().slice(0, SINIR.etiketAdi) : "";
    if (!ad) return null;
    return { id: v.id, olusturma: v.olusturma, degisme: v.degisme, ad: ad };
  }

  function ayarTemizle(v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    if (!V.gecerliTarihMi(v.olusturma) || !V.gecerliTarihMi(v.degisme)) return null;
    return {
      id: "ayarlar", olusturma: v.olusturma, degisme: v.degisme,
      gorunum: v.gorunum === "satir" ? "satir" : "izgara",
      siralama: SIRALAMALAR.some(function (s) { return s[0] === v.siralama; }) ? v.siralama : "olusturma"
    };
  }

  /* Yedekten gelen her kayıt bu denetçiden geçer; anahtar ile id de eşleşmeli */
  function yedekDogrula(anahtar, veri) {
    if (anahtar === ANAHTAR_AYAR) return ayarTemizle(veri);
    if (anahtar.indexOf(ONEK_NOT) === 0) { var n = notTemizle(veri); return n && ONEK_NOT + n.id === anahtar ? n : null; }
    if (anahtar.indexOf(ONEK_ETIKET) === 0) { var e = etiketTemizle(veri); return e && ONEK_ETIKET + e.id === anahtar ? e : null; }
    return null;
  }

  function bosMu(n) {
    if (n.baslik.trim() || n.metin.trim()) return false;
    return !n.maddeler.some(function (m) { return m.metin.trim(); });
  }

  function kopya(n) { return JSON.parse(JSON.stringify(n)); }

  /* =========================================================
     2. Kayıt işlemleri (yalnız depo.js)
     ========================================================= */
  async function yukle() {
    var anahtarlar = await depo.listele(ONEK_NOT);
    var okunan = await Promise.all(anahtarlar.map(function (a) { return depo.oku(a); }));
    var sinir = Date.now() - COP_GUN * 86400000;
    var silinecek = [];
    okunan.forEach(function (v, i) {
      var n = notTemizle(v);
      if (!n || ONEK_NOT + n.id !== anahtarlar[i]) return; /* bozuk kayıt: görmezden gel, silme */
      if (n.durum === "cop" && Date.parse(n.copaAtilma) < sinir) { silinecek.push(anahtarlar[i]); return; }
      durum.notlar.set(n.id, n);
    });
    /* 30 günü geçen çöp kutusu notları kendiliğinden silinir */
    await Promise.all(silinecek.map(function (a) { return depo.sil(a); }));

    var eAnahtarlar = await depo.listele(ONEK_ETIKET);
    var eOkunan = await Promise.all(eAnahtarlar.map(function (a) { return depo.oku(a); }));
    eOkunan.forEach(function (v, i) {
      var e = etiketTemizle(v);
      if (e && ONEK_ETIKET + e.id === eAnahtarlar[i]) durum.etiketler.set(e.id, e);
    });

    var ayar = ayarTemizle(await depo.oku(ANAHTAR_AYAR));
    if (ayar) durum.ayarlar = ayar;
  }

  async function notKaydet(n) {
    n.degisme = V.simdi();
    await depo.yaz(ONEK_NOT + n.id, n);
    durum.notlar.set(n.id, n);
    return n;
  }

  async function notSil(id) {
    await depo.sil(ONEK_NOT + id);
    durum.notlar.delete(id);
  }

  async function etiketKaydet(e) {
    e.degisme = V.simdi();
    await depo.yaz(ONEK_ETIKET + e.id, e);
    durum.etiketler.set(e.id, e);
  }

  async function ayarKaydet() {
    var an = V.simdi();
    var a = Object.assign({ id: "ayarlar", olusturma: durum.ayarlar.olusturma || an }, durum.ayarlar, { degisme: an });
    durum.ayarlar = a;
    try { await depo.yaz(ANAHTAR_AYAR, a); } catch (h) { V.hataGoster(h, "Tercih kaydedilemedi."); }
  }

  /* Bir işlemi dene, olmazsa kullanıcıya anlaşılır hata göster */
  async function dene(is, hataMesaji) {
    try { return await is(); }
    catch (h) { V.hataGoster(h, hataMesaji || "İşlem yapılamadı."); return undefined; }
  }

  /* =========================================================
     3. Seçim, arama, sıralama
     ========================================================= */
  function etiketAdi(id) { var e = durum.etiketler.get(id); return e ? e.ad : null; }

  function siraliEtiketler() {
    return Array.from(durum.etiketler.values()).sort(function (a, b) { return V.karsilastir(a.ad, b.ad); });
  }

  /* Aranacak metin not değişmedikçe yeniden hesaplanmaz (500 notta da hızlı kalsın) */
  var aramaOnbellek = new Map();
  function aramaMetni(n) {
    var o = aramaOnbellek.get(n.id);
    if (!o || o.degisme !== n.degisme || o.n !== n) {
      var parcalar = [n.baslik, n.metin];
      n.maddeler.forEach(function (m) { parcalar.push(m.metin); });
      o = { degisme: n.degisme, n: n, metin: V.normalle(parcalar.join("\n")) };
      aramaOnbellek.set(n.id, o);
    }
    var etiketler = n.etiketler.map(function (id) { return etiketAdi(id) || ""; }).join("\n");
    return o.metin + "\n" + V.normalle(etiketler);
  }

  function aramaTutar(n, kelimeler) {
    if (!kelimeler.length) return true;
    var m = aramaMetni(n);
    return kelimeler.every(function (k) { return m.indexOf(k) >= 0; });
  }

  function sirala(liste) {
    var s = durum.ayarlar.siralama;
    return liste.sort(function (a, b) {
      if (s === "baslik") {
        var ab = (a.baslik || a.metin || "").trim(), bb = (b.baslik || b.metin || "").trim();
        if (!ab && bb) return 1;
        if (ab && !bb) return -1;
        return V.karsilastir(ab, bb) || (b.olusturma < a.olusturma ? -1 : 1);
      }
      var alan = s === "degisme" ? "degisme" : "olusturma";
      return a[alan] < b[alan] ? 1 : a[alan] > b[alan] ? -1 : 0;
    });
  }

  /* Şu anki bölüm için gruplanmış notlar: [{baslik, notlar}] */
  function gorunenGruplar() {
    var kelimeler = V.normalle(durum.arama).split(/\s+/).filter(Boolean);
    var hepsi = Array.from(durum.notlar.values()).filter(function (n) { return aramaTutar(n, kelimeler); });
    var b = durum.bolum;
    if (b === "cop" || b === "arsiv") {
      var secilen = sirala(hepsi.filter(function (n) { return n.durum === b; }));
      return secilen.length ? [{ baslik: null, notlar: secilen }] : [];
    }

    var havuz = hepsi.filter(function (n) {
      if (n.durum === "cop") return false;
      if (b === "etiket") return n.etiketler.indexOf(durum.etiketId) >= 0;
      return true;
    });
    var aktif = havuz.filter(function (n) { return n.durum === "aktif"; });
    var arsivde = havuz.filter(function (n) { return n.durum === "arsiv"; });
    var gruplar = [];
    var sabitler = sirala(aktif.filter(function (n) { return n.sabit; }));
    var digerleri = sirala(aktif.filter(function (n) { return !n.sabit; }));
    if (sabitler.length) gruplar.push({ baslik: "Sabitlenenler", notlar: sabitler });
    gruplar.push({ baslik: sabitler.length ? "Diğerleri" : null, notlar: digerleri });
    /* Arama yapılırken ya da etiket görünümünde arşivdekiler de gösterilir */
    if ((kelimeler.length || b === "etiket") && arsivde.length) gruplar.push({ baslik: "Arşivdekiler", notlar: sirala(arsivde) });
    return gruplar.filter(function (g) { return g.notlar.length; });
  }

  function sayilar() {
    var s = { aktif: 0, arsiv: 0, cop: 0, etiket: {} };
    durum.notlar.forEach(function (n) {
      s[n.durum]++;
      if (n.durum !== "cop") n.etiketler.forEach(function (id) { s.etiket[id] = (s.etiket[id] || 0) + 1; });
    });
    return s;
  }

  /* =========================================================
     4. Adres (#arsiv, #cop, #etiket/<id>) — yenileyince aynı yerde kalır
     ========================================================= */
  function adrestenBolum() {
    var h = decodeURIComponent((location.hash || "").slice(1));
    if (h === "arsiv" || h === "cop") { durum.bolum = h; durum.etiketId = null; }
    else if (h.indexOf("etiket/") === 0 && durum.etiketler.has(h.slice(7))) { durum.bolum = "etiket"; durum.etiketId = h.slice(7); }
    else { durum.bolum = "notlar"; durum.etiketId = null; }
  }

  function bolumeGit(bolum, etiketId) {
    var h = bolum === "etiket" ? "#etiket/" + encodeURIComponent(etiketId) : bolum === "notlar" ? "" : "#" + bolum;
    if (location.hash !== h) {
      if (h) location.hash = h;
      else history.pushState(null, "", location.pathname + location.search);
    }
    adrestenBolum();
    if (cekmece && cekmece.acikMi()) cekmece.kapat(false);
    ciz();
    dom.ana.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  /* =========================================================
     5. Çizim: yan menü
     ========================================================= */
  function yanMenuCiz() {
    var s = sayilar();
    var kap = V.temizle(dom.yan);
    function oge(simgeAdi, ad, secili, tik, sayi) {
      return el("button", {
        sinif: "yan-oge", type: "button", ozn: { "aria-current": secili ? "page" : null },
        on: { click: tik }
      }, V.simge(simgeAdi), el("span", { sinif: "yan-ad", metin: ad }), sayi ? el("span", { sinif: "yan-sayi", metin: String(sayi), ozn: { "aria-label": sayi + " not" } }) : null);
    }
    kap.appendChild(oge("not", "Notlar", durum.bolum === "notlar", function () { bolumeGit("notlar"); }, s.aktif));
    var etiketler = siraliEtiketler();
    kap.appendChild(el("div", { sinif: "yan-baslik", metin: "Etiketler" }));
    etiketler.forEach(function (e) {
      kap.appendChild(oge("etiket", e.ad, durum.bolum === "etiket" && durum.etiketId === e.id, function () { bolumeGit("etiket", e.id); }, s.etiket[e.id]));
    });
    kap.appendChild(oge("kalem", etiketler.length ? "Etiketleri düzenle" : "Etiket oluştur", false, function () { etiketDuzenleyici(); }));
    kap.appendChild(el("div", { sinif: "yan-ayrac" }));
    kap.appendChild(oge("arsiv", "Arşiv", durum.bolum === "arsiv", function () { bolumeGit("arsiv"); }, s.arsiv));
    kap.appendChild(oge("cop", "Çöp kutusu", durum.bolum === "cop", function () { bolumeGit("cop"); }, s.cop));
    kap.appendChild(el("div", { sinif: "yan-ayrac" }));
    kap.appendChild(oge("indir", "Yedek indir", false, yedekIndir));
    kap.appendChild(oge("yukle", "Yedekten geri yükle", false, yedektenYukle));
    kap.appendChild(oge("klavye", "Klavye kısayolları", false, function () { V.kisayolPenceresi(KISAYOLLAR); }));
  }

  /* =========================================================
     6. Çizim: ana alan
     ========================================================= */
  function bolumBasligi() {
    if (durum.arama.trim()) return "Arama sonuçları";
    if (durum.bolum === "arsiv") return "Arşiv";
    if (durum.bolum === "cop") return "Çöp kutusu";
    if (durum.bolum === "etiket") return etiketAdi(durum.etiketId) || "Etiket";
    return "Notlar";
  }

  function ciz(secenek) {
    var s = secenek || {};
    var odakId = s.odakId || odaktakiKartId();
    yanMenuCiz();
    var ana = V.temizle(dom.ana);
    V.kalicilikUyarisi(ana);
    document.title = (bolumBasligi() === "Notlar" ? "" : bolumBasligi() + " · ") + "Void's Notes";

    /* Bölüm başlığı ve araçlar */
    var arac = el("div", { sinif: "arac" });
    var siraSecim = el("select", { sinif: "alan arac-secim", ozn: { "aria-label": "Sıralama" }, on: { change: function () { durum.ayarlar.siralama = siraSecim.value; ayarKaydet(); ciz(); } } },
      SIRALAMALAR.map(function (s) { return el("option", { value: s[0], metin: s[1], selected: durum.ayarlar.siralama === s[0] }); }));
    arac.appendChild(siraSecim);
    if (durum.bolum === "cop" && sayilar().cop) {
      arac.appendChild(el("button", { sinif: "dugme dugme-tehlike dugme-kucuk", type: "button", metin: "Çöpü boşalt", on: { click: copuBosalt } }));
    }
    ana.appendChild(el("div", { sinif: "bolum-baslik" }, el("h1", { metin: bolumBasligi() }), arac));

    if (durum.bolum === "cop") ana.appendChild(el("p", { sinif: "cop-bilgi", metin: "Çöp kutusundaki notlar " + COP_GUN + " gün sonra kendiliğinden kalıcı olarak silinir." }));

    /* Yeni not çubuğu (yalnız not ve etiket görünümünde) */
    if ((durum.bolum === "notlar" || durum.bolum === "etiket") && !durum.arama.trim()) {
      ana.appendChild(el("div", { sinif: "yeni-not-cubugu", on: { click: function (o) { if (o.target === this) yeniNot(false); } } },
        el("button", { sinif: "yeni-not-yazi", type: "button", metin: "Not alın…", title: "Yeni not (N)", on: { click: function () { yeniNot(false); } } }),
        V.simgeDugme("liste", "Yeni liste (L)", function () { yeniNot(true); })
      ));
    }

    var gruplar = gorunenGruplar();
    if (!gruplar.length) { ana.appendChild(bosEkran()); odakGeriVer(odakId); return; }

    var parca = document.createDocumentFragment();
    gruplar.forEach(function (g) {
      var baslikId = g.baslik ? "grup-" + g.baslik.toLocaleLowerCase("tr").replace(/\s+/g, "-") : null;
      if (g.baslik) parca.appendChild(el("h2", { sinif: "alt-baslik", id: baslikId, metin: g.baslik }));
      var izgara = el("div", {
        sinif: "notlar-izgara" + (durum.ayarlar.gorunum === "satir" ? " satir-gorunum" : ""),
        ozn: { role: "list", "aria-labelledby": baslikId, "aria-label": baslikId ? null : bolumBasligi() }
      });
      g.notlar.forEach(function (n) { izgara.appendChild(kartOlustur(n)); });
      parca.appendChild(izgara);
    });
    ana.appendChild(parca);
    odakGeriVer(odakId);
  }

  function odaktakiKartId() {
    var a = document.activeElement;
    var k = a && a.closest ? a.closest(".kart") : null;
    return k ? k.dataset.id : null;
  }

  function odakGeriVer(id) {
    if (!id || document.querySelector("dialog[open]")) return;
    var k = dom.ana.querySelector('.kart[data-id="' + cssKacis(id) + '"] .kart-ac');
    if (k) k.focus({ preventScroll: true });
  }

  function cssKacis(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, "\\$&"); }

  function bosEkran() {
    var arama = durum.arama.trim();
    var b = durum.bolum;
    var simgeAdi = "not", baslik, metin, dugme = null;
    if (arama) { simgeAdi = "ara"; baslik = "Eşleşen not yok"; metin = "“" + V.kisalt(arama, 60) + "” için bir şey bulunamadı. Başka bir kelime deneyin."; dugme = ["Aramayı temizle", function () { aramaTemizle(); }]; }
    else if (b === "arsiv") { simgeAdi = "arsiv"; baslik = "Arşiv boş"; metin = "Silmek istemediğiniz ama önünüzde de durmasını istemediğiniz notları arşivleyin."; }
    else if (b === "cop") { simgeAdi = "cop"; baslik = "Çöp kutusu boş"; metin = "Sildiğiniz notlar " + COP_GUN + " gün burada bekler, isterseniz geri yüklersiniz."; }
    else if (b === "etiket") { simgeAdi = "etiket"; baslik = "Bu etikette not yok"; metin = "Bir not açıp etiket düğmesinden “" + (etiketAdi(durum.etiketId) || "") + "” etiketini ekleyebilirsiniz."; dugme = ["Bu etiketle not al", function () { yeniNot(false); }]; }
    else { simgeAdi = "parilti"; baslik = "İlk notunuzu yazın"; metin = "Aklınızdakini hemen yazın. Renk verin, etiketleyin, önemli olanı en üste sabitleyin. Kısayol: N yeni not, L yeni liste."; dugme = ["Yeni not", function () { yeniNot(false); }]; }
    var bos = el("div", { sinif: "bos-ekran" },
      el("div", { sinif: "bos-simge" }, V.simge(simgeAdi, 44)),
      el("h2", { metin: baslik }), el("p", { metin: metin }));
    if (dugme) bos.appendChild(el("button", { sinif: "dugme dugme-ana", type: "button", metin: dugme[0], on: { click: dugme[1] } }));
    return bos;
  }

  /* ---------- Kart ---------- */
  function kartEtiketi(n) {
    if (n.baslik.trim()) return n.baslik.trim();
    var ilk = n.liste ? (n.maddeler[0] && n.maddeler[0].metin) : n.metin;
    return V.kisalt((ilk || "").trim(), 60) || "Boş not";
  }

  function kartOlustur(n) {
    var baslikVar = !!n.baslik.trim();
    var kart = el("article", {
      sinif: "kart" + (baslikVar ? "" : " baslik-yok"),
      veri: { id: n.id },
      ozn: { role: "listitem", "aria-label": kartEtiketi(n) }
    });
    kart.style.setProperty("--kart-renk", "var(--renk-" + n.renk + ")");

    kart.appendChild(el("button", {
      sinif: "kart-ac", type: "button",
      ozn: { "aria-label": "Notu aç: " + kartEtiketi(n), "aria-describedby": null },
      on: { click: function () { duzenleyiciAc(n.id); }, keydown: function (o) { kartTusu(o, n.id); } }
    }));

    if (baslikVar) kart.appendChild(el("h3", { sinif: "kart-baslik", metin: V.kisalt(n.baslik, 200) }));

    if (n.liste) {
      kart.appendChild(kartListesi(n));
    } else if (n.metin.trim()) {
      kart.appendChild(el("p", { sinif: "kart-metin", metin: V.kisalt(n.metin, KART_METIN) }));
    } else if (!baslikVar) {
      kart.appendChild(el("p", { sinif: "kart-bos", metin: "Boş not" }));
    }

    var etiketler = n.etiketler.map(etiketAdi).filter(Boolean);
    if (etiketler.length) {
      kart.appendChild(el("div", { sinif: "kart-etiketler" }, etiketler.slice(0, 6).map(function (a) { return el("span", { sinif: "cip", metin: a }); }),
        etiketler.length > 6 ? el("span", { sinif: "cip", metin: "+" + (etiketler.length - 6) }) : null));
    }
    if (n.durum === "cop") kart.appendChild(el("span", { sinif: "kart-tarih", metin: "Silindi: " + V.tarihYaz(n.copaAtilma) }));

    if (n.durum !== "cop") {
      kart.appendChild(el("button", {
        sinif: "dugme dugme-simge kart-raptiye", type: "button",
        title: n.sabit ? "Sabitlemeyi kaldır (P)" : "Sabitle (P)",
        ozn: { "aria-label": n.sabit ? "Sabitlemeyi kaldır" : "Sabitle", "aria-pressed": n.sabit ? "true" : "false" },
        on: { click: function () { sabitDegistir(n.id); } }
      }, V.simge(n.sabit ? "raptiyeDolu" : "raptiye", 20)));
    }
    kart.appendChild(kartAraclari(n));
    return kart;
  }

  function kartListesi(n) {
    var ul = el("ul", { sinif: "kart-liste" });
    var acik = n.maddeler.filter(function (m) { return !m.bitti && m.metin.trim(); });
    var biten = n.maddeler.filter(function (m) { return m.bitti && m.metin.trim(); });
    acik.slice(0, KART_MADDE).forEach(function (m) { ul.appendChild(kartMaddesi(n, m)); });
    var kalan = acik.length - KART_MADDE;
    if (kalan > 0) ul.appendChild(el("li", { sinif: "kart-liste-ek", metin: "+ " + kalan + " madde daha" }));
    if (biten.length) ul.appendChild(el("li", { sinif: "kart-liste-ek", metin: biten.length + " tamamlanan madde" }));
    if (!acik.length && !biten.length) ul.appendChild(el("li", { sinif: "kart-liste-ek", metin: "Boş liste" }));
    return ul;
  }

  function kartMaddesi(n, m) {
    return el("li", { sinif: m.bitti ? "bitti" : "" },
      el("input", {
        sinif: "kutucuk", type: "checkbox", checked: m.bitti, disabled: n.durum === "cop",
        ozn: { "aria-label": "Tamamlandı olarak işaretle: " + V.kisalt(m.metin, 80) },
        veri: { madde: m.id },
        on: { change: function () { kartMaddesiIsaretle(n.id, m.id); } }
      }),
      el("span", { metin: V.kisalt(m.metin, 200) }));
  }

  function kartAraclari(n) {
    var arac = el("div", { sinif: "kart-arac" });
    if (n.durum === "cop") {
      arac.appendChild(V.simgeDugme("geriYukle", "Geri yükle", function () { copaGonder(n.id, false); }));
      arac.appendChild(V.simgeDugme("cop", "Kalıcı olarak sil", function () { kaliciSil(n.id); }));
      return arac;
    }
    arac.appendChild(V.simgeDugme("renk", "Renk", function () { renkMenusu(this, n.id); }, { ozn: { "aria-label": "Renk: " + RENK_ADLARI[n.renk], "aria-haspopup": "menu" } }));
    arac.appendChild(V.simgeDugme("etiket", "Etiketler", function () { etiketMenusu(this, n.id); }, { ozn: { "aria-label": "Etiketler", "aria-haspopup": "menu" } }));
    arac.appendChild(n.durum === "arsiv"
      ? V.simgeDugme("arsivdenCikar", "Arşivden çıkar (E)", function () { arsivDegistir(n.id); })
      : V.simgeDugme("arsiv", "Arşivle (E)", function () { arsivDegistir(n.id); }));
    arac.appendChild(V.simgeDugme("cop", "Sil (Delete)", function () { copaGonder(n.id, true); }));
    return arac;
  }

  /* Tek kartı yerinde yenile (sıralama değişmeyen küçük işlerde) */
  function kartYenile(id, odakSecici) {
    var eski = dom.ana.querySelector('.kart[data-id="' + cssKacis(id) + '"]');
    var n = durum.notlar.get(id);
    if (!eski || !n) { ciz(); return; }
    var yeni = kartOlustur(n);
    yeni.style.animation = "none";
    eski.replaceWith(yeni);
    if (odakSecici) { var o = yeni.querySelector(odakSecici); if (o) o.focus(); }
  }

  /* Kart üzerinde klavye: ok tuşları gezinir, P/E/Delete iş yapar */
  function kartTusu(o, id) {
    if (o.ctrlKey || o.metaKey || o.altKey) return;
    var n = durum.notlar.get(id);
    if (!n) return;
    var t = o.key.toLocaleLowerCase("tr");
    if (t === "p" && n.durum !== "cop") { o.preventDefault(); sabitDegistir(id); }
    else if (t === "e" && n.durum !== "cop") { o.preventDefault(); arsivDegistir(id); }
    else if (o.key === "Delete") { o.preventDefault(); n.durum === "cop" ? kaliciSil(id) : copaGonder(id, true); }
    else if (o.key.indexOf("Arrow") === 0) { o.preventDefault(); kartlarArasi(o.target, o.key); }
  }

  function kartlarArasi(butun, yon) {
    var hepsi = Array.prototype.slice.call(dom.ana.querySelectorAll(".kart-ac"));
    var i = hepsi.indexOf(butun);
    if (i < 0) return;
    var hedef = null;
    if (yon === "ArrowRight") hedef = hepsi[i + 1];
    else if (yon === "ArrowLeft") hedef = hepsi[i - 1];
    else {
      /* Yukarı/aşağı: ekranda aynı sütuna en yakın kart */
      var r = butun.getBoundingClientRect();
      var enIyi = null, enIyiUzaklik = Infinity;
      hepsi.forEach(function (b) {
        if (b === butun) return;
        var q = b.getBoundingClientRect();
        var dikey = yon === "ArrowDown" ? q.top - r.top : r.top - q.top;
        if (dikey <= 1) return;
        var uzaklik = dikey * 3 + Math.abs(q.left - r.left);
        if (uzaklik < enIyiUzaklik) { enIyiUzaklik = uzaklik; enIyi = b; }
      });
      hedef = enIyi || (yon === "ArrowDown" ? hepsi[i + 1] : hepsi[i - 1]);
    }
    if (hedef) { hedef.focus(); hedef.scrollIntoView({ block: "nearest" }); }
  }

  /* =========================================================
     7. Kart işlemleri (hepsi "Geri al" destekli)
     ========================================================= */
  function geriAlIcin(n) {
    var eski = kopya(n);
    return async function () {
      var simdiki = durum.notlar.get(eski.id);
      if (simdiki) { eski.degisme = simdiki.degisme; }
      await notKaydet(eski);
      ciz({ odakId: eski.id });
    };
  }

  async function sabitDegistir(id) {
    var n = durum.notlar.get(id);
    if (!n) return;
    n.sabit = !n.sabit;
    if (n.sabit && n.durum === "arsiv") n.durum = "aktif"; /* sabitlenen not arşivden çıkar */
    await dene(function () { return notKaydet(n); }, "Not sabitlenemedi.");
    ciz({ odakId: id });
    V.bildir(n.sabit ? "Not sabitlendi" : "Sabitleme kaldırıldı");
  }

  async function arsivDegistir(id) {
    var n = durum.notlar.get(id);
    if (!n) return;
    var geri = geriAlIcin(n);
    var arsive = n.durum !== "arsiv";
    n.durum = arsive ? "arsiv" : "aktif";
    if (arsive) n.sabit = false;
    if ((await dene(function () { return notKaydet(n); }, "Not arşivlenemedi.")) === undefined) return;
    var komsu = komsuKartId(id);
    ciz({ odakId: komsu });
    V.bildir(arsive ? "Not arşivlendi" : "Not arşivden çıkarıldı", { geriAl: geri });
  }

  async function copaGonder(id, at) {
    var n = durum.notlar.get(id);
    if (!n) return;
    var geri = geriAlIcin(n);
    if (at) { n.durum = "cop"; n.copaAtilma = V.simdi(); n.sabit = false; }
    else { n.durum = "aktif"; n.copaAtilma = null; }
    if ((await dene(function () { return notKaydet(n); }, at ? "Not silinemedi." : "Not geri yüklenemedi.")) === undefined) return;
    var komsu = komsuKartId(id);
    ciz({ odakId: komsu });
    V.bildir(at ? "Not çöp kutusuna taşındı" : "Not geri yüklendi", { geriAl: geri });
  }

  async function kaliciSil(id) {
    var n = durum.notlar.get(id);
    if (!n) return;
    var eski = kopya(n);
    var komsu = komsuKartId(id);
    if ((await dene(function () { return notSil(id).then(function () { return true; }); }, "Not silinemedi.")) === undefined) return;
    ciz({ odakId: komsu });
    V.bildir("Not kalıcı olarak silindi", {
      geriAl: async function () { await depo.yaz(ONEK_NOT + eski.id, eski); durum.notlar.set(eski.id, eski); ciz({ odakId: eski.id }); }
    });
  }

  async function copuBosalt() {
    var coptekiler = Array.from(durum.notlar.values()).filter(function (n) { return n.durum === "cop"; });
    if (!coptekiler.length) return;
    var evet = await V.onayla({
      baslik: "Çöp kutusu boşaltılsın mı?",
      mesaj: coptekiler.length + " not kalıcı olarak silinecek. Hemen ardından “Geri al” ile vazgeçebilirsiniz.",
      evet: "Çöpü boşalt", tehlikeli: true
    });
    if (!evet) return;
    var yedek = coptekiler.map(kopya);
    await dene(async function () { for (var i = 0; i < coptekiler.length; i++) await notSil(coptekiler[i].id); }, "Çöp kutusu boşaltılamadı.");
    ciz();
    V.bildir("Çöp kutusu boşaltıldı (" + yedek.length + " not)", {
      geriAl: async function () {
        for (var i = 0; i < yedek.length; i++) { await depo.yaz(ONEK_NOT + yedek[i].id, yedek[i]); durum.notlar.set(yedek[i].id, yedek[i]); }
        ciz();
      }
    });
  }

  function komsuKartId(id) {
    var kartlar = Array.prototype.slice.call(dom.ana.querySelectorAll(".kart"));
    var i = kartlar.findIndex(function (k) { return k.dataset.id === id; });
    if (i < 0) return null;
    var k = kartlar[i + 1] || kartlar[i - 1];
    return k ? k.dataset.id : null;
  }

  async function kartMaddesiIsaretle(notId, maddeId) {
    var n = durum.notlar.get(notId);
    if (!n) return;
    var m = n.maddeler.find(function (x) { return x.id === maddeId; });
    if (!m) return;
    m.bitti = !m.bitti;
    await dene(function () { return notKaydet(n); }, "Madde işaretlenemedi.");
    /* Kartı yenile; odak bir sonraki açık maddeye geçsin */
    var sonraki = n.maddeler.find(function (x) { return !x.bitti && x.metin.trim(); });
    kartYenile(notId, sonraki ? '[data-madde="' + cssKacis(sonraki.id) + '"]' : ".kart-ac");
  }

  /* =========================================================
     8. Renk ve etiket menüleri (kartta ve düzenleyicide ortak)
     ========================================================= */
  function renkIzgarasi(secili, secince) {
    var izgara = el("div", { sinif: "renk-izgara", ozn: { role: "group", "aria-label": "Not rengi" } });
    RENKLER.forEach(function (r) {
      var d = el("button", {
        sinif: "renk-secim", type: "button", title: r[1],
        ozn: { role: "menuitemradio", "aria-checked": r[0] === secili ? "true" : "false", "aria-label": r[1] },
        stil: { background: "var(--renk-" + r[0] + ")", "border-color": r[0] === "varsayilan" ? "var(--kenar-guclu)" : "var(--nokta-" + r[0] + ")" },
        on: { click: function () { secince(r[0]); } }
      }, r[0] === secili ? V.simge("onay", 18) : null);
      izgara.appendChild(d);
    });
    return izgara;
  }

  function renkMenusu(capa, id) {
    var n = durum.notlar.get(id);
    if (!n) return;
    V.acilirMenu(capa, function (kutu, kapat) {
      kutu.appendChild(renkIzgarasi(n.renk, async function (renk) {
        kapat();
        if (renk === n.renk) return;
        n.renk = renk;
        await dene(function () { return notKaydet(n); }, "Renk kaydedilemedi.");
        kartYenile(id, ".kart-ac");
      }));
    }, { etiket: "Renk seç", yatay: true });
  }

  /* Etiket seçici: arama, işaretleme, yenisini oluşturma */
  function etiketSecici(kutu, seciliIdler, degisince) {
    var hata = el("div", { sinif: "alan-hata", ozn: { role: "alert" } });
    var girdi = el("input", { sinif: "alan", type: "text", placeholder: "Etiket ara ya da yenisini yaz", maxLength: SINIR.etiketAdi, ozn: { "aria-label": "Etiket adı" } });
    var liste = el("div", { ozn: { role: "group", "aria-label": "Etiketler" } });
    kutu.appendChild(el("div", { sinif: "acilir-baslik", metin: "Etiketle" }));
    kutu.appendChild(girdi);
    kutu.appendChild(hata);
    kutu.appendChild(liste);

    function ciz2() {
      V.temizle(liste);
      hata.textContent = "";
      var aranan = V.normalle(girdi.value.trim());
      var tamEslesme = false;
      siraliEtiketler().forEach(function (e) {
        var ad = V.normalle(e.ad);
        if (aranan && ad.indexOf(aranan) < 0) return;
        if (ad === aranan) tamEslesme = true;
        var secili = seciliIdler.indexOf(e.id) >= 0;
        liste.appendChild(el("button", {
          sinif: "acilir-oge", type: "button",
          ozn: { role: "menuitemcheckbox", "aria-checked": secili ? "true" : "false" },
          on: { click: function () { degisince(e.id, !secili); seciliIdler = secili ? seciliIdler.filter(function (x) { return x !== e.id; }) : seciliIdler.concat(e.id); ciz2(); } }
        }, el("input", { sinif: "kutucuk", type: "checkbox", checked: secili, tabIndex: -1, ozn: { "aria-hidden": "true" } }), el("span", { metin: e.ad })));
      });
      if (girdi.value.trim() && !tamEslesme) {
        liste.appendChild(el("button", {
          sinif: "acilir-oge", type: "button", ozn: { role: "menuitem" },
          on: { click: yenisiniOlustur }
        }, V.simge("arti", 20), el("span", { metin: "“" + girdi.value.trim() + "” etiketini oluştur" })));
      }
      if (!liste.children.length) liste.appendChild(el("p", { sinif: "acilir-baslik", metin: "Henüz etiket yok. Yukarıya bir ad yazın." }));
    }

    async function yenisiniOlustur() {
      var e = await etiketYarat(girdi.value, hata);
      if (!e) return;
      girdi.value = "";
      seciliIdler = seciliIdler.concat(e.id);
      degisince(e.id, true);
      ciz2();
      girdi.focus();
    }

    girdi.addEventListener("input", ciz2);
    girdi.addEventListener("keydown", function (o) {
      if (o.key === "Enter") {
        o.preventDefault();
        var ilk = liste.querySelector("button");
        if (ilk) ilk.click();
      }
    });
    ciz2();
    setTimeout(function () { girdi.focus(); }, 0);
  }

  function etiketMenusu(capa, id) {
    var n = durum.notlar.get(id);
    if (!n) return;
    V.acilirMenu(capa, function (kutu) {
      etiketSecici(kutu, n.etiketler.slice(), async function (etiketId, ekle) {
        if (ekle && n.etiketler.length >= SINIR.notEtiketi) { V.bildir("Bir nota en çok " + SINIR.notEtiketi + " etiket eklenebilir.", { tur: "hata" }); return; }
        n.etiketler = ekle ? n.etiketler.concat(etiketId) : n.etiketler.filter(function (x) { return x !== etiketId; });
        await dene(function () { return notKaydet(n); }, "Etiket kaydedilemedi.");
      });
    }, { sinif: "etiket-secici", etiket: "Etiketler", kapaninca: function () { ciz({ odakId: id }); } });
  }

  /* Yeni etiket oluşturur; ad boşsa ya da zaten varsa hata yazar */
  async function etiketYarat(adHam, hataKutusu) {
    var ad = String(adHam || "").trim().replace(/\s+/g, " ");
    var h = etiketAdiHatasi(ad, null);
    if (h) { if (hataKutusu) hataKutusu.textContent = h; return null; }
    var e = V.kayitOlustur({ ad: ad });
    var tamam = await dene(function () { return etiketKaydet(e).then(function () { return true; }); }, "Etiket oluşturulamadı.");
    return tamam ? e : null;
  }

  function etiketAdiHatasi(ad, haricId) {
    if (!ad) return "Etiket adı boş olamaz.";
    if (ad.length > SINIR.etiketAdi) return "Etiket adı en çok " + SINIR.etiketAdi + " harf olabilir.";
    var n = V.normalle(ad);
    var ayni = Array.from(durum.etiketler.values()).some(function (e) { return e.id !== haricId && V.normalle(e.ad) === n; });
    if (ayni) return "Bu adda bir etiket zaten var.";
    if (!haricId && durum.etiketler.size >= SINIR.etiketSayisi) return "En çok " + SINIR.etiketSayisi + " etiket oluşturabilirsiniz.";
    return null;
  }

  /* Etiketleri düzenle penceresi: oluştur, yeniden adlandır, sil */
  function etiketDuzenleyici() {
    var baslikId = "etiket-duzen-baslik";
    var hata = el("div", { sinif: "alan-hata", ozn: { role: "alert" } });
    var yeniGirdi = el("input", { sinif: "alan", type: "text", placeholder: "Yeni etiket adı", maxLength: SINIR.etiketAdi, ozn: { "aria-label": "Yeni etiket adı" } });
    var ekleDugme = el("button", { sinif: "dugme dugme-ana", type: "button", metin: "Ekle" });
    var liste = el("ul", { sinif: "etiket-duzen-liste" });

    async function ekle() {
      var e = await etiketYarat(yeniGirdi.value, hata);
      if (!e) { yeniGirdi.focus(); return; }
      yeniGirdi.value = "";
      hata.textContent = "";
      listeCiz();
      yanMenuCiz();
      yeniGirdi.focus();
    }
    ekleDugme.addEventListener("click", ekle);
    yeniGirdi.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); ekle(); } });
    yeniGirdi.addEventListener("input", function () { hata.textContent = ""; });

    function listeCiz() {
      V.temizle(liste);
      var etiketler = siraliEtiketler();
      if (!etiketler.length) liste.appendChild(el("li", { sinif: "acilir-baslik", metin: "Henüz etiket yok." }));
      etiketler.forEach(function (e) {
        var girdi = el("input", { sinif: "alan", type: "text", value: e.ad, maxLength: SINIR.etiketAdi, ozn: { "aria-label": "Etiket adı: " + e.ad } });
        async function adlandir() {
          var ad = girdi.value.trim().replace(/\s+/g, " ");
          if (ad === e.ad) return;
          var h = etiketAdiHatasi(ad, e.id);
          if (h) { hata.textContent = h; girdi.value = e.ad; return; }
          hata.textContent = "";
          e.ad = ad;
          await dene(function () { return etiketKaydet(e); }, "Etiket adı kaydedilemedi.");
          girdi.setAttribute("aria-label", "Etiket adı: " + ad);
          yanMenuCiz();
          V.bildir("Etiket adı değiştirildi");
        }
        girdi.addEventListener("change", adlandir);
        girdi.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); girdi.blur(); } });
        liste.appendChild(el("li", null, V.simge("etiket", 20), girdi,
          V.simgeDugme("cop", "Etiketi sil: " + e.ad, function () { etiketSil(e.id, listeCiz); })));
      });
    }
    listeCiz();

    var kapat = V.simgeDugme("kapat", "Kapat", function () { p.kapat(); });
    var govde = el("div", { sinif: "pencere-govde" },
      el("div", { sinif: "pencere-ust" }, el("h2", { id: baslikId, metin: "Etiketleri düzenle" }), kapat),
      el("div", { sinif: "pencere-icerik" },
        el("div", { sinif: "etiket-yeni" }, yeniGirdi, ekleDugme), hata, liste),
      el("div", { sinif: "pencere-alt" }, el("button", { sinif: "dugme dugme-ana", type: "button", metin: "Bitti", on: { click: function () { p.kapat(); } } })));
    var p = V.pencereAc(govde, { sinif: "pencere-kucuk", baslikId: baslikId, ilkOdak: yeniGirdi, kapaninca: function () { ciz(); } });
  }

  async function etiketSil(id, sonra) {
    var e = durum.etiketler.get(id);
    if (!e) return;
    var kullanan = Array.from(durum.notlar.values()).filter(function (n) { return n.etiketler.indexOf(id) >= 0; });
    var evet = await V.onayla({
      baslik: "“" + V.kisalt(e.ad, 40) + "” etiketi silinsin mi?",
      mesaj: kullanan.length ? "Etiket " + kullanan.length + " nottan kaldırılacak. Notların kendisi silinmez." : "Bu etiket hiçbir notta kullanılmıyor.",
      evet: "Etiketi sil", tehlikeli: true
    });
    if (!evet) return;
    var eskiEtiket = kopya(e);
    var eskiNotlar = kullanan.map(kopya);
    var tamam = await dene(async function () {
      for (var i = 0; i < kullanan.length; i++) {
        kullanan[i].etiketler = kullanan[i].etiketler.filter(function (x) { return x !== id; });
        await notKaydet(kullanan[i]);
      }
      await depo.sil(ONEK_ETIKET + id);
      durum.etiketler.delete(id);
      return true;
    }, "Etiket silinemedi.");
    if (!tamam) return;
    if (durum.bolum === "etiket" && durum.etiketId === id) { history.replaceState(null, "", location.pathname + location.search); adrestenBolum(); }
    if (sonra) sonra();
    ciz();
    V.bildir("Etiket silindi", {
      geriAl: async function () {
        await depo.yaz(ONEK_ETIKET + eskiEtiket.id, eskiEtiket);
        durum.etiketler.set(eskiEtiket.id, eskiEtiket);
        for (var i = 0; i < eskiNotlar.length; i++) {
          var guncel = durum.notlar.get(eskiNotlar[i].id);
          if (guncel && guncel.etiketler.indexOf(id) < 0) { guncel.etiketler.push(id); await notKaydet(guncel); }
        }
        if (sonra) sonra();
        ciz();
      }
    });
  }

  /* =========================================================
     9. Düzenleyici penceresi
     ========================================================= */
  var acikDuzenleyici = null;

  function yeniNot(liste) {
    if (acikDuzenleyici) return;
    if (durum.arama) { dom.arama.value = ""; durum.arama = ""; aramaDugmeYenile(); ciz(); } /* yeni not aramada kaybolmasın */
    var n = V.kayitOlustur({
      baslik: "", metin: "", liste: !!liste, maddeler: [], renk: "varsayilan", sabit: false,
      etiketler: durum.bolum === "etiket" && durum.etiketId ? [durum.etiketId] : [],
      durum: "aktif", copaAtilma: null
    });
    if (liste) n.maddeler.push({ id: V.yeniId(), metin: "", bitti: false });
    duzenleyici(n, true);
  }

  function duzenleyiciAc(id) {
    var n = durum.notlar.get(id);
    if (n && !acikDuzenleyici) duzenleyici(kopya(n), false);
  }

  function otomatikBoy(t) {
    t.style.height = "auto";
    t.style.height = t.scrollHeight + "px";
  }

  function duzenleyici(taslak, yeni) {
    var salt = taslak.durum === "cop";  /* çöpteki not yalnız okunur */
    var kaydedildiMi = !yeni;            /* depoda karşılığı var mı */
    var gosterge = V.kayitGostergesi();
    var govde, baslikGirdi, metinGirdi, maddeKutusu, etiketKutusu, bilgiKutusu, sayac, renkDugme, raptiyeDugme, listeDugme, arsivDugme;

    /* ---- Kaydetme ---- */
    async function kaydet() {
      if (salt) return;
      if (!kaydedildiMi && bosMu(taslak)) { gosterge.bos(); return; }
      gosterge.kaydediliyor();
      try {
        var kayit = kopya(taslak);
        await notKaydet(kayit);
        taslak.degisme = kayit.degisme;
        kaydedildiMi = true;
        gosterge.kaydedildi();
        bilgiYenile();
      } catch (h) {
        gosterge.hata("Kaydedilemedi");
        V.hataGoster(h, "Not kaydedilemedi.");
      }
    }
    var gecikmeliKaydet = V.gecikmeli(kaydet, 450);
    function degisti() { if (salt) return; gosterge.kaydediliyor(); gecikmeliKaydet(); }

    /* ---- Başlık ---- */
    baslikGirdi = el("textarea", {
      sinif: "duz-baslik", rows: 1, placeholder: "Başlık", maxLength: SINIR.baslik, value: taslak.baslik, readOnly: salt,
      ozn: { "aria-label": "Başlık" },
      on: {
        input: function () { taslak.baslik = baslikGirdi.value.replace(/\n/g, " ").slice(0, SINIR.baslik); if (baslikGirdi.value !== taslak.baslik) baslikGirdi.value = taslak.baslik; otomatikBoy(baslikGirdi); degisti(); },
        keydown: function (o) {
          if (o.key === "Enter") { o.preventDefault(); if (taslak.liste) { var ilk = maddeKutusu.querySelector(".madde-metin"); if (ilk) ilk.focus(); else maddeEkle(null); } else metinGirdi.focus(); }
        }
      }
    });

    raptiyeDugme = V.simgeDugme("raptiye", "Sabitle", function () {
      taslak.sabit = !taslak.sabit;
      if (taslak.sabit && taslak.durum === "arsiv") { taslak.durum = "aktif"; aracYenile(); }
      raptiyeYenile(); degisti();
    });
    function raptiyeYenile() {
      V.temizle(raptiyeDugme).appendChild(V.simge(taslak.sabit ? "raptiyeDolu" : "raptiye"));
      raptiyeDugme.setAttribute("aria-pressed", taslak.sabit ? "true" : "false");
      raptiyeDugme.setAttribute("aria-label", taslak.sabit ? "Sabitlemeyi kaldır" : "Sabitle");
      raptiyeDugme.title = taslak.sabit ? "Sabitlemeyi kaldır" : "Sabitle";
      raptiyeDugme.style.color = taslak.sabit ? "var(--yildiz)" : "";
    }
    raptiyeYenile();
    if (salt) raptiyeDugme.hidden = true;

    /* ---- Metin ---- */
    metinGirdi = el("textarea", {
      sinif: "duz-metin", placeholder: "Not alın…", maxLength: SINIR.metin, value: taslak.metin, readOnly: salt,
      ozn: { "aria-label": "Not metni" },
      on: { input: function () { if (metinGirdi.value.length > SINIR.metin) metinGirdi.value = metinGirdi.value.slice(0, SINIR.metin); taslak.metin = metinGirdi.value; otomatikBoy(metinGirdi); sayacYenile(); degisti(); } }
    });

    /* ---- Liste maddeleri ---- */
    maddeKutusu = el("div");

    function maddeleriCiz(odakMaddeId, odakSonda) {
      V.temizle(maddeKutusu);
      var acik = taslak.maddeler.filter(function (m) { return !m.bitti; });
      var biten = taslak.maddeler.filter(function (m) { return m.bitti; });
      var ul = el("ul", { sinif: "duz-maddeler", ozn: { "aria-label": "Liste maddeleri" } });
      acik.forEach(function (m) { ul.appendChild(maddeSatiri(m)); });
      maddeKutusu.appendChild(ul);
      if (!salt) {
        maddeKutusu.appendChild(el("button", {
          sinif: "dugme dugme-hayalet madde-ekle", type: "button",
          on: { click: function () { maddeEkle(null); } }
        }, V.simge("arti", 20), "Liste öğesi ekle"));
      }
      if (biten.length) {
        var ayrinti = el("details", { sinif: "tamamlananlar", open: true },
          el("summary", { metin: biten.length + " tamamlanan madde" }),
          el("ul", { sinif: "duz-maddeler" }, biten.map(maddeSatiri)));
        maddeKutusu.appendChild(ayrinti);
      }
      maddeKutusu.querySelectorAll(".madde-metin").forEach(otomatikBoy);
      if (odakMaddeId) {
        var hedef = maddeKutusu.querySelector('[data-madde="' + cssKacis(odakMaddeId) + '"] .madde-metin');
        if (hedef) { hedef.focus(); if (odakSonda) { var u = hedef.value.length; hedef.setSelectionRange(u, u); } }
      }
      sayacYenile();
    }

    function maddeSatiri(m) {
      var metin = el("textarea", {
        sinif: "madde-metin", rows: 1, value: m.metin, placeholder: "Liste öğesi", maxLength: SINIR.madde, readOnly: salt,
        ozn: { "aria-label": "Madde" + (m.metin ? ": " + V.kisalt(m.metin, 40) : "") }
      });
      metin.addEventListener("input", function () {
        if (metin.value.indexOf("\n") >= 0) { /* yapıştırılan çok satırlı metin: her satır ayrı madde */
          var satirlar = metin.value.split(/\r?\n/);
          m.metin = satirlar.shift().slice(0, SINIR.madde);
          var i = taslak.maddeler.indexOf(m);
          var yeniler = satirlar.filter(function (s) { return s.trim(); }).map(function (s) { return { id: V.yeniId(), metin: s.slice(0, SINIR.madde), bitti: false }; });
          yeniler = yeniler.slice(0, Math.max(0, SINIR.maddeSayisi - taslak.maddeler.length));
          Array.prototype.splice.apply(taslak.maddeler, [i + 1, 0].concat(yeniler));
          degisti();
          maddeleriCiz(yeniler.length ? yeniler[yeniler.length - 1].id : m.id, true);
          return;
        }
        if (metin.value.length > SINIR.madde) metin.value = metin.value.slice(0, SINIR.madde);
        m.metin = metin.value;
        otomatikBoy(metin);
        degisti();
      });
      metin.addEventListener("keydown", function (o) {
        if (salt) return;
        if (o.key === "Enter" && !o.shiftKey && !o.ctrlKey && !o.metaKey) { o.preventDefault(); maddeEkle(m); }
        else if (o.key === "Backspace" && metin.value === "" && taslak.maddeler.length > 1) { o.preventDefault(); maddeSil(m, true); }
        else if (o.altKey && (o.key === "ArrowUp" || o.key === "ArrowDown")) { o.preventDefault(); maddeTasi(m, o.key === "ArrowUp" ? -1 : 1); }
      });
      var kutu = el("input", {
        sinif: "kutucuk", type: "checkbox", checked: m.bitti, disabled: salt,
        ozn: { "aria-label": m.bitti ? "İşareti kaldır" : "Tamamlandı olarak işaretle" },
        on: { change: function () { m.bitti = kutu.checked; degisti(); maddeleriCiz(); var y = maddeKutusu.querySelector('[data-madde="' + cssKacis(m.id) + '"] .kutucuk'); if (y) y.focus(); } }
      });
      return el("li", { sinif: "madde" + (m.bitti ? " bitti" : ""), veri: { madde: m.id } },
        kutu, metin,
        salt ? null : V.simgeDugme("kapat", "Maddeyi sil", function () { maddeSil(m, false); }));
    }

    function maddeEkle(sonrasina) {
      if (taslak.maddeler.length >= SINIR.maddeSayisi) { V.bildir("Bir listede en çok " + SINIR.maddeSayisi + " madde olabilir.", { tur: "hata" }); return; }
      var yeniMadde = { id: V.yeniId(), metin: "", bitti: false };
      var i = sonrasina ? taslak.maddeler.indexOf(sonrasina) + 1 : taslak.maddeler.filter(function (m) { return !m.bitti; }).length;
      /* açık maddelerin sonuna ekle; tamamlananların arasına girmesin */
      if (!sonrasina) {
        var sonAcik = -1;
        taslak.maddeler.forEach(function (m, k) { if (!m.bitti) sonAcik = k; });
        i = sonAcik + 1;
      }
      taslak.maddeler.splice(i, 0, yeniMadde);
      degisti();
      maddeleriCiz(yeniMadde.id);
    }

    function maddeSil(m, oncekineOdaklan) {
      var i = taslak.maddeler.indexOf(m);
      if (i < 0) return;
      var onceki = taslak.maddeler[i - 1] || taslak.maddeler[i + 1];
      taslak.maddeler.splice(i, 1);
      degisti();
      maddeleriCiz(onceki ? onceki.id : null, true);
      if (!onceki) { var b = maddeKutusu.querySelector(".madde-ekle"); if (b) b.focus(); }
    }

    function maddeTasi(m, yon) {
      var i = taslak.maddeler.indexOf(m);
      var j = i + yon;
      while (j >= 0 && j < taslak.maddeler.length && taslak.maddeler[j].bitti !== m.bitti) j += yon;
      if (j < 0 || j >= taslak.maddeler.length) return;
      taslak.maddeler.splice(i, 1);
      taslak.maddeler.splice(j, 0, m);
      degisti();
      maddeleriCiz(m.id, true);
    }

    /* ---- Metin <-> liste ---- */
    function turuDegistir() {
      var eski = kopya(taslak);
      if (taslak.liste) {
        taslak.metin = taslak.maddeler.map(function (m) { return m.metin; }).filter(function (s) { return s.trim(); }).join("\n").slice(0, SINIR.metin);
        taslak.maddeler = [];
        taslak.liste = false;
      } else {
        var satirlar = taslak.metin.split(/\r?\n/).filter(function (s) { return s.trim(); }).slice(0, SINIR.maddeSayisi);
        taslak.maddeler = satirlar.map(function (s) { return { id: V.yeniId(), metin: s.slice(0, SINIR.madde), bitti: false }; });
        if (!taslak.maddeler.length) taslak.maddeler.push({ id: V.yeniId(), metin: "", bitti: false });
        taslak.metin = "";
        taslak.liste = true;
      }
      icerikCiz();
      listeDugmeYenile();
      degisti();
      V.bildir(taslak.liste ? "Not listeye çevrildi" : "Liste düz metne çevrildi", {
        geriAl: function () {
          taslak.liste = eski.liste; taslak.metin = eski.metin; taslak.maddeler = eski.maddeler;
          icerikCiz(); listeDugmeYenile(); degisti();
        }
      });
    }

    /* ---- Etiketler ---- */
    etiketKutusu = el("div", { sinif: "duz-etiketler" });
    function etiketleriCiz() {
      V.temizle(etiketKutusu);
      taslak.etiketler.forEach(function (id) {
        var ad = etiketAdi(id);
        if (!ad) return;
        etiketKutusu.appendChild(el("span", { sinif: "cip" }, el("span", { metin: ad }),
          salt ? null : el("button", {
            type: "button", title: "Etiketi kaldır", ozn: { "aria-label": "Etiketi kaldır: " + ad },
            on: { click: function () { taslak.etiketler = taslak.etiketler.filter(function (x) { return x !== id; }); etiketleriCiz(); degisti(); } }
          }, V.simge("kapat", 14))));
      });
    }

    /* ---- Alt bilgi ve sayaç ---- */
    bilgiKutusu = el("span");
    sayac = el("span");
    function bilgiYenile() {
      bilgiKutusu.textContent = kaydedildiMi ? "Düzenlendi: " + V.tarihYaz(taslak.degisme) : "";
    }
    function sayacYenile() {
      var uzunluk = taslak.liste ? taslak.maddeler.length : taslak.metin.length;
      var sinir = taslak.liste ? SINIR.maddeSayisi : SINIR.metin;
      if (uzunluk >= sinir * 0.8) {
        sayac.textContent = uzunluk.toLocaleString("tr-TR") + " / " + sinir.toLocaleString("tr-TR") + (taslak.liste ? " madde" : " harf");
        sayac.className = "sinira-yakin";
      } else { sayac.textContent = ""; sayac.className = ""; }
    }

    /* ---- İçerik (metin ya da liste) ---- */
    var icerikKap = el("div");
    function icerikCiz() {
      V.temizle(icerikKap);
      if (taslak.liste) { icerikKap.appendChild(maddeKutusu); maddeleriCiz(); }
      else { icerikKap.appendChild(metinGirdi); metinGirdi.value = taslak.metin; requestAnimationFrame(function () { otomatikBoy(metinGirdi); }); }
      sayacYenile();
    }

    /* ---- Araç çubuğu ---- */
    renkDugme = V.simgeDugme("renk", "Renk", function () {
      V.acilirMenu(renkDugme, function (kutu, kapat) {
        kutu.appendChild(renkIzgarasi(taslak.renk, function (r) { kapat(); taslak.renk = r; renkUygula(); degisti(); }));
      }, { etiket: "Renk seç", yatay: true });
    }, { ozn: { "aria-haspopup": "menu" } });

    var etiketDugme = V.simgeDugme("etiket", "Etiketler", function () {
      V.acilirMenu(etiketDugme, function (kutu) {
        etiketSecici(kutu, taslak.etiketler.slice(), function (id, ekle) {
          if (ekle && taslak.etiketler.length >= SINIR.notEtiketi) { V.bildir("Bir nota en çok " + SINIR.notEtiketi + " etiket eklenebilir.", { tur: "hata" }); return; }
          taslak.etiketler = ekle ? taslak.etiketler.concat(id) : taslak.etiketler.filter(function (x) { return x !== id; });
          etiketleriCiz(); degisti();
        });
      }, { sinif: "etiket-secici", etiket: "Etiketler" });
    }, { ozn: { "aria-haspopup": "menu" } });

    listeDugme = V.simgeDugme("liste", "", turuDegistir);
    function listeDugmeYenile() {
      var e = taslak.liste ? "Düz metne çevir" : "Onay kutulu listeye çevir";
      V.temizle(listeDugme).appendChild(V.simge(taslak.liste ? "not" : "liste"));
      listeDugme.title = e; listeDugme.setAttribute("aria-label", e);
    }
    listeDugmeYenile();

    arsivDugme = V.simgeDugme("arsiv", "Arşivle", function () {
      taslak.durum = taslak.durum === "arsiv" ? "aktif" : "arsiv";
      if (taslak.durum === "arsiv") { taslak.sabit = false; raptiyeYenile(); }
      aracYenile(); degisti();
      V.bildir(taslak.durum === "arsiv" ? "Not arşivlenecek" : "Not arşivden çıkarılacak");
    });
    function aracYenile() {
      var arsivde = taslak.durum === "arsiv";
      V.temizle(arsivDugme).appendChild(V.simge(arsivde ? "arsivdenCikar" : "arsiv"));
      arsivDugme.title = arsivde ? "Arşivden çıkar" : "Arşivle";
      arsivDugme.setAttribute("aria-label", arsivDugme.title);
    }
    aracYenile();

    var dahaDugme = V.simgeDugme("daha", "Diğer işlemler", function () {
      V.acilirMenu(dahaDugme, function (kutu, kapat) {
        kutu.appendChild(V.menuOgesi("kopya", "Kopyasını oluştur", function () { kapat(false); kopyaOlustur(); }));
        kutu.appendChild(V.menuOgesi("cop", "Notu sil", function () { kapat(false); silVeKapat(); }, { tehlikeli: true }));
      }, { etiket: "Diğer işlemler" });
    }, { ozn: { "aria-haspopup": "menu" } });

    var kapatDugme = el("button", { sinif: "dugme dugme-hayalet", type: "button", metin: "Kapat", title: "Kapat (Esc)", on: { click: function () { pencere.kapat(); } } });

    var altCubuk;
    if (salt) {
      altCubuk = el("div", { sinif: "duz-alt" },
        el("button", { sinif: "dugme dugme-hayalet", type: "button", on: { click: function () { pencere.kapat("geri-yukle"); } } }, V.simge("geriYukle", 20), "Geri yükle"),
        el("button", { sinif: "dugme dugme-tehlike", type: "button", on: { click: function () { pencere.kapat("kalici-sil"); } } }, V.simge("cop", 20), "Kalıcı sil"),
        el("span", { sinif: "bosluk" }), kapatDugme);
    } else {
      altCubuk = el("div", { sinif: "duz-alt", ozn: { role: "toolbar", "aria-label": "Not araçları" } },
        renkDugme, etiketDugme, listeDugme, arsivDugme, dahaDugme,
        el("span", { sinif: "bosluk" }), gosterge.eleman, kapatDugme);
    }

    var baslikId = "duz-baslik-" + taslak.id;
    baslikGirdi.id = baslikId;
    govde = el("div", { sinif: "pencere-govde duzenleyici" },
      salt ? el("div", { sinif: "serit uyari duz-serit" }, V.simge("cop", 20), el("span", { metin: "Bu not çöp kutusunda. Düzenlemek için önce geri yükleyin." })) : null,
      el("div", { sinif: "duz-ust" }, baslikGirdi, raptiyeDugme),
      el("div", { sinif: "duz-govde" }, icerikKap, etiketKutusu, el("div", { sinif: "duz-bilgi" }, sayac, bilgiKutusu)),
      altCubuk);

    function renkUygula() { govde.style.setProperty("--kart-renk", "var(--renk-" + taslak.renk + ")"); renkDugme.setAttribute("aria-label", "Renk: " + RENK_ADLARI[taslak.renk]); }
    renkUygula();
    etiketleriCiz();
    icerikCiz();
    bilgiYenile();

    /* Ctrl+S: hemen kaydet; Ctrl+Enter: kapat */
    govde.addEventListener("keydown", function (o) {
      var ctrl = o.ctrlKey || o.metaKey;
      if (ctrl && (o.key === "s" || o.key === "S")) {
        o.preventDefault();
        if (salt) return;
        if (gecikmeliKaydet.bekliyorMu()) gecikmeliKaydet.hemen();
        else if (!kaydedildiMi && bosMu(taslak)) V.bildir("Boş not kaydedilmez. Önce bir şey yazın.");
        else kaydet();
      } else if (ctrl && o.key === "Enter") { o.preventDefault(); pencere.kapat(); }
    });

    /* ---- Kopya ve silme ---- */
    async function kopyaOlustur() {
      await kapanisKaydi();
      var k = kopya(taslak);
      var an = V.simdi();
      k.id = V.yeniId(); k.olusturma = an; k.degisme = an; k.sabit = false;
      k.maddeler = k.maddeler.map(function (m) { return { id: V.yeniId(), metin: m.metin, bitti: m.bitti }; });
      if (bosMu(k)) { V.bildir("Boş notun kopyası oluşturulmaz."); return; }
      if ((await dene(function () { return notKaydet(k).then(function () { return true; }); }, "Kopya oluşturulamadı.")) === undefined) return;
      pencere.kapat("kopya");
      V.bildir("Notun kopyası oluşturuldu");
    }

    async function silVeKapat() { pencere.kapat("sil"); }

    async function kapanisKaydi() {
      if (gecikmeliKaydet.bekliyorMu()) await gecikmeliKaydet.hemen();
    }

    var pencere = V.pencereAc(govde, {
      sinif: "pencere-duzenleyici tam-ekran-telefon",
      baslikId: null,
      etiket: salt ? "Not (çöp kutusunda)" : yeni ? "Yeni not" : "Notu düzenle",
      ilkOdak: ilkOdakSec(),
      kapaninca: async function (islem) {
        acikDuzenleyici = null;
        await kapanisKaydi();
        if (!salt && !kaydedildiMi && yeni) {
          if (!bosMu(taslak)) await kaydet();
          else if (islem !== "sil") { V.bildir("Boş not kaydedilmedi"); ciz(); return; }
        }
        if (islem === "sil") {
          if (kaydedildiMi) await copaGonder(taslak.id, true);
          else { ciz(); V.bildir("Not atıldı"); }
          return;
        }
        if (islem === "geri-yukle") { await copaGonder(taslak.id, false); return; }
        if (islem === "kalici-sil") { await kaliciSil(taslak.id); return; }
        ciz({ odakId: durum.notlar.has(taslak.id) ? taslak.id : null });
      }
    });
    acikDuzenleyici = pencere;

    /* İlk odak: yeni notta yazı alanı; var olan notta telefonda klavye açılmasın diye Kapat düğmesi */
    function ilkOdakSec() {
      var dokunmatik = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
      if (salt || (!yeni && dokunmatik)) return kapatDugme;
      if (taslak.liste) {
        var maddeler = maddeKutusu.querySelectorAll(".duz-maddeler .madde-metin");
        return maddeler.length ? maddeler[maddeler.length - 1] : baslikGirdi;
      }
      return metinGirdi;
    }

    requestAnimationFrame(function () {
      otomatikBoy(baslikGirdi);
      if (!taslak.liste) otomatikBoy(metinGirdi);
      var a = document.activeElement;
      if (a && a.tagName === "TEXTAREA" && !yeni) { var u = a.value.length; a.setSelectionRange(u, u); }
    });
  }

  /* =========================================================
     10. Arama
     ========================================================= */
  var aramaGecikmeli = V.gecikmeli(function () { ciz(); }, 140);

  function aramaTemizle() {
    dom.arama.value = "";
    durum.arama = "";
    aramaDugmeYenile();
    ciz();
    dom.arama.focus();
  }

  var aramaTemizleDugme;
  function aramaDugmeYenile() { aramaTemizleDugme.hidden = !dom.arama.value; }

  /* =========================================================
     11. Yedek
     ========================================================= */
  async function yedekIndir() {
    var sayi = await dene(function () { return V.yedek.indir({ uygulama: UYGULAMA, onekler: [ONEK_NOT, ONEK_ETIKET, ANAHTAR_AYAR], dosyaAdi: "voids-notes" }); }, "Yedek oluşturulamadı.");
    if (sayi !== undefined) V.bildir("Yedek indirildi (" + sayi + " kayıt)");
  }

  async function yedektenYukle() {
    var sonuc = await dene(function () {
      return V.yedek.geriYukle({ uygulama: UYGULAMA, onekler: [ONEK_NOT, ONEK_ETIKET, ANAHTAR_AYAR], dogrula: yedekDogrula });
    }, "Yedek geri yüklenemedi. Mevcut notlarınız olduğu gibi duruyor.");
    if (!sonuc) return;
    if (sonuc.yazilan) {
      durum.notlar.clear(); durum.etiketler.clear();
      await dene(yukle, "Notlar yeniden okunamadı.");
      adrestenBolum();
      ciz();
      V.bildir(sonuc.yazilan + " kayıt geri yüklendi" + (sonuc.atlanan ? ", " + sonuc.atlanan + " bozuk kayıt atlandı" : ""));
    }
  }

  /* =========================================================
     12. Kısayollar
     ========================================================= */
  var KISAYOLLAR = [
    { tus: "n", aciklama: "Yeni not", calis: function () { yeniNot(false); } },
    { tus: "l", aciklama: "Yeni liste", calis: function () { yeniNot(true); } },
    { tus: "/", aciklama: "Ara", gosterim: "/ / Ctrl+K", calis: function () { dom.arama.focus(); dom.arama.select(); } },
    { tus: "k", ctrl: true, calis: function () { dom.arama.focus(); dom.arama.select(); } },
    { tus: "s", ctrl: true, aciklama: "Kaydet (not açıkken)", penceredeDe: false, calis: function () { V.bildir("Notlar yazarken kendiliğinden kaydedilir."); } },
    { tus: "z", ctrl: true, yazidaDegil: true, aciklama: "Son işlemi geri al", calis: function () { if (!V.sonGeriAl()) V.bildir("Geri alınacak işlem yok."); } },
    { tus: "t", aciklama: "Koyu / açık tema", calis: function () { V.tema.degistir(); } },
    { tus: "?", aciklama: "Bu listeyi göster", gosterim: "?", calis: function () { V.kisayolPenceresi(KISAYOLLAR); } },
    { tus: "esc", yalnizGoster: true, aciklama: "Pencereyi kapat / aramayı temizle", gosterim: "Esc", calis: function () {} },
    { tus: "enter", yalnizGoster: true, aciklama: "Seçili notu aç", gosterim: "Enter", calis: function () {} },
    { tus: "p", yalnizGoster: true, aciklama: "Seçili notu sabitle", gosterim: "P", calis: function () {} },
    { tus: "e", yalnizGoster: true, aciklama: "Seçili notu arşivle", gosterim: "E", calis: function () {} },
    { tus: "delete", yalnizGoster: true, aciklama: "Seçili notu sil", gosterim: "Delete", calis: function () {} },
    { tus: "oklar", yalnizGoster: true, aciklama: "Notlar arasında gezin", gosterim: "← / → / ↑ / ↓", calis: function () {} },
    { tus: "alt+oklar", yalnizGoster: true, aciklama: "Liste maddesini yukarı/aşağı taşı", gosterim: "Alt+↑ / Alt+↓", calis: function () {} },
    { tus: "ctrl+enter", yalnizGoster: true, aciklama: "Notu kaydedip kapat", gosterim: "Ctrl+Enter", calis: function () {} }
  ];

  /* =========================================================
     13. Başlangıç
     ========================================================= */
  var cekmece = null;

  function kabukKur() {
    dom.kabuk = document.getElementById("kabuk");
    dom.yan = document.getElementById("yan-menu");
    dom.ana = document.getElementById("icerik");
    dom.arama = document.getElementById("arama-kutusu");

    var menuDugme = document.getElementById("menu-dugmesi");
    menuDugme.appendChild(V.simge("menu"));
    cekmece = V.cekmece(dom.kabuk, menuDugme, dom.yan);

    var aramaKap = dom.arama.parentNode;
    aramaKap.insertBefore(V.simge("ara", 20), dom.arama).classList.add("simge-arama");
    aramaTemizleDugme = V.simgeDugme("kapat", "Aramayı temizle", aramaTemizle, { hidden: true });
    aramaKap.appendChild(aramaTemizleDugme);
    dom.arama.addEventListener("input", function () { durum.arama = dom.arama.value; aramaDugmeYenile(); aramaGecikmeli(); });
    dom.arama.addEventListener("keydown", function (o) {
      if (o.key === "Escape") { o.preventDefault(); if (dom.arama.value) aramaTemizle(); else dom.arama.blur(); }
      if (o.key === "Enter") { o.preventDefault(); aramaGecikmeli.hemen(); var ilk = dom.ana.querySelector(".kart-ac"); if (ilk) ilk.focus(); }
    });

    var ustSag = document.getElementById("ust-sag");
    var gorunumDugme = V.simgeDugme("satirlar", "");
    function gorunumYenile() {
      var izgara = durum.ayarlar.gorunum !== "satir";
      var e = izgara ? "Liste görünümü" : "Izgara görünümü";
      V.temizle(gorunumDugme).appendChild(V.simge(izgara ? "satirlar" : "izgara"));
      gorunumDugme.title = e; gorunumDugme.setAttribute("aria-label", e);
    }
    gorunumDugme.addEventListener("click", function () { durum.ayarlar.gorunum = durum.ayarlar.gorunum === "satir" ? "izgara" : "satir"; gorunumYenile(); ayarKaydet(); ciz(); });
    gorunumDugme.classList.add("genis-ekran");
    dom.gorunumYenile = gorunumYenile;
    ustSag.appendChild(gorunumDugme);
    ustSag.appendChild(V.hesapDugmesi("Notların"));
    ustSag.appendChild(V.temaDugmesi());
    ustSag.appendChild(V.simgeDugme("klavye", "Klavye kısayolları (?)", function () { V.kisayolPenceresi(KISAYOLLAR); }, { sinif: "dugme dugme-simge genis-ekran" }));

    var yuzen = document.getElementById("yuzen-dugme");
    yuzen.appendChild(V.simge("arti", 28));
    yuzen.addEventListener("click", function () { yeniNot(false); });

    window.addEventListener("hashchange", function () { adrestenBolum(); ciz(); });
    window.addEventListener("popstate", function () { adrestenBolum(); ciz(); });
    V.kisayollar(KISAYOLLAR);
  }

  /* Kayıtlar başka sekmede ya da cihazda değişti: yeniden oku ve çiz */
  async function disaridanYenile() {
    if (document.querySelector(".acilir")) { setTimeout(disaridanYenile, 500); return; } /* açık menü elindeki notu kaybetmesin */
    durum.notlar.clear(); durum.etiketler.clear();
    await dene(yukle, "Notlar yeniden okunamadı.");
    dom.gorunumYenile();
    adrestenBolum();
    ciz();
  }

  async function basla() {
    kabukKur();
    await V.tema.baslat();
    try {
      await yukle();
    } catch (h) {
      V.temizle(dom.ana).appendChild(el("div", { sinif: "bos-ekran" },
        el("div", { sinif: "bos-simge" }, V.simge("uyari", 44)),
        el("h2", { metin: "Notlar açılamadı" }),
        el("p", { metin: "Kayıtlar okunurken bir sorun çıktı. Sayfayı yenilemeyi deneyin." }),
        el("button", { sinif: "dugme dugme-ana", type: "button", metin: "Yenile", on: { click: function () { location.reload(); } } })));
      if (window.console) console.error(h);
      return;
    }
    dom.gorunumYenile();
    adrestenBolum();
    ciz();
    document.addEventListener("void-depo", V.gecikmeli(disaridanYenile, 60));
    V.hesapBaslat();
    document.documentElement.dataset.hazir = "1"; /* testler için: uygulama açıldı */
  }

  /* Testlerin iç duruma bakabilmesi için küçük bir pencere */
  window.VoidNotes = { durum: durum, ciz: ciz, yedekDogrula: yedekDogrula, notTemizle: notTemizle, SINIR: SINIR };

  basla();
})();
