#!/usr/bin/env node
// Builds the extension for Firefox and Chromium.
//
//   node build.mjs            -> build/firefox, build/chromium, dist/*.zip
//   node build.mjs --no-zip   -> only the unpacked folders (for testing)
//   node build.mjs --version 0.2.0
//                             -> same, with another version number (e.g. an
//                                unlisted build for addons.mozilla.org, where
//                                every version number can be used only once)
//
// All builds share all files; only the manifest differs: Firefox needs an
// add-on id and its data collection declaration, Chromium and Safari a
// minimum version. The Safari folder is not zipped: tools/safari.sh turns it
// into an Xcode project on a Mac.
//
// It also writes the userscript (userscript/synology-forum-dark-mode.user.js
// and a copy in dist/): the same scripts as the content script, joined into
// one file with userscript/host.js in place of the extension APIs. The file
// in userscript/ is part of the repository, because userscript managers
// install and update it from its raw URL.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.dirname(new URL(import.meta.url).pathname);
const src = path.join(root, "extension");
const base = JSON.parse(fs.readFileSync(path.join(src, "manifest.base.json"), "utf8"));
const zip = !process.argv.includes("--no-zip");
const vi = process.argv.indexOf("--version");
if (vi > 0) {
  if (!/^\d+(\.\d+){1,3}$/.test(process.argv[vi + 1] || "")) throw new Error("--version needs a number like 0.2.0");
  base.version = process.argv[vi + 1];
}
const NAME = "synology-forum-dark-mode";

const targets = {
  firefox(m) {
    m.browser_specific_settings = {
      gecko: {
        id: "synology-forum-dark-mode@soulinfernode",
        strict_min_version: "128.0",
        // Required by addons.mozilla.org: the extension collects no data.
        data_collection_permissions: { required: ["none"] }
      },
      gecko_android: { strict_min_version: "128.0" }
    };
    return m;
  },
  chromium(m) {
    m.minimum_chrome_version = "111";
    return m;
  },
  // Input for Apple's safari-web-extension-converter (tools/safari.sh),
  // which wraps it in the macOS app Safari needs for extensions.
  safari(m) {
    m.browser_specific_settings = { safari: { strict_min_version: "16.4" } };
    return m;
  }
};

fs.rmSync(path.join(root, "build"), { recursive: true, force: true });
fs.mkdirSync(path.join(root, "dist"), { recursive: true });

for (const [name, adapt] of Object.entries(targets)) {
  const out = path.join(root, "build", name);
  fs.cpSync(src, out, { recursive: true, filter: f => path.basename(f) !== "manifest.base.json" });
  const manifest = adapt(structuredClone(base));
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  if (zip && name !== "safari") {
    const file = path.join(root, "dist", `${NAME}-${base.version}-${name}.zip`);
    fs.rmSync(file, { force: true });
    execFileSync("zip", ["-qr", "-X", file, "."], { cwd: out });
    console.log("built", path.relative(root, file));
  } else {
    console.log("built", path.relative(root, out));
  }
}

// --------------------------------------------------------------------------
// Userscript
// --------------------------------------------------------------------------

const REPO = "https://github.com/SoulInfernoDE/synology-forum-dark-mode";
const RAW = "https://raw.githubusercontent.com/SoulInfernoDE/synology-forum-dark-mode/main/userscript/";
const locales = {};
for (const lang of fs.readdirSync(path.join(src, "_locales"))) {
  const data = JSON.parse(fs.readFileSync(path.join(src, "_locales", lang, "messages.json"), "utf8"));
  locales[lang] = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.message]));
}
const menuKeys = ["modeLabel", "modeAuto", "modeDark", "modeLight"];
const messages = Object.fromEntries(Object.entries(locales).map(([lang, m]) =>
  [lang, Object.fromEntries(menuKeys.filter(k => m[k]).map(k => [k, m[k]]))]));

const contentScripts = base.content_scripts[0];
const meta = [
  ["name", locales.en.extName],
  ...Object.keys(locales).filter(l => l !== "en").map(l => ["name:" + l, locales[l].extName]),
  ["namespace", REPO],
  ["version", base.version],
  ["description", locales.en.extDescription],
  ...Object.keys(locales).filter(l => l !== "en").map(l => ["description:" + l, locales[l].extDescription]),
  ["author", "SoulInfernoDE"],
  ["license", "GPL-3.0-only"],
  ["homepageURL", REPO],
  ["supportURL", REPO + "/issues"],
  ["icon", RAW.replace("/userscript/", "/extension/icons/") + "icon-128.png"],
  ...contentScripts.matches.map(m => ["match", m]),
  ["run-at", "document-start"],
  ["noframes", ""],
  ["grant", "GM.getValue"],
  ["grant", "GM.setValue"],
  ["grant", "GM.registerMenuCommand"],
  ["grant", "GM_registerMenuCommand"],
  ["updateURL", RAW + NAME + ".user.js"],
  ["downloadURL", RAW + NAME + ".user.js"]
];
const width = Math.max(...meta.map(([k]) => k.length)) + 1;
const header = ["// ==UserScript=="]
  .concat(meta.map(([k, v]) => ("// @" + k.padEnd(width) + v).trimEnd()), ["// ==/UserScript=="])
  .join("\n");
const parts = ["userscript/host.js", ...contentScripts.js.map(f => "extension/" + f)]
  .map(f => "// ---- " + f + "\n" + fs.readFileSync(path.join(root, f), "utf8").trim());
// The body is kept ASCII (\u escapes), so a server that sends the file
// without a charset cannot garble the texts and colors in it.
const ascii = text => text.replace(/[^\x00-\x7f]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const userscript = header + "\n\n" + ascii(
  "// Generated by build.mjs from the extension's scripts; edit those instead.\n" +
  "// Source and documentation: " + REPO + "\n\n" +
  "(function () {\n\"use strict\";\n\nconst MESSAGES = " + JSON.stringify(messages) + ";\n\n" +
  parts.join("\n\n") + "\n})();\n");
const usFile = path.join(root, "userscript", NAME + ".user.js");
fs.writeFileSync(usFile, userscript);
fs.copyFileSync(usFile, path.join(root, "dist", `${NAME}-${base.version}.user.js`));
console.log("built", path.relative(root, usFile));
