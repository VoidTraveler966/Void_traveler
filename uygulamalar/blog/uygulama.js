/* =========================================================
   Void's Blog — uygulama.js
   Yazı yazma (biçimli), taslak, yayınlama, yazı listesi,
   blog sayfası ve okuma sayfası.

   Kayıt anahtarları (hepsi depo.js üzerinden):
     blog:yazi:<id>     her yazı ayrı kayıt
     blog:ayarlar       blog adı, açıklama, sıralama
     ortak:tema         koyu/açık tema

   "Yayınla" şimdilik yazıyı bu cihazdaki blog sayfasına koyar;
   internete hiçbir şey gönderilmez. Başkalarına açma
   ortak/paylasma.js içinde; linki açan kişi #/y/<kod> adresinde okur.

   Ekranlar adres çubuğundaki # ile değişir:
     #/            yazılarım (liste)
     #/yaz/<id>    yazı düzenleme
     #/oku/<id>    okuma sayfası
     #/blog        blog sayfası (yayındaki yazılar, okur gözüyle)
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var P = V.paylasma;
  var Z = V.zengin;
  var el = V.el;

  var UYGULAMA = "voids-blog";
  var ONEK_Y = "blog:yazi:";
  var ANAHTAR_AYAR = "blog:ayarlar";
  var SINIR = { baslik: 200, icerik: 60000, etiket: 30, etiketSayisi: 10, blogAdi: 80, aciklama: 300 };
  var SIRALAMALAR = [["degisme", "Son değişen önce"], ["yayin", "Son yayınlanan önce"], ["ad", "Başlığa göre (A–Z)"]];

  function kimlikMi(s) { return typeof s === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(s); }

  function yaziTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k || !kimlikMi(v.id)) return null;
    var etiketler = [];
    (Array.isArray(v.etiketler) ? v.etiketler : []).forEach(function (e) {
      var t = V.etiketTemizle(e, SINIR.etiket);
      if (t && etiketler.length < SINIR.etiketSayisi && !etiketler.some(function (x) { return V.normalle(x) === V.normalle(t); })) etiketler.push(t);
    });
    var yayinda = v.durum === "yayinda";
    return Object.assign(k, {
      baslik: V.metinAl(v.baslik, SINIR.baslik),
      icerik: Z.temizle(v.icerik, SINIR.icerik),
      durum: yayinda ? "yayinda" : "taslak",
      yayinTarihi: V.gecerliTarihMi(v.yayinTarihi) ? v.yayinTarihi : (yayinda ? k.olusturma : null),
      etiketler: etiketler
    });
  }

  var yazilar = V.koleksiyon(ONEK_Y, yaziTemizle);
  var ayar = V.ayarlar(ANAHTAR_AYAR, { ad: "", aciklama: "", siralama: "degisme" }, function (v) {
    return {
      ad: V.metinAl(v.ad, SINIR.blogAdi), aciklama: V.metinAl(v.aciklama, SINIR.aciklama),
      siralama: SIRALAMALAR.some(function (s) { return s[0] === v.siralama; }) ? v.siralama : "degisme"
    };
  });

  function yedekDogrula(anahtar, veri) {
    if (anahtar === ANAHTAR_AYAR) return ayar.dogrula(anahtar, veri);
    if (anahtar.indexOf(ONEK_Y) === 0) return yazilar.dogrula(anahtar, veri);
    return null;
  }

  /* ekran: liste | yaz | oku | blog | herkes (ortak sayfa) | acik (linkle açılan başkasının yazısı) | yok */
  var durum = { ekran: "liste", bolum: "tumu", secim: null, arama: "", yaziId: null };
  var taslak = null; /* düzenlenen yazı: { yazi, kaydedildi, duzenleyici, gosterge } */
  var ortak = null;  /* herkesin yazıları: { yazilar, sayfa, devam, yukleniyor, hata } */
  var acik = null;   /* linkle açılan yazı: { kod, kayit, blog, paylasan, hata } */
  var d = {};

  /* =========================================================
     1. Yardımcılar
     ========================================================= */
  function yaziAdi(y) { return y.baslik.trim() || "Başlıksız yazı"; }
  function blogAdi() { return ayar.deger.ad.trim() || "Blogum"; }
  function ozet(y, n) { return V.kisalt(Z.metin(y.icerik).replace(/\s+/g, " ").trim(), n || 200); }
  function okumaSuresi(model) { var k = Z.kelimeSayisi(model); return Math.max(1, Math.round(k / 200)); }
  function sayiYaz(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  var uzunTarih = null;
  try { uzunTarih = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { uzunTarih = null; }
  function tarihUzun(iso) { var t = new Date(iso); return isNaN(t) ? "" : uzunTarih ? uzunTarih.format(t) : t.toLocaleDateString(); }

  function bosMu(y) { return !y.baslik.trim() && Z.bosMu(y.icerik) && !y.etiketler.length; }

  function tumEtiketler() {
    var sayac = new Map();
    yazilar.hepsi().forEach(function (y) {
      y.etiketler.forEach(function (e) { var n = V.normalle(e); var o = sayac.get(n) || { ad: e, sayi: 0 }; o.sayi++; sayac.set(n, o); });
    });
    return Array.from(sayac.values()).sort(function (a, b) { return V.karsilastir(a.ad, b.ad); });
  }

  function yayindakiler() {
    return yazilar.hepsi().filter(function (y) { return y.durum === "yayinda"; })
      .sort(function (a, b) { return a.yayinTarihi < b.yayinTarihi ? 1 : a.yayinTarihi > b.yayinTarihi ? -1 : 0; });
  }

  /* =========================================================
     2. Adres (#) ile ekran değiştirme
     ========================================================= */
  function rotaCoz() {
    var p = location.hash.replace(/^#\/?/, "").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ""; } });
    if (p[0] === "yaz" && kimlikMi(p[1])) return { ekran: "yaz", id: p[1] };
    if (p[0] === "oku" && kimlikMi(p[1])) return { ekran: "oku", id: p[1] };
    if (p[0] === "y" && kimlikMi(p[1])) return { ekran: "acik", id: p[1] };
    if (p[0] === "herkes") return { ekran: "herkes" };
    if (p[0] === "blog") return { ekran: "blog" };
    return { ekran: "liste" };
  }
  function git(adres) {
    if (location.hash === adres || (adres === "#/" && !location.hash)) goster();
    else location.hash = adres;
  }

  async function taslakBirak() {
    if (!taslak) return;
    if (zamanla.bekliyorMu()) await zamanla.hemen();
    taslak = null;
  }

  var sira = Promise.resolve();
  function goster() { sira = sira.then(gosterIc, gosterIc); return sira; }
  async function gosterIc() {
    var r = rotaCoz();
    if (taslak && !(r.ekran === "yaz" && r.id === taslak.yazi.id)) await taslakBirak();
    if (d.cekmece && d.cekmece.acikMi()) d.cekmece.kapat(false);
    durum.ekran = r.ekran;
    durum.yaziId = r.id || null;
    if (r.ekran === "yaz" && !taslak) {
      var y = yazilar.al(r.id);
      if (!y) durum.ekran = "yok";
      else taslak = { yazi: V.kopya(y), kaydedildi: true };
    }
    if (r.ekran === "oku" && !yazilar.al(r.id)) durum.ekran = "yok";
    document.body.classList.toggle("acik-sayfa", r.ekran === "acik");
    if (r.ekran === "herkes") ortakYukle(0);
    if (r.ekran !== "acik") acik = null;
    else if (!acik || acik.kod !== r.id) acikYukle(r.id);
    ciz();
    window.scrollTo(0, 0);
    var ae = document.activeElement;
    if (!ae || ae === document.body || !d.ana.contains(ae)) d.ana.focus({ preventScroll: true });
  }

  /* =========================================================
     3. Kendiliğinden kaydetme
     ========================================================= */
  async function taslakKaydet() {
    var t = taslak;
    if (!t) return;
    if (t.duzenleyici) t.yazi.icerik = t.duzenleyici.model();
    if (!t.kaydedildi && bosMu(t.yazi)) { if (t.gosterge) t.gosterge.bos(); return; }
    if (t.gosterge) t.gosterge.kaydediliyor();
    try {
      var kayit = V.kopya(t.yazi);
      await yazilar.kaydet(kayit);
      t.yazi.degisme = kayit.degisme;
      t.kaydedildi = true;
      P.guncelle(kayit);
      if (t.gosterge) t.gosterge.kaydedildi();
    } catch (h) {
      if (t.gosterge) t.gosterge.hata("Kaydedilemedi");
      V.hataGoster(h, "Yazı kaydedilemedi. Yazdıklarınız bu sayfada duruyor.");
    }
  }
  var zamanla = V.gecikmeli(taslakKaydet, 600);
  function degisti() {
    if (!taslak) return;
    if (taslak.gosterge) taslak.gosterge.kaydediliyor();
    zamanla();
    sayacGecikmeli();
  }
  var sayacGecikmeli = V.gecikmeli(function () { sayacYenile(); }, 300);

  /* =========================================================
     4. Yan menü ve çizim
     ========================================================= */
  function yanMenuCiz() {
    var kap = V.temizle(d.yan);
    var hepsi = yazilar.hepsi();
    function secili(b, s) { return durum.ekran === "liste" && !durum.arama && durum.bolum === b && (s === undefined || durum.secim === s); }
    function bolumeGit(b, s) { durum.bolum = b; durum.secim = s || null; if (durum.arama) d.aramaTemizle(false); git("#/"); }
    kap.appendChild(V.yanOge("yazi", "Bütün yazılar", { secili: secili("tumu"), sayi: hepsi.length, tik: function () { bolumeGit("tumu"); } }));
    kap.appendChild(V.yanOge("kalem", "Taslaklar", { secili: secili("taslak"), sayi: hepsi.filter(function (y) { return y.durum === "taslak"; }).length, tik: function () { bolumeGit("taslak"); } }));
    kap.appendChild(V.yanOge("yayin", "Yayındakiler", { secili: secili("yayinda"), sayi: hepsi.filter(function (y) { return y.durum === "yayinda"; }).length, tik: function () { bolumeGit("yayinda"); } }));
    kap.appendChild(V.yanOge("goz", "Blog sayfam", { secili: durum.ekran === "blog", tik: function () { git("#/blog"); } }));
    kap.appendChild(V.yanOge("kisi", "Herkesin yazıları", { secili: durum.ekran === "herkes", tik: function () { git("#/herkes"); } }));
    kap.appendChild(V.yanOge("arti", "Yeni yazı", { tik: yeniYazi }));
    var etiketler = tumEtiketler();
    if (etiketler.length) {
      kap.appendChild(el("div", { sinif: "yan-baslik", metin: "Etiketler" }));
      etiketler.slice(0, 40).forEach(function (e) {
        kap.appendChild(V.yanOge("etiket", e.ad, { secili: secili("etiket") && V.normalle(durum.secim) === V.normalle(e.ad), sayi: e.sayi, tik: function () { bolumeGit("etiket", e.ad); } }));
      });
    }
    kap.appendChild(el("div", { sinif: "yan-ayrac" }));
    kap.appendChild(V.yanOge("kalem", "Blog adı ve açıklaması", { tik: ayarPenceresi }));
    V.yedekMenusu(kap, {
      uygulama: UYGULAMA, onekler: [ONEK_Y, ANAHTAR_AYAR], dosyaAdi: "voids-blog", dogrula: yedekDogrula, kisayollar: KISAYOLLAR,
      sonra: async function () { await hepsiniYukle(); if (taslak) { var y = yazilar.al(taslak.yazi.id); if (y) taslak.yazi = V.kopya(y); } ciz(); }
    });
  }

  function ciz(secenek) {
    yanMenuCiz();
    d.yuzen.hidden = !(durum.ekran === "liste" || durum.ekran === "blog");
    var ana = V.temizle(d.ana);
    if (durum.ekran === "acik") { acikCiz(ana); return; }
    V.kalicilikUyarisi(ana);
    if (durum.ekran === "yaz") yaziEkrani(ana);
    else if (durum.ekran === "oku") okumaEkrani(ana);
    else if (durum.ekran === "blog") blogEkrani(ana);
    else if (durum.ekran === "herkes") ortakEkran(ana);
    else if (durum.ekran === "yok") {
      document.title = "Yazı bulunamadı · Void's Blog";
      ana.appendChild(V.bosEkran("uyari", "Yazı bulunamadı", "Bu yazı silinmiş olabilir.", ["Yazılara dön", function () { git("#/"); }]));
    }
    else listeEkrani(ana, secenek || {});
  }

  /* =========================================================
     5. Yazılarım (liste)
     ========================================================= */
  function listeBasligi() {
    if (durum.arama.trim()) return "Arama sonuçları";
    if (durum.bolum === "taslak") return "Taslaklar";
    if (durum.bolum === "yayinda") return "Yayındakiler";
    if (durum.bolum === "etiket") return "#" + durum.secim;
    return "Bütün yazılar";
  }

  function listeEkrani(ana, s) {
    document.title = (listeBasligi() === "Bütün yazılar" ? "" : listeBasligi() + " · ") + "Void's Blog";
    var alan = el("div", { sinif: "blog-alani" });
    ana.appendChild(alan);
    var siraSecim = el("select", { sinif: "alan arac-secim", ozn: { "aria-label": "Sıralama" }, on: { change: function () { ayar.deger.siralama = siraSecim.value; ayar.kaydet(); ciz(); } } },
      SIRALAMALAR.map(function (x) { return el("option", { value: x[0], metin: x[1], selected: ayar.deger.siralama === x[0] }); }));
    alan.appendChild(el("div", { sinif: "bolum-baslik" }, el("h1", { metin: listeBasligi() }),
      el("div", { sinif: "arac" }, siraSecim,
        el("button", { sinif: "dugme dugme-ana genis-ekran", type: "button", title: "Yeni yazı (N)", on: { click: yeniYazi } }, V.simge("arti", 20), "Yeni yazı"))));

    var kelimeler = V.normalle(durum.arama).split(/\s+/).filter(Boolean);
    var liste = yazilar.hepsi().filter(function (y) {
      if (kelimeler.length) { var m = V.normalle(y.baslik + "\n" + Z.metin(y.icerik) + "\n" + y.etiketler.join(" ")); return kelimeler.every(function (k) { return m.indexOf(k) >= 0; }); }
      if (durum.bolum === "taslak") return y.durum === "taslak";
      if (durum.bolum === "yayinda") return y.durum === "yayinda";
      if (durum.bolum === "etiket") return y.etiketler.some(function (e) { return V.normalle(e) === V.normalle(durum.secim); });
      return true;
    });
    var s2 = ayar.deger.siralama;
    liste.sort(function (a, b) {
      if (s2 === "ad") return V.karsilastir(yaziAdi(a), yaziAdi(b));
      if (s2 === "yayin") { var ya = a.yayinTarihi || "", yb = b.yayinTarihi || ""; if (ya !== yb) return ya < yb ? 1 : -1; }
      return a.degisme < b.degisme ? 1 : a.degisme > b.degisme ? -1 : 0;
    });

    if (!liste.length) {
      if (kelimeler.length) alan.appendChild(V.bosEkran("ara", "Eşleşen yazı yok", "“" + V.kisalt(durum.arama, 60) + "” için bir şey bulunamadı.", ["Aramayı temizle", function () { d.aramaTemizle(); }]));
      else if (durum.bolum === "taslak") alan.appendChild(V.bosEkran("kalem", "Taslak yok", "Yayınlamadığınız yazılar burada durur."));
      else if (durum.bolum === "yayinda") alan.appendChild(V.bosEkran("yayin", "Yayında yazı yok", "Bir yazıda “Yayınla”ya basınca blog sayfanızda ve burada görünür."));
      else if (durum.bolum === "etiket") alan.appendChild(V.bosEkran("etiket", "Bu etikette yazı yok", null));
      else alan.appendChild(V.bosEkran("yazi", "İlk yazınızı yazın", "Başlık, kalın, eğik, liste ve bağlantıyla yazın. Yazı kendiliğinden kaydedilir; hazır olunca yayınlarsınız.", ["Yeni yazı", yeniYazi]));
      return;
    }
    var ul = el("ul", { sinif: "yazilar", ozn: { "aria-label": listeBasligi() } });
    var parca = document.createDocumentFragment();
    liste.forEach(function (y) { parca.appendChild(yaziSatiri(y)); });
    ul.appendChild(parca);
    alan.appendChild(ul);
    if (s.odakId) { var e = ul.querySelector('.yazi-satiri[data-id="' + V.cssKacis(s.odakId) + '"] .yazi-ac'); if (e) e.focus(); }
  }

  function yaziSatiri(y) {
    var yayinda = y.durum === "yayinda";
    var daha = V.simgeDugme("daha", "Diğer işlemler", function () { yaziMenusu(daha, y); }, { ozn: { "aria-haspopup": "menu" } });
    var oz = ozet(y, 180);
    return el("li", { sinif: "yazi-satiri", veri: { id: y.id } },
      el("div", { sinif: "yazi-govde" },
        el("button", { sinif: "yazi-ac", type: "button", title: "Düzenle", on: { click: function () { git("#/yaz/" + y.id); }, keydown: function (o) { satirTusu(o, y); } } },
          el("span", { sinif: "yazi-ad", metin: V.kisalt(yaziAdi(y), 140) })),
        oz ? el("p", { sinif: "yazi-ozet", metin: oz }) : null,
        el("div", { sinif: "yazi-bilgi" },
          el("span", { sinif: "rozet" + (yayinda ? " basari" : ""), metin: yayinda ? "Yayında" : "Taslak" }),
          el("span", { metin: yayinda ? "Yayın: " + tarihUzun(y.yayinTarihi) : "Değişti: " + V.tarihYaz(y.degisme) }),
          el("span", { metin: sayiYaz(Z.kelimeSayisi(y.icerik)) + " kelime" }),
          P.paylasiliMi(y.id) ? el("span", { metin: P.herkeseAcikMi(y.id) ? "Herkese açık" : "Linkle açık" }) : null,
          y.etiketler.length ? el("span", { sinif: "yazi-etiketler", metin: y.etiketler.map(function (e) { return "#" + e; }).join(" ") }) : null)),
      el("div", { sinif: "yazi-arac" },
        V.simgeDugme("goz", "Oku", function () { git("#/oku/" + y.id); }),
        V.simgeDugme("kalem", "Düzenle", function () { git("#/yaz/" + y.id); }),
        daha));
  }

  function satirTusu(o, y) {
    if (o.ctrlKey || o.metaKey || o.altKey) return;
    if (o.key === "Delete") { o.preventDefault(); yaziSil(y.id); }
    else if (o.key === "ArrowDown" || o.key === "ArrowUp") {
      o.preventDefault();
      var hepsi = Array.prototype.slice.call(d.ana.querySelectorAll(".yazi-ac"));
      var h = hepsi[hepsi.indexOf(o.target) + (o.key === "ArrowDown" ? 1 : -1)];
      if (h) h.focus();
    }
  }

  function yaziMenusu(capa, y) {
    V.acilirMenu(capa, function (kutu, kapat) {
      var yayinda = y.durum === "yayinda";
      kutu.appendChild(V.menuOgesi(yayinda ? "arsiv" : "yayin", yayinda ? "Yayından kaldır" : "Yayınla", function () { kapat(false); yayinDegistir(y.id); }));
      kutu.appendChild(V.menuOgesi("paylas", "Paylaş", function () { kapat(false); paylasPenceresi(y); }));
      kutu.appendChild(V.menuOgesi("kopya", "Kopyasını oluştur", function () { kapat(false); yaziCogalt(y.id); }));
      kutu.appendChild(el("div", { sinif: "acilir-ayrac" }));
      kutu.appendChild(V.menuOgesi("cop", "Yazıyı sil", function () { kapat(false); yaziSil(y.id); }, { tehlikeli: true }));
    }, { etiket: "Yazı işlemleri" });
  }

  async function paylasPenceresi(y) {
    if (y.durum !== "yayinda") {
      if (!(await V.onayla({ baslik: "Önce yayınlansın mı?", mesaj: "Yalnız yayındaki yazılar paylaşılır. Bu yazı daha taslak.", evet: "Yayınla" }))) return;
      await yayinDegistir(y.id, true);
    }
    var k = yazilar.al(y.id);
    if (k && k.durum === "yayinda") return P.pencere(k, yaziAdi(k));
  }

  /* =========================================================
     6. Yazı işlemleri
     ========================================================= */
  function yeniYazi() {
    if (durum.ekran === "yaz" && taslak && !taslak.kaydedildi && bosMu(taslak.yazi)) { var b = d.ana.querySelector(".yazi-baslik"); if (b) b.focus(); return; }
    var y = V.kayitOlustur({ baslik: "", icerik: [], durum: "taslak", yayinTarihi: null, etiketler: durum.bolum === "etiket" && durum.secim ? [durum.secim] : [] });
    var ac = function () {
      taslak = { yazi: y, kaydedildi: false };
      if (durum.arama) d.aramaTemizle(false);
      git("#/yaz/" + y.id);
    };
    if (taslak) taslakBirak().then(ac); else ac();
  }

  async function yaziCogalt(id) {
    var y = yazilar.al(id);
    if (!y) return;
    var an = V.simdi();
    var yeni = Object.assign(V.kopya(y), { id: V.yeniId(), olusturma: an, degisme: an, durum: "taslak", yayinTarihi: null, baslik: V.kisalt(yaziAdi(y), SINIR.baslik - 10) + " (kopya)" });
    if ((await V.dene(function () { return yazilar.kaydet(yeni); }, "Kopya oluşturulamadı.")) === undefined) return;
    if (durum.ekran === "liste") ciz({ odakId: yeni.id });
    V.bildir("Kopyası taslak olarak oluşturuldu", { geriAl: async function () { await yazilar.sil(yeni.id); if (durum.ekran === "liste") ciz(); } });
  }

  async function yaziSil(id) {
    var y = yazilar.al(id);
    if (!y) return;
    var yedek = V.kopya(y);
    var komsu = null;
    if (durum.ekran === "liste") {
      var hepsi = Array.prototype.slice.call(d.ana.querySelectorAll(".yazi-satiri"));
      var i = hepsi.findIndex(function (e) { return e.dataset.id === id; });
      komsu = hepsi[i + 1] || hepsi[i - 1];
    }
    if ((await V.dene(function () { return yazilar.sil(id).then(function () { return true; }); }, "Yazı silinemedi.")) === undefined) return;
    if (taslak && taslak.yazi.id === id) { zamanla.iptal(); taslak = null; }
    if (durum.ekran !== "liste") git("#/"); else ciz({ odakId: komsu ? komsu.dataset.id : null });
    var paylasiliydi = P.paylasiliMi(id);
    P.kapat(id);
    V.bildir("Yazı silindi", { geriAl: async function () { await yazilar.geriYaz(yedek); if (durum.ekran === "liste") ciz({ odakId: id }); else ciz(); if (paylasiliydi) P.yenidenAc(yedek); } });
  }

  /* Ortak sayfaya koyma; girilmemişse önce giriş */
  async function herkeseAc(id) {
    var y = yazilar.al(id);
    if (!y) return;
    if (!P.girildiMi()) return P.pencere(y, yaziAdi(y));
    if (!(await V.onayla({ baslik: "Herkese yayınlansın mı?", mesaj: "Yazı “Herkesin yazıları” sayfasında çıkar, internetteki herkes okuyabilir. Yanında GitHub adınız (" + P.kisiAdi() + ") yazar.", evet: "Herkese yayınla" }))) return;
    if (await P.herkeseAc(y, true)) V.bildir("Yazı herkese açık");
  }
  async function ortaktanKaldir(y) {
    if (await P.herkeseAc(y, false)) V.bildir("Ortak sayfadan kaldırıldı. Linki bilenler hâlâ okuyabilir.");
  }

  /* Yayınla / yayından kaldır. linkIcin: paylaşma penceresi açılacak, herkese açma sorulmaz. Düzenleme ekranındaysa taslak üzerinden. */
  async function yayinDegistir(id, linkIcin) {
    var duzenlenen = taslak && taslak.yazi.id === id;
    if (duzenlenen) { if (taslak.duzenleyici) taslak.yazi.icerik = taslak.duzenleyici.model(); }
    var y = duzenlenen ? taslak.yazi : yazilar.al(id);
    if (!y) return;
    var onceki = { durum: y.durum, yayinTarihi: y.yayinTarihi }, herkese = false;
    if (y.durum === "taslak") {
      if (!y.baslik.trim()) { V.bildir("Yayınlamadan önce bir başlık yazın."); var b = d.ana.querySelector(".yazi-baslik"); if (b) b.focus(); return; }
      if (Z.bosMu(y.icerik)) { V.bildir("Boş yazı yayınlanamaz. Önce bir şeyler yazın."); if (duzenlenen && taslak.duzenleyici) taslak.duzenleyici.odakla(true); return; }
      if (!linkIcin && P.girildiMi()) {
        var secim = await V.pencere({
          baslik: "Kim görsün?",
          icerik: el("div", null,
            el("p", { metin: "Herkese yayınlarsanız yazı “Herkesin yazıları” sayfasında çıkar, internetteki herkes okuyabilir. Yanında GitHub adınız (" + P.kisiAdi() + ") yazar." }),
            el("p", { sinif: "kucuk-yazi", metin: "Yalnız bana derseniz kendi blog sayfanızda durur, sonra da açabilirsiniz." })),
          dugmeler: [{ metin: "Vazgeç", tur: "hayalet", deger: null }, { metin: "Yalnız bana", tur: "hayalet", deger: "ben" }, { metin: "Herkese yayınla", tur: "ana", deger: "herkes", odak: true }]
        });
        if (!secim) return;
        herkese = secim === "herkes";
      }
      y.durum = "yayinda";
      if (!y.yayinTarihi) y.yayinTarihi = V.simdi();
    } else y.durum = "taslak";
    var tamam;
    if (duzenlenen) { zamanla.iptal(); await taslakKaydet(); tamam = taslak && taslak.kaydedildi; }
    else tamam = (await V.dene(function () { return yazilar.kaydet(y).then(function () { return true; }); }, "Yazı kaydedilemedi.")) !== undefined;
    if (!tamam) { Object.assign(y, onceki); return; }
    ciz(durum.ekran === "liste" ? { odakId: id } : {});
    var yayinda = y.durum === "yayinda", paylasiliydi = !yayinda && P.paylasiliMi(id);
    if (!yayinda) P.kapat(id);
    V.bildir(yayinda ? herkese || linkIcin ? "Yazı blog sayfanıza kondu." : "Yazı blog sayfanıza kondu, şimdilik yalnız siz görüyorsunuz. Açmak için yazıda “Herkese aç”a basın." : paylasiliydi ? "Yazı yayından kaldırıldı, linki de kapandı." : "Yazı yayından kaldırıldı, taslaklara döndü.", {
      geriAl: async function () {
        var hedef = taslak && taslak.yazi.id === id ? taslak.yazi : yazilar.al(id);
        if (!hedef) return;
        Object.assign(hedef, onceki);
        if (taslak && taslak.yazi.id === id) await taslakKaydet(); else await yazilar.kaydet(hedef);
        ciz();
        if (paylasiliydi) P.yenidenAc(yazilar.al(id)); else if (yayinda) P.kapat(id);
      }
    });
    if (herkese && await P.herkeseAc(yazilar.al(id), true)) V.bildir("Yazı herkese açık");
  }

  function ayarPenceresi() {
    var ad = el("input", { sinif: "alan", type: "text", value: ayar.deger.ad, placeholder: "Blogum", maxLength: SINIR.blogAdi, autocomplete: "off" });
    var aciklama = el("textarea", { sinif: "alan", rows: 3, value: ayar.deger.aciklama, placeholder: "Blogunuz ne hakkında? (isteğe bağlı)", maxLength: SINIR.aciklama });
    async function kaydet() {
      ayar.deger.ad = ad.value.trim().replace(/\s+/g, " ");
      ayar.deger.aciklama = aciklama.value.trim();
      await ayar.kaydet();
      P.hepsiniGuncelle();
      p.kapat(true);
      ciz();
      V.bildir("Blog bilgileri kaydedildi");
    }
    ad.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); kaydet(); } });
    var p = V.formPenceresi({
      baslik: "Blog adı ve açıklaması", sinif: "pencere-kucuk", ilkOdak: ad, kaydet: kaydet,
      icerik: el("div", null, V.alan("Blog adı", ad, "Blog sayfasının başında görünür."), V.alan("Açıklama", aciklama)),
      dugmeler: [el("button", { sinif: "dugme dugme-hayalet", type: "button", metin: "Vazgeç", on: { click: function () { p.kapat(null); } } }),
        el("button", { sinif: "dugme dugme-ana", type: "button", metin: "Kaydet", on: { click: kaydet } })]
    });
  }

  /* =========================================================
     7. Yazı düzenleme ekranı
     ========================================================= */
  function sayacYenile() {
    if (!taslak || !taslak.sayac || !taslak.duzenleyici) return;
    var model = taslak.duzenleyici.model();
    var k = Z.kelimeSayisi(model);
    taslak.sayac.textContent = sayiYaz(k) + " kelime · " + okumaSuresi(model) + " dk okuma";
  }

  function yaziEkrani(ana) {
    var y = taslak.yazi;
    document.title = yaziAdi(y) + " · Void's Blog";
    var gosterge = V.kayitGostergesi();
    var eski = taslak.gosterge ? taslak.gosterge.durum() : "bos";
    taslak.gosterge = gosterge;
    if (eski === "kaydedildi") gosterge.kaydedildi(); else if (zamanla.bekliyorMu()) gosterge.kaydediliyor();
    var yayinda = y.durum === "yayinda";

    var daha = V.simgeDugme("daha", "Diğer işlemler", function () {
      V.acilirMenu(daha, function (kutu, kapat) {
        if (yayinda) kutu.appendChild(V.menuOgesi("arsiv", "Yayından kaldır", function () { kapat(false); yayinDegistir(y.id); }));
        kutu.appendChild(V.menuOgesi("paylas", "Paylaş", async function () { kapat(false); await zamanla.hemen(); paylasPenceresi(y); }));
        kutu.appendChild(V.menuOgesi("kopya", "Kopyasını oluştur", async function () { kapat(false); await zamanla.hemen(); if (taslak.kaydedildi) yaziCogalt(y.id); else V.bildir("Boş yazının kopyası oluşturulamaz."); }));
        kutu.appendChild(el("div", { sinif: "acilir-ayrac" }));
        kutu.appendChild(V.menuOgesi("cop", "Yazıyı sil", async function () {
          kapat(false); await zamanla.hemen();
          if (!taslak.kaydedildi) { zamanla.iptal(); taslak = null; git("#/"); return; }
          yaziSil(y.id);
        }, { tehlikeli: true }));
      }, { etiket: "Yazı işlemleri" });
    }, { ozn: { "aria-haspopup": "menu" } });

    var duzenleyici = Z.duzenleyici({ model: y.icerik, etiket: "Yazının metni", yerTutucu: "Yazmaya başlayın… Satır başında # başlık, - liste yapar.", sinir: SINIR.icerik, degisince: degisti });
    taslak.duzenleyici = duzenleyici;

    var ust = el("div", { sinif: "duzen-ust" },
      el("div", { sinif: "duzen-satir" },
        el("button", { sinif: "dugme dugme-hayalet dugme-kucuk geri-dugme", type: "button", title: "Yazılara dön", on: { click: function () { git("#/"); } } }, V.simge("sol", 18), el("span", { metin: "Yazılar" })),
        el("span", { sinif: "rozet" + (yayinda ? " basari" : ""), metin: yayinda ? "Yayında" : "Taslak" }),
        el("span", { sinif: "bosluk" }),
        gosterge.eleman,
        el("button", { sinif: "dugme dugme-kucuk", type: "button", title: "Okuma sayfasında gör", on: { click: async function () { await zamanla.hemen(); if (!taslak.kaydedildi) { V.bildir("Önce bir şeyler yazın."); return; } git("#/oku/" + y.id); } } }, V.simge("goz", 18), el("span", { sinif: "dar-gizle", metin: "Önizle" })),
        yayinda ? null : el("button", { sinif: "dugme dugme-kucuk dugme-ana yayinla-dugme", type: "button", title: "Yayınla", on: { click: function () { yayinDegistir(y.id); } } }, V.simge("yayin", 18), el("span", { metin: "Yayınla" })),
        daha),
      duzenleyici.araclar);

    var baslik = el("textarea", { sinif: "yazi-baslik", rows: 1, value: y.baslik, placeholder: "Başlık", maxLength: SINIR.baslik, ozn: { "aria-label": "Yazının başlığı" } });
    function boyla() { baslik.style.height = "auto"; baslik.style.height = baslik.scrollHeight + "px"; }
    baslik.addEventListener("input", function () {
      var temiz = baslik.value.replace(/\n/g, " ");
      if (temiz !== baslik.value) baslik.value = temiz;
      y.baslik = temiz; boyla();
      document.title = yaziAdi(y) + " · Void's Blog";
      degisti();
    });
    baslik.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); duzenleyici.odakla(); } });
    setTimeout(boyla, 0);

    var etiket = V.etiketGirdisi(y.etiketler, { oneriler: tumEtiketler().map(function (e) { return e.ad; }), sayi: SINIR.etiketSayisi, uzunluk: SINIR.etiket, yerTutucu: "Etiket ekleyin",
      degisince: function () { y.etiketler = etiket.deger(); degisti(); } });
    etiket.eleman.classList.add("yazi-etiket-girdisi");
    var sayac = el("span", { sinif: "yazi-sayac", ozn: { "aria-live": "off" } });
    taslak.sayac = sayac;

    ana.appendChild(el("div", { sinif: "yazi-duzen" }, ust,
      el("div", { sinif: "yazi-kagit" }, baslik,
        el("div", { sinif: "yazi-ust-bilgi" }, etiket.eleman, sayac),
        duzenleyici.eleman)));
    sayacYenile();
    if (!taslak.kaydedildi && bosMu(y)) baslik.focus();
  }

  /* =========================================================
     8. Okuma sayfası ve blog sayfası
     ========================================================= */
  function okumaEkrani(ana) {
    var y = yazilar.al(durum.yaziId);
    document.title = yaziAdi(y) + " · " + blogAdi();
    var yayinda = y.durum === "yayinda";
    var kap = el("div", { sinif: "okuma-sayfa" });
    kap.appendChild(el("div", { sinif: "okuma-ust" },
      el("button", { sinif: "dugme dugme-hayalet dugme-kucuk geri-dugme", type: "button", on: { click: function () { git(yayinda ? "#/blog" : "#/"); } } }, V.simge("sol", 18), yayinda ? "Blog sayfası" : "Yazılar"),
      el("span", { sinif: "bosluk" }),
      el("button", { sinif: "dugme dugme-kucuk dugme-hayalet", type: "button", on: { click: function () { paylasPenceresi(y); } } }, V.simge("paylas", 18), "Paylaş"),
      el("button", { sinif: "dugme dugme-kucuk", type: "button", on: { click: function () { git("#/yaz/" + y.id); } } }, V.simge("kalem", 18), "Düzenle")));
    if (!yayinda) kap.appendChild(el("div", { sinif: "serit uyari" }, V.simge("bilgi", 20), el("span", { metin: "Bu yazı taslak. Yayınlayınca blog sayfanızda görünür." }),
      el("button", { sinif: "dugme dugme-kucuk dugme-ana", type: "button", on: { click: function () { yayinDegistir(y.id); } } }, "Yayınla")));
    kap.appendChild(makaleCiz(y, blogAdi(), yayinda));
    if (yayinda) kap.appendChild(P.serit(y, "Bu yazıyı yalnız siz görüyorsunuz. Başkaları okusun diye herkese açın ya da linkini gönderin.", function () { paylasPenceresi(y); },
      el("button", { sinif: "dugme dugme-kucuk" + (P.herkeseAcikMi(y.id) ? "" : " dugme-ana"), type: "button", metin: P.herkeseAcikMi(y.id) ? "Ortak sayfadan kaldır" : "Herkese aç", on: { click: function () { if (P.herkeseAcikMi(y.id)) ortaktanKaldir(y); else herkeseAc(y.id); } } })));
    var digerleri = yayindakiler().filter(function (x) { return x.id !== y.id; }).slice(0, 3);
    if (digerleri.length) {
      kap.appendChild(el("h2", { sinif: "alt-baslik", metin: "Diğer yazılar" }));
      kap.appendChild(el("ul", { sinif: "diger-yazilar" }, digerleri.map(function (x) {
        return el("li", null, el("a", { href: "#/oku/" + encodeURIComponent(x.id), metin: yaziAdi(x) }), el("span", { sinif: "kucuk-yazi", metin: " · " + tarihUzun(x.yayinTarihi) }));
      })));
    }
    ana.appendChild(kap);
  }

  /* Yazının okunan hali; hem sahibinin hem linki açanın gördüğü */
  function makaleCiz(y, ustYazi, yayinda) {
    var makale = el("article", { sinif: "okuma", ozn: { "aria-labelledby": "okuma-baslik" } },
      el("p", { sinif: "okuma-blog", metin: ustYazi }),
      el("h1", { id: "okuma-baslik", metin: yaziAdi(y) }),
      el("p", { sinif: "okuma-bilgi", metin: (yayinda ? tarihUzun(y.yayinTarihi) : "Taslak · " + V.tarihYaz(y.degisme)) + " · " + okumaSuresi(y.icerik) + " dk okuma" }),
      y.etiketler.length ? el("div", { sinif: "okuma-etiketler" }, y.etiketler.map(function (e) { return el("span", { sinif: "cip", metin: "#" + e }); })) : null);
    var govde = el("div", { sinif: "zengin-metin okuma-govde" });
    govde.appendChild(Z.dom(y.icerik));
    if (Z.bosMu(y.icerik)) govde.appendChild(el("p", { sinif: "kucuk-yazi", metin: "Bu yazı henüz boş." }));
    makale.appendChild(govde);
    return makale;
  }

  /* Linkle açılan yazı (başkasının) */
  function acikYukle(kod) {
    var a = acik = { kod: kod };
    P.acikOku(kod).then(function (v) {
      a.kayit = v.tur === "blog" ? yaziTemizle(v.veri) : null;
      a.paylasan = V.metinAl(v.paylasan, 60);
      if (a.kayit) a.blog = V.metinAl(v.veri.blog, SINIR.blogAdi).trim(); else a.hata = { kod: "yok", message: "Bu link bir yazı linki değil." };
    }, function (h) { a.hata = h; }).then(function () { if (acik === a && durum.ekran === "acik") ciz(); });
  }
  function acikCiz(ana) {
    P.acikEkran(ana, {
      durum: acik, ad: "Void's Blog", kendin: "Kendi blogunu yaz",
      yenidenDene: function () { acikYukle(acik.kod); ciz(); },
      ciz: function (ana, y, paylasan) {
        var ust = acik.blog ? acik.blog + " · " + paylasan : paylasan;
        document.title = yaziAdi(y) + " · " + ust;
        ana.appendChild(el("div", { sinif: "okuma-sayfa" },
          el("div", { sinif: "okuma-ust" }, el("button", { sinif: "dugme dugme-hayalet dugme-kucuk geri-dugme", type: "button", on: { click: function () { git("#/herkes"); } } }, V.simge("sol", 18), "Herkesin yazıları")),
          makaleCiz(y, ust, true)));
      }
    });
  }

  /* Ortak sayfa: herkese yayınlanan yazılar, yeniden eskiye */
  function ortakYukle(sayfa) {
    var o = sayfa && ortak ? ortak : { yazilar: [], sayfa: 0, devam: false };
    ortak = o; o.yukleniyor = true; o.hata = null;
    P.acikYazilar(sayfa).then(function (v) {
      v.yazilar.forEach(function (x) {
        if (!x || !kimlikMi(x.kod) || o.yazilar.some(function (y) { return y.kod === x.kod; })) return;
        o.yazilar.push({
          kod: x.kod, zaman: x.zaman, sure: Number(x.sure) || 1, yazar: V.metinAl(x.yazar, 60), blog: V.metinAl(x.blog, SINIR.blogAdi), baslik: V.metinAl(x.baslik, SINIR.baslik), ozet: V.metinAl(x.ozet, 300),
          etiketler: (Array.isArray(x.etiketler) ? x.etiketler : []).map(function (e) { return V.metinAl(e, SINIR.etiket); }).filter(Boolean)
        });
      });
      o.sayfa = sayfa; o.devam = v.devam === true;
    }, function (h) { o.hata = h; }).then(function () { o.yukleniyor = false; if (ortak === o && durum.ekran === "herkes") ciz(); });
  }
  function ortakEkran(ana) {
    document.title = "Herkesin yazıları · Void's Blog";
    var o = ortak, kap = el("div", { sinif: "okuma-sayfa blog-sayfasi" });
    ana.appendChild(kap);
    kap.appendChild(el("header", { sinif: "blog-kapak" }, el("h1", { metin: "Herkesin yazıları" }), el("p", { metin: "Void's Blog'da herkese yayınlanan yazılar, en yenisi üstte." })));
    if (o.yazilar.length) kap.appendChild(el("ul", { sinif: "blog-yazilari" }, o.yazilar.map(function (y) {
      return yaziKarti({ adres: "#/y/" + y.kod, ad: y.baslik, ozet: y.ozet, etiketler: y.etiketler, bilgi: (y.blog ? y.blog + " · " : "") + y.yazar + " · " + tarihUzun(y.zaman) + " · " + y.sure + " dk okuma" });
    })));
    if (o.yukleniyor) kap.appendChild(el("p", { sinif: "yukleme-yazi", ozn: { role: "status" }, metin: "Yazılar yükleniyor… Sunucu uykudaysa bir dakika sürebilir." }));
    else if (o.hata) kap.appendChild(V.bosEkran("uyari", "Yazılar okunamadı", o.hata.message, ["Yeniden dene", function () { ortakYukle(o.yazilar.length ? o.sayfa + 1 : 0); ciz(); }]));
    else if (!o.yazilar.length) kap.appendChild(V.bosEkran("yayin", "Henüz herkese açık yazı yok", "İlk yazıyı siz yayınlayın.", ["Yazı yaz", yeniYazi]));
    else if (o.devam) kap.appendChild(el("button", { sinif: "dugme", type: "button", metin: "Daha eski yazılar", on: { click: function () { ortakYukle(o.sayfa + 1); ciz(); } } }));
  }
  function yaziKarti(k) {
    return el("li", null, el("article", { sinif: "blog-yazisi" },
      el("p", { sinif: "okuma-bilgi", metin: k.bilgi }),
      el("h2", null, el("a", { href: k.adres, metin: k.ad })),
      k.ozet ? el("p", { sinif: "blog-ozet", metin: k.ozet }) : null,
      k.etiketler.length ? el("div", { sinif: "okuma-etiketler" }, k.etiketler.map(function (e) { return el("span", { sinif: "cip", metin: "#" + e }); })) : null,
      el("a", { sinif: "devami", href: k.adres, metin: "Devamını oku", ozn: { "aria-label": "Devamını oku: " + k.ad } })));
  }

  function blogEkrani(ana) {
    document.title = blogAdi();
    var kap = el("div", { sinif: "okuma-sayfa blog-sayfasi" });
    kap.appendChild(el("header", { sinif: "blog-kapak" },
      el("h1", { metin: blogAdi() }),
      ayar.deger.aciklama.trim() ? el("p", { metin: ayar.deger.aciklama }) : null,
      el("button", { sinif: "dugme dugme-kucuk dugme-hayalet", type: "button", on: { click: ayarPenceresi } }, V.simge("kalem", 16), "Adı ve açıklamayı değiştir")));
    kap.appendChild(el("p", { sinif: "kucuk-yazi", metin: "Bu sayfayı yalnız siz görürsünüz. Herkese açtığınız yazılar “Herkesin yazıları” sayfasında çıkar." }));
    var liste = yayindakiler();
    if (!liste.length) {
      kap.appendChild(V.bosEkran("yayin", "Henüz yayınlanmış yazı yok", "Bir yazıyı yayınlayınca okurların göreceği hali burada olur.", ["Yazı yaz", yeniYazi]));
      ana.appendChild(kap);
      return;
    }
    var ul = el("ul", { sinif: "blog-yazilari" });
    liste.forEach(function (y) {
      ul.appendChild(yaziKarti({ adres: "#/oku/" + encodeURIComponent(y.id), ad: yaziAdi(y), ozet: ozet(y, 260), etiketler: y.etiketler, bilgi: tarihUzun(y.yayinTarihi) + " · " + okumaSuresi(y.icerik) + " dk okuma" }));
    });
    kap.appendChild(ul);
    ana.appendChild(kap);
  }

  /* =========================================================
     9. Kısayollar ve başlangıç
     ========================================================= */
  var KISAYOLLAR = [
    { tus: "n", aciklama: "Yeni yazı", calis: function () { if (durum.ekran !== "acik") yeniYazi(); } },
    { tus: "/", aciklama: "Yazılarda ara", gosterim: "/ / Ctrl+K", calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "k", ctrl: true, calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "s", ctrl: true, aciklama: "Kaydet", calis: async function () {
      if (durum.ekran === "yaz" && taslak) { await zamanla.hemen(); if (!taslak.kaydedildi) V.bildir("Boş yazı kaydedilmez. Bir başlık ya da metin yazın."); }
      else V.bildir("Yazılar kendiliğinden kaydedilir.");
    } },
    { tus: "b", aciklama: "Blog sayfası", calis: function () { git("#/blog"); } },
    { tus: "z", ctrl: true, yazidaDegil: true, aciklama: "Son işlemi geri al", calis: function () { if (!V.sonGeriAl()) V.bildir("Geri alınacak işlem yok."); } },
    { tus: "t", aciklama: "Koyu / açık tema", calis: function () { V.tema.degistir(); } },
    { tus: "?", aciklama: "Bu listeyi göster", gosterim: "?", calis: function () { V.kisayolPenceresi(KISAYOLLAR); } },
    { tus: "y1", yalnizGoster: true, aciklama: "Yazarken: kalın / eğik", gosterim: "Ctrl+B / Ctrl+I", calis: function () {} },
    { tus: "y2", yalnizGoster: true, aciklama: "Yazarken: bağlantı", gosterim: "Ctrl+K", calis: function () {} },
    { tus: "y3", yalnizGoster: true, aciklama: "Yazarken: başlık 1–3 / normal yazı", gosterim: "Ctrl+Alt+1 / Ctrl+Alt+0", calis: function () {} },
    { tus: "y4", yalnizGoster: true, aciklama: "Yazarken: madde / numaralı liste", gosterim: "Ctrl+Shift+8 / Ctrl+Shift+7", calis: function () {} },
    { tus: "y5", yalnizGoster: true, aciklama: "Yazarken: geri al / yinele", gosterim: "Ctrl+Z / Ctrl+Y", calis: function () {} }
  ];

  async function hepsiniYukle() { await yazilar.yukle(); await ayar.yukle(); }

  async function basla() {
    d = V.kabukBaglan({
      hesap: "Yazıların",
      kisayollar: KISAYOLLAR, yeni: yeniYazi,
      aramada: function (m) {
        durum.arama = m;
        if (m && durum.ekran !== "liste") { git("#/"); return; }
        if (durum.ekran === "liste") ciz();
      },
      aramaEnter: function () { var ilk = d.ana.querySelector(".yazi-ac"); if (ilk) ilk.focus(); }
    });
    await V.tema.baslat();
    try { await hepsiniYukle(); } catch (h) { V.acilisHatasi(d.ana, "Yazılar", h); return; }
    window.addEventListener("hashchange", function () { goster(); });
    window.addEventListener("pagehide", function () { if (zamanla.bekliyorMu()) zamanla.hemen(); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden" && zamanla.bekliyorMu()) zamanla.hemen(); });
    await P.bagla({
      harf: "y", al: function (id) { return yazilar.al(id); }, uygunMu: function (y) { return y.durum === "yayinda"; },
      paket: function (y) { return Object.assign({}, y, { blog: ayar.deger.ad.trim() }); },
      degisince: function () {
        var a = document.activeElement, satir = a.matches(".yazi-ac") && a.closest(".yazi-satiri"); /* odaktaki yazı yeniden çizince de odakta kalsın */
        if (!document.querySelector(".acilir, dialog[open]") && (durum.ekran === "oku" || (durum.ekran === "liste" && (satir || a === d.ana || !d.ana.contains(a))))) ciz({ odakId: satir ? satir.dataset.id : null });
      },
      metin: {
        acik: "Bu yazı linkle açık: linki olan herkes okuyabilir.",
        herkes: "Bu yazı herkese açık: “Herkesin yazıları” sayfasında çıkar.",
        sor: "Linki olan herkes yazıyı girişsiz okuyabilir. Yazıyı değiştirirseniz linkteki de değişir.",
        hazir: "Bu linki istediğiniz kişiye gönderin.",
        kapat: "Link artık açılmaz. Yazı sizde durur."
      }
    });
    await goster();
    V.disariyiDinle({
      yukle: hepsiniYukle, ciz: function () { if (durum.ekran !== "acik" && durum.ekran !== "herkes") return goster(); }, yanCiz: yanMenuCiz,
      taslak: function () { return taslak && { kayit: taslak.yazi, koleksiyon: yazilar, yeni: !taslak.kaydedildi }; },
      birak: function () { taslak = null; },
      bekliyor: function () { return zamanla.bekliyorMu(); }
    });
    document.documentElement.dataset.hazir = "1";
  }

  window.VoidBlog = {
    yazilar: yazilar, ayar: ayar, durum: durum, ciz: ciz, goster: goster, yedekDogrula: yedekDogrula,
    taslak: function () { return taslak; }, bekleyenKayit: function () { return zamanla.hemen(); }
  };
  basla();
})();
