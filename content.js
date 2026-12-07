(() => {
  // Idempotent : une seconde injection désactive l'inspecteur.
  if (window.__boxInspect) { window.__boxInspect.toggle(); return; }

  const ACCENT = "#6366f1";
  const PAD = "rgba(153,255,201,.35)";
  const CONTROL_SEL =
    'button,a[href],input,select,textarea,summary,[role="button"],[role="link"],[role="tab"],[role="option"],[role="menuitem"],[role="checkbox"],[role="radio"],[role="switch"],[role="combobox"],[role="slider"]';
  const RULER_T = 18, RULER_L = 22;

  let host = null, root = null, layer = null, tip = null, svg = null, boxes = null;
  let active = false, frozen = false, target = null, mouse = { x: 0, y: 0 }, raf = 0, ro = null;
  let hover = null, alt = false;
  const MEASURE = "#f97316";
  const SVG_NS = "http://www.w3.org/2000/svg";

  const px = (v) => Math.round(parseFloat(v) || 0);
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const short = (a) => {
    const [t, r, b, l] = a;
    if (t === r && r === b && b === l) return `${t}px`;
    if (t === b && r === l) return `${t}px ${r}px`;
    return `${t}px ${r}px ${b}px ${l}px`;
  };
  const hex = (c) => {
    const m = c.match(/[\d.]+/g);
    if (!m || m.length < 3) return c;
    return "#" + m.slice(0, 3).map((n) => Math.round(+n).toString(16).padStart(2, "0")).join("");
  };
  const hasDirectText = (el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());

  function build() {
    host = document.createElement("div");
    host.setAttribute("data-inspect-ui", "");
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
    root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host{all:initial}
        *{box-sizing:border-box}
        .layer{position:fixed;inset:0;pointer-events:auto;cursor:crosshair}
        svg{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;font:9px ui-monospace,Menlo,Consolas,monospace}
        .b{position:fixed;pointer-events:none}
        .lbl{position:absolute;font:9px ui-monospace,Menlo,Consolas,monospace;color:#064e3b;
             display:flex;align-items:center;justify-content:center;width:100%;height:100%;overflow:hidden}
        .lbl span{background:rgba(236,253,245,.94);color:#064e3b;padding:0 3px;border-radius:3px;line-height:12px}
        .tip{position:fixed;pointer-events:none;max-width:240px;padding:6px 8px;border-radius:8px;
             background:#111;color:#f4f4f5;font:11px/1.45 ui-monospace,Menlo,Consolas,monospace;
             box-shadow:0 4px 16px rgba(0,0,0,.35);white-space:pre-wrap;display:none}
        .tip b{font-weight:600}
        .tip .dim{color:#a1a1aa}
      </style>
      <svg></svg>
      <div class="boxes"></div>
      <div class="layer"></div>
      <div class="tip"></div>`;
    svg = root.querySelector("svg");
    boxes = root.querySelector(".boxes");
    layer = root.querySelector(".layer");
    tip = root.querySelector(".tip");
    layer.addEventListener("mousemove", onMove);
    layer.addEventListener("mouseleave", () => { if (frozen) return; target = null; schedule(); });
    // Bloque les interactions avec la page pendant l'inspection (comme l'original).
    ["mousedown", "mouseup", "contextmenu"].forEach((t) =>
      layer.addEventListener(t, (e) => { e.preventDefault(); e.stopPropagation(); }));
    // Clic : fige / libère l'aperçu sur l'élément actuellement survolé.
    layer.addEventListener("click", (e) => {
      e.preventDefault(); e.stopPropagation();
      if (!frozen) {
        const el = pick(e.clientX, e.clientY);
        if (!el) return;
        mouse = { x: e.clientX, y: e.clientY };
        if (el !== target) { if (ro) ro.disconnect(); target = el; ro = new ResizeObserver(schedule); ro.observe(el); }
        frozen = true;
      } else {
        frozen = false; hover = null; alt = false;
        onMove(e);
      }
      layer.style.cursor = frozen ? "default" : "crosshair";
      schedule();
    });
    document.documentElement.appendChild(host);
  }

  function pick(x, y) {
    const els = document.elementsFromPoint(x, y);
    for (const el of els) {
      if (el === host || host.contains(el)) continue;
      if (el === document.documentElement || el === document.body) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      return el.closest(CONTROL_SEL) || el;
    }
    return null;
  }

  function onMove(e) {
    mouse = { x: e.clientX, y: e.clientY };
    if (frozen) {
      // Figé : on suit l'élément survolé pour la mesure (Alt + survol).
      alt = e.altKey;
      hover = pick(e.clientX, e.clientY);
      schedule();
      return;
    }
    const el = pick(e.clientX, e.clientY);
    if (el !== target) {
      if (ro) ro.disconnect();
      target = el;
      if (el) { ro = new ResizeObserver(schedule); ro.observe(el); }
    }
    schedule();
  }

  function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }

  function box(x, y, w, h, style, label) {
    const d = document.createElement("div");
    d.className = "b";
    d.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, w)}px;height:${Math.max(0, h)}px;${style}`;
    if (label !== undefined && w >= 14 && h >= 10) {
      const l = document.createElement("div");
      l.className = "lbl"; const t = document.createElement("span"); t.textContent = label; l.appendChild(t); d.appendChild(l);
    }
    boxes.appendChild(d);
  }

  // Gap du plus proche ancêtre (ou de l'élément lui-même) flex/grid avec plusieurs enfants.
  function gapInfo(el) {
    let n = el;
    while (n && n !== document.documentElement) {
      const cs = getComputedStyle(n);
      if (/flex|grid/.test(cs.display) && n.children.length > 1) {
        return { gap: Math.max(px(cs.columnGap), px(cs.rowGap)), container: n };
      }
      n = n.parentElement;
    }
    return { gap: 0, container: null };
  }

  function render() {
    if (!active) return;
    boxes.replaceChildren();
    svg.replaceChildren();
    drawRulers();
    if (!target || !target.isConnected) { tip.style.display = "none"; return; }

    const r = target.getBoundingClientRect();
    const cs = getComputedStyle(target);
    const sides = ["Top", "Right", "Bottom", "Left"];
    const pad = sides.map((s) => px(cs["padding" + s]));
    const mar = sides.map((s) => px(cs["margin" + s]));
    const bor = sides.map((s) => px(cs["border" + s + "Width"]));

    // Guides aux bords
    const g = `background:${ACCENT};opacity:.55;`;
    box(0, r.top, innerWidth, 1, g);
    box(0, r.bottom - 1, innerWidth, 1, g);
    box(r.left, 0, 1, innerHeight, g);
    box(r.right - 1, 0, 1, innerHeight, g);

    // Contenu
    const ix = r.left + bor[3] + pad[3], iy = r.top + bor[0] + pad[0];
    const iw = r.width - bor[1] - bor[3] - pad[1] - pad[3];
    const ih = r.height - bor[0] - bor[2] - pad[0] - pad[2];
    box(ix, iy, iw, ih, `background:color-mix(in oklab, ${ACCENT} 20%, transparent);`);

    // Padding
    const ps = `background:${PAD};`;
    const bx = r.left + bor[3], by = r.top + bor[0];
    const bw = r.width - bor[1] - bor[3], bh = r.height - bor[0] - bor[2];
    if (pad[0]) box(bx, by, bw, pad[0], ps, pad[0]);
    if (pad[2]) box(bx, by + bh - pad[2], bw, pad[2], ps, pad[2]);
    if (pad[3]) box(bx, by + pad[0], pad[3], bh - pad[0] - pad[2], ps, pad[3]);
    if (pad[1]) box(bx + bw - pad[1], by + pad[0], pad[1], bh - pad[0] - pad[2], ps, pad[1]);

    // Gap : bandes entre enfants consécutifs si la cible est elle-même un conteneur flex/grid
    const gi = gapInfo(target);
    if (gi.container === target && gi.gap > 0) {
      const kids = [...target.children].filter((k) => {
        const ks = getComputedStyle(k);
        return ks.display !== "none" && ks.position !== "absolute" && ks.position !== "fixed";
      }).map((k) => k.getBoundingClientRect());
      const gs = `background:${PAD};outline:1px dashed rgba(16,185,129,.8);outline-offset:-1px;`;
      for (let i = 0; i < kids.length - 1; i++) {
        const a = kids[i], b = kids[i + 1];
        const vgap = b.top - a.bottom, hgap = b.left - a.right;
        if (hgap > 1 && Math.abs(b.top - a.top) < a.height) {
          const top = Math.min(a.top, b.top), bot = Math.max(a.bottom, b.bottom);
          box(a.right, top, hgap, bot - top, gs, Math.round(hgap));
        } else if (vgap > 1) {
          const left = Math.min(a.left, b.left), right = Math.max(a.right, b.right);
          box(left, a.bottom, right - left, vgap, gs, Math.round(vgap));
        }
      }
    }

    // Tooltip
    const slot = target.getAttribute("data-slot");
    const anchor = slot || target.tagName;
    const dir = cs.display.includes("flex") ? (cs.flexDirection.startsWith("column") ? " col" : " row") : "";
    const meta = `${slot ? target.tagName.toLowerCase() + " · " : ""}${cs.display}${dir} · ${Math.round(r.width)} × ${Math.round(r.height)}`;
    let html = `<b>${esc(anchor)}</b>${frozen ? ' <span class="dim">· figé</span>' : ""}\n<span class="dim">${esc(meta)}</span>\npadding ${short(pad)} · margin ${short(mar)}`;
    if (gi.gap) html += `\ngap ${gi.gap}px`;
    if (cs.zIndex !== "auto") html += `\nz-index ${esc(cs.zIndex)}`;
    if (hasDirectText(target)) {
      const fvs = cs.fontVariationSettings;
      const axes = fvs && fvs !== "normal"
        ? [...fvs.matchAll(/"(\w+)"\s*([\d.]+)/g)].map((m) => `${m[1]} ${+m[2]}`).join(" · ")
        : cs.fontWeight;
      const fam = cs.fontFamily.split(",")[0].replace(/["']/g, "").trim();
      const ls = cs.letterSpacing === "normal" ? "0" : cs.letterSpacing;
      html += `\nfont ${px(cs.fontSize)}px / ${cs.lineHeight === "normal" ? "normal" : px(cs.lineHeight) + "px"}`;
      html += `\n${esc(fam)} · ${esc(axes)}`;
      html += `\ntracking ${esc(ls)} · ${hex(cs.color)}`;
    }
    tip.innerHTML = html;
    tip.style.display = "block";
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const tx = Math.min(Math.max(RULER_L + 4, r.left + r.width / 2 - tw / 2), innerWidth - tw - 8);
    let ty = r.top - th - 8;
    if (ty < RULER_T + 4) ty = r.bottom + 8;
    if (ty + th > innerHeight - 4) ty = Math.max(RULER_T + 4, innerHeight - th - 4);
    tip.style.left = tx + "px";
    tip.style.top = ty + "px";

    // Alt + survol : mesure entre l'élément figé et l'élément survolé.
    if (frozen && alt && hover && hover !== target && hover.isConnected) {
      const hr = hover.getBoundingClientRect();
      box(hr.left, hr.top, hr.width, hr.height,
        `outline:1px solid ${MEASURE};outline-offset:-1px;background:color-mix(in oklab, ${MEASURE} 12%, transparent);`);
      drawMeasure(r, hr);
    }
  }

  // Réglettes de distance façon Figma entre deux rectangles A (figé) et B (survolé).
  function drawMeasure(A, B) {
    const mk = (n, a, t) => {
      const e = document.createElementNS(SVG_NS, n);
      for (const k in a) e.setAttribute(k, a[k]);
      if (t !== undefined) e.textContent = t;
      svg.appendChild(e);
    };
    const line = (x1, y1, x2, y2, dash) =>
      mk("line", { x1, y1, x2, y2, stroke: MEASURE, "stroke-width": 1, ...(dash ? { "stroke-dasharray": "3 3" } : {}) });
    const pill = (cx, cy, v) => {
      const t = `${Math.round(v)}`, w = t.length * 6 + 10, h = 14;
      mk("rect", { x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: 4, fill: MEASURE });
      mk("text", { x: cx, y: cy + 3, fill: "#fff", "text-anchor": "middle", "font-weight": 600 }, t);
    };
    // Réglette horizontale à la hauteur y, de x1 à x2.
    const hRule = (x1, x2, y) => {
      const d = Math.abs(x2 - x1);
      if (d < 1) return;
      line(x1, y, x2, y);
      line(x1 + 0.5, y - 4, x1 + 0.5, y + 4); line(x2 - 0.5, y - 4, x2 - 0.5, y + 4);
      pill((x1 + x2) / 2, y, d);
    };
    const vRule = (y1, y2, x) => {
      const d = Math.abs(y2 - y1);
      if (d < 1) return;
      line(x, y1, x, y2);
      line(x - 4, y1 + 0.5, x + 4, y1 + 0.5); line(x - 4, y2 - 0.5, x + 4, y2 - 0.5);
      pill(x, (y1 + y2) / 2, d);
    };
    const contains = (o, i) => i.left >= o.left && i.right <= o.right && i.top >= o.top && i.bottom <= o.bottom;
    const mid = (a, b) => (a + b) / 2;

    if (contains(A, B) || contains(B, A)) {
      const [o, i] = contains(A, B) ? [A, B] : [B, A];
      const cx = mid(i.left, i.right), cy = mid(i.top, i.bottom);
      vRule(o.top, i.top, cx); vRule(i.bottom, o.bottom, cx);
      hRule(o.left, i.left, cy); hRule(i.right, o.right, cy);
      return;
    }

    // Horizontal
    const hSep = B.left >= A.right ? [A.right, B.left] : A.left >= B.right ? [B.right, A.left] : null;
    if (hSep) {
      const ov0 = Math.max(A.top, B.top), ov1 = Math.min(A.bottom, B.bottom);
      let y;
      if (ov0 < ov1) y = mid(ov0, ov1);
      else {
        y = mid(B.top, B.bottom);
        // Extension pointillée depuis le bord du figé jusqu'à la hauteur de la réglette.
        const ey = y < A.top ? A.top : A.bottom;
        const ax = B.left >= A.right ? A.right : A.left;
        line(ax, ey, ax, y, true);
      }
      hRule(hSep[0], hSep[1], y);
    }
    // Vertical
    const vSep = B.top >= A.bottom ? [A.bottom, B.top] : A.top >= B.bottom ? [B.bottom, A.top] : null;
    if (vSep) {
      const ov0 = Math.max(A.left, B.left), ov1 = Math.min(A.right, B.right);
      let x;
      if (ov0 < ov1) x = mid(ov0, ov1);
      else {
        x = mid(B.left, B.right);
        const ex = x < A.left ? A.left : A.right;
        const ay = B.top >= A.bottom ? A.bottom : A.top;
        line(ex, ay, x, ay, true);
      }
      vRule(vSep[0], vSep[1], x);
    }
  }

  function drawRulers() {
    const ns = "http://www.w3.org/2000/svg";
    const mk = (n, a, t) => {
      const e = document.createElementNS(ns, n);
      for (const k in a) e.setAttribute(k, a[k]);
      if (t !== undefined) e.textContent = t;
      svg.appendChild(e);
    };
    const W = innerWidth, H = innerHeight;
    mk("rect", { x: 0, y: 0, width: W, height: RULER_T, fill: "rgba(24,24,27,.82)" });
    mk("rect", { x: 0, y: 0, width: RULER_L, height: H, fill: "rgba(24,24,27,.82)" });
    if (target) {
      const r = target.getBoundingClientRect();
      mk("rect", { x: r.left, y: 0, width: r.width, height: RULER_T, fill: ACCENT, opacity: ".45" });
      mk("rect", { x: 0, y: r.top, width: RULER_L, height: r.height, fill: ACCENT, opacity: ".45" });
    }
    for (let x = 0; x <= W; x += 10) {
      const len = x % 100 === 0 ? 10 : x % 50 === 0 ? 7 : 4;
      mk("line", { x1: x + 0.5, y1: RULER_T - len, x2: x + 0.5, y2: RULER_T, stroke: "#a1a1aa", "stroke-width": 1 });
      if (x % 100 === 0 && x > RULER_L) mk("text", { x: x + 3, y: 9, fill: "#d4d4d8" }, x);
    }
    for (let y = 0; y <= H; y += 10) {
      const len = y % 100 === 0 ? 10 : y % 50 === 0 ? 7 : 4;
      mk("line", { x1: RULER_L - len, y1: y + 0.5, x2: RULER_L, y2: y + 0.5, stroke: "#a1a1aa", "stroke-width": 1 });
      if (y % 100 === 0 && y > RULER_T) {
        mk("text", { x: 0, y: 0, fill: "#d4d4d8", transform: `translate(9 ${y + 3}) rotate(-90)` }, y);
      }
    }
    if (target) {
      mk("line", { x1: mouse.x + 0.5, y1: 0, x2: mouse.x + 0.5, y2: RULER_T, stroke: "#fff", "stroke-width": 1 });
      mk("line", { x1: 0, y1: mouse.y + 0.5, x2: RULER_L, y2: mouse.y + 0.5, stroke: "#fff", "stroke-width": 1 });
    }
  }

  function enable() {
    if (active) return;
    build();
    active = true;
    addEventListener("scroll", schedule, true);
    addEventListener("resize", schedule);
    addEventListener("keydown", onKey, true);
    addEventListener("keyup", onKeyUp, true);
    addEventListener("blur", onBlur);
    schedule();
    notify();
  }

  function disable() {
    if (!active) return;
    active = false;
    removeEventListener("scroll", schedule, true);
    removeEventListener("resize", schedule);
    removeEventListener("keydown", onKey, true);
    removeEventListener("keyup", onKeyUp, true);
    removeEventListener("blur", onBlur);
    if (ro) ro.disconnect();
    if (raf) cancelAnimationFrame(raf);
    raf = 0; target = null; frozen = false; hover = null; alt = false;
    if (host) host.remove();
    host = null;
    notify();
  }

  // Échap : libère d'abord l'aperçu figé, puis désactive l'inspecteur.
  function onKey(e) {
    if (e.key === "Alt") {
      // Alt seul : active la mesure (sans déclencher le menu du navigateur).
      e.preventDefault();
      if (!alt) { alt = true; if (frozen) hover = pick(mouse.x, mouse.y); schedule(); }
      return;
    }
    if (e.key !== "Escape") return;
    e.preventDefault();
    if (frozen) { frozen = false; hover = null; alt = false; layer.style.cursor = "crosshair"; schedule(); }
    else disable();
  }
  function onKeyUp(e) {
    if (e.key !== "Alt") return;
    e.preventDefault();
    alt = false; schedule();
  }
  function onBlur() { if (alt) { alt = false; schedule(); } }
  function notify() { try { chrome.runtime.sendMessage({ type: "inspect-state", active }); } catch (e) {} }

  window.__boxInspect = { toggle: () => (active ? disable() : enable()) };
  enable();
})();
