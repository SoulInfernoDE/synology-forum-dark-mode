// The userscript in userscript/ is installed and updated from the
// repository, so it must match the extension's scripts and version.
// Run `node build.mjs` when this fails.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const manifest = JSON.parse(read("extension/manifest.base.json"));
const script = read("userscript/synology-forum-dark-mode.user.js");
const ascii = t => t.replace(/[^\x00-\x7f]/g, c => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

test("userscript has the extension's version and addresses", () => {
  assert.match(script, new RegExp("^// @version +" + manifest.version.replace(/\./g, "\\.") + "$", "m"));
  for (const m of manifest.content_scripts[0].matches) {
    assert.ok(script.split("\n").some(l => /^\/\/ @match /.test(l) && l.trim().endsWith(" " + m)), m);
  }
});

test("userscript contains the current scripts", () => {
  for (const f of ["userscript/host.js", ...manifest.content_scripts[0].js.map(f => "extension/" + f)]) {
    assert.ok(script.includes(ascii(read(f).trim())), f + " changed; run node build.mjs");
  }
});
