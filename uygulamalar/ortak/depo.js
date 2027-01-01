/* =========================================================
   Void's — ortak kayıt katmanı (depo.js)

   Bütün uygulamalar veriyi YALNIZ bu dosya üzerinden okur ve yazar:
     await depo.oku(anahtar)         -> kayıtlı veri ya da null
     await depo.yaz(anahtar, veri)   -> true  (yazılamazsa hata fırlatır)
     await depo.sil(anahtar)         -> true
     await depo.listele(onek)        -> bu önekle başlayan anahtarlar (sıralı dizi)
   depo.kalici === false ise veriler yalnız sayfa açıkken tutulabiliyor demektir.
   Hatalarda "kod" vardır: "YER_YOK", "GECERSIZ_ANAHTAR", "GECERSIZ_VERI".

   Kayıt her zaman önce bu tarayıcıya yapılır. Void's Mail ile girilmişse
   arkadan hesaba da eşitlenir (depo.hesap, ekranı hesap.js çizer).
   Eşitleme için sayfa kendini tanıtır:
     <script src="../ortak/depo.js" data-uygulama="notlar" data-istemci="voids-notes">
   Yalnız "notlar:" ile başlayan kayıtlar eşitlenir; tema cihazda kalır.
   İki cihazda da değişen kayıtta son yazılan kalır, silinenler damgayla taşınır.

   Olaylar (document): "void-depo"  kayıtlar dışarıdan değişti, yeniden oku
                       "void-hesap" giriş ya da eşitleme durumu değişti
   ========================================================= */
(function () {
  "use strict";

  /* Bu uygulamaların anahtarları başka sitelerin verisine karışmasın diye önek alır. */
  var ONEK = "voids:";
  var EN_UZUN_ANAHTAR = 200;

  /* localStorage kullanılamıyorsa (ör. tarayıcı engelliyorsa) geçici belleğe düş. */
  function saklayiciBul() {
    try {
      var s = window.localStorage;
      var deneme = ONEK + "__deneme__";
      s.setItem(deneme, "1");
      s.removeItem(deneme);
      return { s: s, kalici: true };
    } catch (e) {
      var bellek = new Map();
      return {
        kalici: false,
        s: {
          getItem: function (k) { return bellek.has(k) ? bellek.get(k) : null; },
          setItem: function (k, v) { bellek.set(k, String(v)); },
          removeItem: function (k) { bellek.delete(k); },
          key: function (i) { return Array.from(bellek.keys())[i] || null; },
          get length() { return bellek.size; }
        }
      };
    }
  }

  var bulunan = saklayiciBul();
  var saklayici = bulunan.s;

  function hata(kod, mesaj, neden) {
    var h = new Error(mesaj);
    h.kod = kod;
    if (neden) h.neden = neden;
    return h;
  }

  function anahtarDenetle(anahtar) {
    if (typeof anahtar !== "string" || anahtar.length === 0 || anahtar.length > EN_UZUN_ANAHTAR) {
      throw hata("GECERSIZ_ANAHTAR", "Geçersiz kayıt anahtarı.");
    }
  }

  var depo = {
    kalici: bulunan.kalici,

    /* Bir kaydı okur. Kayıt yoksa ya da bozuksa null döner. */
    oku: async function (anahtar) {
      anahtarDenetle(anahtar);
      var ham = saklayici.getItem(ONEK + anahtar);
      if (ham === null) return null;
      try {
        return JSON.parse(ham);
      } catch (e) {
        return null;
      }
    },

    /* Bir kaydı yazar (varsa üzerine yazar). */
    yaz: async function (anahtar, veri) {
      anahtarDenetle(anahtar);
      var ham;
      try {
        ham = JSON.stringify(veri);
      } catch (e) {
        throw hata("GECERSIZ_VERI", "Bu veri kaydedilemiyor.", e);
      }
      if (ham === undefined) throw hata("GECERSIZ_VERI", "Boş veri kaydedilemez.");
      try {
        saklayici.setItem(ONEK + anahtar, ham);
      } catch (e) {
        throw hata("YER_YOK", "Kaydedilemedi: tarayıcıdaki kayıt alanı dolmuş olabilir.", e);
      }
      damgala(anahtar, false);
      return true;
    },

    /* Bir kaydı siler. Kayıt yoksa da sorun çıkarmaz. */
    sil: async function (anahtar) {
      anahtarDenetle(anahtar);
      var vardi = saklayici.getItem(ONEK + anahtar) !== null;
      saklayici.removeItem(ONEK + anahtar);
      if (vardi) damgala(anahtar, true);
      return true;
    },

    /* Önekle başlayan bütün anahtarları sıralı olarak verir. */
    listele: async function (onek) {
      var aranan = ONEK + (typeof onek === "string" ? onek : "");
      var sonuc = [];
      for (var i = 0; i < saklayici.length; i++) {
        var k = saklayici.key(i);
        if (k && k.indexOf(aranan) === 0) sonuc.push(k.slice(ONEK.length));
      }
      sonuc.sort();
      return sonuc;
    }
  };

  /* =========================================================
     Void's Mail hesabına eşitleme
     Hesaptaki kayıt: { v: 1, k: { anahtar: [zaman, veri] }, s: { anahtar: silinme zamanı } }
     ========================================================= */
  var betik = document.currentScript;
  var UYGULAMA = (betik && betik.dataset.uygulama) || "";
  var ISTEMCI = (betik && betik.dataset.istemci) || "";
  var GIR = betik ? new URL("../../gitmail-gir.js?v=2", betik.src).href : "";
  var KISISEL = UYGULAMA + ":";
  var DAMGA = "voids-damga:" + UYGULAMA;   /* { k: {anahtar: yazma zamanı}, s: {anahtar: silme zamanı} } */
  var OTURUM = "voids-hesap:" + UYGULAMA;  /* { anahtar, no, ad, resim } */
  var DONUS = "voids-donus:" + UYGULAMA;   /* girişe giderken açık olan ekran (#...) */
  var SON_HESAP = "voids-son-hesap:" + UYGULAMA;
  var EN_COK = 200000;                     /* Void's Mail'in kişi başı sınırı (bayt) */
  var SILINEN_OMRU = 180 * 86400000;
  var GONDERME_ARASI = 4000;

  function jsonOku(ad) { try { return JSON.parse(saklayici.getItem(ad)); } catch (e) { return null; } }
  function jsonYaz(ad, v) { try { saklayici.setItem(ad, JSON.stringify(v)); } catch (e) { /* yer yoksa eşitleme kaydın kendi tarihine bakar */ } }
  function nesneMi(v) { return !!v && typeof v === "object" && !Array.isArray(v); }
  function var_(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function damgalar() {
    var d = jsonOku(DAMGA);
    return { k: nesneMi(d) && nesneMi(d.k) ? d.k : {}, s: nesneMi(d) && nesneMi(d.s) ? d.s : {} };
  }
  function kisiselMi(anahtar) { return !!UYGULAMA && anahtar.indexOf(KISISEL) === 0 && anahtar.length <= EN_UZUN_ANAHTAR; }

  /* Kaydın ne zaman yazıldığı ya da silindiği; saati geri kalmış cihazda da hep ileri gider */
  function damgala(anahtar, silindi) {
    if (!kisiselMi(anahtar)) return;
    var d = damgalar();
    var z = Math.max(Date.now(), (d.k[anahtar] || 0) + 1, (d.s[anahtar] || 0) + 1);
    if (silindi) { d.s[anahtar] = z; delete d.k[anahtar]; }
    else { d.k[anahtar] = z; delete d.s[anahtar]; }
    jsonYaz(DAMGA, d);
    degisim++;
    if (oturum) planla(GONDERME_ARASI);
  }

  function anahtarlar() {
    var sonuc = [];
    for (var i = 0; i < saklayici.length; i++) {
      var k = saklayici.key(i);
      if (k && k.indexOf(ONEK + KISISEL) === 0) sonuc.push(k.slice(ONEK.length));
    }
    return sonuc.sort();
  }

  /* Bu cihazdaki her şey, hesaba gönderilecek biçimde */
  function paketle() {
    var d = damgalar(), p = { v: 1, k: {}, s: {} }, sinir = Date.now() - SILINEN_OMRU;
    anahtarlar().forEach(function (a) {
      var veri = jsonOku(ONEK + a);
      if (veri !== null) p.k[a] = [d.k[a] || Date.parse(veri.degisme) || 1, veri];
    });
    Object.keys(d.s).forEach(function (a) { if (!var_(p.k, a) && d.s[a] > sinir) p.s[a] = d.s[a]; });
    return p;
  }

  /* Sunucu \u0000 içeren kaydı kabul etmez; tek not yüzünden eşitleme durmasın */
  function gonderilecek(p) {
    return JSON.parse(JSON.stringify(p, function (ad, v) {
      return typeof v === "string" ? v.split("\u0000").join("").split("\\u0000").join("\\u 0000") : v;
    }));
  }

  /* Hesaptakini bu cihazdakine katar. Dönen: cihazda değişen anahtarlar ve hesabın eksiği olup olmadığı */
  function birlestir(uzak) {
    var bu = paketle(), d = damgalar(), degisen = [], eksik = false;
    var uk = nesneMi(uzak) && nesneMi(uzak.k) ? uzak.k : {}, us = nesneMi(uzak) && nesneMi(uzak.s) ? uzak.s : {};
    function buZaman(a) { return var_(bu.k, a) ? bu.k[a][0] : var_(bu.s, a) ? bu.s[a] : 0; }
    Object.keys(uk).forEach(function (a) {
      var x = uk[a];
      if (!kisiselMi(a) || !Array.isArray(x) || !Number.isFinite(x[0]) || !nesneMi(x[1]) || x[0] <= buZaman(a)) return;
      saklayici.setItem(ONEK + a, JSON.stringify(x[1]));
      d.k[a] = x[0]; delete d.s[a];
      degisen.push(a);
    });
    Object.keys(us).forEach(function (a) {
      if (!kisiselMi(a) || !Number.isFinite(us[a]) || us[a] <= buZaman(a)) return;
      if (var_(bu.k, a)) { saklayici.removeItem(ONEK + a); degisen.push(a); }
      d.s[a] = us[a]; delete d.k[a];
    });
    Object.keys(bu.k).forEach(function (a) {
      d.k[a] = d.k[a] || bu.k[a][0];
      var t = Math.max(Array.isArray(uk[a]) ? uk[a][0] || 0 : 0, us[a] || 0);
      if (bu.k[a][0] > t) eksik = true;
      if (var_(d.s, a)) delete d.k[a];
    });
    Object.keys(bu.s).forEach(function (a) { if (Array.isArray(uk[a]) && bu.s[a] > uk[a][0]) eksik = true; });
    jsonYaz(DAMGA, d);
    return { degisen: degisen, eksik: eksik };
  }

  /* ---------- Oturum ve gönderme ---------- */
  var oturum = ISTEMCI && bulunan.kalici ? jsonOku(OTURUM) : null;
  var durum = { ad: "bos", zaman: null };  /* bos | calisiyor | tamam | hata | dolu */
  var surum = null;                        /* hesaptaki kaydın sürümü; okunmadan üstüne yazılmaz */
  var degisim = 0, gonderilen = -1;        /* yazma sayacı: hesaba gitmemiş bir şey var mı */
  var zamanlayici = null, suren = null, sonAlma = 0;

  function olay(ad, ayrinti) { document.dispatchEvent(new CustomEvent(ad, { detail: ayrinti })); }
  function durumYaz(ad) { durum = { ad: ad, zaman: ad === "tamam" ? new Date() : durum.zaman }; olay("void-hesap"); }
  function gir() { return import(GIR); }
  function planla(ms) { clearTimeout(zamanlayici); zamanlayici = setTimeout(function () { esitle(false); }, ms); }

  function oturumuBitir() {
    oturum = null; surum = null;
    clearTimeout(zamanlayici);
    saklayici.removeItem(OTURUM);
    durumYaz("bos");
  }

  /* al: hesaptakini de yeniden oku. Dönen: her şey hesapta mı */
  function esitle(al) {
    if (!oturum) return Promise.resolve(false);
    if (suren) return suren.then(function () { return esitle(al); });
    clearTimeout(zamanlayici); zamanlayici = null;
    suren = esitleIc(al).finally(function () { suren = null; });
    return suren;
  }

  async function esitleIc(al) {
    var o = oturum;
    durumYaz("calisiyor");
    try {
      var g = await gir();
      for (var deneme = 0; deneme < 4; deneme++) {
        var eksik = true;
        if (al || surum === null) {
          var gelen = await g.kayitOku(o.anahtar);
          if (oturum !== o) return false;
          var b = birlestir(gelen.veri);
          surum = gelen.surum; sonAlma = Date.now(); al = false;
          eksik = b.eksik;
          if (b.degisen.length) olay("void-depo", b.degisen);
        }
        var sayac = degisim;
        if (eksik) {
          var p = gonderilecek(paketle());
          if (new TextEncoder().encode(JSON.stringify(p)).length > EN_COK) { durumYaz("dolu"); return false; }
          try {
            surum = (await g.kayitYaz(o.anahtar, p, surum)).surum;
          } catch (h) {
            if (h.durum !== 409) throw h;
            surum = null; continue; /* başka cihaz yazmış: oku, birleştir, yaz */
          }
          if (oturum !== o) return false;
        }
        gonderilen = sayac;
        durumYaz("tamam");
        return gonderilen === degisim;
      }
      throw new Error("Eşitleme çakıştı");
    } catch (h) {
      if (oturum !== o) return false;
      if (h.durum === 401) { oturumuBitir(); olay("void-hesap-bitti"); return false; }
      surum = null;
      durumYaz("hata");
      planla(60000);
      return false;
    }
  }

  var hesap = {
    acik: !!ISTEMCI && bulunan.kalici && /^https?:$/.test(location.protocol),
    kisi: function () { return oturum && { ad: oturum.ad, resim: oturum.resim }; },
    durum: function () { return durum; },
    esitle: function () { return esitle(true); },

    /* Void's Mail'in izin sayfasına gider */
    gir: async function () {
      var asil = document.querySelector("link[rel=canonical]");
      var donus = location.hostname.endsWith(".github.io") && asil ? asil.href : new URL("./", location.href).href;
      var g = await gir();
      try { sessionStorage.setItem(DONUS, location.hash); } catch (e) { /* ana ekrana döner */ }
      await g.girisBaslat({ istemci: ISTEMCI, donus: donus });
    },

    /* Sunucuya hesap adına istek (paylasma.js kullanır). Hatada .durum ve .kod olur */
    istek: async function (yol, ek) {
      var o = oturum;
      if (!o) throw Object.assign(new Error("Giriş yok"), { kod: "giris-yok" });
      try {
        return await (await gir()).sor(yol, o.anahtar, ek);
      } catch (h) {
        if (h.durum === 401 && oturum === o) { oturumuBitir(); olay("void-hesap-bitti"); }
        throw h;
      }
    },
    /* Girişsiz istek: linkle açılan sayfalar */
    acikIstek: async function (yol, ek) { return (await gir()).sor("acik/" + yol, null, ek); },

    /* Sayfa açılınca bir kez. farkliHesap(ad): cihazdaki kayıtlar başka hesaptan kalmaysa sorar.
       Dönen: yeni giren kişi ya da null */
    baslat: async function (farkliHesap) {
      if (!hesap.acik) return null;
      var q = new URLSearchParams(location.search), yeni = null;
      if (q.has("state") && (q.has("code") || q.has("error"))) {
        var g = await gir();
        var s = await g.giristenDon({ istemci: ISTEMCI });
        try {
          var ekran = sessionStorage.getItem(DONUS);
          sessionStorage.removeItem(DONUS);
          if (ekran && !location.hash) location.hash = ekran;
        } catch (e) { /* önemsiz */ }
        if (s) {
          var son = saklayici.getItem(SON_HESAP);
          if (son && son !== String(s.kisi.sub) && anahtarlar().length && !(await farkliHesap(s.kisi.name))) {
            g.cikis(s.anahtar).catch(function () {});
            return null;
          }
          oturum = { anahtar: s.anahtar, ad: s.kisi.name, resim: s.kisi.picture };
          surum = null;
          jsonYaz(OTURUM, oturum);
          try { saklayici.setItem(SON_HESAP, String(s.kisi.sub)); } catch (e) { /* önemsiz */ }
          yeni = hesap.kisi();
        }
      }
      if (oturum) esitle(true); else olay("void-hesap");
      return yeni;
    },

    /* sil: bu cihazdaki kayıtlar da kalksın. Hesaba gitmemiş kayıt varsa silmez, false döner */
    cik: async function (sil) {
      if (!oturum) return true;
      var tamam = await esitle(true);
      if (sil && !tamam) return false;
      var anahtar = oturum && oturum.anahtar;
      oturumuBitir();
      if (sil) {
        var hepsi = anahtarlar();
        hepsi.forEach(function (a) { saklayici.removeItem(ONEK + a); });
        saklayici.removeItem(DAMGA);
        saklayici.removeItem(SON_HESAP);
        olay("void-depo", hepsi);
      }
      if (anahtar) gir().then(function (g) { return g.cikis(anahtar); }).catch(function () {});
      return true;
    }
  };
  depo.hesap = Object.freeze(hesap);

  /* Ayrılırken bekleyeni gönder, dönünce başka cihazdan geleni al (en çok 5 dakikada bir) */
  document.addEventListener("visibilitychange", function () {
    if (!oturum) return;
    if (document.hidden) { if (zamanlayici) esitle(false); }
    else if (durum.ad === "hata" || Date.now() - sonAlma > 300000) esitle(true);
  });
  window.addEventListener("online", function () { if (oturum) esitle(true); });

  /* Aynı uygulama başka sekmede de açıksa oradaki değişikliği duyur */
  window.addEventListener("storage", function (o) {
    if (!UYGULAMA || !o.key) return;
    if (o.key.indexOf(ONEK + KISISEL) === 0) olay("void-depo", [o.key.slice(ONEK.length)]);
    else if (o.key === OTURUM && ISTEMCI) {
      var eski = oturum;
      oturum = jsonOku(OTURUM); surum = null;
      if (oturum && (!eski || eski.anahtar !== oturum.anahtar)) esitle(true);
      else if (!oturum) { clearTimeout(zamanlayici); durumYaz("bos"); }
    }
  });

  window.depo = Object.freeze(depo);
})();
