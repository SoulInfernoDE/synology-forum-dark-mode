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
