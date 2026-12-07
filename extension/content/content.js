// Content script (isolated world, document_start).
//
// 1. Applies the cached dark rules at once, so the first frame is already
//    dark (if the mode says so).
// 2. Once the stylesheets are loaded, reads them from the page (CSSOM, no
//    network request) and generates the dark copy of every sheet that is
//    new or changed. Sheets the forum adds later (overlays, the editor) are
//    picked up when they load.
// 3. Colors set inline (BBCode [COLOR] in posts, wiki tables, widgets) get
//    dark variants through attribute selectors; the page itself is not
//    changed.
// 4. Follows the mode (automatic, light, dark) from the popup.

(function () {
  "use strict";

  if (window.__forumDarkContent) return;
  window.__forumDarkContent = true;

  // The userscript build brings its own storage (ForumDark.host).
  const api = (globalThis.ForumDark && globalThis.ForumDark.host) || globalThis.browser || globalThis.chrome;
  const F = globalThis.ForumDark;
  const MEDIA = { auto: "(prefers-color-scheme: dark)", dark: "all", light: "not all" };
  // Always part of the dark block: native controls and scrollbars.
  const BASE = ":root:not(#forumdark){color-scheme:dark}";
  // The domain hosts three applications with their own styles: the forum
  // (XenForo), the blog that serves as start page (WordPress) and the wiki
  // (MediaWiki). Each gets its own generated theme.
  const APP = /^\/blog(?:\/|$)/.test(location.pathname) ? "blog"
    : /^\/wiki(?:\/|$)/.test(location.pathname) ? "wiki" : "forum";
  const CACHE_KEY = "cache:" + APP;
  const DAY = 86400000;
  const KEEP = 30 * DAY;      // sheets not seen for this long are dropped
  const MAX_SHEETS = 150;

  let mode = "auto";
  let cache = empty();
  let isForum = null;         // null: not checked yet (one of the three apps)
  let styleEl = null;
  let inlineEl = null;
  let inlineCss = "";
  let busy = Promise.resolve();
  let sheetTimer = null;
  let inlineTimer = null;

  function empty() {
    return { version: F.Generator.VERSION, style: "", order: [], sheets: {} };
  }

  // ------------------------------------------------------------------------
  // Applying
  // ------------------------------------------------------------------------

  // Dark rules of the cached sheets of the current forum style, oldest first
  // (the main sheet comes first, as on the page).
  function joined() {
    return cache.order
      .map(k => cache.sheets[k])
      .filter(e => e && e.css && (!e.style || e.style === cache.style))
      .map(e => e.css)
      .join("\n");
  }

  function wrap(css) {
    return css ? "@media " + MEDIA[mode] + "{\n" + BASE + "\n" + css + "\n}" : "";
  }

  function element(id) {
    const el = document.createElement("style");
    el.id = id;
    (document.head || document.documentElement).appendChild(el);
    return el;
  }

  function apply() {
    const off = isForum === false;
    const css = off ? "" : wrap(joined() + "\n" + F.Extras.css);
    if (css && !styleEl) styleEl = element("forumdark");
    if (styleEl && styleEl.textContent !== css) styleEl.textContent = css;
    const inl = off || !inlineCss ? "" : "@media " + MEDIA[mode] + "{\n" + inlineCss + "\n}";
    if (inl && !inlineEl) inlineEl = element("forumdark-inline");
    if (inlineEl && inlineEl.textContent !== inl) inlineEl.textContent = inl;
    // Keep our sheets last in <head>, after sheets the forum adds later.
    const head = document.head;
    if (head) {
      for (const el of [styleEl, inlineEl]) if (el && el.parentNode && el !== head.lastElementChild) head.appendChild(el);
    }
  }

  // ------------------------------------------------------------------------
  // Sources (read from the page, no network)
  // ------------------------------------------------------------------------

  function hash(text) {
    // FNV-1a, 32 bit, plus the length.
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16) + ":" + text.length;
  }

  // Forum style id of a css.php url ("s=17"); empty for other sheets.
  function styleOf(href) {
    try {
      return new URL(href).searchParams.get("s") || "";
    } catch (e) {
      return "";
    }
  }

  // The same css.php request without its cache busters: a new version of a
  // sheet replaces the old one instead of piling up next to it.
  function groupOf(href) {
    try {
      const u = new URL(href);
      u.searchParams.delete("k");
      u.searchParams.delete("d");
      return u.href;
    } catch (e) {
      return href;
    }
  }

  function rulesText(sheet) {
    const out = [];
    for (const rule of sheet.cssRules) out.push(rule.cssText);
    return out.join("\n");
  }

  // Stylesheets of the document in cascade order: [{ key, group, href, style, text }].
  // Sheets from other origins (fonts, ads) cannot be read and are skipped.
  function documentSources() {
    const sheets = [];
    for (const sheet of document.styleSheets) {
      const node = sheet.ownerNode;
      if (node === styleEl || node === inlineEl) continue;
      let text;
      try {
        text = rulesText(sheet);
      } catch (e) {
        continue;
      }
      if (!text.trim()) continue;
      if (sheet.href) {
        if (new URL(sheet.href).origin !== location.origin) continue;
        sheets.push({ key: sheet.href, group: groupOf(sheet.href), href: sheet.href, style: styleOf(sheet.href), text });
      } else {
        const key = "inline:" + hash(text);
        sheets.push({ key, group: key, href: location.href, style: "", text });
      }
    }
    return sheets;
  }

  // ------------------------------------------------------------------------
  // Generating
  // ------------------------------------------------------------------------

  async function save() {
    await api.storage.local.set({ [CACHE_KEY]: cache });
  }

  function prune(now) {
    const keep = cache.order.filter(k => cache.sheets[k] && now - cache.sheets[k].seen < KEEP);
    while (keep.length > MAX_SHEETS) keep.shift();
    const sheets = {};
    for (const k of keep) sheets[k] = cache.sheets[k];
    cache.order = keep;
    cache.sheets = sheets;
  }

  async function update() {
    if (isForum === false) return;
    const now = Date.now();
    const sources = documentSources();
    let changed = false;
    const pageStyle = (sources.find(s => s.style) || {}).style || "";
    if (pageStyle && pageStyle !== cache.style) {
      cache.style = pageStyle;
      changed = true;
    }
    for (const src of sources) {
      const entry = cache.sheets[src.key];
      if (entry) {
        if (now - entry.seen > DAY) {
          entry.seen = now;
          changed = true;
        }
        continue;
      }
      // A newer version of the same request replaces the old one.
      for (const k of cache.order) {
        if (cache.sheets[k] && cache.sheets[k].group === src.group) delete cache.sheets[k];
      }
      const res = F.Generator.generate([{ href: src.href, text: src.text }]);
      cache.sheets[src.key] = { group: src.group, style: src.style, css: res.css, rules: res.stats.rules, seen: now };
      cache.order = cache.order.filter(k => k !== src.key && cache.sheets[k]);
      cache.order.push(src.key);
      changed = true;
    }
    if (changed) {
      prune(now);
      apply();
      await save();
    } else {
      apply();
    }
  }

  function schedule() {
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(() => {
      busy = busy.then(update).catch(e => console.warn("Forum dark mode:", e && e.message));
    }, 50);
  }

  // ------------------------------------------------------------------------
  // Inline colors (posts, wiki tables, widgets)
  // ------------------------------------------------------------------------

  function updateInline() {
    const rules = new Map();
    for (const el of document.querySelectorAll("[style]")) {
      const value = el.getAttribute("style");
      if (!value || rules.has(value) || !/color|background|border/i.test(value)) continue;
      rules.set(value, F.Extras.inlineRule(value));
    }
    const next = Array.from(rules.values()).filter(Boolean).join("\n");
    if (next !== inlineCss) {
      inlineCss = next;
      apply();
    }
  }

  function scheduleInline() {
    clearTimeout(inlineTimer);
    inlineTimer = setTimeout(updateInline, 200);
  }

  // ------------------------------------------------------------------------
  // Start
  // ------------------------------------------------------------------------

  function checkForum() {
    // Each application marks its pages; other pages on the domain (files,
    // error pages of the web server) stay untouched.
    const root = document.documentElement;
    if (!root) return (isForum = false);
    if (APP === "forum") isForum = root.id === "XF" && root.hasAttribute("data-xf");
    else if (APP === "wiki") isForum = !!document.querySelector('meta[name="generator"][content^="MediaWiki"]');
    else isForum = !!document.querySelector('meta[name="generator"][content^="WordPress"], link[href*="/blog/wp-content/"]');
    return isForum;
  }

  function watch() {
    const obs = new MutationObserver(records => {
      let sheets = false, content = false;
      for (const r of records) {
        if (r.type === "attributes") {
          const v = r.target.getAttribute && r.target.getAttribute("style");
          if (v && /color|background|border/i.test(v)) content = true;
          continue;
        }
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.tagName === "LINK" || n.tagName === "STYLE") {
            if (n === styleEl || n === inlineEl) continue;
            sheets = true;
            if (n.tagName === "LINK") n.addEventListener("load", schedule, { once: true });
          } else {
            content = true;
          }
        }
      }
      if (sheets) schedule();
      if (content) scheduleInline();
    });
    obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });
  }

  async function init() {
    const data = await api.storage.local.get(["settings", CACHE_KEY]);
    mode = (data.settings && data.settings.mode) || "auto";
    const stored = data[CACHE_KEY];
    if (stored && stored.version === F.Generator.VERSION) cache = stored;
    apply();

    const ready = () => {
      if (!checkForum()) {
        apply();
        return;
      }
      watch();
      schedule();
      updateInline();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", ready, { once: true });
    } else {
      ready();
    }
    // Stylesheets that were still loading at DOMContentLoaded.
    if (document.readyState !== "complete") window.addEventListener("load", schedule, { once: true });
  }

  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.settings) {
      const next = changes.settings.newValue;
      mode = (next && next.mode) || "auto";
      apply();
    }
    if (changes[CACHE_KEY] && !changes[CACHE_KEY].newValue) {
      // Cache cleared from the popup: build the theme again.
      cache = empty();
      schedule();
    }
  });

  api.runtime.onMessage.addListener((message, sender, reply) => {
    if (!message || sender.id !== api.runtime.id || message.type !== "status") return false;
    const rules = cache.order.reduce((n, k) => n + ((cache.sheets[k] && cache.sheets[k].rules) || 0), 0);
    reply({ forum: isForum !== false, app: APP, rules, mode });
    return false;
  });

  init().catch(e => console.warn("Forum dark mode:", e && e.message));
})();
