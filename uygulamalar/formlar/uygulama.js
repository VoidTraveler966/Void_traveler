/* =========================================================
   Void's Forms — uygulama.js
   Form oluşturma (kısa yazı, uzun yazı, tek seçim, çok seçim),
   önizleme, doldurma ekranı ve sonuç ekranı.

   Kayıt anahtarları (hepsi depo.js üzerinden):
     formlar:form:<id>                 her form ayrı kayıt
     formlar:cevap:<formId>:<id>       her cevap ayrı kayıt (ortak/paylasma.js yazar)
     formlar:ayarlar                   sıralama tercihi
     ortak:tema                        koyu/açık tema

   Linkle paylaşma ortak/paylasma.js içinde. Linki açan kişi #/f/<kod>
   adresinde girişsiz doldurur; cevaplar sunucudan gelir.

   Ekranlar adres çubuğundaki # ile değişir (geri tuşu çalışır):
     #/                      form listesi
     #/form/<id>/sorular     düzenleme   (/onizleme, /cevaplar)
     #/doldur/<id>           doldurma ekranı
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var P = V.paylasma;
  var el = V.el;

  var UYGULAMA = "voids-formlar";
  var ONEK_F = "formlar:form:";
  var ANAHTAR_AYAR = "formlar:ayarlar";
  var SINIR = {
    baslik: 200, aciklama: 2000, tesekkur: 500,
    soruSayisi: 100, soruBaslik: 500, soruAciklama: 1000,
    secenekSayisi: 30, secenekMetin: 200,
    kisaCevap: 300, uzunCevap: 5000
  };
  var TURLER = [["kisa", "Kısa yazı", "yazi"], ["uzun", "Uzun yazı", "uzunYazi"], ["tek", "Tek seçim", "tekSecim"], ["cok", "Çok seçim", "cokSecim"]];
  var TUR = {};
  TURLER.forEach(function (t) { TUR[t[0]] = { ad: t[1], simge: t[2] }; });
  var SIRALAMALAR = [["degisme", "Son değişen önce"], ["ad", "Ada göre (A–Z)"], ["cevap", "En çok cevaplanan önce"]];
  var VARSAYILAN_TESEKKUR = "Teşekkürler, cevabınız kaydedildi.";

  function secimliMi(tur) { return tur === "tek" || tur === "cok"; }
  function kimlikMi(s) { return typeof s === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(s); }

  /* ---------- Doğrulama ---------- */
  function soruTemizle(s) {
    if (!s || typeof s !== "object" || !kimlikMi(s.id)) return null;
    var tur = TUR[s.tur] ? s.tur : "kisa";
    var secenekler = [];
    if (secimliMi(tur) && Array.isArray(s.secenekler)) {
      s.secenekler.forEach(function (o) {
        if (secenekler.length >= SINIR.secenekSayisi || !o || !kimlikMi(o.id)) return;
        if (secenekler.some(function (x) { return x.id === o.id; })) return;
        secenekler.push({ id: o.id, metin: V.metinAl(o.metin, SINIR.secenekMetin) });
      });
    }
    return {
      id: s.id, tur: tur,
      baslik: V.metinAl(s.baslik, SINIR.soruBaslik),
      aciklama: V.metinAl(s.aciklama, SINIR.soruAciklama),
      zorunlu: s.zorunlu === true,
      secenekler: secenekler
    };
  }

  function formTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k || !kimlikMi(v.id)) return null;
    var sorular = [];
    (Array.isArray(v.sorular) ? v.sorular : []).forEach(function (s) {
      var t = soruTemizle(s);
      if (t && sorular.length < SINIR.soruSayisi && !sorular.some(function (x) { return x.id === t.id; })) sorular.push(t);
    });
    var renk = V.renkGecerli(v.renk);
    return Object.assign(k, {
      baslik: V.metinAl(v.baslik, SINIR.baslik),
      aciklama: V.metinAl(v.aciklama, SINIR.aciklama),
      renk: renk === "varsayilan" ? "lacivert" : renk,
      acik: v.acik !== false,
      tesekkur: V.metinAl(v.tesekkur, SINIR.tesekkur),
      sorular: sorular
    });
  }

  var formlar = V.koleksiyon(ONEK_F, formTemizle);
  var ayar = V.ayarlar(ANAHTAR_AYAR, { siralama: "degisme" }, function (v) {
    return { siralama: SIRALAMALAR.some(function (s) { return s[0] === v.siralama; }) ? v.siralama : "degisme" };
  });
  var cevapSayilari = new Map();

  function yedekDogrula(anahtar, veri) {
    if (anahtar === ANAHTAR_AYAR) return ayar.dogrula(anahtar, veri);
    if (anahtar.indexOf(ONEK_F) === 0) return formlar.dogrula(anahtar, veri);
    if (anahtar.indexOf(P.CEVAP_ONEKI) === 0) return P.cevapDogrula(anahtar, veri);
    return null;
  }

  /* ekran: liste | duzenle | doldur | acik (linkle açılan başkasının formu) | yok */
  var durum = { ekran: "liste", bolum: "tumu", arama: "", formId: null, sekme: "sorular", sonucGorunum: "ozet", cevapSira: 0 };
  var taslak = null; /* düzenlenen form: { form, kaydedildi, gosterge, yedekSecenek } */
  var acik = null;   /* linkle açılan form: { kod, kayit, paylasan, hata } */
  var d = {};

  /* =========================================================
     1. Yardımcılar
     ========================================================= */
  function formAdi(f) { return f.baslik.trim() || "Başlıksız form"; }
  function soruAdi(s, i) { return s.baslik.trim() || (i + 1) + ". soru"; }
  function secenekAdi(o, i) { return o.metin.trim() || "Seçenek " + (i + 1); }
  function cevapSayisi(id) { return cevapSayilari.get(id) || 0; }

  function yeniSoru(tur) {
    return { id: V.yeniId(), tur: tur, baslik: "", aciklama: "", zorunlu: false, secenekler: secimliMi(tur) ? [{ id: V.yeniId(), metin: "" }] : [] };
  }

  function bosMu(f) {
    return !f.baslik.trim() && !f.aciklama.trim() && !f.tesekkur.trim() && f.sorular.length <= 1 &&
      f.sorular.every(function (s) { return !s.baslik.trim() && !s.aciklama.trim() && !s.zorunlu && s.secenekler.every(function (o) { return !o.metin.trim(); }); });
  }

  function otomatikBoy(t) { t.style.height = "auto"; t.style.height = Math.max(t.scrollHeight, 0) + "px"; }

  var tamTarih = null;
  try { tamTarih = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { tamTarih = null; }
  function tarihSaat(iso) { var t = new Date(iso); return isNaN(t) ? "" : tamTarih ? tamTarih.format(t) : t.toLocaleString(); }

  function sayiYaz(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

  async function sayilariYenile() {
    try { cevapSayilari = await P.cevapSayilari(); } catch (h) { /* sayılar görünmezse de uygulama çalışır */ }
  }

  /* Bir cevabı okunur yazıya çevirir (sonuç ekranı ve CSV için) */
  function cevapMetni(soru, deger) {
    if (deger === undefined || deger === null) return "";
    if (typeof deger === "string") return deger;
    return deger.map(function (id) {
      var i = soru ? soru.secenekler.findIndex(function (o) { return o.id === id; }) : -1;
      return i >= 0 ? secenekAdi(soru.secenekler[i], i) : "(silinmiş seçenek)";
    }).join("; ");
  }
  function cevapVarMi(deger) { return typeof deger === "string" ? deger.trim() !== "" : Array.isArray(deger) && deger.length > 0; }

  /* =========================================================
     2. Adres (#) ile ekran değiştirme
     ========================================================= */
  function rotaCoz() {
    var p = location.hash.replace(/^#\/?/, "").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ""; } });
    if (p[0] === "form" && kimlikMi(p[1])) return { ekran: "duzenle", id: p[1], sekme: ["sorular", "onizleme", "cevaplar"].indexOf(p[2]) >= 0 ? p[2] : "sorular" };
    if (p[0] === "doldur" && kimlikMi(p[1])) return { ekran: "doldur", id: p[1] };
    if (p[0] === "f" && kimlikMi(p[1])) return { ekran: "acik", id: p[1] };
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

  var gosteriliyor = Promise.resolve();
  function goster() { gosteriliyor = gosteriliyor.then(gosterIc, gosterIc); return gosteriliyor; }
  async function gosterIc() {
    var r = rotaCoz();
    if (taslak && !(r.ekran === "duzenle" && r.id === taslak.form.id)) await taslakBirak();
    if (d.cekmece && d.cekmece.acikMi()) d.cekmece.kapat(false);
    durum.ekran = r.ekran;
    durum.formId = r.id || null;
    if (r.ekran === "duzenle") {
      if (!taslak) {
        var f = formlar.al(r.id);
        if (!f) { durum.ekran = "yok"; }
        else taslak = { form: V.kopya(f), kaydedildi: true, yedekSecenek: {} };
      }
      if (durum.sekme !== r.sekme) { durum.sonucGorunum = "ozet"; durum.cevapSira = 0; }
      durum.sekme = r.sekme;
    }
    if (r.ekran === "doldur" && !formlar.al(r.id)) durum.ekran = "yok";
    document.body.classList.toggle("acik-sayfa", r.ekran === "acik");
    if (r.ekran !== "acik") acik = null;
    else if (!acik || acik.kod !== r.id) acikYukle(r.id);
    ciz();
    window.scrollTo(0, 0);
    /* Çizim bir alana odaklandıysa (ör. yeni formun başlığı) orada kalsın */
    var ae = document.activeElement;
    if (!ae || ae === document.body || !d.ana.contains(ae)) d.ana.focus({ preventScroll: true });
  }

  /* =========================================================
     3. Kaydetme (düzenleme ekranında kendiliğinden)
     ========================================================= */
  async function taslakKaydet() {
    var t = taslak;
    if (!t) return;
    if (!t.kaydedildi && bosMu(t.form)) { if (t.gosterge) t.gosterge.bos(); return; }
    if (t.gosterge) t.gosterge.kaydediliyor();
    try {
      var kayit = V.kopya(t.form);
      await formlar.kaydet(kayit);
      t.form.degisme = kayit.degisme;
      t.kaydedildi = true;
      P.guncelle(kayit);
      if (t.gosterge) t.gosterge.kaydedildi();
    } catch (h) {
      if (t.gosterge) t.gosterge.hata("Kaydedilemedi");
      V.hataGoster(h, "Form kaydedilemedi. Değişiklikleriniz bu sayfada duruyor.");
    }
  }
  var zamanla = V.gecikmeli(taslakKaydet, 500);
  function degisti() {
    if (!taslak) return;
    if (taslak.gosterge && (taslak.kaydedildi || !bosMu(taslak.form))) taslak.gosterge.kaydediliyor();
    zamanla();
  }

  /* =========================================================
     4. Yan menü ve çizim
     ========================================================= */
  function yanMenuCiz() {
    var kap = V.temizle(d.yan);
    var hepsi = formlar.hepsi();
    function secili(b) { return durum.ekran === "liste" && !durum.arama && durum.bolum === b; }
    function bolumeGit(b) { durum.bolum = b; if (durum.arama) d.aramaTemizle(false); git("#/"); }
    kap.appendChild(V.yanOge("form", "Bütün formlar", { secili: secili("tumu"), sayi: hepsi.length, tik: function () { bolumeGit("tumu"); } }));
    kap.appendChild(V.yanOge("gonder", "Cevap toplayanlar", { secili: secili("acik"), sayi: hepsi.filter(function (f) { return f.acik; }).length, tik: function () { bolumeGit("acik"); } }));
    kap.appendChild(V.yanOge("arsiv", "Kapalı formlar", { secili: secili("kapali"), sayi: hepsi.filter(function (f) { return !f.acik; }).length, tik: function () { bolumeGit("kapali"); } }));
    kap.appendChild(V.yanOge("arti", "Yeni form", { tik: yeniForm }));
    V.yedekMenusu(kap, {
      uygulama: UYGULAMA, onekler: [ONEK_F, P.CEVAP_ONEKI, ANAHTAR_AYAR], dosyaAdi: "voids-forms", dogrula: yedekDogrula, kisayollar: KISAYOLLAR,
      sonra: async function () { await hepsiniYukle(); if (taslak) { var f = formlar.al(taslak.form.id); if (f) taslak.form = V.kopya(f); } ciz(); }
    });
  }

  function ciz(secenek) {
    yanMenuCiz();
    d.yuzen.hidden = !(durum.ekran === "liste" || (durum.ekran === "duzenle" && durum.sekme === "sorular"));
    d.yuzen.setAttribute("aria-label", durum.ekran === "duzenle" ? "Soru ekle" : "Yeni form");
    d.yuzen.title = durum.ekran === "duzenle" ? "Soru ekle (N)" : "Yeni form (N)";
    var ana = V.temizle(d.ana);
    if (durum.ekran === "acik") { acikCiz(ana); return; }
    V.kalicilikUyarisi(ana);
    if (durum.ekran === "duzenle") duzenlemeCiz(ana, secenek || {});
    else if (durum.ekran === "doldur") doldurmaEkrani(ana);
    else if (durum.ekran === "yok") {
      document.title = "Form bulunamadı · Void's Forms";
      ana.appendChild(V.bosEkran("uyari", "Form bulunamadı", "Bu form silinmiş olabilir.", ["Formlara dön", function () { git("#/"); }]));
    }
    else listeCiz(ana, secenek || {});
  }

  /* =========================================================
     5. Form listesi
     ========================================================= */
  function listeBasligi() {
    if (durum.arama.trim()) return "Arama sonuçları";
    if (durum.bolum === "acik") return "Cevap toplayanlar";
    if (durum.bolum === "kapali") return "Kapalı formlar";
    return "Bütün formlar";
  }

  function aramaMetni(f) {
    return V.normalle([f.baslik, f.aciklama].concat(f.sorular.map(function (s) { return s.baslik + " " + s.secenekler.map(function (o) { return o.metin; }).join(" "); })).join("\n"));
  }

  function listeCiz(ana, s) {
    document.title = (listeBasligi() === "Bütün formlar" ? "" : listeBasligi() + " · ") + "Void's Forms";
    var alan = el("div", { sinif: "form-alani" });
    ana.appendChild(alan);
    var siraSecim = el("select", { sinif: "alan arac-secim", ozn: { "aria-label": "Sıralama" }, on: { change: function () { ayar.deger.siralama = siraSecim.value; ayar.kaydet(); ciz(); } } },
      SIRALAMALAR.map(function (x) { return el("option", { value: x[0], metin: x[1], selected: ayar.deger.siralama === x[0] }); }));
    alan.appendChild(el("div", { sinif: "bolum-baslik" }, el("h1", { metin: listeBasligi() }),
      el("div", { sinif: "arac" }, siraSecim,
        el("button", { sinif: "dugme dugme-ana genis-ekran", type: "button", title: "Yeni form (N)", on: { click: yeniForm } }, V.simge("arti", 20), "Yeni form"))));

    var kelimeler = V.normalle(durum.arama).split(/\s+/).filter(Boolean);
    var liste = formlar.hepsi().filter(function (f) {
      if (kelimeler.length) { var m = aramaMetni(f); return kelimeler.every(function (k) { return m.indexOf(k) >= 0; }); }
      if (durum.bolum === "acik") return f.acik;
      if (durum.bolum === "kapali") return !f.acik;
      return true;
    });
    var sira = ayar.deger.siralama;
    liste.sort(function (a, b) {
      if (sira === "ad") return V.karsilastir(formAdi(a), formAdi(b));
      if (sira === "cevap") return cevapSayisi(b.id) - cevapSayisi(a.id) || (a.degisme < b.degisme ? 1 : -1);
      return a.degisme < b.degisme ? 1 : a.degisme > b.degisme ? -1 : 0;
    });

    if (!liste.length) {
      if (kelimeler.length) alan.appendChild(V.bosEkran("ara", "Eşleşen form yok", "“" + V.kisalt(durum.arama, 60) + "” için bir şey bulunamadı.", ["Aramayı temizle", function () { d.aramaTemizle(); }]));
      else if (durum.bolum === "acik") alan.appendChild(V.bosEkran("gonder", "Cevap toplayan form yok", "Bir formun “Cevap kabul ediliyor” düğmesi açıkken burada görünür."));
      else if (durum.bolum === "kapali") alan.appendChild(V.bosEkran("arsiv", "Kapalı form yok", "Cevap almayı durdurduğunuz formlar burada görünür."));
      else alan.appendChild(V.bosEkran("form", "İlk formunuzu oluşturun", "Soru ekleyin, önizleyin, doldurun ve sonuçları görün. Kısa yazı, uzun yazı, tek seçim ve çok seçim soruları var.", ["Yeni form", yeniForm]));
      return;
    }
    var ul = el("ul", { sinif: "formlar", ozn: { "aria-label": listeBasligi() } });
    var parca = document.createDocumentFragment();
    liste.forEach(function (f) { parca.appendChild(formKarti(f)); });
    ul.appendChild(parca);
    alan.appendChild(ul);
    if (s.odakId) { var e = ul.querySelector('.form-karti[data-id="' + V.cssKacis(s.odakId) + '"] .form-ac'); if (e) e.focus({ preventScroll: false }); }
  }

  function formKarti(f) {
    var n = cevapSayisi(f.id);
    var ac = el("button", { sinif: "form-ac", type: "button", title: "Düzenle", on: { click: function () { git("#/form/" + f.id + "/sorular"); }, keydown: function (o) { kartTusu(o, f); } } },
      el("span", { sinif: "form-ad", metin: V.kisalt(formAdi(f), 120) }),
      f.aciklama.trim() ? el("span", { sinif: "form-aciklama", metin: V.kisalt(f.aciklama, 160) }) : null);
    var daha = V.simgeDugme("daha", "Diğer işlemler", function () { formMenusu(daha, f); }, { ozn: { "aria-haspopup": "menu" } });
    var li = el("li", { sinif: "form-karti", veri: { id: f.id } },
      el("div", { sinif: "form-serit", ozn: { "aria-hidden": "true" } }),
      ac,
      el("div", { sinif: "form-bilgi" },
        el("span", { metin: f.sorular.length + " soru" }),
        el("span", { metin: sayiYaz(n) + " cevap" }),
        el("span", { metin: V.tarihYaz(f.degisme) }),
        P.paylasiliMi(f.id) ? el("span", { metin: "Linkle açık" }) : null,
        el("span", { sinif: "rozet" + (f.acik ? " basari" : ""), metin: f.acik ? "Cevap topluyor" : "Kapalı" })),
      el("div", { sinif: "form-arac" },
        el("button", { sinif: "dugme dugme-kucuk dugme-hayalet", type: "button", on: { click: function () { git("#/doldur/" + f.id); } } }, V.simge("goz", 18), "Doldur"),
        el("button", { sinif: "dugme dugme-kucuk dugme-hayalet", type: "button", on: { click: function () { git("#/form/" + f.id + "/cevaplar"); } } }, V.simge("grafik", 18), "Sonuçlar"),
        daha));
    li.style.setProperty("--form-renk", "var(--nokta-" + f.renk + ")");
    return li;
  }

  function kartTusu(o, f) {
    if (o.ctrlKey || o.metaKey || o.altKey) return;
    if (o.key === "Delete") { o.preventDefault(); formSil(f.id); }
    else if (o.key === "ArrowDown" || o.key === "ArrowUp") {
      o.preventDefault();
      var hepsi = Array.prototype.slice.call(d.ana.querySelectorAll(".form-ac"));
      var h = hepsi[hepsi.indexOf(o.target) + (o.key === "ArrowDown" ? 1 : -1)];
      if (h) h.focus();
    }
  }

  function formMenusu(capa, f) {
    V.acilirMenu(capa, function (kutu, kapat) {
      kutu.appendChild(V.menuOgesi("kalem", "Düzenle", function () { kapat(false); git("#/form/" + f.id + "/sorular"); }));
      kutu.appendChild(V.menuOgesi("goz", "Önizle", function () { kapat(false); git("#/form/" + f.id + "/onizleme"); }));
      kutu.appendChild(V.menuOgesi("paylas", "Paylaş", function () { kapat(false); paylasPenceresi(f); }));
      kutu.appendChild(V.menuOgesi("kopya", "Kopyasını oluştur", function () { kapat(false); formCogalt(f.id); }));
      kutu.appendChild(el("div", { sinif: "acilir-ayrac" }));
      kutu.appendChild(V.menuOgesi("cop", "Formu sil", function () { kapat(false); formSil(f.id); }, { tehlikeli: true }));
    }, { etiket: "Form işlemleri" });
  }

  function paylasPenceresi(f) {
    if (!formlar.al(f.id) || !f.sorular.some(function (s) { return s.baslik.trim(); })) { V.bildir("Paylaşmadan önce en az bir soru yazın."); return; }
    return P.pencere(formlar.al(f.id), formAdi(f));
  }

  /* =========================================================
     6. Form işlemleri
     ========================================================= */
  function yeniForm() {
    if (durum.ekran === "duzenle" && taslak && !taslak.kaydedildi && bosMu(taslak.form)) { /* zaten boş bir yeni form açık */
      var b = d.ana.querySelector(".form-baslik"); if (b) b.focus(); return;
    }
    var f = V.kayitOlustur({ baslik: "", aciklama: "", renk: "lacivert", acik: true, tesekkur: "", sorular: [yeniSoru("tek")] });
    var git_ = function () {
      taslak = { form: f, kaydedildi: false, yedekSecenek: {} };
      if (durum.arama) d.aramaTemizle(false);
      git("#/form/" + f.id + "/sorular");
    };
    if (taslak) taslakBirak().then(git_); else git_();
  }

  async function formCogalt(id) {
    var f = formlar.al(id);
    if (!f) return;
    var yeni = V.kayitOlustur(V.kopya(f));
    var an = V.simdi();
    yeni.id = V.yeniId(); yeni.olusturma = an; yeni.degisme = an;
    yeni.baslik = V.kisalt(formAdi(f), SINIR.baslik - 10) + " (kopya)";
    yeni.acik = true;
    if ((await V.dene(function () { return formlar.kaydet(yeni); }, "Kopya oluşturulamadı.")) === undefined) return;
    if (durum.ekran === "liste") ciz({ odakId: yeni.id });
    V.bildir("Kopyası oluşturuldu", { geriAl: async function () { await formlar.sil(yeni.id); if (durum.ekran === "liste") ciz(); } });
  }

  async function formSil(id) {
    var f = formlar.al(id);
    if (!f) return;
    var n = cevapSayisi(id);
    if (n > 0) {
      var evet = await V.onayla({
        baslik: "“" + V.kisalt(formAdi(f), 50) + "” silinsin mi?",
        mesaj: "Form ve " + sayiYaz(n) + " cevabı silinecek. Hemen ardından “Geri al” diyebilirsiniz.",
        evet: "Formu sil", tehlikeli: true
      });
      if (!evet) return;
    }
    var yedekF = V.kopya(f);
    var cevaplar = [];
    var komsu = null;
    if (durum.ekran === "liste") {
      var kartlar = Array.prototype.slice.call(d.ana.querySelectorAll(".form-karti"));
      var i = kartlar.findIndex(function (e) { return e.dataset.id === id; });
      komsu = kartlar[i + 1] || kartlar[i - 1];
    }
    var tamam = await V.dene(async function () {
      cevaplar = await P.yerelCevaplar(id); /* linkten gelenler link kapanınca sunucuda silinir */
      await P.cevaplariSil(id, cevaplar);
      await formlar.sil(id);
      return true;
    }, "Form silinemedi.");
    if (!tamam) return;
    var paylasiliydi = P.paylasiliMi(id);
    P.kapat(id);
    await sayilariYenile();
    if (taslak && taslak.form.id === id) { zamanla.iptal(); taslak = null; }
    if (durum.ekran !== "liste") git("#/"); else ciz({ odakId: komsu ? komsu.dataset.id : null });
    V.bildir("Form silindi", {
      geriAl: async function () {
        await formlar.geriYaz(yedekF);
        await P.cevaplariGeriYaz(id, cevaplar);
        await sayilariYenile();
        if (durum.ekran === "liste") ciz({ odakId: id }); else ciz();
        if (paylasiliydi) P.yenidenAc(yedekF);
      }
    });
  }

  /* =========================================================
     7. Düzenleme ekranı
     ========================================================= */
  function duzenlemeCiz(ana, s) {
    var f = taslak.form;
    document.title = formAdi(f) + " · Void's Forms";
    var gosterge = V.kayitGostergesi();
    var eskiDurum = taslak.gosterge ? taslak.gosterge.durum() : "bos";
    taslak.gosterge = gosterge;
    if (eskiDurum === "kaydedildi") gosterge.kaydedildi(); else if (eskiDurum === "kaydediliyor" || zamanla.bekliyorMu()) gosterge.kaydediliyor();

    var sekmeler = [["sorular", "Sorular"], ["onizleme", "Önizleme"], ["cevaplar", "Cevaplar"]];
    var sekmeKutusu = el("div", { sinif: "sekmeler duzen-sekmeler", ozn: { role: "tablist", "aria-label": "Form bölümleri" } });
    sekmeler.forEach(function (x, i) {
      var n = x[0] === "cevaplar" ? cevapSayisi(f.id) : 0;
      var secili = durum.sekme === x[0];
      var b = el("button", {
        sinif: "dugme", type: "button", id: "sekme-" + x[0], tabIndex: secili ? 0 : -1,
        ozn: { role: "tab", "aria-selected": secili ? "true" : "false", "aria-controls": "sekme-icerik" },
        title: x[1] + " (" + (i + 1) + ")",
        on: { click: function () { sekmeyeGit(x[0]); } }
      }, x[1], n ? el("span", { sinif: "sekme-sayi", metin: sayiYaz(n) }) : null);
      sekmeKutusu.appendChild(b);
    });
    sekmeKutusu.addEventListener("keydown", function (o) {
      if (o.key !== "ArrowLeft" && o.key !== "ArrowRight" && o.key !== "Home" && o.key !== "End") return;
      o.preventDefault();
      var i = sekmeler.findIndex(function (x) { return x[0] === durum.sekme; });
      var j = o.key === "Home" ? 0 : o.key === "End" ? sekmeler.length - 1 : (i + (o.key === "ArrowRight" ? 1 : -1) + sekmeler.length) % sekmeler.length;
      sekmeyeGit(sekmeler[j][0], true);
    });

    var daha = V.simgeDugme("daha", "Diğer işlemler", function () {
      V.acilirMenu(daha, function (kutu, kapat) {
        kutu.appendChild(V.menuOgesi("kopya", "Kopyasını oluştur", async function () { kapat(false); await zamanla.hemen(); if (taslak.kaydedildi) formCogalt(f.id); else V.bildir("Boş formun kopyası oluşturulamaz."); }));
        kutu.appendChild(el("div", { sinif: "acilir-ayrac" }));
        kutu.appendChild(V.menuOgesi("cop", "Formu sil", async function () {
          kapat(false);
          await zamanla.hemen();
          if (!taslak.kaydedildi) { zamanla.iptal(); taslak = null; git("#/"); return; }
          formSil(f.id);
        }, { tehlikeli: true }));
      }, { etiket: "Form işlemleri" });
    }, { ozn: { "aria-haspopup": "menu" } });

    var adYazi = el("span", { sinif: "duzen-ad", metin: formAdi(f) });
    var ust = el("div", { sinif: "duzen-ust" },
      el("div", { sinif: "duzen-satir" },
        el("button", { sinif: "dugme dugme-hayalet dugme-kucuk geri-dugme", type: "button", title: "Formlara dön", on: { click: function () { git("#/"); } } }, V.simge("sol", 18), el("span", { metin: "Formlar" })),
        adYazi,
        el("div", { sinif: "duzen-arac" }, gosterge.eleman,
          el("button", { sinif: "dugme dugme-kucuk", type: "button", title: "Bu cihazda doldur", on: { click: doldurmayaGec } }, V.simge("goz", 18), el("span", { sinif: "dar-gizle", metin: "Doldur" })),
          el("button", { sinif: "dugme dugme-kucuk dugme-ana", type: "button", on: { click: async function () { await zamanla.hemen(); paylasPenceresi(f); } } }, V.simge("paylas", 18), el("span", { sinif: "dar-gizle", metin: "Paylaş" })),
          daha)),
      sekmeKutusu);
    taslak.adYazi = adYazi;

    var icerik = el("div", { id: "sekme-icerik", sinif: "duzen-icerik", ozn: { role: "tabpanel", "aria-labelledby": "sekme-" + durum.sekme } });
    ana.appendChild(el("div", { sinif: "form-duzen" }, ust, icerik));
    icerik.style.setProperty("--form-renk", "var(--nokta-" + f.renk + ")");

    if (durum.sekme === "onizleme") {
      icerik.appendChild(el("div", { sinif: "serit" }, V.simge("goz", 20), el("span", { metin: "Önizleme: formu doldurunca nasıl görüneceğini deneyin. Burada verilen cevaplar kaydedilmez." })));
      icerik.appendChild(doldurmaFormu(f, { onizleme: true }));
    }
    else if (durum.sekme === "cevaplar") sonuclarCiz(icerik, f);
    else sorularSekmesi(icerik, s);
    if (s.sekmeOdak) { var sb = document.getElementById("sekme-" + durum.sekme); if (sb) sb.focus(); }
  }

  function sekmeyeGit(sekme, odak) {
    if (!taslak) return;
    var adres = "#/form/" + taslak.form.id + "/" + sekme;
    if (location.hash === adres) { ciz({ sekmeOdak: odak }); return; }
    sekmeOdakBekliyor = !!odak;
    location.hash = adres;
  }
  var sekmeOdakBekliyor = false;

  async function doldurmayaGec() {
    await zamanla.hemen();
    if (!taslak.kaydedildi) { V.bildir("Önce forma bir başlık ya da soru yazın."); return; }
    git("#/doldur/" + taslak.form.id);
  }

  /* ---------- 7a. Sorular sekmesi ---------- */
  function sorularSekmesi(icerik, s) {
    var f = taslak.form;
    var baslik = el("input", { sinif: "form-baslik", type: "text", value: f.baslik, placeholder: "Form başlığı", maxLength: SINIR.baslik, autocomplete: "off", ozn: { "aria-label": "Form başlığı" } });
    var aciklama = el("textarea", { sinif: "form-aciklama-girdi", rows: 1, value: f.aciklama, placeholder: "Açıklama (isteğe bağlı)", maxLength: SINIR.aciklama, ozn: { "aria-label": "Form açıklaması" } });
    baslik.addEventListener("input", function () {
      f.baslik = baslik.value;
      taslak.adYazi.textContent = formAdi(f);
      document.title = formAdi(f) + " · Void's Forms";
      degisti();
    });
    baslik.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); aciklama.focus(); } });
    aciklama.addEventListener("input", function () { f.aciklama = aciklama.value; otomatikBoy(aciklama); degisti(); });

    var acikKutu = el("input", { sinif: "kutucuk", type: "checkbox", checked: f.acik });
    acikKutu.addEventListener("change", function () { f.acik = acikKutu.checked; degisti(); yanMenuCiz(); });
    var renkDugme = el("button", { sinif: "dugme dugme-kucuk dugme-hayalet", type: "button", ozn: { "aria-haspopup": "true" } },
      el("span", { sinif: "renk-ornek", ozn: { "aria-hidden": "true" } }), "Renk: " + (V.RENK_ADLARI[f.renk] || ""));
    renkDugme.addEventListener("click", function () {
      V.acilirMenu(renkDugme, function (kutu, kapat) {
        kutu.appendChild(el("div", { sinif: "acilir-baslik", metin: "Form rengi" }));
        kutu.appendChild(V.renkIzgarasi(f.renk, function (r) {
          f.renk = r; kapat(); degisti();
          ciz({ odak: { alan: "renk" } });
        }, { nokta: true, varsayilansiz: true, etiket: "Form rengi" }));
      }, { etiket: "Form rengi", rol: "dialog" });
    });
    var tesekkur = el("textarea", { sinif: "alan", rows: 2, value: f.tesekkur, placeholder: VARSAYILAN_TESEKKUR, maxLength: SINIR.tesekkur });
    tesekkur.addEventListener("input", function () { f.tesekkur = tesekkur.value; degisti(); });

    icerik.appendChild(el("section", { sinif: "baslik-karti", ozn: { "aria-label": "Form bilgileri" } },
      baslik, aciklama,
      el("div", { sinif: "form-ayarlari" },
        el("label", { sinif: "onay-satiri" }, acikKutu, "Cevap kabul ediliyor"),
        renkDugme),
      el("details", { sinif: "tesekkur-ayari", open: !!f.tesekkur.trim() },
        el("summary", { metin: "Gönderince görünecek mesaj" }),
        V.alan("Mesaj", tesekkur, "Boş bırakılırsa “" + VARSAYILAN_TESEKKUR + "” yazar."))));
    setTimeout(function () { otomatikBoy(aciklama); }, 0);

    var sorularKap = el("div", { sinif: "sorular-kap" });
    icerik.appendChild(sorularKap);
    soruListesiCiz(sorularKap);

    var ekleKutu = el("div", { sinif: "soru-ekle", ozn: { role: "group", "aria-label": "Soru ekle" } }, el("span", { sinif: "soru-ekle-yazi", metin: "Soru ekle" }));
    TURLER.forEach(function (t) {
      ekleKutu.appendChild(el("button", { sinif: "dugme dugme-kucuk", type: "button", veri: { tur: t[0] }, on: { click: function () { soruEkle(t[0]); } } }, V.simge(t[2], 18), t[1]));
    });
    icerik.appendChild(ekleKutu);

    if (s.odak) odakla(s.odak);
    else if (!taslak.kaydedildi && bosMu(f)) baslik.focus();
  }

  function soruListesiCiz(kap, odak) {
    var f = taslak.form;
    V.temizle(kap);
    var ol = el("ol", { sinif: "sorular", ozn: { "aria-label": "Sorular" } });
    f.sorular.forEach(function (soru, i) { ol.appendChild(soruKarti(soru, i)); });
    kap.appendChild(ol);
    if (!f.sorular.length) kap.appendChild(el("p", { sinif: "bos-sorular", metin: "Bu formda henüz soru yok. Aşağıdan bir soru türü seçin." }));
    V.surukleSirala(ol, {
      oge: ".soru-karti", tutamak: ".soru-tutamak",
      bitince: function (idler, tasinan) {
        f.sorular.sort(function (a, b) { return idler.indexOf(a.id) - idler.indexOf(b.id); });
        degisti();
        soruListesiCiz(kap, { soruId: tasinan, alan: "tutamak" });
      }
    });
    if (odak) odakla(odak);
  }

  function yenidenCiz(odak) {
    var kap = d.ana.querySelector(".sorular-kap");
    if (kap) soruListesiCiz(kap, odak);
  }

  function odakla(o) {
    var hedef = null;
    if (o.alan === "renk") hedef = d.ana.querySelector(".form-ayarlari [aria-haspopup]");
    else if (o.alan === "ekle") hedef = d.ana.querySelector('.soru-ekle [data-tur="' + (o.tur || "tek") + '"]');
    else {
      var kart = o.soruId && d.ana.querySelector('.soru-karti[data-id="' + V.cssKacis(o.soruId) + '"]');
      if (kart) {
        if (o.alan === "secenek") hedef = kart.querySelector('.secenek[data-id="' + V.cssKacis(o.secenekId) + '"] .secenek-metin');
        else if (o.alan === "secenekTutamak") hedef = kart.querySelector('.secenek[data-id="' + V.cssKacis(o.secenekId) + '"] .secenek-tutamak');
        else if (o.alan === "tur") hedef = kart.querySelector(".soru-tur");
        else if (o.alan === "tutamak") hedef = kart.querySelector(".soru-tutamak");
        else if (o.alan === "secenekEkle") hedef = kart.querySelector(".secenek-ekle");
        else hedef = kart.querySelector(".soru-baslik");
      }
    }
    if (hedef) { hedef.focus(); if (hedef.scrollIntoView && o.kaydir !== false) hedef.scrollIntoView({ block: "nearest" }); }
  }

  function soruKarti(soru, i) {
    var f = taslak.form;
    var baslik = el("textarea", { sinif: "soru-baslik", rows: 1, value: soru.baslik, placeholder: "Soru", maxLength: SINIR.soruBaslik, ozn: { "aria-label": (i + 1) + ". soru metni" } });
    baslik.addEventListener("input", function () { soru.baslik = baslik.value.replace(/\n/g, " "); if (baslik.value !== soru.baslik) baslik.value = soru.baslik; otomatikBoy(baslik); degisti(); });
    baslik.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); var a = kart.querySelector(".soru-aciklama"); if (a) a.focus(); } });
    setTimeout(function () { otomatikBoy(baslik); }, 0);

    var tur = el("select", { sinif: "alan soru-tur", ozn: { "aria-label": (i + 1) + ". sorunun türü" } },
      TURLER.map(function (t) { return el("option", { value: t[0], metin: t[1], selected: soru.tur === t[0] }); }));
    tur.addEventListener("change", function () { turDegistir(soru, tur.value); });

    var aciklama = el("input", { sinif: "soru-aciklama", type: "text", value: soru.aciklama, placeholder: "Açıklama (isteğe bağlı)", maxLength: SINIR.soruAciklama, ozn: { "aria-label": (i + 1) + ". sorunun açıklaması" } });
    aciklama.addEventListener("input", function () { soru.aciklama = aciklama.value; degisti(); });

    var govde = el("div", { sinif: "soru-govde" });
    if (soru.tur === "kisa") govde.appendChild(el("div", { sinif: "ornek-cevap", metin: "Kısa cevap (en çok " + SINIR.kisaCevap + " harf)" }));
    else if (soru.tur === "uzun") govde.appendChild(el("div", { sinif: "ornek-cevap uzun", metin: "Uzun cevap (en çok " + sayiYaz(SINIR.uzunCevap) + " harf)" }));
    else govde.appendChild(secenekListesi(soru));

    var zorunlu = el("input", { sinif: "kutucuk", type: "checkbox", checked: soru.zorunlu });
    zorunlu.addEventListener("change", function () { soru.zorunlu = zorunlu.checked; degisti(); });

    var kart = el("li", { sinif: "soru-karti", veri: { id: soru.id } },
      el("div", { sinif: "soru-ust" },
        el("button", { sinif: "tutamak soru-tutamak", type: "button", title: "Sürükleyin ya da ↑/↓ ile taşıyın", ozn: { "aria-label": (i + 1) + ". soruyu taşı (↑/↓)" } }, V.simge("tutamak", 20)),
        el("span", { sinif: "soru-no", metin: (i + 1) + "." , ozn: { "aria-hidden": "true" } }),
        baslik, tur),
      aciklama,
      govde,
      el("div", { sinif: "soru-alt" },
        el("label", { sinif: "onay-satiri" }, zorunlu, "Zorunlu"),
        el("span", { sinif: "bosluk" }),
        V.simgeDugme("kopya", (i + 1) + ". soruyu çoğalt", function () { soruCogalt(soru.id); }),
        V.simgeDugme("cop", (i + 1) + ". soruyu sil", function () { soruSil(soru.id); })));
    return kart;
  }

  function secenekListesi(soru) {
    var kap = el("div", { sinif: "secenek-kap" });
    var ul = el("ul", { sinif: "secenekler", ozn: { "aria-label": "Seçenekler" } });
    soru.secenekler.forEach(function (o, i) { ul.appendChild(secenekSatiri(soru, o, i)); });
    kap.appendChild(ul);
    V.surukleSirala(ul, {
      oge: ".secenek", tutamak: ".secenek-tutamak",
      bitince: function (idler, tasinan) {
        soru.secenekler.sort(function (a, b) { return idler.indexOf(a.id) - idler.indexOf(b.id); });
        degisti();
        yenidenCiz({ soruId: soru.id, alan: "secenekTutamak", secenekId: tasinan, kaydir: false });
      }
    });
    var dolu = soru.secenekler.filter(function (o) { return o.metin.trim(); }).length;
    if (!dolu) kap.appendChild(el("div", { sinif: "secenek-uyari", ozn: { role: "note" } }, V.simge("uyari", 16), "Doldururken seçilebilmesi için en az bir seçenek yazın."));
    if (soru.secenekler.length < SINIR.secenekSayisi) {
      kap.appendChild(el("button", { sinif: "dugme dugme-hayalet dugme-kucuk secenek-ekle", type: "button", on: { click: function () { secenekEkle(soru, soru.secenekler.length); } } }, V.simge("arti", 18), "Seçenek ekle"));
    } else kap.appendChild(el("p", { sinif: "kucuk-yazi", metin: "En çok " + SINIR.secenekSayisi + " seçenek eklenebilir." }));
    return kap;
  }

  function secenekSatiri(soru, o, i) {
    var girdi = el("input", { sinif: "secenek-metin", type: "text", value: o.metin, placeholder: "Seçenek " + (i + 1), maxLength: SINIR.secenekMetin, ozn: { "aria-label": (i + 1) + ". seçenek" } });
    var uyariVardi = !soru.secenekler.some(function (x) { return x.metin.trim(); });
    girdi.addEventListener("input", function () {
      o.metin = girdi.value; degisti();
      var simdi = !soru.secenekler.some(function (x) { return x.metin.trim(); });
      if (simdi !== uyariVardi) { uyariVardi = simdi; var u = girdi.closest(".secenek-kap").querySelector(".secenek-uyari"); if (u) u.hidden = !simdi; }
    });
    girdi.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); secenekEkle(soru, soru.secenekler.indexOf(o) + 1); }
      else if (e.key === "Backspace" && !girdi.value && soru.secenekler.length > 1) { e.preventDefault(); secenekKaldir(soru, o.id, true); }
    });
    /* Birden çok satır yapıştırılırsa her satır ayrı seçenek olur */
    girdi.addEventListener("paste", function (e) {
      var metin = e.clipboardData && e.clipboardData.getData("text");
      if (!metin || metin.indexOf("\n") < 0) return;
      e.preventDefault();
      var satirlar = metin.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (!satirlar.length) return;
      var yer = soru.secenekler.indexOf(o);
      o.metin = V.metinAl((girdi.value + satirlar[0]).trim(), SINIR.secenekMetin);
      var son = o;
      satirlar.slice(1).forEach(function (s, k) {
        if (soru.secenekler.length >= SINIR.secenekSayisi) return;
        son = { id: V.yeniId(), metin: V.metinAl(s, SINIR.secenekMetin) };
        soru.secenekler.splice(yer + 1 + k, 0, son);
      });
      degisti();
      yenidenCiz({ soruId: soru.id, alan: "secenek", secenekId: son.id });
    });
    return el("li", { sinif: "secenek", veri: { id: o.id } },
      el("button", { sinif: "tutamak secenek-tutamak", type: "button", title: "Sürükleyin ya da ↑/↓ ile taşıyın", ozn: { "aria-label": (i + 1) + ". seçeneği taşı (↑/↓)" } }, V.simge("tutamak", 18)),
      el("span", { sinif: "secenek-isaret " + (soru.tur === "cok" ? "kare" : "daire"), ozn: { "aria-hidden": "true" } }),
      girdi,
      soru.secenekler.length > 1 ? V.simgeDugme("kapat", (i + 1) + ". seçeneği kaldır", function () { secenekKaldir(soru, o.id, false); }) : null);
  }

  function soruEkle(tur, yer) {
    var f = taslak.form;
    if (f.sorular.length >= SINIR.soruSayisi) { V.bildir("Bir formda en çok " + SINIR.soruSayisi + " soru olabilir."); return; }
    var s = yeniSoru(tur);
    f.sorular.splice(yer === undefined ? f.sorular.length : yer, 0, s);
    degisti();
    if (!d.ana.querySelector(".sorular-kap")) { ciz({ odak: { soruId: s.id } }); return; }
    var bos = d.ana.querySelector(".bos-sorular"); if (bos) bos.remove();
    yenidenCiz({ soruId: s.id });
  }

  function turDegistir(soru, yeniTur) {
    var eski = soru.tur;
    if (eski === yeniTur) return;
    if (secimliMi(eski) && !secimliMi(yeniTur)) {
      if (soru.secenekler.some(function (o) { return o.metin.trim(); })) taslak.yedekSecenek[soru.id] = soru.secenekler;
      soru.secenekler = [];
    } else if (!secimliMi(eski) && secimliMi(yeniTur)) {
      soru.secenekler = taslak.yedekSecenek[soru.id] || [{ id: V.yeniId(), metin: "" }];
      delete taslak.yedekSecenek[soru.id];
    }
    soru.tur = yeniTur;
    degisti();
    yenidenCiz({ soruId: soru.id, alan: "tur", kaydir: false });
  }

  function secenekEkle(soru, yer) {
    if (soru.secenekler.length >= SINIR.secenekSayisi) { V.bildir("En çok " + SINIR.secenekSayisi + " seçenek eklenebilir."); return; }
    var o = { id: V.yeniId(), metin: "" };
    soru.secenekler.splice(yer, 0, o);
    degisti();
    yenidenCiz({ soruId: soru.id, alan: "secenek", secenekId: o.id, kaydir: false });
  }

  function secenekKaldir(soru, id, oncekineGec) {
    var i = soru.secenekler.findIndex(function (o) { return o.id === id; });
    if (i < 0 || soru.secenekler.length <= 1) return;
    var silinen = soru.secenekler.splice(i, 1)[0];
    degisti();
    var komsu = soru.secenekler[oncekineGec ? Math.max(0, i - 1) : Math.min(i, soru.secenekler.length - 1)];
    yenidenCiz({ soruId: soru.id, alan: "secenek", secenekId: komsu.id, kaydir: false });
    if (silinen.metin.trim()) {
      var formId = taslak.form.id;
      V.bildir("Seçenek kaldırıldı", {
        geriAl: function () {
          if (!taslak || taslak.form.id !== formId) return;
          var s = taslak.form.sorular.find(function (x) { return x.id === soru.id; });
          if (!s || !secimliMi(s.tur) || s.secenekler.some(function (x) { return x.id === silinen.id; })) return;
          s.secenekler.splice(Math.min(i, s.secenekler.length), 0, silinen);
          degisti();
          yenidenCiz({ soruId: s.id, alan: "secenek", secenekId: silinen.id });
        }
      });
    }
  }

  function soruCogalt(id) {
    var f = taslak.form;
    if (f.sorular.length >= SINIR.soruSayisi) { V.bildir("Bir formda en çok " + SINIR.soruSayisi + " soru olabilir."); return; }
    var i = f.sorular.findIndex(function (s) { return s.id === id; });
    if (i < 0) return;
    var k = V.kopya(f.sorular[i]);
    k.id = V.yeniId();
    k.secenekler.forEach(function (o) { o.id = V.yeniId(); });
    f.sorular.splice(i + 1, 0, k);
    degisti();
    yenidenCiz({ soruId: k.id });
  }

  function soruSil(id) {
    var f = taslak.form;
    var i = f.sorular.findIndex(function (s) { return s.id === id; });
    if (i < 0) return;
    var silinen = f.sorular.splice(i, 1)[0];
    degisti();
    var komsu = f.sorular[i] || f.sorular[i - 1];
    if (!f.sorular.length) { var kap = d.ana.querySelector(".sorular-kap"); soruListesiCiz(kap); odakla({ alan: "ekle", tur: silinen.tur }); }
    else yenidenCiz({ soruId: komsu.id, alan: "tutamak" });
    var formId = f.id;
    V.bildir("Soru silindi", {
      geriAl: async function () {
        var hedef = taslak && taslak.form.id === formId ? taslak.form : null;
        if (hedef) {
          if (hedef.sorular.some(function (s) { return s.id === silinen.id; })) return;
          hedef.sorular.splice(Math.min(i, hedef.sorular.length), 0, silinen);
          degisti();
          if (durum.sekme === "sorular") { var b = d.ana.querySelector(".bos-sorular"); if (b) b.remove(); yenidenCiz({ soruId: silinen.id }); } else ciz();
          return;
        }
        var kayitli = formlar.al(formId);
        if (!kayitli || kayitli.sorular.some(function (s) { return s.id === silinen.id; })) return;
        kayitli.sorular.splice(Math.min(i, kayitli.sorular.length), 0, silinen);
        await V.dene(function () { return formlar.kaydet(kayitli); }, "Soru geri getirilemedi.");
        ciz();
      }
    });
  }

  /* =========================================================
     8. Doldurma (gerçek ve önizleme)
     ========================================================= */
  function doldurmaEkrani(ana) {
    var f = formlar.al(durum.formId);
    document.title = formAdi(f) + " · Doldur · Void's Forms";
    var kap = el("div", { sinif: "doldur-sayfa" });
    kap.style.setProperty("--form-renk", "var(--nokta-" + f.renk + ")");
    kap.appendChild(el("div", { sinif: "doldur-ust" },
      el("button", { sinif: "dugme dugme-hayalet dugme-kucuk geri-dugme", type: "button", on: { click: function () { git("#/"); } } }, V.simge("sol", 18), "Formlar"),
      el("span", { sinif: "bosluk" }),
      el("button", { sinif: "dugme dugme-kucuk dugme-hayalet", type: "button", on: { click: function () { git("#/form/" + f.id + "/cevaplar"); } } }, V.simge("grafik", 18), "Sonuçlar"),
      el("button", { sinif: "dugme dugme-kucuk dugme-hayalet", type: "button", on: { click: function () { git("#/form/" + f.id + "/sorular"); } } }, V.simge("kalem", 18), "Düzenle")));
    kap.appendChild(P.serit(f, "Burada formu siz dolduruyorsunuz. Başkaları doldursun diye linkini gönderin.", function () { paylasPenceresi(f); }));
    kap.appendChild(doldurmaFormu(f, { onizleme: false }));
    ana.appendChild(kap);
  }

  /* Linkle açılan form (başkasının) */
  function acikYukle(kod) {
    var a = acik = { kod: kod };
    P.acikOku(kod).then(function (v) {
      a.kayit = v.tur === "form" ? formTemizle(v.veri) : null;
      a.paylasan = V.metinAl(v.paylasan, 60);
      if (!a.kayit) a.hata = { kod: "yok", message: "Bu link bir form linki değil." };
    }, function (h) { a.hata = h; }).then(function () { if (acik === a && durum.ekran === "acik") ciz(); });
  }
  function acikCiz(ana) {
    P.acikEkran(ana, {
      durum: acik, ad: "Void's Forms", kendin: "Kendi formunu yap",
      yenidenDene: function () { acikYukle(acik.kod); ciz(); },
      ciz: function (ana, f, paylasan) {
        document.title = formAdi(f) + " · Void's Forms";
        ana.appendChild(el("div", { sinif: "doldur-sayfa" }, doldurmaFormu(f, { onizleme: false, kod: acik.kod }),
          f.acik ? el("p", { sinif: "acik-alt", metin: "Cevaplarınız " + paylasan + " adlı kişiye gider, kim olduğunuz kaydedilmez. Şifre gibi gizli bilgiler yazmayın." }) : null));
      }
    });
  }

  /* Bir formun doldurma görünümü. s.onizleme: cevaplar kaydedilmez. s.kod: linkle açılmış, cevap sunucuya gider */
  function doldurmaFormu(f, s) {
    var kok = el("div", { sinif: "doldur" });
    kok.style.setProperty("--form-renk", "var(--nokta-" + f.renk + ")");
    var zorunluVar = f.sorular.some(function (x) { return x.zorunlu; });
    kok.appendChild(el("header", { sinif: "doldur-kapak" },
      el("h1", { metin: formAdi(f) }),
      f.aciklama.trim() ? el("p", { sinif: "doldur-aciklama", metin: f.aciklama }) : null,
      zorunluVar ? el("p", { sinif: "zorunlu-not" }, el("span", { sinif: "yildiz-isaret", metin: "*", ozn: { "aria-hidden": "true" } }), " işaretli sorular zorunludur.") : null));

    if (!f.acik && !s.onizleme) {
      kok.appendChild(V.bosEkran("arsiv", "Bu form cevap kabul etmiyor", "Form sahibi cevap almayı durdurmuş."));
      return kok;
    }
    if (!f.sorular.length) {
      kok.appendChild(V.bosEkran("form", "Bu formda henüz soru yok", s.onizleme ? "Sorular sekmesinden soru ekleyin." : "Form düzenlenince burada sorular görünür."));
      return kok;
    }

    var form = el("form", { sinif: "doldur-form", noValidate: true, ozn: { "aria-label": formAdi(f) } });
    var alanlar = [];
    f.sorular.forEach(function (soru, i) { var a = soruAlani(soru, i); alanlar.push(a); form.appendChild(a.eleman); });
    var genelHata = el("div", { sinif: "alan-hata genel-hata", ozn: { role: "alert" } });
    var gonder = el("button", { sinif: "dugme dugme-ana", type: "submit", title: "Gönder (Ctrl+Enter)" }, V.simge("gonder", 18), s.onizleme ? "Gönder (önizleme)" : "Gönder");
    var temizle = el("button", { sinif: "dugme dugme-hayalet", type: "button", metin: "Formu temizle" });
    form.appendChild(el("div", { sinif: "doldur-alt" }, genelHata, el("div", { sinif: "doldur-dugmeler" }, gonder, temizle)));

    temizle.addEventListener("click", function () {
      if (!alanlar.some(function (a) { return cevapVarMi(a.deger()); })) return;
      var yedek = alanlar.map(function (a) { return a.deger(); });
      alanlar.forEach(function (a) { a.ayarla(a.tur === "kisa" || a.tur === "uzun" ? "" : []); a.hata(""); });
      genelHata.textContent = "";
      V.bildir("Form temizlendi", { geriAl: function () { if (form.isConnected) alanlar.forEach(function (a, i) { a.ayarla(yedek[i]); }); } });
    });

    form.addEventListener("keydown", function (o) {
      if ((o.ctrlKey || o.metaKey) && o.key === "Enter") { o.preventDefault(); gonderIslem(); return; }
      /* Kısa yazı kutusunda Enter formu göndermesin, sonraki soruya geçsin */
      if (o.key === "Enter" && o.target.tagName === "INPUT" && o.target.type === "text") {
        o.preventDefault();
        var hepsi = Array.prototype.slice.call(form.querySelectorAll("input, textarea, button[type=submit]"));
        var sonraki = hepsi[hepsi.indexOf(o.target) + 1];
        if (sonraki) sonraki.focus();
      }
    });
    form.addEventListener("submit", function (o) { o.preventDefault(); gonderIslem(); });

    var gonderiliyor = false;
    async function gonderIslem() {
      if (gonderiliyor) return;
      genelHata.textContent = "";
      var ilkHata = null;
      var cevaplar = {};
      alanlar.forEach(function (a) {
        var h = a.denetle();
        a.hata(h || "");
        if (h && !ilkHata) ilkHata = a;
        var dg = a.deger();
        if (!h && cevapVarMi(dg)) cevaplar[a.soru.id] = typeof dg === "string" ? dg.trim() : dg;
      });
      if (ilkHata) { ilkHata.odak(); genelHata.textContent = "Gönderilmedi: işaretli soruları düzeltin."; return; }
      if (!Object.keys(cevaplar).length) { genelHata.textContent = "Göndermeden önce en az bir soruyu cevaplayın."; alanlar[0].odak(); return; }
      if (s.onizleme) { tesekkurGoster(kok, f, s, null); return; }
      var guncel = s.kod ? f : formlar.al(f.id);
      if (!guncel || !guncel.acik) { genelHata.textContent = "Bu form artık cevap kabul etmiyor."; return; }
      gonderiliyor = true; gonder.disabled = true;
      var sonuc = await V.dene(function () { return s.kod ? P.acikCevapla(s.kod, cevaplar) : P.cevapGonder(f.id, cevaplar); }, "Cevap kaydedilemedi. Yazdıklarınız bu sayfada duruyor.");
      gonderiliyor = false; gonder.disabled = false;
      if (!sonuc) return;
      if (s.kod) { if (kok.isConnected) tesekkurGoster(kok, f, s, null); return; }
      await sayilariYenile();
      yanMenuCiz();
      tesekkurGoster(kok, f, s, sonuc);
    }
    kok.appendChild(form);
    return kok;
  }

  function tesekkurGoster(kok, f, s, sonuc) {
    var kapak = kok.querySelector(".doldur-kapak");
    V.temizle(kok).appendChild(kapak);
    var kutu = el("div", { sinif: "tesekkur", ozn: { role: "status" } },
      el("div", { sinif: "tesekkur-simge" }, V.simge("daireOnay", 44)),
      el("h2", { metin: s.onizleme ? "Önizleme: cevap kaydedilmedi" : s.kod ? "Cevabınız gönderildi" : "Cevabınız kaydedildi" }),
      el("p", { metin: f.tesekkur.trim() || VARSAYILAN_TESEKKUR }));
    var dugmeler = el("div", { sinif: "doldur-dugmeler" });
    dugmeler.appendChild(el("button", { sinif: "dugme dugme-ana", type: "button", metin: s.onizleme ? "Önizlemeye dön" : "Başka bir cevap gönder", on: { click: function () { ciz(); } } }));
    if (sonuc) dugmeler.appendChild(el("button", { sinif: "dugme dugme-hayalet", type: "button", on: { click: function () { git("#/form/" + f.id + "/cevaplar"); } } }, V.simge("grafik", 18), "Sonuçları gör"));
    kutu.appendChild(dugmeler);
    kok.appendChild(kutu);
    var ilk = dugmeler.querySelector("button");
    if (ilk) ilk.focus();
  }

  /* Tek bir sorunun doldurma alanı */
  function soruAlani(soru, i) {
    var id = "s-" + soru.id;
    var hataId = id + "-hata";
    var hata = el("div", { sinif: "alan-hata", id: hataId, ozn: { role: "alert" } });
    var ad = soruAdi(soru, i);
    var baslikParca = [el("span", { sinif: "doldur-no", metin: (i + 1) + ". " }), ad,
      soru.zorunlu ? el("span", { sinif: "yildiz-isaret", metin: " *", title: "Zorunlu" }) : null,
      soru.zorunlu ? el("span", { sinif: "gizli-metin", metin: " (zorunlu)" }) : null];
    var aciklama = soru.aciklama.trim() ? el("p", { sinif: "doldur-soru-aciklama", id: id + "-ack", metin: soru.aciklama }) : null;
    var tanimlar = [aciklama ? id + "-ack" : null, hataId].filter(Boolean).join(" ");
    var a = { soru: soru, tur: soru.tur };

    if (soru.tur === "kisa" || soru.tur === "uzun") {
      var uzun = soru.tur === "uzun";
      var sinir = uzun ? SINIR.uzunCevap : SINIR.kisaCevap;
      var girdi = uzun
        ? el("textarea", { sinif: "alan", id: id, rows: 3, maxLength: sinir, ozn: { "aria-describedby": tanimlar, "aria-required": soru.zorunlu ? "true" : null } })
        : el("input", { sinif: "alan", id: id, type: "text", maxLength: sinir, autocomplete: "off", ozn: { "aria-describedby": tanimlar, "aria-required": soru.zorunlu ? "true" : null } });
      var sayac = el("span", { sinif: "sayac", ozn: { "aria-hidden": "true" } });
      function sayacYenile() { var n = girdi.value.length; sayac.textContent = n > sinir * 0.8 ? sayiYaz(n) + " / " + sayiYaz(sinir) : ""; }
      girdi.addEventListener("input", function () { if (uzun) otomatikBoy(girdi); sayacYenile(); if (girdi.getAttribute("aria-invalid")) a.hata(""); });
      a.deger = function () { return girdi.value; };
      a.ayarla = function (v) { girdi.value = typeof v === "string" ? v : ""; if (uzun) otomatikBoy(girdi); sayacYenile(); };
      a.odak = function () { girdi.focus(); };
      a.denetle = function () {
        if (soru.zorunlu && !girdi.value.trim()) return "Bu soru zorunlu.";
        if (girdi.value.length > sinir) return "En çok " + sayiYaz(sinir) + " harf yazabilirsiniz.";
        return null;
      };
      a.hata = function (m) { hata.textContent = m; if (m) girdi.setAttribute("aria-invalid", "true"); else girdi.removeAttribute("aria-invalid"); kart.classList.toggle("hatali", !!m); };
      var kart = el("div", { sinif: "doldur-soru" },
        el("label", { sinif: "doldur-soru-baslik", htmlFor: id }, baslikParca), aciklama, girdi,
        el("div", { sinif: "doldur-soru-alt" }, hata, sayac));
      a.eleman = kart;
      return a;
    }

    /* Seçimli sorular */
    var cok = soru.tur === "cok";
    var secenekler = soru.secenekler.map(function (o, k) { return { o: o, ad: o.metin.trim(), k: k }; }).filter(function (x) { return x.ad; });
    var grup = el("div", { sinif: "doldur-secenekler", ozn: { role: cok ? "group" : "radiogroup", "aria-labelledby": id + "-bas", "aria-describedby": tanimlar, "aria-required": !cok && soru.zorunlu ? "true" : null } });
    var kutular = secenekler.map(function (x) {
      var k = el("input", { sinif: "kutucuk" + (cok ? "" : " yuvarlak"), type: cok ? "checkbox" : "radio", name: id, value: x.o.id });
      k.addEventListener("change", function () { a.hata(""); temizleDugme.hidden = cok || !kutular.some(function (z) { return z.checked; }); });
      grup.appendChild(el("label", { sinif: "doldur-secenek" }, k, el("span", { metin: x.ad })));
      return k;
    });
    var temizleDugme = el("button", { sinif: "dugme dugme-hayalet dugme-kucuk secim-temizle", type: "button", metin: "Seçimi kaldır", hidden: true, on: { click: function () { kutular.forEach(function (z) { z.checked = false; }); temizleDugme.hidden = true; if (kutular[0]) kutular[0].focus(); } } });
    if (!secenekler.length) grup.appendChild(el("p", { sinif: "kucuk-yazi", metin: "Bu soruda henüz seçenek yok." }));
    a.deger = function () { return kutular.filter(function (z) { return z.checked; }).map(function (z) { return z.value; }); };
    a.ayarla = function (v) { var liste = Array.isArray(v) ? v : []; kutular.forEach(function (z) { z.checked = liste.indexOf(z.value) >= 0; }); temizleDugme.hidden = cok || !liste.length; };
    a.odak = function () { var s2 = kutular.find(function (z) { return z.checked; }) || kutular[0]; if (s2) s2.focus(); };
    a.denetle = function () { return soru.zorunlu && secenekler.length && !a.deger().length ? (cok ? "En az bir seçenek işaretleyin." : "Bir seçenek işaretleyin.") : null; };
    a.hata = function (m) { hata.textContent = m; grup.classList.toggle("hatali", !!m); kart2.classList.toggle("hatali", !!m); if (m) grup.setAttribute("aria-invalid", "true"); else grup.removeAttribute("aria-invalid"); };
    var kart2 = el("div", { sinif: "doldur-soru" },
      el("div", { sinif: "doldur-soru-baslik", id: id + "-bas" }, baslikParca),
      aciklama,
      cok ? el("p", { sinif: "doldur-ipucu", metin: "Birden çok seçebilirsiniz." }) : null,
      grup,
      el("div", { sinif: "doldur-soru-alt" }, hata, cok ? null : temizleDugme));
    a.eleman = kart2;
    return a;
  }

  /* =========================================================
     9. Sonuç ekranı
     ========================================================= */
  var sonucYukleme = 0;
  function sonuclarCiz(kap, f, bastan) {
    var no = ++sonucYukleme;
    kap.appendChild(el("p", { sinif: "yukleme-yazi", metin: P.paylasiliMi(f.id) ? "Cevaplar yükleniyor… Sunucu uykudaysa bir dakika sürebilir." : "Cevaplar yükleniyor…" }));
    P.cevaplariGetir(f.id, bastan).then(function (cevaplar) {
      if (no !== sonucYukleme || !kap.isConnected) return;
      V.temizle(kap);
      sonucGovdesi(kap, f, cevaplar);
    }, function (h) {
      if (!kap.isConnected) return;
      V.temizle(kap).appendChild(V.bosEkran("uyari", "Cevaplar okunamadı", "Sayfayı yenilemeyi deneyin."));
      if (window.console) console.error(h);
    });
  }

  function sonucGovdesi(kap, f, cevaplar) {
    var n = cevaplar.length;
    if (!cevaplar.eksik && cevapSayisi(f.id) !== n) { cevapSayilari.set(f.id, n); var sy = d.ana.querySelector("#sekme-cevaplar .sekme-sayi"); if (sy) sy.textContent = sayiYaz(n); }
    var acikKutu = el("input", { sinif: "kutucuk", type: "checkbox", checked: f.acik });
    acikKutu.addEventListener("change", function () { f.acik = acikKutu.checked; degisti(); yanMenuCiz(); V.bildir(f.acik ? "Form yeniden cevap kabul ediyor" : "Form cevap almayı durdurdu"); });
    var arac = el("div", { sinif: "sonuc-arac" },
      el("label", { sinif: "onay-satiri" }, acikKutu, "Cevap kabul ediliyor"));
    if (P.paylasiliMi(f.id)) arac.appendChild(el("button", { sinif: "dugme dugme-kucuk", type: "button", on: { click: function () { sonuclarCiz(V.temizle(kap), f, true); } } }, V.simge("geriYukle", 18), "Yenile"));
    if (n) {
      arac.appendChild(el("button", { sinif: "dugme dugme-kucuk", type: "button", on: { click: function () { csvIndir(f, cevaplar); } } }, V.simge("indir", 18), "Tablo indir (CSV)"));
      arac.appendChild(el("button", { sinif: "dugme dugme-kucuk dugme-tehlike", type: "button", on: { click: function () { hepsiniSil(f, cevaplar); } } }, V.simge("cop", 18), "Cevapları sil"));
    }
    kap.appendChild(el("div", { sinif: "sonuc-ust" }, el("h2", { metin: n ? sayiYaz(n) + " cevap" : "Henüz cevap yok" }), arac));
    if (cevaplar.eksik) kap.appendChild(el("div", { sinif: "serit uyari", ozn: { role: "alert" } }, V.simge("uyari", 20), el("span", { metin: "Linkten gelen cevaplar şu an okunamadı. " + cevaplar.eksik })));
    kap.appendChild(P.serit(f, "Başkaları doldursun diye formun linkini gönderin, cevapları burada toplanır.", function () { paylasPenceresi(f); }));

    if (!n) {
      kap.appendChild(V.bosEkran("grafik", "Cevaplar burada görünecek", "Formu doldurun; her cevap burada özetlenir ve tek tek görünür.", ["Formu doldur", doldurmayaGec]));
      return;
    }
    var gorunumler = [["ozet", "Özet"], ["tek", "Tek tek"]];
    var sek = el("div", { sinif: "sekmeler sonuc-sekmeler", ozn: { role: "group", "aria-label": "Cevap görünümü" } });
    gorunumler.forEach(function (g) {
      sek.appendChild(el("button", { sinif: "dugme", type: "button", metin: g[1], ozn: { "aria-pressed": durum.sonucGorunum === g[0] ? "true" : "false" }, on: { click: function () { durum.sonucGorunum = g[0]; V.temizle(kap); sonucGovdesi(kap, f, cevaplar); var b = kap.querySelector('.sonuc-sekmeler [aria-pressed="true"]'); if (b) b.focus(); } } }));
    });
    kap.appendChild(sek);
    if (durum.sonucGorunum === "tek") tekTekCiz(kap, f, cevaplar);
    else ozetCiz(kap, f, cevaplar);
  }

  function ozetCiz(kap, f, cevaplar) {
    if (!f.sorular.length) { kap.appendChild(el("p", { sinif: "kucuk-yazi", metin: "Formda soru yok; cevapları “Tek tek” görünümünde görebilirsiniz." })); return; }
    f.sorular.forEach(function (soru, i) {
      var verilen = cevaplar.map(function (c) { return c.cevaplar[soru.id]; }).filter(cevapVarMi);
      var kart = el("section", { sinif: "ozet-karti", ozn: { "aria-label": soruAdi(soru, i) } },
        el("h3", { metin: (i + 1) + ". " + soruAdi(soru, i) }),
        el("p", { sinif: "ozet-sayi", metin: sayiYaz(verilen.length) + " cevap" + (verilen.length < cevaplar.length ? " · " + sayiYaz(cevaplar.length - verilen.length) + " kişi boş bıraktı" : "") }));
      if (secimliMi(soru.tur)) {
        var sayac = new Map();
        var bilinmeyen = 0;
        verilen.forEach(function (v) {
          (Array.isArray(v) ? v : []).forEach(function (id) {
            if (soru.secenekler.some(function (o) { return o.id === id; })) sayac.set(id, (sayac.get(id) || 0) + 1);
            else bilinmeyen++;
          });
        });
        var yazili = verilen.filter(function (v) { return typeof v === "string"; });
        var en = Math.max.apply(null, [1].concat(Array.from(sayac.values())));
        var ul = el("ul", { sinif: "cubuklar" });
        soru.secenekler.forEach(function (o, k) {
          var c = sayac.get(o.id) || 0;
          var yuzde = verilen.length ? Math.round(c * 100 / verilen.length) : 0;
          var cubuk = el("div", { sinif: "cubuk", ozn: { "aria-hidden": "true" } }, el("div", { sinif: "cubuk-dolu" + (c === en && c > 0 ? " en" : "") }));
          cubuk.firstChild.style.width = (verilen.length ? c * 100 / verilen.length : 0) + "%";
          ul.appendChild(el("li", null,
            el("div", { sinif: "cubuk-satir" }, el("span", { sinif: "cubuk-ad", metin: secenekAdi(o, k) }), el("span", { sinif: "cubuk-sayi", metin: sayiYaz(c) + " · %" + yuzde })),
            cubuk));
        });
        kart.appendChild(ul);
        if (soru.tur === "cok" && verilen.length) kart.appendChild(el("p", { sinif: "kucuk-yazi", metin: "Çok seçimli: yüzdeler, bu soruyu cevaplayan kişi sayısına göredir." }));
        if (bilinmeyen) kart.appendChild(el("p", { sinif: "kucuk-yazi", metin: "Sonradan silinmiş seçenekler: " + sayiYaz(bilinmeyen) + " seçim" }));
        if (yazili.length) kart.appendChild(metinCevaplari(yazili.slice().reverse(), "Soru türü değişmeden önceki yazılı cevaplar"));
      } else {
        var metinler = verilen.map(function (v) { return cevapMetni(soru, v); }).reverse();
        if (metinler.length) kart.appendChild(metinCevaplari(metinler));
        else kart.appendChild(el("p", { sinif: "kucuk-yazi", metin: "Bu soru henüz cevaplanmadı." }));
      }
      kap.appendChild(kart);
    });
  }

  /* Yazılı cevaplar: en yeni önce, 10'ar tane gösterilir */
  function metinCevaplari(metinler, baslik) {
    var kap = el("div", { sinif: "metin-cevap-kap" });
    if (baslik) kap.appendChild(el("p", { sinif: "kucuk-yazi", metin: baslik }));
    var ul = el("ul", { sinif: "metin-cevaplar" });
    kap.appendChild(ul);
    var gosterilen = 0;
    var daha = el("button", { sinif: "dugme dugme-hayalet dugme-kucuk", type: "button" });
    function ekle() {
      var son = Math.min(metinler.length, gosterilen + 10);
      for (var i = gosterilen; i < son; i++) ul.appendChild(el("li", { metin: V.kisalt(metinler[i], 1200) }));
      gosterilen = son;
      var kalan = metinler.length - gosterilen;
      daha.hidden = kalan <= 0;
      daha.textContent = kalan > 0 ? "Daha fazla göster (" + sayiYaz(kalan) + ")" : "";
    }
    daha.addEventListener("click", function () { var ilk = gosterilen; ekle(); var e = ul.children[ilk]; if (e) { e.tabIndex = -1; e.focus(); } });
    ekle();
    kap.appendChild(daha);
    return kap;
  }

  function tekTekCiz(kap, f, cevaplar) {
    var n = cevaplar.length;
    if (durum.cevapSira >= n) durum.cevapSira = n - 1;
    if (durum.cevapSira < 0) durum.cevapSira = 0;
    var c = cevaplar[durum.cevapSira];
    function gec(yon) {
      var j = durum.cevapSira + yon;
      if (j < 0 || j >= n) return;
      durum.cevapSira = j;
      V.temizle(kap); sonucGovdesi(kap, f, cevaplar);
      var b = kap.querySelector(yon < 0 ? ".onceki-cevap" : ".sonraki-cevap");
      if (b && !b.disabled) b.focus(); else { var g = kap.querySelector(".cevap-gezgin"); if (g) g.focus(); }
    }
    var onceki = V.simgeDugme("sol", "Önceki cevap (←)", function () { gec(-1); }, { sinif: "dugme dugme-simge onceki-cevap", disabled: durum.cevapSira === 0 });
    var sonraki = V.simgeDugme("sag", "Sonraki cevap (→)", function () { gec(1); }, { sinif: "dugme dugme-simge sonraki-cevap", disabled: durum.cevapSira === n - 1 });
    var gezgin = el("div", { sinif: "cevap-gezgin", tabIndex: -1, ozn: { role: "group", "aria-label": "Cevaplar arasında gezin" } },
      onceki, el("span", { sinif: "cevap-sira", ozn: { "aria-live": "polite" }, metin: sayiYaz(durum.cevapSira + 1) + " / " + sayiYaz(n) }), sonraki,
      el("span", { sinif: "bosluk" }),
      el("button", { sinif: "dugme dugme-kucuk dugme-tehlike", type: "button", on: { click: function () { cevapSil(f, cevaplar, c); } } }, V.simge("cop", 18), "Bu cevabı sil"));
    gezgin.addEventListener("keydown", function (o) {
      if (o.key === "ArrowLeft") { o.preventDefault(); gec(-1); } else if (o.key === "ArrowRight") { o.preventDefault(); gec(1); }
    });
    kap.appendChild(gezgin);
    var kart = el("article", { sinif: "tek-cevap" }, el("p", { sinif: "kucuk-yazi", metin: "Gönderildi: " + tarihSaat(c.olusturma) }));
    var dl = el("dl", { sinif: "cevap-listesi" });
    f.sorular.forEach(function (soru, i) {
      var v = c.cevaplar[soru.id];
      dl.appendChild(el("dt", { metin: (i + 1) + ". " + soruAdi(soru, i) }));
      dl.appendChild(cevapVarMi(v) ? el("dd", { metin: cevapMetni(soru, v) }) : el("dd", { sinif: "cevap-yok", metin: "Cevap yok" }));
    });
    var fazla = Object.keys(c.cevaplar).filter(function (id) { return !f.sorular.some(function (s) { return s.id === id; }) && cevapVarMi(c.cevaplar[id]); });
    if (fazla.length) {
      dl.appendChild(el("dt", { metin: "Formdan silinmiş sorular" }));
      fazla.forEach(function (id) { dl.appendChild(el("dd", { metin: cevapMetni(null, c.cevaplar[id]) })); });
    }
    kart.appendChild(dl);
    kap.appendChild(kart);
  }

  async function cevapSil(f, cevaplar, c) {
    if ((await V.dene(function () { return P.cevaplariSil(f.id, [c]).then(function () { return true; }); }, "Cevap silinemedi.")) === undefined) return;
    await sayilariYenile();
    ciz();
    V.bildir("Cevap silindi", { geriAl: async function () { await P.cevaplariGeriYaz(f.id, [c]); await sayilariYenile(); ciz(); } });
  }

  async function hepsiniSil(f, cevaplar) {
    var evet = await V.onayla({ baslik: "Bütün cevaplar silinsin mi?", mesaj: sayiYaz(cevaplar.length) + " cevap silinecek. Form ve soruları kalır. Hemen ardından “Geri al” diyebilirsiniz.", evet: "Cevapları sil", tehlikeli: true });
    if (!evet) return;
    var yedek = cevaplar.slice();
    var tamam = await V.dene(async function () { await P.cevaplariSil(f.id, yedek); return true; }, "Cevaplar silinemedi.");
    await sayilariYenile();
    ciz();
    if (tamam) V.bildir(sayiYaz(yedek.length) + " cevap silindi", { geriAl: async function () { await P.cevaplariGeriYaz(f.id, yedek); await sayilariYenile(); ciz(); } });
  }

  /* CSV: Excel'de Türkçe harfler doğru görünsün diye BOM ve ; ayırıcı.
     = + - @ ile başlayan hücreler formül sanılmasın diye başına ' eklenir. */
  function csvHucre(s) {
    var t = String(s === undefined || s === null ? "" : s);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  function csvOlustur(f, cevaplar) {
    var satirlar = [["Gönderme zamanı"].concat(f.sorular.map(soruAdi)).map(csvHucre).join(";")];
    cevaplar.forEach(function (c) {
      satirlar.push([tarihSaat(c.olusturma)].concat(f.sorular.map(function (s) { return cevapMetni(s, c.cevaplar[s.id]); })).map(csvHucre).join(";"));
    });
    return "\ufeff" + satirlar.join("\r\n") + "\r\n";
  }
  function csvIndir(f, cevaplar) {
    var ad = V.normalle(formAdi(f)).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "form";
    V.dosyaIndir(csvOlustur(f, cevaplar), "voids-forms-" + ad + "-cevaplar.csv", "text/csv");
    V.bildir("Tablo indirildi (" + sayiYaz(cevaplar.length) + " cevap)");
  }

  /* =========================================================
     10. Kısayollar ve başlangıç
     ========================================================= */
  function yeniKisayol() {
    if (durum.ekran === "duzenle" && durum.sekme === "sorular") {
      var son = taslak.form.sorular[taslak.form.sorular.length - 1];
      soruEkle(son ? son.tur : "tek");
    } else if (durum.ekran === "liste") yeniForm();
  }

  var KISAYOLLAR = [
    { tus: "n", aciklama: "Yeni form (düzenlerken: yeni soru)", calis: yeniKisayol },
    { tus: "/", aciklama: "Formlarda ara", gosterim: "/ / Ctrl+K", calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "k", ctrl: true, calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "s", ctrl: true, aciklama: "Kaydet", calis: async function () {
      if (durum.ekran === "duzenle" && taslak) { await zamanla.hemen(); if (!taslak.kaydedildi) V.bildir("Boş form kaydedilmez. Bir başlık ya da soru yazın."); }
      else V.bildir("Formlar kendiliğinden kaydedilir.");
    } },
    { tus: "1", aciklama: "Düzenlerken: Sorular", calis: function () { if (durum.ekran === "duzenle") sekmeyeGit("sorular", true); } },
    { tus: "2", aciklama: "Düzenlerken: Önizleme", calis: function () { if (durum.ekran === "duzenle") sekmeyeGit("onizleme", true); } },
    { tus: "3", aciklama: "Düzenlerken: Cevaplar", calis: function () { if (durum.ekran === "duzenle") sekmeyeGit("cevaplar", true); } },
    { tus: "z", ctrl: true, yazidaDegil: true, aciklama: "Son işlemi geri al", calis: function () { if (!V.sonGeriAl()) V.bildir("Geri alınacak işlem yok."); } },
    { tus: "t", aciklama: "Koyu / açık tema", calis: function () { V.tema.degistir(); } },
    { tus: "?", aciklama: "Bu listeyi göster", gosterim: "?", calis: function () { V.kisayolPenceresi(KISAYOLLAR); } },
    { tus: "enter", yalnizGoster: true, aciklama: "Doldururken Ctrl+Enter: gönder", gosterim: "Ctrl+Enter", calis: function () {} },
    { tus: "oklar", yalnizGoster: true, aciklama: "Soru ya da seçenek tutamağındayken taşı", gosterim: "↑ / ↓", calis: function () {} },
    { tus: "oklar2", yalnizGoster: true, aciklama: "Tek tek cevaplarda önceki / sonraki", gosterim: "← / →", calis: function () {} },
    { tus: "delete", yalnizGoster: true, aciklama: "Listede seçili formu sil", gosterim: "Delete", calis: function () {} }
  ];

  async function hepsiniYukle() { await formlar.yukle(); await ayar.yukle(); await sayilariYenile(); }

  async function basla() {
    d = V.kabukBaglan({
      hesap: "Formların",
      kisayollar: KISAYOLLAR,
      yeni: yeniKisayol,
      aramada: function (m) {
        durum.arama = m;
        if (m && durum.ekran !== "liste") { git("#/"); return; }
        if (durum.ekran === "liste") ciz();
      },
      aramaEnter: function () { var ilk = d.ana.querySelector(".form-ac"); if (ilk) ilk.focus(); }
    });
    await V.tema.baslat();
    try { await hepsiniYukle(); } catch (h) { V.acilisHatasi(d.ana, "Formlar", h); return; }
    window.addEventListener("hashchange", function () {
      var odak = sekmeOdakBekliyor; sekmeOdakBekliyor = false;
      goster().then(function () { if (odak) { var sb = document.getElementById("sekme-" + durum.sekme); if (sb) sb.focus(); } });
    });
    /* Sayfa kapanırken bekleyen kaydı hemen yaz */
    window.addEventListener("pagehide", function () { if (zamanla.bekliyorMu()) zamanla.hemen(); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden" && zamanla.bekliyorMu()) zamanla.hemen(); });
    await P.bagla({
      harf: "f", al: function (id) { return formlar.al(id); }, uygunMu: function () { return true; }, paket: function (f) { return f; },
      degisince: async function () {
        await sayilariYenile();
        var a = document.activeElement, kart = a.matches(".form-ac") && a.closest(".form-karti"); /* odaktaki form yeniden çizince de odakta kalsın */
        var mesgul = document.querySelector(".acilir, dialog[open]") || (durum.ekran === "liste" && !kart && a !== d.ana && d.ana.contains(a));
        if (!mesgul && (durum.ekran === "liste" || durum.ekran === "doldur" && !d.ana.querySelector(".tesekkur") || (durum.ekran === "duzenle" && durum.sekme === "cevaplar"))) ciz({ odakId: kart ? kart.dataset.id : null });
      },
      metin: {
        acik: "Bu form linkle açık: linki olan herkes doldurabilir.",
        sor: "Linki olan herkes formu girişsiz açıp doldurabilir. Gelen cevapları yalnız siz görürsünüz. Formu değiştirirseniz linkteki de değişir.",
        hazir: "Bu linki istediğiniz kişiye gönderin. Cevaplar formun Cevaplar sekmesinde toplanır.",
        kapat: "Link açılmaz olur ve linkten gelen cevaplar listeden kalkar, 7 gün sonra silinir. Cevapları tutmak istiyorsanız linki kapatmayın, Cevaplar sekmesinde “Cevap kabul ediliyor” işaretini kaldırın."
      }
    });
    await goster();
    V.disariyiDinle({
      yukle: hepsiniYukle, ciz: function () { if (durum.ekran !== "doldur" && durum.ekran !== "acik") return goster(); }, yanCiz: function () { if (durum.ekran === "duzenle" && durum.sekme === "cevaplar") ciz(); else yanMenuCiz(); },
      taslak: function () { return taslak && { kayit: taslak.form, koleksiyon: formlar, yeni: !taslak.kaydedildi }; },
      birak: function () { taslak = null; },
      bekliyor: function () { return zamanla.bekliyorMu(); }
    });
    document.documentElement.dataset.hazir = "1";
  }

  window.VoidForms = {
    formlar: formlar, ayar: ayar, durum: durum, ciz: ciz, goster: goster, yedekDogrula: yedekDogrula,
    taslak: function () { return taslak; }, bekleyenKayit: function () { return zamanla.hemen(); },
    csvOlustur: csvOlustur, formTemizle: formTemizle
  };
  basla();
})();
