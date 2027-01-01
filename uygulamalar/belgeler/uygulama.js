/* =========================================================
   Void's Docs — uygulama.js
   Belge listesi, biçimli belge (başlık, kalın, eğik, liste,
   bağlantı), kendiliğinden kayıt, ana hatlar ve yazdırma.

   Kayıt anahtarları (hepsi depo.js üzerinden):
     belgeler:belge:<id>   her belge ayrı kayıt
     belgeler:ayarlar      görünüm ve sıralama
     ortak:tema            koyu/açık tema

   Ekranlar adres çubuğundaki # ile değişir:
     #/              belge listesi
     #/belge/<id>    belge düzenleme
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var Z = V.zengin;
  var el = V.el;

  var UYGULAMA = "voids-belgeler";
  var ONEK_B = "belgeler:belge:";
  var ANAHTAR_AYAR = "belgeler:ayarlar";
  var SINIR = { baslik: 200, icerik: 100000 };
  var SIRALAMALAR = [["degisme", "Son değişen önce"], ["ad", "Ada göre (A–Z)"], ["olusturma", "Yeni oluşturulan önce"]];

  function kimlikMi(s) { return typeof s === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(s); }

  function belgeTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k || !kimlikMi(v.id)) return null;
    return Object.assign(k, { baslik: V.metinAl(v.baslik, SINIR.baslik), icerik: Z.temizle(v.icerik, SINIR.icerik), yildiz: v.yildiz === true });
  }

  var belgeler = V.koleksiyon(ONEK_B, belgeTemizle);
  var ayar = V.ayarlar(ANAHTAR_AYAR, { gorunum: "izgara", siralama: "degisme" }, function (v) {
    return { gorunum: v.gorunum === "liste" ? "liste" : "izgara", siralama: SIRALAMALAR.some(function (s) { return s[0] === v.siralama; }) ? v.siralama : "degisme" };
  });

  function yedekDogrula(anahtar, veri) {
    if (anahtar === ANAHTAR_AYAR) return ayar.dogrula(anahtar, veri);
    if (anahtar.indexOf(ONEK_B) === 0) return belgeler.dogrula(anahtar, veri);
    return null;
  }

  /* ekran: liste | belge | yok */
  var durum = { ekran: "liste", bolum: "tumu", arama: "", belgeId: null };
  var taslak = null; /* { belge, kaydedildi, duzenleyici, gosterge } */
  var d = {};

  /* =========================================================
     1. Yardımcılar
     ========================================================= */
  function belgeAdi(b) { return b.baslik.trim() || "Adsız belge"; }
  function sayiYaz(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function bosMu(b) { return !b.baslik.trim() && Z.bosMu(b.icerik); }
  function dosyaAdi(b) { return (V.normalle(belgeAdi(b)).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "belge"); }

  /* =========================================================
     2. Adres (#) ile ekran değiştirme
     ========================================================= */
  function rotaCoz() {
    var p = location.hash.replace(/^#\/?/, "").split("/").map(function (x) { try { return decodeURIComponent(x); } catch (e) { return ""; } });
    if (p[0] === "belge" && kimlikMi(p[1])) return { ekran: "belge", id: p[1] };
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
    if (taslak && !(r.ekran === "belge" && r.id === taslak.belge.id)) await taslakBirak();
    if (d.cekmece && d.cekmece.acikMi()) d.cekmece.kapat(false);
    durum.ekran = r.ekran;
    durum.belgeId = r.id || null;
    if (r.ekran === "belge" && !taslak) {
      var b = belgeler.al(r.id);
      if (!b) durum.ekran = "yok"; else taslak = { belge: V.kopya(b), kaydedildi: true };
    }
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
    if (t.duzenleyici) t.belge.icerik = t.duzenleyici.model();
    if (!t.kaydedildi && bosMu(t.belge)) { if (t.gosterge) t.gosterge.bos(); return; }
    if (t.gosterge) t.gosterge.kaydediliyor();
    try {
      var kayit = V.kopya(t.belge);
      await belgeler.kaydet(kayit);
      t.belge.degisme = kayit.degisme;
      t.kaydedildi = true;
      if (t.gosterge) t.gosterge.kaydedildi();
      if (t.bilgi) t.bilgi.textContent = "Son kayıt: " + V.tarihYaz(kayit.degisme);
    } catch (h) {
      if (t.gosterge) t.gosterge.hata("Kaydedilemedi");
      V.hataGoster(h, "Belge kaydedilemedi. Yazdıklarınız bu sayfada duruyor.");
    }
  }
  var zamanla = V.gecikmeli(taslakKaydet, 600);
  var anaHatGecikmeli = V.gecikmeli(function () { if (durum.ekran === "belge") { anaHatlariCiz(); sayacYenile(); } }, 350);
  function degisti() {
    if (!taslak) return;
    if (taslak.gosterge) taslak.gosterge.kaydediliyor();
    zamanla();
    anaHatGecikmeli();
  }

  /* =========================================================
     4. Yan menü ve çizim
     ========================================================= */
  function yanMenuCiz() {
    var kap = V.temizle(d.yan);
    var hepsi = belgeler.hepsi();
    function secili(b) { return durum.ekran === "liste" && !durum.arama && durum.bolum === b; }
    function bolumeGit(b) { durum.bolum = b; if (durum.arama) d.aramaTemizle(false); git("#/"); }
    kap.appendChild(V.yanOge("belge", "Bütün belgeler", { secili: secili("tumu"), sayi: hepsi.length, tik: function () { bolumeGit("tumu"); } }));
    kap.appendChild(V.yanOge("yildizYok", "Yıldızlılar", { secili: secili("yildiz"), sayi: hepsi.filter(function (b) { return b.yildiz; }).length, tik: function () { bolumeGit("yildiz"); } }));
    kap.appendChild(V.yanOge("arti", "Yeni belge", { tik: yeniBelge }));
    if (durum.ekran === "belge") {
      kap.appendChild(el("div", { sinif: "yan-baslik", metin: "Ana hatlar" }));
      kap.appendChild(el("div", { sinif: "ana-hatlar", id: "ana-hatlar" }));
    }
    V.yedekMenusu(kap, {
      uygulama: UYGULAMA, onekler: [ONEK_B, ANAHTAR_AYAR], dosyaAdi: "voids-docs", dogrula: yedekDogrula, kisayollar: KISAYOLLAR,
      sonra: async function () { await hepsiniYukle(); if (taslak) { var b = belgeler.al(taslak.belge.id); if (b) taslak.belge = V.kopya(b); } ciz(); }
    });
    if (durum.ekran === "belge") anaHatlariCiz();
  }

  /* Belgedeki başlıklar: tıklayınca o başlığa gider */
  function anaHatlariCiz() {
    var kap = document.getElementById("ana-hatlar");
    if (!kap || !taslak || !taslak.duzenleyici) return;
    V.temizle(kap);
    var basliklar = Array.prototype.slice.call(taslak.duzenleyici.eleman.querySelectorAll("h1, h2, h3")).filter(function (h) { return h.textContent.trim(); });
    if (!basliklar.length) { kap.appendChild(el("p", { sinif: "ana-hat-bos", metin: "Başlık eklediğinizde burada listelenir." })); return; }
    basliklar.slice(0, 200).forEach(function (h) {
      kap.appendChild(el("button", {
        sinif: "ana-hat ana-hat-" + h.nodeName.toLowerCase(), type: "button", title: h.textContent,
        on: { click: function () { if (d.cekmece.acikMi()) d.cekmece.kapat(false); h.scrollIntoView({ block: "start" }); imleciBasaKoy(h); } }
      }, V.kisalt(h.textContent.trim(), 60)));
    });
  }
  function imleciBasaKoy(h) {
    var alan = taslak.duzenleyici.eleman;
    alan.focus({ preventScroll: true });
    var r = document.createRange(); r.selectNodeContents(h); r.collapse(true);
    var sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(r);
  }

  function ciz(secenek) {
    yanMenuCiz();
    d.yuzen.hidden = durum.ekran !== "liste";
    var ana = V.temizle(d.ana);
    document.body.classList.toggle("belge-acik", durum.ekran === "belge");
    V.kalicilikUyarisi(ana);
    if (durum.ekran === "belge") belgeEkrani(ana);
    else if (durum.ekran === "yok") {
      document.title = "Belge bulunamadı · Void's Docs";
      ana.appendChild(V.bosEkran("uyari", "Belge bulunamadı", "Bu belge silinmiş olabilir.", ["Belgelere dön", function () { git("#/"); }]));
    }
    else listeEkrani(ana, secenek || {});
  }

  /* =========================================================
     5. Belge listesi
     ========================================================= */
  function listeBasligi() { return durum.arama.trim() ? "Arama sonuçları" : durum.bolum === "yildiz" ? "Yıldızlılar" : "Bütün belgeler"; }

  function listeEkrani(ana, s) {
    document.title = (listeBasligi() === "Bütün belgeler" ? "" : listeBasligi() + " · ") + "Void's Docs";
    var alan = el("div", { sinif: "belge-alani" });
    ana.appendChild(alan);
    var siraSecim = el("select", { sinif: "alan arac-secim", ozn: { "aria-label": "Sıralama" }, on: { change: function () { ayar.deger.siralama = siraSecim.value; ayar.kaydet(); ciz(); } } },
      SIRALAMALAR.map(function (x) { return el("option", { value: x[0], metin: x[1], selected: ayar.deger.siralama === x[0] }); }));
    alan.appendChild(el("div", { sinif: "bolum-baslik" }, el("h1", { metin: listeBasligi() }),
      el("div", { sinif: "arac" }, siraSecim,
        el("button", { sinif: "dugme dugme-ana genis-ekran", type: "button", title: "Yeni belge (N)", on: { click: yeniBelge } }, V.simge("arti", 20), "Yeni belge"))));

    var kelimeler = V.normalle(durum.arama).split(/\s+/).filter(Boolean);
    var liste = belgeler.hepsi().filter(function (b) {
      if (kelimeler.length) { var m = V.normalle(b.baslik + "\n" + Z.metin(b.icerik)); return kelimeler.every(function (k) { return m.indexOf(k) >= 0; }); }
      if (durum.bolum === "yildiz") return b.yildiz;
      return true;
    });
    var s2 = ayar.deger.siralama;
    liste.sort(function (a, b) {
      if (s2 === "ad") return V.karsilastir(belgeAdi(a), belgeAdi(b));
      var x = s2 === "olusturma" ? "olusturma" : "degisme";
      return a[x] < b[x] ? 1 : a[x] > b[x] ? -1 : 0;
    });

    if (!liste.length) {
      if (kelimeler.length) alan.appendChild(V.bosEkran("ara", "Eşleşen belge yok", "“" + V.kisalt(durum.arama, 60) + "” için bir şey bulunamadı.", ["Aramayı temizle", function () { d.aramaTemizle(); }]));
      else if (durum.bolum === "yildiz") alan.appendChild(V.bosEkran("yildizYok", "Yıldızlı belge yok", "Sık açtığınız belgeleri yıldızlayın; burada toplanırlar."));
      else alan.appendChild(V.bosEkran("belge", "İlk belgenizi oluşturun", "Başlık, kalın, eğik, liste ve bağlantıyla yazın. Her şey kendiliğinden kaydedilir; hazır olunca yazdırabilirsiniz.", ["Yeni belge", yeniBelge]));
      return;
    }
    var izgara = ayar.deger.gorunum === "izgara";
    var ul = el("ul", { sinif: "belgeler " + (izgara ? "belge-izgara" : "belge-liste"), ozn: { "aria-label": listeBasligi() } });
    var parca = document.createDocumentFragment();
    liste.forEach(function (b) { parca.appendChild(belgeOgesi(b, izgara)); });
    ul.appendChild(parca);
    alan.appendChild(ul);
    if (s.odakId) { var e = ul.querySelector('.belge-oge[data-id="' + V.cssKacis(s.odakId) + '"] .belge-ac'); if (e) e.focus(); }
  }

  function belgeOgesi(b, izgara) {
    var yildiz = V.simgeDugme(b.yildiz ? "yildiz" : "yildizYok", b.yildiz ? "Yıldızı kaldır" : "Yıldızla", function () { yildizDegistir(b.id); }, { sinif: "dugme dugme-simge yildiz-dugme", ozn: { "aria-pressed": b.yildiz ? "true" : "false" } });
    var daha = V.simgeDugme("daha", "Diğer işlemler", function () { belgeMenusu(daha, b); }, { ozn: { "aria-haspopup": "menu" } });
    var ac = el("button", { sinif: "belge-ac", type: "button", title: "Aç", on: { click: function () { git("#/belge/" + b.id); }, keydown: function (o) { ogeTusu(o, b); } } });
    if (izgara) {
      /* Küçük sayfa önizlemesi: ilk birkaç satır */
      var onizleme = el("div", { sinif: "belge-onizleme zengin-metin", ozn: { "aria-hidden": "true" } });
      onizleme.appendChild(Z.dom(b.icerik.slice(0, 12)));
      ac.appendChild(onizleme);
    }
    ac.appendChild(el("span", { sinif: "belge-ad", metin: V.kisalt(belgeAdi(b), 120) }));
    return el("li", { sinif: "belge-oge", veri: { id: b.id } }, ac,
      el("div", { sinif: "belge-bilgi" },
        el("span", { sinif: "belge-meta" }, V.tarihYaz(b.degisme), el("span", { sinif: "dar-gizle", metin: " · " + sayiYaz(Z.kelimeSayisi(b.icerik)) + " kelime" })),
        yildiz, daha));
  }

  function ogeTusu(o, b) {
    if (o.ctrlKey || o.metaKey || o.altKey) return;
    if (o.key === "Delete") { o.preventDefault(); belgeSil(b.id); }
    else if (/^Arrow/.test(o.key)) {
      var hepsi = Array.prototype.slice.call(d.ana.querySelectorAll(".belge-ac"));
      var i = hepsi.indexOf(o.target), j = null;
      if (o.key === "ArrowDown" || o.key === "ArrowRight") j = i + 1;
      if (o.key === "ArrowUp" || o.key === "ArrowLeft") j = i - 1;
      if (j !== null && hepsi[j]) { o.preventDefault(); hepsi[j].focus(); }
    }
  }

  function belgeMenusu(capa, b) {
    V.acilirMenu(capa, function (kutu, kapat) {
      kutu.appendChild(V.menuOgesi("kalem", "Aç", function () { kapat(false); git("#/belge/" + b.id); }));
      kutu.appendChild(V.menuOgesi("kopya", "Kopyasını oluştur", function () { kapat(false); belgeCogalt(b.id); }));
      kutu.appendChild(V.menuOgesi("indir", "Düz yazı olarak indir (.txt)", function () { kapat(false); metinIndir(b); }));
      kutu.appendChild(el("div", { sinif: "acilir-ayrac" }));
      kutu.appendChild(V.menuOgesi("cop", "Belgeyi sil", function () { kapat(false); belgeSil(b.id); }, { tehlikeli: true }));
    }, { etiket: "Belge işlemleri" });
  }

  /* =========================================================
     6. Belge işlemleri
     ========================================================= */
  function yeniBelge() {
    if (durum.ekran === "belge" && taslak && !taslak.kaydedildi && bosMu(taslak.belge)) { var g = d.ana.querySelector(".belge-baslik"); if (g) g.focus(); return; }
    var b = V.kayitOlustur({ baslik: "", icerik: [], yildiz: durum.bolum === "yildiz" });
    var ac = function () { taslak = { belge: b, kaydedildi: false }; if (durum.arama) d.aramaTemizle(false); git("#/belge/" + b.id); };
    if (taslak) taslakBirak().then(ac); else ac();
  }

  async function yildizDegistir(id) {
    var b = taslak && taslak.belge.id === id ? taslak.belge : belgeler.al(id);
    if (!b) return;
    b.yildiz = !b.yildiz;
    if (taslak && taslak.belge.id === id) {
      degisti(); await zamanla.hemen();
      /* düzenlerken yalnız düğmeyi güncelle; yazı alanı yeniden kurulmasın */
      var dg = d.ana.querySelector(".duzen-ust .yildiz-dugme");
      if (dg) { var e2 = b.yildiz ? "Yıldızı kaldır" : "Yıldızla"; V.temizle(dg).appendChild(V.simge(b.yildiz ? "yildiz" : "yildizYok")); dg.setAttribute("aria-label", e2); dg.title = e2; dg.setAttribute("aria-pressed", b.yildiz ? "true" : "false"); }
      yanMenuCiz();
      return;
    }
    await V.dene(function () { return belgeler.kaydet(b); }, "Belge kaydedilemedi.");
    ciz(durum.ekran === "liste" ? { odakId: id } : {});
    if (durum.ekran === "liste") { var e = d.ana.querySelector('.belge-oge[data-id="' + V.cssKacis(id) + '"] .yildiz-dugme'); if (e) e.focus(); }
  }

  async function belgeCogalt(id) {
    var b = belgeler.al(id);
    if (!b) return;
    var an = V.simdi();
    var yeni = Object.assign(V.kopya(b), { id: V.yeniId(), olusturma: an, degisme: an, baslik: V.kisalt(belgeAdi(b), SINIR.baslik - 10) + " (kopya)", yildiz: false });
    if ((await V.dene(function () { return belgeler.kaydet(yeni); }, "Kopya oluşturulamadı.")) === undefined) return;
    if (durum.ekran === "liste") ciz({ odakId: yeni.id });
    V.bildir("Kopyası oluşturuldu", { geriAl: async function () { await belgeler.sil(yeni.id); if (durum.ekran === "liste") ciz(); } });
  }

  async function belgeSil(id) {
    var b = belgeler.al(id);
    if (!b) return;
    var yedek = V.kopya(b);
    var komsu = null;
    if (durum.ekran === "liste") {
      var hepsi = Array.prototype.slice.call(d.ana.querySelectorAll(".belge-oge"));
      var i = hepsi.findIndex(function (e) { return e.dataset.id === id; });
      komsu = hepsi[i + 1] || hepsi[i - 1];
    }
    if ((await V.dene(function () { return belgeler.sil(id).then(function () { return true; }); }, "Belge silinemedi.")) === undefined) return;
    if (taslak && taslak.belge.id === id) { zamanla.iptal(); taslak = null; }
    if (durum.ekran !== "liste") git("#/"); else ciz({ odakId: komsu ? komsu.dataset.id : null });
    V.bildir("Belge silindi", { geriAl: async function () { await belgeler.geriYaz(yedek); if (durum.ekran === "liste") ciz({ odakId: id }); else ciz(); } });
  }

  /* Düz yazı: başlıklar ve maddeler okunur biçimde */
  function duzYazi(b) {
    var satirlar = [belgeAdi(b), ""];
    var no = 0;
    b.icerik.forEach(function (s) {
      var m = s.c.map(function (r) { return r.a ? r.x + " (" + r.a + ")" : r.x; }).join("");
      if (s.t === "ol") no++; else no = 0;
      if (s.t === "ul") m = "• " + m;
      else if (s.t === "ol") m = no + ". " + m;
      else if (s.t === "q") m = "> " + m;
      else if (s.t === "h1" || s.t === "h2" || s.t === "h3") m = "\n" + m.toLocaleUpperCase("tr");
      satirlar.push(m);
    });
    return satirlar.join("\r\n").replace(/\n/g, "\r\n").replace(/\r\r\n/g, "\r\n") + "\r\n";
  }
  function metinIndir(b) {
    V.dosyaIndir("\ufeff" + duzYazi(b), "voids-docs-" + dosyaAdi(b) + ".txt", "text/plain");
    V.bildir("Belge indirildi");
  }

  async function yazdir() {
    if (!taslak) return;
    await zamanla.hemen();
    var y = document.querySelector(".yazdir-baslik");
    if (y) y.textContent = belgeAdi(taslak.belge);
    document.title = belgeAdi(taslak.belge);
    try { window.print(); } catch (h) { V.bildir("Yazdırma açılamadı. Tarayıcının menüsünden Yazdır'ı seçebilirsiniz.", { tur: "hata" }); }
  }

  /* =========================================================
     7. Belge düzenleme ekranı
     ========================================================= */
  function sayacYenile() {
    if (!taslak || !taslak.sayac || !taslak.duzenleyici) return;
    var model = taslak.duzenleyici.model();
    taslak.sayac.textContent = sayiYaz(Z.kelimeSayisi(model)) + " kelime · " + sayiYaz(Z.uzunluk(model)) + " harf";
  }

  function belgeEkrani(ana) {
    var b = taslak.belge;
    document.title = belgeAdi(b) + " · Void's Docs";
    var gosterge = V.kayitGostergesi();
    var eski = taslak.gosterge ? taslak.gosterge.durum() : "bos";
    taslak.gosterge = gosterge;
    if (eski === "kaydedildi") gosterge.kaydedildi(); else if (zamanla.bekliyorMu()) gosterge.kaydediliyor();

    var baslik = el("input", { sinif: "belge-baslik", type: "text", value: b.baslik, placeholder: "Adsız belge", maxLength: SINIR.baslik, autocomplete: "off", ozn: { "aria-label": "Belgenin adı" } });
    var yazdirBaslik = el("h1", { sinif: "yazdir-baslik", metin: belgeAdi(b), ozn: { "aria-hidden": "true" } });
    baslik.addEventListener("input", function () {
      b.baslik = baslik.value;
      document.title = belgeAdi(b) + " · Void's Docs";
      yazdirBaslik.textContent = belgeAdi(b);
      degisti();
    });

    var duzenleyici = Z.duzenleyici({ model: b.icerik, etiket: "Belgenin metni", yerTutucu: "Yazmaya başlayın… Satır başında # başlık, - liste yapar.", sinir: SINIR.icerik, degisince: degisti });
    taslak.duzenleyici = duzenleyici;
    baslik.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); duzenleyici.odakla(); } });

    var yildizD = V.simgeDugme(b.yildiz ? "yildiz" : "yildizYok", b.yildiz ? "Yıldızı kaldır" : "Yıldızla", function () { yildizDegistir(b.id); }, { sinif: "dugme dugme-simge yildiz-dugme", ozn: { "aria-pressed": b.yildiz ? "true" : "false" } });
    var daha = V.simgeDugme("daha", "Diğer işlemler", function () {
      V.acilirMenu(daha, function (kutu, kapat) {
        kutu.appendChild(V.menuOgesi("yazdir", "Yazdır", function () { kapat(false); yazdir(); }));
        kutu.appendChild(V.menuOgesi("indir", "Düz yazı olarak indir (.txt)", async function () { kapat(false); await zamanla.hemen(); taslak.belge.icerik = duzenleyici.model(); metinIndir(taslak.belge); }));
        kutu.appendChild(V.menuOgesi("kopya", "Kopyasını oluştur", async function () { kapat(false); await zamanla.hemen(); if (taslak.kaydedildi) belgeCogalt(b.id); else V.bildir("Boş belgenin kopyası oluşturulamaz."); }));
        kutu.appendChild(el("div", { sinif: "acilir-ayrac" }));
        kutu.appendChild(V.menuOgesi("cop", "Belgeyi sil", async function () {
          kapat(false); await zamanla.hemen();
          if (!taslak.kaydedildi) { zamanla.iptal(); taslak = null; git("#/"); return; }
          belgeSil(b.id);
        }, { tehlikeli: true }));
      }, { etiket: "Belge işlemleri" });
    }, { ozn: { "aria-haspopup": "menu" } });

    var ust = el("div", { sinif: "duzen-ust" },
      el("div", { sinif: "duzen-satir" },
        V.simgeDugme("sol", "Belgelere dön", function () { git("#/"); }, { sinif: "dugme dugme-simge geri-dugme" }),
        baslik, yildizD, gosterge.eleman,
        el("button", { sinif: "dugme dugme-kucuk yazdir-dugme", type: "button", title: "Yazdır (Ctrl+P)", on: { click: yazdir } }, V.simge("yazdir", 18), el("span", { sinif: "dar-gizle", metin: "Yazdır" })),
        daha),
      duzenleyici.araclar);

    var sayac = el("span", { sinif: "belge-sayac" });
    var bilgi = el("span", { sinif: "belge-kayit-bilgi", metin: taslak.kaydedildi ? "Son kayıt: " + V.tarihYaz(b.degisme) : "Henüz kaydedilmedi" });
    taslak.sayac = sayac; taslak.bilgi = bilgi;

    ana.appendChild(el("div", { sinif: "belge-duzen" }, ust,
      el("div", { sinif: "belge-kagit" }, yazdirBaslik, duzenleyici.eleman),
      el("div", { sinif: "belge-alt-bilgi" }, sayac, bilgi)));
    sayacYenile();
    anaHatlariCiz();
    if (!taslak.kaydedildi && bosMu(b)) baslik.focus();
  }

  /* =========================================================
     8. Kısayollar ve başlangıç
     ========================================================= */
  var KISAYOLLAR = [
    { tus: "n", aciklama: "Yeni belge", calis: yeniBelge },
    { tus: "/", aciklama: "Belgelerde ara", gosterim: "/ / Ctrl+K", calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "k", ctrl: true, calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "s", ctrl: true, aciklama: "Kaydet", calis: async function () {
      if (durum.ekran === "belge" && taslak) { await zamanla.hemen(); if (!taslak.kaydedildi) V.bildir("Boş belge kaydedilmez. Bir ad ya da metin yazın."); }
      else V.bildir("Belgeler kendiliğinden kaydedilir.");
    } },
    { tus: "p", ctrl: true, aciklama: "Belgeyi yazdır (belge açıkken)", kosul: function () { return durum.ekran === "belge"; }, calis: yazdir },
    { tus: "z", ctrl: true, yazidaDegil: true, aciklama: "Son işlemi geri al", calis: function () { if (!V.sonGeriAl()) V.bildir("Geri alınacak işlem yok."); } },
    { tus: "t", aciklama: "Koyu / açık tema", calis: function () { V.tema.degistir(); } },
    { tus: "?", aciklama: "Bu listeyi göster", gosterim: "?", calis: function () { V.kisayolPenceresi(KISAYOLLAR); } },
    { tus: "y1", yalnizGoster: true, aciklama: "Yazarken: kalın / eğik", gosterim: "Ctrl+B / Ctrl+I", calis: function () {} },
    { tus: "y2", yalnizGoster: true, aciklama: "Yazarken: bağlantı", gosterim: "Ctrl+K", calis: function () {} },
    { tus: "y3", yalnizGoster: true, aciklama: "Yazarken: başlık 1–3 / normal yazı", gosterim: "Ctrl+Alt+1 / Ctrl+Alt+0", calis: function () {} },
    { tus: "y4", yalnizGoster: true, aciklama: "Yazarken: madde / numaralı liste", gosterim: "Ctrl+Shift+8 / Ctrl+Shift+7", calis: function () {} },
    { tus: "y5", yalnizGoster: true, aciklama: "Yazarken: biçimi temizle", gosterim: "Ctrl+\\", calis: function () {} },
    { tus: "y6", yalnizGoster: true, aciklama: "Yazarken: geri al / yinele", gosterim: "Ctrl+Z / Ctrl+Y", calis: function () {} }
  ];

  async function hepsiniYukle() { await belgeler.yukle(); await ayar.yukle(); }

  async function basla() {
    var gorunumDugme = V.simgeDugme("izgara", "");
    function gorunumYenile() {
      var izgara = ayar.deger.gorunum === "izgara";
      var e = izgara ? "Liste görünümü" : "Izgara görünümü";
      V.temizle(gorunumDugme).appendChild(V.simge(izgara ? "satirlar" : "izgara"));
      gorunumDugme.title = e; gorunumDugme.setAttribute("aria-label", e);
    }
    gorunumDugme.classList.add("genis-ekran");
    gorunumDugme.addEventListener("click", function () { ayar.deger.gorunum = ayar.deger.gorunum === "izgara" ? "liste" : "izgara"; ayar.kaydet(); gorunumYenile(); if (durum.ekran === "liste") ciz(); else git("#/"); });
    d = V.kabukBaglan({
      hesap: "Belgelerin",
      kisayollar: KISAYOLLAR, ustDugmeler: [gorunumDugme], yeni: yeniBelge,
      aramada: function (m) {
        durum.arama = m;
        if (m && durum.ekran !== "liste") { git("#/"); return; }
        if (durum.ekran === "liste") ciz();
      },
      aramaEnter: function () { var ilk = d.ana.querySelector(".belge-ac"); if (ilk) ilk.focus(); }
    });
    await V.tema.baslat();
    try { await hepsiniYukle(); } catch (h) { V.acilisHatasi(d.ana, "Belgeler", h); return; }
    gorunumYenile();
    window.addEventListener("hashchange", function () { goster(); });
    window.addEventListener("pagehide", function () { if (zamanla.bekliyorMu()) zamanla.hemen(); });
    window.addEventListener("beforeprint", function () { if (taslak) { var y = document.querySelector(".yazdir-baslik"); if (y) y.textContent = belgeAdi(taslak.belge); } });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden" && zamanla.bekliyorMu()) zamanla.hemen(); });
    await goster();
    V.disariyiDinle({
      yukle: hepsiniYukle, ciz: function () { gorunumYenile(); return goster(); }, yanCiz: yanMenuCiz,
      taslak: function () { return taslak && { kayit: taslak.belge, koleksiyon: belgeler, yeni: !taslak.kaydedildi }; },
      birak: function () { taslak = null; },
      bekliyor: function () { return zamanla.bekliyorMu(); }
    });
    document.documentElement.dataset.hazir = "1";
  }

  window.VoidDocs = {
    belgeler: belgeler, ayar: ayar, durum: durum, ciz: ciz, goster: goster, yedekDogrula: yedekDogrula,
    taslak: function () { return taslak; }, bekleyenKayit: function () { return zamanla.hemen(); }, duzYazi: duzYazi
  };
  basla();
})();
