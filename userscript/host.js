// Userscript host: stands in for the extension APIs content.js uses.
//
// - storage.local: GM.getValue / GM.setValue of the userscript manager
//   (values stored as JSON), or localStorage of the forum if the manager
//   offers no storage.
// - storage.onChanged: only for changes made in this tab (the menu below);
//   other open tabs follow on their next page load.
// - runtime.onMessage: there is no popup, so nothing to answer.
// - The mode (follow system, on, off) can be switched from the manager's
//   menu where the manager supports menu commands (Tampermonkey,
//   Violentmonkey). Userscripts for Safari does not; there the script
//   follows the system.
//
// MESSAGES is filled in by build.mjs from extension/_locales.

(function (ns) {
  "use strict";

  const GMv = typeof GM !== "undefined" ? GM : null;
  const hasGM = !!(GMv && GMv.getValue && GMv.setValue);
  const PREFIX = "forumdark:";
  const listeners = [];

  async function read(key) {
    const raw = hasGM ? await GMv.getValue(key) : localStorage.getItem(PREFIX + key);
    if (raw === undefined || raw === null) return undefined;
    try {
      return typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch (e) {
      return undefined;
    }
  }

  async function write(key, value) {
    const raw = JSON.stringify(value);
    if (hasGM) await GMv.setValue(key, raw);
    else localStorage.setItem(PREFIX + key, raw);
  }

  const local = {
    async get(keys) {
      const out = {};
      for (const k of [].concat(keys)) {
        const v = await read(k);
        if (v !== undefined) out[k] = v;
      }
      return out;
    },
    async set(items) {
      for (const [k, v] of Object.entries(items)) await write(k, v);
      // content.js only listens for the mode; the cache is its own.
      if ("settings" in items) {
        for (const fn of listeners) fn({ settings: { newValue: items.settings } }, "local");
      }
    }
  };

  ns.host = {
    storage: { local, onChanged: { addListener: fn => listeners.push(fn) } },
    runtime: { id: "userscript", onMessage: { addListener() {} } }
  };

  // Menu of the userscript manager, if it has one.
  const register = (GMv && GMv.registerMenuCommand) ||
    (typeof GM_registerMenuCommand === "function" ? GM_registerMenuCommand : null);
  if (register) {
    const lang = (navigator.language || "en").toLowerCase().split("-")[0];
    const t = key => (MESSAGES[lang] && MESSAGES[lang][key]) || MESSAGES.en[key];
    for (const [mode, key] of [["auto", "modeAuto"], ["dark", "modeDark"], ["light", "modeLight"]]) {
      register(t("modeLabel") + ": " + t(key), () => local.set({ settings: { mode } }));
    }
  }
})(globalThis.ForumDark = globalThis.ForumDark || {});
