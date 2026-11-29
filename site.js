(function () {
  "use strict";
  const D = window.EGORAS_DATA;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- Same ranking as demo/app.js and server/app/diversity.py (see CALCULS.md §7) ----
  const Z = { v: 0.72, a: 0.50, rv: 0.20, ra: 0.25, decay: 0.75, floor: 0.2, gate: 0.3 };
  const zone01 = (v01, a) => {
    const d = Math.hypot((v01 - Z.v) / Z.rv, (a - Z.a) / Z.ra);
    return d <= 1 ? 1 : Math.exp(-((d - 1) ** 2) / (2 * Z.decay ** 2));
  };
  const zoneScore = p => zone01((p.valence + 1) / 2, p.arousal);
  const zoneWeight = z => Z.floor + (1 - Z.floor) * z;
  const quality = p => 0.5 * p.bridging + 0.3 * p.args + 0.2 * Math.exp(-p.ageH / 12);
  const egoraScore = p => zoneWeight(zoneScore(p)) * quality(p);
  const classicScore = p => p.engagement / Math.pow(p.ageH + 2, 0.8);
  const notBoosted = p => zoneScore(p) < Z.gate && p.bridging < Z.gate;
  const gauge = p => p.stance ? { pour: 60, contre: -60, abs: 0 }[p.stance] : null;
  const sim = (a, b) => {
    const g1 = gauge(a), g2 = gauge(b);
    return g1 == null || g2 == null ? 0.5 : Math.exp(-(((g1 - g2) / 40) ** 2) / 2);
  };
  function mmr(posts, lambda = 0.7) {
    const pool = posts.slice(), out = [];
    const top = Math.max(...pool.map(egoraScore), 0) || 1;
    while (pool.length) {
      let bi = 0, bg = -Infinity;
      pool.forEach((p, i) => {
        const red = out.length ? Math.max(...out.map(s => sim(p, s))) : 0;
        const g = lambda * egoraScore(p) / top - (1 - lambda) * red;
        if (g > bg) { bg = g; bi = i; }
      });
      out.push(pool.splice(bi, 1)[0]);
    }
    return out;
  }

  const gpos = p => p.stance ? (({ pour: 60, contre: -60, abs: 0 })[p.stance] + 100) / 2 : 50;
    const label = p => p.media ? "media" : ({ pour: "for", contre: "against", abs: "undecided" })[p.stance] || "";
    function postHTML(p, held) {
      const off = zoneScore(p) < Z.gate ? " <b>off-tone</b>" : "";
      const posCls = p.media ? "media" : (p.stance || "");
      const gauge = p.stance ? `<span class="g" style="--p:${gpos(p)}%"></span>` : "";
      return `<li class="post${held ? " held" : ""}" data-id="${p.id}"><div class="pos ${posCls}">${gauge}<span>${label(p)}</span></div><div><div class="who">${esc(p.author)}</div><div class="txt">${esc(p.text)}</div><div class="meta">bridging ${p.bridging.toFixed(2)}, argumentation ${p.args.toFixed(2)}${off}${held ? " (not boosted)" : ""}</div></div></li>`;
    }

  // ======================= A. Tone zone explorer =======================
  const cv = $("#zone-canvas");
  if (cv) {
    const ctx = cv.getContext("2d");
    const W = cv.width, H = cv.height, M = { l: 52, r: 14, t: 14, b: 44 };
    const PW = W - M.l - M.r, PH = H - M.t - M.b;
    const px = v => M.l + v * PW, py = a => M.t + (1 - a) * PH;
    const pt = { v: 0.72, a: 0.5, b: 0.6 };

    // background heatmap,
    const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const rgb = col => { const t = document.createElement("canvas").getContext("2d"); t.fillStyle = col; t.fillRect(0, 0, 1, 1); const d = t.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
    const bg = document.createElement("canvas"); bg.width = W; bg.height = H;
    let INK = "#0F1B2D";
    function buildBg() {
            const dark = rgb(css("--heat-hi") || "#17596c"), light = rgb(css("--heat-lo") || "#e4f1f4");
      const c = bg.getContext("2d"), img = c.createImageData(PW, PH);
      for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
        const z = zone01(x / PW, 1 - y / PH), i = (y * PW + x) * 4;
        for (let k = 0; k < 3; k++) img.data[i + k] = Math.round(light[k] + (dark[k] - light[k]) * z);
        img.data[i + 3] = 255;
      }
      c.putImageData(img, M.l, M.t);
    }
    buildBg();
    window.addEventListener("themechange", () => { buildBg(); drawZone(); });

    const ellipse = (k, dash, color, w) => {
      ctx.save(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = w;
      ctx.beginPath();
      ctx.ellipse(px(Z.v), py(Z.a), Z.rv * k * PW, Z.ra * k * PH, 0, 0, Math.PI * 2);
      ctx.stroke(); ctx.restore();
    };
    const dOf = s => 1 + Z.decay * Math.sqrt(-2 * Math.log(s));

    function drawZone() {
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bg, 0, 0);
      ctx.save(); ctx.beginPath(); ctx.rect(M.l, M.t, PW, PH); ctx.clip();
      [0.9, 0.7, 0.5, 0.3].forEach(s => ellipse(dOf(s), [4, 4], INK + "66", 1));
      ellipse(1, [], INK, 2.5);
      ctx.restore();
      ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.strokeRect(M.l, M.t, PW, PH);
      ctx.fillStyle = "#3F4C5E"; ctx.font = '12px "Public Sans", sans-serif';
      ctx.textAlign = "center";
      [0, 0.25, 0.5, 0.75, 1].forEach(v => ctx.fillText(v, px(v), H - M.b + 16));
      ctx.fillText("Valence  (0 negative → 1 positive)", M.l + PW / 2, H - 8);
      ctx.textAlign = "right";
      [0, 0.25, 0.5, 0.75, 1].forEach(a => ctx.fillText(a, M.l - 8, py(a) + 4));
      ctx.save(); ctx.translate(14, M.t + PH / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = "center";
      ctx.fillText("Arousal  (0 calm → 1 agitated)", 0, 0); ctx.restore();
      ctx.font = '600 12px "Public Sans", sans-serif'; ctx.textAlign = "left";
      ctx.fillStyle = "#841238"; ctx.fillText("Anger, fear", M.l + 10, M.t + 20);
      ctx.fillStyle = "#3F4C5E"; ctx.fillText("Sadness", M.l + 10, M.t + PH - 10);
      ctx.fillStyle = "#EAF0FF"; ctx.fillText("Enthusiasm", px(0.75) - 30, py(0.9));
      ctx.fillText("Calm", px(0.8) - 10, py(0.1));
      // point
      ctx.beginPath(); ctx.arc(px(pt.v), py(pt.a), 9, 0, Math.PI * 2);
      ctx.fillStyle = "#fff"; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = "#B81E55"; ctx.stroke();
      ctx.beginPath(); ctx.arc(px(pt.v), py(pt.a), 3.5, 0, Math.PI * 2); ctx.fillStyle = "#B81E55"; ctx.fill();
    }

    function readout() {
      const z = zone01(pt.v, pt.a), w = zoneWeight(z), gated = z < Z.gate && pt.b < Z.gate;
      $("#r-v").textContent = pt.v.toFixed(2);
      $("#r-a").textContent = pt.a.toFixed(2);
      $("#r-z").textContent = z.toFixed(2);
      $("#r-bo").textContent = pt.b.toFixed(2);
      const box = $("#r-verdict"), ex = $("#r-explain");
      if (gated) {
        box.className = "verdict no"; box.textContent = "Not boosted";
        ex.textContent = "The tone is far from the zone and no other camp backs it. The post stays public and visible in the chronological feed, it just is not pushed.";
      } else if (z < Z.gate) {
        box.className = "verdict mid"; box.textContent = "Boosted despite its tone";
        ex.textContent = "Off-zone, but different camps find it useful (bridging ≥ 0.3). Firm, negative, useful disagreement is not silenced: this is the bridging override.";
      } else if (z < 1) {
        box.className = "verdict mid"; box.textContent = `Down-weighted to ${Math.round(w * 100)}% of its quality score`;
        ex.textContent = "Close to the zone: it is boosted, with a smaller weight the further it sits from the ellipse.";
      } else {
        box.className = "verdict ok"; box.textContent = "In the recommended zone: full weight";
        ex.textContent = "Its rank now depends on how many camps find it useful, on its argumentation, and on freshness.";
      }
    }
    function set(ev) {
      const r = cv.getBoundingClientRect(), s = W / r.width;
      pt.v = Math.min(1, Math.max(0, ((ev.clientX - r.left) * s - M.l) / PW));
      pt.a = Math.min(1, Math.max(0, 1 - ((ev.clientY - r.top) * s - M.t) / PH));
      drawZone(); readout();
    }
    let drag = false;
    cv.addEventListener("pointerdown", e => { drag = true; cv.setPointerCapture(e.pointerId); set(e); });
    cv.addEventListener("pointermove", e => { if (drag) set(e); });
    cv.addEventListener("pointerup", () => { drag = false; });
    $("#r-b").addEventListener("input", e => { pt.b = e.target.value / 100; readout(); });
    document.querySelectorAll(".presets button").forEach(b => b.addEventListener("click", () => {
      pt.v = +b.dataset.v; pt.a = +b.dataset.a; pt.b = +b.dataset.b;
      $("#r-b").value = Math.round(pt.b * 100);
      drawZone(); readout();
    }));
    drawZone(); readout();
  }

  // ======================= B. Feed comparator =======================
  if (D && $("#f-egora")) {
    const posts = D.posts;
    const titles = {};
    D.egoras.forEach(e => titles[e.id] = e.title);
    D.demogora.items.forEach(it => it.amendments.forEach(a => titles[a.id] = `${a.num} · ${a.summary}`));
    const counts = {};
    posts.forEach(p => counts[p.egora] = (counts[p.egora] || 0) + 1);
    const sel = $("#f-egora");
    sel.innerHTML = `<option value="*">All debates (${posts.length} posts)</option>` +
      Object.keys(counts).map(id => `<option value="${esc(id)}">${esc(titles[id] || id)} (${counts[id]})</option>`).join("");

    const mean = (a, f) => a.length ? a.reduce((s, p) => s + f(p), 0) / a.length : 0;
    const groups = a => new Set(a.filter(p => p.stance).map(p => p.stance)).size;
    const offShare = a => a.length ? a.filter(p => zoneScore(p) < Z.gate).length / a.length : 0;

    const li = p => postHTML(p, false);

    function metric(name, a, b, fmt, higherBetter) {
      const better = higherBetter ? b > a : b < a;
      return `<tr><th scope="row">${name}</th><td>${fmt(a)}</td><td class="${better ? "good" : (a === b ? "" : "bad")}">${fmt(b)}</td></tr>`;
    }

    function render() {
      const n = +$("#f-n").value; $("#f-no").textContent = n;
      const pool = sel.value === "*" ? posts : posts.filter(p => p.egora === sel.value);
      const classic = pool.slice().sort((a, b) => classicScore(b) - classicScore(a)).slice(0, n);
      const boosted = mmr(pool.filter(p => !notBoosted(p))).slice(0, n);
      const held = pool.filter(notBoosted);
      $("#f-classic").innerHTML = classic.map(li).join("");
      $("#f-egora-list").innerHTML = boosted.map(li).join("");
      $("#f-metrics").innerHTML = `<thead><tr><th scope="col"><span class="sr">Measure</span></th><th scope="col">Classic</th><th scope="col">e-gora</th></tr></thead><tbody>` +
        metric("Positions covered, of 3", groups(classic), groups(boosted), x => x, true) +
        metric("Off-tone posts in the top", offShare(classic), offShare(boosted), x => Math.round(x * 100) + "%", false) +
        metric("Mean argumentation", mean(classic, p => p.args), mean(boosted, p => p.args), x => x.toFixed(2), true) +
        metric("Mean bridging", mean(classic, p => p.bridging), mean(boosted, p => p.bridging), x => x.toFixed(2), true) + "</tbody>";
      $("#f-notboosted").textContent = held.length
        ? `${held.length} post${held.length > 1 ? "s" : ""} in this debate ${held.length > 1 ? "are" : "is"} not boosted by e-gora (${held.map(p => p.author).join(", ")}). Nothing is deleted: they remain public and in the chronological feed.`
        : "No post is held back in this debate: nothing is deleted anyway.";
    }
    sel.addEventListener("change", render);
    $("#f-n").addEventListener("input", render);
    render();
  }


  // ======================= Hero: one debate, two sorts =======================
  const liveList = $("#live-list");
  if (D && liveList) {
    const DEBATE = "dg-1-a12";
    const pool = D.posts.filter(p => p.egora === DEBATE);
    const am = D.demogora.items.flatMap(i => i.amendments).find(a => a.id === DEBATE);
    $("#live-q").textContent = am ? `${am.num}: ${am.summary}` : "";
    const classic = pool.slice().sort((a, b) => classicScore(b) - classicScore(a));
    const boosted = mmr(pool.filter(p => !notBoosted(p)));
    const held = pool.filter(notBoosted).sort((a, b) => egoraScore(b) - egoraScore(a));
    const els = {};
    pool.forEach(p => { const t = document.createElement("template"); t.innerHTML = postHTML(p, false).trim(); els[p.id] = t.content.firstChild; });
    const heldIds = new Set(held.map(p => p.id));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sum = (arr, n) => {
      const top = arr.slice(0, n);
      const pos = new Set(top.filter(p => p.stance).map(p => p.stance)).size;
      const off = top.filter(p => zoneScore(p) < Z.gate).length;
      return `Top ${n}: ${pos} of 3 positions, ${off} off-tone post${off === 1 ? "" : "s"}.`;
    };
    function show(mode, animate) {
      const order = mode === "classic" ? classic : boosted.concat(held);
      const before = {};
      if (animate) liveList.querySelectorAll(".post").forEach(e => before[e.dataset.id] = e.getBoundingClientRect().top);
      order.forEach(p => {
        const e = els[p.id];
        e.classList.toggle("held", mode === "egora" && heldIds.has(p.id));
        const meta = e.querySelector(".meta"), base = meta.dataset.base || (meta.dataset.base = meta.innerHTML.replace(" (not boosted)", ""));
        meta.innerHTML = mode === "egora" && heldIds.has(p.id) ? base + " (not boosted)" : base;
        liveList.appendChild(e);
      });
      if (animate && !reduce) order.forEach(p => {
        const e = els[p.id], dy = before[p.id] - e.getBoundingClientRect().top;
        if (dy) e.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" });
      });
      $("#live-sum").textContent = sum(order.filter(p => mode === "classic" || !heldIds.has(p.id)), 3) +
        (mode === "egora" && held.length ? ` ${held.length} post${held.length > 1 ? "s" : ""} not boosted, none deleted.` : "");
      document.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.sort === mode));
    }
    document.querySelectorAll(".seg button").forEach(b => b.addEventListener("click", () => show(b.dataset.sort, true)));
    show("classic", false);
  }

  // ======================= Task 1 leaderboard bars =======================
  const T1 = {
    v: { rows: [["Mean, L-estimator, MAP, autoencoder (0.26 to 0.28)", 0.28], ["Baseline: raw NRC median", 0.32], ["Median + word-by-word + tone markers", 0.42]],
         note: "Valence: negation, intensity and tone markers add 0.10 over the NRC median." },
    a: { rows: [["Baseline: raw NRC arousal median", 0.09], ["Earlier teacher (4 equal groups)", 0.33], ["Student S (distilled TF-IDF)", 0.44]],
         note: "Arousal: the NRC median is almost useless; the distilled student reaches 0.44." }
  };
  const tsel = $("#t1-target");
  if (tsel) {
    const drawT1 = () => {
      const d = T1[tsel.value], best = Math.max(...d.rows.map(r => r[1]));
      $("#t1-bars").innerHTML = d.rows.map(r => `<div class="bar${r[1] === best ? " best" : ""}"><span>${esc(r[0])}</span><div class="track"><div class="fill" style="width:${(r[1] / 0.5 * 100).toFixed(1)}%"></div></div><b>${r[1].toFixed(2)}</b></div>`).join("");
      $("#t1-note").textContent = d.note + " Leaderboard score, higher is better.";
    };
    tsel.addEventListener("change", drawT1); drawT1();
  }

  // ======================= Cover, top bar and side contents (scroll-driven) =======================
  const cg = $("#cover-g"), cgo = $("#cover-go");
  if (cg) {
    const show = () => { const v = +cg.value; cgo.textContent = (v < -10 ? "against" : v > 10 ? "for" : "undecided") + ", " + (v > 0 ? "+" : "") + v; cgo.style.color = v < -10 ? "var(--contre)" : v > 10 ? "var(--pour)" : "var(--ink)"; };
    let user = false; cg.addEventListener("input", () => { user = true; show(); });
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!calm) { const t0 = performance.now(), D = 2400; (function tick(n) { if (user) return; const k = Math.min((n - t0) / D, 1), v = k < .45 ? -100 + 200 * (k / .45) : 100 - 100 * ((k - .45) / .55); cg.value = Math.round(v); show(); if (k < 1) requestAnimationFrame(tick); })(t0); }
    show();
  }
  const cover = $("#cover"), topbar = $("#topbar"), toc = $("#toc"), bar = $("#progress");
  if (cover && toc) {
    const links = Array.from(toc.querySelectorAll("a"));
    const secs = links.map(a => document.getElementById(a.getAttribute("href").slice(1)));
    const where = $("#where"), list = $("#toc-list");
    let ticking = false, current = -1;
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    function update() {
      ticking = false;
      const vh = window.innerHeight, y = window.scrollY;
      const t = clamp(y / (vh * 0.45), 0, 1);
      cover.style.opacity = ((1 - t) * (1 - t)).toFixed(3);
      cover.style.transform = `translateY(${(-t * 56).toFixed(1)}px)`;
      const gone = t >= 1;
      cover.style.visibility = gone ? "hidden" : "visible";
      cover.style.pointerEvents = t > 0.9 ? "none" : "auto";
      cover.setAttribute("aria-hidden", gone);
      const u = clamp((t - 0.6) / 0.4, 0, 1);
      [topbar, toc].forEach(e => { e.style.setProperty("--ui", u); e.style.opacity = u; e.classList.toggle("on", u > 0.5); });
      const max = document.documentElement.scrollHeight - vh;
      bar.style.transform = `scaleX(${max > 0 ? clamp(y / max, 0, 1) : 0})`;
      let idx = 0;
      secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= vh * 0.38) idx = i; });
      if (y + vh >= document.documentElement.scrollHeight - 4) idx = secs.length - 1;
      if (idx !== current) {
        current = idx;
        links.forEach((a, i) => { a.classList.toggle("active", i === idx); if (i === idx) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
        where.textContent = links[idx].textContent;
        const a = links[idx];
        list.style.transform = `translateY(${-(a.offsetTop + a.offsetHeight / 2)}px)`;
      }
    }
    const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener("scroll", req, { passive: true });
    window.addEventListener("resize", req);
    update();
  }

  // ======================= Colour picker =======================
  const btns = Array.from(document.querySelectorAll(".palette-btn")), panel = $("#palette");
  if (btns.length && panel) {
    const hsl = (h, s, l) => `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`;
    const lin = v => (v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    function contrastWhite(h, s, l) {
      s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
      const L = 0.2126 * lin(f(0) * 255) + 0.7152 * lin(f(8) * 255) + 0.0722 * lin(f(4) * 255);
      return 1.05 / (L + 0.05);
    }
    function accentL(h, s) { let l = 56; while (l > 12 && contrastWhite(h, s, l) < 4.5) l--; return l; }
    function varsFor(h, s, lOverride, bgL) {
      const bl = bgL == null ? 95 : bgL, dark = bl < 55;
      const l = lOverride != null ? lOverride : (dark ? 64 : accentL(h, s));
      const lo = Math.min(s, 22), pap = Math.min(Math.round(s * 0.5), 30);
      const linkL = dark ? Math.max(l, 68) : accentL(h, s);
      return {
        "--link": hsl(h, s, linkL),
        "--on-accent": contrastWhite(h, s, l) >= 4.5 ? "#ffffff" : hsl(h, Math.min(s, 45), 10),
        "--blue": hsl(h, s, l), "--blue-dk": hsl(h, s, dark ? Math.min(l + 8, 80) : Math.max(l - 10, 12)),
        "--blue-wash": dark ? hsl(h, Math.min(s, 50), bl + 11) : hsl(h, Math.min(s, 80), 94),
        "--ink": dark ? hsl(h, Math.min(s, 30), 94) : hsl(h, Math.min(s, 45), 12),
        "--ink-2": dark ? hsl(h, lo, 78) : hsl(h, lo, 30),
        "--ink-3": dark ? hsl(h, Math.min(s, 14), 62) : hsl(h, Math.min(s, 14), 44),
        "--paper": dark ? hsl(h, pap, bl) : hsl(42, 55, bl), "--white": dark ? hsl(h, pap, bl + 6) : hsl(42, 70, Math.min(bl + 3, 99)),
        "--line": dark ? hsl(h, lo, bl + 16) : hsl(42, 30, Math.max(bl - 10, 70)),
        "--pour": dark ? "#3FD3BB" : "#0B7D6E", "--contre": dark ? "#FF6F9C" : "#B81E55",
        "--demo": dark ? "#4FB3CC" : "#1d6f86", "--demo-wash": dark ? hsl(193, 40, bl + 11) : "#e4f1f4", "--demo-on": dark ? "#08222B" : "#ffffff",
        "--heat-lo": hsl(h, Math.min(s, 80), 94), "--heat-hi": hsl(h, s, Math.max(accentL(h, s) - 8, 12))
      };
    }
    const PRESETS = [
      { n: "Logo teal", h: 193, s: 64, base: true }, { n: "Blue", h: 227, s: 90 }, { n: "Violet", h: 255, s: 66 }, { n: "Forest", h: 150, s: 70 }, { n: "Lime", h: 90, s: 70 },
      { n: "Ochre", h: 38, s: 92 }, { n: "Rose", h: 340, s: 78 }, { n: "Plum", h: 308, s: 58 }, { n: "Sky", h: 205, s: 90 }, { n: "Slate", h: 215, s: 16 }
    ];
    const hIn = $("#pal-h"), sIn = $("#pal-s"), lIn = $("#pal-l"), bIn = $("#pal-b"), sw = $("#pal-swatches");
    const root = document.documentElement, KEYS = Object.keys(varsFor(193, 64));
    let state = { h: 193, s: 64, l: null, b: null, base: true };
    try { const v = JSON.parse(localStorage.getItem("egora-color") || "null"); if (v) { state = { h: v.h, s: v.s, l: v.l, b: v.b, base: false }; if (v.l != null) lIn.dataset.touched = "1"; } } catch (e) { /* none */ }
    function apply(save) {
      if (state.base) KEYS.forEach(k => root.style.removeProperty(k));
      else { const v = varsFor(state.h, state.s, state.l, state.b); KEYS.forEach(k => root.style.setProperty(k, v[k])); }
      const lShown = state.l == null ? (state.base ? 40 : accentL(state.h, state.s)) : state.l; lIn.value = lShown; $("#pal-lo").textContent = lShown;
      const bShown = state.b == null ? 95 : state.b; bIn.value = bShown; $("#pal-bo").textContent = bShown;
      hIn.value = state.h; sIn.value = state.s; $("#pal-ho").textContent = state.h; $("#pal-so").textContent = state.s;
      sw.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", state.base ? PRESETS[i].base === true : (!PRESETS[i].base && PRESETS[i].h === state.h && PRESETS[i].s === state.s)));
      if (save) { try { state.base ? localStorage.removeItem("egora-color") : localStorage.setItem("egora-color", JSON.stringify({ h: state.h, s: state.s, l: state.l, b: state.b, vars: varsFor(state.h, state.s, state.l, state.b) })); } catch (e) { /* private mode */ } }
      window.dispatchEvent(new Event("themechange"));
    }
    PRESETS.forEach(p => {
      const b = document.createElement("button"); b.type = "button"; b.title = p.n; b.setAttribute("aria-label", p.n + " palette");
      b.style.background = p.base ? "#1d6f86" : hsl(p.h, p.s, accentL(p.h, p.s));
      b.addEventListener("click", () => { state = { h: p.h, s: p.s, l: null, b: state.b, base: !!p.base && state.b == null }; delete lIn.dataset.touched; apply(true); });
      sw.appendChild(b);
    });
    hIn.addEventListener("input", () => { state = { h: +hIn.value, s: state.s, l: lIn.dataset.touched ? state.l : null, b: state.b, base: false }; apply(true); });
    sIn.addEventListener("input", () => { state = { h: state.h, s: +sIn.value, l: lIn.dataset.touched ? state.l : null, b: state.b, base: false }; apply(true); });
    lIn.addEventListener("input", () => { lIn.dataset.touched = "1"; state = { h: state.h, s: state.s, l: +lIn.value, b: state.b, base: false }; apply(true); });
    bIn.addEventListener("input", () => { state = { h: state.h, s: state.s, l: state.l, b: +bIn.value, base: false }; apply(true); });
    $("#pal-reset").addEventListener("click", () => { state = { h: 193, s: 64, l: null, b: null, base: true }; delete lIn.dataset.touched; apply(true); });
    const toggle = open => { panel.hidden = !open; btns.forEach(b => b.setAttribute("aria-expanded", open)); };
    btns.forEach(b => b.addEventListener("click", e => { e.stopPropagation(); toggle(panel.hidden); }));
    document.addEventListener("click", e => { if (!panel.hidden && !panel.contains(e.target)) toggle(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) toggle(false); });
    apply(false);
  }
})();
