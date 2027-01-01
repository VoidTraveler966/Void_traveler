/* =========================================================
   Void's — ortak yardımcılar (arac.js)
   Bütün uygulamaların kullandığı küçük parçalar:
   güvenli eleman kurma, bildirim + "Geri al", kaydedildi göstergesi,
   pencere, açılır menü, klavye kısayolları, tema, yedek indir/geri yükle.
   Kural: kullanıcı yazısı ekrana YALNIZ textContent ile basılır.
   Gerekenler: ortak/depo.js ve ortak/simgeler.js bu dosyadan önce yüklenir.
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void = window.Void || {};

  /* ---------------------------------------------------------
     1. Eleman kurma (innerHTML kullanılmaz)
     V.el("button", { sinif: "dugme", metin: "Kaydet", on: { click: fn } }, cocuk1, cocuk2)
     --------------------------------------------------------- */
  V.el = function (etiket, ozellik) {
    var e = document.createElement(etiket);
    var o = ozellik || {};
    Object.keys(o).forEach(function (ad) {
      var deger = o[ad];
      if (deger === undefined || deger === null || deger === false) return;
      if (ad === "sinif") e.className = deger;
      else if (ad === "metin") e.textContent = String(deger);
      else if (ad === "on") Object.keys(deger).forEach(function (olay) { e.addEventListener(olay, deger[olay]); });
      else if (ad === "ozn") Object.keys(deger).forEach(function (k) {
        if (deger[k] !== undefined && deger[k] !== null && deger[k] !== false) e.setAttribute(k, deger[k] === true ? "" : String(deger[k]));
      });
      else if (ad === "veri") Object.keys(deger).forEach(function (k) { e.dataset[k] = String(deger[k]); });
      else if (ad === "stil") Object.keys(deger).forEach(function (k) { e.style.setProperty(k, deger[k]); });
      else e[ad] = deger; /* type, value, checked, id, title, hidden, tabIndex, placeholder... */
    });
    for (var i = 2; i < arguments.length; i++) ekle(e, arguments[i]);
    return e;
  };

  function ekle(ebeveyn, cocuk) {
    if (cocuk === null || cocuk === undefined || cocuk === false) return;
    if (Array.isArray(cocuk)) { cocuk.forEach(function (c) { ekle(ebeveyn, c); }); return; }
    if (typeof cocuk === "string" || typeof cocuk === "number") ebeveyn.appendChild(document.createTextNode(String(cocuk)));
    else ebeveyn.appendChild(cocuk);
  }

  V.temizle = function (e) { while (e.firstChild) e.removeChild(e.firstChild); return e; };

  /* Simgeli düğme: görünen yazı yoksa aria-label zorunlu */
  V.simgeDugme = function (simgeAdi, etiket, tiklayinca, ek) {
    var e = ek || {};
    var o = Object.assign({ sinif: "dugme dugme-simge", type: "button", title: etiket }, e);
    o.ozn = Object.assign({ "aria-label": etiket }, e.ozn || {}); /* ek özellikler etiketi silmesin */
    if (tiklayinca) o.on = Object.assign({ click: tiklayinca }, o.on || {});
    return V.el("button", o, V.simge(simgeAdi));
  };

  /* ---------------------------------------------------------
     2. Kimlik, tarih, metin
     --------------------------------------------------------- */
  V.yeniId = function () {
    var zaman = Date.now().toString(36);
    var rastgele = "";
    var sayilar = new Uint32Array(2);
    (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(sayilar) : (sayilar[0] = Math.random() * 4e9, sayilar[1] = Math.random() * 4e9);
    rastgele = sayilar[0].toString(36) + sayilar[1].toString(36).slice(0, 3);
    return zaman + "-" + rastgele;
  };

  V.simdi = function () { return new Date().toISOString(); };

  /* Her kayıtta bulunan üç alan */
  V.kayitOlustur = function (alanlar) {
    var an = V.simdi();
    return Object.assign({ id: V.yeniId(), olusturma: an, degisme: an }, alanlar || {});
  };

  V.gecerliTarihMi = function (s) { return typeof s === "string" && s.length <= 40 && !isNaN(Date.parse(s)); };

  /* Aramada büyük/küçük harf ve Türkçe harf farkını kaldırır: "Şeker" ~ "seker" */
  var HARF = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u", "â": "a", "î": "i", "û": "u" };
  V.normalle = function (s) {
    return String(s || "")
      .toLocaleLowerCase("tr")
      .replace(/[çğıöşüâîû]/g, function (h) { return HARF[h]; })
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  };

  V.kisalt = function (s, n) {
    s = String(s || "");
    if (s.length <= n) return s;
    var k = s.slice(0, n);
    /* emoji gibi iki parçalı karakterlerin yarısını bırakma */
    var son = k.charCodeAt(k.length - 1);
    if (son >= 0xd800 && son <= 0xdbff) k = k.slice(0, -1);
    var bosluk = k.search(/\s+\S*$/);
    if (bosluk > n * 0.6) k = k.slice(0, bosluk);
    return k + "…";
  };

  /* Türkçe alfabetik sıralama */
  V.karsilastir = function (a, b) { return String(a).localeCompare(String(b), "tr", { sensitivity: "base", numeric: true }); };

  var gunBicim, saatBicim, tamBicim;
  try {
    gunBicim = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
    saatBicim = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" });
    tamBicim = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" });
  } catch (e) { /* Intl yoksa aşağıda basit biçim kullanılır */ }

  /* "Bugün 14:05", "Dün 09:10", "3 Oca", "3 Oca 2025" */
  V.tarihYaz = function (iso) {
    var t = new Date(iso);
    if (isNaN(t)) return "";
    if (!gunBicim) return t.toLocaleString();
    var bugun = new Date(); bugun.setHours(0, 0, 0, 0);
    var gun = new Date(t); gun.setHours(0, 0, 0, 0);
    var fark = Math.round((bugun - gun) / 86400000);
    if (fark === 0) return "Bugün " + saatBicim.format(t);
    if (fark === 1) return "Dün " + saatBicim.format(t);
    if (t.getFullYear() === bugun.getFullYear()) return gunBicim.format(t);
    return tamBicim.format(t);
  };

  /* Bekleten çağrı: yazarken her harfte değil, durunca çalışır */
  V.gecikmeli = function (fn, ms) {
    var zamanlayici = null, sonArgumanlar = null;
    function calistir() { zamanlayici = null; var a = sonArgumanlar; sonArgumanlar = null; return fn.apply(null, a || []); }
    function sarmal() { sonArgumanlar = arguments; clearTimeout(zamanlayici); zamanlayici = setTimeout(calistir, ms); }
    sarmal.hemen = function () { if (zamanlayici) { clearTimeout(zamanlayici); return calistir(); } };
    sarmal.bekliyorMu = function () { return zamanlayici !== null; };
    sarmal.iptal = function () { clearTimeout(zamanlayici); zamanlayici = null; sonArgumanlar = null; };
    return sarmal;
  };

  V.hareketAzMi = function () {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  };

  /* ---------------------------------------------------------
     3. Bildirimler (toast) ve "Geri al"
     V.bildir("Not silindi", { geriAl: async () => {...} })
     --------------------------------------------------------- */
  var bildirimKutusu = null;

  function bildirimKutusuBul() {
    if (!bildirimKutusu) {
      bildirimKutusu = V.el("div", { sinif: "bildirimler", ozn: { role: "region", "aria-label": "Bildirimler" } });
    }
    /* Açık pencere varsa bildirim onun üstünde görünsün diye içine taşınır */
    var acik = document.querySelectorAll("dialog[open]");
    var hedef = acik.length ? acik[acik.length - 1] : document.body;
    if (bildirimKutusu.parentNode !== hedef) hedef.appendChild(bildirimKutusu);
    return bildirimKutusu;
  }

  V.bildir = function (mesaj, secenek) {
    var s = secenek || {};
    var kutu = bildirimKutusuBul();
    var hataMi = s.tur === "hata";
    var sure = s.sure || (s.geriAl ? 7000 : hataMi ? 7000 : 3500);
    var kapandi = false;

    var metin = V.el("span", { sinif: "bildirim-metin", metin: mesaj });
    var kutucuk = V.el("div", { sinif: "bildirim" + (hataMi ? " hata" : ""), ozn: { role: hataMi ? "alert" : "status", "aria-live": hataMi ? "assertive" : "polite" } }, metin);

    function kapat() {
      if (kapandi) return;
      kapandi = true;
      clearTimeout(zaman);
      kutucuk.classList.add("cikiyor");
      setTimeout(function () { if (kutucuk.parentNode) kutucuk.parentNode.removeChild(kutucuk); }, V.hareketAzMi() ? 0 : 130);
    }

    if (s.geriAl) {
      kutucuk.appendChild(V.el("button", {
        sinif: "dugme dugme-kucuk dugme-geri-al", type: "button", metin: "Geri al",
        on: { click: async function () { kapat(); try { await s.geriAl(); } catch (h) { V.hataGoster(h, "Geri alınamadı."); } } }
      }));
      kutucuk.dataset.geriAl = "1";
    }
    kutucuk.appendChild(V.el("button", {
      sinif: "dugme dugme-simge", type: "button", title: "Kapat", ozn: { "aria-label": "Bildirimi kapat" },
      on: { click: kapat }
    }, V.simge("kapat", 18)));

    /* En çok 3 bildirim görünür; eskisi kalkar */
    while (kutu.children.length >= 3) kutu.removeChild(kutu.firstChild);
    kutu.appendChild(kutucuk);
    var zaman = setTimeout(kapat, sure);
    kutucuk.addEventListener("mouseenter", function () { clearTimeout(zaman); });
    kutucuk.addEventListener("mouseleave", function () { if (!kapandi) zaman = setTimeout(kapat, 2500); });
    return { kapat: kapat, eleman: kutucuk };
  };

  /* Son "Geri al" bildirimini klavyeyle (Ctrl+Z) çalıştırmak için */
  V.sonGeriAl = function () {
    if (!bildirimKutusu) return false;
    var hepsi = bildirimKutusu.querySelectorAll(".bildirim[data-geri-al] .dugme-geri-al");
    if (!hepsi.length) return false;
    hepsi[hepsi.length - 1].click();
    return true;
  };

  V.hataGoster = function (hata, yedekMesaj) {
    var mesaj = (hata && hata.kod && hata.message) ? hata.message : (yedekMesaj || "Bir şeyler ters gitti.");
    if (window.console && console.error) console.error(hata);
    V.bildir(mesaj, { tur: "hata" });
  };

  /* ---------------------------------------------------------
     4. Kaydedildi göstergesi
     --------------------------------------------------------- */
  V.kayitGostergesi = function () {
    var yazi = V.el("span", { metin: "" });
    var kok = V.el("span", { sinif: "kayit-durumu", ozn: { role: "status", "aria-live": "polite" } }, V.el("span", { sinif: "nokta", ozn: { "aria-hidden": "true" } }), yazi);
    function ayarla(durum, metin) { kok.dataset.durum = durum; yazi.textContent = metin; kok.title = metin; }
    ayarla("bos", "");
    return {
      eleman: kok,
      kaydediliyor: function () { ayarla("kaydediliyor", "Kaydediliyor…"); },
      kaydedildi: function () { ayarla("kaydedildi", "Kaydedildi"); },
      hata: function (m) { ayarla("hata", m || "Kaydedilemedi"); },
      bos: function () { ayarla("bos", ""); },
      durum: function () { return kok.dataset.durum; }
    };
  };

  /* ---------------------------------------------------------
     5. Pencere (diyalog)
     V.pencereAc(govde, { etiket, sinif, kapaninca }) -> { dialog, kapat }
     V.pencere({ baslik, icerik, dugmeler }) -> Promise<secilen deger | null>
     V.onayla({ baslik, mesaj, evet, tehlikeli }) -> Promise<boolean>
     --------------------------------------------------------- */
  V.pencereAc = function (govde, secenek) {
    var s = secenek || {};
    var d = V.el("dialog", { sinif: "pencere " + (s.sinif || ""), ozn: { "aria-label": s.etiket || null, "aria-labelledby": s.baslikId || null } });
    d.appendChild(govde);
    var oncekiOdak = document.activeElement;
    var kapaniyor = false;

    function bitir(deger) {
      if (d.open && d.close) d.close(); else d.removeAttribute("open");
      if (d.parentNode) d.parentNode.removeChild(d);
      if (bildirimKutusu && bildirimKutusu.parentNode === d) document.body.appendChild(bildirimKutusu);
      if (oncekiOdak && oncekiOdak.isConnected && oncekiOdak.focus) oncekiOdak.focus();
      else if (s.yedekOdak && s.yedekOdak.focus) s.yedekOdak.focus();
      if (s.kapaninca) s.kapaninca(deger);
    }

    function kapat(deger) {
      if (kapaniyor) return;
      if (s.kapanmadan && s.kapanmadan(deger) === false) return;
      kapaniyor = true;
      if (bildirimKutusu && bildirimKutusu.parentNode === d) document.body.appendChild(bildirimKutusu);
      if (V.hareketAzMi()) { bitir(deger); return; }
      d.classList.add("kapaniyor");
      setTimeout(function () { bitir(deger); }, 120);
    }

    /* Esc ve arka plana tıklama kapatır */
    d.addEventListener("cancel", function (o) { o.preventDefault(); kapat(null); });
    d.addEventListener("mousedown", function (o) { d._disBasildi = o.target === d; });
    d.addEventListener("click", function (o) { if (o.target === d && d._disBasildi) kapat(null); });
    d.addEventListener("keydown", function (o) {
      if (o.key === "Escape" && !d.showModal) { o.preventDefault(); kapat(null); }
    });

    document.body.appendChild(d);
    if (typeof d.showModal === "function") d.showModal();
    else d.setAttribute("open", "");
    var ilk = s.ilkOdak || d.querySelector("[autofocus], input, textarea, button");
    if (ilk && ilk.focus) ilk.focus();
    return { dialog: d, kapat: kapat };
  };

  V.pencere = function (s) {
    return new Promise(function (coz) {
      var baslikId = "pb-" + V.yeniId();
      var ust = V.el("div", { sinif: "pencere-ust" }, V.el("h2", { id: baslikId, metin: s.baslik || "" }));
      var icerik = V.el("div", { sinif: "pencere-icerik" });
      if (typeof s.icerik === "string") icerik.appendChild(V.el("p", { metin: s.icerik }));
      else if (s.icerik) icerik.appendChild(s.icerik);
      var alt = V.el("div", { sinif: "pencere-alt" });
      var govde = V.el("div", { sinif: "pencere-govde" }, ust, icerik, alt);
      var p = V.pencereAc(govde, { sinif: "pencere-kucuk " + (s.sinif || ""), baslikId: baslikId, kapaninca: coz, ilkOdak: null });
      var ilk = null;
      (s.dugmeler || [{ metin: "Tamam", tur: "ana", deger: true }]).forEach(function (b) {
        var dg = V.el("button", {
          sinif: "dugme " + (b.tur === "ana" ? "dugme-ana" : b.tur === "tehlike" ? "dugme-tehlike dolu" : "dugme-hayalet"),
          type: "button", metin: b.metin,
          on: { click: function () { p.kapat(b.deger); } }
        });
        alt.appendChild(dg);
        if (b.odak || (!ilk && b.tur !== "tehlike")) ilk = b.odak ? dg : (ilk || dg);
      });
      if (s.ilkOdak) s.ilkOdak.focus(); else if (ilk) ilk.focus();
    });
  };

  V.onayla = function (s) {
    return V.pencere({
      baslik: s.baslik, icerik: s.mesaj,
      dugmeler: [
        { metin: s.hayir || "Vazgeç", tur: "hayalet", deger: false, odak: true },
        { metin: s.evet || "Tamam", tur: s.tehlikeli ? "tehlike" : "ana", deger: true }
      ]
    }).then(function (d) { return d === true; });
  };

  /* ---------------------------------------------------------
     6. Açılır menü (renk seçici, "daha fazla" menüsü vb.)
     V.acilirMenu(capaDugmesi, function (kutu, kapat) { ... içerik ekle ... })
     Ok tuşlarıyla gezilir, Esc kapatır ve odağı düğmeye geri verir.
     --------------------------------------------------------- */
  var acikMenu = null;

  V.acilirMenu = function (capa, doldur, secenek) {
    var s = secenek || {};
    if (acikMenu) { var ayni = acikMenu.capa === capa; acikMenu.kapat(false); if (ayni) return null; }
    var kutu = V.el("div", { sinif: "acilir " + (s.sinif || ""), ozn: { role: s.rol || "menu", "aria-label": s.etiket || null } });

    function kapat(odagiGeriVer) {
      if (!kutu.parentNode) return;
      kutu.parentNode.removeChild(kutu);
      document.removeEventListener("mousedown", disTik, true);
      document.removeEventListener("touchstart", disTik, true);
      window.removeEventListener("resize", konumla);
      capa.setAttribute("aria-expanded", "false");
      if (acikMenu && acikMenu.kutu === kutu) acikMenu = null;
      if (odagiGeriVer !== false && capa.isConnected) capa.focus();
      if (s.kapaninca) s.kapaninca();
    }

    function disTik(o) { if (!kutu.contains(o.target) && !capa.contains(o.target)) kapat(false); }

    function ogeler() { return Array.prototype.slice.call(kutu.querySelectorAll('[role^="menuitem"], .renk-secim, input, button')).filter(function (e) { return !e.disabled; }); }

    kutu.addEventListener("keydown", function (o) {
      var liste = ogeler();
      var i = liste.indexOf(document.activeElement);
      var yazida = document.activeElement && document.activeElement.tagName === "INPUT";
      var ileri = o.key === "ArrowDown" || (o.key === "ArrowRight" && s.yatay && !yazida);
      var geri = o.key === "ArrowUp" || (o.key === "ArrowLeft" && s.yatay && !yazida);
      if (o.key === "Escape") { o.preventDefault(); o.stopPropagation(); kapat(); }
      else if (o.key === "Tab") { /* odak menüden dışarı kaçmasın */
        o.preventDefault();
        var sira = o.shiftKey ? (liste[i - 1] || liste[liste.length - 1]) : (liste[i + 1] || liste[0]);
        if (sira) sira.focus();
      }
      else if (ileri) { o.preventDefault(); (liste[i + 1] || liste[0]).focus(); }
      else if (geri) { o.preventDefault(); (liste[i - 1] || liste[liste.length - 1]).focus(); }
      else if (o.key === "Home" && !yazida) { o.preventDefault(); liste[0] && liste[0].focus(); }
      else if (o.key === "End" && !yazida) { o.preventDefault(); liste[liste.length - 1] && liste[liste.length - 1].focus(); }
    });

    function konumla() {
      var r = capa.getBoundingClientRect();
      var g = kutu.offsetWidth || 220, y = kutu.offsetHeight || 200;
      var sol = Math.min(Math.max(8, r.left), window.innerWidth - g - 8);
      var ust = r.bottom + 6;
      if (ust + y > window.innerHeight - 8) ust = Math.max(8, r.top - y - 6);
      kutu.style.left = sol + "px";
      kutu.style.top = ust + "px";
    }

    doldur(kutu, kapat);
    var acik = document.querySelectorAll("dialog[open]");
    (acik.length ? acik[acik.length - 1] : document.body).appendChild(kutu);
    capa.setAttribute("aria-expanded", "true");
    konumla();
    setTimeout(function () {
      document.addEventListener("mousedown", disTik, true);
      document.addEventListener("touchstart", disTik, true);
    }, 0);
    window.addEventListener("resize", konumla);
    var ilk = kutu.querySelector('[aria-checked="true"]') || ogeler()[0];
    if (ilk) ilk.focus();
    acikMenu = { kutu: kutu, capa: capa, kapat: kapat };
    return acikMenu;
  };

  V.menuOgesi = function (simgeAdi, metin, tiklayinca, ek) {
    var e = ek || {};
    return V.el("button", {
      sinif: "acilir-oge" + (e.tehlikeli ? " tehlikeli" : ""), type: "button", ozn: { role: "menuitem" },
      on: { click: tiklayinca }
    }, simgeAdi ? V.simge(simgeAdi, 20) : null, V.el("span", { metin: metin }));
  };

  /* ---------------------------------------------------------
     7. Klavye kısayolları
     V.kisayollar([{ tus: "n", aciklama: "Yeni not", calis: fn }, { tus: "s", ctrl: true, ... }])
     Yazı alanındayken yalnız Ctrl/⌘ ile olanlar çalışır.
     --------------------------------------------------------- */
  V.yaziAlaniMi = function (e) {
    if (!e || !e.tagName) return false;
    var t = e.tagName;
    return t === "INPUT" || t === "TEXTAREA" || t === "SELECT" || !!e.isContentEditable ||
      !!(e.closest && e.closest('[contenteditable="true"]'));
  };

  V.kisayollar = function (liste) {
    document.addEventListener("keydown", function (o) {
      if (o.defaultPrevented || o.isComposing) return;
      var ctrl = o.ctrlKey || o.metaKey;
      var tus = (o.key || "").toLocaleLowerCase("tr");
      for (var i = 0; i < liste.length; i++) {
        var k = liste[i];
        if (k.yalnizGoster) continue; /* yalnız kısayol listesinde görünür, işi başka yerde yapılır */
        var tusTutar = k.tus === tus || (k.tus === "?" && o.key === "?");
        if (!tusTutar) continue;
        if (!!k.ctrl !== ctrl) continue;
        if (k.shift !== undefined && k.shift !== o.shiftKey) continue;
        if (o.altKey && !k.alt) continue;
        if ((!ctrl || k.yazidaDegil) && V.yaziAlaniMi(document.activeElement)) continue;
        if (!k.penceredeDe && document.querySelector("dialog[open]")) continue;
        if (k.kosul && !k.kosul()) continue;
        o.preventDefault();
        k.calis(o);
        return;
      }
    });
  };

  V.kisayolPenceresi = function (liste) {
    var tablo = V.el("table", { sinif: "kisayol-tablo" });
    var govde = V.el("tbody");
    liste.filter(function (k) { return k.aciklama; }).forEach(function (k) {
      var tuslar = V.el("td");
      (k.gosterim || ((k.ctrl ? "Ctrl+" : "") + (k.shift ? "Shift+" : "") + k.tus.toLocaleUpperCase("tr"))).split(" / ").forEach(function (g, i) {
        if (i) tuslar.appendChild(document.createTextNode(" / "));
        tuslar.appendChild(V.el("kbd", { metin: g }));
      });
      govde.appendChild(V.el("tr", null, V.el("td", { metin: k.aciklama }), tuslar));
    });
    tablo.appendChild(govde);
    return V.pencere({ baslik: "Klavye kısayolları", icerik: tablo, dugmeler: [{ metin: "Kapat", tur: "ana", deger: true }] });
  };

  /* ---------------------------------------------------------
     8. Tema (koyu / açık) — bütün uygulamalarda ortak: "ortak:tema"
     --------------------------------------------------------- */
  V.tema = {
    gecerli: "koyu",
    uygula: function (ad) {
      V.tema.gecerli = ad === "acik" ? "acik" : "koyu";
      if (V.tema.gecerli === "acik") document.documentElement.setAttribute("data-tema", "acik");
      else document.documentElement.removeAttribute("data-tema");
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", V.tema.gecerli === "acik" ? "#f3f4fb" : "#0a0b1e");
      document.dispatchEvent(new CustomEvent("void-tema", { detail: V.tema.gecerli }));
    },
    baslat: async function () {
      var kayitli = null;
      try { kayitli = await window.depo.oku("ortak:tema"); } catch (e) { /* okunamazsa varsayılan */ }
      var ad = kayitli && kayitli.ad;
      V.tema.uygula(ad); /* seçilmemişse koyu */
      document.body.classList.remove("yukleniyor");
    },
    degistir: async function () {
      var yeni = V.tema.gecerli === "acik" ? "koyu" : "acik";
      V.tema.uygula(yeni);
      try {
        var eski = await window.depo.oku("ortak:tema");
        var an = V.simdi();
        await window.depo.yaz("ortak:tema", { id: "tema", olusturma: (eski && eski.olusturma) || an, degisme: an, ad: yeni });
      } catch (h) { V.hataGoster(h, "Tema tercihi kaydedilemedi."); }
      return yeni;
    }
  };

  /* Tema düğmesi: simgesi ve etiketi temaya göre değişir */
  V.temaDugmesi = function () {
    var d = V.el("button", { sinif: "dugme dugme-simge", type: "button" });
    function yenile() {
      var acik = V.tema.gecerli === "acik";
      var etiket = acik ? "Koyu temaya geç" : "Açık temaya geç";
      V.temizle(d).appendChild(V.simge(acik ? "ay" : "gunes"));
      d.title = etiket + " (T)";
      d.setAttribute("aria-label", etiket);
    }
    d.addEventListener("click", function () { V.tema.degistir(); });
    document.addEventListener("void-tema", yenile);
    yenile();
    return d;
  };

  /* ---------------------------------------------------------
     9. Yedek indir / geri yükle (JSON)
     Kural: geri yükleme HİÇBİR kaydı silmez. Aynı kayıt varsa
     yalnız dosyadaki daha yeniyse üzerine yazılır. Bozuk dosya
     hiçbir şeyi değiştirmez.
     --------------------------------------------------------- */
  var YEDEK_BICIM = "voids-yedek";
  var EN_BUYUK_YEDEK = 8 * 1024 * 1024;

  V.yedek = {
    /* Önekleri tutan bütün kayıtları tek JSON dosyası olarak indirir */
    indir: async function (s) {
      var kayitlar = {};
      var sayi = 0;
      for (var i = 0; i < s.onekler.length; i++) {
        var anahtarlar = await window.depo.listele(s.onekler[i]);
        for (var j = 0; j < anahtarlar.length; j++) {
          var veri = await window.depo.oku(anahtarlar[j]);
          if (veri !== null) { kayitlar[anahtarlar[j]] = veri; sayi++; }
        }
      }
      var paket = { bicim: YEDEK_BICIM, surum: 1, uygulama: s.uygulama, tarih: V.simdi(), kayitSayisi: sayi, kayitlar: kayitlar };
      var metin = JSON.stringify(paket, null, 1);
      var tarih = new Date().toISOString().slice(0, 10);
      V.dosyaIndir(metin, (s.dosyaAdi || s.uygulama) + "-yedek-" + tarih + ".json", "application/json");
      return sayi;
    },

    /* Dosya seçtirir ve metnini verir (seçilmezse null) */
    dosyaSec: function () {
      return new Promise(function (coz) {
        var girdi = V.el("input", { type: "file", accept: ".json,application/json", hidden: true });
        girdi.addEventListener("change", function () {
          var f = girdi.files && girdi.files[0];
          if (girdi.parentNode) girdi.parentNode.removeChild(girdi);
          if (!f) { coz(null); return; }
          if (f.size > EN_BUYUK_YEDEK) { coz({ hata: "Dosya çok büyük. Void's yedeği en çok 8 MB olabilir." }); return; }
          var okuyucu = new FileReader();
          okuyucu.onload = function () { coz({ ad: f.name, metin: String(okuyucu.result || "") }); };
          okuyucu.onerror = function () { coz({ hata: "Dosya okunamadı." }); };
          okuyucu.readAsText(f, "utf-8");
        });
        document.body.appendChild(girdi);
        girdi.click();
      });
    },

    /* Dosya metnini çözer ve her kaydı uygulamanın denetçisinden geçirir.
       dogrula(anahtar, veri) -> temizlenmiş veri ya da null (geçersiz)
       Dönen: { kayitlar: [{anahtar, veri}], atlanan } — hata varsa Error fırlatır. */
    coz: function (metin, s) {
      var paket;
      try { paket = JSON.parse(metin); } catch (e) { throw V.yedekHatasi("Bu dosya okunamadı: geçerli bir JSON dosyası değil."); }
      if (!paket || typeof paket !== "object" || paket.bicim !== YEDEK_BICIM || !paket.kayitlar || typeof paket.kayitlar !== "object" || Array.isArray(paket.kayitlar)) {
        throw V.yedekHatasi("Bu dosya bir Void's yedeği değil.");
      }
      if (paket.uygulama !== s.uygulama) {
        throw V.yedekHatasi("Bu yedek başka bir uygulamaya ait" + (typeof paket.uygulama === "string" ? " (" + V.kisalt(paket.uygulama, 40) + ")" : "") + ".");
      }
      var sonuc = [], atlanan = 0;
      Object.keys(paket.kayitlar).forEach(function (anahtar) {
        var onekUygun = s.onekler.some(function (o) { return anahtar.indexOf(o) === 0; });
        var temiz = onekUygun ? s.dogrula(anahtar, paket.kayitlar[anahtar]) : null;
        if (temiz) sonuc.push({ anahtar: anahtar, veri: temiz });
        else atlanan++;
      });
      if (!sonuc.length) throw V.yedekHatasi(atlanan ? "Dosyadaki kayıtların hiçbiri geçerli değil. Hiçbir şey değiştirilmedi." : "Dosyada hiç kayıt yok.");
      return { kayitlar: sonuc, atlanan: atlanan };
    },

    /* Var olanı silmeden birleştirir. Önce ne olacağını hesaplar (kuru), sonra yazar. */
    plan: async function (kayitlar) {
      var eklenecek = [], guncellenecek = [], ayni = 0;
      for (var i = 0; i < kayitlar.length; i++) {
        var k = kayitlar[i];
        var mevcut = await window.depo.oku(k.anahtar);
        if (mevcut === null) eklenecek.push(k);
        else if (Date.parse(k.veri.degisme) > Date.parse(mevcut.degisme || 0)) guncellenecek.push(k);
        else ayni++;
      }
      return { eklenecek: eklenecek, guncellenecek: guncellenecek, ayni: ayni };
    },

    uygula: async function (plan) {
      var yazilan = 0;
      var hepsi = plan.eklenecek.concat(plan.guncellenecek);
      for (var i = 0; i < hepsi.length; i++) { await window.depo.yaz(hepsi[i].anahtar, hepsi[i].veri); yazilan++; }
      return yazilan;
    },

    /* Bütün akış: dosya seç -> çöz -> özet göster -> onaylanırsa yaz */
    geriYukle: async function (s) {
      var dosya = await V.yedek.dosyaSec();
      if (!dosya) return null;
      if (dosya.hata) { V.bildir(dosya.hata, { tur: "hata" }); return null; }
      var cozum;
      try { cozum = V.yedek.coz(dosya.metin, s); }
      catch (h) { V.bildir(h.message, { tur: "hata" }); return null; }
      var plan = await V.yedek.plan(cozum.kayitlar);
      var toplam = plan.eklenecek.length + plan.guncellenecek.length;
      var govde = V.el("div", null,
        V.el("p", { metin: "“" + V.kisalt(dosya.ad, 60) + "” dosyasında " + cozum.kayitlar.length + " geçerli kayıt var." }),
        V.el("ul", null,
          V.el("li", { metin: plan.eklenecek.length + " yeni kayıt eklenecek" }),
          V.el("li", { metin: plan.guncellenecek.length + " kayıt daha yeni sürümüyle güncellenecek" }),
          V.el("li", { metin: plan.ayni + " kayıt zaten güncel, dokunulmayacak" }),
          cozum.atlanan ? V.el("li", { metin: cozum.atlanan + " bozuk kayıt atlanacak" }) : null
        ),
        V.el("p", { metin: "Şu anki verilerin hiçbiri silinmez." })
      );
      if (!toplam) {
        await V.pencere({ baslik: "Yedekte yeni bir şey yok", icerik: govde, dugmeler: [{ metin: "Tamam", tur: "ana", deger: true }] });
        return { yazilan: 0 };
      }
      var evet = await V.pencere({
        baslik: "Yedek geri yüklensin mi?", icerik: govde,
        dugmeler: [{ metin: "Vazgeç", tur: "hayalet", deger: false }, { metin: "Geri yükle", tur: "ana", deger: true, odak: true }]
      });
      if (evet !== true) return null;
      var yazilan = await V.yedek.uygula(plan);
      return { yazilan: yazilan, atlanan: cozum.atlanan };
    }
  };

  V.yedekHatasi = function (m) { var h = new Error(m); h.kod = "YEDEK"; return h; };

  V.dosyaIndir = function (metin, ad, tur) {
    var blob = new Blob([metin], { type: (tur || "text/plain") + ";charset=utf-8" });
    var adres = URL.createObjectURL(blob);
    var a = V.el("a", { href: adres, download: ad, hidden: true });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(adres); if (a.parentNode) a.parentNode.removeChild(a); }, 1000);
  };

  /* ---------------------------------------------------------
     10. Kabuk: telefonda yan menü çekmecesi
     --------------------------------------------------------- */
  V.cekmece = function (kabuk, dugme, yanMenu) {
    function ac() { kabuk.classList.add("cekmece-acik"); dugme.setAttribute("aria-expanded", "true"); var ilk = yanMenu.querySelector("button"); if (ilk) ilk.focus(); }
    function kapat(odak) { if (!kabuk.classList.contains("cekmece-acik")) return; kabuk.classList.remove("cekmece-acik"); dugme.setAttribute("aria-expanded", "false"); if (odak !== false) dugme.focus(); }
    dugme.addEventListener("click", function () { kabuk.classList.contains("cekmece-acik") ? kapat() : ac(); });
    kabuk.addEventListener("keydown", function (o) { if (o.key === "Escape" && kabuk.classList.contains("cekmece-acik")) { o.preventDefault(); kapat(); } });
    var ortu = kabuk.querySelector(".ortu-katman");
    if (ortu) ortu.addEventListener("click", function () { kapat(); });
    return { ac: ac, kapat: kapat, acikMi: function () { return kabuk.classList.contains("cekmece-acik"); } };
  };

  /* Depo kalıcı değilse uyarı şeridi */
  V.kalicilikUyarisi = function (kap) {
    if (window.depo && window.depo.kalici === false) {
      kap.appendChild(V.el("div", { sinif: "serit uyari", ozn: { role: "status" } }, V.simge("uyari", 20),
        V.el("span", { metin: "Bu tarayıcı kayda izin vermiyor (gizli sekme olabilir). Yazdıklarınız sayfa kapanınca kaybolur. Yedek indirmeyi unutmayın." })));
    }
  };
})();
