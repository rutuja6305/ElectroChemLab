/* ============================================================================
   ElectroChemLab - Shared ES6+ application logic
   One file drives all three pages. Each page sets <body data-page="..."> and
   ONLY the matching initialiser runs, so there are zero null-DOM errors.
   Pages: "simulator" | "theory" | "applications"
   Libraries used (loaded in <head>): KaTeX (auto-render), Chart.js.
   ============================================================================ */
(function () {
  "use strict";

  /* ---------------------------------------------------------------------------
     1. DOMAIN DATA - standard reduction potentials at 298.15 K, 1 M, 1 atm
        n   = electrons in the reduction half-reaction
        E   = standard reduction potential (V) vs. SHE
        sol = aqueous ion colour used to tint the beaker
        tex = ion string for KaTeX rendering
     --------------------------------------------------------------------------- */
  var METALS = {
    Li: { name: "Lithium",   sym: "Li", n: 1, E: -3.04, ion: "Li\u207A",    tex: "Li^{+}",    sol: "#e0f2fe",
          note: "Strongest reducer here; the basis of Li-ion EV cells. Needs a sealed, dry electrolyte." },
    Mg: { name: "Magnesium", sym: "Mg", n: 2, E: -2.37, ion: "Mg\u00B2\u207A", tex: "Mg^{2+}", sol: "#f1f5f9",
          note: "Light sacrificial anode for cathodic protection of pipelines and tanks." },
    Al: { name: "Aluminum",  sym: "Al", n: 3, E: -1.66, ion: "Al\u00B3\u207A", tex: "Al^{3+}", sol: "#f8fafc",
          note: "Galvanized (Zn/Al) coatings protect steel; a passive oxide layer slows corrosion." },
    Zn: { name: "Zinc",      sym: "Zn", n: 2, E: -0.76, ion: "Zn\u00B2\u207A", tex: "Zn^{2+}", sol: "#e2e8f0",
          note: "Classic Daniell-cell anode and the most common sacrificial anode for ship hulls." },
    Fe: { name: "Iron",      sym: "Fe", n: 2, E: -0.44, ion: "Fe\u00B2\u207A", tex: "Fe^{2+}", sol: "#dcfce7",
          note: "Structural metal; corrodes preferentially when coupled to a nobler metal." },
    Cu: { name: "Copper",    sym: "Cu", n: 2, E:  0.34, ion: "Cu\u00B2\u207A", tex: "Cu^{2+}", sol: "#bae6fd",
          note: "Noble cathode in the Daniell cell; widely used for wiring and electrodes." },
    Ag: { name: "Silver",    sym: "Ag", n: 1, E:  0.80, ion: "Ag\u207A",    tex: "Ag^{+}",    sol: "#f3f4f6",
          note: "Highest E\u00B0 here; used in Ag-AgCl reference electrodes and high-grade contacts." }
  };
  var ORDER = ["Li", "Mg", "Al", "Zn", "Fe", "Cu", "Ag"];

  /* Physical constants (SI) */
  var R = 8.314;   // J / (mol K)
  var F = 96485;   // C / mol

  /* ---- tiny helpers ---- */
  function $(id) { return document.getElementById(id); }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function lcm(a, b) { return (a * b) / gcd(a, b); }
  function mod(n, m) { return ((n % m) + m) % m; }

  /* Format a number for the mono readouts */
  function fmt(c) {
    if (!isFinite(c)) return "\u2014";
    if (c === 0) return "0";
    if (c >= 0.01 && c < 1000) return parseFloat(c.toPrecision(3)).toString();
    return c.toExponential(2);
  }

  /* Log-scale slider mapping: 0..1000  <->  0.001..2.0 M */
  var LOG2 = Math.log10(2);
  var LOGRANGE = LOG2 + 3;
  function sliderToConc(s) { return Math.pow(10, -3 + (s / 1000) * LOGRANGE); }
  function concToSlider(c) { return Math.round(((Math.log10(c) + 3) / LOGRANGE) * 1000); }

  /* Render KaTeX inside an element (safe if KaTeX failed to load) */
  function renderMath(el) {
    if (el && typeof renderMathInElement === "function") {
      renderMathInElement(el, {
        delimiters: [
          { left: "\\[", right: "\\]", display: true },
          { left: "\\(", right: "\\)", display: false }
        ],
        throwOnError: false
      });
    }
  }

  /* ===========================================================================
     PAGE 1 - SIMULATOR
     ========================================================================= */
  function initSimulator() {
    var state = {
      left: "Zn",
      right: "Cu",
      temp: 298.15,
      conc: { Li: 1, Mg: 1, Al: 1, Zn: 1, Fe: 1, Cu: 1, Ag: 1 }
    };

    var anodeSide, cathodeSide, leftIsAnode, elecDir = 1;
    var bridgeCationDir = 1, bridgeAnionDir = -1;

    var wirePts = [], wireLen = 0, electrons = [];
    var bridgePts = [], bridgeLen = 0, bridgeDots = [];
    var lastDiagramKey = "", lastT = 0, rafId = null;
    var chart = null;

    function fillSelect(sel) {
      ORDER.forEach(function (k) {
        var o = document.createElement("option");
        o.value = k;
        o.textContent = METALS[k].name + "  (E\u00B0 = " + METALS[k].E.toFixed(2) + " V)";
        sel.appendChild(o);
      });
    }

    /* ---- Core electrochemistry ---- */
    function compute() {
      var L = METALS[state.left], Rm = METALS[state.right];

      if (L.E < Rm.E) { anodeSide = "left";  cathodeSide = "right"; }
      else if (Rm.E < L.E) { anodeSide = "right"; cathodeSide = "left"; }
      else {
        if (state.conc[state.left] <= state.conc[state.right]) { anodeSide = "left";  cathodeSide = "right"; }
        else { anodeSide = "right"; cathodeSide = "left"; }
      }

      var A = METALS[anodeSide === "left" ? state.left : state.right];
      var C = METALS[cathodeSide === "left" ? state.left : state.right];
      var ma = A.n, mc = C.n;
      var n = lcm(ma, mc);
      var ca = state.conc[anodeSide === "left" ? state.left : state.right];
      var cc = state.conc[cathodeSide === "left" ? state.left : state.right];

      var Q = Math.pow(ca, n / ma) / Math.pow(cc, n / mc);
      var E0 = C.E - A.E;
      var Ecell = E0 - (R * state.temp) / (n * F) * Math.log(Q);
      var dG = (-n * F * Ecell) / 1000;

      leftIsAnode = (anodeSide === "left");
      elecDir = leftIsAnode ? 1 : -1;
      bridgeCationDir = (cathodeSide === "right") ? 1 : -1;
      bridgeAnionDir = -bridgeCationDir;

      return {
        A: A, C: C, ma: ma, mc: mc, n: n, ca: ca, cc: cc, Q: Q,
        E0: E0, Ecell: Ecell, dG: dG, temp: state.temp,
        coeffA: n / ma, coeffC: n / mc
      };
    }

    /* ---- geometry helpers ---- */
    function polyLen(pts) {
      var L = 0;
      for (var i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      return L;
    }
    function pointAt(pts, dist) {
      var d = mod(dist, polyLen(pts));
      for (var i = 1; i < pts.length; i++) {
        var seg = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
        if (d <= seg) {
          var t = seg === 0 ? 0 : d / seg;
          return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t,
                   y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
        }
        d -= seg;
      }
      return pts[pts.length - 1];
    }

    /* ---- build / rebuild the SVG ---- */
    var SVGNS = "http://www.w3.org/2000/svg";

    function metalFill(sym) {
      if (sym === "Cu") return "url(#cuGrad)";
      if (sym === "Ag") return "url(#agGrad)";
      if (sym === "Li") return "url(#liGrad)";
      return "url(#znGrad)";
    }

    /* One beaker: glass, meniscus, metallic strip, leader label, external callout. */
    function beaker(x, cx, metal, role, cls, ids) {
      var accent = cls === "role-anode" ? "#FF4D00" : "#0057FF";
      var isLeft = x < 450;
      var leadX = cx + (isLeft ? -20 : 20);
      var labelX = cx + (isLeft ? -24 : 24);
      var anchor = isLeft ? "end" : "start";
      return '' +
        '<g>' +
          '<path d="M' + x + ',166 L' + x + ',396 Q' + x + ',410 ' + (x + 14) + ',410 L' + (x + 206) + ',410 Q' + (x + 220) + ',410 ' + (x + 220) + ',396 L' + (x + 220) + ',166 Z" fill="url(#glass)" stroke="#C9CFC8" stroke-width="1.5"/>' +
          '<rect x="' + (x - 4) + '" y="162" width="228" height="8" rx="2" fill="#FFFFFF" stroke="#C9CFC8" stroke-width="1.5"/>' +
          '<rect id="' + ids.liq + '" x="' + (x + 8) + '" y="300" width="204" height="110" fill="' + metal.sol + '" opacity="0.65"/>' +
          '<ellipse id="' + ids.surf + '" cx="' + cx + '" cy="300" rx="102" ry="9" fill="' + metal.sol + '" opacity="0.9" stroke="#C9CFC8" stroke-width="0.8"/>' +
          '<rect x="' + (x + 12) + '" y="172" width="14" height="228" fill="url(#shine)"/>' +
          '<rect x="' + (cx - 13) + '" y="112" width="26" height="270" rx="3" fill="' + metalFill(metal.sym) + '" stroke="#9AA2A8" stroke-width="1"/>' +
          '<rect x="' + (cx - 10) + '" y="116" width="4" height="262" fill="rgba(255,255,255,0.45)"/>' +
          '<line x1="' + cx + '" y1="112" x2="' + leadX + '" y2="94" stroke="#121212" stroke-width="1"/>' +
          '<text x="' + labelX + '" y="90" text-anchor="' + anchor + '" class="lbl">' + metal.sym + ' · E° ' + metal.E.toFixed(2) + ' V</text>' +
          '<circle cx="' + (x + 40) + '" cy="356" r="4" fill="' + metal.sol + '" stroke="#C9CFC8" stroke-width="0.8"/>' +
          '<circle cx="' + (x + 176) + '" cy="334" r="5" fill="' + metal.sol + '" stroke="#C9CFC8" stroke-width="0.8"/>' +
          '<g class="callout ' + (cls === "role-anode" ? "a" : "c") + '">' +
            '<rect x="' + (cx - 92) + '" y="424" width="184" height="30" rx="15" stroke="' + accent + '"/>' +
            '<text x="' + cx + '" y="444" text-anchor="middle" fill="' + accent + '">' + role + '</text>' +
          '</g>' +
          '<text id="' + ids.conc + '" x="' + cx + '" y="478" text-anchor="middle" class="sub"></text>' +
        '</g>';
    }

    function buildDiagram() {
      var L = METALS[state.left], Rm = METALS[state.right];
      var leftRole  = leftIsAnode ? "ANODE (−) · OXIDATION" : "CATHODE (+) · REDUCTION";
      var rightRole = leftIsAnode ? "CATHODE (+) · REDUCTION" : "ANODE (−) · OXIDATION";
      var leftCls  = leftIsAnode ? "role-anode" : "role-cathode";
      var rightCls = leftIsAnode ? "role-cathode" : "role-anode";

      var svg =
      '<svg id="cellSvg" viewBox="0 0 900 520" xmlns="http://www.w3.org/2000/svg">' +
        '<defs>' +
          '<linearGradient id="glass" x1="0" y1="0" x2="1" y2="0">' +
            '<stop offset="0" stop-color="#FFFFFF" stop-opacity="0.95"/>' +
            '<stop offset="0.2" stop-color="#FFFFFF" stop-opacity="0.15"/>' +
            '<stop offset="0.55" stop-color="#FFFFFF" stop-opacity="0.05"/>' +
            '<stop offset="0.85" stop-color="#FFFFFF" stop-opacity="0.4"/>' +
            '<stop offset="1" stop-color="#E4E9E2" stop-opacity="0.9"/>' +
          '</linearGradient>' +
          '<linearGradient id="shine" x1="0" y1="0" x2="1" y2="0">' +
            '<stop offset="0" stop-color="#FFFFFF" stop-opacity="0.8"/>' +
            '<stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>' +
          '</linearGradient>' +
          '<linearGradient id="cuGrad" x1="0" y1="0" x2="1" y2="0">' +
            '<stop offset="0" stop-color="#8C4632"/><stop offset="0.35" stop-color="#C86D51"/>' +
            '<stop offset="0.62" stop-color="#E8A68B"/><stop offset="1" stop-color="#9E523C"/>' +
          '</linearGradient>' +
          '<linearGradient id="znGrad" x1="0" y1="0" x2="1" y2="0">' +
            '<stop offset="0" stop-color="#6B7688"/><stop offset="0.4" stop-color="#94A3B8"/>' +
            '<stop offset="0.65" stop-color="#C9D2DE"/><stop offset="1" stop-color="#7C899B"/>' +
          '</linearGradient>' +
          '<linearGradient id="agGrad" x1="0" y1="0" x2="1" y2="0">' +
            '<stop offset="0" stop-color="#9AA6B4"/><stop offset="0.4" stop-color="#E2E8F0"/>' +
            '<stop offset="0.62" stop-color="#FFFFFF"/><stop offset="1" stop-color="#AEBAC8"/>' +
          '</linearGradient>' +
          '<linearGradient id="liGrad" x1="0" y1="0" x2="1" y2="0">' +
            '<stop offset="0" stop-color="#A8802B"/><stop offset="0.4" stop-color="#D4A537"/>' +
            '<stop offset="0.65" stop-color="#F2D98A"/><stop offset="1" stop-color="#B18B33"/>' +
          '</linearGradient>' +
        '</defs>' +

        /* external wire + electron-flow overlay */
        '<path d="M200,112 L200,56 L700,56 L700,112" fill="none" stroke="#121212" stroke-width="2.5" stroke-linecap="square" stroke-linejoin="miter"/>' +
        '<g id="electrons"></g>' +

        /* benchtop digital multimeter */
        '<g>' +
          '<rect x="344" y="8" width="212" height="86" fill="#FFFFFF" stroke="#121212" stroke-width="1.5"/>' +
          '<rect x="350" y="14" width="200" height="74" fill="#EAEAE4" stroke="#D4D4CE" stroke-width="1"/>' +
          '<rect x="356" y="20" width="134" height="62" fill="#DCE4D7" stroke="#BFC8BB" stroke-width="1"/>' +
          '<text x="423" y="32" text-anchor="middle" class="sub" style="font-size:12px; font-weight:600">DC VOLTS</text>' +
          '<text x="423" y="63" text-anchor="middle" class="lcd-text" id="voltText">1.100 V</text>' +
          '<circle cx="506" cy="36" r="8" fill="#FFFFFF" stroke="#121212" stroke-width="1.2"/>' +
          '<circle cx="506" cy="62" r="8" fill="#FFFFFF" stroke="#121212" stroke-width="1.2"/>' +
          '<text x="520" y="39" class="sub" style="font-size:12px; font-weight:600">COM</text>' +
          '<text x="520" y="65" class="sub" style="font-size:12px; font-weight:600">VΩ</text>' +
        '</g>' +

        beaker(90, 200, L, leftRole, leftCls, { liq: "liqL", surf: "surfL", conc: "concL" }) +
        beaker(590, 700, Rm, rightRole, rightCls, { liq: "liqR", surf: "surfR", conc: "concR" }) +

        /* hollow glass U-tube salt bridge */
        '<path d="M310,300 Q450,168 590,300" fill="none" stroke="#B9C1BA" stroke-width="24" stroke-linecap="round"/>' +
        '<path d="M310,300 Q450,168 590,300" fill="none" stroke="#FFFFFF" stroke-width="19" stroke-linecap="round"/>' +
        '<path d="M310,300 Q450,168 590,300" fill="none" stroke="#E6EBE1" stroke-width="11" stroke-linecap="round"/>' +
        '<text x="450" y="194" text-anchor="middle" class="sub">KCl SALT BRIDGE</text>' +
        '<g id="bridgeDots"></g>' +
      '</svg>';

      $("diagram").innerHTML = svg;

      wirePts = [{ x: 200, y: 112 }, { x: 200, y: 56 }, { x: 700, y: 56 }, { x: 700, y: 112 }];
      wireLen = polyLen(wirePts);
      bridgePts = [
        { x: 310, y: 300 }, { x: 352, y: 262 }, { x: 400, y: 238 }, { x: 450, y: 230 },
        { x: 500, y: 238 }, { x: 548, y: 262 }, { x: 590, y: 300 }
      ];
      bridgeLen = polyLen(bridgePts);

      var eg = $("electrons");
      electrons = [];
      for (var i = 0; i < 8; i++) {
        var c = document.createElementNS(SVGNS, "path");
        c.setAttribute("class", "electron");
        c.setAttribute("d", "M-4,-5 L4,0 L-4,5");
        eg.appendChild(c);
        electrons.push({ el: c, off: (wireLen / 8) * i });
      }

      var bg = $("bridgeDots");
      bridgeDots = [];
      [
        ["K\u207A", bridgeCationDir, "#0057FF", 0],
        ["Cl\u2212", bridgeAnionDir, "#FF4D00", bridgeLen / 4],
        ["K\u207A", bridgeCationDir, "#0057FF", bridgeLen / 2],
        ["Cl\u2212", bridgeAnionDir, "#FF4D00", bridgeLen * 3 / 4]
      ].forEach(function (s) {
        var g = document.createElementNS(SVGNS, "g");
        var c = document.createElementNS(SVGNS, "circle");
        c.setAttribute("r", "15");
        c.setAttribute("fill", "#FFFFFF");
        c.setAttribute("stroke", "#D4D4CE");
        var t = document.createElementNS(SVGNS, "text");
        t.setAttribute("text-anchor", "middle");
        t.setAttribute("y", "4");
        t.setAttribute("fill", s[2]);
        t.setAttribute("font-size", "12");
        t.setAttribute("font-weight", "600");
        t.setAttribute("font-family", "IBM Plex Mono, monospace");
        t.textContent = s[0];
        g.appendChild(c); g.appendChild(t);
        bg.appendChild(g);
        bridgeDots.push({ el: g, off: s[3], dir: s[1] });
      });

      lastDiagramKey = state.left + "|" + state.right + "|" + anodeSide;
    }

    /* ---- animation loop ---- */
    function loop(t) {
      var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0;
      lastT = t;
      var SPEED = 120;
      for (var i = 0; i < electrons.length; i++) {
        var e = electrons[i];
        e.off = mod(e.off + elecDir * SPEED * dt, wireLen);
        var p = pointAt(wirePts, e.off);
        var q = pointAt(wirePts, e.off + 2);
        var ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
        e.el.setAttribute("transform", "translate(" + p.x.toFixed(1) + "," + p.y.toFixed(1) + ") rotate(" + ang.toFixed(1) + ")");
      }
      for (var j = 0; j < bridgeDots.length; j++) {
        var d = bridgeDots[j];
        d.off = mod(d.off + d.dir * 32 * dt, bridgeLen);
        var pb = pointAt(bridgePts, d.off);
        d.el.setAttribute("transform", "translate(" + pb.x.toFixed(1) + "," + pb.y.toFixed(1) + ")");
      }
      rafId = requestAnimationFrame(loop);
    }

    /* ---- Chart.js Nernst curve ---- */
    function buildChart(r) {
      if (typeof Chart === "undefined") return;
      var xs = [], ys = [];
      var slope = (R * state.temp) / (r.n * F) * Math.LN10; // volts per decade of Q
      for (var x = -6; x <= 6; x += 0.5) { xs.push(x); ys.push(r.E0 - slope * x); }
      var cx = Math.log10(r.Q);
      var cy = r.Ecell;

      chart = new Chart($("nernstChart").getContext("2d"), {
        data: {
          labels: xs,
          datasets: [
            {
              type: "line",
              label: "Nernst curve",
              data: ys,
              borderColor: "#121212",
              borderWidth: 2,
              pointRadius: 0,
              fill: false,
              tension: 0.1
            },
            {
              type: "scatter",
              label: "Current state",
              data: [{ x: cx, y: cy }],
              pointRadius: 6,
              pointHoverRadius: 9,
              pointBackgroundColor: "#FFFFFF",
              pointBorderColor: "#121212",
              pointBorderWidth: 2
            },
            {
              type: "scatter",
              label: "Current state core",
              data: [{ x: cx, y: cy }],
              pointRadius: 3,
              pointBackgroundColor: "#121212",
              pointBorderColor: "#FFFFFF",
              pointBorderWidth: 1
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 260 },
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: function (c) { return c.dataset.label + ": " + c.parsed.y.toFixed(3) + " V"; } } }
          },
          scales: {
            x: {
              title: { display: true, text: "log₁₀ Q", color: "#4A4A46", font: { family: "IBM Plex Mono", size: 13 } },
              ticks: { color: "#4A4A46", font: { family: "IBM Plex Mono", size: 13 }, maxTicksLimit: 6 },
              grid: { color: "#D4D4CE" }
            },
            y: {
              title: { display: true, text: "E_cell (V)", color: "#4A4A46", font: { family: "IBM Plex Mono", size: 13 } },
              ticks: { color: "#4A4A46", font: { family: "IBM Plex Mono", size: 13 }, maxTicksLimit: 6 },
              grid: { color: "#D4D4CE" }
            }
          }
        }
      });
    }

    function updateChart(r) {
      if (!chart) return;
      var slope = (R * state.temp) / (r.n * F) * Math.LN10;
      var xs = [], ys = [];
      for (var x = -6; x <= 6; x += 0.5) { xs.push(x); ys.push(r.E0 - slope * x); }
      var cx = Math.max(-6, Math.min(6, Math.log10(r.Q)));
      chart.data.labels = xs;
      chart.data.datasets[0].data = ys;
      chart.data.datasets[1].data = [{ x: cx, y: r.Ecell }];
      chart.data.datasets[2].data = [{ x: cx, y: r.Ecell }];
      chart.update("none");
    }

    /* ---- KaTeX half-reaction banner ---- */
    function coef(c) { return c === 1 ? "" : c; }
    function renderBanner(r) {
      var A = r.A, C = r.C, n = r.n, ca = r.coeffA, cc = r.coeffC;
      var anode = coef(ca) + "\\text{" + A.name + "} \\rightarrow " + coef(ca) + A.tex + " + " + n + "e^{-}";
      var cathode = coef(cc) + C.tex + " + " + n + "e^{-} \\rightarrow " + coef(cc) + "\\text{" + C.name + "}";
      var net = coef(ca) + "\\text{" + A.name + "} + " + coef(cc) + C.tex +
                " \\rightarrow " + coef(ca) + A.tex + " + " + coef(cc) + "\\text{" + C.name + "}";
      var el = $("banner");
      el.innerHTML =
        '<div class="half anode"><div class="tag">Anode &middot; Oxidation</div>\\(' + anode + '\\)</div>' +
        '<div class="half cathode"><div class="tag">Cathode &middot; Reduction</div>\\(' + cathode + '\\)</div>' +
        '<div class="half net"><div class="tag">Balanced Net Ionic Equation</div>\\(' + net + '\\)</div>';
      renderMath(el);
    }

    /* ---- master render ---- */
    function render() {
      var r = compute();

      var key = state.left + "|" + state.right + "|" + anodeSide;
      if (key !== lastDiagramKey) buildDiagram();

      /* electrolyte colour + dynamic level (level tracks concentration) */
      var fL = 0.35 + 0.6 * ((Math.log10(state.conc[state.left]) + 3) / LOGRANGE);
      var fR = 0.35 + 0.6 * ((Math.log10(state.conc[state.right]) + 3) / LOGRANGE);
      var topL = 410 - fL * 190, topR = 410 - fR * 190;
      var liqL = $("liqL"), liqR = $("liqR"), surfL = $("surfL"), surfR = $("surfR");
      if (liqL) { liqL.setAttribute("y", topL.toFixed(1)); liqL.setAttribute("height", (410 - topL).toFixed(1)); liqL.setAttribute("fill", METALS[state.left].sol); }
      if (liqR) { liqR.setAttribute("y", topR.toFixed(1)); liqR.setAttribute("height", (410 - topR).toFixed(1)); liqR.setAttribute("fill", METALS[state.right].sol); }
      if (surfL) { surfL.setAttribute("cy", topL.toFixed(1)); surfL.setAttribute("fill", METALS[state.left].sol); }
      if (surfR) { surfR.setAttribute("cy", topR.toFixed(1)); surfR.setAttribute("fill", METALS[state.right].sol); }

      $("concL").textContent = "[" + METALS[state.left].ion + "] = " + fmt(state.conc[state.left]) + " M";
      $("concR").textContent = "[" + METALS[state.right].ion + "] = " + fmt(state.conc[state.right]) + " M";
      $("voltText").textContent = r.Ecell.toFixed(3) + " V";

      $("concA").value = concToSlider(state.conc[anodeSide === "left" ? state.left : state.right]);
      $("concC").value = concToSlider(state.conc[cathodeSide === "left" ? state.left : state.right]);
      $("concAVal").textContent = "[" + r.A.ion + "] = " + fmt(r.ca) + " M";
      $("concCVal").textContent = "[" + r.C.ion + "] = " + fmt(r.cc) + " M";
      $("tempVal").textContent = r.temp.toFixed(2) + " K";

      $("e0").textContent = r.E0.toFixed(3);
      $("qval").textContent = fmt(r.Q);
      $("ecell").textContent = r.Ecell.toFixed(3);
      $("dg").textContent = r.dG.toFixed(1);

      var badge = $("badge");
      if (r.Ecell > 1e-9) {
        badge.className = "badge good";
        badge.textContent = "Spontaneous · ΔG < 0";
      } else {
        badge.className = "badge bad";
        badge.textContent = "Non-Spontaneous · ΔG ≥ 0";
      }
      var tag = document.querySelector(".head-tag");
      if (tag) tag.textContent = leftIsAnode ? "ANODE → CATHODE" : "CATHODE ← ANODE";

      renderBanner(r);
      updateChart(r);

      var note = "";
      if (state.left === state.right) {
        note = "Concentration cell: both electrodes are " + r.A.name +
          ". The more dilute side is the anode; E\u00B0cell = 0, so the voltage comes only from the concentration gradient.";
      } else if (anodeSide !== "left") {
        note = "Note: " + r.A.name + " (right) has the lower E\u00B0, so it is the true anode. " +
          "Electrons flow right \u2192 left and the ANODE / CATHODE badges have swapped.";
      }
      $("roleNote").textContent = note;
    }

    function setPreset(name) {
      var P = {
        daniell: { left: "Zn", right: "Cu", a: 1, c: 1, temp: 298.15 },
        liag:    { left: "Li", right: "Ag", a: 1, c: 1, temp: 298.15 },
        concell: { left: "Cu", right: "Cu", a: 0.001, c: 2.0, temp: 298.15 }
      }[name];
      if (!P) return;
      state.left = P.left; state.right = P.right; state.temp = P.temp;
      state.conc[P.left] = P.a; state.conc[P.right] = P.c;
      $("leftSel").value = P.left;
      $("rightSel").value = P.right;
      $("tempRange").value = P.temp;
      render();
    }

    /* ---- wire controls ---- */
    fillSelect($("leftSel"));
    fillSelect($("rightSel"));
    $("leftSel").value = state.left;
    $("rightSel").value = state.right;
    $("tempRange").value = state.temp;

    $("leftSel").addEventListener("change", function (e) { state.left = e.target.value; render(); });
    $("rightSel").addEventListener("change", function (e) { state.right = e.target.value; render(); });
    $("tempRange").addEventListener("input", function (e) { state.temp = +e.target.value; render(); });
    $("concA").addEventListener("input", function (e) {
      state.conc[anodeSide === "left" ? state.left : state.right] = sliderToConc(+e.target.value); render();
    });
    $("concC").addEventListener("input", function (e) {
      state.conc[cathodeSide === "left" ? state.left : state.right] = sliderToConc(+e.target.value); render();
    });
    Array.prototype.forEach.call(document.querySelectorAll(".pill"), function (b) {
      b.addEventListener("click", function () { setPreset(b.getAttribute("data-preset")); });
    });

    render();
    buildChart(compute());
    rafId = requestAnimationFrame(loop);

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { if (rafId) cancelAnimationFrame(rafId); rafId = null; }
      else { lastT = 0; rafId = requestAnimationFrame(loop); }
    });
  }

  /* ===========================================================================
     PAGE 2 - THEORY : filterable standard-potential table
     ========================================================================= */
  function initTheory() {
    var tb = $("potTable");
    if (!tb) return;
    var MAXABS = 3.04;

    ORDER.slice().sort(function (x, y) { return METALS[x].E - METALS[y].E; }).forEach(function (k) {
      var m = METALS[k];
      var tr = document.createElement("tr");
      tr.setAttribute("data-name", m.name.toLowerCase());
      tr.setAttribute("data-sign", m.E >= 0 ? "pos" : "neg");
      var cls = m.E >= 0 ? "pos" : "neg";
      var w = Math.min(50, (Math.abs(m.E) / MAXABS) * 50);
      tr.innerHTML =
        "<td>" + m.name + " (" + m.sym + ")</td>" +
        "<td>" + m.ion + " + " + m.n + "e\u207B &rarr; " + m.sym + "</td>" +
        "<td class='pot " + cls + "'>" + (m.E >= 0 ? "+" : "") + m.E.toFixed(2) + " V</td>" +
        "<td class='bar-cell'><div class='bar-track'><div class='bar-fill " + cls + "' style='width:" + w.toFixed(1) + "%'></div></div></td>" +
        "<td>" + m.note + "</td>";
      tb.appendChild(tr);
    });

    var search = $("potSearch");
    var chips = document.querySelectorAll(".filter-chip");
    var activeSign = "all";

    function applyFilter() {
      var q = (search && search.value ? search.value : "").trim().toLowerCase();
      var rows = tb.querySelectorAll("tr");
      var visible = 0;
      Array.prototype.forEach.call(rows, function (row) {
        var nameOk = row.getAttribute("data-name").indexOf(q) !== -1;
        var signOk = activeSign === "all" || row.getAttribute("data-sign") === activeSign;
        var show = nameOk && signOk;
        row.style.display = show ? "" : "none";
        if (show) visible++;
      });
      var empty = $("potEmpty");
      if (empty) empty.classList.toggle("is-hidden", visible !== 0);
    }

    if (search) search.addEventListener("input", applyFilter);
    Array.prototype.forEach.call(chips, function (c) {
      c.addEventListener("click", function () {
        Array.prototype.forEach.call(chips, function (x) { x.classList.remove("active"); });
        c.classList.add("active");
        activeSign = c.getAttribute("data-filter");
        applyFilter();
      });
    });

    renderMath(document.querySelector(".app") || document.body);
  }

  /* ===========================================================================
     PAGE 3 - APPLICATIONS : 5-question self-test with progress bar
     ========================================================================= */
  function initApplications() {
    var QUIZ = [
      {
        q: "In a galvanic cell, which electrode is the anode?",
        opts: [
          "The electrode with the higher reduction potential",
          "The electrode where oxidation occurs (lower E\u00B0)",
          "The electrode where reduction occurs",
          "The salt bridge"
        ],
        correct: 1,
        why: "The anode is where oxidation happens. It is the metal with the LOWER (more negative) standard reduction potential."
      },
      {
        q: "For the Daniell cell (Zn\u2502Zn\u00B2\u207A \u2016 Cu\u00B2\u207A\u2502Cu), what is E\u00B0cell?",
        opts: ["-1.10 V", "0.00 V", "+1.10 V", "+0.42 V"],
        correct: 2,
        why: "E\u00B0cell = E\u00B0cathode \u2212 E\u00B0anode = (+0.34) \u2212 (\u22120.76) = +1.10 V."
      },
      {
        q: "How does increasing the cathode ion concentration affect Ecell (Nernst)?",
        opts: [
          "It decreases Ecell",
          "It increases Ecell",
          "It has no effect",
          "It makes the cell non-spontaneous"
        ],
        correct: 1,
        why: "Raising a reactant (cathode ion) lowers Q, and Ecell = E\u00B0 \u2212 (RT/nF)lnQ, so Ecell increases."
      },
      {
        q: "A cell has Ecell = 0.00 V. What does this mean?",
        opts: [
          "The reaction is fast",
          "The cell is at equilibrium / dead (\u0394G = 0)",
          "The temperature is 0 K",
          "The salt bridge is missing"
        ],
        correct: 1,
        why: "Ecell = 0 means \u0394G = \u2212nFEcell = 0: the cell is at equilibrium and can do no more electrical work (a dead cell)."
      },
      {
        q: "Why is zinc used as a sacrificial anode on ship hulls?",
        opts: [
          "It has a very positive E\u00B0 and is reduced",
          "It has a very negative E\u00B0, so it oxidises instead of the steel",
          "It is a noble metal that resists corrosion",
          "It blocks the salt bridge"
        ],
        correct: 1,
        why: "Zinc has a lower (more negative) E\u00B0 than iron, so it becomes the anode and corrodes preferentially, protecting the steel (cathodic protection)."
      }
    ];

    var root = $("quiz");
    if (!root) return;

    QUIZ.forEach(function (item, qi) {
      var wrap = document.createElement("div");
      wrap.className = "q-item";
      wrap.setAttribute("data-q", qi);
      var title = document.createElement("div");
      title.className = "q-title";
      title.innerHTML = "<span class='qnum'>Q" + (qi + 1) + "</span>" + item.q;
      wrap.appendChild(title);

      item.opts.forEach(function (opt, oi) {
        var lab = document.createElement("label");
        lab.className = "q-opt";
        var inp = document.createElement("input");
        inp.type = "radio";
        inp.name = "q" + qi;
        inp.value = oi;
        inp.addEventListener("change", updateProgress);
        lab.appendChild(inp);
        lab.appendChild(document.createTextNode(opt));
        wrap.appendChild(lab);
      });

      var exp = document.createElement("div");
      exp.className = "q-explain";
      exp.innerHTML = "<b>Correct answer: " + item.opts[item.correct] + ".</b> " + item.why;
      wrap.appendChild(exp);
      root.appendChild(wrap);
    });

    /* progress bar */
    var prog = document.createElement("div");
    prog.className = "quiz-progress";
    prog.innerHTML =
      '<div class="row"><span>Progress</span><span id="progLabel">0 / ' + QUIZ.length + ' answered</span></div>' +
      '<div class="track"><div class="fill" id="progFill"></div></div>';
    root.insertBefore(prog, root.firstChild);

    var actions = document.createElement("div");
    actions.className = "quiz-actions";
    actions.innerHTML =
      '<button class="btn-primary" id="checkBtn">Check Answers</button>' +
      '<button class="btn-ghost" id="resetBtn">Reset</button>' +
      '<span class="score" id="score"></span>';
    root.appendChild(actions);

    function answeredCount() {
      var n = 0;
      QUIZ.forEach(function (item, qi) {
        if (root.querySelector("input[name='q" + qi + "']:checked")) n++;
      });
      return n;
    }
    function updateProgress() {
      var n = answeredCount();
      var fill = $("progFill"), label = $("progLabel");
      if (fill) fill.style.width = (n / QUIZ.length * 100) + "%";
      if (label) label.textContent = n + " / " + QUIZ.length + " answered";
    }

    $("checkBtn").addEventListener("click", function () {
      var score = 0;
      QUIZ.forEach(function (item, qi) {
        var wrap = root.querySelector('.q-item[data-q="' + qi + '"]');
        var sel = wrap.querySelector("input[name='q" + qi + "']:checked");
        var chosen = sel ? +sel.value : -1;
        wrap.classList.remove("correct", "wrong");
        if (chosen === item.correct) { score++; wrap.classList.add("correct"); }
        else { wrap.classList.add("wrong"); }
        wrap.querySelector(".q-explain").classList.add("show");
      });
      var s = $("score");
      s.className = "score show";
      var msg = score + " / " + QUIZ.length;
      if (score === QUIZ.length) msg += "  \u2014  Perfect! \ud83c\udf93";
      else if (score >= 3) msg += "  \u2014  Good work!";
      else msg += "  \u2014  Review the theory page and try again.";
      s.textContent = msg;
      s.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    $("resetBtn").addEventListener("click", function () {
      root.querySelectorAll("input[type=radio]").forEach(function (r) { r.checked = false; });
      root.querySelectorAll(".q-item").forEach(function (w) {
        w.classList.remove("correct", "wrong");
        w.querySelector(".q-explain").classList.remove("show");
      });
      var s = $("score"); s.className = "score"; s.textContent = "";
      updateProgress();
    });

    updateProgress();
  }

  /* ---------------------------------------------------------------------------
     BOOT - read the page marker and run only that page.
     --------------------------------------------------------------------------- */
  function boot() {
    var page = document.body.getAttribute("data-page");
    if (page === "simulator") initSimulator();
    else if (page === "theory") initTheory();
    else if (page === "applications") initApplications();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();