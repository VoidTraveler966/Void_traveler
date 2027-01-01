/* =========================================================
   Void's Saved — uygulama.js
   Bağlantı kaydetme, klasör, etiket, favori, arama, yedek.
   Yalnız http ve https adresleri kabul edilir. İnternetten hiçbir
   şey çekilmez (başlık ya da resim indirilmez).

   Kayıt anahtarları (hepsi depo.js üzerinden):
     kayitlar:baglanti:<id>   her bağlantı ayrı kayıt
     kayitlar:klasor:<id>     her klasör ayrı kayıt
     kayitlar:ayarlar         görünüm ve sıralama
     ortak:tema               koyu/açık tema
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var el = V.el;

  var UYGULAMA = "voids-kayitlar";
  var ONEK_B = "kayitlar:baglanti:";
  var ONEK_K = "kayitlar:klasor:";
  var ANAHTAR_AYAR = "kayitlar:ayarlar";
  var SINIR = { baslik: 300, aciklama: 1000, etiket: 30, etiketSayisi: 10, klasorAdi: 50, klasorSayisi: 100 };
  var SIRALAMALAR = [["yeni", "Yeni eklenen önce"], ["ad", "Başlığa göre (A–Z)"], ["site", "Siteye göre"]];
  var ROZET_RENKLERI = ["mavi", "turkuaz", "yesil", "sari", "turuncu", "kirmizi", "pembe", "mor", "lacivert"];

  /* ---------- Doğrulama ---------- */
  function etiketTemizle(e) { return V.etiketTemizle(e, SINIR.etiket); }

  function baglantiTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k) return null;
    var adres = V.guvenliAdres(v.adres);
    if (!adres) return null; /* http/https olmayan adres hiç yüklenmez */
    var etiketler = [];
    (Array.isArray(v.etiketler) ? v.etiketler : []).forEach(function (e) {
      var t = etiketTemizle(e);
      if (t && etiketler.length < SINIR.etiketSayisi && !etiketler.some(function (x) { return V.normalle(x) === V.normalle(t); })) etiketler.push(t);
    });
    return Object.assign(k, {
      adres: adres,
      baslik: V.metinAl(v.baslik, SINIR.baslik),
      aciklama: V.metinAl(v.aciklama, SINIR.aciklama),
      klasorId: typeof v.klasorId === "string" && v.klasorId ? v.klasorId.slice(0, 60) : null,
      etiketler: etiketler,
      favori: v.favori === true
    });
  }

  function klasorTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k) return null;
    var ad = V.metinAl(v.ad, SINIR.klasorAdi).trim();
    if (!ad) return null;
    var renk = V.renkGecerli(v.renk);
    return Object.assign(k, { ad: ad, renk: renk === "varsayilan" ? "mavi" : renk });
  }

  var baglantilar = V.koleksiyon(ONEK_B, baglantiTemizle);
  var klasorler = V.koleksiyon(ONEK_K, klasorTemizle);
  var ayar = V.ayarlar(ANAHTAR_AYAR, { gorunum: "liste", siralama: "yeni" }, function (v) {
    return { gorunum: v.gorunum === "kart" ? "kart" : "liste", siralama: SIRALAMALAR.some(function (s) { return s[0] === v.siralama; }) ? v.siralama : "yeni" };
  });

  function yedekDogrula(anahtar, veri) {
    if (anahtar === ANAHTAR_AYAR) return ayar.dogrula(anahtar, veri);
    if (anahtar.indexOf(ONEK_B) === 0) return baglantilar.dogrula(anahtar, veri);
    if (anahtar.indexOf(ONEK_K) === 0) return klasorler.dogrula(anahtar, veri);
    return null;
  }

  /* bolum: tumu | favori | klasorsuz | klasor | etiket */
  var durum = { bolum: "tumu", secim: null, arama: "" };
  var d = {};

  /* =========================================================
     1. Yardımcılar
     ========================================================= */
  function siraliKlasorler() { return klasorler.hepsi().sort(function (a, b) { return V.karsilastir(a.ad, b.ad); }); }

  function klasorVar(id) { return !!klasorler.al(id); }

  function tumEtiketler() {
    var sayac = new Map();
    baglantilar.hepsi().forEach(function (b) {
      b.etiketler.forEach(function (e) {
        var n = V.normalle(e);
        var o = sayac.get(n) || { ad: e, sayi: 0 };
        o.sayi++;
        sayac.set(n, o);
      });
    });
    return Array.from(sayac.values()).sort(function (a, b) { return V.karsilastir(a.ad, b.ad); });
  }

  function gorunenBaslik(b) { return b.baslik.trim() || V.alanAdi(b.adres) || b.adres; }

  function rozetRengi(alan) {
    var t = 0;
    for (var i = 0; i < alan.length; i++) t = (t * 31 + alan.charCodeAt(i)) >>> 0;
    return ROZET_RENKLERI[t % ROZET_RENKLERI.length];
  }

  function bolumdekiler() {
    var b = durum.bolum;
    return baglantilar.hepsi().filter(function (x) {
      if (b === "favori") return x.favori;
      if (b === "klasorsuz") return !x.klasorId || !klasorVar(x.klasorId);
      if (b === "klasor") return x.klasorId === durum.secim;
      if (b === "etiket") return x.etiketler.some(function (e) { return V.normalle(e) === V.normalle(durum.secim); });
      return true;
    });
  }

  function aramaMetni(x) {
    var k = x.klasorId && klasorler.al(x.klasorId);
    return V.normalle([x.baslik, x.adres, x.aciklama, x.etiketler.join(" "), k ? k.ad : ""].join("\n"));
  }

  function sirala(liste) {
    var s = ayar.deger.siralama;
    return liste.sort(function (a, b) {
      if (s === "ad") return V.karsilastir(gorunenBaslik(a), gorunenBaslik(b));
      if (s === "site") return V.karsilastir(V.alanAdi(a.adres), V.alanAdi(b.adres)) || (a.olusturma < b.olusturma ? 1 : -1);
      return a.olusturma < b.olusturma ? 1 : a.olusturma > b.olusturma ? -1 : 0;
    });
  }

  function bolumBasligi() {
    if (durum.arama.trim()) return "Arama sonuçları";
    if (durum.bolum === "favori") return "Favoriler";
    if (durum.bolum === "klasorsuz") return "Klasörsüz";
    if (durum.bolum === "klasor") { var k = klasorler.al(durum.secim); return k ? k.ad : "Klasör"; }
    if (durum.bolum === "etiket") return "#" + durum.secim;
    return "Bütün kayıtlar";
  }

  function bolumeGit(bolum, secim) {
    durum.bolum = bolum; durum.secim = secim || null;
    if (durum.arama) d.aramaTemizle(false);
    if (d.cekmece.acikMi()) d.cekmece.kapat(false);
    ciz();
    d.ana.focus({ preventScroll: true });
  }

  /* Adresi aynı sayılacak biçime çevirir (sondaki / ve www farkı önemsiz) */
  function adresAnahtari(a) {
    try { var u = new URL(a); return (u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/$/, "") + u.search).toLowerCase(); } catch (e) { return a; }
  }
  function ayniAdres(adres, haricId) {
    var k = adresAnahtari(adres);
    return baglantilar.hepsi().find(function (b) { return b.id !== haricId && adresAnahtari(b.adres) === k; }) || null;
  }

  /* =========================================================
     2. Yan menü
     ========================================================= */
  function yanMenuCiz() {
    var kap = V.temizle(d.yan);
    var hepsi = baglantilar.hepsi();
    function secili(b, s) { return !durum.arama && durum.bolum === b && (s === undefined || durum.secim === s); }
    kap.appendChild(V.yanOge("yerImi", "Bütün kayıtlar", { secili: secili("tumu"), sayi: hepsi.length, tik: function () { bolumeGit("tumu"); } }));
    kap.appendChild(V.yanOge("yildizYok", "Favoriler", { secili: secili("favori"), sayi: hepsi.filter(function (b) { return b.favori; }).length, tik: function () { bolumeGit("favori"); } }));
    kap.appendChild(el("div", { sinif: "yan-baslik", metin: "Klasörler" }));
    siraliKlasorler().forEach(function (k) {
      var n = hepsi.filter(function (b) { return b.klasorId === k.id; }).length;
      var oge = V.yanOge("klasor", k.ad, { secili: secili("klasor", k.id), sayi: n, tik: function () { bolumeGit("klasor", k.id); } });
      oge.querySelector("svg").style.color = "var(--nokta-" + k.renk + ")";
      kap.appendChild(oge);
    });
    var klasorsuz = hepsi.filter(function (b) { return !b.klasorId || !klasorVar(b.klasorId); }).length;
    if (klasorler.boyut()) kap.appendChild(V.yanOge("klasor", "Klasörsüz", { secili: secili("klasorsuz"), sayi: klasorsuz, tik: function () { bolumeGit("klasorsuz"); } }));
    kap.appendChild(V.yanOge("arti", "Yeni klasör", { tik: function () { klasorPenceresi(null); } }));
    var etiketler = tumEtiketler();
    if (etiketler.length) {
      kap.appendChild(el("div", { sinif: "yan-baslik", metin: "Etiketler" }));
      etiketler.slice(0, 40).forEach(function (e) {
        kap.appendChild(V.yanOge("etiket", e.ad, { secili: secili("etiket") && V.normalle(durum.secim) === V.normalle(e.ad), sayi: e.sayi, tik: function () { bolumeGit("etiket", e.ad); } }));
      });
    }
    V.yedekMenusu(kap, { uygulama: UYGULAMA, onekler: [ONEK_B, ONEK_K, ANAHTAR_AYAR], dosyaAdi: "voids-saved", dogrula: yedekDogrula, kisayollar: KISAYOLLAR, sonra: async function () { await hepsiniYukle(); ciz(); } });
  }

  /* =========================================================
     3. Ana alan
     ========================================================= */
  function ciz(secenek) {
    var s = secenek || {};
    yanMenuCiz();
    var ana = V.temizle(d.ana);
    V.kalicilikUyarisi(ana);
    var alan = el("div", { sinif: "kayit-alani" });
    ana.appendChild(alan);
    document.title = (bolumBasligi() === "Bütün kayıtlar" ? "" : bolumBasligi() + " · ") + "Void's Saved";

    var siraSecim = el("select", { sinif: "alan arac-secim", ozn: { "aria-label": "Sıralama" }, on: { change: function () { ayar.deger.siralama = siraSecim.value; ayar.kaydet(); ciz(); } } },
      SIRALAMALAR.map(function (x) { return el("option", { value: x[0], metin: x[1], selected: ayar.deger.siralama === x[0] }); }));
    var arac = el("div", { sinif: "arac" }, siraSecim);
    if (durum.bolum === "klasor" && !durum.arama) {
      var k = klasorler.al(durum.secim);
      if (k) { var md = V.simgeDugme("daha", "Klasör işlemleri", function () { klasorMenusu(md, k); }, { ozn: { "aria-haspopup": "menu" } }); arac.appendChild(md); }
    }
    alan.appendChild(el("div", { sinif: "bolum-baslik" }, el("h1", { metin: bolumBasligi() }), arac));

    /* Hızlı ekleme: adresi yapıştır, Enter */
    if (!durum.arama) {
      var girdi = el("input", { type: "url", id: "hizli-ekle-girdi", placeholder: "Bağlantıyı yapıştırın ve Enter'a basın", autocomplete: "off", spellcheck: false, maxLength: 2000, ozn: { "aria-label": "Kaydedilecek bağlantı" } });
      var hata = el("div", { sinif: "alan-hata ekle-hata", ozn: { role: "alert" } });
      girdi.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); hizliEkle(girdi, hata); } });
      girdi.addEventListener("input", function () { hata.textContent = ""; });
      alan.appendChild(el("div", { sinif: "hizli-ekle" }, V.simge("baglanti", 22), girdi,
        el("button", { sinif: "dugme dugme-ana dugme-kucuk", type: "button", metin: "Kaydet", on: { click: function () { hizliEkle(girdi, hata); } } }),
        V.simgeDugme("kalem", "Ayrıntılı ekle", function () { baglantiPenceresi(null, girdi.value); })));
      alan.appendChild(hata);
    }

    var kelimeler = V.normalle(durum.arama).split(/\s+/).filter(Boolean);
    var liste = kelimeler.length
      ? baglantilar.hepsi().filter(function (x) { var m = aramaMetni(x); return kelimeler.every(function (k) { return m.indexOf(k) >= 0; }); })
      : bolumdekiler();
    sirala(liste);

    if (!liste.length) { alan.appendChild(bosEkran(kelimeler.length)); return; }
    var ul = el("ul", { sinif: "baglantilar" + (ayar.deger.gorunum === "kart" ? " kart-gorunum" : ""), ozn: { "aria-label": bolumBasligi() } });
    var parca = document.createDocumentFragment();
    liste.forEach(function (x) { parca.appendChild(baglantiOgesi(x)); });
    ul.appendChild(parca);
    alan.appendChild(ul);
    if (s.odakId) odakla(s.odakId);
    if (s.odakEkle) { var g = document.getElementById("hizli-ekle-girdi"); if (g) g.focus(); }
  }

  function odakla(id) {
    var e = d.ana.querySelector('.baglanti[data-id="' + V.cssKacis(id) + '"] .baglanti-baslik');
    if (e) e.focus({ preventScroll: true });
  }

  function bosEkran(arama) {
    if (arama) return V.bosEkran("ara", "Eşleşen kayıt yok", "“" + V.kisalt(durum.arama, 60) + "” için bir şey bulunamadı.", ["Aramayı temizle", function () { d.aramaTemizle(); }]);
    if (durum.bolum === "favori") return V.bosEkran("yildizYok", "Favori yok", "Bir kaydın yanındaki yıldıza basınca burada görünür.");
    if (durum.bolum === "klasor") return V.bosEkran("klasor", "Bu klasör boş", "Yukarıya bir bağlantı yapıştırın; bu klasöre kaydedilir.");
    if (durum.bolum === "etiket") return V.bosEkran("etiket", "Bu etikette kayıt yok", null);
    if (durum.bolum === "klasorsuz") return V.bosEkran("klasor", "Klasörsüz kayıt yok", "Bütün kayıtlarınız bir klasörde.");
    return V.bosEkran("yerImi", "İlk bağlantınızı kaydedin", "Bir sayfanın adresini kopyalayın, yukarıdaki kutuya yapıştırıp Enter'a basın. Sonra başlık, klasör ve etiket ekleyebilirsiniz.");
  }

  function baglantiOgesi(x) {
    var adres = V.guvenliAdres(x.adres); /* her çizimde yeniden denetlenir */
    var alan = V.alanAdi(x.adres);
    var baslik = gorunenBaslik(x);
    var rozet = el("span", { sinif: "site-rozeti", metin: (alan.charAt(0) || "?").toLocaleUpperCase("tr"), ozn: { "aria-hidden": "true" } });
    rozet.style.setProperty("--rozet-renk", "var(--nokta-" + rozetRengi(alan) + ")");

    var ac = adres
      ? el("a", { sinif: "baglanti-baslik", href: adres, target: "_blank", rel: "noopener noreferrer nofollow", title: adres, on: { keydown: function (o) { baglantiTusu(o, x.id); } } }, V.kisalt(baslik, 160), V.simge("disBaglanti", 14))
      : el("span", { sinif: "baglanti-baslik", metin: baslik });

    var ciplar = el("div", { sinif: "baglanti-ciplar" });
    var k = x.klasorId && klasorler.al(x.klasorId);
    if (k && !(durum.bolum === "klasor" && durum.secim === k.id)) {
      var kc = el("button", { sinif: "cip klasor-cip", type: "button", title: "Klasörü aç", on: { click: function () { bolumeGit("klasor", k.id); } } }, el("span", { sinif: "nokta" }), k.ad);
      kc.style.setProperty("--klasor-renk", "var(--nokta-" + k.renk + ")");
      ciplar.appendChild(kc);
    }
    x.etiketler.forEach(function (e) {
      ciplar.appendChild(el("button", { sinif: "cip", type: "button", metin: "#" + e, title: "Bu etiketi göster", on: { click: function () { bolumeGit("etiket", e); } } }));
    });

    var favori = V.simgeDugme(x.favori ? "yildiz" : "yildizYok", x.favori ? "Favorilerden çıkar" : "Favorilere ekle", function () { favoriDegistir(x.id); },
      { sinif: "dugme dugme-simge favori", ozn: { "aria-pressed": x.favori ? "true" : "false" } });

    return el("li", { sinif: "baglanti", veri: { id: x.id } },
      rozet,
      el("div", { sinif: "baglanti-govde" }, ac,
        el("span", { sinif: "baglanti-adres", metin: V.kisalt(x.adres.replace(/^https?:\/\//, ""), 120) }),
        x.aciklama.trim() ? el("span", { sinif: "baglanti-aciklama", metin: V.kisalt(x.aciklama, 400) }) : null,
        ciplar.children.length ? ciplar : null),
      el("div", { sinif: "baglanti-arac" }, favori,
        V.simgeDugme("kopya", "Adresi kopyala", function () { kopyala(x.adres); }),
        V.simgeDugme("kalem", "Düzenle (E)", function () { baglantiPenceresi(x.id); }),
        V.simgeDugme("cop", "Sil (Delete)", function () { baglantiSil(x.id); })));
  }

  function baglantiTusu(o, id) {
    if (o.ctrlKey || o.metaKey || o.altKey) return;
    if (o.key === "Delete") { o.preventDefault(); baglantiSil(id); }
    else if (o.key === "e" || o.key === "E") { o.preventDefault(); baglantiPenceresi(id); }
    else if (o.key === "ArrowDown" || o.key === "ArrowUp") {
      o.preventDefault();
      var hepsi = Array.prototype.slice.call(d.ana.querySelectorAll(".baglanti-baslik"));
      var i = hepsi.indexOf(o.target);
      var h = hepsi[i + (o.key === "ArrowDown" ? 1 : -1)];
      if (h) h.focus();
    }
  }

  /* =========================================================
     4. Bağlantı işlemleri
     ========================================================= */
  function adresHatasi(ham) {
    if (!String(ham || "").trim()) return "Önce bir adres yazın ya da yapıştırın.";
    var a = V.guvenliAdres(ham);
    if (!a) return "Bu adres kaydedilemiyor. Yalnız http:// ya da https:// ile başlayan web adresleri kabul edilir.";
    return null;
  }

  async function hizliEkle(girdi, hata) {
    var h = adresHatasi(girdi.value);
    if (h) { hata.textContent = h; girdi.focus(); return; }
    var adres = V.guvenliAdres(girdi.value);
    var var_ = ayniAdres(adres, null);
    if (var_) { hata.textContent = "Bu bağlantı zaten kayıtlı: " + V.kisalt(gorunenBaslik(var_), 60); girdi.select(); return; }
    var b = V.kayitOlustur({
      adres: adres, baslik: "", aciklama: "", etiketler: [], favori: durum.bolum === "favori",
      klasorId: durum.bolum === "klasor" ? durum.secim : null
    });
    if (durum.bolum === "etiket") b.etiketler = [durum.secim];
    if ((await V.dene(function () { return baglantilar.kaydet(b); }, "Bağlantı kaydedilemedi.")) === undefined) return;
    ciz({ odakEkle: true });
    V.bildir("Bağlantı kaydedildi", { sure: 5000 });
  }

  async function favoriDegistir(id) {
    var b = baglantilar.al(id);
    if (!b) return;
    b.favori = !b.favori;
    await V.dene(function () { return baglantilar.kaydet(b); }, "Favori kaydedilemedi.");
    ciz({ odakId: id });
  }

  async function baglantiSil(id) {
    var b = baglantilar.al(id);
    if (!b) return;
    var yedek = V.kopya(b);
    var hepsi = Array.prototype.slice.call(d.ana.querySelectorAll(".baglanti"));
    var i = hepsi.findIndex(function (e) { return e.dataset.id === id; });
    var komsu = hepsi[i + 1] || hepsi[i - 1];
    if ((await V.dene(function () { return baglantilar.sil(id).then(function () { return true; }); }, "Bağlantı silinemedi.")) === undefined) return;
    ciz({ odakId: komsu ? komsu.dataset.id : null });
    V.bildir("Bağlantı silindi", { geriAl: async function () { await baglantilar.geriYaz(yedek); ciz({ odakId: id }); } });
  }

  function kopyala(metin) {
    function eski() {
      var t = el("textarea", { value: metin, readOnly: true, stil: { position: "fixed", opacity: "0", top: "0" } });
      document.body.appendChild(t); t.select();
      var tamam = false;
      try { tamam = document.execCommand("copy"); } catch (e) { tamam = false; }
      t.remove();
      V.bildir(tamam ? "Adres kopyalandı" : "Kopyalanamadı. Adresi elle seçip kopyalayın.", tamam ? {} : { tur: "hata" });
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(metin).then(function () { V.bildir("Adres kopyalandı"); }, eski);
    else eski();
  }

  function etiketGirdisi(baslangic) {
    return V.etiketGirdisi(baslangic, { oneriler: tumEtiketler().map(function (e) { return e.ad; }), sayi: SINIR.etiketSayisi, uzunluk: SINIR.etiket });
  }

  var acik = false;
  function baglantiPenceresi(id, onAdres) {
    if (acik) return;
    var mevcut = id ? baglantilar.al(id) : null;
    if (id && !mevcut) return;
    acik = true;
    var adres = el("input", { sinif: "alan", type: "url", value: mevcut ? mevcut.adres : (onAdres || "").trim(), placeholder: "https://…", maxLength: 2000, spellcheck: false, autocomplete: "off" });
    var baslik = el("input", { sinif: "alan", type: "text", value: mevcut ? mevcut.baslik : "", placeholder: "Boş bırakılırsa site adı görünür", maxLength: SINIR.baslik, autocomplete: "off" });
    var aciklama = el("textarea", { sinif: "alan", rows: 3, value: mevcut ? mevcut.aciklama : "", placeholder: "Neden kaydettiniz? (isteğe bağlı)", maxLength: SINIR.aciklama });
    var klasor = el("select", { sinif: "alan" }, el("option", { value: "", metin: "Klasörsüz" }),
      siraliKlasorler().map(function (k) { return el("option", { value: k.id, metin: k.ad, selected: mevcut ? mevcut.klasorId === k.id : (durum.bolum === "klasor" && durum.secim === k.id) }); }));
    var etiket = etiketGirdisi(mevcut ? mevcut.etiketler : (durum.bolum === "etiket" ? [durum.secim] : []));
    var favori = el("input", { sinif: "kutucuk", type: "checkbox", checked: mevcut ? mevcut.favori : durum.bolum === "favori" });
    var hata = el("div", { sinif: "alan-hata", ozn: { role: "alert" } });

    async function kaydet() {
      var h = adresHatasi(adres.value);
      if (h) { hata.textContent = h; adres.focus(); return; }
      var a = V.guvenliAdres(adres.value);
      var ayni = ayniAdres(a, mevcut && mevcut.id);
      if (ayni) { hata.textContent = "Bu bağlantı zaten kayıtlı: " + V.kisalt(gorunenBaslik(ayni), 60); adres.focus(); return; }
      var b = mevcut ? V.kopya(mevcut) : V.kayitOlustur({});
      Object.assign(b, { adres: a, baslik: baslik.value.trim(), aciklama: aciklama.value.trim(), klasorId: klasor.value || null, etiketler: etiket.deger(), favori: favori.checked });
      if ((await V.dene(function () { return baglantilar.kaydet(b); }, "Bağlantı kaydedilemedi.")) === undefined) return;
      p.kapat("kaydedildi");
      ciz({ odakId: b.id });
      V.bildir(mevcut ? "Değişiklikler kaydedildi" : "Bağlantı kaydedildi");
    }
    adres.addEventListener("input", function () { hata.textContent = ""; });
    [adres, baslik].forEach(function (g) { g.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); kaydet(); } }); });

    var p = V.formPenceresi({
      baslik: mevcut ? "Bağlantıyı düzenle" : "Yeni bağlantı", sinif: "tam-ekran-telefon", ilkOdak: mevcut ? baslik : adres, kaydet: kaydet,
      icerik: el("div", null, V.alan("Adres", adres), hata, V.alan("Başlık", baslik), V.alan("Açıklama", aciklama), V.alan("Klasör", klasor),
        V.alan("Etiketler", etiket.eleman, "En çok " + SINIR.etiketSayisi + " etiket. Virgülle de ayırabilirsiniz."),
        el("label", { sinif: "onay-satiri" }, favori, "Favorilere ekle")),
      dugmeler: [el("button", { sinif: "dugme dugme-hayalet", type: "button", metin: "Vazgeç", on: { click: function () { p.kapat(null); } } }),
        el("button", { sinif: "dugme dugme-ana", type: "button", metin: "Kaydet", title: "Kaydet (Ctrl+S)", on: { click: kaydet } })],
      kapaninca: function () { acik = false; }
    });
  }

  /* =========================================================
     5. Klasörler
     ========================================================= */
  function klasorAdiHatasi(ad, haricId) {
    if (!ad) return "Klasör adı boş olamaz.";
    var n = V.normalle(ad);
    if (klasorler.hepsi().some(function (k) { return k.id !== haricId && V.normalle(k.ad) === n; })) return "Bu adda bir klasör zaten var.";
    if (!haricId && klasorler.boyut() >= SINIR.klasorSayisi) return "En çok " + SINIR.klasorSayisi + " klasör oluşturabilirsiniz.";
    return null;
  }

  function klasorPenceresi(k) {
    if (acik) return;
    acik = true;
    var girdi = el("input", { sinif: "alan", type: "text", maxLength: SINIR.klasorAdi, value: k ? k.ad : "", placeholder: "Örn. Okunacaklar", autocomplete: "off" });
    var renk = k ? k.renk : "mavi";
    var izgaraKap = el("div");
    function renkCiz() { V.temizle(izgaraKap).appendChild(V.renkIzgarasi(renk, function (r) { renk = r; renkCiz(); izgaraKap.querySelector('[aria-checked="true"]').focus(); }, { nokta: true, varsayilansiz: true, etiket: "Klasör rengi" })); }
    renkCiz();
    var hata = el("div", { sinif: "alan-hata", ozn: { role: "alert" } });
    async function kaydet() {
      var ad = girdi.value.trim().replace(/\s+/g, " ");
      var h = klasorAdiHatasi(ad, k && k.id);
      if (h) { hata.textContent = h; girdi.focus(); return; }
      var yeni = k ? k : V.kayitOlustur({});
      yeni.ad = ad; yeni.renk = renk;
      if ((await V.dene(function () { return klasorler.kaydet(yeni); }, "Klasör kaydedilemedi.")) === undefined) return;
      p.kapat(true);
      if (!k) { durum.bolum = "klasor"; durum.secim = yeni.id; }
      ciz({ odakEkle: !k });
      V.bildir(k ? "Klasör güncellendi" : "Klasör oluşturuldu");
    }
    girdi.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); kaydet(); } });
    girdi.addEventListener("input", function () { hata.textContent = ""; });
    var p = V.formPenceresi({
      baslik: k ? "Klasörü düzenle" : "Yeni klasör", sinif: "pencere-kucuk", ilkOdak: girdi, kaydet: kaydet,
      icerik: el("div", null, V.alan("Klasör adı", girdi), hata, el("div", { sinif: "alan-grup" }, el("span", { sinif: "alan-etiket", metin: "Renk" }), izgaraKap)),
      dugmeler: [el("button", { sinif: "dugme dugme-hayalet", type: "button", metin: "Vazgeç", on: { click: function () { p.kapat(null); } } }),
        el("button", { sinif: "dugme dugme-ana", type: "button", metin: k ? "Kaydet" : "Oluştur", on: { click: kaydet } })],
      kapaninca: function () { acik = false; }
    });
  }

  function klasorMenusu(capa, k) {
    V.acilirMenu(capa, function (kutu, kapat) {
      kutu.appendChild(V.menuOgesi("kalem", "Klasörü düzenle", function () { kapat(false); klasorPenceresi(k); }));
      kutu.appendChild(V.menuOgesi("cop", "Klasörü sil", function () { kapat(false); klasorSil(k); }, { tehlikeli: true }));
    }, { etiket: "Klasör işlemleri" });
  }

  async function klasorSil(k) {
    var icindekiler = baglantilar.hepsi().filter(function (b) { return b.klasorId === k.id; });
    var evet = await V.onayla({
      baslik: "“" + V.kisalt(k.ad, 40) + "” klasörü silinsin mi?",
      mesaj: icindekiler.length ? "İçindeki " + icindekiler.length + " bağlantı silinmez, Klasörsüz bölümüne geçer." : "Klasör boş.",
      evet: "Klasörü sil", tehlikeli: true
    });
    if (!evet) return;
    var yedekK = V.kopya(k), yedekB = icindekiler.map(V.kopya);
    var tamam = await V.dene(async function () {
      for (var i = 0; i < icindekiler.length; i++) { icindekiler[i].klasorId = null; await baglantilar.kaydet(icindekiler[i]); }
      await klasorler.sil(k.id);
      return true;
    }, "Klasör silinemedi.");
    if (!tamam) return;
    durum.bolum = "tumu"; durum.secim = null;
    ciz();
    V.bildir("Klasör silindi", {
      geriAl: async function () {
        await klasorler.geriYaz(yedekK);
        for (var i = 0; i < yedekB.length; i++) { var g = baglantilar.al(yedekB[i].id); if (g && !g.klasorId) { g.klasorId = yedekK.id; await baglantilar.kaydet(g); } }
        durum.bolum = "klasor"; durum.secim = yedekK.id;
        ciz();
      }
    });
  }

  /* =========================================================
     6. Kısayollar ve başlangıç
     ========================================================= */
  var KISAYOLLAR = [
    { tus: "n", aciklama: "Yeni bağlantı", calis: function () { var g = document.getElementById("hizli-ekle-girdi"); if (g) g.focus(); else baglantiPenceresi(null); } },
    { tus: "y", aciklama: "Yeni klasör", calis: function () { klasorPenceresi(null); } },
    { tus: "/", aciklama: "Ara", gosterim: "/ / Ctrl+K", calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "k", ctrl: true, calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "s", ctrl: true, aciklama: "Kaydet (pencere açıkken)", calis: function () { V.bildir("Bağlantı penceresinde Ctrl+S kaydeder."); } },
    { tus: "z", ctrl: true, yazidaDegil: true, aciklama: "Son işlemi geri al", calis: function () { if (!V.sonGeriAl()) V.bildir("Geri alınacak işlem yok."); } },
    { tus: "t", aciklama: "Koyu / açık tema", calis: function () { V.tema.degistir(); } },
    { tus: "?", aciklama: "Bu listeyi göster", gosterim: "?", calis: function () { V.kisayolPenceresi(KISAYOLLAR); } },
    { tus: "enter", yalnizGoster: true, aciklama: "Seçili bağlantıyı yeni sekmede aç", gosterim: "Enter", calis: function () {} },
    { tus: "e", yalnizGoster: true, aciklama: "Seçili bağlantıyı düzenle", gosterim: "E", calis: function () {} },
    { tus: "delete", yalnizGoster: true, aciklama: "Seçili bağlantıyı sil", gosterim: "Delete", calis: function () {} },
    { tus: "oklar", yalnizGoster: true, aciklama: "Bağlantılar arasında gezin", gosterim: "↑ / ↓", calis: function () {} }
  ];

  async function hepsiniYukle() { await baglantilar.yukle(); await klasorler.yukle(); await ayar.yukle(); }

  async function basla() {
    var gorunumDugme = V.simgeDugme("izgara", "");
    function gorunumYenile() {
      var kart = ayar.deger.gorunum === "kart";
      var e = kart ? "Liste görünümü" : "Kart görünümü";
      V.temizle(gorunumDugme).appendChild(V.simge(kart ? "satirlar" : "izgara"));
      gorunumDugme.title = e; gorunumDugme.setAttribute("aria-label", e);
    }
    gorunumDugme.classList.add("genis-ekran");
    gorunumDugme.addEventListener("click", function () { ayar.deger.gorunum = ayar.deger.gorunum === "kart" ? "liste" : "kart"; ayar.kaydet(); gorunumYenile(); ciz(); });
    d = V.kabukBaglan({
      hesap: "Kayıtların",
      kisayollar: KISAYOLLAR, ustDugmeler: [gorunumDugme],
      yeni: function () { baglantiPenceresi(null); },
      aramada: function (m) { durum.arama = m; ciz(); },
      aramaEnter: function () { var ilk = d.ana.querySelector(".baglanti-baslik"); if (ilk) ilk.focus(); }
    });
    await V.tema.baslat();
    try { await hepsiniYukle(); } catch (h) { V.acilisHatasi(d.ana, "Kayıtlar", h); return; }
    gorunumYenile();
    ciz();
    V.disariyiDinle({ yukle: hepsiniYukle, ciz: function () {
      if (durum.bolum === "klasor" && !klasorVar(durum.secim)) { durum.bolum = "tumu"; durum.secim = null; }
      gorunumYenile(); ciz();
    } });
    document.documentElement.dataset.hazir = "1";
  }

  window.VoidSaved = { baglantilar: baglantilar, klasorler: klasorler, ayar: ayar, durum: durum, ciz: ciz, yedekDogrula: yedekDogrula };
  basla();
})();
