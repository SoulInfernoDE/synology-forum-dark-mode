// Window of the macOS app that carries the Safari extension. Replaces the
// script of Apple's template: same interface for ViewController.swift
// (show, open-preferences), texts from Locales.js in the user's language.

const LANG = (navigator.languages || [navigator.language])
    .map(l => String(l).toLowerCase().split("-")[0])
    .find(l => l in LOCALES) || "en";

function t(key) {
    return (LOCALES[LANG] && LOCALES[LANG][key]) || LOCALES.en[key] || key;
}

document.documentElement.lang = LANG;
for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
for (const el of document.querySelectorAll("[data-i18n-alt]")) el.alt = t(el.dataset.i18nAlt);

// Called by ViewController.swift with the extension's state.
function show(enabled) {
    if (typeof enabled === "boolean") {
        document.body.classList.toggle("state-on", enabled);
        document.body.classList.toggle("state-off", !enabled);
    } else {
        document.body.classList.remove("state-on");
        document.body.classList.remove("state-off");
    }
}

function openPreferences() {
    webkit.messageHandlers.controller.postMessage("open-preferences");
}

document.querySelector("button.open-preferences").addEventListener("click", openPreferences);
