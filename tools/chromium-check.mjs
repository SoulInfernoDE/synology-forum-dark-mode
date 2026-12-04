#!/usr/bin/env node
// Checks the Chromium build on a test machine over SSH (Chromium is not
// installed where the extension is developed).
//
//   node tools/chromium-check.mjs --host SSH_HOST [--pages home,thread]
//
// Copies build/chromium to the machine, starts a headless Chromium there with
// the extension loaded, tunnels its debugging port and, for each page, runs
// the same audit as tools/check.mjs in dark mode and in light mode ("Follow
// system"). Also opens the popup in English and German. Screenshots and the
// report go to dev/chromium/. Only public pages are viewed, logged out.

import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { execFileSync, spawn } from "node:child_process";
import { Chromium, sleep } from "./cdp.mjs";
import { BASE, PAGES, HIDE_CONSENT } from "./pages.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const arg = (name, def) => {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : def;
};
const HOST = arg("host", "");
if (!HOST) {
  console.error("usage: node tools/chromium-check.mjs --host SSH_HOST (a machine with chromium)");
  process.exit(2);
}
const NAMES = arg("pages", "home,forum,thread,quote,search,member,login,register,blog,wiki").split(",");
const OUT = path.join(root, "dev", "chromium");
const AUDIT = fs.readFileSync(path.join(root, "tools", "audit.js"), "utf8");
const REMOTE = "/tmp/forumdark-ext";
const PORT = 9333;

fs.mkdirSync(OUT, { recursive: true });
execFileSync("node", [path.join(root, "build.mjs"), "--no-zip"], { stdio: "ignore" });
execFileSync("ssh", [HOST, `rm -rf ${REMOTE} && mkdir -p ${REMOTE}`]);
execFileSync("scp", ["-qr", path.join(root, "build", "chromium") + "/.", `${HOST}:${REMOTE}/`]);

function freePort() {
  return new Promise(resolve => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Starts Chromium on the machine with the given UI language; returns
// { cdp, stop }.
async function launch(lang) {
  const local = await freePort();
  const flags = [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--no-first-run",
    `--user-data-dir=/tmp/forumdark-profile-${lang}`, `--lang=${lang}`,
    `--remote-debugging-port=${PORT}`, "--remote-allow-origins=*",
    `--disable-extensions-except=${REMOTE}`, `--load-extension=${REMOTE}`,
    "--disable-features=DisableLoadExtensionCommandLineSwitch",
    "--window-size=1280,900", "about:blank"
  ];
  const cmd = `pkill -x chromium; sleep 0.5; rm -rf /tmp/forumdark-profile-${lang}; LANGUAGE=${lang} exec chromium ${flags.join(" ")}`;
  const proc = spawn("ssh", ["-L", `${local}:127.0.0.1:${PORT}`, HOST, cmd], { stdio: ["ignore", "ignore", "pipe"] });
  const cdp = await Chromium.connect(local);
  return {
    cdp,
    stop: () => {
      cdp.close();
      proc.kill("SIGTERM");
      try { execFileSync("ssh", [HOST, "pkill -x chromium; true"]); } catch (e) { /* gone already */ }
    }
  };
}

// Id of the unpacked extension, from the service worker or extension pages
// Chromium lists; falls back to the one computed from its path.
async function extensionId(cdp) {
  const { targetInfos } = await cdp.send("Target.getTargets", {}, null);
  const t = targetInfos.find(x => x.url.startsWith("chrome-extension://"));
  if (t) return new URL(t.url).host;
  const hash = (await import("node:crypto")).createHash("sha256").update(REMOTE).digest("hex").slice(0, 32);
  return hash.replace(/./g, c => String.fromCharCode(97 + parseInt(c, 16)));
}

const report = {};
const { cdp, stop } = await launch("en-US");
try {
  await cdp.newTab();
  await cdp.viewport(1280, 900);
  const version = (await cdp.send("Browser.getVersion", {}, null)).product;
  report.browser = version;
  console.log(version);
  for (const scheme of ["dark", "light"]) {
    await cdp.colorScheme(scheme);
    for (const name of NAMES) {
      await cdp.go(BASE + PAGES[name]);
      await cdp.eval(HIDE_CONSENT).catch(() => {});
      await sleep(2500);
      await cdp.eval(HIDE_CONSENT).catch(() => {});
      await sleep(500);
      const r = await cdp.eval(AUDIT);
      const applied = await cdp.eval(`!!document.getElementById("forumdark") && document.getElementById("forumdark").textContent.length`);
      report[`${name}-${scheme}`] = { applied, texts: r.texts, low: r.low.length, bright: r.bright.length, lowSamples: r.low.slice(0, 8), brightSamples: r.bright.slice(0, 5) };
      if (scheme === "dark") await cdp.screenshot(path.join(OUT, `${name}-dark.png`), fs);
      console.log(`${scheme.padEnd(5)} ${name.padEnd(9)} theme ${applied ? applied + " chars" : "missing"}, ${r.low.length} low-contrast of ${r.texts} texts, ${r.bright.length} light areas`);
    }
  }
  const id = await extensionId(cdp);
  await cdp.colorScheme("dark");
  await cdp.viewport(332, 330);
  await cdp.go(`chrome-extension://${id}/popup/popup.html`);
  await sleep(800);
  await cdp.screenshot(path.join(OUT, "popup-en.png"), fs);
  report.popupEn = await cdp.eval(`document.querySelector("h1").textContent + " | " + document.querySelector("legend").textContent`);
  console.log("popup en:", report.popupEn);
} finally {
  stop();
}

const de = await launch("de");
try {
  await de.cdp.newTab();
  const id = await extensionId(de.cdp);
  await de.cdp.colorScheme("dark");
  await de.cdp.viewport(332, 330);
  await de.cdp.go(`chrome-extension://${id}/popup/popup.html`);
  await sleep(800);
  await de.cdp.screenshot(path.join(OUT, "popup-de.png"), fs);
  report.popupDe = await de.cdp.eval(`document.querySelector("h1").textContent + " | " + document.querySelector("legend").textContent`);
  console.log("popup de:", report.popupDe);
} finally {
  de.stop();
}
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
