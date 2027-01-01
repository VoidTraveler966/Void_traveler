/* =========================================================
   Void's Tasks — uygulama.js
   Listeler, alt görevler, bitiş tarihi, sürükleyip sıralama,
   tamamlananlar, arama, yedek.

   Kayıt anahtarları (hepsi depo.js üzerinden):
     gorevler:liste:<id>   her liste ayrı kayıt
     gorevler:gorev:<id>   her görev (ve alt görev) ayrı kayıt
     gorevler:ayarlar      seçili liste ve sıralama
     ortak:tema            koyu/açık tema
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var el = V.el;

  var UYGULAMA = "voids-gorevler";
  var ONEK_LISTE = "gorevler:liste:";
  var ONEK_GOREV = "gorevler:gorev:";
  var ANAHTAR_AYAR = "gorevler:ayarlar";
  var SINIR = { baslik: 500, not: 5000, listeAdi: 60, listeSayisi: 100, altGorev: 100 };

  /* ---------- Doğrulama ---------- */
  function listeTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k) return null;
    var ad = V.metinAl(v.ad, SINIR.listeAdi).trim();
    if (!ad) return null;
    return Object.assign(k, { ad: ad, sira: typeof v.sira === "number" && isFinite(v.sira) ? v.sira : 0 });
  }

  function gorevTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k || typeof v.listeId !== "string" || !v.listeId) return null;
    return Object.assign(k, {
      listeId: v.listeId.slice(0, 60),
      ustId: typeof v.ustId === "string" && v.ustId ? v.ustId.slice(0, 60) : null,
      baslik: V.metinAl(v.baslik, SINIR.baslik),
      not: V.metinAl(v.not, SINIR.not),
      bitis: V.gunGecerliMi(v.bitis) ? v.bitis : null,
      tamam: v.tamam === true,
      tamamlanma: v.tamam === true && V.gecerliTarihMi(v.tamamlanma) ? v.tamamlanma : null,
      sira: typeof v.sira === "number" && isFinite(v.sira) ? v.sira : 0
    });
  }

  var listeler = V.koleksiyon(ONEK_LISTE, listeTemizle);
  var gorevler = V.koleksiyon(ONEK_GOREV, gorevTemizle);
  var ayar = V.ayarlar(ANAHTAR_AYAR, { seciliListe: null, siralama: "el" }, function (v) {
    return { seciliListe: typeof v.seciliListe === "string" ? v.seciliListe.slice(0, 60) : null, siralama: v.siralama === "tarih" ? "tarih" : "el" };
  });

  function yedekDogrula(anahtar, veri) {
    if (anahtar === ANAHTAR_AYAR) return ayar.dogrula(anahtar, veri);
    if (anahtar.indexOf(ONEK_LISTE) === 0) return listeler.dogrula(anahtar, veri);
    if (anahtar.indexOf(ONEK_GOREV) === 0) return gorevler.dogrula(anahtar, veri);
    return null;
  }

  /* ---------- Durum ---------- */
  var durum = { arama: "", tamamlananlarAcik: false };
  var d = {}; /* kabuk elemanları */

  /* =========================================================
     1. Veri yardımcıları
     ========================================================= */
  function siraliListeler() {
    return listeler.hepsi().sort(function (a, b) { return a.sira - b.sira || V.karsilastir(a.ad, b.ad); });
  }

  function seciliListe() {
    var l = listeler.al(ayar.deger.seciliListe);
    return l || siraliListeler()[0] || null;
  }

  /* Üst görevi olmayan ya da üstü başka listede kalmış görev üst düzey sayılır */
  function ustDuzeyMi(g) {
    if (!g.ustId) return true;
    var u = gorevler.al(g.ustId);
    return !u || u.listeId !== g.listeId || !!u.ustId;
  }

  function altlari(ustId) {
    return gorevler.hepsi().filter(function (g) { return g.ustId === ustId && !ustDuzeyMi(g); }).sort(elSirasi);
  }

  function elSirasi(a, b) { return a.sira - b.sira || (a.olusturma < b.olusturma ? 1 : -1); }

  function tarihSirasi(a, b) {
    if (a.bitis && b.bitis && a.bitis !== b.bitis) return a.bitis < b.bitis ? -1 : 1;
    if (a.bitis && !b.bitis) return -1;
    if (!a.bitis && b.bitis) return 1;
    return elSirasi(a, b);
  }

  function listeGorevleri(listeId) {
    return gorevler.hepsi().filter(function (g) { return g.listeId === listeId && ustDuzeyMi(g); });
  }

  function acikSayisi(listeId) {
    return listeGorevleri(listeId).filter(function (g) { return !g.tamam; }).length;
  }

  function enUstSira(listeId, ustId) {
    var kardes = gorevler.hepsi().filter(function (g) { return g.listeId === listeId && (g.ustId || null) === (ustId || null); });
    return kardes.length ? Math.min.apply(null, kardes.map(function (g) { return g.sira; })) - 1 : 0;
  }
  function enAltSira(listeId, ustId) {
    var kardes = gorevler.hepsi().filter(function (g) { return g.listeId === listeId && (g.ustId || null) === (ustId || null); });
    return kardes.length ? Math.max.apply(null, kardes.map(function (g) { return g.sira; })) + 1 : 0;
  }

  /* Bitiş tarihi rozeti */
  function tarihRozeti(g) {
    if (!g.bitis) return null;
    var t = V.gunCoz(g.bitis);
    var bugun = V.bugun();
    var sinif = "rozet", metin = V.kisaGunYaz(t);
    if (!g.tamam && t < bugun) { sinif += " gecikmis"; metin = "Gecikti · " + metin; }
    else if (!g.tamam && +t === +bugun) sinif += " bugun";
    return el("span", { sinif: sinif, title: "Bitiş: " + V.gunYaz(t, true) }, V.simge("takvim", 14), metin);
  }

  /* =========================================================
     2. Yan menü
     ========================================================= */
  function yanMenuCiz() {
    var kap = V.temizle(d.yan);
    var secili = seciliListe();
    kap.appendChild(el("div", { sinif: "yan-baslik", metin: "Listeler" }));
    siraliListeler().forEach(function (l) {
      kap.appendChild(V.yanOge("gorev", l.ad, {
        secili: !durum.arama && secili && secili.id === l.id, sayi: acikSayisi(l.id),
        tik: function () { listeSec(l.id); }
      }));
    });
    kap.appendChild(V.yanOge("arti", "Yeni liste oluştur", { tik: function () { listePenceresi(null); } }));
    V.yedekMenusu(kap, {
      uygulama: UYGULAMA, onekler: [ONEK_LISTE, ONEK_GOREV, ANAHTAR_AYAR], dosyaAdi: "voids-tasks", dogrula: yedekDogrula,
      kisayollar: KISAYOLLAR,
      sonra: async function () { await hepsiniYukle(); ciz(); }
    });
  }

  function listeSec(id) {
    if (durum.arama) d.aramaTemizle(false);
    ayar.deger.seciliListe = id;
    ayar.kaydet();
    if (d.cekmece.acikMi()) d.cekmece.kapat(false);
    ciz();
    d.ana.focus({ preventScroll: true });
  }

  /* =========================================================
     3. Ana alan
     ========================================================= */
  function ciz(s) {
    var secenek = s || {};
    yanMenuCiz();
    var ana = V.temizle(d.ana);
    V.kalicilikUyarisi(ana);
    var alan = el("div", { sinif: "gorev-alani" });
    ana.appendChild(alan);
    if (durum.arama.trim()) { aramaCiz(alan); document.title = "Arama · Void's Tasks"; return; }

    var liste = seciliListe();
    if (!liste) { alan.appendChild(V.bosEkran("gorev", "Liste yok", "Görevlerinizi toplamak için bir liste oluşturun.", ["Liste oluştur", function () { listePenceresi(null); }])); return; }
    document.title = liste.ad + " · Void's Tasks";

    /* Başlık ve araçlar */
    var siraSecim = el("select", { sinif: "alan arac-secim", ozn: { "aria-label": "Sıralama" }, on: { change: function () { ayar.deger.siralama = siraSecim.value; ayar.kaydet(); ciz(); } } },
      el("option", { value: "el", metin: "Benim sıram", selected: ayar.deger.siralama === "el" }),
      el("option", { value: "tarih", metin: "Bitiş tarihine göre", selected: ayar.deger.siralama === "tarih" }));
    var menuDugme = V.simgeDugme("daha", "Liste işlemleri", function () { listeMenusu(menuDugme, liste); }, { ozn: { "aria-haspopup": "menu" } });
    alan.appendChild(el("div", { sinif: "bolum-baslik" }, el("h1", { metin: liste.ad }), el("div", { sinif: "arac" }, siraSecim, menuDugme)));

    /* Görev ekleme çubuğu */
    var girdi = el("input", { type: "text", id: "gorev-ekle-girdi", placeholder: "Görev ekle", maxLength: SINIR.baslik, autocomplete: "off", ozn: { "aria-label": "Yeni görev" } });
    var tarihGirdi = el("input", { sinif: "alan tarih-secim", type: "date", ozn: { "aria-label": "Bitiş tarihi (isteğe bağlı)" }, title: "Bitiş tarihi" });
    async function ekle() {
      var baslik = girdi.value.trim();
      if (!baslik) { girdi.focus(); return; }
      var g = V.kayitOlustur({ listeId: liste.id, ustId: null, baslik: baslik, not: "", bitis: V.gunGecerliMi(tarihGirdi.value) ? tarihGirdi.value : null, tamam: false, tamamlanma: null, sira: enUstSira(liste.id, null) });
      if ((await V.dene(function () { return gorevler.kaydet(g); }, "Görev eklenemedi.")) === undefined) return;
      ciz({ odakEkle: true, vurgula: g.id });
    }
    girdi.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); ekle(); } });
    tarihGirdi.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); ekle(); } });
    alan.appendChild(el("div", { sinif: "gorev-ekle" }, V.simge("arti", 22), girdi, tarihGirdi,
      el("button", { sinif: "dugme dugme-ana dugme-kucuk", type: "button", metin: "Ekle", on: { click: ekle } })));

    /* Açık görevler */
    var hepsi = listeGorevleri(liste.id);
    var acik = hepsi.filter(function (g) { return !g.tamam; }).sort(ayar.deger.siralama === "tarih" ? tarihSirasi : elSirasi);
    var biten = hepsi.filter(function (g) { return g.tamam; }).sort(function (a, b) { return (b.tamamlanma || "") < (a.tamamlanma || "") ? -1 : 1; });

    if (!acik.length) {
      alan.appendChild(biten.length
        ? V.bosEkran("daireOnay", "Hepsi tamam", "Bu listedeki bütün görevleri bitirdiniz. Yenisini yukarıdan ekleyebilirsiniz.")
        : V.bosEkran("parilti", "Bu liste boş", "Yukarıya bir görev yazıp Enter'a basın. Tarih ekleyebilir, alt görevlere bölebilir, sürükleyerek sıralayabilirsiniz."));
    } else {
      var ul = el("ul", { sinif: "gorev-listesi" + (ayar.deger.siralama === "tarih" ? " siralama-kapali" : ""), ozn: { "aria-label": "Açık görevler" } });
      acik.forEach(function (g) { ul.appendChild(gorevOgesi(g, true)); });
      alan.appendChild(ul);
      if (ayar.deger.siralama === "el") V.surukleSirala(ul, { oge: ".gorev", tutamak: ".tutamak", bitince: siraKaydet });
    }

    if (biten.length) {
      var ayrinti = el("details", { sinif: "tamamlananlar", open: durum.tamamlananlarAcik, on: { toggle: function () { durum.tamamlananlarAcik = ayrinti.open; } } },
        el("summary", null, V.simge("sag", 18), "Tamamlananlar (" + biten.length + ")"),
        el("ul", { sinif: "gorev-listesi siralama-kapali", ozn: { "aria-label": "Tamamlanan görevler" } }, biten.map(function (g) { return gorevOgesi(g, false); })));
      alan.appendChild(ayrinti);
    }

    if (secenek.odakEkle) girdi.focus();
    if (secenek.vurgula) { var v = alan.querySelector('.gorev[data-id="' + V.cssKacis(secenek.vurgula) + '"]'); if (v) v.classList.add("vurgulu"); }
    if (secenek.odakId) odakla(secenek.odakId, secenek.odakSecici);
  }

  function odakla(id, secici) {
    var g = d.ana.querySelector('.gorev[data-id="' + V.cssKacis(id) + '"] > .gorev-satir ' + (secici || ".gorev-icerik"));
    if (g) g.focus({ preventScroll: true });
  }

  /* Bir görev satırı (ve altındaki alt görevler) */
  function gorevOgesi(g, surukle) {
    var li = el("li", { sinif: "gorev" + (g.tamam ? " tamam" : ""), veri: { id: g.id } });
    var baslik = g.baslik.trim() || "Başlıksız görev";
    var satir = el("div", { sinif: "gorev-satir" });
    if (surukle) satir.appendChild(el("button", { sinif: "tutamak", type: "button", title: "Sürükleyin ya da ↑/↓ ile taşıyın", ozn: { "aria-label": "Sırasını değiştir: " + V.kisalt(baslik, 60) } }, V.simge("tutamak", 18)));
    satir.appendChild(el("button", {
      sinif: "tamam-dugmesi", type: "button",
      ozn: { role: "checkbox", "aria-checked": g.tamam ? "true" : "false", "aria-label": (g.tamam ? "Tamamlanmadı olarak işaretle: " : "Tamamlandı olarak işaretle: ") + V.kisalt(baslik, 60) },
      on: { click: function () { tamamDegistir(g.id); } }
    }, V.simge(g.tamam ? "daireOnay" : "daire", 22)));

    var alt = g.ustId ? [] : altlari(g.id);
    var bilgi = el("span", { sinif: "gorev-bilgi" });
    var rozet = tarihRozeti(g);
    if (rozet) bilgi.appendChild(rozet);
    if (alt.length && g.tamam) bilgi.appendChild(el("span", { sinif: "rozet", metin: alt.length + " alt görev" }));
    var icerik = el("button", {
      sinif: "gorev-icerik", type: "button",
      ozn: { "aria-label": "Aç: " + V.kisalt(baslik, 80) + (g.bitis ? ", bitiş " + V.kisaGunYaz(V.gunCoz(g.bitis)) : "") },
      on: { click: function () { ayrintiAc(g.id); }, keydown: function (o) { if (o.key === "Delete") { o.preventDefault(); gorevSil(g.id); } } }
    }, el("span", { sinif: "gorev-baslik" + (g.baslik.trim() ? "" : " bos"), metin: V.kisalt(baslik, 300) }),
      g.not.trim() ? el("span", { sinif: "gorev-not", metin: V.kisalt(g.not, 200) }) : null,
      bilgi.children.length ? bilgi : null);
    satir.appendChild(icerik);
    satir.appendChild(V.simgeDugme("cop", "Görevi sil", function () { gorevSil(g.id); }, { sinif: "dugme dugme-simge sil-dugmesi" }));
    li.appendChild(satir);

    /* Alt görevler yalnız açık üst görevin altında gösterilir */
    if (alt.length && !g.tamam) {
      var altUl = el("ul", { sinif: "alt-gorevler", ozn: { "aria-label": "Alt görevler: " + V.kisalt(baslik, 40) } });
      alt.forEach(function (a) { altUl.appendChild(gorevOgesi(a, surukle)); });
      li.appendChild(altUl);
    }
    return li;
  }

  /* Sürükleyip bırakınca yeni sırayı kaydet */
  async function siraKaydet(idler, tasinanId) {
    await V.dene(async function () {
      for (var i = 0; i < idler.length; i++) {
        var g = gorevler.al(idler[i]);
        if (g && g.sira !== i) { g.sira = i; await gorevler.kaydet(g); }
      }
    }, "Yeni sıra kaydedilemedi.");
    ciz({ odakId: tasinanId, odakSecici: ".tutamak" });
  }

  /* ---------- Arama ---------- */
  function aramaCiz(alan) {
    var kelimeler = V.normalle(durum.arama).split(/\s+/).filter(Boolean);
    alan.appendChild(el("div", { sinif: "bolum-baslik" }, el("h1", { metin: "Arama sonuçları" })));
    var bulunan = 0;
    siraliListeler().forEach(function (l) {
      var eslesen = gorevler.hepsi().filter(function (g) {
        if (g.listeId !== l.id) return false;
        var m = V.normalle(g.baslik + "\n" + g.not);
        return kelimeler.every(function (k) { return m.indexOf(k) >= 0; });
      }).sort(function (a, b) { return (a.tamam - b.tamam) || elSirasi(a, b); });
      if (!eslesen.length) return;
      bulunan += eslesen.length;
      alan.appendChild(el("h2", { sinif: "arama-grup-baslik", metin: l.ad }));
      alan.appendChild(el("ul", { sinif: "gorev-listesi siralama-kapali" }, eslesen.map(function (g) { var o = gorevOgesi(g, false); var a = o.querySelector(".alt-gorevler"); if (a) a.remove(); return o; })));
    });
    if (!bulunan) alan.appendChild(V.bosEkran("ara", "Eşleşen görev yok", "“" + V.kisalt(durum.arama, 60) + "” için bir şey bulunamadı.", ["Aramayı temizle", function () { d.aramaTemizle(); }]));
  }

  /* =========================================================
     4. Görev işlemleri ("Geri al" destekli)
     ========================================================= */
  async function tamamDegistir(id) {
    var g = gorevler.al(id);
    if (!g) return;
    var eski = V.kopya(g);
    g.tamam = !g.tamam;
    g.tamamlanma = g.tamam ? V.simdi() : null;
    if (!g.tamam) g.sira = enUstSira(g.listeId, g.ustId);
    if ((await V.dene(function () { return gorevler.kaydet(g); }, "Görev güncellenemedi.")) === undefined) return;
    var komsu = g.tamam && !g.ustId ? komsuId(id) : id;
    ciz({ odakId: komsu, odakSecici: komsu === id ? ".tamam-dugmesi" : ".gorev-icerik" });
    if (g.tamam && !g.ustId) {
      V.bildir("Görev tamamlandı", { geriAl: async function () { eski.degisme = V.simdi(); await gorevler.geriYaz(eski); ciz({ odakId: id }); } });
    }
  }

  function komsuId(id) {
    var hepsi = Array.prototype.slice.call(d.ana.querySelectorAll(".gorev-listesi:not(.siralama-kapali) > .gorev, .gorev-listesi > .gorev"));
    var i = hepsi.findIndex(function (e) { return e.dataset.id === id; });
    var k = hepsi[i + 1] || hepsi[i - 1];
    return k ? k.dataset.id : null;
  }

  async function gorevSil(id) {
    var g = gorevler.al(id);
    if (!g) return;
    var silinecek = [g].concat(g.ustId ? [] : gorevler.hepsi().filter(function (x) { return x.ustId === id; }));
    var yedek = silinecek.map(V.kopya);
    var komsu = komsuId(id);
    var tamam = await V.dene(async function () { for (var i = 0; i < silinecek.length; i++) await gorevler.sil(silinecek[i].id); return true; }, "Görev silinemedi.");
    if (!tamam) return;
    ciz({ odakId: komsu });
    V.bildir(silinecek.length > 1 ? "Görev ve " + (silinecek.length - 1) + " alt görevi silindi" : "Görev silindi", {
      geriAl: async function () { for (var i = 0; i < yedek.length; i++) await gorevler.geriYaz(yedek[i]); ciz({ odakId: id }); }
    });
  }

  /* =========================================================
     5. Liste işlemleri
     ========================================================= */
  function listeMenusu(capa, liste) {
    V.acilirMenu(capa, function (kutu, kapat) {
      kutu.appendChild(V.menuOgesi("kalem", "Listeyi yeniden adlandır", function () { kapat(false); listePenceresi(liste); }));
      kutu.appendChild(V.menuOgesi("fircaSil", "Tamamlananları sil", function () { kapat(false); tamamlananlariSil(liste); }));
      kutu.appendChild(el("div", { sinif: "acilir-ayrac" }));
      kutu.appendChild(V.menuOgesi("cop", "Listeyi sil", function () { kapat(false); listeSil(liste); }, { tehlikeli: true }));
    }, { etiket: "Liste işlemleri" });
  }

  function listeAdiHatasi(ad, haricId) {
    if (!ad) return "Liste adı boş olamaz.";
    var n = V.normalle(ad);
    if (listeler.hepsi().some(function (l) { return l.id !== haricId && V.normalle(l.ad) === n; })) return "Bu adda bir liste zaten var.";
    if (!haricId && listeler.boyut() >= SINIR.listeSayisi) return "En çok " + SINIR.listeSayisi + " liste oluşturabilirsiniz.";
    return null;
  }

  function listePenceresi(liste) {
    var girdi = el("input", { sinif: "alan", type: "text", maxLength: SINIR.listeAdi, value: liste ? liste.ad : "", placeholder: "Örn. Alışveriş", autocomplete: "off" });
    var hata = el("div", { sinif: "alan-hata", ozn: { role: "alert" } });
    async function kaydet() {
      var ad = girdi.value.trim().replace(/\s+/g, " ");
      var h = listeAdiHatasi(ad, liste && liste.id);
      if (h) { hata.textContent = h; girdi.focus(); return; }
      var l = liste || V.kayitOlustur({ ad: ad, sira: listeler.hepsi().reduce(function (m, x) { return Math.max(m, x.sira + 1); }, 0) });
      l.ad = ad;
      if ((await V.dene(function () { return listeler.kaydet(l); }, "Liste kaydedilemedi.")) === undefined) return;
      p.kapat(true);
      if (!liste) { ayar.deger.seciliListe = l.id; ayar.kaydet(); }
      ciz({ odakEkle: !liste });
      V.bildir(liste ? "Liste adı değiştirildi" : "Liste oluşturuldu");
    }
    girdi.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); kaydet(); } });
    girdi.addEventListener("input", function () { hata.textContent = ""; });
    var p = V.formPenceresi({
      baslik: liste ? "Listeyi yeniden adlandır" : "Yeni liste", sinif: "pencere-kucuk", ilkOdak: girdi, kaydet: kaydet,
      icerik: el("div", null, V.alan("Liste adı", girdi), hata),
      dugmeler: [el("button", { sinif: "dugme dugme-hayalet", type: "button", metin: "Vazgeç", on: { click: function () { p.kapat(null); } } }),
        el("button", { sinif: "dugme dugme-ana", type: "button", metin: liste ? "Kaydet" : "Oluştur", on: { click: kaydet } })]
    });
  }

  async function tamamlananlariSil(liste) {
    var biten = listeGorevleri(liste.id).filter(function (g) { return g.tamam; });
    if (!biten.length) { V.bildir("Bu listede tamamlanan görev yok."); return; }
    var hepsi = [];
    biten.forEach(function (g) { hepsi.push(g); gorevler.hepsi().forEach(function (x) { if (x.ustId === g.id) hepsi.push(x); }); });
    var yedek = hepsi.map(V.kopya);
    await V.dene(async function () { for (var i = 0; i < hepsi.length; i++) await gorevler.sil(hepsi[i].id); }, "Tamamlananlar silinemedi.");
    ciz();
    V.bildir(biten.length + " tamamlanan görev silindi", { geriAl: async function () { for (var i = 0; i < yedek.length; i++) await gorevler.geriYaz(yedek[i]); ciz(); } });
  }

  async function listeSil(liste) {
    if (listeler.boyut() <= 1) { V.bildir("En az bir liste kalmalı. Önce yeni bir liste oluşturun."); return; }
    var icindekiler = gorevler.hepsi().filter(function (g) { return g.listeId === liste.id; });
    var evet = await V.onayla({
      baslik: "“" + V.kisalt(liste.ad, 40) + "” listesi silinsin mi?",
      mesaj: icindekiler.length ? "Listedeki " + icindekiler.length + " görev de silinecek. Hemen ardından “Geri al” ile vazgeçebilirsiniz." : "Liste boş.",
      evet: "Listeyi sil", tehlikeli: true
    });
    if (!evet) return;
    var yedekListe = V.kopya(liste), yedekGorev = icindekiler.map(V.kopya);
    var tamam = await V.dene(async function () {
      for (var i = 0; i < icindekiler.length; i++) await gorevler.sil(icindekiler[i].id);
      await listeler.sil(liste.id);
      return true;
    }, "Liste silinemedi.");
    if (!tamam) return;
    ayar.deger.seciliListe = siraliListeler()[0].id;
    ayar.kaydet();
    ciz();
    V.bildir("Liste silindi", {
      geriAl: async function () {
        await listeler.geriYaz(yedekListe);
        for (var i = 0; i < yedekGorev.length; i++) await gorevler.geriYaz(yedekGorev[i]);
        ayar.deger.seciliListe = yedekListe.id; ayar.kaydet();
        ciz();
      }
    });
  }

  /* =========================================================
     6. Ayrıntı penceresi: başlık, not, tarih, liste, alt görevler
     ========================================================= */
  var acikPencere = null;

  function yeniGorevPenceresi() {
    var liste = seciliListe();
    if (!liste || acikPencere) return;
    var g = V.kayitOlustur({ listeId: liste.id, ustId: null, baslik: "", not: "", bitis: null, tamam: false, tamamlanma: null, sira: enUstSira(liste.id, null) });
    ayrinti(g, true);
  }

  function ayrintiAc(id) {
    var g = gorevler.al(id);
    if (g && !acikPencere) ayrinti(V.kopya(g), false);
  }

  function otomatikBoy(t) { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }

  function ayrinti(taslak, yeni) {
    var kayitli = !yeni;
    var gosterge = V.kayitGostergesi();
    var altMi = !!taslak.ustId && !ustDuzeyMi(taslak);

    async function kaydet() {
      if (!kayitli && !taslak.baslik.trim() && !taslak.not.trim()) { gosterge.bos(); return; }
      gosterge.kaydediliyor();
      try {
        var k = V.kopya(taslak);
        await gorevler.kaydet(k);
        taslak.degisme = k.degisme;
        kayitli = true;
        gosterge.kaydedildi();
      } catch (h) { gosterge.hata(); V.hataGoster(h, "Görev kaydedilemedi."); }
    }
    var gecikmeliKaydet = V.gecikmeli(kaydet, 400);
    function degisti() { gosterge.kaydediliyor(); gecikmeliKaydet(); }

    var baslik = el("textarea", { sinif: "ayrinti-baslik", rows: 1, maxLength: SINIR.baslik, placeholder: "Görev başlığı", value: taslak.baslik, ozn: { "aria-label": "Görev başlığı" } });
    baslik.addEventListener("input", function () { taslak.baslik = baslik.value.replace(/\n/g, " ").slice(0, SINIR.baslik); if (baslik.value !== taslak.baslik) baslik.value = taslak.baslik; otomatikBoy(baslik); degisti(); });
    baslik.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); notAlan.focus(); } });

    var notAlan = el("textarea", { sinif: "alan", rows: 3, maxLength: SINIR.not, placeholder: "Ayrıntı ekleyin", value: taslak.not });
    notAlan.addEventListener("input", function () { taslak.not = notAlan.value.slice(0, SINIR.not); degisti(); });

    var tarih = el("input", { sinif: "alan", type: "date", value: taslak.bitis || "" });
    function tarihAyarla(deger) { taslak.bitis = deger; tarih.value = deger || ""; degisti(); }
    tarih.addEventListener("change", function () { tarihAyarla(V.gunGecerliMi(tarih.value) ? tarih.value : null); });
    var hizli = el("div", { sinif: "hizli-tarih" },
      el("button", { sinif: "dugme dugme-kucuk", type: "button", metin: "Bugün", on: { click: function () { tarihAyarla(V.gunAnahtari(V.bugun())); } } }),
      el("button", { sinif: "dugme dugme-kucuk", type: "button", metin: "Yarın", on: { click: function () { tarihAyarla(V.gunAnahtari(V.gunEkle(V.bugun(), 1))); } } }),
      el("button", { sinif: "dugme dugme-kucuk", type: "button", metin: "Gelecek pazartesi", on: { click: function () { tarihAyarla(V.gunAnahtari(V.gunEkle(V.haftaBasi(V.bugun()), 7))); } } }),
      el("button", { sinif: "dugme dugme-kucuk dugme-hayalet", type: "button", metin: "Tarihi kaldır", on: { click: function () { tarihAyarla(null); } } }));

    var listeSecim = el("select", { sinif: "alan" }, siraliListeler().map(function (l) { return el("option", { value: l.id, metin: l.ad, selected: l.id === taslak.listeId }); }));
    listeSecim.addEventListener("change", function () {
      taslak.listeId = listeSecim.value;
      taslak.ustId = null; /* başka listeye giden alt görev üst düzey olur */
      taslak.sira = enUstSira(taslak.listeId, null);
      altMi = false;
      degisti();
    });

    /* Alt görevler (yalnız üst düzey görevde) */
    var altKutu = el("div");
    function altlariCiz(odakId) {
      V.temizle(altKutu);
      if (altMi) return;
      var ul = el("ul", { sinif: "ayrinti-alt" });
      var altlar = gorevler.hepsi().filter(function (x) { return x.ustId === taslak.id; }).sort(elSirasi);
      altlar.forEach(function (a) {
        var girdi = el("input", { sinif: "alan", type: "text", value: a.baslik, maxLength: SINIR.baslik, placeholder: "Alt görev", ozn: { "aria-label": "Alt görev" } });
        var kaydetAlt = V.gecikmeli(function () { a.baslik = girdi.value.slice(0, SINIR.baslik); return V.dene(function () { return gorevler.kaydet(a); }, "Alt görev kaydedilemedi."); }, 400);
        girdi.addEventListener("input", kaydetAlt);
        girdi.addEventListener("blur", function () { kaydetAlt.hemen(); });
        girdi.addEventListener("keydown", function (o) {
          if (o.key === "Enter") { o.preventDefault(); kaydetAlt.hemen(); altEkle(a.sira + 0.5); }
          if (o.key === "Backspace" && !girdi.value) { o.preventDefault(); altSil(a, true); }
        });
        ul.appendChild(el("li", { sinif: a.tamam ? "tamam" : "", veri: { id: a.id } },
          el("button", {
            sinif: "tamam-dugmesi", type: "button", ozn: { role: "checkbox", "aria-checked": a.tamam ? "true" : "false", "aria-label": "Tamamlandı: " + (a.baslik || "alt görev") },
            on: { click: async function () { kaydetAlt.hemen(); a.tamam = !a.tamam; a.tamamlanma = a.tamam ? V.simdi() : null; await V.dene(function () { return gorevler.kaydet(a); }); altlariCiz(a.id); } }
          }, V.simge(a.tamam ? "daireOnay" : "daire", 20)),
          girdi,
          V.simgeDugme("kapat", "Alt görevi sil", function () { altSil(a, false); })));
      });
      altKutu.appendChild(V.alan("Alt görevler", el("div", null, ul,
        altlar.length >= SINIR.altGorev ? null : el("button", { sinif: "dugme dugme-hayalet dugme-kucuk", type: "button", on: { click: function () { altEkle(null); } } }, V.simge("arti", 18), "Alt görev ekle"))));
      if (odakId) { var h = altKutu.querySelector('li[data-id="' + V.cssKacis(odakId) + '"] input'); if (h) h.focus(); }
    }

    async function altEkle(sira) {
      if (!kayitli) { if (!taslak.baslik.trim()) { taslak.baslik = "Başlıksız görev"; baslik.value = taslak.baslik; } await kaydet(); }
      var a = V.kayitOlustur({ listeId: taslak.listeId, ustId: taslak.id, baslik: "", not: "", bitis: null, tamam: false, tamamlanma: null, sira: sira === null ? enAltSira(taslak.listeId, taslak.id) : sira });
      if ((await V.dene(function () { return gorevler.kaydet(a); }, "Alt görev eklenemedi.")) === undefined) return;
      /* sıraları düzgün tamsayılara çek */
      var altlar = gorevler.hepsi().filter(function (x) { return x.ustId === taslak.id; }).sort(elSirasi);
      for (var i = 0; i < altlar.length; i++) if (altlar[i].sira !== i) { altlar[i].sira = i; await gorevler.kaydet(altlar[i]); }
      altlariCiz(a.id);
    }

    async function altSil(a, oncekineOdak) {
      var altlar = gorevler.hepsi().filter(function (x) { return x.ustId === taslak.id; }).sort(elSirasi);
      var i = altlar.indexOf(a);
      var onceki = altlar[i - 1];
      var yedek = V.kopya(a);
      await V.dene(function () { return gorevler.sil(a.id); }, "Alt görev silinemedi.");
      altlariCiz(oncekineOdak && onceki ? onceki.id : null);
      V.bildir("Alt görev silindi", { geriAl: async function () { await gorevler.geriYaz(yedek); altlariCiz(yedek.id); } });
    }

    var silDugme = el("button", { sinif: "dugme dugme-tehlike", type: "button", on: { click: function () { p.kapat("sil"); } } }, V.simge("cop", 20), "Sil");
    var kapatDugme = el("button", { sinif: "dugme dugme-ana", type: "button", metin: "Bitti", on: { click: function () { p.kapat(null); } } });

    var icerik = el("div", null,
      baslik,
      V.alan("Ayrıntılar", notAlan),
      V.alan("Bitiş tarihi", el("div", null, tarih, hizli)),
      V.alan("Liste", listeSecim),
      altKutu);

    var p = V.formPenceresi({
      baslik: yeni ? "Yeni görev" : (altMi ? "Alt görev" : "Görev"),
      sinif: "tam-ekran-telefon",
      icerik: icerik,
      ilkOdak: baslik,
      kaydet: function () { gecikmeliKaydet.hemen() || kaydet(); },
      dugmeler: [kayitli || yeni ? silDugme : null, el("span", { stil: { flex: "1" } }), gosterge.eleman, kapatDugme],
      kapaninca: async function (islem) {
        acikPencere = null;
        if (gecikmeliKaydet.bekliyorMu()) await gecikmeliKaydet.hemen();
        if (islem === "sil") { if (kayitli) await gorevSil(taslak.id); else ciz(); return; }
        if (yeni && !kayitli) { V.bildir("Boş görev kaydedilmedi"); ciz(); return; }
        if (kayitli && taslak.listeId !== (seciliListe() || {}).id && !durum.arama) V.bildir("Görev başka listeye taşındı");
        ciz({ odakId: kayitli ? taslak.id : null });
      }
    });
    acikPencere = p;
    altlariCiz();
    requestAnimationFrame(function () { otomatikBoy(baslik); });
  }

  /* =========================================================
     7. Kısayollar ve başlangıç
     ========================================================= */
  var KISAYOLLAR = [
    { tus: "n", aciklama: "Yeni görev", calis: function () { var g = document.getElementById("gorev-ekle-girdi"); if (g) g.focus(); else yeniGorevPenceresi(); } },
    { tus: "l", aciklama: "Yeni liste", calis: function () { listePenceresi(null); } },
    { tus: "/", aciklama: "Ara", gosterim: "/ / Ctrl+K", calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "k", ctrl: true, calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "s", ctrl: true, aciklama: "Kaydet (görev açıkken)", calis: function () { V.bildir("Görevler kendiliğinden kaydedilir."); } },
    { tus: "z", ctrl: true, yazidaDegil: true, aciklama: "Son işlemi geri al", calis: function () { if (!V.sonGeriAl()) V.bildir("Geri alınacak işlem yok."); } },
    { tus: "t", aciklama: "Koyu / açık tema", calis: function () { V.tema.degistir(); } },
    { tus: "?", aciklama: "Bu listeyi göster", gosterim: "?", calis: function () { V.kisayolPenceresi(KISAYOLLAR); } },
    { tus: "enter", yalnizGoster: true, aciklama: "Görev ekle / seçili görevi aç", gosterim: "Enter", calis: function () {} },
    { tus: "bosluk", yalnizGoster: true, aciklama: "Daireye odaklıyken tamamla", gosterim: "Boşluk", calis: function () {} },
    { tus: "oklar", yalnizGoster: true, aciklama: "Tutamağa odaklıyken görevi taşı", gosterim: "↑ / ↓", calis: function () {} },
    { tus: "delete", yalnizGoster: true, aciklama: "Seçili görevi sil", gosterim: "Delete", calis: function () {} },
    { tus: "esc", yalnizGoster: true, aciklama: "Pencereyi kapat / aramayı temizle", gosterim: "Esc", calis: function () {} }
  ];

  /* İki cihaz birleşince: her cihazın kendiliğinden açtığı "Görevlerim" listeleri teke iner (aynı adda liste
     elle açılamaz), listesi öbür cihazda silinmiş görev ilk listeye geçer (görünmez kalmasın) */
  async function esitlemeDuzelt() {
    var ayni = listeler.hepsi().filter(function (l) { return l.ad === "Görevlerim"; }).sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    for (var i = 1; i < ayni.length; i++) {
      var tasinan = gorevler.hepsi().filter(function (g) { return g.listeId === ayni[i].id; });
      for (var k = 0; k < tasinan.length; k++) { tasinan[k].listeId = ayni[0].id; await gorevler.kaydet(tasinan[k]); }
      await listeler.sil(ayni[i].id);
    }
    var hedef = siraliListeler()[0];
    var acikta = hedef ? gorevler.hepsi().filter(function (g) { return !listeler.al(g.listeId); }) : [];
    for (var j = 0; j < acikta.length; j++) { acikta[j].listeId = hedef.id; await gorevler.kaydet(acikta[j]); }
  }

  async function hepsiniYukle() {
    await listeler.yukle();
    await gorevler.yukle();
    await ayar.yukle();
    await esitlemeDuzelt();
    if (!listeler.boyut()) {
      /* İlk açılışta boş bir liste (içinde görev yok) */
      await listeler.kaydet(V.kayitOlustur({ ad: "Görevlerim", sira: 0 }));
    }
  }

  async function basla() {
    d = V.kabukBaglan({
      hesap: "Görevlerin",
      kisayollar: KISAYOLLAR,
      yeni: yeniGorevPenceresi,
      aramada: function (m) { durum.arama = m; ciz(); },
      aramaEnter: function () { var ilk = d.ana.querySelector(".gorev-icerik"); if (ilk) ilk.focus(); }
    });
    await V.tema.baslat();
    try { await hepsiniYukle(); } catch (h) { V.acilisHatasi(d.ana, "Görevler", h); return; }
    ciz();
    V.disariyiDinle({ yukle: hepsiniYukle, ciz: ciz });
    document.documentElement.dataset.hazir = "1";
  }

  window.VoidTasks = { listeler: listeler, gorevler: gorevler, ayar: ayar, ciz: ciz, yedekDogrula: yedekDogrula, durum: durum };
  basla();
})();
