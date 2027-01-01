/* =========================================================
   Void's paylaşma katmanı — ortak/paylasma.js
   Forms ve Blog'un linkle paylaşması. Sunucusu Void's Mail'dir
   (paylasim.js); ağ istekleri depo.hesap üzerinden gider.

   Uygulama kendini tanıtır:
     V.paylasma.bagla({ harf, al(id), uygunMu(kayit), paket(kayit), degisince(), metin })
   Paylaşan:  pencere(kayit), paylasiliMi(id), guncelle(kayit), kapat(id), yenidenAc(kayit)
   Linki açan (girişsiz): acikOku(kod), acikCevapla(kod, cevaplar)
   Cevaplar:  cevapGonder(formId, cevaplar)  bu cihazda doldurulan
              cevaplariGetir(formId)         cihazdakiler + linkten gelenler
              cevaplariSil / cevaplariGeriYaz(formId, liste)
              cevapSayilari()                Map(formId -> sayı)

   Cihazdaki cevap: formlar:cevap:<formId>:<cevapId>
     { id, olusturma, degisme, formId, cevaplar: { <soruId>: "metin" | ["secenekId", ...] } }
   Linkten gelen cevap aynı biçimdedir, uzak: true taşır ve kimliği "u" ile başlar.
   Hesabın 200 KB'lık yerini doldurmasın diye cihaza yazılmaz, sunucuda durur.
   Hangi kayıtların paylaşıldığı "paylasim:<harf>" kaydında tutulur (eşitlenmez).
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var ONEK = "formlar:cevap:";
  var SINIR = { metin: 5000, secim: 50, soru: 200, kimlik: 60 };

  function kimlikGecerli(s) { return typeof s === "string" && s.length > 0 && s.length <= SINIR.kimlik && /^[A-Za-z0-9_-]+$/.test(s); }

  /* Cevap kaydını denetler; bozuksa null döner */
  function cevapTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k || !kimlikGecerli(v.formId)) return null;
    if (!v.cevaplar || typeof v.cevaplar !== "object" || Array.isArray(v.cevaplar)) return null;
    var cevaplar = {};
    var sayi = 0;
    Object.keys(v.cevaplar).forEach(function (soruId) {
      if (sayi >= SINIR.soru || !kimlikGecerli(soruId)) return;
      var c = v.cevaplar[soruId];
      if (typeof c === "string") { cevaplar[soruId] = c.slice(0, SINIR.metin); sayi++; }
      else if (Array.isArray(c)) {
        var secimler = c.filter(kimlikGecerli).slice(0, SINIR.secim);
        cevaplar[soruId] = secimler.filter(function (x, i) { return secimler.indexOf(x) === i; });
        sayi++;
      }
    });
    return Object.assign(k, { formId: v.formId, cevaplar: cevaplar });
  }

  function anahtar(formId, cevapId) { return ONEK + formId + ":" + cevapId; }

  var P = {};

  /* ---------------------------------------------------------
     1. Paylaşılanların listesi ve güncellemeler
     --------------------------------------------------------- */
  var h = depo.hesap;
  var u = null;                 /* bagla() ile gelen uygulama */
  var liste = new Map();        /* id -> { kod, degisme, sayi, herkes } */
  var kapanacak = new Set();    /* kapatılması sunucuya daha söylenemeyenler */
  var uzaklar = new Map();      /* formId -> linkten gelen cevaplar (bu sayfa açıkken) */
  var yuklendi = false, yukleniyor = null, sonYukleme = 0, hesapVardi = false;
  var bekleyen = new Map();     /* id -> gecikmeli gönderme */

  var HATALAR = {
    "yok": "Bu link artık açılmıyor. Paylaşan kişi kapatmış ya da silmiş olabilir.",
    "kapali": "Bu form artık cevap kabul etmiyor.",
    "dolu": "Bu form alabileceği en çok cevaba ulaştı.",
    "form-degisti": "Form siz doldururken değişti. Yazdıklarınızı kopyalayıp sayfayı yenileyin.",
    "cok-paylasim": "En çok 100 paylaşım yapılabilir. Eski birkaç linki kapatıp yeniden deneyin.",
    "kufur": "Küfür içeren yazı herkese yayınlanmaz.",
    "bos": "Başlığı ya da metni boş yazı herkese yayınlanmaz.",
    "susturma": "Void's Mail'de susturulmuş durumdasınız, süre bitene kadar herkese yazı yayınlayamazsınız.",
    "yasak": "Site yöneticisi bunu kaldırdı, yeniden paylaşılamaz.",
    "giris-yok": "Önce Void's Mail ile girin.",
    "invalid_token": "Girişinizin süresi doldu. Void's Mail ile yeniden girin.",
    "invalid_request": "Bu kayıt paylaşılamıyor: çok uzun ya da bozuk olabilir."
  };
  function cevir(x) {
    var m = HATALAR[x && x.kod] || (x && x.durum === 413 ? HATALAR.invalid_request
      : x && x.durum === 429 ? "Çok sık denendi. Bir dakika sonra yeniden deneyin."
      : "Sunucuya ulaşılamadı. İnternetinizi denetleyin; sunucu uykudaysa bir dakika sonra yeniden deneyin.");
    return Object.assign(new Error(m), { kod: (x && x.kod) || "AG", durum: x && x.durum });
  }
  function govdeli(yontem, v) { return { method: yontem, headers: { "content-type": "application/json" }, body: JSON.stringify(v) }; }
  function yol(id, ek) { return "paylasim/" + encodeURIComponent(id) + (ek || ""); }

  function sakla() {
    var v = { l: Array.from(liste), k: Array.from(kapanacak) };
    return depo.yaz("paylasim:" + u.harf, v).catch(function () { /* açılışta sunucudan okunur */ });
  }
  function haber() { if (u.degisince) u.degisince(); }

  /* herkes: true ortak sayfaya koyar, false oradan kaldırır, verilmezse değişmez */
  async function gonder(kayit, yalnizAcik, herkes) {
    var c = await h.istek(yol(kayit.id, yalnizAcik ? "?guncelle=1" : herkes === undefined ? "" : "?herkes=" + (herkes ? 1 : 0)), govdeli("PUT", u.paket(kayit)));
    var eski = liste.get(kayit.id);
    liste.set(kayit.id, { kod: c.kod, degisme: kayit.degisme, sayi: eski ? eski.sayi : 0, herkes: c.herkes === true });
    await sakla();
    return c.kod;
  }

  /* Sunucudaki listeyi okur; bekleyen kapatma ve güncellemeleri gönderir */
  function yukle() {
    if (!h.kisi()) return Promise.resolve(false);
    if (!yukleniyor) yukleniyor = yukleIc().catch(function () { return false; }).finally(function () { yukleniyor = null; });
    return yukleniyor;
  }
  async function yukleIc() {
    sonYukleme = Date.now();
    for (var id of Array.from(kapanacak)) {
      await h.istek(yol(id), { method: "DELETE" });
      kapanacak.delete(id);
    }
    var gelen = (await h.istek("paylasim")).paylasimlar;
    if (!h.kisi()) return false;
    var once = JSON.stringify(Array.from(liste).sort());
    liste = new Map(gelen.filter(function (x) { return kimlikGecerli(x.yerel) && !kapanacak.has(x.yerel); })
      .map(function (x) { return [x.yerel, { kod: x.kod, degisme: x.degisme, sayi: x.cevap, herkes: x.herkes === true }]; }));
    yuklendi = true;
    await sakla();
    if (once !== JSON.stringify(Array.from(liste).sort())) haber();
    liste.forEach(function (p, k) { var y = u.al(k); if (y && y.degisme > p.degisme) P.guncelle(y); });
    return true;
  }

  P.bagla = async function (uygulama) {
    u = uygulama;
    var v = await depo.oku("paylasim:" + u.harf);
    if (v && h.kisi()) {
      try { liste = new Map(v.l); kapanacak = new Set(v.k); } catch (e) { liste = new Map(); }
    }
    hesapVardi = !!h.kisi();
    document.addEventListener("void-hesap", function () {
      var var_ = !!h.kisi();
      if (!var_ && hesapVardi) {
        liste = new Map(); kapanacak = new Set(); uzaklar = new Map(); yuklendi = false; sonYukleme = 0;
        depo.sil("paylasim:" + u.harf); haber();
      }
      hesapVardi = var_;
      /* Eşitleme bitince: kayıtların son hali cihazdadır */
      if (var_ && h.durum().ad !== "calisiyor" && Date.now() - sonYukleme > 60000) yukle();
    });
  };

  P.girildiMi = function () { return !!h.kisi(); };
  P.girisAcikMi = function () { return h.acik; };
  P.kisiAdi = function () { return h.kisi() ? h.kisi().ad : ""; };
  P.paylasiliMi = function (id) { return liste.has(id); };
  P.herkeseAcikMi = function (id) { return !!(liste.get(id) || {}).herkes; };
  /* Ortak sayfaya koyar ya da oradan kaldırır; oldu mu döner */
  P.herkeseAc = async function (kayit, acilsin) {
    V.bildir(acilsin ? "Herkese yayınlanıyor… Sunucu uykudaysa bir dakika sürebilir." : "Ortak sayfadan kaldırılıyor…");
    try { kapanacak.delete(kayit.id); await gonder(kayit, false, acilsin); haber(); return true; }
    catch (x) { V.hataGoster(cevir(x)); return false; }
  };

  /* Paylaşılan kayıt değişince linktekini de yeniler (art arda yazarken 2 saniyede bir) */
  P.guncelle = function (kayit) {
    if (!liste.has(kayit.id) || !u.uygunMu(kayit)) return;
    var k = V.kopya(kayit);
    clearTimeout(bekleyen.get(k.id));
    bekleyen.set(k.id, setTimeout(async function () {
      bekleyen.delete(k.id);
      if (!liste.has(k.id)) return;
      try { await gonder(k, true); }
      catch (x) {
        if (x.kod === "yok") { liste.delete(k.id); sakla(); haber(); } /* başka cihazda kapatılmış */
        else if (x.durum === 400 || x.durum === 403 || x.durum === 413) V.bildir("Başkalarının gördüğü hali yenilenmedi. " + cevir(x).message, { tur: "hata" });
        /* ağ yoksa sonraki açılışta gider */
      }
    }, 2000));
  };
  P.hepsiniGuncelle = function () { liste.forEach(function (p, id) { var y = u.al(id); if (y) P.guncelle(y); }); };

  /* Linki kapatır. Sunucuya ulaşılamazsa aklında tutar, sonra kapatır. */
  P.kapat = async function (id) {
    if (!h.kisi() || (yuklendi && !liste.has(id))) return true;
    var biliniyor = liste.has(id);
    clearTimeout(bekleyen.get(id));
    liste.delete(id); uzaklar.delete(id); kapanacak.add(id);
    await sakla();
    try {
      await h.istek(yol(id), { method: "DELETE" });
      kapanacak.delete(id); await sakla();
      return true;
    } catch (x) {
      if (biliniyor) V.bildir("Link daha kapanmadı: sunucuya ulaşılamadı. Bağlantı gelince kendiliğinden kapanacak.", { tur: "hata" });
      return false;
    }
  };

  /* "Geri al": kapatılan linki aynı adresle yeniden açar */
  P.yenidenAc = async function (kayit) {
    kapanacak.delete(kayit.id);
    try { await gonder(kayit, false); await yukle(); haber(); }
    catch (x) { V.hataGoster(cevir(x)); }
  };

  /* ---------------------------------------------------------
     2. Linki açan kişi
     --------------------------------------------------------- */
  P.acikOku = async function (kod) {
    try { return await h.acikIstek(encodeURIComponent(kod)); } catch (x) { throw cevir(x); }
  };
  P.acikCevapla = async function (kod, cevaplar) {
    try { return await h.acikIstek(encodeURIComponent(kod) + "/cevap", govdeli("POST", { cevaplar: cevaplar })); } catch (x) { throw cevir(x); }
  };

  P.acikYazilar = async function (sayfa) {
    try { return await h.acikIstek("yazilar?sayfa=" + sayfa); } catch (x) { throw cevir(x); }
  };
  async function bildir(kod) {
    if (!(await V.onayla({ baslik: "Uygunsuz mu?", mesaj: "Site yöneticisi bu sayfaya bakar, gerekirse kaldırır. Kim bildirdiği kaydedilmez.", evet: "Bildir" }))) return;
    try { await h.acikIstek(encodeURIComponent(kod) + "/bildir", { method: "POST" }); V.bildir("Bildirildi, teşekkürler"); } catch (x) { V.hataGoster(cevir(x)); }
  }

  /* Linkle açılan sayfanın ortak çerçevesi. ciz(kap, kayit, paylasan) içeriği koyar */
  P.acikEkran = function (ana, s) {
    var a = s.durum;
    if (a.hata) {
      document.title = s.ad;
      ana.appendChild(V.bosEkran("uyari", "Açılamadı", a.hata.message, a.hata.kod === "yok" ? null : ["Yeniden dene", s.yenidenDene]));
    } else if (!a.kayit) {
      document.title = s.ad;
      ana.appendChild(V.el("p", { sinif: "yukleme-yazi", ozn: { role: "status" }, metin: "Açılıyor… Sunucu uykudaysa bir dakika sürebilir." }));
      return;
    } else s.ciz(ana, a.kayit, a.paylasan);
    ana.appendChild(V.el("p", { sinif: "acik-alt" }, s.ad + " ile yapıldı · ", V.el("a", { href: "#/", metin: s.kendin }),
      a.kayit ? [" · ", V.el("button", { sinif: "acik-bildir", type: "button", metin: "Uygunsuz, bildir", on: { click: function () { bildir(a.kod); } } })] : null));
  };

  /* ---------------------------------------------------------
     3. Cevaplar
     --------------------------------------------------------- */
  /* Bu cihazda doldurulan cevabı kaydeder (girildiyse hesaba da eşitlenir) */
  P.cevapGonder = async function (formId, cevaplar) {
    var c = V.kayitOlustur({ formId: formId, cevaplar: cevaplar });
    var t = cevapTemizle(c);
    if (!t) { var h = new Error("Cevap kaydedilemedi: bilgiler eksik ya da bozuk."); h.kod = "GECERSIZ_VERI"; throw h; }
    await depo.yaz(anahtar(formId, t.id), t);
    return t;
  };

  /* Yalnız cihazdaki cevaplar; bozuk kayıtlar görmezden gelinir, silinmez */
  P.yerelCevaplar = async function (formId) {
    var onek = ONEK + formId + ":";
    var anahtarlar = await depo.listele(onek);
    var veriler = await Promise.all(anahtarlar.map(function (a) { return depo.oku(a); }));
    var sonuc = [];
    veriler.forEach(function (v, i) {
      var t = cevapTemizle(v);
      if (t && t.formId === formId && anahtarlar[i] === onek + t.id) sonuc.push(t);
    });
    return sonuc.sort(eskidenYeniye);
  };
  function eskidenYeniye(a, b) { return a.olusturma < b.olusturma ? -1 : a.olusturma > b.olusturma ? 1 : 0; }

  /* Linkten gelenler; ikinci çağrıda yalnız yenileri ister */
  async function uzakCevaplar(formId) {
    var x = uzaklar.get(formId) || { son: "0", c: [] };
    uzaklar.set(formId, x);
    for (var devam = true; devam;) {
      var g = await h.istek(yol(formId, "/cevaplar?sonra=" + x.son));
      if (uzaklar.get(formId) !== x) return [];
      g.cevaplar.forEach(function (y) {
        if (x.c.some(function (z) { return z.id === "u" + y.id; })) return;
        var t = cevapTemizle({ id: "u" + y.id, olusturma: y.zaman, degisme: y.zaman, formId: formId, cevaplar: y.veri });
        if (t) x.c.push(Object.assign(t, { uzak: true }));
        x.son = y.id;
      });
      devam = g.devam && g.cevaplar.length > 0;
    }
    sayiYaz(formId);
    return x.c;
  }
  function sayiYaz(formId) { var p = liste.get(formId), x = uzaklar.get(formId); if (p && x) { p.sayi = x.c.length; sakla(); } }

  /* Bütün cevaplar, eskiden yeniye. Linktekiler okunamadıysa dizinin .eksik alanında neden yazar */
  P.cevaplariGetir = async function (formId, bastan) {
    var sonuc = await P.yerelCevaplar(formId), eksik = null;
    if (liste.has(formId)) {
      if (bastan) uzaklar.delete(formId);
      try { sonuc = sonuc.concat(await uzakCevaplar(formId)).sort(eskidenYeniye); } catch (x) { eksik = cevir(x).message; }
    }
    sonuc.eksik = eksik;
    return sonuc;
  };

  async function uzakDurum(formId, secilen, sil) {
    if (!secilen.length) return;
    try { await h.istek(yol(formId, "/cevaplar"), govdeli("POST", { idler: secilen.map(function (c) { return c.id.slice(1); }), sil: sil })); } catch (x) { throw cevir(x); }
    var x = uzaklar.get(formId);
    if (!x) return;
    var idler = new Set(secilen.map(function (c) { return c.id; }));
    x.c = x.c.filter(function (c) { return !idler.has(c.id); }).concat(sil ? [] : secilen);
    sayiYaz(formId);
  }
  P.cevaplariSil = async function (formId, secilen) {
    await uzakDurum(formId, secilen.filter(function (c) { return c.uzak; }), true);
    for (var c of secilen) if (!c.uzak) await P.cevapSil(formId, c.id);
  };
  P.cevaplariGeriYaz = async function (formId, secilen) {
    for (var c of secilen) if (!c.uzak) await P.cevapGeriYaz(c);
    await uzakDurum(formId, secilen.filter(function (x) { return x.uzak; }), false);
  };

  P.cevapSil = async function (formId, cevapId) { await depo.sil(anahtar(formId, cevapId)); };

  P.cevapGeriYaz = async function (cevap) {
    var t = cevapTemizle(cevap);
    if (t) await depo.yaz(anahtar(t.formId, t.id), t);
  };

  /* Form listesi için: her formun cevap sayısı (bozuk kayıtlar sayılmaz) */
  P.cevapSayilari = async function () {
    var sayilar = new Map();
    var anahtarlar = await depo.listele(ONEK);
    var veriler = await Promise.all(anahtarlar.map(function (a) { return depo.oku(a); }));
    veriler.forEach(function (v, i) {
      var t = cevapTemizle(v);
      if (t && anahtarlar[i] === anahtar(t.formId, t.id)) sayilar.set(t.formId, (sayilar.get(t.formId) || 0) + 1);
    });
    liste.forEach(function (p, id) { if (p.sayi) sayilar.set(id, (sayilar.get(id) || 0) + p.sayi); });
    return sayilar;
  };

  /* Yedekten geri yüklerken cevap kaydını denetler */
  P.cevapDogrula = function (a, veri) {
    var t = cevapTemizle(veri);
    return t && a === anahtar(t.formId, t.id) ? t : null;
  };

  P.CEVAP_ONEKI = ONEK;

  /* ---------------------------------------------------------
     4. Paylaşma penceresi
     --------------------------------------------------------- */
  P.link = function (id) {
    var p = liste.get(id), asil = document.querySelector("link[rel=canonical]");
    var kok = location.hostname.endsWith(".github.io") && asil ? asil.href : new URL("./", location.href).href;
    return p ? kok + "#/" + u.harf + "/" + p.kod : null;
  };

  function kopyala(girdi) {
    function elle() {
      girdi.focus(); girdi.select();
      var tamam = false;
      try { tamam = document.execCommand("copy"); } catch (e) { tamam = false; }
      V.bildir(tamam ? "Link kopyalandı" : "Kopyalanamadı. Linki elle seçip kopyalayın.", tamam ? {} : { tur: "hata" });
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(girdi.value).then(function () { V.bildir("Link kopyalandı"); }, elle);
    else elle();
  }

  /* Sayfadaki "linkle açık / paylaş" şeridi */
  P.serit = function (kayit, kapaliMetin, ac, ek) {
    var acik = liste.has(kayit.id);
    return V.el("div", { sinif: "yakinda-serit paylasim-serit" }, V.simge(acik ? "baglanti" : "paylas", 18),
      V.el("span", { metin: P.herkeseAcikMi(kayit.id) ? u.metin.herkes : acik ? u.metin.acik : kapaliMetin }), ek || null,
      V.el("button", { sinif: "dugme dugme-kucuk", type: "button", metin: acik ? "Linki göster" : "Paylaş", on: { click: ac } }));
  };

  /* Paylaş düğmesine basınca açılan pencere. kapatilinca: link kapatıldıktan sonra çağrılır */
  P.pencere = async function (kayit, ad) {
    if (!h.kisi()) {
      if (!h.acik) { V.bildir("Bu tarayıcıda giriş yapılamıyor, paylaşma çalışmaz.", { tur: "hata" }); return; }
      var gir = await V.pencere({
        baslik: "Paylaşmak için gir",
        icerik: V.el("div", null,
          V.el("p", { metin: "Link, Void's Mail hesabınızla açılır. Girdikten sonra buraya dönüp yeniden Paylaş'a basın." }),
          V.el("p", { sinif: "kucuk-yazi", metin: "Linki açanların hesabı olması gerekmez. Void's Mail'e şimdilik davetle üye olunur." })),
        dugmeler: [{ metin: "Vazgeç", tur: "hayalet", deger: false }, { metin: "Void's Mail ile gir", tur: "ana", deger: true, odak: true }]
      });
      if (!gir) return;
      V.bildir("Void's Mail açılıyor. Uykudaysa 1 dakika sürebilir.");
      try { await h.gir(); } catch (x) { V.hataGoster(x, "Giriş sayfası açılamadı."); }
      return;
    }
    if (!liste.has(kayit.id)) {
      var evet = await V.pencere({
        baslik: "“" + V.kisalt(ad, 50) + "” linkle paylaşılsın mı?",
        icerik: V.el("div", null,
          V.el("p", { metin: u.metin.sor }),
          V.el("p", { sinif: "kucuk-yazi", metin: "Sayfada paylaşan olarak GitHub adınız (" + h.kisi().ad + ") yazar. Linki istediğiniz zaman kapatabilirsiniz." })),
        dugmeler: [{ metin: "Vazgeç", tur: "hayalet", deger: false }, { metin: "Link oluştur", tur: "ana", deger: true, odak: true }]
      });
      if (!evet) return;
      V.bildir("Link hazırlanıyor…");
      try { kapanacak.delete(kayit.id); await gonder(kayit, false); } catch (x) { V.hataGoster(cevir(x)); return; }
      haber();
    }
    var girdi = V.el("input", { sinif: "alan", type: "text", readOnly: true, value: P.link(kayit.id), ozn: { "aria-label": "Paylaşma linki" }, on: { focus: function () { girdi.select(); } } });
    var kopya = V.el("button", { sinif: "dugme dugme-ana", type: "button", on: { click: function () { kopyala(girdi); } } }, V.simge("kopya", 18), "Kopyala");
    var yolla = navigator.share ? V.el("button", { sinif: "dugme", type: "button", on: { click: function () { navigator.share({ title: ad, url: girdi.value }).catch(function () { /* vazgeçti */ }); } } }, V.simge("paylas", 18), "Gönder") : null;
    var secim = await V.pencere({
      baslik: "Link hazır", ilkOdak: kopya,
      icerik: V.el("div", { sinif: "paylasim-penceresi" }, V.el("p", { metin: u.metin.hazir }), girdi, V.el("div", { sinif: "paylasim-dugmeler" }, kopya, yolla)),
      dugmeler: [{ metin: "Linki kapat", tur: "hayalet", deger: "kapat" }, { metin: "Tamam", tur: "hayalet", deger: null }]
    });
    if (secim !== "kapat") return;
    if (!(await V.onayla({ baslik: "Link kapatılsın mı?", mesaj: u.metin.kapat, evet: "Linki kapat", tehlikeli: true }))) return;
    var tamam = await P.kapat(kayit.id);
    haber();
    if (tamam) V.bildir("Link kapatıldı", { geriAl: function () { return P.yenidenAc(kayit); } });
  };

  V.paylasma = Object.freeze(P);
})();
