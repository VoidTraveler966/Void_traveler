/* =========================================================
   Void's — ortak arayüz simgeleri (simgeler.js)
   Hepsi bu aile için çizildi: 24x24 alan, 2px çizgi, yuvarlak uçlar.
   Kullanım: Void.simge("arti")  ya da  Void.simge("cop", 18)
   ========================================================= */
(function () {
  "use strict";

  /* p: yol, c: daire, r: dikdörtgen. "dolu" olanlar çizgi yerine boyanır. */
  var SIMGELER = {
    menu: [["p", "M4 7h16M4 12h16M4 17h10"]],
    ara: [["c", 11, 11, 6.5], ["p", "M16 16l4.5 4.5"]],
    bulut: [["p", "M7.5 18.5a4 4 0 0 1-.6-7.95 5.5 5.5 0 0 1 10.6-.6 4.3 4.3 0 0 1-.5 8.55"], ["p", "M12 20.5v-7M9.4 15.8l2.6-2.6 2.6 2.6"]],
    kisi: [["c", 12, 8.5, 4], ["p", "M4.5 20a7.5 7.5 0 0 1 15 0"]],
    kapat: [["p", "M6.5 6.5l11 11M17.5 6.5l-11 11"]],
    arti: [["p", "M12 5v14M5 12h14"]],
    not: [["p", "M6 3.5h8.5l4 4V20a.5.5 0 0 1-.5.5H6a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z"], ["p", "M14.5 3.5V7.5h4"], ["p", "M9 12h6M9 15.5h4"]],
    liste: [["p", "M4 6.5l1.6 1.6L8.8 5"], ["p", "M12 6.5h8"], ["p", "M4 12.5l1.6 1.6 3.2-3.1"], ["p", "M12 12.5h8"], ["p", "M5 18.5h2.5M12 18.5h8"]],
    raptiye: [["p", "M9 3.5h6l-1 5 3 3v2H7v-2l3-3z"], ["p", "M12 13.5v7"]],
    raptiyeDolu: [["p", "M9 3.5h6l-1 5 3 3v2H7v-2l3-3z", "dolu"], ["p", "M12 13.5v7"]],
    arsiv: [["r", 3.5, 4, 17, 5, 1.2], ["p", "M5.5 9v10.5h13V9"], ["p", "M10 13h4"]],
    arsivdenCikar: [["r", 3.5, 4, 17, 5, 1.2], ["p", "M5.5 9v10.5h13V9"], ["p", "M12 17.5v-5M9.6 14.6L12 12.2l2.4 2.4"]],
    cop: [["p", "M4 7h16"], ["p", "M9.5 7V4.5h5V7"], ["p", "M6.5 7l.9 12.6a1 1 0 0 0 1 .9h7.2a1 1 0 0 0 1-.9L17.5 7"], ["p", "M10 11v5.5M14 11v5.5"]],
    geriYukle: [["p", "M4.5 12a7.5 7.5 0 1 0 2.4-5.5"], ["p", "M4.5 4v4h4"]],
    renk: [["p", "M12 3.5c3.6 4.2 6 7.3 6 10.2a6 6 0 0 1-12 0c0-2.9 2.4-6 6-10.2z"], ["p", "M9.2 14.2a2.8 2.8 0 0 0 2.6 2.6"]],
    etiket: [["p", "M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.3 7.3a1 1 0 0 1-1.4 0z"], ["c", 8, 8, 1.6]],
    kalem: [["p", "M4.5 19.5l1-4.2L15.8 5a1.5 1.5 0 0 1 2.1 0l1.1 1.1a1.5 1.5 0 0 1 0 2.1L8.7 18.5z"], ["p", "M14 6.8l3.2 3.2"]],
    izgara: [["r", 4, 4, 7, 7, 1.5], ["r", 13, 4, 7, 7, 1.5], ["r", 4, 13, 7, 7, 1.5], ["r", 13, 13, 7, 7, 1.5]],
    satirlar: [["r", 4, 5, 16, 5.5, 1.5], ["r", 4, 13.5, 16, 5.5, 1.5]],
    gunes: [["c", 12, 12, 4], ["p", "M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"]],
    ay: [["p", "M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z"]],
    indir: [["p", "M12 4v11M7.5 10.5L12 15l4.5-4.5"], ["p", "M5 19.5h14"]],
    yukle: [["p", "M12 19.5v-11M7.5 13L12 8.5l4.5 4.5"], ["p", "M5 4.5h14"]],
    klavye: [["r", 2.5, 6, 19, 12, 2.5], ["p", "M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9"]],
    daha: [["c", 12, 5.5, 1.6, "dolu"], ["c", 12, 12, 1.6, "dolu"], ["c", 12, 18.5, 1.6, "dolu"]],
    kopya: [["r", 8.5, 8.5, 12, 12, 2], ["p", "M15.5 8.5V5.5a1.5 1.5 0 0 0-1.5-1.5H5.5A1.5 1.5 0 0 0 4 5.5V14a1.5 1.5 0 0 0 1.5 1.5h3"]],
    onay: [["p", "M5 12.5l4.5 4.5L19 7.5"]],
    parilti: [["p", "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"], ["p", "M18.5 16v4M16.5 18h4"]],
    yukari: [["p", "M12 19V5.5M6.5 11L12 5.5 17.5 11"]],
    asagi: [["p", "M12 5v13.5M6.5 13L12 18.5 17.5 13"]],
    uyari: [["p", "M12 3.5l9.5 16.5h-19z"], ["p", "M12 10v4.5M12 17.2h.01"]],
    bilgi: [["c", 12, 12, 8.5], ["p", "M12 11v5.5M12 7.8h.01"]],
    uzay: [["c", 12, 12, 5], ["p", "M3.5 15.5c-1.6-2.9 3.2-7.3 9-9.5 5.2-2 8.8-1.3 8.3 1.1"], ["p", "M20.5 8.5c1.6 2.9-3.2 7.3-9 9.5-5.2 2-8.8 1.3-8.3-1.1"]],
    fircaSil: [["p", "M5 19.5h14"], ["p", "M8 16l8.5-8.5a1.8 1.8 0 0 0-2.5-2.5L5.5 13.5 8 16z"]],
    sirala: [["p", "M7 4.5v15M4 16.5l3 3 3-3"], ["p", "M13 7h7M13 12h5M13 17h3"]]
  };

  var NS = "http://www.w3.org/2000/svg";

  function simge(ad, boyut) {
    var tanim = SIMGELER[ad];
    var svg = document.createElementNS(NS, "svg");
    var b = String(boyut || 22);
    svg.setAttribute("width", b);
    svg.setAttribute("height", b);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "simge simge-" + ad);
    if (!tanim) return svg;
    tanim.forEach(function (parca) {
      var e;
      var dolu = parca[parca.length - 1] === "dolu";
      if (parca[0] === "p") {
        e = document.createElementNS(NS, "path");
        e.setAttribute("d", parca[1]);
      } else if (parca[0] === "c") {
        e = document.createElementNS(NS, "circle");
        e.setAttribute("cx", parca[1]);
        e.setAttribute("cy", parca[2]);
        e.setAttribute("r", parca[3]);
      } else {
        e = document.createElementNS(NS, "rect");
        e.setAttribute("x", parca[1]);
        e.setAttribute("y", parca[2]);
        e.setAttribute("width", parca[3]);
        e.setAttribute("height", parca[4]);
        e.setAttribute("rx", parca[5]);
      }
      if (dolu) e.setAttribute("fill", "currentColor");
      svg.appendChild(e);
    });
    return svg;
  }

  window.Void = window.Void || {};
  window.Void.simge = simge;
  window.Void.simgeVarMi = function (ad) { return Object.prototype.hasOwnProperty.call(SIMGELER, ad); };
})();
