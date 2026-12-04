// Minimal Chrome DevTools Protocol client (no extra packages), the Chromium
// counterpart of bidi.mjs. Talks to a Chromium started with
// --remote-debugging-port, here through an SSH tunnel to the test machine.

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Chromium {
  static async connect(port) {
    for (let i = 0; i < 100; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/version`);
        const { webSocketDebuggerUrl } = await res.json();
        const c = new Chromium(port);
        await c.open(webSocketDebuggerUrl.replace(/^ws:\/\/[^/]+/, `ws://127.0.0.1:${port}`));
        return c;
      } catch (e) {
        await sleep(300);
      }
    }
    throw new Error("Chromium did not answer");
  }

  constructor(port) {
    this.port = port;
    this.next = 1;
    this.pending = new Map();
    this.session = null;
  }

  open(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.onopen = () => { this.ws = ws; resolve(); };
      ws.onerror = () => reject(new Error("no connection"));
      ws.onmessage = ev => {
        const msg = JSON.parse(ev.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: ok, reject: fail, timer } = this.pending.get(msg.id);
          clearTimeout(timer);
          this.pending.delete(msg.id);
          if (msg.error) fail(new Error(msg.error.message));
          else ok(msg.result);
        }
      };
    });
  }

  send(method, params = {}, session = this.session, timeout = 30000) {
    const id = this.next++;
    const msg = { id, method, params };
    if (session) msg.sessionId = session;
    this.ws.send(JSON.stringify(msg));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("timeout: " + method));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
    });
  }

  // Opens a new tab and attaches to it.
  async newTab(url = "about:blank") {
    const { targetId } = await this.send("Target.createTarget", { url }, null);
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true }, null);
    this.session = sessionId;
    this.target = targetId;
    await this.send("Page.enable");
    await this.send("Runtime.enable");
    return targetId;
  }

  async colorScheme(value) {
    await this.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] });
  }

  async viewport(width, height) {
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }

  // Navigates and waits until the new document is parsed.
  async go(url) {
    await this.eval("window.__oldDocument = true").catch(() => {});
    await this.send("Page.navigate", { url });
    for (let i = 0; i < 150; i++) {
      await sleep(200);
      const state = await this.eval("(window.__oldDocument ? 'old' : 'new') + '|' + document.readyState").catch(() => "");
      const [doc, ready] = String(state).split("|");
      if (doc === "new" && ready !== "loading") return;
    }
    throw new Error("navigation timeout: " + url);
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression: `(async () => JSON.stringify(await (${expression})))()`,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception ? res.exceptionDetails.exception.description : res.exceptionDetails.text);
    return res.result.value === undefined ? undefined : JSON.parse(res.result.value);
  }

  async screenshot(file, fs) {
    const res = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(file, Buffer.from(res.data, "base64"));
  }

  close() {
    try { this.ws && this.ws.close(); } catch (e) { /* closing anyway */ }
  }
}

export { sleep };
