// Dark stylesheet generator (port of darkgen.py from "Dark Mode for DSM",
// shared with DarkFritz).
//
// Instead of a hand-written theme, the generator reads the stylesheets the
// forum actually uses and writes a "shadow cascade": every
// rule that sets a color related property gets a copy with the same
// selector, a dark color and one extra ID of specificity
// (":not(#forumdark)"). All copies get the same boost, so they beat the
// originals while keeping the original cascade among themselves. The caller
// wraps the result in one @media block that decides whether it applies.
//
// Pure string processing, no DOM: it runs in the content script and in Node
// for the tests.

(function (ns) {
  "use strict";

  const P = ns.Palette;
  const VERSION = 1;
  const BOOST = ":not(#forumdark)";

  const TEXT_PROPS = new Set([
    "color", "caret-color", "column-rule-color", "text-decoration-color", "-webkit-text-fill-color",
    "-webkit-text-stroke-color", "fill", "stroke", "text-emphasis-color", "accent-color"
  ]);
  const BORDER_PROPS = new Set([
    "border-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
    "outline-color", "border-block-color", "border-inline-color"
  ]);
  const BORDER_SHORTHANDS = {
    "border": "border-color", "border-top": "border-top-color", "border-right": "border-right-color",
    "border-bottom": "border-bottom-color", "border-left": "border-left-color", "outline": "outline-color"
  };
  const SHADOW_PROPS = new Set(["box-shadow", "text-shadow", "-webkit-box-shadow"]);
  const LEGACY_PSEUDO_ELEMENTS = new Set([
    "before", "after", "first-line", "first-letter", "selection", "-moz-selection", "-moz-placeholder",
    "-ms-input-placeholder", "-webkit-input-placeholder", "-ms-clear", "-ms-expand", "-ms-reveal"
  ]);
  const IMAGE_RE = /^(?:url\(|(?:-[a-z]+-)?(?:repeating-)?(?:linear|radial|conic)-gradient\(|-webkit-gradient\()/i;
  const varRe = () => /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g;
  const urlRe = () => /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
  const ROOT_SELECTORS = /^(?::root|html|:host)(?:\s*,\s*(?::root|html|:host))*$/i;

  // ------------------------------------------------------------------------
  // CSS reading helpers
  // ------------------------------------------------------------------------

  function skipString(s, i) {
    const q = s[i];
    let j = i + 1;
    while (j < s.length && s[j] !== q) j += s[j] === "\\" ? 2 : 1;
    return j + 1;
  }

  function skipUrl(s, i) {
    // i points at "url(" (unquoted urls may contain characters like ; or {).
    let j = i + 4;
    while (j < s.length && " \t\r\n".includes(s[j])) j++;
    if (j < s.length && (s[j] === '"' || s[j] === "'")) j = skipString(s, j);
    const end = s.indexOf(")", j);
    return end < 0 ? s.length : end + 1;
  }

  function stripComments(css) {
    let out = "", i = 0;
    const n = css.length;
    while (i < n) {
      const c = css[i];
      if (c === '"' || c === "'") {
        const j = skipString(css, i);
        out += css.slice(i, j);
        i = j;
      } else if (c === "/" && css[i + 1] === "*") {
        const j = css.indexOf("*/", i + 2);
        i = j < 0 ? n : j + 2;
        out += " ";
      } else {
        // Copy plain runs at once.
        let j = i + 1;
        while (j < n && css[j] !== '"' && css[j] !== "'" && css[j] !== "/") j++;
        out += css.slice(i, j);
        i = j;
      }
    }
    return out;
  }

  // Splits s at top level characters in seps (outside (), [] and strings).
  function splitTop(s, seps) {
    const parts = [];
    let depth = 0, start = 0, i = 0;
    while (i < s.length) {
      const c = s[i];
      if (c === '"' || c === "'") { i = skipString(s, i); continue; }
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      else if (depth === 0 && seps.includes(c)) { parts.push(s.slice(start, i)); start = i + 1; }
      i++;
    }
    parts.push(s.slice(start));
    return parts;
  }

  // Top level blocks as [prelude, body]; body is null for statements.
  function parseBlocks(css) {
    const out = [];
    let i = 0;
    const n = css.length;
    while (i < n) {
      const start = i;
      let depth = 0, done = false;
      while (i < n) {
        const c = css[i];
        if (c === '"' || c === "'") { i = skipString(css, i); continue; }
        if (c === "u" && css.startsWith("url(", i)) { i = skipUrl(css, i); continue; }
        if (c === "(") depth++;
        else if (c === ")") depth--;
        else if (c === ";" && depth <= 0) {
          out.push([css.slice(start, i).trim(), null]);
          i++;
          done = true;
          break;
        } else if (c === "{" && depth <= 0) {
          const prelude = css.slice(start, i).trim();
          let j = i + 1, level = 1;
          while (j < n && level) {
            const d = css[j];
            if (d === '"' || d === "'") { j = skipString(css, j); continue; }
            if (d === "u" && css.startsWith("url(", j)) { j = skipUrl(css, j); continue; }
            if (d === "{") level++;
            else if (d === "}") level--;
            j++;
          }
          out.push([prelude, css.slice(i + 1, j - 1)]);
          i = j;
          done = true;
          break;
        } else if (c === "}") {
          // Stray closing brace: skip it.
          i++;
          done = true;
          break;
        }
        i++;
      }
      if (!done) break;
    }
    return out;
  }

  // ------------------------------------------------------------------------
  // Selectors
  // ------------------------------------------------------------------------

  // Inserts the boost into the subject compound of a complex selector.
  function boostSelector(sel) {
    sel = sel.trim();
    if (!sel) return sel;
    let depth = 0, i = 0, last = 0;
    while (i < sel.length) {
      const c = sel[i];
      if (c === '"' || c === "'") { i = skipString(sel, i); continue; }
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      else if (depth === 0 && " \t\n>+~".includes(c)) last = i + 1;
      i++;
    }
    const compound = sel.slice(last);
    // The shadow host is featureless: ":host:not(#x)" never matches, the
    // boost has to go inside ":host(...)".
    const host = compound.match(/^:host(?:-context)?(\((.*)\))?(?=$|::|:)/i);
    if (host) {
      const name = compound.slice(0, host[0].length - (host[1] ? host[1].length : 0));
      const inner = host[1] ? host[2] : "*";
      return sel.slice(0, last) + name + "(" + inner + BOOST + ")" + compound.slice(host[0].length);
    }
    // Insert before the first pseudo-element of that compound.
    let cut = compound.length;
    depth = 0; i = 0;
    while (i < compound.length) {
      const c = compound[i];
      if (c === '"' || c === "'") { i = skipString(compound, i); continue; }
      if (c === "(" || c === "[") depth++;
      else if (c === ")" || c === "]") depth--;
      else if (depth === 0 && c === ":") {
        if (compound.startsWith("::", i)) { cut = i; break; }
        const m = compound.slice(i).match(/^:([-\w]+)/);
        if (m && LEGACY_PSEUDO_ELEMENTS.has(m[1].toLowerCase())) { cut = i; break; }
      }
      i++;
    }
    return sel.slice(0, last) + compound.slice(0, cut) + BOOST + compound.slice(cut);
  }

  const boostSelectorList = prelude => splitTop(prelude, ",").map(boostSelector).join(",");

  // ------------------------------------------------------------------------
  // Declarations
  // ------------------------------------------------------------------------

  // Role of a custom property by its name. Tokens named after their color
  // ("--white-100") count as text; declarations that use global color
  // variables are resolved to literals with their own role instead.
  function customRole(name) {
    const n = name.toLowerCase().split("__")[0];
    if (n.includes("shadow")) return "shadow";
    if (/bkg|(?:^|[^a-z])bg|background|surface|cover|backdrop/.test(n)) return "bg";
    if (/border|outline|divider|split|separator|stroke/.test(n)) return "border";
    return "text";
  }

  class Context {
    constructor(rootVars) {
      this.rootVars = rootVars;
    }

    // Resolves a global custom property to a single color literal, or null.
    resolveVar(name, seen = new Set()) {
      if (seen.has(name) || !(name in this.rootVars)) return null;
      seen.add(name);
      const value = this.rootVars[name].trim();
      const m = new RegExp("^" + varRe().source + "$").exec(value);
      if (m) return this.resolveVar(m[1], seen) || (m[2] && P.parse(m[2]) ? m[2] : null);
      return P.parse(value) ? value : null;
    }
  }

  function transformColors(value, role, ctx) {
    if (ctx) value = value.replace(varRe(), (m, name) => ctx.resolveVar(name) || m);
    // Keep url(...) contents untouched, except inline SVG images.
    return value.split(/(url\([^)]*\))/i).map(part => (/^url\(/i.test(part) ? svgData(part, role)
      : part.replace(P.colorRe(), c => P.transform(c, role)))).join("");
  }

  // Recolors the paint of an inline SVG image (url("data:image/svg+xml,...")):
  // fills and strokes are glyph colors, so they get the text role. Images
  // behind a surface role keep their transparency.
  function svgData(part, role) {
    const m = part.match(/^url\(\s*(['"]?)data:image\/svg\+xml(;utf8|;charset=[\w-]+)?,(.*?)\1\s*\)$/is);
    if (!m) return part;
    let svg;
    try { svg = decodeURIComponent(m[3]); } catch (e) { return part; }
    const next = svg.replace(P.colorRe(), c => P.transform(c, role === "bg" ? "text" : role));
    if (next === svg) return part;
    return 'url("data:image/svg+xml,' + encodeURIComponent(next).replace(/'/g, "%27") + '")';
  }

  // True if value uses a variable that is not a plain global color: such a
  // variable may hold a whole shorthand, so it cannot be split into longhands.
  function opaqueVar(value, ctx) {
    for (const m of value.matchAll(varRe())) {
      if (!(ctx && ctx.resolveVar(m[1]))) return true;
    }
    return false;
  }

  function splitBackground(value) {
    const layers = splitTop(value, ",");
    const images = [];
    let color = null;
    layers.forEach((layer, idx) => {
      const tokens = splitTop(layer.trim(), " \t\n").filter(Boolean);
      let img = "none";
      for (const t of tokens) {
        if (IMAGE_RE.test(t)) img = t;
        else if (idx === layers.length - 1 && (P.parse(t) || /^(transparent|currentcolor)$/i.test(t) || /^var\(/i.test(t))) color = t;
      }
      images.push(img);
    });
    return [images, color];
  }

  function hasColor(value) {
    return P.colorRe().test(value);
  }

  class Generator {
    constructor(ctx) {
      this.ctx = ctx;
      this.images = new Set();
      this.stats = { rules: 0, decls: 0 };
    }

    // Makes url() absolute against the stylesheet and remembers images that
    // may need a dark variant.
    urls(value, base) {
      return value.replace(urlRe(), (m, q, url) => {
        url = url.trim();
        if (/^data:/i.test(url) || url.startsWith("#")) return m;
        let abs;
        try { abs = new URL(url, base).href; } catch (e) { return m; }
        if (/\.svg(?:[?#]|$)/i.test(abs)) this.images.add(abs);
        return 'url("' + abs.replace(/"/g, "%22") + '")';
      });
    }

    convertOne(prop, value, base) {
      const ctx = this.ctx;
      if (prop.startsWith("--")) {
        if (hasColor(value) || varRe().test(value)) {
          const next = transformColors(value, customRole(prop), ctx);
          if (next !== value || hasColor(value)) return [[prop, this.urls(next, base)]];
        }
        return [];
      }
      if (TEXT_PROPS.has(prop)) return [[prop, transformColors(value, "text", ctx)]];
      if (prop === "background-color") return [[prop, transformColors(value, "bg", ctx)]];
      if (prop === "background-image") return [[prop, this.urls(transformColors(value, "bg", ctx), base)]];
      if (prop === "background") {
        // The whole shorthand comes from a variable: copy it as it is, the
        // variable gets a dark value where it is defined.
        if (opaqueVar(value, ctx)) return [[prop, value]];
        const [images, color] = splitBackground(value);
        return [
          ["background-color", color ? transformColors(color, "bg", ctx) : "transparent"],
          ["background-image", this.urls(transformColors(images.join(", "), "bg", ctx), base)]
        ];
      }
      if (BORDER_PROPS.has(prop)) return [[prop, transformColors(value, "border", ctx)]];
      if (prop in BORDER_SHORTHANDS) {
        const longhand = BORDER_SHORTHANDS[prop];
        if (/^(inherit|initial|unset|revert)$/i.test(value.trim())) return [[longhand, value]];
        if (opaqueVar(value, ctx)) return [[prop, transformColors(value, "border", ctx)]];
        const colors = splitTop(value, " ").filter(t => t && (P.parse(t) || /^var\(/i.test(t) || /^(transparent|currentcolor)$/i.test(t)));
        if (prop === "outline" && !colors.length) return [[longhand, "currentcolor"]];
        return [[longhand, colors.length ? transformColors(colors[colors.length - 1], "border", ctx) : "currentcolor"]];
      }
      if (SHADOW_PROPS.has(prop)) return [[prop, transformColors(value, "shadow", ctx)]];
      return [];
    }

    convertDecls(body, base) {
      const out = [];
      for (const raw of splitTop(body, ";")) {
        const colon = raw.indexOf(":");
        if (colon < 0) continue;
        const prop = raw.slice(0, colon).trim().toLowerCase();
        let value = raw.slice(colon + 1).trim();
        if (!prop || !value || prop[0] === "*" || prop[0] === "_") continue;
        let important = "";
        const m = value.match(/!\s*important\s*$/i);
        if (m) {
          important = " !important";
          value = value.slice(0, m.index).trim();
        }
        for (const [p, v] of this.convertOne(prop, value, base)) out.push(p + ":" + v + important);
      }
      return out;
    }

    walk(css, base, out) {
      for (const [prelude, body] of parseBlocks(css)) {
        if (body === null || !prelude) continue;
        const low = prelude.toLowerCase();
        if (/^@(media|supports|layer|container)/.test(low)) {
          const inner = [];
          this.walk(body, base, inner);
          if (inner.length) out.push(prelude + "{" + inner.join("") + "}");
          continue;
        }
        if (/^@(-[a-z]+-)?keyframes/.test(low)) {
          const frames = [];
          let colored = false;
          for (const [fp, fb] of parseBlocks(body)) {
            if (fb === null) continue;
            const decls = [];
            for (const raw of splitTop(fb, ";")) {
              const colon = raw.indexOf(":");
              if (colon < 0) continue;
              const conv = this.convertOne(raw.slice(0, colon).trim().toLowerCase(), raw.slice(colon + 1).trim(), base);
              if (conv.length) {
                colored = true;
                for (const [p, v] of conv) decls.push(p + ":" + v);
              } else {
                decls.push(raw.trim());
              }
            }
            frames.push(fp + "{" + decls.join(";") + "}");
          }
          // Same name inside the dark block: it replaces the original only
          // while the block applies.
          if (colored) out.push(prelude + "{" + frames.join("") + "}");
          continue;
        }
        if (low.startsWith("@") || body.includes("{")) continue;
        const decls = this.convertDecls(body, base);
        if (decls.length) {
          this.stats.rules++;
          this.stats.decls += decls.length;
          out.push(boostSelectorList(prelude) + "{" + decls.join(";") + "}");
        }
      }
    }
  }

  function collectRootVars(sheets) {
    const root = {};
    for (const { text } of sheets) {
      for (const [prelude, body] of parseBlocks(stripComments(text))) {
        if (body === null || !ROOT_SELECTORS.test(prelude.trim())) continue;
        for (const raw of splitTop(body, ";")) {
          const colon = raw.indexOf(":");
          if (colon < 0) continue;
          const p = raw.slice(0, colon).trim();
          const v = raw.slice(colon + 1).trim();
          if (p.startsWith("--") && v) root[p] = v;
        }
      }
    }
    return root;
  }

  // sheets: [{ href, text }] in load order. Returns { css, images, stats }:
  // css holds the dark copies (not yet wrapped in a media block), images the
  // absolute SVG urls the dark rules refer to.
  function generate(sheets, extraVars) {
    // The sheets' own global variables win over those collected elsewhere.
    const ctx = new Context(Object.assign({}, extraVars || {}, collectRootVars(sheets)));
    const gen = new Generator(ctx);
    const out = [];
    for (const { href, text } of sheets) gen.walk(stripComments(text), href, out);
    return { css: out.join("\n"), images: Array.from(gen.images), stats: gen.stats };
  }

  ns.Generator = { VERSION, BOOST, generate, collectRootVars, boostSelector, customRole, parseBlocks, splitTop, stripComments };
})(globalThis.ForumDark = globalThis.ForumDark || {});
