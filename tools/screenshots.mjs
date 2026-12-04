#!/usr/bin/env node
// README screenshots (headless Firefox, logged out).
//
//   node tools/screenshots.mjs
//
// Writes docs/screenshots/: the forum list and a thread, each without the
// extension (light) and with it (dark), plus the popup in English and
// German. The forum's logo and the advertising banners are blurred: they are
// marks and pictures of their owners.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Firefox, sleep } from "./bidi.mjs";
import { BASE, PAGES, open } from "./pages.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(root, "docs", "screenshots");
const UUID = "3c1e7a52-8d4b-4f0e-9b6a-2a5d7c9e1f40";
const ID = "synology-forum-dark-mode@soulinfernode";

// Areas to blur, in viewport pixels.
const MARKS = `(() => {
  const out = [];
  for (const el of document.querySelectorAll('.p-header-logo img, img[src*="/custom/logo.png"], .sfBannerUnit, .samBannerUnit')) {
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight) out.push([r.left, r.top, r.width, r.height].map(Math.round));
  }
  return out;
})()`;

fs.mkdirSync(OUT, { recursive: true });
execFileSync("node", [path.join(root, "build.mjs"), "--no-zip"], { stdio: "ignore" });

function blur(file, rects) {
  for (const [x, y, w, h] of rects) {
    const x0 = Math.max(0, x), y0 = Math.max(0, y);
    execFileSync("convert", [file, "(", "+clone", "-crop", `${w}x${h}+${x0}+${y0}`, "-blur", "0x9", ")",
      "-geometry", `+${x0}+${y0}`, "-composite", file]);
  }
}

// scroll: selector to scroll to the top of the viewport (or none).
async function shoot({ extension, scheme, lang, page, scroll, file, popup }) {
  const ff = await Firefox.launch({
    "layout.css.prefers-color-scheme.content-override": scheme,
    "intl.locale.requested": lang,
    "extensions.webextensions.uuids": JSON.stringify({ [ID]: UUID })
  }, !!popup);
  try {
    await ff.start();
    if (extension) await ff.installExtension(path.join(root, "build", "firefox"));
    await ff.viewport(1280, 820);
    if (popup) {
      await open(ff, BASE + "/", sleep);
      await ff.openExtensionPage(`moz-extension://${UUID}/popup/popup.html`);
      await ff.viewport(332, 360);
      await sleep(800);
      // Header and mode switch; the status line below needs a forum tab.
      await ff.screenshot(path.join(OUT, file), { x: 0, y: 0, width: 332, height: 262 });
      return;
    }
    if (extension) await open(ff, BASE + "/", sleep);  // builds the theme once
    await open(ff, BASE + PAGES[page], sleep);
    if (scroll) {
      await ff.eval(`(document.querySelector(${JSON.stringify(scroll)}) || document.body).scrollIntoView({ block: "start" })`);
      await ff.eval("window.scrollBy(0, -12)");
      await sleep(600);
    }
    const target = path.join(OUT, file);
    await ff.screenshot(target);
    blur(target, await ff.eval(MARKS));
  } finally {
    ff.close();
  }
}

for (const [page, scroll] of [["home", ""], ["thread", ""]]) {
  const name = page === "home" ? "forum" : page;
  await shoot({ extension: false, scheme: 1, lang: "de", page, scroll, file: `${name}-light.png` });
  await shoot({ extension: true, scheme: 0, lang: "de", page, scroll, file: `${name}-dark.png` });
}
await shoot({ extension: true, scheme: 0, lang: "en-US", file: "popup-en.png", popup: true });
await shoot({ extension: true, scheme: 0, lang: "de", file: "popup-de.png", popup: true });
console.log("screenshots in", path.relative(root, OUT));
