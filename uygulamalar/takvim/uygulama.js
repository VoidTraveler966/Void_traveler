/* =========================================================
   Void's Calendar — uygulama.js
   Ay, hafta ve gün görünümü; etkinlik ekleme, renk, tekrar eden
   etkinlik (günlük, haftalık, aylık, yıllık). Hafta pazartesi başlar.

   Kayıt anahtarları (hepsi depo.js üzerinden):
     takvim:etkinlik:<id>   her etkinlik (ya da tekrar serisi) ayrı kayıt
     takvim:ayarlar         son kullanılan görünüm
     ortak:tema             koyu/açık tema
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var el = V.el;

  var UYGULAMA = "voids-takvim";
  var ONEK = "takvim:etkinlik:";
  var ANAHTAR_AYAR = "takvim:ayarlar";
  var SINIR = { baslik: 200, not: 2000, yer: 200, haric: 500 };
  var TEKRARLAR = [["yok", "Tekrar yok"], ["gunluk", "Her gün"], ["haftalik", "Her hafta"], ["aylik", "Her ay"], ["yillik", "Her yıl"]];
  var AY_HUCRE_EN_COK = 3;

  /* ---------- Doğrulama ---------- */
  function etkinlikTemizle(v) {
    var k = V.kayitIskeleti(v);
    if (!k || !V.gunGecerliMi(v.tarih)) return null;
    var tumGun = v.tumGun === true || !V.saatGecerliMi(v.baslangic) || !V.saatGecerliMi(v.bitis);
    var t = v.tekrar && typeof v.tekrar === "object" ? v.tekrar : {};
    var tur = TEKRARLAR.some(function (x) { return x[0] === t.tur; }) ? t.tur : "yok";
    var gunler = Array.isArray(t.gunler) ? t.gunler.filter(function (g, i, a) { return Number.isInteger(g) && g >= 0 && g <= 6 && a.indexOf(g) === i; }).sort() : [];
    return Object.assign(k, {
      baslik: V.metinAl(v.baslik, SINIR.baslik),
      tarih: v.tarih,
      tumGun: tumGun,
      baslangic: tumGun ? null : v.baslangic,
      bitis: tumGun ? null : (v.bitis > v.baslangic ? v.bitis : v.baslangic),
      renk: V.renkGecerli(v.renk) === "varsayilan" ? "lacivert" : V.renkGecerli(v.renk),
      yer: V.metinAl(v.yer, SINIR.yer),
      not: V.metinAl(v.not, SINIR.not),
      tekrar: {
        tur: tur,
        aralik: Number.isInteger(t.aralik) && t.aralik >= 1 && t.aralik <= 99 ? t.aralik : 1,
        gunler: tur === "haftalik" ? gunler : [],
        bitis: V.gunGecerliMi(t.bitis) && t.bitis >= v.tarih ? t.bitis : null
      },
      haric: Array.isArray(v.haric) ? v.haric.filter(V.gunGecerliMi).slice(0, SINIR.haric) : []
    });
  }

  var etkinlikler = V.koleksiyon(ONEK, etkinlikTemizle);
  var ayar = V.ayarlar(ANAHTAR_AYAR, { gorunum: "ay" }, function (v) { return { gorunum: ["ay", "hafta", "gun"].indexOf(v.gorunum) >= 0 ? v.gorunum : "ay" }; });

  function yedekDogrula(anahtar, veri) {
    if (anahtar === ANAHTAR_AYAR) return ayar.dogrula(anahtar, veri);
    if (anahtar.indexOf(ONEK) === 0) return etkinlikler.dogrula(anahtar, veri);
    return null;
  }

  var durum = { odak: V.bugun(), mini: null, arama: "" };
  var d = {};

  /* =========================================================
     1. Tekrar hesabı
     ========================================================= */
  function gunFarki(a, b) { return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000); }

  /* Etkinliğin [bas, son] aralığındaki günleri ("YYYY-MM-DD") */
  function olusumlar(e, bas, son) {
    var b = V.gunCoz(e.tarih);
    if (!b) return [];
    var t = e.tekrar;
    var tekrarSonu = t.bitis ? V.gunCoz(t.bitis) : null;
    var sonu = tekrarSonu && tekrarSonu < son ? tekrarSonu : son;
    var sonuc = [];
    var N = t.aralik || 1;
    var guvenlik = 0;
    function ekle(g) { if (g >= b && g >= bas && g <= sonu) sonuc.push(V.gunAnahtari(g)); }

    if (sonu < b) return [];
    if (t.tur === "yok") { if (b >= bas && b <= son) sonuc.push(e.tarih); }
    else if (t.tur === "gunluk") {
      var k = Math.max(0, Math.ceil(gunFarki(bas, b) / N));
      for (var g = V.gunEkle(b, k * N); g <= sonu && guvenlik++ < 1000; g = V.gunEkle(g, N)) ekle(g);
    } else if (t.tur === "haftalik") {
      var gunler = t.gunler.length ? t.gunler : [V.haftaGunu(b)];
      var hb = V.haftaBasi(b);
      var w = Math.max(0, Math.floor(gunFarki(V.haftaBasi(bas), hb) / 7));
      w = w - (w % N);
      for (; V.gunEkle(hb, w * 7) <= sonu && guvenlik++ < 1000; w += N) {
        gunler.forEach(function (gn) { ekle(V.gunEkle(hb, w * 7 + gn)); });
      }
    } else if (t.tur === "aylik" || t.tur === "yillik") {
      var adim = t.tur === "aylik" ? N : 12 * N;
      var gun = b.getDate();
      var ayFarki = (bas.getFullYear() - b.getFullYear()) * 12 + bas.getMonth() - b.getMonth();
      var i = Math.max(0, Math.floor(ayFarki / adim));
      for (; guvenlik++ < 1000; i++) {
        var ilk = new Date(b.getFullYear(), b.getMonth() + i * adim, 1);
        if (ilk > sonu) break;
        var aday = new Date(ilk.getFullYear(), ilk.getMonth(), gun);
        if (aday.getMonth() === ilk.getMonth()) ekle(aday); /* 31 ya da 29 Şubat olmayan ay/yıl atlanır */
      }
    }
    if (e.haric.length) sonuc = sonuc.filter(function (x) { return e.haric.indexOf(x) < 0; });
    return sonuc;
  }

  /* Aralıktaki günlere göre etkinlik haritası: "YYYY-MM-DD" -> [etkinlik] (sıralı) */
  function gunHaritasi(bas, son) {
    var h = new Map();
    etkinlikler.hepsi().forEach(function (e) {
      olusumlar(e, bas, son).forEach(function (g) {
        if (!h.has(g)) h.set(g, []);
        h.get(g).push(e);
      });
    });
    h.forEach(function (liste) { liste.sort(etkSirasi); });
    return h;
  }

  function etkSirasi(a, b) {
    if (a.tumGun !== b.tumGun) return a.tumGun ? -1 : 1;
    if (!a.tumGun && a.baslangic !== b.baslangic) return a.baslangic < b.baslangic ? -1 : 1;
    return V.karsilastir(a.baslik, b.baslik);
  }

  function sonrakiOlusum(e) {
    var bugun = V.bugun();
    var liste = olusumlar(e, bugun, V.gunEkle(bugun, 800));
    if (liste.length) return liste[0];
    var tum = olusumlar(e, V.gunCoz(e.tarih), V.gunEkle(bugun, 1));
    return tum.length ? tum[tum.length - 1] : e.tarih;
  }

  function dakika(s) { var p = s.split(":"); return +p[0] * 60 + +p[1]; }
  function saatMetni(e) { return e.tumGun ? "Tüm gün" : e.baslangic + "–" + e.bitis; }
  function adi(e) { return e.baslik.trim() || "(Başlıksız)"; }

  /* =========================================================
     2. Görünüm aralıkları ve başlık
     ========================================================= */
  function darEkran() { return !!(window.matchMedia && window.matchMedia("(max-width: 700px)").matches); }

  function aralik() {
    var o = durum.odak;
    if (ayar.deger.gorunum === "ay") { var ilk = new Date(o.getFullYear(), o.getMonth(), 1); var bas = V.haftaBasi(ilk); return { bas: bas, son: V.gunEkle(bas, 41) }; }
    if (ayar.deger.gorunum === "hafta") { var hb = V.haftaBasi(o); return { bas: hb, son: V.gunEkle(hb, 6) }; }
    return { bas: o, son: o };
  }

  function baslikMetni() {
    var o = durum.odak, g = ayar.deger.gorunum;
    if (g === "ay") return V.AYLAR[o.getMonth()] + " " + o.getFullYear();
    if (g === "gun") return V.gunYaz(o, true);
    var a = aralik();
    if (a.bas.getMonth() === a.son.getMonth()) return a.bas.getDate() + "–" + a.son.getDate() + " " + V.AYLAR[a.son.getMonth()] + " " + a.son.getFullYear();
    return a.bas.getDate() + " " + V.AYLAR[a.bas.getMonth()] + (a.bas.getFullYear() !== a.son.getFullYear() ? " " + a.bas.getFullYear() : "") + " – " + a.son.getDate() + " " + V.AYLAR[a.son.getMonth()] + " " + a.son.getFullYear();
  }

  function kaydir(yon) {
    var g = ayar.deger.gorunum;
    durum.odak = g === "ay" ? V.ayEkle(durum.odak, yon) : V.gunEkle(durum.odak, g === "hafta" ? 7 * yon : yon);
    durum.mini = null;
    ciz();
  }

  function gorunumSec(g) { ayar.deger.gorunum = g; ayar.kaydet(); ciz(); }

  /* =========================================================
     3. Çizim
     ========================================================= */
  function ciz() {
    yanMenuCiz();
    var ana = V.temizle(d.ana);
    V.kalicilikUyarisi(ana);
    if (durum.arama.trim()) { aramaCiz(ana); return; }
    document.title = baslikMetni() + " · Void's Calendar";

    var sekme = el("div", { sinif: "sekmeler", ozn: { role: "group", "aria-label": "Görünüm" } },
      [["ay", "Ay", "A"], ["hafta", "Hafta", "H"], ["gun", "Gün", "G"]].map(function (s) {
        return el("button", { sinif: "dugme", type: "button", metin: s[1], title: s[1] + " görünümü (" + s[2] + ")", ozn: { "aria-pressed": ayar.deger.gorunum === s[0] ? "true" : "false" }, on: { click: function () { gorunumSec(s[0]); } } });
      }));
    ana.appendChild(el("div", { sinif: "takvim-ust" },
      el("h1", { metin: baslikMetni(), ozn: { "aria-live": "polite" } }),
      el("div", { sinif: "gezinti" },
        V.simgeDugme("sol", "Önceki (←)", function () { kaydir(-1); }),
        el("button", { sinif: "dugme dugme-kucuk", type: "button", metin: "Bugün", title: "Bugüne git (B)", on: { click: function () { durum.odak = V.bugun(); durum.mini = null; ciz(); } } }),
        V.simgeDugme("sag", "Sonraki (→)", function () { kaydir(1); })),
      sekme,
      el("button", { sinif: "dugme dugme-ana genis-ekran", type: "button", on: { click: function () { yeniEtkinlik(durum.odak); } } }, V.simge("arti", 20), "Etkinlik")));

    var a = aralik();
    var harita = gunHaritasi(a.bas, a.son);
    if (ayar.deger.gorunum === "ay") ana.appendChild(ayCiz(a, harita));
    else if (ayar.deger.gorunum === "hafta" && darEkran()) ana.appendChild(gundemCiz(a, harita));
    else ana.appendChild(saatCiz(a, harita));

    if (!etkinlikler.boyut()) {
      ana.appendChild(el("div", { sinif: "yakinda-serit", stil: { "margin-top": "16px" } }, V.simge("bilgi", 20),
        el("span", { metin: "Henüz etkinlik yok. Bir güne tıklayın ya da N tuşuna basın. Tekrar eden etkinlikler için pencerede “Tekrar” seçin." })));
    }
    var k = ana.querySelector(".saat-kaydir");
    if (k) {
      var simdi = new Date();
      var hedefSaat = ayar.deger.gorunum !== "ay" && +V.haftaBasi(simdi) <= +a.son ? Math.max(0, simdi.getHours() - 1) : 7;
      k.scrollTop = hedefSaat * 48;
    }
  }

  function cipOlustur(e, gun, tam) {
    var b = el("button", {
      sinif: "etk-cip" + (e.tumGun ? " tum-gun" : ""), type: "button",
      ozn: { "aria-label": adi(e) + ", " + saatMetni(e) + (e.tekrar.tur !== "yok" ? ", tekrar eden" : "") },
      on: { click: function (o) { o.stopPropagation(); etkinlikPenceresi(e, gun); } }
    }, e.tumGun ? null : el("span", { sinif: "nokta" }), e.tumGun ? null : el("span", { sinif: "etk-saat", metin: e.baslangic }),
      el("span", { sinif: "etk-ad", metin: tam ? adi(e) : V.kisalt(adi(e), 60) }),
      e.tekrar.tur !== "yok" ? V.simge("tekrar", 12) : null);
    b.style.setProperty("--etk-renk", "var(--nokta-" + e.renk + ")");
    return b;
  }

  function ayCiz(a, harita) {
    var kap = el("div", { sinif: "ay", ozn: { role: "grid", "aria-label": baslikMetni() } });
    kap.appendChild(el("div", { sinif: "ay-gunler", ozn: { role: "row" } }, V.GUNLER_KISA.map(function (g, i) { return el("div", { metin: g, title: V.GUNLER[i], ozn: { role: "columnheader" } }); })));
    var izgara = el("div", { sinif: "ay-izgara" });
    var bugun = V.gunAnahtari(V.bugun());
    for (var i = 0; i < 42; i++) {
      (function (gun) {
        var anahtar = V.gunAnahtari(gun);
        var liste = harita.get(anahtar) || [];
        var hucre = el("div", {
          sinif: "ay-hucre" + (gun.getMonth() !== durum.odak.getMonth() ? " diger-ay" : "") + (anahtar === bugun ? " bugun" : ""),
          veri: { gun: anahtar }, ozn: { role: "gridcell" },
          on: { click: function () { yeniEtkinlik(gun); } }
        });
        hucre.appendChild(el("button", {
          sinif: "gun-no", type: "button", metin: String(gun.getDate()),
          ozn: { "aria-label": V.gunYaz(gun, true) + (liste.length ? ", " + liste.length + " etkinlik" : "") + ". Günü aç" },
          on: { click: function (o) { o.stopPropagation(); durum.odak = gun; gorunumSec("gun"); } }
        }));
        liste.slice(0, AY_HUCRE_EN_COK).forEach(function (e) { hucre.appendChild(cipOlustur(e, anahtar)); });
        if (liste.length > AY_HUCRE_EN_COK) {
          hucre.appendChild(el("button", { sinif: "daha-fazla", type: "button", metin: "+" + (liste.length - AY_HUCRE_EN_COK) + " daha", on: { click: function (o) { o.stopPropagation(); durum.odak = gun; gorunumSec("gun"); } } }));
        }
        izgara.appendChild(hucre);
      })(V.gunEkle(a.bas, i));
    }
    kap.appendChild(izgara);
    return kap;
  }

  function gunBasligi(gun, tiklanir) {
    var bugun = +gun === +V.bugun();
    return el("button", {
      sinif: "gun-basligi" + (bugun ? " bugun" : ""), type: "button",
      ozn: { "aria-label": V.gunYaz(gun, true) }, disabled: !tiklanir,
      on: { click: function () { durum.odak = gun; gorunumSec("gun"); } }
    }, el("small", { metin: V.GUNLER_KISA[V.haftaGunu(gun)] }), el("b", { metin: String(gun.getDate()) }));
  }

  /* Hafta ya da gün: saat ızgarası */
  function saatCiz(a, harita) {
    var gunler = [];
    for (var g = a.bas; g <= a.son; g = V.gunEkle(g, 1)) gunler.push(g);
    var kap = el("div", { sinif: "saat-kap" });
    kap.style.setProperty("--sutun", String(gunler.length));
    kap.appendChild(el("div", { sinif: "saat-baslik" }, el("div"), gunler.map(function (g) { return gunBasligi(g, gunler.length > 1); })));
    var tumGun = el("div", { sinif: "tum-gun-satiri" }, el("div", { sinif: "etiket", metin: "tüm gün" }));
    gunler.forEach(function (g) {
      var k = V.gunAnahtari(g);
      tumGun.appendChild(el("div", null, (harita.get(k) || []).filter(function (e) { return e.tumGun; }).map(function (e) { return cipOlustur(e, k, true); })));
    });
    kap.appendChild(tumGun);

    var izgara = el("div", { sinif: "saat-izgara" });
    var etiketler = el("div", { sinif: "saat-etiketleri", ozn: { "aria-hidden": "true" } });
    for (var s = 0; s < 24; s++) etiketler.appendChild(el("div", { metin: (s < 10 ? "0" : "") + s + ":00" }));
    izgara.appendChild(etiketler);
    var simdi = new Date();
    gunler.forEach(function (g) {
      var k = V.gunAnahtari(g);
      var sutun = el("div", { sinif: "gun-sutunu" + (+g === +V.bugun() ? " bugun" : ""), veri: { gun: k }, ozn: { "aria-label": V.gunYaz(g, true) } });
      sutun.addEventListener("click", function (o) {
        if (o.target !== sutun) return;
        var saat = Math.max(0, Math.min(23, Math.floor((o.offsetY || 0) / 48)));
        yeniEtkinlik(g, (saat < 10 ? "0" : "") + saat + ":00");
      });
      yerlestir((harita.get(k) || []).filter(function (e) { return !e.tumGun; })).forEach(function (y) {
        var e = y.e;
        var ust = dakika(e.baslangic), alt = dakika(e.bitis);
        var blok = el("button", {
          sinif: "etk-blok", type: "button",
          ozn: { "aria-label": adi(e) + ", " + saatMetni(e) },
          stil: { top: (ust / 60 * 48) + "px", height: Math.max(22, (alt - ust) / 60 * 48 - 2) + "px", left: "calc(" + (y.sira * 100 / y.toplam) + "% + 2px)", width: "calc(" + (100 / y.toplam) + "% - 4px)" },
          on: { click: function (o) { o.stopPropagation(); etkinlikPenceresi(e, k); } }
        }, el("b", { metin: adi(e) }), el("span", { metin: saatMetni(e) + (e.yer ? " · " + e.yer : "") }));
        blok.style.setProperty("--etk-renk", "var(--nokta-" + e.renk + ")");
        sutun.appendChild(blok);
      });
      if (k === V.gunAnahtari(simdi)) sutun.appendChild(el("div", { sinif: "simdi-cizgisi", stil: { top: ((simdi.getHours() * 60 + simdi.getMinutes()) / 60 * 48) + "px" } }));
      izgara.appendChild(sutun);
    });
    kap.appendChild(el("div", { sinif: "saat-kaydir" }, izgara));
    return kap;
  }

  /* Çakışan etkinlikleri yan yana dizer: her biri için {e, sira, toplam} */
  function yerlestir(liste) {
    var sonuc = [], kume = [], kumeSonu = -1;
    function kumeyiBitir() {
      var seritler = [];
      kume.forEach(function (y) {
        var b = dakika(y.e.baslangic);
        var i = seritler.findIndex(function (son) { return son <= b; });
        if (i < 0) { i = seritler.length; seritler.push(0); }
        seritler[i] = dakika(y.e.bitis);
        y.sira = i;
      });
      kume.forEach(function (y) { y.toplam = seritler.length; sonuc.push(y); });
      kume = [];
    }
    liste.forEach(function (e) {
      var b = dakika(e.baslangic), s = Math.max(dakika(e.bitis), b + 20);
      if (kume.length && b >= kumeSonu) { kumeyiBitir(); kumeSonu = -1; }
      kume.push({ e: e });
      kumeSonu = Math.max(kumeSonu, s);
    });
    if (kume.length) kumeyiBitir();
    return sonuc;
  }

  /* Telefonda hafta: gün gün liste */
  function gundemCiz(a, harita) {
    var kap = el("div", { sinif: "gundem" });
    for (var g = a.bas; g <= a.son; g = V.gunEkle(g, 1)) {
      (function (gun) {
        var k = V.gunAnahtari(gun);
        var liste = harita.get(k) || [];
        kap.appendChild(el("section", { sinif: "gundem-gun" + (+gun === +V.bugun() ? " bugun" : "") },
          el("h2", null, el("span", { metin: V.gunYaz(gun) }), V.simgeDugme("arti", "Bu güne etkinlik ekle", function () { yeniEtkinlik(gun); })),
          liste.length ? liste.map(function (e) { return cipOlustur(e, k, true); }) : el("div", { sinif: "bos-gun", metin: "Etkinlik yok" })));
      })(g);
    }
    return kap;
  }

  /* ---------- Yan menü: küçük takvim ve yaklaşanlar ---------- */
  function yanMenuCiz() {
    var kap = V.temizle(d.yan);
    var m = durum.mini || new Date(durum.odak.getFullYear(), durum.odak.getMonth(), 1);
    var ilk = new Date(m.getFullYear(), m.getMonth(), 1);
    var bas = V.haftaBasi(ilk);
    var harita = gunHaritasi(bas, V.gunEkle(bas, 41));
    var izgara = el("div", { sinif: "mini-izgara" }, V.GUNLER_KISA.map(function (g) { return el("small", { metin: g.charAt(0), ozn: { "aria-hidden": "true" } }); }));
    var bugunK = V.gunAnahtari(V.bugun()), odakK = V.gunAnahtari(durum.odak);
    for (var i = 0; i < 42; i++) {
      (function (gun) {
        var k = V.gunAnahtari(gun);
        izgara.appendChild(el("button", {
          sinif: "mini-gun" + (gun.getMonth() !== m.getMonth() ? " diger" : "") + (k === bugunK ? " bugun" : "") + (k === odakK ? " secili" : "") + (harita.has(k) ? " dolu" : ""),
          type: "button", metin: String(gun.getDate()), ozn: { "aria-label": V.gunYaz(gun, true) + (harita.has(k) ? ", etkinlik var" : "") },
          on: { click: function () { durum.odak = gun; durum.mini = null; if (d.cekmece.acikMi()) d.cekmece.kapat(false); if (durum.arama) d.aramaTemizle(false); ciz(); } }
        }));
      })(V.gunEkle(bas, i));
    }
    kap.appendChild(el("div", { sinif: "mini" },
      el("div", { sinif: "mini-ust" },
        V.simgeDugme("sol", "Önceki ay", function () { durum.mini = V.ayEkle(ilk, -1); yanMenuCiz(); }),
        el("span", { metin: V.AYLAR[m.getMonth()] + " " + m.getFullYear() }),
        V.simgeDugme("sag", "Sonraki ay", function () { durum.mini = V.ayEkle(ilk, 1); yanMenuCiz(); })),
      izgara));

    /* Yaklaşan 7 gün */
    var bugun = V.bugun();
    var yaklasan = gunHaritasi(bugun, V.gunEkle(bugun, 6));
    var liste = el("div", { sinif: "yaklasan" });
    var sayi = 0;
    Array.from(yaklasan.keys()).sort().forEach(function (k) {
      yaklasan.get(k).forEach(function (e) {
        if (sayi++ >= 8) return;
        var c = cipOlustur(e, k, true);
        c.insertBefore(el("span", { sinif: "etk-saat", metin: V.kisaGunYaz(V.gunCoz(k)) + " · " }), c.querySelector(".etk-ad"));
        liste.appendChild(c);
      });
    });
    kap.appendChild(el("div", { sinif: "yan-baslik", metin: "Önümüzdeki 7 gün" }));
    kap.appendChild(sayi ? liste : el("p", { sinif: "kucuk-yazi", stil: { padding: "0 16px" }, metin: "Yaklaşan etkinlik yok." }));
    V.yedekMenusu(kap, { uygulama: UYGULAMA, onekler: [ONEK, ANAHTAR_AYAR], dosyaAdi: "voids-calendar", dogrula: yedekDogrula, kisayollar: KISAYOLLAR, sonra: async function () { await etkinlikler.yukle(); await ayar.yukle(); ciz(); } });
  }

  /* ---------- Arama ---------- */
  function aramaCiz(ana) {
    var kelimeler = V.normalle(durum.arama).split(/\s+/).filter(Boolean);
    var bulunan = etkinlikler.hepsi().filter(function (e) {
      var m = V.normalle(e.baslik + "\n" + e.yer + "\n" + e.not);
      return kelimeler.every(function (k) { return m.indexOf(k) >= 0; });
    }).map(function (e) { return { e: e, gun: sonrakiOlusum(e) }; }).sort(function (a, b) { return a.gun < b.gun ? -1 : 1; });
    ana.appendChild(el("div", { sinif: "bolum-baslik" }, el("h1", { metin: "Arama sonuçları" })));
    if (!bulunan.length) { ana.appendChild(V.bosEkran("ara", "Eşleşen etkinlik yok", "“" + V.kisalt(durum.arama, 60) + "” için bir şey bulunamadı.", ["Aramayı temizle", function () { d.aramaTemizle(); }])); return; }
    ana.appendChild(el("ul", { sinif: "arama-sonuc" }, bulunan.map(function (x) {
      var c = cipOlustur(x.e, x.gun, true);
      c.insertBefore(el("span", { sinif: "etk-saat", metin: V.kisaGunYaz(V.gunCoz(x.gun)) + " · " }), c.querySelector(".etk-ad"));
      return el("li", null, c);
    })));
  }

  /* =========================================================
     4. Etkinlik penceresi
     ========================================================= */
  var acik = false;

  function sonrakiSaat() {
    var s = new Date();
    var saat = Math.min(22, s.getHours() + 1);
    return (saat < 10 ? "0" : "") + saat + ":00";
  }
  function saatEkle(s, dk) {
    var t = Math.min(23 * 60 + 59, dakika(s) + dk);
    var sa = Math.floor(t / 60), d2 = t % 60;
    return (sa < 10 ? "0" : "") + sa + ":" + (d2 < 10 ? "0" : "") + d2;
  }

  function yeniEtkinlik(gun, saat) {
    if (acik) return;
    var bas = saat || (+gun === +V.bugun() ? sonrakiSaat() : "09:00");
    etkinlikPenceresi(V.kayitOlustur({
      baslik: "", tarih: V.gunAnahtari(gun), tumGun: false, baslangic: bas, bitis: saatEkle(bas, 60), renk: "lacivert", yer: "", not: "",
      tekrar: { tur: "yok", aralik: 1, gunler: [], bitis: null }, haric: []
    }), null, true);
  }

  function etkinlikPenceresi(kayit, olusumGunu, yeni) {
    if (acik) return;
    acik = true;
    var t = V.kopya(kayit);

    var baslik = el("input", { sinif: "alan", type: "text", maxLength: SINIR.baslik, value: t.baslik, placeholder: "Örn. Veli toplantısı", autocomplete: "off" });
    var tarih = el("input", { sinif: "alan", type: "date", value: !yeni && olusumGunu ? olusumGunu : t.tarih });
    var tumGun = el("input", { sinif: "kutucuk", type: "checkbox", checked: t.tumGun });
    var bas = el("input", { sinif: "alan", type: "time", value: t.baslangic || "09:00", step: 300 });
    var bit = el("input", { sinif: "alan", type: "time", value: t.bitis || "10:00", step: 300 });
    var saatler = el("div", { sinif: "satir-duzen" }, V.alan("Başlangıç", bas), V.alan("Bitiş", bit));
    function saatGoster() { saatler.hidden = tumGun.checked; }
    tumGun.addEventListener("change", saatGoster);
    bas.addEventListener("change", function () {
      if (V.saatGecerliMi(bas.value) && (!V.saatGecerliMi(bit.value) || bit.value <= bas.value)) bit.value = saatEkle(bas.value, 60);
    });

    var renk = t.renk;
    var renkDugme = el("button", { sinif: "renk-dugmesi", type: "button", ozn: { "aria-haspopup": "menu" } });
    function renkGoster() { renkDugme.style.background = "var(--nokta-" + renk + ")"; renkDugme.setAttribute("aria-label", "Renk: " + V.RENK_ADLARI[renk]); renkDugme.title = "Renk: " + V.RENK_ADLARI[renk]; }
    renkDugme.addEventListener("click", function () {
      V.acilirMenu(renkDugme, function (kutu, kapat) {
        kutu.appendChild(V.renkIzgarasi(renk, function (r) { renk = r; renkGoster(); kapat(); }, { nokta: true, varsayilansiz: true, etiket: "Etkinlik rengi" }));
      }, { etiket: "Renk seç", yatay: true });
    });
    renkGoster();

    var tekrar = el("select", { sinif: "alan" }, TEKRARLAR.map(function (x) { return el("option", { value: x[0], metin: x[1], selected: t.tekrar.tur === x[0] }); }));
    var seciliGunler = t.tekrar.gunler.length ? t.tekrar.gunler.slice() : [V.haftaGunu(V.gunCoz(t.tarih))];
    var gunKutusu = el("div", { sinif: "gun-secici", ozn: { role: "group", "aria-label": "Tekrar günleri" } });
    function gunleriCiz() {
      V.temizle(gunKutusu);
      V.GUNLER_KISA.forEach(function (g, i) {
        gunKutusu.appendChild(el("button", {
          sinif: "dugme dugme-kucuk", type: "button", metin: g, title: V.GUNLER[i],
          ozn: { "aria-pressed": seciliGunler.indexOf(i) >= 0 ? "true" : "false", "aria-label": V.GUNLER[i] },
          on: { click: function () { var j = seciliGunler.indexOf(i); if (j >= 0) seciliGunler.splice(j, 1); else seciliGunler.push(i); gunleriCiz(); gunKutusu.children[i].focus(); } }
        }));
      });
    }
    gunleriCiz();
    var tekrarBitis = el("input", { sinif: "alan", type: "date", value: t.tekrar.bitis || "" });
    var tekrarAyrinti = el("div", null, V.alan("Günler", gunKutusu), V.alan("Tekrarın bitişi (boş: hiç bitmez)", tekrarBitis));
    function tekrarGoster() {
      tekrarAyrinti.hidden = tekrar.value === "yok";
      gunKutusu.parentNode.hidden = tekrar.value !== "haftalik";
    }
    tekrar.addEventListener("change", tekrarGoster);

    var yer = el("input", { sinif: "alan", type: "text", maxLength: SINIR.yer, value: t.yer, placeholder: "İsteğe bağlı", autocomplete: "off" });
    var not = el("textarea", { sinif: "alan", rows: 3, maxLength: SINIR.not, value: t.not, placeholder: "İsteğe bağlı" });
    var hata = el("div", { sinif: "alan-hata", ozn: { role: "alert" } });

    var icerik = el("div", null,
      V.alan("Başlık", baslik),
      el("div", { sinif: "satir-duzen" }, V.alan("Tarih", tarih), el("div", { sinif: "alan-grup" }, el("span", { sinif: "alan-etiket", metin: "Renk" }), el("div", { sinif: "renk-sira" }, renkDugme))),
      el("label", { sinif: "onay-satiri alan-grup" }, tumGun, "Tüm gün"),
      saatler,
      V.alan("Tekrar", tekrar), tekrarAyrinti,
      V.alan("Yer", yer), V.alan("Not", not), hata);
    saatGoster(); tekrarGoster();

    function formdanOku() {
      var y = V.kopya(t);
      y.baslik = baslik.value.trim().slice(0, SINIR.baslik);
      y.tumGun = tumGun.checked;
      y.baslangic = y.tumGun ? null : bas.value;
      y.bitis = y.tumGun ? null : bit.value;
      y.renk = renk;
      y.yer = yer.value.trim().slice(0, SINIR.yer);
      y.not = not.value.slice(0, SINIR.not);
      y.tekrar = { tur: tekrar.value, aralik: 1, gunler: tekrar.value === "haftalik" ? seciliGunler.slice().sort() : [], bitis: tekrar.value !== "yok" && V.gunGecerliMi(tekrarBitis.value) ? tekrarBitis.value : null };
      return y;
    }

    function denetle(y, tarihDegeri) {
      if (!y.baslik) return [baslik, "Etkinliğe bir başlık yazın."];
      if (!V.gunGecerliMi(tarihDegeri)) return [tarih, "Geçerli bir tarih seçin."];
      if (!y.tumGun && (!V.saatGecerliMi(y.baslangic) || !V.saatGecerliMi(y.bitis))) return [bas, "Başlangıç ve bitiş saatini seçin ya da “Tüm gün”ü işaretleyin."];
      if (!y.tumGun && y.bitis <= y.baslangic) return [bit, "Bitiş saati başlangıçtan sonra olmalı."];
      if (y.tekrar.tur === "haftalik" && !y.tekrar.gunler.length) return [gunKutusu.firstChild, "Haftalık tekrar için en az bir gün seçin."];
      if (y.tekrar.bitis && y.tekrar.bitis < tarihDegeri) return [tekrarBitis, "Tekrarın bitişi, etkinlik tarihinden önce olamaz."];
      return null;
    }

    async function kaydet() {
      var y = formdanOku();
      var h = denetle(y, tarih.value);
      if (h) { hata.textContent = h[1]; h[0].focus(); return; }
      hata.textContent = "";
      var seriMi = !yeni && kayit.tekrar.tur !== "yok";
      var kapsam = "seri";
      if (seriMi && olusumGunu) {
        kapsam = await V.pencere({
          baslik: "Tekrar eden etkinlik", icerik: "Değişiklik neye uygulansın?",
          dugmeler: [{ metin: "Vazgeç", tur: "hayalet", deger: null }, { metin: "Yalnız bu gün", tur: "hayalet", deger: "bu" }, { metin: "Bütün seri", tur: "ana", deger: "seri", odak: true }]
        });
        if (!kapsam) return;
      }
      var tamam = await V.dene(async function () {
        if (kapsam === "bu") {
          /* seriden bu günü çıkar, yerine tek seferlik kopya koy */
          var seri = etkinlikler.al(kayit.id);
          seri.haric = seri.haric.concat(olusumGunu).slice(-SINIR.haric);
          await etkinlikler.kaydet(seri);
          var tek = Object.assign(V.kayitOlustur({}), y, { id: V.yeniId(), tarih: tarih.value, tekrar: { tur: "yok", aralik: 1, gunler: [], bitis: null }, haric: [] });
          tek.olusturma = tek.degisme = V.simdi();
          await etkinlikler.kaydet(tek);
        } else {
          /* seri düzenlenirken pencerede gösterilen gün değiştirildiyse seri o güne kayar */
          if (!seriMi || !olusumGunu || tarih.value !== olusumGunu) y.tarih = tarih.value;
          if (y.tekrar.tur !== "yok" && y.tekrar.bitis && y.tekrar.bitis < y.tarih) y.tekrar.bitis = null;
          await etkinlikler.kaydet(y);
        }
        return true;
      }, "Etkinlik kaydedilemedi.");
      if (!tamam) return;
      p.kapat("kaydedildi");
      durum.odak = V.gunCoz(tarih.value);
      ciz();
      V.bildir(yeni ? "Etkinlik eklendi" : "Etkinlik kaydedildi");
    }

    var dugmeler = [];
    if (!yeni) dugmeler.push(el("button", { sinif: "dugme dugme-tehlike", type: "button", on: { click: function () { sil(); } } }, V.simge("cop", 20), "Sil"));
    dugmeler.push(el("span", { stil: { flex: "1" } }));
    dugmeler.push(el("button", { sinif: "dugme dugme-hayalet", type: "button", metin: "Vazgeç", on: { click: function () { p.kapat(null); } } }));
    dugmeler.push(el("button", { sinif: "dugme dugme-ana", type: "button", metin: "Kaydet", title: "Kaydet (Ctrl+S)", on: { click: kaydet } }));

    async function sil() {
      var seriMi = kayit.tekrar.tur !== "yok";
      var kapsam = "seri";
      if (seriMi && olusumGunu) {
        kapsam = await V.pencere({
          baslik: "Tekrar eden etkinliği sil", icerik: "Yalnız bu günü mü, bütün seriyi mi silmek istersiniz?",
          dugmeler: [{ metin: "Vazgeç", tur: "hayalet", deger: null, odak: true }, { metin: "Yalnız bu gün", tur: "hayalet", deger: "bu" }, { metin: "Bütün seri", tur: "tehlike", deger: "seri" }]
        });
        if (!kapsam) return;
      }
      var yedek = V.kopya(etkinlikler.al(kayit.id));
      var tamam = await V.dene(async function () {
        if (kapsam === "bu") { var seri = etkinlikler.al(kayit.id); seri.haric = seri.haric.concat(olusumGunu).slice(-SINIR.haric); await etkinlikler.kaydet(seri); }
        else await etkinlikler.sil(kayit.id);
        return true;
      }, "Etkinlik silinemedi.");
      if (!tamam) return;
      p.kapat("silindi");
      ciz();
      V.bildir(kapsam === "bu" ? "Bu günkü etkinlik silindi" : "Etkinlik silindi", { geriAl: async function () { await etkinlikler.geriYaz(yedek); ciz(); } });
    }

    var p = V.formPenceresi({
      baslik: yeni ? "Yeni etkinlik" : "Etkinliği düzenle", sinif: "tam-ekran-telefon", icerik: icerik, ilkOdak: baslik,
      kaydet: kaydet, dugmeler: dugmeler,
      kapaninca: function () { acik = false; }
    });
    baslik.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); kaydet(); } });
  }

  /* =========================================================
     5. Kısayollar ve başlangıç
     ========================================================= */
  var KISAYOLLAR = [
    { tus: "n", aciklama: "Yeni etkinlik", calis: function () { yeniEtkinlik(durum.odak); } },
    { tus: "arrowleft", aciklama: "Önceki ay / hafta / gün", gosterim: "←", calis: function () { kaydir(-1); } },
    { tus: "arrowright", aciklama: "Sonraki ay / hafta / gün", gosterim: "→", calis: function () { kaydir(1); } },
    { tus: "b", aciklama: "Bugüne git", calis: function () { durum.odak = V.bugun(); durum.mini = null; ciz(); } },
    { tus: "a", aciklama: "Ay görünümü", calis: function () { gorunumSec("ay"); } },
    { tus: "h", aciklama: "Hafta görünümü", calis: function () { gorunumSec("hafta"); } },
    { tus: "g", aciklama: "Gün görünümü", calis: function () { gorunumSec("gun"); } },
    { tus: "/", aciklama: "Ara", gosterim: "/ / Ctrl+K", calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "k", ctrl: true, calis: function () { d.arama.focus(); d.arama.select(); } },
    { tus: "s", ctrl: true, aciklama: "Kaydet (pencere açıkken)", calis: function () { V.bildir("Etkinlik penceresinde Ctrl+S kaydeder."); } },
    { tus: "z", ctrl: true, yazidaDegil: true, aciklama: "Son silmeyi geri al", calis: function () { if (!V.sonGeriAl()) V.bildir("Geri alınacak işlem yok."); } },
    { tus: "t", aciklama: "Koyu / açık tema", calis: function () { V.tema.degistir(); } },
    { tus: "?", aciklama: "Bu listeyi göster", gosterim: "?", calis: function () { V.kisayolPenceresi(KISAYOLLAR); } },
    { tus: "esc", yalnizGoster: true, aciklama: "Pencereyi kapat / aramayı temizle", gosterim: "Esc", calis: function () {} }
  ];

  async function basla() {
    d = V.kabukBaglan({
      hesap: "Etkinliklerin",
      kisayollar: KISAYOLLAR,
      yeni: function () { yeniEtkinlik(durum.odak); },
      aramada: function (m) { durum.arama = m; ciz(); },
      aramaEnter: function () { var ilk = d.ana.querySelector(".etk-cip"); if (ilk) ilk.focus(); }
    });
    await V.tema.baslat();
    try { await etkinlikler.yukle(); await ayar.yukle(); } catch (h) { V.acilisHatasi(d.ana, "Takvim", h); return; }
    ciz();
    /* telefon ile bilgisayar genişliği arasında geçince hafta görünümü değişir */
    var sonDar = darEkran();
    window.addEventListener("resize", V.gecikmeli(function () { if (darEkran() !== sonDar) { sonDar = darEkran(); if (ayar.deger.gorunum === "hafta") ciz(); } }, 200));
    V.disariyiDinle({ yukle: async function () { await etkinlikler.yukle(); await ayar.yukle(); }, ciz: ciz });
    document.documentElement.dataset.hazir = "1";
  }

  window.VoidCalendar = { etkinlikler: etkinlikler, ayar: ayar, durum: durum, ciz: ciz, olusumlar: olusumlar, yedekDogrula: yedekDogrula, yerlestir: yerlestir };
  basla();
})();
