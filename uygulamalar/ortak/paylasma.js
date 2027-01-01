/* =========================================================
   Void's paylaşma katmanı — ortak/paylasma.js
   Forms ve Blog başkalarıyla paylaşılacak. Bunun için sonra bir
   sunucu bağlanacak. O zaman YALNIZ bu dosyadaki fonksiyonların
   içi değişir; uygulamalar aynı fonksiyonları çağırmaya devam eder.

   Şimdilik her şey bu cihazda, ortak/depo.js üzerinden çalışır:
     V.paylasma.paylas(tur, kayit)           -> { durum: "yakinda", mesaj }
     V.paylasma.cevapGonder(formId, cevaplar) -> kaydedilen cevap
     V.paylasma.cevaplariGetir(formId)        -> cevaplar (eskiden yeniye)
     V.paylasma.cevapSil(formId, cevapId)
     V.paylasma.cevapGeriYaz(cevap)           ("Geri al" için)
     V.paylasma.cevapSayilari()               -> Map(formId -> sayı)

   Cevap anahtarı: formlar:cevap:<formId>:<cevapId>
   Cevap kaydı: { id, olusturma, degisme, formId,
                  cevaplar: { <soruId>: "metin" | ["secenekId", ...] } }
   ========================================================= */
(function () {
  "use strict";

  var V = window.Void;
  var ONEK = "formlar:cevap:";
  var SINIR = { metin: 5000, secim: 50, soru: 200, kimlik: 60 };

  /* Paylaşma henüz yok: sunucu bağlanınca true olacak */
  var HAZIR = false;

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

  P.hazirMi = function () { return HAZIR; };

  P.YAKINDA_MESAJI = "Başkalarıyla paylaşma yakında geliyor. Şimdilik bu cihazda çalışır.";

  /* Bir formu ya da yazıyı başkalarına açar. Sunucu gelene kadar bir şey göndermez. */
  P.paylas = async function (tur, kayit) {
    void tur; void kayit;
    return { durum: "yakinda", mesaj: P.YAKINDA_MESAJI };
  };

  /* Bir formun cevabını kaydeder (şimdilik bu cihaza) */
  P.cevapGonder = async function (formId, cevaplar) {
    var c = V.kayitOlustur({ formId: formId, cevaplar: cevaplar });
    var t = cevapTemizle(c);
    if (!t) { var h = new Error("Cevap kaydedilemedi: bilgiler eksik ya da bozuk."); h.kod = "GECERSIZ_VERI"; throw h; }
    await depo.yaz(anahtar(formId, t.id), t);
    return t;
  };

  /* Bir formun bütün cevaplarını verir; bozuk kayıtlar görmezden gelinir, silinmez */
  P.cevaplariGetir = async function (formId) {
    var onek = ONEK + formId + ":";
    var anahtarlar = await depo.listele(onek);
    var veriler = await Promise.all(anahtarlar.map(function (a) { return depo.oku(a); }));
    var sonuc = [];
    veriler.forEach(function (v, i) {
      var t = cevapTemizle(v);
      if (t && t.formId === formId && anahtarlar[i] === onek + t.id) sonuc.push(t);
    });
    sonuc.sort(function (a, b) { return a.olusturma < b.olusturma ? -1 : a.olusturma > b.olusturma ? 1 : 0; });
    return sonuc;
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
    return sayilar;
  };

  /* Yedekten geri yüklerken cevap kaydını denetler */
  P.cevapDogrula = function (a, veri) {
    var t = cevapTemizle(veri);
    return t && a === anahtar(t.formId, t.id) ? t : null;
  };

  P.CEVAP_ONEKI = ONEK;

  /* "Paylaşma yakında" şeridi */
  P.yakindaSeridi = function (metin) {
    return V.el("div", { sinif: "yakinda-serit", ozn: { role: "note" } }, V.simge("paylas", 18),
      V.el("span", { metin: metin || P.YAKINDA_MESAJI }));
  };

  /* Paylaş düğmesine basınca açılan pencere */
  P.pencere = async function (tur, kayit, secenek) {
    var s = secenek || {};
    var sonuc = await P.paylas(tur, kayit);
    if (sonuc.durum !== "yakinda") return sonuc;
    var dugmeler = [{ metin: "Tamam", tur: s.yerel ? "hayalet" : "ana", deger: null, odak: !s.yerel }];
    if (s.yerel) dugmeler.push({ metin: s.yerel[0], tur: "ana", deger: "yerel", odak: true });
    var secim = await V.pencere({
      baslik: "Paylaşma yakında",
      icerik: V.el("div", null,
        V.el("p", { metin: s.aciklama || "Sunucu bağlanınca bunu bir bağlantıyla başkalarına açabileceksiniz." }),
        V.el("p", { sinif: "kucuk-yazi", metin: s.simdilik || "Şimdilik yalnız sizin cihazınızda çalışır." })),
      dugmeler: dugmeler
    });
    if (secim === "yerel" && s.yerel) s.yerel[1]();
    return sonuc;
  };

  V.paylasma = Object.freeze(P);
})();
