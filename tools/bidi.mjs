// Minimal WebDriver BiDi client for a headless Firefox (no extra packages).

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on("error", reject);
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Firefox {
  // prefs: extra about:config values for this run.
  // system: allow chrome-scope commands (only needed to open extension pages).
  static async launch(prefs = {}, system = false) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "forumdark-ff-"));
    const all = {
      "browser.shell.checkDefaultBrowser": false,
      "datareporting.policy.dataSubmissionEnabled": false,
      "toolkit.telemetry.reportingpolicy.firstRun": false,
      "browser.aboutwelcome.enabled": false,
      "app.update.disabledForTesting": true,
      "extensions.autoDisableScopes": 0,
      ...prefs
    };
    fs.writeFileSync(path.join(profile, "user.js"),
      Object.entries(all).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join("\n") + "\n");
    const port = await freePort();
    const proc = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, "--remote-debugging-port", String(port)],
      { stdio: ["ignore", "ignore", "pipe"], env: system ? { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" } : process.env });
    const ff = new Firefox(proc, profile);
    for (let i = 0; i < 100; i++) {
      try {
        await ff.connect(port);
        return ff;
      } catch (e) {
        await sleep(200);
      }
    }
    ff.close();
    throw new Error("Firefox did not start");
  }

  constructor(proc, profile) {
    this.proc = proc;
    this.profile = profile;
    this.next = 1;
    this.pending = new Map();
  }

  connect(port) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/session`);
      ws.onopen = () => { this.ws = ws; resolve(); };
      ws.onerror = () => reject(new Error("no connection"));
      ws.onmessage = ev => {
        const msg = JSON.parse(ev.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: ok, reject: fail } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.type === "error") fail(new Error(msg.error + ": " + msg.message));
          else ok(msg.result);
        }
      };
    });
  }

  // timeout (ms): give up on a command that does not return, e.g. a script
  // whose document was replaced while it ran.
  send(method, params = {}, timeout = 0) {
    const id = this.next++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      let timer = null;
      if (timeout) {
        timer = setTimeout(() => {
          this.pending.delete(id);
          reject(new Error("timeout: " + method));
        }, timeout);
      }
      this.pending.set(id, {
        resolve: v => { clearTimeout(timer); resolve(v); },
        reject: e => { clearTimeout(timer); reject(e); }
      });
    });
  }

  async start() {
    await this.send("session.new", { capabilities: { alwaysMatch: { acceptInsecureCerts: true } } });
    // The first tab may show a privileged page; work in a fresh one.
    const tab = await this.send("browsingContext.create", { type: "tab" });
    this.context = tab.context;
  }

  async newTab() {
    const tab = await this.send("browsingContext.create", { type: "tab" });
    this.context = tab.context;
    return tab.context;
  }

  // Opens an extension page (moz-extension://) in a new tab through the
  // browser window, since WebDriver may not navigate there itself.
  async openExtensionPage(url) {
    const chrome = await this.send("browsingContext.getTree", { "moz:scope": "chrome" });
    const before = new Set((await this.send("browsingContext.getTree", {})).contexts.map(c => c.context));
    await this.send("script.evaluate", {
      expression: `gBrowser.selectedTab = gBrowser.addTab(${JSON.stringify(url)}, { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() }); true`,
      target: { context: chrome.contexts[0].context },
      awaitPromise: false
    });
    for (let i = 0; i < 50; i++) {
      const tree = await this.send("browsingContext.getTree", {});
      const fresh = tree.contexts.find(c => !before.has(c.context));
      if (fresh) {
        this.context = fresh.context;
        return fresh.context;
      }
      await sleep(100);
    }
    throw new Error("extension page did not open");
  }

  async installExtension(dir) {
    const res = await this.send("webExtension.install", { extensionData: { type: "path", path: dir } });
    return res.extension;
  }

  async viewport(width, height) {
    await this.send("browsingContext.setViewport", { context: this.context, viewport: { width, height } });
  }

  // Starts the navigation and polls until the new document is parsed. The
  // navigate command itself is not awaited: on pages that navigate again on
  // their own (consent managers) or never finish loading every ad, it may
  // not return.
  async go(url) {
    // Mark the current document, so the new one (after redirects) is told apart.
    await this.send("script.evaluate", { expression: "window.__oldDocument = true", target: { context: this.context }, awaitPromise: false }, 3000).catch(() => {});
    this.send("browsingContext.navigate", { context: this.context, url, wait: "none" }).catch(() => {});
    for (let i = 0; i < 150; i++) {
      await sleep(200);
      try {
        const res = await this.send("script.evaluate", {
          expression: "(window.__oldDocument ? 'old' : 'new') + '|' + document.readyState",
          target: { context: this.context },
          awaitPromise: false
        }, 3000);
        const [doc, state] = String(res.result && res.result.value).split("|");
        if (doc === "new" && state !== "loading") return;
      } catch (e) {
        // Document is being replaced; try again.
      }
    }
    throw new Error("navigation timeout: " + url);
  }

  // Evaluates an expression whose value is JSON-serialisable. Tried again
  // if the page replaced its document while the script ran.
  async eval(expression, tries = 3) {
    for (let i = 1; ; i++) {
      try {
        const res = await this.send("script.evaluate", {
          expression: `(async () => JSON.stringify(await (${expression})))()`,
          target: { context: this.context },
          awaitPromise: true
        }, 20000);
        if (res.type === "exception") throw new Error(res.exceptionDetails.text);
        return res.result.value === undefined ? undefined : JSON.parse(res.result.value);
      } catch (e) {
        if (i >= tries || !/^timeout|DiscardedBrowsingContext|no such frame/i.test(e.message)) throw e;
        await sleep(1000);
      }
    }
  }

  // clip: optional { x, y, width, height } in CSS pixels of the viewport.
  async screenshot(file, clip) {
    const params = { context: this.context };
    if (clip) params.clip = { type: "box", ...clip };
    const res = await this.send("browsingContext.captureScreenshot", params);
    fs.writeFileSync(file, Buffer.from(res.data, "base64"));
  }

  close() {
    try { this.ws && this.ws.close(); } catch (e) { /* closing anyway */ }
    this.proc.kill("SIGTERM");
    setTimeout(() => fs.rmSync(this.profile, { recursive: true, force: true }), 1500);
  }
}

export { sleep };
