#!/usr/bin/env node
// Checks the dark theme against the live forum in a headless Firefox,
// logged out. Only views public pages; it never clicks, posts or logs in.
//
//   node tools/check.mjs [--pages home,thread,...] [--shots]
//
// For each page it
//   - audits the dark theme: text with low contrast, large light areas;
//   - compares "Off" with the extension against the forum without the
//     extension (computed colors of every element must be identical).
// Results go to dev/check/report.json, with --shots also screenshots of the
// light and dark pages (dev/ is not part of the repository).

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Firefox, sleep } from "./bidi.mjs";
import { BASE, PAGES, open } from "./pages.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const arg = (name, def) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : def;
};
const NAMES = arg("pages", Object.keys(PAGES).join(",")).split(",");
const SHOTS = process.argv.includes("--shots");
const OUT = path.join(root, "dev", "check");
const AUDIT = fs.readFileSync(path.join(root, "tools", "audit.js"), "utf8");

fs.mkdirSync(OUT, { recursive: true });
execFileSync("node", [path.join(root, "build.mjs"), "--no-zip"], { stdio: "ignore" });

// scheme: 0 dark, 1 light (layout.css.prefers-color-scheme.content-override)
async function run({ extension, scheme, tag }) {
  const ff = await Firefox.launch({ "layout.css.prefers-color-scheme.content-override": scheme });
  const results = {};
  try {
    await ff.start();
    if (extension) await ff.installExtension(path.join(root, "build", "firefox"));
    await ff.viewport(1280, 900);
    if (extension) {
      // First visit builds the theme for the main stylesheet.
      await ff.go(BASE + "/");
      await sleep(3000);
    }
    for (const name of NAMES) {
      await open(ff, BASE + PAGES[name], sleep);
      results[name] = await ff.eval(AUDIT);
      if (SHOTS) await ff.screenshot(path.join(OUT, `${name}-${tag}.png`));
    }
  } finally {
    ff.close();
  }
  return results;
}

const dark = await run({ extension: true, scheme: 0, tag: "dark" });
const lightExt = await run({ extension: true, scheme: 1, tag: "light-ext" });
const light = await run({ extension: false, scheme: 1, tag: "light" });

const report = {};
for (const name of NAMES) {
  const d = dark[name], a = light[name], b = lightExt[name];
  const diff = Object.keys(a.colors).filter(k => k in b.colors && a.colors[k] !== b.colors[k]);
  report[name] = {
    elements: d.elements,
    darkTexts: d.texts,
    darkLow: d.low.length,
    lightLow: a.low.length,
    bright: d.bright,
    low: d.low.slice(0, 20),
    lightDiffs: diff.length,
    lightDiffSamples: diff.slice(0, 5).map(k => [k, a.colors[k], b.colors[k]])
  };
  console.log(`${name.padEnd(11)} dark: ${String(d.low.length).padStart(3)} low-contrast of ${String(d.texts).padStart(4)} texts (light original: ${a.low.length}), ${d.bright.length} light areas; off-mode diffs: ${diff.length}`);
}
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
