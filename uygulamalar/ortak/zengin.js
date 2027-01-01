/* =========================================================
   Void's zengin metin — ortak/zengin.js
   Blog ve Docs için biçimli yazı: başlık, kalın, eğik, liste,
   alıntı ve bağlantı.

   GÜVENLİK: Yazı HTML olarak saklanmaz. Sayfadaki yazı alanı her
   seferinde küçük bir "satır" listesine çevrilir ve yalnız bu liste
   kaydedilir. Ekrana basarken de bu listeden eleman eleman kurulur
   (innerHTML yok). Yapıştırılan yazıdan yalnız izin verilen şeyler
   geçer; bağlantılarda yalnız http ve https kabul edilir.

   Saklanan biçim (model):
     [ { t: "p"|"h1"|"h2"|"h3"|"q"|"ul"|"ol",
         c: [ { x: "yazı", b: 1, i: 1, a: "https://..." }, ... ] }, ... ]
     p = paragraf, h1-h3 = başlık, q = alıntı, ul/ol = madde / numaralı
     liste satırı. Satır içinde "\n" alt satırdır.

   V.zengin.duzenleyici({ model, etiket, yerTutucu, sinir, degisince })
     -> { eleman, araclar, model(), ayarla(model), odakla(), komut(ad), geriAl() }
   V.zengin.dom(model)        okuma görünümü için eleman parçası
   V.zengin.temizle(veri)     depodan gelen modeli denetler
   V.zengin.htmldenModel(html)  yapıştırılan HTML'i modele çevirir
   V.zengin.metin(model)      düz yazı (arama, sayım, özet için)
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var el = V.el;

  var TURLER = ["p", "h1", "h2", "h3", "q", "ul", "ol"];
  var TUR_ADI = { p: "Normal yazı", h1: "Başlık 1", h2: "Başlık 2", h3: "Başlık 3", q: "Alıntı", ul: "Madde listesi", ol: "Numaralı liste" };
  var ETIKET = { p: "p", h1: "h1", h2: "h2", h3: "h3", q: "blockquote" };
  var BLOK = /^(p|div|h[1-6]|blockquote|li|pre|section|article|header|footer|aside|main|nav|figure|figcaption|address|dd|dt|dl|tr|table|tbody|thead|tfoot|caption|details|summary|hr|center)$/;
  /* İçeriğiyle birlikte atlanan etiketler */
  var ATLA = /^(script|style|template|head|title|meta|link|iframe|frame|frameset|object|embed|applet|svg|math|noscript|button|input|select|textarea|img|picture|video|audio|canvas|form|option|source|track|map|area|base|param)$/;
  var SINIR_SATIR = 5000;

  function kosu(x, stil) {
    var r = { x: x };
    if (stil.b) r.b = 1;
    if (stil.i) r.i = 1;
    if (stil.a) r.a = stil.a;
    return r;
  }
  function stilAyni(a, b) { return !a.m && !b.m && !!a.b === !!b.b && !!a.i === !!b.i && (a.a || "") === (b.a || ""); }

  /* Yan yana aynı biçimli parçaları birleştirir, boş parçaları atar */
  function satirDuzenle(s) {
    var c = [];
    s.c.forEach(function (r) {
      if (r.m) { c.push({ m: r.m }); return; }
      if (!r.x) return;
      var son = c[c.length - 1];
      if (son && stilAyni(son, r)) son.x += r.x; else c.push(kosu(r.x, r));
    });
    s.c = c;
    return s;
  }

  /* Bağlantı adresi: yalnız açıkça http:// ya da https:// ile başlayan */
  function adresDenetle(h) {
    var s = String(h || "").trim();
    if (!/^https?:\/\//i.test(s)) return null;
    return V.guvenliAdres(s);
  }

  /* ---------------------------------------------------------
     1. Sayfa elemanlarından modele (izin listesiyle)
     --------------------------------------------------------- */
  function domdanModel(kok, secenek) {
    var yapistir = !!(secenek && secenek.yapistir);
    var satirlar = [];
    var cur = null;
    function satir(tur) { cur = { t: tur, c: [] }; satirlar.push(cur); return cur; }
    function ekle(x, stil, tur) { if (!cur) satir(tur); cur.c.push(kosu(x, stil)); }

    function gez(d, ctx) {
      if (d.nodeType === 3) {
        var x = d.nodeValue;
        if (yapistir) {
          x = x.replace(/[\s\u00a0]+/g, " ");
          if (!cur || !cur.c.some(function (r) { return r.x && r.x.trim(); })) x = x.replace(/^ /, "");
          if (!x) return;
        } else x = x.replace(/\u00a0/g, " ");
        if (x) ekle(x, ctx.stil, ctx.tur);
        return;
      }
      if (d.nodeType !== 1) return;
      var ad = d.nodeName.toLowerCase();
      if (ad === "span" && d.hasAttribute("data-imlec")) {
        if (!yapistir) { if (!cur) satir(ctx.tur); cur.c.push({ m: d.getAttribute("data-imlec") === "son" ? "son" : "bas" }); }
        return;
      }
      if (ATLA.test(ad)) return;
      if (ad === "br") { if (!cur) satir(ctx.tur); cur.c.push(kosu("\n", ctx.stil)); return; }

      var stil = Object.assign({}, ctx.stil);
      var liste = ctx.liste;
      if (ad === "b" || ad === "strong") stil.b = 1;
      if (ad === "i" || ad === "em" || ad === "cite") stil.i = 1;
      var st = d.getAttribute("style");
      if (st) {
        var fw = /font-weight\s*:\s*([a-z0-9]+)/i.exec(st);
        if (fw) stil.b = (fw[1] === "bold" || fw[1] === "bolder" || +fw[1] >= 600) ? 1 : 0;
        var fs = /font-style\s*:\s*(italic|oblique|normal)/i.exec(st);
        if (fs) stil.i = fs[1].toLowerCase() === "normal" ? 0 : 1;
      }
      if (ad === "a") stil.a = adresDenetle(d.getAttribute("href")) || undefined;
      if (ad === "ul" || ad === "ol") liste = ad;

      var tur = ctx.tur;
      var blok = BLOK.test(ad);
      if (blok) {
        if (ad === "hr") { cur = null; return; }
        if (ad === "li") tur = liste || "ul";
        else if (ad === "h1") tur = "h1";
        else if (ad === "h2") tur = "h2";
        else if (/^h[3-6]$/.test(ad)) tur = "h3";
        else if (ad === "blockquote") tur = "q";
        if (cur && !cur.c.some(function (r) { return !r.m; })) cur.t = tur; /* boş satır varsa onu kullan */
        else cur = null;
      }
      var yeni = { stil: stil, tur: tur, liste: liste };
      for (var c = d.firstChild; c; c = c.nextSibling) gez(c, yeni);
      if (blok) cur = null;
    }

    for (var c = kok.firstChild; c; c = c.nextSibling) gez(c, { stil: {}, tur: "p", liste: null });

    var sonuc = [];
    satirlar.forEach(function (s) {
      satirDuzenle(s);
      /* satır sonundaki tek alt satır tarayıcının yer tutucusudur */
      for (var i = s.c.length - 1; i >= 0; i--) {
        if (s.c[i].m) continue;
        if (/\n$/.test(s.c[i].x)) { s.c[i].x = s.c[i].x.slice(0, -1); if (!s.c[i].x) s.c.splice(i, 1); }
        break;
      }
      if (yapistir) {
        s.c.forEach(function (r) { if (r.x) r.x = r.x.replace(/ *\n */g, "\n"); });
        var son = s.c[s.c.length - 1];
        if (son && son.x) son.x = son.x.replace(/ +$/, "");
        satirDuzenle(s);
        if (!s.c.some(function (r) { return r.x && r.x.trim(); })) return; /* boş satırları alma */
      }
      sonuc.push(s);
    });
    return sonuc.slice(0, SINIR_SATIR);
  }

  function metindenModel(metin) {
    return String(metin || "").replace(/\r\n?/g, "\n").split("\n").slice(0, SINIR_SATIR).map(function (x) {
      return { t: "p", c: x ? [{ x: x.replace(/\u00a0/g, " ") }] : [] };
    });
  }

  function htmldenModel(html) {
    var doc = new DOMParser().parseFromString(String(html || ""), "text/html"); /* ayrıştırılan belge çalışmaz, resim yüklemez */
    return domdanModel(doc.body, { yapistir: true });
  }

  /* ---------------------------------------------------------
     2. Modelden sayfa elemanlarına
     --------------------------------------------------------- */
  function dom(model, secenek) {
    var duzenleme = !!(secenek && secenek.duzenleme);
    var parca = document.createDocumentFragment();
    var liste = null, listeTuru = null;
    (model || []).forEach(function (satir) {
      var hedef;
      if (satir.t === "ul" || satir.t === "ol") {
        if (!liste || listeTuru !== satir.t) { liste = el(satir.t); listeTuru = satir.t; parca.appendChild(liste); }
        hedef = el("li");
        liste.appendChild(hedef);
      } else {
        liste = null; listeTuru = null;
        hedef = el(ETIKET[satir.t] || "p");
        parca.appendChild(hedef);
      }
      var dolu = false, sonX = "";
      satir.c.forEach(function (r) {
        if (r.m) { if (duzenleme) hedef.appendChild(el("span", { ozn: { "data-imlec": r.m } })); return; }
        var kap = hedef;
        var adres = r.a ? adresDenetle(r.a) : null;
        if (adres) {
          var a = el("a", { href: adres, rel: "noopener noreferrer nofollow", title: adres });
          if (!duzenleme) a.target = "_blank";
          kap.appendChild(a); kap = a;
        }
        if (r.b) { var b = el("strong"); kap.appendChild(b); kap = b; }
        if (r.i) { var i = el("em"); kap.appendChild(i); kap = i; }
        r.x.split("\n").forEach(function (p, k) {
          if (k) kap.appendChild(el("br"));
          if (p) { kap.appendChild(document.createTextNode(p)); dolu = true; }
        });
        sonX = r.x;
      });
      if (!dolu || /\n$/.test(sonX)) hedef.appendChild(el("br"));
    });
    return parca;
  }

  /* ---------------------------------------------------------
     3. Denetim ve yardımcılar
     --------------------------------------------------------- */
  function temizle(veri, sinir) {
    if (!Array.isArray(veri)) return [];
    var kalan = sinir || 200000;
    var sonuc = [];
    veri.slice(0, SINIR_SATIR).forEach(function (s) {
      if (!s || typeof s !== "object" || TURLER.indexOf(s.t) < 0) return;
      var c = [];
      (Array.isArray(s.c) ? s.c : []).forEach(function (r) {
        if (!r || typeof r.x !== "string" || !r.x || kalan <= 0) return;
        var x = r.x.slice(0, kalan);
        kalan -= x.length;
        c.push(kosu(x, { b: r.b === 1 || r.b === true, i: r.i === 1 || r.i === true, a: r.a ? adresDenetle(r.a) : null }));
      });
      sonuc.push(satirDuzenle({ t: s.t, c: c }));
    });
    return sonuc;
  }

  function metin(model) {
    return (model || []).map(function (s) { return s.c.map(function (r) { return r.x || ""; }).join(""); }).join("\n");
  }
  function bosMu(model) { return !metin(model).trim(); }
  function uzunluk(model) { return (model || []).reduce(function (t, s) { return t + s.c.reduce(function (u, r) { return u + (r.x ? r.x.length : 0); }, 0); }, 0); }
  function kelimeSayisi(model) { var m = metin(model).trim(); return m ? m.split(/\s+/).length : 0; }

  function konum(model, m) {
    for (var i = 0; i < model.length; i++) for (var j = 0; j < model[i].c.length; j++) if (model[i].c[j].m === m) return [i, j];
    return null;
  }
  function aradakiler(model) {
    var ic = [], icinde = false;
    model.forEach(function (s) { s.c.forEach(function (r) { if (r.m === "bas") icinde = true; else if (r.m === "son") icinde = false; else if (icinde && r.x) ic.push(r); }); });
    return ic;
  }
  function seciliSatirlar(model) {
    var b = konum(model, "bas"), s = konum(model, "son");
    var bas = b ? b[0] : 0, son = s ? s[0] : bas;
    var liste = [];
    for (var i = bas; i <= son; i++) liste.push(i);
    return liste;
  }
  function kopyaSatir(s) { return { t: s.t, c: s.c.map(function (r) { return Object.assign({}, r); }) }; }
  function satirBos(c) { return !c.some(function (r) { return r.x; }); }

  /* İmleçler arasındaki yazıyı siler ve yerine yeni satırları koyar */
  function araya(model, yeni) {
    var b = konum(model, "bas"), s = konum(model, "son");
    if (!b || !s) return;
    if (b[0] === s[0]) model[b[0]].c.splice(b[1] + 1, s[1] - b[1] - 1);
    else {
      var ilk = model[b[0]], son = model[s[0]];
      ilk.c = ilk.c.slice(0, b[1] + 1).concat(son.c.slice(s[1]));
      model.splice(b[0] + 1, s[0] - b[0]);
    }
    var li = b[0], L = model[li];
    var k = L.c.findIndex(function (r) { return r.m === "bas"; });
    var once = L.c.slice(0, k), sonra = L.c.slice(k + 2);
    var imlec = [{ m: "bas" }, { m: "son" }];
    yeni = yeni.map(kopyaSatir);
    if (!yeni.length) return;
    if (yeni.length === 1) {
      if (satirBos(once) && satirBos(sonra) && yeni[0].t !== "p") L.t = yeni[0].t;
      L.c = once.concat(yeni[0].c, imlec, sonra);
    } else {
      if (satirBos(once) && yeni[0].t !== "p") L.t = yeni[0].t;
      L.c = once.concat(yeni[0].c);
      var sonYeni = yeni[yeni.length - 1];
      var kuyruk = { t: satirBos(sonYeni.c) && !satirBos(sonra) ? L.t : sonYeni.t, c: sonYeni.c.concat(imlec, sonra) };
      var eklenecek = yeni.slice(1, -1).concat([kuyruk]);
      Array.prototype.splice.apply(model, [li + 1, 0].concat(eklenecek));
    }
    model.forEach(satirDuzenle);
  }

  /* Satırın başından n harf siler (kısayol önekleri için) */
  function bastanSil(s, n) {
    for (var i = 0; i < s.c.length && n > 0; i++) {
      var r = s.c[i];
      if (r.m || !r.x) continue;
      var al = Math.min(n, r.x.length);
      r.x = r.x.slice(al); n -= al;
    }
    satirDuzenle(s);
  }

  /* ---------------------------------------------------------
     4. Düzenleyici
     --------------------------------------------------------- */
  function duzenleyici(s) {
    var sinir = s.sinir || 100000;
    var alan = el("div", {
      sinif: "zengin-alan zengin-metin", contentEditable: "true", spellcheck: true,
      ozn: { contenteditable: "true", role: "textbox", "aria-multiline": "true", "aria-label": s.etiket || "Yazı", "data-yer-tutucu": s.yerTutucu || "" }
    });
    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (e) { /* eski tarayıcı */ }

    function modeliYaz(model) {
      V.temizle(alan).appendChild(dom(model, { duzenleme: true }));
      if (!alan.firstChild) alan.appendChild(el("p", null, el("br")));
      bosYenile();
    }
    function bosYenile() { alan.classList.toggle("bos", !alan.textContent.trim() && !alan.querySelector("li, blockquote, h1, h2, h3")); }

    /* ---- Seçim ---- */
    var sonAralik = null;
    function secim() { return window.getSelection ? window.getSelection() : null; }
    function aralikIcinde() {
      var sel = secim();
      return !!(sel && sel.rangeCount && alan.contains(sel.getRangeAt(0).startContainer) && alan.contains(sel.getRangeAt(0).endContainer));
    }
    function sonaKoy() {
      var r = document.createRange();
      r.selectNodeContents(alan.lastChild || alan);
      r.collapse(false);
      var sel = secim(); sel.removeAllRanges(); sel.addRange(r);
    }
    function araligiGeriYukle() {
      /* Odaklanırken bazı tarayıcılar seçimi sıfırlar: önce seçimi al, sonra geri koy */
      var onceki = aralikIcinde() ? secim().getRangeAt(0).cloneRange()
        : (sonAralik && alan.contains(sonAralik.startContainer) && alan.contains(sonAralik.endContainer)) ? sonAralik : null;
      if (document.activeElement !== alan) alan.focus({ preventScroll: true });
      var sel = secim();
      if (onceki) { sel.removeAllRanges(); sel.addRange(onceki); }
      else if (!aralikIcinde()) sonaKoy();
    }
    document.addEventListener("selectionchange", function () {
      if (!alan.isConnected) return;
      if (aralikIcinde()) { sonAralik = secim().getRangeAt(0).cloneRange(); durumYenile(); }
    });

    /* Sınır noktasını bir satırın içine indirir (kök ya da liste kabı olmasın) */
    function icineIndir(dugum, ofset) {
      while (dugum === alan || dugum.nodeName === "UL" || dugum.nodeName === "OL") {
        var cocuklar = dugum.childNodes;
        if (!cocuklar.length) break;
        if (ofset < cocuklar.length) { dugum = cocuklar[ofset]; ofset = 0; }
        else { dugum = cocuklar[cocuklar.length - 1]; ofset = dugum.nodeType === 3 ? dugum.nodeValue.length : dugum.childNodes.length; }
        if (dugum.nodeType === 3) break;
      }
      return [dugum, ofset];
    }

    function isaretKoy() {
      araligiGeriYukle();
      var r = secim().getRangeAt(0);
      var bas = el("span", { ozn: { "data-imlec": "bas" } }), son = el("span", { ozn: { "data-imlec": "son" } });
      var sn = icineIndir(r.endContainer, r.endOffset);
      var bn = icineIndir(r.startContainer, r.startOffset);
      var r2 = document.createRange(); r2.setStart(sn[0], sn[1]); r2.collapse(true); r2.insertNode(son);
      var r1 = document.createRange(); r1.setStart(bn[0], bn[1]); r1.collapse(true); r1.insertNode(bas);
    }

    function imleciGeriAl() {
      var bas = alan.querySelector('[data-imlec="bas"]'), son = alan.querySelector('[data-imlec="son"]');
      if (!bas && !son) { if (document.activeElement === alan) sonaKoy(); return; }
      if (document.activeElement !== alan) alan.focus({ preventScroll: true });
      var r = document.createRange();
      if (bas) r.setStartAfter(bas); else r.setStartBefore(son);
      if (son) r.setEndBefore(son); else r.setEndAfter(bas);
      if (bas) bas.parentNode.removeChild(bas);
      if (son) son.parentNode.removeChild(son);
      var sel = secim(); sel.removeAllRanges(); sel.addRange(r);
      sonAralik = r.cloneRange();
    }

    function anlik() {
      if (!aralikIcinde()) return JSON.stringify(domdanModel(alan));
      isaretKoy();
      var m = domdanModel(alan);
      imleciGeriAl();
      return JSON.stringify(m);
    }

    /* ---- Geçmiş (geri al / yinele) ---- */
    var gecmis = [], ileri = [], simdiki = null, yaziyor = false;
    var yerles = V.gecikmeli(function () { yaziyor = false; simdiki = anlik(); }, 700);
    function gecmiseEkle() {
      if (simdiki === null) return;
      if (gecmis[gecmis.length - 1] !== simdiki) gecmis.push(simdiki);
      if (gecmis.length > 100) gecmis.shift();
      ileri = [];
    }
    function geriAl() {
      if (yaziyor) yerles.hemen();
      if (!gecmis.length) return false;
      ileri.push(simdiki);
      simdiki = gecmis.pop();
      modeliYaz(JSON.parse(simdiki)); imleciGeriAl(); durumYenile(); bildir();
      return true;
    }
    function yinele() {
      if (yaziyor) yerles.hemen();
      if (!ileri.length) return false;
      gecmis.push(simdiki);
      simdiki = ileri.pop();
      modeliYaz(JSON.parse(simdiki)); imleciGeriAl(); durumYenile(); bildir();
      return true;
    }

    function bildir() { if (s.degisince) s.degisince(); }

    /* Modeli imleçlerle alıp değiştiren bütün işlemler buradan geçer */
    function islem(fn) {
      if (yaziyor) yerles.hemen();
      gecmiseEkle();
      isaretKoy();
      var model = domdanModel(alan);
      fn(model);
      model.forEach(satirDuzenle);
      simdiki = JSON.stringify(model);
      modeliYaz(model);
      imleciGeriAl();
      durumYenile();
      bildir();
    }

    function bosSecim() { var sel = secim(); return !sel || !sel.rangeCount || sel.isCollapsed; }

    /* ---- Komutlar ---- */
    function satirIci(oz) {
      araligiGeriYukle();
      if (bosSecim()) {
        /* seçim yoksa tarayıcı sonraki yazılanı biçimlesin */
        try { document.execCommand(oz === "b" ? "bold" : "italic", false, null); } catch (e) { /* yoksa bir şey yapma */ }
        durumYenile();
        return;
      }
      islem(function (model) {
        var ic = aradakiler(model);
        var hepsi = ic.length && ic.every(function (r) { return r[oz]; });
        ic.forEach(function (r) { if (hepsi) delete r[oz]; else r[oz] = 1; });
      });
    }
    function blok(tur) {
      islem(function (model) {
        var sec = seciliSatirlar(model);
        var hepsi = sec.every(function (i) { return model[i].t === tur; });
        sec.forEach(function (i) { model[i].t = hepsi && tur !== "p" ? "p" : tur; });
      });
    }
    function bicimTemizle() {
      var bos = (araligiGeriYukle(), bosSecim());
      islem(function (model) {
        if (!bos) aradakiler(model).forEach(function (r) { delete r.b; delete r.i; delete r.a; });
        seciliSatirlar(model).forEach(function (i) { model[i].t = "p"; });
      });
    }

    function baglantiPenceresi() {
      araligiGeriYukle();
      var sel = secim();
      var r = sel.getRangeAt(0);
      var dugum = r.startContainer.nodeType === 3 ? r.startContainer.parentNode : r.startContainer;
      var mevcut = dugum.closest && dugum.closest("a");
      if (mevcut && !alan.contains(mevcut)) mevcut = null;
      if (mevcut && r.collapsed) { r = document.createRange(); r.selectNodeContents(mevcut); }
      var aralik = r.cloneRange();
      var bos = aralik.collapsed;
      var adres = el("input", { sinif: "alan", type: "url", value: mevcut ? mevcut.getAttribute("href") : "", placeholder: "https://…", maxLength: 2000, spellcheck: false, autocomplete: "off" });
      var yazi = el("input", { sinif: "alan", type: "text", placeholder: "Görünecek yazı", maxLength: 300, autocomplete: "off" });
      var hata = el("div", { sinif: "alan-hata", ozn: { role: "alert" } });
      function geriKoy() { alan.focus({ preventScroll: true }); var sl = secim(); sl.removeAllRanges(); sl.addRange(aralik); }
      function kaydet() {
        var a = V.guvenliAdres(adres.value);
        if (!a) { hata.textContent = adres.value.trim() ? "Yalnız http:// ya da https:// ile başlayan web adresleri eklenebilir." : "Bir adres yazın."; adres.focus(); return; }
        if (bos && !yazi.value.trim()) { hata.textContent = "Bağlantının görünecek yazısını yazın."; yazi.focus(); return; }
        p.kapat(true);
        geriKoy();
        islem(function (model) {
          if (bos) araya(model, [{ t: "p", c: [{ x: yazi.value.trim(), a: a }] }]);
          else aradakiler(model).forEach(function (k) { k.a = a; });
        });
      }
      function kaldir() {
        p.kapat(true);
        geriKoy();
        islem(function (model) { aradakiler(model).forEach(function (k) { delete k.a; }); });
      }
      adres.addEventListener("input", function () { hata.textContent = ""; });
      [adres, yazi].forEach(function (g) { g.addEventListener("keydown", function (o) { if (o.key === "Enter") { o.preventDefault(); kaydet(); } }); });
      var p = V.formPenceresi({
        baslik: mevcut ? "Bağlantıyı düzenle" : "Bağlantı ekle", sinif: "pencere-kucuk", ilkOdak: adres, kaydet: kaydet,
        icerik: el("div", null, V.alan("Adres", adres, "Yalnız http ve https adresleri kabul edilir."), hata, bos ? V.alan("Yazı", yazi) : null),
        dugmeler: [
          mevcut ? el("button", { sinif: "dugme dugme-tehlike", type: "button", metin: "Bağlantıyı kaldır", on: { click: kaldir } }) : null,
          el("button", { sinif: "dugme dugme-hayalet", type: "button", metin: "Vazgeç", on: { click: function () { p.kapat(null); } } }),
          el("button", { sinif: "dugme dugme-ana", type: "button", metin: "Ekle", on: { click: kaydet } })
        ],
        kapaninca: function (d) { if (d === null) geriKoy(); }
      });
    }

    var KOMUTLAR = {
      kalin: function () { satirIci("b"); }, egik: function () { satirIci("i"); },
      p: function () { blok("p"); }, h1: function () { blok("h1"); }, h2: function () { blok("h2"); }, h3: function () { blok("h3"); },
      q: function () { blok("q"); }, ul: function () { blok("ul"); }, ol: function () { blok("ol"); },
      baglanti: baglantiPenceresi, temizle: bicimTemizle
    };

    /* ---- Araç çubuğu ---- */
    function aracDugme(simge, etiket, ad, kisayol) {
      var b = V.simgeDugme(simge, etiket + (kisayol ? " (" + kisayol + ")" : ""), function () { KOMUTLAR[ad](); }, { sinif: "dugme dugme-simge zengin-dugme", ozn: { "data-komut": ad, "aria-pressed": "false" }, tabIndex: -1 });
      b.addEventListener("mousedown", function (o) { o.preventDefault(); }); /* yazı alanındaki seçim kaybolmasın */
      return b;
    }
    var blokDugme = el("button", { sinif: "dugme dugme-kucuk dugme-hayalet zengin-blok", type: "button", tabIndex: 0, title: "Paragraf biçimi", ozn: { "aria-haspopup": "menu", "aria-label": "Paragraf biçimi: Normal yazı" } },
      el("span", { sinif: "zengin-blok-ad", metin: "Normal yazı" }), V.simge("acilirOk", 16));
    blokDugme.addEventListener("mousedown", function (o) { o.preventDefault(); });
    blokDugme.addEventListener("click", function () {
      araligiGeriYukle();
      V.acilirMenu(blokDugme, function (kutu, kapat) {
        [["p", "Normal yazı", "Ctrl+Alt+0"], ["h1", "Başlık 1", "Ctrl+Alt+1"], ["h2", "Başlık 2", "Ctrl+Alt+2"], ["h3", "Başlık 3", "Ctrl+Alt+3"], ["q", "Alıntı", "Ctrl+Shift+9"]].forEach(function (x) {
          var oge = V.menuOgesi(null, x[1], function () { kapat(false); KOMUTLAR[x[0]](); });
          oge.classList.add("zengin-menu-" + x[0]);
          oge.appendChild(el("kbd", { metin: x[2] }));
          kutu.appendChild(oge);
        });
      }, { etiket: "Paragraf biçimi" });
    });
    var dugmeler = [
      blokDugme,
      aracDugme("kalin", "Kalın", "kalin", "Ctrl+B"),
      aracDugme("egik", "Eğik", "egik", "Ctrl+I"),
      aracDugme("noktaliListe", "Madde listesi", "ul", "Ctrl+Shift+8"),
      aracDugme("siraliListe", "Numaralı liste", "ol", "Ctrl+Shift+7"),
      aracDugme("baglanti", "Bağlantı", "baglanti", "Ctrl+K"),
      aracDugme("temizleBicim", "Biçimi temizle", "temizle", "Ctrl+\\")
    ];
    var araclar = el("div", { sinif: "zengin-araclar", ozn: { role: "toolbar", "aria-label": "Biçim araçları" } });
    dugmeler.forEach(function (b, i) {
      if (i === 1 || i === 3 || i === 5) araclar.appendChild(el("span", { sinif: "zengin-ayrac", ozn: { "aria-hidden": "true" } }));
      araclar.appendChild(b);
    });
    /* Araç çubuğunda ← → ile gezilir (tek sekme durağı) */
    araclar.addEventListener("keydown", function (o) {
      var i = dugmeler.indexOf(document.activeElement);
      if (i < 0) return;
      var j = o.key === "ArrowRight" ? i + 1 : o.key === "ArrowLeft" ? i - 1 : o.key === "Home" ? 0 : o.key === "End" ? dugmeler.length - 1 : null;
      if (j === null) return;
      o.preventDefault();
      j = (j + dugmeler.length) % dugmeler.length;
      dugmeler.forEach(function (b, k) { b.tabIndex = k === j ? 0 : -1; });
      dugmeler[j].focus();
    });

    function ustBlok(d) {
      while (d && d !== alan && d.parentNode !== alan && !(d.nodeName === "LI" && d.parentNode.parentNode === alan)) d = d.parentNode;
      return d && d !== alan ? d : null;
    }
    function durumYenile() {
      var sel = secim();
      if (!sel || !sel.rangeCount || !alan.contains(sel.anchorNode)) return;
      var r = sel.getRangeAt(0);
      var n = r.startContainer;
      /* Seçim bir elemanın kenarındaysa içindeki ilk yazıya bak */
      if (n.nodeType === 1 && n.childNodes[r.startOffset] && !r.collapsed) { n = n.childNodes[r.startOffset]; while (n.firstChild) n = n.firstChild; }
      var d = n.nodeType === 3 ? n.parentNode : n;
      var kalin = !!(d.closest && d.closest("strong, b") && alan.contains(d.closest("strong, b")));
      var egik = !!(d.closest && d.closest("em, i") && alan.contains(d.closest("em, i")));
      var bag = !!(d.closest && d.closest("a") && alan.contains(d.closest("a")));
      var b = ustBlok(d);
      var tur = !b ? "p" : b.nodeName === "LI" ? b.parentNode.nodeName.toLowerCase() : b.nodeName === "BLOCKQUOTE" ? "q" : /^H[1-3]$/.test(b.nodeName) ? b.nodeName.toLowerCase() : "p";
      function bas(ad, v) { var e = araclar.querySelector('[data-komut="' + ad + '"]'); if (e) e.setAttribute("aria-pressed", v ? "true" : "false"); }
      bas("kalin", kalin); bas("egik", egik); bas("ul", tur === "ul"); bas("ol", tur === "ol"); bas("baglanti", bag);
      var ad = TUR_ADI[tur === "ul" || tur === "ol" ? "p" : tur];
      blokDugme.querySelector(".zengin-blok-ad").textContent = tur === "ul" || tur === "ol" ? TUR_ADI[tur] : ad;
      blokDugme.setAttribute("aria-label", "Paragraf biçimi: " + (tur === "ul" || tur === "ol" ? TUR_ADI[tur] : ad));
    }

    /* ---- Klavye ---- */
    alan.addEventListener("keydown", function (o) {
      var ctrl = o.ctrlKey || o.metaKey;
      var k = o.key;
      function dur() { o.preventDefault(); o.stopPropagation(); }
      if (ctrl && !o.altKey && !o.shiftKey && (k === "z" || k === "Z")) { dur(); geriAl(); return; }
      if (ctrl && !o.altKey && ((k === "y" || k === "Y") || (o.shiftKey && (k === "z" || k === "Z")))) { dur(); yinele(); return; }
      if (ctrl && !o.altKey && !o.shiftKey && (k === "b" || k === "B")) { dur(); KOMUTLAR.kalin(); return; }
      if (ctrl && !o.altKey && !o.shiftKey && (k === "i" || k === "I")) { dur(); KOMUTLAR.egik(); return; }
      if (ctrl && !o.altKey && !o.shiftKey && (k === "k" || k === "K")) { dur(); KOMUTLAR.baglanti(); return; }
      if (ctrl && !o.altKey && k === "\\") { dur(); KOMUTLAR.temizle(); return; }
      if (ctrl && o.altKey && /^[0-3]$/.test(k)) { dur(); KOMUTLAR[k === "0" ? "p" : "h" + k](); return; }
      if (ctrl && o.altKey && o.code && /^Digit[0-3]$/.test(o.code)) { dur(); var n = o.code.slice(5); KOMUTLAR[n === "0" ? "p" : "h" + n](); return; }
      if (ctrl && o.shiftKey && (k === "8" || k === "*" || o.code === "Digit8")) { dur(); KOMUTLAR.ul(); return; }
      if (ctrl && o.shiftKey && (k === "7" || k === "&" || o.code === "Digit7")) { dur(); KOMUTLAR.ol(); return; }
      if (ctrl && o.shiftKey && (k === "9" || k === "(" || o.code === "Digit9")) { dur(); KOMUTLAR.q(); return; }
      if (k === "Enter" && !o.shiftKey && !ctrl) {
        /* boş alıntı ya da başlık satırında Enter: normal yazıya dön */
        var sel = secim();
        var b = sel && sel.rangeCount ? ustBlok(sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentNode : sel.anchorNode) : null;
        if (b && (b.nodeName === "BLOCKQUOTE") && !b.textContent.trim()) { o.preventDefault(); blok("p"); }
      }
    });

    alan.addEventListener("beforeinput", function (o) {
      if (o.inputType === "historyUndo") { o.preventDefault(); geriAl(); return; }
      if (o.inputType === "historyRedo") { o.preventDefault(); yinele(); return; }
      if (o.inputType === "formatBold") { o.preventDefault(); KOMUTLAR.kalin(); return; }
      if (o.inputType === "formatItalic") { o.preventDefault(); KOMUTLAR.egik(); return; }
      if (/^insert/.test(o.inputType) && o.inputType !== "insertParagraph" && o.inputType !== "insertLineBreak" && alan.textContent.length >= sinir) {
        o.preventDefault();
        V.bildir("Yazı en çok " + sinir.toLocaleString("tr-TR") + " harf olabilir.");
      }
    });

    alan.addEventListener("input", function (o) {
      if (!yaziyor) { gecmiseEkle(); yaziyor = true; }
      yerles();
      bosYenile();
      if (!alan.firstChild) alan.appendChild(el("p", null, el("br")));
      if (o && o.inputType === "insertText" && (o.data === " " || o.data === "\u00a0")) otoBicim();
      bildir();
    });

    /* Satır başında "# ", "## ", "### ", "- ", "* ", "1. ", "> " yazınca biçime çevir */
    function otoBicim() {
      var sel = secim();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) return;
      var b = ustBlok(sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentNode : sel.anchorNode);
      if (!b || b.nodeName !== "P") return;
      var r = document.createRange();
      r.setStart(b, 0);
      try { r.setEnd(sel.anchorNode, sel.anchorOffset); } catch (e) { return; }
      var once = r.toString();
      var m = /^(#{1,3}|[-*]|1[.)]|>)[ \u00a0]$/.exec(once);
      if (!m) return;
      var tur = m[1] === ">" ? "q" : m[1][0] === "#" ? "h" + m[1].length : m[1][0] === "1" ? "ol" : "ul";
      islem(function (model) {
        var i = seciliSatirlar(model)[0];
        bastanSil(model[i], once.length);
        model[i].t = tur;
      });
    }

    alan.addEventListener("paste", function (o) {
      var cd = o.clipboardData || window.clipboardData;
      if (!cd) return;
      o.preventDefault();
      var html = cd.getData("text/html");
      var duz = cd.getData("text/plain") || cd.getData("text");
      var yeni = html ? htmldenModel(html) : metindenModel(duz);
      if (!yeni.length) return;
      if (uzunluk(domdanModel(alan)) + uzunluk(yeni) > sinir) { V.bildir("Yapıştırılan yazı çok uzun. Yazı en çok " + sinir.toLocaleString("tr-TR") + " harf olabilir.", { tur: "hata" }); return; }
      islem(function (model) { araya(model, yeni); });
    });
    alan.addEventListener("drop", function (o) { o.preventDefault(); V.bildir("Buraya sürükleyip bırakılamıyor. Kopyalayıp yapıştırın."); });
    /* Düzenlerken bağlantıya Ctrl ile tıklayınca yeni sekmede aç */
    alan.addEventListener("click", function (o) {
      var a = o.target.closest && o.target.closest("a");
      if (!a || !alan.contains(a)) return;
      o.preventDefault();
      if (o.ctrlKey || o.metaKey) { var h = adresDenetle(a.getAttribute("href")); if (h) window.open(h, "_blank", "noopener,noreferrer"); }
    });

    var api = {
      eleman: alan, araclar: araclar,
      model: function () { return temizle(domdanModel(alan), sinir); },
      ayarla: function (model) { modeliYaz(temizle(model, sinir)); gecmis = []; ileri = []; yaziyor = false; yerles.iptal(); simdiki = JSON.stringify(domdanModel(alan)); },
      odakla: function (sona) { alan.focus({ preventScroll: true }); if (sona) sonaKoy(); },
      komut: function (ad) { if (KOMUTLAR[ad]) KOMUTLAR[ad](); },
      geriAl: geriAl, yinele: yinele,
      bosMu: function () { return bosMu(domdanModel(alan)); }
    };
    api.ayarla(s.model || []);
    return api;
  }

  V.zengin = Object.freeze({
    TURLER: TURLER, TUR_ADI: TUR_ADI,
    duzenleyici: duzenleyici, dom: dom, temizle: temizle,
    htmldenModel: htmldenModel, metindenModel: metindenModel, domdanModel: domdanModel,
    metin: metin, bosMu: bosMu, uzunluk: uzunluk, kelimeSayisi: kelimeSayisi
  });
})();
