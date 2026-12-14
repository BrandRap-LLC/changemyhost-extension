// Minimal Chrome DevTools Protocol client over --remote-debugging-pipe. No dependencies.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

/** Finds a Chromium that still accepts unpacked extensions (branded Chrome no longer does). */
export function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const caches = [
    join(homedir(), "Library/Caches/ms-playwright"),
    join(homedir(), ".cache/ms-playwright"),
  ];
  const suffixes = [
    "chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
    "chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing",
    "chrome-mac/Chromium.app/Contents/MacOS/Chromium",
    "chrome-linux64/chrome",
    "chrome-linux/chrome",
  ];
  for (const cache of caches.filter(existsSync)) {
    const builds = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
    for (const build of builds) {
      for (const suffix of suffixes) {
        const path = join(cache, build, suffix);
        if (existsSync(path)) return path;
      }
    }
  }
  return null;
}

export class Browser {
  #id = 0;
  #pending = new Map();
  #listeners = new Set();
  #buffer = "";

  static async launch({ executable = findChromium(), args = [] } = {}) {
    if (!executable) throw new Error("No Chromium found. Set CHROMIUM_PATH.");
    const browser = new Browser();
    browser.profile = mkdtempSync(join(tmpdir(), "cmh-e2e-"));
    browser.proc = spawn(
      executable,
      [
        "--headless=new",
        "--remote-debugging-pipe",
        "--enable-unsafe-extension-debugging",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--disable-component-update",
        "--window-size=1280,900",
        `--user-data-dir=${browser.profile}`,
        ...args,
        "about:blank",
      ],
      { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
    );
    browser.proc.stdio[4].setEncoding("utf8");
    browser.proc.stdio[4].on("data", (chunk) => browser.#onData(chunk));
    browser.proc.on("exit", () => {
      for (const { reject } of browser.#pending.values()) reject(new Error("Browser exited"));
      browser.#pending.clear();
    });
    await browser.send("Browser.getVersion");
    return browser;
  }

  #onData(chunk) {
    this.#buffer += chunk;
    let end;
    while ((end = this.#buffer.indexOf("\0")) !== -1) {
      const msg = JSON.parse(this.#buffer.slice(0, end));
      this.#buffer = this.#buffer.slice(end + 1);
      if (msg.id) {
        const entry = this.#pending.get(msg.id);
        this.#pending.delete(msg.id);
        if (msg.error) entry?.reject(new Error(`${entry.method}: ${msg.error.message}`));
        else entry?.resolve(msg.result);
      } else {
        for (const fn of this.#listeners) fn(msg);
      }
    }
  }

  send(method, params = {}, sessionId = undefined) {
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      // A closed page or a blocked dialog can leave a command unanswered for good.
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new Error(`${method}: no answer after 30 s`));
      }, 30_000);
      const settle = (fn) => (value) => {
        clearTimeout(timer);
        fn(value);
      };
      this.#pending.set(id, { resolve: settle(resolve), reject: settle(reject), method });
      this.proc.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });
  }

  on(fn) {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  async targets() {
    return (await this.send("Target.getTargets", { filter: [{}] })).targetInfos;
  }

  async attach(targetId) {
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    return new Page(this, targetId, sessionId);
  }

  async newPage(url) {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank" });
    const page = await this.attach(targetId);
    await page.goto(url);
    return page;
  }

  async close() {
    await this.send("Browser.close").catch(() => {});
    if (this.proc.exitCode === null) {
      await Promise.race([
        new Promise((r) => this.proc.once("exit", r)),
        new Promise((r) => setTimeout(r, 3000)),
      ]);
    }
    if (this.proc.exitCode === null) this.proc.kill("SIGKILL");
    rmSync(this.profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

export class Page {
  errors = [];
  constructor(browser, targetId, sessionId) {
    Object.assign(this, { browser, targetId, sessionId });
    browser.on((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === "Runtime.exceptionThrown") {
        const d = msg.params.exceptionDetails;
        this.errors.push(d.exception?.description || d.text);
      }
    });
  }

  send(method, params) {
    return this.browser.send(method, params, this.sessionId);
  }

  async goto(url) {
    await this.send("Page.enable");
    const loaded = new Promise((resolve) => {
      const off = this.browser.on((msg) => {
        if (msg.sessionId === this.sessionId && msg.method === "Page.loadEventFired") {
          off();
          resolve();
        }
      });
    });
    await this.send("Page.navigate", { url });
    await loaded;
  }

  async eval(expression, { userGesture = false } = {}) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    }
    return res.result.value;
  }

  async waitFor(expression, timeout = 8000) {
    const start = Date.now();
    for (;;) {
      const value = await this.eval(expression).catch(() => false);
      if (value) return value;
      if (Date.now() - start > timeout) throw new Error(`Timed out waiting for: ${expression}`);
      await new Promise((r) => setTimeout(r, 50));
    }
  }
}
