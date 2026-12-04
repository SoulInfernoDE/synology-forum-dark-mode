// Dark palette.
//
// Colors are converted in OKLCH depending on their role (surface, text,
// border, shadow): neutral grey tones are inverted into a dark range, accent
// colors keep their hue, so the blue of the forum stays blue. Same transform
// as darkgen.py of "Dark Mode for DSM" and DarkFritz, with lightness values
// tuned for the forum's style.

(function (ns) {
  "use strict";

  const NEUTRAL_CHROMA = 0.045;
  // White cards and blocks become #202326, a slightly cool dark grey.
  const SURFACE_L = 0.2543;     // card background (light: white)
  const SURFACE_C = 0.0072;
  const SURFACE_H = -1.9528;
  const SURFACE_SPAN = 0.48;    // how far darker light colors move up from SURFACE_L
  // Off-white surfaces (page background, block headers, quotes, code) sit
  // below the cards in the light style; in the dark one they sink below the
  // card tone, so cards still stand out as the lighter layer.
  const SUNKEN_FROM = 0.93;     // neutral surfaces lighter than this sink
  const SUNKEN_DEPTH = 2.2;     // lightness lost per step away from white
  const SUNKEN_MAX = 0.075;
  const TEXT_L = 0.93;          // primary text (light: near black)
  const TEXT_SPAN = 0.40;
  const BORDER_L = 0.355;       // light borders
  const BORDER_SPAN = 0.45;
  const ACCENT_TEXT_MIN_L = 0.78;
  const ACCENT_BG_MAX_L = 0.46;      // brightest accent surface
  const PASTEL_CHROMA = 0.1;        // light colors below this chroma are tints
  const INVISIBLE_BORDER_L = 0.97;  // neutral borders this light act like the surface
  const TINT_MAX_ALPHA = 0.3;       // dark neutral backgrounds up to this alpha are tints

  // ------------------------------------------------------------------------
  // sRGB <-> OKLab / OKLCH
  // ------------------------------------------------------------------------

  const lin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const unlin = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

  function toOklch(r, g, b) {
    r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    return [L, Math.hypot(A, B), Math.atan2(B, A)];
  }

  function toLinear(L, C, h) {
    const A = C * Math.cos(h), B = C * Math.sin(h);
    const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3);
    const m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3);
    const s = Math.pow(L - 0.0894841775 * A - 1.2914855480 * B, 3);
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    ];
  }

  function fromOklch(L, C, h) {
    L = Math.min(1, Math.max(0, L));
    const inGamut = v => v.every(x => x >= -1e-4 && x <= 1 + 1e-4);
    let rgb = toLinear(L, C, h);
    if (!inGamut(rgb)) {
      // Out of gamut: keep lightness and hue, reduce chroma.
      let lo = 0, hi = C;
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (inGamut(toLinear(L, mid, h))) lo = mid; else hi = mid;
      }
      rgb = toLinear(L, lo, h);
    }
    return rgb.map(v => Math.round(Math.min(1, Math.max(0, unlin(Math.min(1, Math.max(0, v))))) * 255));
  }

  // ------------------------------------------------------------------------
  // Parsing and formatting
  // ------------------------------------------------------------------------

  const NAMED = {
    black: "000000", white: "ffffff", red: "ff0000", green: "008000", blue: "0000ff",
    yellow: "ffff00", gray: "808080", grey: "808080", silver: "c0c0c0", maroon: "800000",
    purple: "800080", fuchsia: "ff00ff", lime: "00ff00", olive: "808000", navy: "000080",
    teal: "008080", aqua: "00ffff", orange: "ffa500", whitesmoke: "f5f5f5",
    gainsboro: "dcdcdc", lightgray: "d3d3d3", lightgrey: "d3d3d3", darkgray: "a9a9a9",
    darkgrey: "a9a9a9", dimgray: "696969", dimgrey: "696969", lightslategray: "778899",
    slategray: "708090", darkslategray: "2f4f4f", aliceblue: "f0f8ff", ghostwhite: "f8f8ff",
    snow: "fffafa", ivory: "fffff0", beige: "f5f5dc", linen: "faf0e6", lightyellow: "ffffe0",
    lightblue: "add8e6", lightgreen: "90ee90", darkred: "8b0000", darkblue: "00008b",
    darkgreen: "006400", darkorange: "ff8c00", steelblue: "4682b4", royalblue: "4169e1",
    dodgerblue: "1e90ff", skyblue: "87ceeb", crimson: "dc143c", tomato: "ff6347",
    gold: "ffd700", pink: "ffc0cb", brown: "a52a2a", lightcyan: "e0ffff", honeydew: "f0fff0",
    mintcream: "f5fffa", azure: "f0ffff", lavender: "e6e6fa", seashell: "fff5ee",
    floralwhite: "fffaf0", oldlace: "fdf5e6", lemonchiffon: "fffacd", cornsilk: "fff8dc",
    papayawhip: "ffefd5", lightpink: "ffb6c1"
  };

  const NAMES = Object.keys(NAMED).sort((a, b) => b.length - a.length).join("|");
  // A fresh RegExp per use: global regexps keep state between calls.
  const colorRe = () => new RegExp(
    "#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z_-])|(?:rgba?|hsla?)\\([^()]*\\)|(?<![\\w.#-])(?:" + NAMES + ")(?![\\w-])", "gi");

  function num(tok, scale) {
    tok = tok.trim();
    if (tok.endsWith("%")) return parseFloat(tok) * scale / 100;
    const v = Number(tok);
    if (Number.isNaN(v)) throw new Error("bad number");
    return v;
  }

  function hslToRgb(h, s, l) {
    if (s === 0) return [l, l, l];
    const hue = (p, q, t) => {
      t = ((t % 1) + 1) % 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)];
  }

  // Returns [r, g, b, a] for a CSS color literal, or null.
  function parse(text) {
    let t = String(text).trim().toLowerCase();
    if (NAMED[t]) t = "#" + NAMED[t];
    if (t.startsWith("#")) {
      let h = t.slice(1);
      if (h.length === 3 || h.length === 4) h = h.replace(/./g, c => c + c);
      if ((h.length !== 6 && h.length !== 8) || !/^[0-9a-f]+$/.test(h)) return null;
      const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a];
    }
    const m = t.match(/^(rgba?|hsla?)\((.*)\)$/);
    if (!m) return null;
    const parts = m[2].trim().split(/\s*[,/]\s*|\s+/).filter(Boolean);
    if (parts.length !== 3 && parts.length !== 4) return null;
    let r, g, b, a;
    try {
      a = parts.length === 4 ? num(parts[3], 1) : 1;
      if (m[1].startsWith("rgb")) {
        [r, g, b] = parts.slice(0, 3).map(p => num(p, 255));
      } else {
        const hue = parseFloat(parts[0].replace("deg", "")) / 360;
        [r, g, b] = hslToRgb(hue, num(parts[1], 1), num(parts[2], 1)).map(v => v * 255);
      }
    } catch (e) {
      return null;
    }
    const clamp = v => Math.round(Math.min(255, Math.max(0, v)));
    return [clamp(r), clamp(g), clamp(b), Math.min(1, Math.max(0, a))];
  }

  function format(r, g, b, a) {
    if (a >= 0.999) return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
    return "rgba(" + r + "," + g + "," + b + "," + String(Math.round(a * 1000) / 1000) + ")";
  }

  const luminance = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const isNeutral = (r, g, b) => toOklch(r, g, b)[1] < NEUTRAL_CHROMA;

  // ------------------------------------------------------------------------
  // One transform per role
  // ------------------------------------------------------------------------

  function darkBg(L, C) {
    if (C < NEUTRAL_CHROMA || L > 0.9) {
      // Light neutral surfaces become dark ones; already dark ones (tooltips,
      // overlays) stay, slightly lifted.
      if (L >= 0.995) return [SURFACE_L, SURFACE_C, SURFACE_H];
      if (L >= SUNKEN_FROM && C < NEUTRAL_CHROMA) return [SURFACE_L - Math.min((1 - L) * SUNKEN_DEPTH, SUNKEN_MAX), SURFACE_C, SURFACE_H];
      return L >= 0.5 ? [SURFACE_L + (1 - L) * SURFACE_SPAN, SURFACE_C, SURFACE_H] : [Math.max(L, 0.16), C];
    }
    // Pastel tints (selection, hint boxes) become dark tints.
    if (L > 0.8 && C < PASTEL_CHROMA) return [SURFACE_L + (1 - L) * SURFACE_SPAN + 0.04, Math.min(C, 0.06)];
    // Accent surfaces (header, buttons, badges): keep the hue, but no
    // brighter than ACCENT_BG_MAX_L, so they do not glare and white
    // lettering on them stays readable.
    return [Math.min(L, ACCENT_BG_MAX_L), C];
  }

  function darkText(L, C) {
    if (C < NEUTRAL_CHROMA) return L > 0.9 ? [L, C] : [Math.min(TEXT_L, 1 - L * TEXT_SPAN), C * 0.5];
    return [Math.max(L, ACCENT_TEXT_MIN_L), C];
  }

  function darkBorder(L, C) {
    if (C < NEUTRAL_CHROMA) {
      if (L >= INVISIBLE_BORDER_L) return darkBg(L, C);
      return L >= 0.5 ? [BORDER_L + (1 - L) * BORDER_SPAN * 0.5, Math.min(C, 0.02)] : [Math.max(0.45, 1 - L * 0.9), C * 0.5];
    }
    return [Math.max(L, 0.55), C];
  }

  const ROLES = { bg: darkBg, text: darkText, border: darkBorder };

  // Transforms an [r, g, b, a] color for a role; returns [r, g, b, a].
  function transformRgba(c, role) {
    const [r, g, b, a] = c;
    if (a === 0) return c;
    const lch = toOklch(r, g, b);
    if (role === "shadow") {
      // Light emboss shadows look like glow on dark backgrounds.
      return lch[0] > 0.6 ? [0, 0, 0, Math.round(a * 0.5 * 1000) / 1000] : [r, g, b, Math.min(1, a * 1.6)];
    }
    if (role === "bg" && a <= TINT_MAX_ALPHA && lch[1] < NEUTRAL_CHROMA && lch[0] < 0.5) {
      // A faint dark tint shades a white surface a little; on a dark surface
      // the same contrast needs a faint light tint.
      return [255, 255, 255, a];
    }
    const next = ROLES[role](lch[0], lch[1]);
    const rgb = fromOklch(next[0], next[1], next.length > 2 ? next[2] : lch[2]);
    return [rgb[0], rgb[1], rgb[2], a];
  }

  const cache = new Map();
  // Transforms one color literal for a role; unknown values come back as they are.
  function transform(value, role) {
    const key = role + "|" + value;
    if (cache.has(key)) return cache.get(key);
    const c = parse(value);
    const out = c ? format(...transformRgba(c, role)) : value;
    cache.set(key, out);
    return out;
  }

  ns.Palette = { parse, format, transform, transformRgba, toOklch, luminance, isNeutral, colorRe, NEUTRAL_CHROMA };
})(globalThis.ForumDark = globalThis.ForumDark || {});
