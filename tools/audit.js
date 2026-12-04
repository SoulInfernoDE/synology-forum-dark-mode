// In-page checks used by tools/check.mjs. Evaluated in the forum page; walks
// the document and every open shadow root.

(() => {
  const all = [];
  (function walk(root) {
    for (const el of root.querySelectorAll("*")) {
      all.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  })(document);

  const parent = el => el.parentElement || (el.getRootNode() instanceof ShadowRoot ? el.getRootNode().host : null);
  const rgba = s => {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  };
  const lum = ([r, g, b]) => {
    const f = v => (v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const over = (top, bottom) => {
    const a = top[3];
    return [0, 1, 2].map(i => top[i] * a + bottom[i] * (1 - a)).concat(1);
  };
  const contrast = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const name = el => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") +
    (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  const path = el => {
    const parts = [];
    for (let e = el, i = 0; e && i < 4; e = parent(e), i++) parts.unshift(name(e));
    return parts.join(" > ");
  };

  // Effective background behind el; null if an image or gradient is involved.
  function background(el) {
    const layers = [];
    for (let e = el; e; e = parent(e)) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage !== "none" && !/^url\(.*\.(svg|png|gif)/i.test(cs.backgroundImage)) return null;
      const c = rgba(cs.backgroundColor);
      if (c && c[3] > 0) {
        layers.push(c);
        if (c[3] >= 0.99) break;
      }
    }
    let out = [255, 255, 255, 1];  // canvas
    for (let i = layers.length - 1; i >= 0; i--) out = over(layers[i], out);
    return out;
  }

  const visible = el => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.1;
  };

  const low = [];
  let texts = 0;
  const bright = [];
  for (const el of all) {
    if (!visible(el)) continue;
    const own = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim());
    const bg = background(el);
    if (own && bg) {
      texts++;
      const fg = rgba(getComputedStyle(el).color);
      if (fg) {
        const ratio = contrast(over(fg, bg), bg);
        if (ratio < 3) low.push({ el: path(el), text: el.textContent.trim().slice(0, 30), fg: getComputedStyle(el).color, bg: "rgb(" + bg.slice(0, 3).map(Math.round).join(",") + ")", ratio: Math.round(ratio * 100) / 100 });
      }
    }
    const own_bg = rgba(getComputedStyle(el).backgroundColor);
    if (own_bg && own_bg[3] > 0.9 && lum(own_bg) > 0.6) {
      const r = el.getBoundingClientRect();
      if (r.width * r.height > 4000) bright.push({ el: path(el), bg: getComputedStyle(el).backgroundColor, area: Math.round(r.width * r.height) });
    }
  }
  bright.sort((a, b) => b.area - a.area);

  // Colors of every element, keyed by its path (to compare two runs).
  const colors = {};
  const count = {};
  for (const el of all) {
    const key = path(el);
    count[key] = (count[key] || 0) + 1;
    const cs = getComputedStyle(el);
    colors[key + "#" + count[key]] = [cs.color, cs.backgroundColor, cs.borderTopColor, cs.backgroundImage.slice(0, 80), cs.boxShadow.slice(0, 60)].join("|");
  }

  return { elements: all.length, texts, low, bright: bright.slice(0, 15), colors };
})()
