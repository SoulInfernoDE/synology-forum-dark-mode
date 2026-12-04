// Popup: mode switch and status of the current tab.

"use strict";

const api = globalThis.browser || globalThis.chrome;
const t = (key, subs) => api.i18n.getMessage(key, subs) || key;

for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
document.documentElement.lang = api.i18n.getUILanguage();

const $ = id => document.getElementById(id);
const FORUM = /^https:\/\/(?:www\.)?synology-forum\.de\//;

async function loadMode() {
  const { settings } = await api.storage.local.get("settings");
  const mode = (settings && settings.mode) || "auto";
  for (const input of document.querySelectorAll('input[name="mode"]')) {
    input.checked = input.value === mode;
    input.addEventListener("change", async () => {
      if (!input.checked) return;
      const data = await api.storage.local.get("settings");
      await api.storage.local.set({ settings: Object.assign({}, data.settings, { mode: input.value }) });
    });
  }
}

async function render() {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const text = $("status-text");
  $("rebuild").hidden = true;
  // The tab's address is only visible on the forum (host permission).
  const onForum = !!(tab && tab.url && FORUM.test(tab.url));
  let st = null;
  if (onForum) {
    try {
      st = await api.tabs.sendMessage(tab.id, { type: "status" });
    } catch (e) {
      st = null;
    }
  }
  if (st && st.forum) {
    text.textContent = st.rules ? t("statusActive", [String(st.rules)]) : t("statusBuilding");
    $("rebuild").hidden = false;
  } else if (st) {
    text.textContent = t("statusNoForum");
  } else if (onForum) {
    text.textContent = t("statusReload");
  } else {
    text.textContent = t("statusUnavailable");
  }
  $("rebuild").onclick = async () => {
    const all = await api.storage.local.get(null);
    await api.storage.local.remove(Object.keys(all).filter(k => k.startsWith("cache:")));
    text.textContent = t("statusBuilding");
    setTimeout(render, 1500);
  };
}

loadMode();
render();
