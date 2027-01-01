/* =========================================================
   Void's — Void's Mail hesabı düğmesi ve penceresi (hesap.js)
   Kullanım: ustSag.appendChild(Void.hesapDugmesi("Notların"));
   Girişi ve eşitlemeyi depo.js yapar (depo.hesap), burası yalnız ekrandır.
   Gerekenler: depo.js, simgeler.js, arac.js bu dosyadan önce yüklenir.
   ========================================================= */
(function () {
  "use strict";
  var V = window.Void, el = V.el, h = window.depo.hesap;

  function durumYazisi() {
    var d = h.durum();
    if (d.ad === "calisiyor") return "Eşitleniyor… Void's Mail uykudaysa 1 dakika sürebilir.";
    if (d.ad === "hata") return "Şu an eşitlenemedi, kendiliğinden yeniden denenecek. Yazdıkların bu cihazda duruyor.";
    if (d.ad === "dolu") return "Void's Mail'deki yerin doldu, yeni değişiklikler yalnız bu cihazda. Çöp kutusunu boşaltıp uzun kayıtları silersen yeniden eşitlenir.";
    if (d.ad === "tamam") return "Eşitlendi: " + V.tarihYaz(d.zaman);
    return "";
  }

  /* neler: "Notların" gibi, cümle başında kullanılan ad */
  V.hesapDugmesi = function (neler) {
    var dugme = el("button", { sinif: "dugme dugme-simge hesap-dugmesi", type: "button", on: { click: pencere } });
    if (!h.acik) { dugme.hidden = true; return dugme; }

    function ciz() {
      var k = h.kisi();
      V.temizle(dugme);
      if (k && /^https:\/\//.test(k.resim || "")) dugme.appendChild(el("img", { src: k.resim, alt: "", referrerPolicy: "no-referrer" }));
      else dugme.appendChild(V.simge(k ? "kisi" : "bulut"));
      var ad = k ? "Hesap: " + k.ad : "Void's Mail ile gir";
      dugme.title = ad; dugme.setAttribute("aria-label", ad);
      dugme.dataset.durum = k ? h.durum().ad : "";
    }

    async function pencere() {
      var k = h.kisi();
      if (!k) {
        var gir = await V.pencere({
          baslik: neler + " her cihazda seninle olsun",
          icerik: el("div", null,
            el("p", { metin: "Void's Mail ile girersen " + neler.toLocaleLowerCase("tr") + " hesabına da kaydedilir, başka cihazda açınca orada olur. Bu cihazdakiler silinmez, hesabına eklenir." }),
            el("p", { sinif: "hesap-not", metin: "Girmeden de kullanabilirsin, o zaman yalnız bu tarayıcıda durur. Void's Mail'e şimdilik davetle üye olunur. Hesaba kaydedilenler uçtan uca şifreli değildir." })),
          dugmeler: [{ metin: "Vazgeç", tur: "hayalet", deger: false }, { metin: "Void's Mail ile gir", tur: "ana", deger: true, odak: true }]
        });
        if (!gir) return;
        V.bildir("Void's Mail açılıyor. Uykudaysa 1 dakika sürebilir.");
        try { await h.gir(); } catch (e) { V.hataGoster(e, "Giriş sayfası açılamadı."); }
        return;
      }
      var yazi = el("p", { metin: durumYazisi(), ozn: { role: "status" } });
      function yenile() { yazi.textContent = durumYazisi(); }
      document.addEventListener("void-hesap", yenile);
      var secim = await V.pencere({
        baslik: k.ad, icerik: yazi,
        dugmeler: [{ metin: "Çıkış yap", tur: "hayalet", deger: "cik" }, { metin: "Şimdi eşitle", tur: "hayalet", deger: "esitle" }, { metin: "Kapat", tur: "ana", deger: null, odak: true }]
      });
      document.removeEventListener("void-hesap", yenile);
      if (secim === "esitle") {
        await h.esitle();
        V.bildir(durumYazisi(), { tur: h.durum().ad === "tamam" ? null : "hata" });
      } else if (secim === "cik") cikis();
    }

    async function cikis() {
      var secim = await V.pencere({
        baslik: "Çıkış yapılsın mı?",
        icerik: neler + " hesabında kalır. Bu cihaz başkasının ya da ortaksa buradan da sil.",
        dugmeler: [{ metin: "Vazgeç", tur: "hayalet", deger: null }, { metin: "Bu cihazdan sil ve çık", tur: "tehlike", deger: "sil" }, { metin: "Çık, burada da kalsın", tur: "ana", deger: "kalsin", odak: true }]
      });
      if (!secim) return;
      var tamam = await h.cik(secim === "sil");
      if (tamam) V.bildir("Çıkış yapıldı");
      else V.bildir("Çıkış yapılmadı: bazı kayıtlar daha hesabına gitmedi, silinse kaybolurdu.", { tur: "hata" });
    }

    document.addEventListener("void-hesap", ciz);
    document.addEventListener("void-hesap-bitti", function () { V.bildir("Void's Mail girişinin süresi doldu. Yazdıkların bu cihazda duruyor, yeniden girebilirsin.", { tur: "hata" }); });
    ciz();
    return dugme;
  };

  /* Uygulama kendini çizdikten sonra çağırır */
  V.hesapBaslat = async function () {
    try {
      var k = await h.baslat(function (ad) {
        return V.onayla({
          baslik: "Bu cihazdaki kayıtlar eklensin mi?",
          mesaj: "Burada başka bir hesaptan kalan kayıtlar var. Devam edersen " + ad + " hesabına da eklenir.",
          evet: "Ekle ve gir", hayir: "Girme"
        });
      });
      if (k) V.bildir("Hoş geldin " + k.ad + "!");
    } catch (e) { V.hataGoster(e, "Giriş yapılamadı. Yeniden dene."); }
  };
})();
