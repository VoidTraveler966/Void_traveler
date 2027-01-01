/* =========================================================
   Void's — uygulamaların ortak iskeleti (kabuk.js)
   arac.js'in üstüne kurulur. Tasks, Calendar, Saved, Forms, Blog ve
   Docs'un tekrar eden parçaları burada:
   kayıt koleksiyonu, ayarlar, üst çubuk + yan menü bağlama,
   boş ekran, renk paleti, yedek menüsü, sürükleyip sıralama,
   tarih yardımcıları, güvenli bağlantı denetimi.
   Sıra: depo.js -> simgeler.js -> arac.js -> kabuk.js -> hesap.js -> uygulama.js
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var depo = window.depo;
  var el = V.el;

  /* ---------- 1. Renk paleti (Notes ile aynı renkler) ---------- */
  V.RENKLER = [
    ["varsayilan", "Varsayılan"], ["kirmizi", "Kırmızı"], ["turuncu", "Turuncu"], ["sari", "Sarı"],
    ["yesil", "Yeşil"], ["turkuaz", "Turkuaz"], ["mavi", "Mavi"], ["lacivert", "Lacivert"],
    ["mor", "Mor"], ["pembe", "Pembe"], ["gri", "Gri"]
  ];
  V.RENK_ADLARI = {};
  V.RENKLER.forEach(function (r) { V.RENK_ADLARI[r[0]] = r[1]; });

  /* Renk seçme ızgarası. nokta: true ise renkler güçlü tonla (etkinlik, klasör) gösterilir */
  V.renkIzgarasi = function (secili, secince, secenek) {
    var s = secenek || {};
    var izgara = el("div", { sinif: "renk-izgara", ozn: { role: "group", "aria-label": s.etiket || "Renk" } });
    V.RENKLER.forEach(function (r) {
      if (s.varsayilansiz && r[0] === "varsayilan") return;
      var zemin = s.nokta ? (r[0] === "varsayilan" ? "var(--vurgu)" : "var(--nokta-" + r[0] + ")") : "var(--renk-" + r[0] + ")";
      izgara.appendChild(el("button", {
        sinif: "renk-secim", type: "button", title: r[1],
        ozn: { role: "menuitemradio", "aria-checked": r[0] === secili ? "true" : "false", "aria-label": r[1] },
        stil: { background: zemin, "border-color": r[0] === "varsayilan" ? "var(--kenar-guclu)" : "var(--nokta-" + r[0] + ")", color: s.nokta ? "var(--zemin)" : "var(--metin)" },
        on: { click: function () { secince(r[0]); } }
      }, r[0] === secili ? V.simge("onay", 18) : null));
    });
    return izgara;
  };

  V.renkGecerli = function (r) { return Object.prototype.hasOwnProperty.call(V.RENK_ADLARI, r) ? r : "varsayilan"; };

  /* ---------- 2. Kayıt koleksiyonu: her kayıt ayrı anahtar ---------- */
  V.koleksiyon = function (onek, temizle) {
    var k = { onek: onek, kayitlar: new Map() };
    k.yukle = async function () {
      k.kayitlar.clear();
      var anahtarlar = await depo.listele(onek);
      var veriler = await Promise.all(anahtarlar.map(function (a) { return depo.oku(a); }));
      veriler.forEach(function (v, i) {
        var t = temizle(v);
        if (t && onek + t.id === anahtarlar[i]) k.kayitlar.set(t.id, t); /* bozuk kayıt görmezden gelinir, silinmez */
      });
      return k;
    };
    /* Değişme tarihini yeniler ve yazar */
    k.kaydet = async function (kayit) {
      kayit.degisme = V.simdi();
      await depo.yaz(onek + kayit.id, kayit);
      k.kayitlar.set(kayit.id, kayit);
      return kayit;
    };
    /* "Geri al" için: kaydı olduğu gibi geri yazar */
    k.geriYaz = async function (kayit) {
      await depo.yaz(onek + kayit.id, kayit);
      k.kayitlar.set(kayit.id, kayit);
      return kayit;
    };
    k.sil = async function (id) { await depo.sil(onek + id); k.kayitlar.delete(id); };
    k.al = function (id) { return k.kayitlar.get(id) || null; };
    k.hepsi = function () { return Array.from(k.kayitlar.values()); };
    k.boyut = function () { return k.kayitlar.size; };
    k.dogrula = function (anahtar, veri) { var t = temizle(veri); return t && anahtar === onek + t.id ? t : null; };
    return k;
  };

  /* Tek kayıtlık ayarlar (görünüm, sıralama vb.) */
  V.ayarlar = function (anahtar, varsayilan, temizle) {
    var a = { deger: Object.assign({}, varsayilan) };
    a.yukle = async function () {
      var v = await depo.oku(anahtar);
      var t = v && typeof v === "object" ? temizle(v) : null;
      a.deger = t ? Object.assign({}, varsayilan, t, { id: "ayarlar", olusturma: v.olusturma, degisme: v.degisme }) : Object.assign({}, varsayilan);
      return a.deger;
    };
    a.kaydet = async function () {
      var an = V.simdi();
      a.deger = Object.assign({}, a.deger, { id: "ayarlar", olusturma: a.deger.olusturma || an, degisme: an });
      try { await depo.yaz(anahtar, a.deger); } catch (h) { V.hataGoster(h, "Tercih kaydedilemedi."); }
    };
    a.dogrula = function (k, v) {
      if (k !== anahtar || !v || typeof v !== "object" || !V.gecerliTarihMi(v.olusturma) || !V.gecerliTarihMi(v.degisme)) return null;
      var t = temizle(v);
      return t ? Object.assign({}, t, { id: "ayarlar", olusturma: v.olusturma, degisme: v.degisme }) : null;
    };
    return a;
  };

  /* Temel kayıt alanlarını denetler; doğruysa yeni nesnenin iskeletini verir */
  V.kayitIskeleti = function (v) {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    if (typeof v.id !== "string" || !v.id || v.id.length > 60) return null;
    if (!V.gecerliTarihMi(v.olusturma) || !V.gecerliTarihMi(v.degisme)) return null;
    return { id: v.id, olusturma: v.olusturma, degisme: v.degisme };
  };
  V.metinAl = function (v, en, varsayilan) { return typeof v === "string" ? v.slice(0, en) : (varsayilan === undefined ? "" : varsayilan); };
  V.kopya = function (o) { return JSON.parse(JSON.stringify(o)); };

  V.dene = async function (is, hataMesaji) {
    try { return await is(); }
    catch (h) { V.hataGoster(h, hataMesaji || "İşlem yapılamadı."); return undefined; }
  };

  /* ---------- 3. Kabuk: üst çubuk, yan menü, arama, yüzen düğme ---------- */
  V.kabukBaglan = function (s) {
    var d = {
      kabuk: document.getElementById("kabuk"),
      yan: document.getElementById("yan-menu"),
      ana: document.getElementById("icerik"),
      arama: document.getElementById("arama-kutusu"),
      ustSag: document.getElementById("ust-sag"),
      yuzen: document.getElementById("yuzen-dugme")
    };
    var menuDugme = document.getElementById("menu-dugmesi");
    menuDugme.appendChild(V.simge("menu"));
    d.cekmece = V.cekmece(d.kabuk, menuDugme, d.yan);

    if (d.arama) {
      var kap = d.arama.parentNode;
      kap.insertBefore(V.simge("ara", 20), d.arama).classList.add("simge-arama");
      var temizleDugme = V.simgeDugme("kapat", "Aramayı temizle", function () { d.aramaTemizle(); }, { hidden: true });
      kap.appendChild(temizleDugme);
      var gecikmeli = V.gecikmeli(function () { if (s.aramada) s.aramada(d.arama.value); }, 140);
      d.arama.addEventListener("input", function () { temizleDugme.hidden = !d.arama.value; gecikmeli(); });
      d.arama.addEventListener("keydown", function (o) {
        if (o.key === "Escape") { o.preventDefault(); if (d.arama.value) d.aramaTemizle(); else d.arama.blur(); }
        else if (o.key === "Enter") { o.preventDefault(); gecikmeli.hemen(); if (s.aramaEnter) s.aramaEnter(); }
      });
      d.aramaTemizle = function (odaklanma) {
        d.arama.value = ""; temizleDugme.hidden = true;
        gecikmeli.iptal();
        if (s.aramada) s.aramada("");
        if (odaklanma !== false) d.arama.focus();
      };
      d.aramaDegeri = function () { return d.arama.value; };
    } else {
      d.aramaTemizle = function () {};
      d.aramaDegeri = function () { return ""; };
    }

    (s.ustDugmeler || []).forEach(function (b) { d.ustSag.appendChild(b); });
    if (s.hesap && V.hesapDugmesi) d.ustSag.appendChild(V.hesapDugmesi(s.hesap));
    d.ustSag.appendChild(V.temaDugmesi());
    d.ustSag.appendChild(V.simgeDugme("klavye", "Klavye kısayolları (?)", function () { V.kisayolPenceresi(s.kisayollar || []); }, { sinif: "dugme dugme-simge genis-ekran" }));

    if (d.yuzen && s.yeni) {
      d.yuzen.appendChild(V.simge("arti", 28));
      d.yuzen.addEventListener("click", s.yeni);
    }
    if (s.kisayollar) V.kisayollar(s.kisayollar);
    return d;
  };

  /* ---------- 3b. Kayıtlar başka sekmede ya da cihazda değişince ----------
     s.yukle   kayıtları yeniden okur
     s.ciz     ekranı çizer
     s.taslak  açık düzenleyici varsa { kayit, koleksiyon, yeni } verir, yoksa null
     s.birak   açık taslağı bırakır (ardından s.ciz o kaydı yeniden açar)
     s.bekliyor  yazılmayı bekleyen değişiklik var mı
     s.yanCiz  yalnız yan menüyü çizer (düzenleyiciye dokunmadan) */
  var YAZI_ALANI = "input, textarea, select, [contenteditable='true']";

  /* Yeniden çizince imleç ve kaydırma yerinde kalsın */
  function yeriTut(ana) {
    var a = document.activeElement, ust = window.scrollY;
    var sira = a && ana.contains(a) ? Array.prototype.indexOf.call(ana.querySelectorAll(YAZI_ALANI), a) : -1;
    var konum = null;
    if (sira >= 0) {
      try {
        if (a.isContentEditable) {
          var sec = window.getSelection();
          if (sec.rangeCount && a.contains(sec.getRangeAt(0).startContainer)) {
            var r = sec.getRangeAt(0).cloneRange(); r.collapse(true); r.setStart(a, 0);
            konum = r.toString().length;
          }
        } else konum = a.selectionStart;
      } catch (e) { konum = null; }
    }
    return function () {
      var y = sira >= 0 ? ana.querySelectorAll(YAZI_ALANI)[sira] : null;
      if (y && y.nodeName === a.nodeName) {
        y.focus({ preventScroll: true });
        try {
          if (konum !== null && y.isContentEditable) {
            var g = document.createTreeWalker(y, NodeFilter.SHOW_TEXT), d, kalan = konum;
            while ((d = g.nextNode())) {
              if (kalan <= d.data.length) { window.getSelection().collapse(d, kalan); break; }
              kalan -= d.data.length;
            }
          } else if (konum !== null) y.setSelectionRange(konum, konum);
        } catch (e) { /* tarih gibi alanlarda imleç yeri yok */ }
      }
      window.scrollTo(0, ust);
    };
  }

  V.disariyiDinle = function (s) {
    var ana = document.getElementById("icerik");
    var zaman = null;
    function mesgulMu() {
      if (document.querySelector(".acilir, dialog[open], .suruklenen")) return true; /* açık pencere elindeki kaydı kaybetmesin */
      if (s.bekliyor && s.bekliyor()) return true;
      if (s.taslak && s.taslak()) return false;
      var a = document.activeElement;
      return !!(a && a.value && ana.contains(a) && a.matches("input:not([type=checkbox]):not([type=radio]), textarea"));
    }
    async function yenile() {
      clearTimeout(zaman);
      if (mesgulMu()) { zaman = setTimeout(yenile, 500); return; }
      try { await s.yukle(); } catch (h) { V.hataGoster(h, "Kayıtlar yeniden okunamadı."); return; }
      var t = s.taslak ? s.taslak() : null;
      if (t) {
        var guncel = t.koleksiyon.al(t.kayit.id);
        if (t.yeni || (guncel && guncel.degisme === t.kayit.degisme)) { s.yanCiz(); return; }
        s.birak();
      }
      var geriKoy = yeriTut(ana);
      await s.ciz();
      geriKoy();
    }
    document.addEventListener("void-depo", V.gecikmeli(yenile, 60));
    if (V.hesapBaslat) V.hesapBaslat();
  };

  /* Uygulama açılırken hata olursa gösterilecek ekran */
  V.acilisHatasi = function (ana, ad, hata) {
    V.temizle(ana).appendChild(V.bosEkran("uyari", ad + " açılamadı", "Kayıtlar okunurken bir sorun çıktı. Sayfayı yenilemeyi deneyin.", ["Yenile", function () { location.reload(); }]));
    if (window.console) console.error(hata);
  };

  V.yanOge = function (simgeAdi, ad, s) {
    var o = s || {};
    return el("button", {
      sinif: "yan-oge", type: "button", ozn: { "aria-current": o.secili ? "page" : null },
      on: { click: o.tik }
    }, simgeAdi ? V.simge(simgeAdi) : null, el("span", { sinif: "yan-ad", metin: ad }),
      o.sayi ? el("span", { sinif: "yan-sayi", metin: String(o.sayi) }) : null,
      o.ek || null);
  };

  V.bosEkran = function (simgeAdi, baslik, metin, dugme) {
    var bos = el("div", { sinif: "bos-ekran" },
      el("div", { sinif: "bos-simge" }, V.simge(simgeAdi, 44)),
      el("h2", { metin: baslik }), metin ? el("p", { metin: metin }) : null);
    if (dugme) bos.appendChild(el("button", { sinif: "dugme dugme-ana", type: "button", metin: dugme[0], on: { click: dugme[1] } }));
    return bos;
  };

  /* Yan menünün sonuna yedek ve kısayol düğmeleri */
  V.yedekMenusu = function (kap, s) {
    kap.appendChild(el("div", { sinif: "yan-ayrac" }));
    kap.appendChild(V.yanOge("indir", "Yedek indir", {
      tik: async function () {
        var sayi = await V.dene(function () { return V.yedek.indir({ uygulama: s.uygulama, onekler: s.onekler, dosyaAdi: s.dosyaAdi }); }, "Yedek oluşturulamadı.");
        if (sayi !== undefined) V.bildir("Yedek indirildi (" + sayi + " kayıt)");
      }
    }));
    kap.appendChild(V.yanOge("yukle", "Yedekten geri yükle", {
      tik: async function () {
        var sonuc = await V.dene(function () { return V.yedek.geriYukle({ uygulama: s.uygulama, onekler: s.onekler, dogrula: s.dogrula }); },
          "Yedek geri yüklenemedi. Mevcut verileriniz olduğu gibi duruyor.");
        if (sonuc && sonuc.yazilan) {
          if (s.sonra) await s.sonra();
          V.bildir(sonuc.yazilan + " kayıt geri yüklendi" + (sonuc.atlanan ? ", " + sonuc.atlanan + " bozuk kayıt atlandı" : ""));
        }
      }
    }));
    kap.appendChild(V.yanOge("klavye", "Klavye kısayolları", { tik: function () { V.kisayolPenceresi(s.kisayollar || []); } }));
  };

  /* Bir düzenleme alanı için ortak pencere iskeleti: başlık, içerik, alt düğmeler */
  V.formPenceresi = function (s) {
    var baslikId = "fp-" + V.yeniId();
    var kapatDugme = V.simgeDugme("kapat", "Kapat", function () { p.kapat(null); });
    var alt = el("div", { sinif: "pencere-alt" });
    var govde = el("div", { sinif: "pencere-govde" },
      el("div", { sinif: "pencere-ust" }, el("h2", { id: baslikId, metin: s.baslik }), kapatDugme),
      el("div", { sinif: "pencere-icerik" }, s.icerik), alt);
    (s.dugmeler || []).forEach(function (b) { if (b) alt.appendChild(b); });
    var p = V.pencereAc(govde, { sinif: s.sinif || "", baslikId: baslikId, ilkOdak: s.ilkOdak, kapaninca: s.kapaninca, kapanmadan: s.kapanmadan });
    /* Ctrl+S / Ctrl+Enter: kaydet */
    govde.addEventListener("keydown", function (o) {
      if ((o.ctrlKey || o.metaKey) && (o.key === "s" || o.key === "S" || o.key === "Enter") && s.kaydet) { o.preventDefault(); s.kaydet(); }
    });
    return p;
  };

  /* Etiket girdisi: yazıp Enter ya da virgül; çipler × ile silinir.
     V.etiketGirdisi(baslangic, { oneriler: ["fizik", ...], sayi: 10, uzunluk: 30 })
       -> { eleman, girdi, deger() } */
  V.etiketTemizle = function (e, uzunluk) { return String(e || "").trim().replace(/\s+/g, " ").replace(/^#/, "").slice(0, uzunluk || 30); };
  V.etiketGirdisi = function (baslangic, s) {
    var o = s || {};
    var sayi = o.sayi || 10, uzunluk = o.uzunluk || 30;
    var etiketler = (baslangic || []).slice();
    var kap = el("div", { sinif: "alan etiket-girdisi" });
    var girdi = el("input", { type: "text", placeholder: o.yerTutucu || "Etiket yazıp Enter'a basın", maxLength: uzunluk, ozn: { "aria-label": "Yeni etiket" } });
    var oneriler = el("datalist", { id: "etiket-onerileri-" + V.yeniId() });
    (o.oneriler || []).forEach(function (e) { oneriler.appendChild(el("option", { value: e })); });
    girdi.setAttribute("list", oneriler.id);
    function ciz() {
      Array.prototype.slice.call(kap.querySelectorAll(".cip")).forEach(function (c) { c.remove(); });
      etiketler.forEach(function (e) {
        kap.insertBefore(el("span", { sinif: "cip" }, "#" + e, el("button", { type: "button", title: "Kaldır", ozn: { "aria-label": "Etiketi kaldır: " + e }, on: { click: function () { etiketler = etiketler.filter(function (x) { return x !== e; }); ciz(); girdi.focus(); if (o.degisince) o.degisince(); } } }, V.simge("kapat", 12))), girdi);
      });
    }
    function ekle() {
      var once = etiketler.length;
      girdi.value.split(",").forEach(function (p) {
        var t = V.etiketTemizle(p, uzunluk);
        if (t && etiketler.length < sayi && !etiketler.some(function (x) { return V.normalle(x) === V.normalle(t); })) etiketler.push(t);
      });
      girdi.value = "";
      ciz();
      if (etiketler.length !== once && o.degisince) o.degisince();
    }
    girdi.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); ekle(); }
      else if (e.key === "Backspace" && !girdi.value && etiketler.length) { etiketler.pop(); ciz(); if (o.degisince) o.degisince(); }
    });
    girdi.addEventListener("blur", ekle);
    kap.addEventListener("click", function (e) { if (e.target === kap) girdi.focus(); });
    kap.appendChild(girdi);
    kap.appendChild(oneriler);
    ciz();
    return { eleman: kap, girdi: girdi, deger: function () { ekle(); return etiketler.slice(); } };
  };

  /* Etiketli giriş alanı */
  V.alan = function (etiket, girdi, ipucu) {
    var id = girdi.id || ("a-" + V.yeniId());
    girdi.id = id;
    return el("div", { sinif: "alan-grup" }, el("label", { sinif: "alan-etiket", htmlFor: id, metin: etiket }), girdi,
      ipucu ? el("div", { sinif: "alan-ipucu", metin: ipucu }) : null);
  };

  /* ---------- 4. Sürükleyip sıralama (fare, parmak ve klavye) ----------
     V.surukleSirala(kap, { oge: ".gorev", tutamak: ".tutamak", bitince: function (idler, tasinanId) {} })
     Tutamak bir düğmedir: odaklanınca ↑/↓ ile de taşınır. */
  V.surukleSirala = function (kap, s) {
    function sira(grup) { return Array.prototype.slice.call(grup.children).filter(function (e) { return e.matches(s.oge); }).map(function (e) { return e.dataset.id; }); }

    kap.addEventListener("pointerdown", function (o) {
      var t = o.target.closest(s.tutamak);
      if (!t || !kap.contains(t) || o.button > 0) return;
      var oge = t.closest(s.oge);
      if (!oge) return;
      o.preventDefault();
      var grup = oge.parentNode;
      var yer = el("div", { sinif: "surukle-yer" });
      yer.style.height = oge.offsetHeight + "px";
      var r = oge.getBoundingClientRect();
      var fark = o.clientY - r.top;
      oge.classList.add("suruklenen");
      oge.style.width = r.width + "px";
      oge.style.left = r.left + "px";
      oge.style.top = r.top + "px";
      grup.insertBefore(yer, oge);
      var tasindi = false;
      function hareket(m) {
        tasindi = true;
        oge.style.top = (m.clientY - fark) + "px";
        var kardesler = Array.prototype.slice.call(grup.children).filter(function (e) { return e !== yer && e !== oge && e.matches(s.oge); });
        var onune = null;
        for (var i = 0; i < kardesler.length; i++) {
          var q = kardesler[i].getBoundingClientRect();
          if (m.clientY < q.top + q.height / 2) { onune = kardesler[i]; break; }
        }
        if (onune) grup.insertBefore(yer, onune); else grup.appendChild(yer);
        if (yer.nextSibling !== oge) grup.appendChild(oge); /* sürüklenen öğe gruptaki sırayı bozmasın diye sona alınır */
        /* kenara yaklaşınca sayfa kayar */
        if (m.clientY < 60) window.scrollBy(0, -12); else if (m.clientY > window.innerHeight - 60) window.scrollBy(0, 12);
      }
      function birak() {
        document.removeEventListener("pointermove", hareket);
        document.removeEventListener("pointerup", birak);
        document.removeEventListener("pointercancel", birak);
        oge.classList.remove("suruklenen");
        oge.style.width = oge.style.left = oge.style.top = "";
        grup.insertBefore(oge, yer);
        yer.remove();
        if (tasindi) s.bitince(sira(grup), oge.dataset.id);
        var tt = oge.querySelector(s.tutamak); if (tt) tt.focus({ preventScroll: true });
      }
      document.addEventListener("pointermove", hareket);
      document.addEventListener("pointerup", birak);
      document.addEventListener("pointercancel", birak);
    });

    kap.addEventListener("keydown", function (o) {
      var t = o.target.closest && o.target.closest(s.tutamak);
      if (!t || (o.key !== "ArrowUp" && o.key !== "ArrowDown")) return;
      var oge = t.closest(s.oge);
      var grup = oge.parentNode;
      var kardesler = Array.prototype.slice.call(grup.children).filter(function (e) { return e.matches(s.oge); });
      var i = kardesler.indexOf(oge);
      var j = o.key === "ArrowUp" ? i - 1 : i + 1;
      o.preventDefault();
      if (j < 0 || j >= kardesler.length) return;
      if (o.key === "ArrowUp") grup.insertBefore(oge, kardesler[j]); else grup.insertBefore(oge, kardesler[j].nextSibling);
      t.focus();
      s.bitince(sira(grup), oge.dataset.id);
    });
  };

  /* ---------- 5. Tarih yardımcıları (hafta pazartesi başlar) ---------- */
  function iki(n) { return (n < 10 ? "0" : "") + n; }
  V.gunAnahtari = function (t) { return t.getFullYear() + "-" + iki(t.getMonth() + 1) + "-" + iki(t.getDate()); };
  V.gunCoz = function (s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var p = s.split("-").map(Number);
    var t = new Date(p[0], p[1] - 1, p[2]);
    return t.getMonth() === p[1] - 1 ? t : null;
  };
  V.gunGecerliMi = function (s) { return !!V.gunCoz(s); };
  V.saatGecerliMi = function (s) { return typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); };
  V.gunEkle = function (t, n) { var y = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n); return y; };
  V.ayEkle = function (t, n) {
    var y = new Date(t.getFullYear(), t.getMonth() + n, 1);
    var son = new Date(y.getFullYear(), y.getMonth() + 1, 0).getDate();
    y.setDate(Math.min(t.getDate(), son));
    return y;
  };
  V.haftaBasi = function (t) { var g = (t.getDay() + 6) % 7; return V.gunEkle(t, -g); }; /* pazartesi */
  V.haftaGunu = function (t) { return (t.getDay() + 6) % 7; }; /* 0 = pazartesi */
  V.bugun = function () { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); };
  V.AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  V.GUNLER = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
  V.GUNLER_KISA = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
  V.gunYaz = function (t, yilIle) {
    return t.getDate() + " " + V.AYLAR[t.getMonth()] + (yilIle ? " " + t.getFullYear() : "") + " " + V.GUNLER[V.haftaGunu(t)];
  };
  V.kisaGunYaz = function (t) {
    var b = V.bugun(), fark = Math.round((t - b) / 86400000);
    if (fark === 0) return "Bugün";
    if (fark === 1) return "Yarın";
    if (fark === -1) return "Dün";
    return t.getDate() + " " + V.AYLAR[t.getMonth()].slice(0, 3) + (t.getFullYear() !== b.getFullYear() ? " " + t.getFullYear() : "");
  };

  /* ---------- 6. Güvenli bağlantı: yalnız http ve https ---------- */
  V.guvenliAdres = function (ham) {
    var s = String(ham || "").trim();
    if (!s || s.length > 2000) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s; /* "ornek.com" yazılırsa https eklenir */
    var u;
    try { u = new URL(s); } catch (e) { return null; }
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname || u.username || u.password) return null;
    return u.href;
  };
  V.alanAdi = function (adres) { try { return new URL(adres).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };

  V.cssKacis = function (s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\\]\[]/g, "\\$&"); };
})();
