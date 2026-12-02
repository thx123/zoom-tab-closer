// Loads content.js into a jsdom page with fake Chrome APIs, a fake clock,
// and a stand-in for the Navigation API (which jsdom lacks).
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const CONTENT_JS = fs.readFileSync(path.join(__dirname, "..", "content.js"), "utf8");

const flush = () => new Promise((resolve) => setImmediate(resolve));

async function loadPage({
  url = "https://otter-ai.zoom.us/j/123456789?pwd=abc",
  referrer = "https://calendar.google.com/",
  settings = {},
} = {}) {
  const dom = new JSDOM(
    `<!doctype html><html><body>
      <button id="launch">Launch Meeting</button>
      <a id="browser-join" href="/wc/join/123456789">Join from your browser</a>
    </body></html>`,
    { url, ...(referrer && { referrer }), runScripts: "outside-only" }
  );
  const w = dom.window;

  // Fake clock: timers only run when the test calls tick().
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const addTimer = (fn, ms = 0, repeat = false) => {
    const id = nextId++;
    timers.set(id, { fn, at: now + ms, ms, repeat });
    return id;
  };
  w.setTimeout = (fn, ms) => addTimer(fn, ms);
  w.setInterval = (fn, ms) => addTimer(fn, ms, true);
  w.clearTimeout = w.clearInterval = (id) => timers.delete(id);

  async function tick(ms) {
    const end = now + ms;
    for (;;) {
      let due = null;
      for (const [id, t] of timers) if (t.at <= end && (!due || t.at < due.t.at)) due = { id, t };
      if (!due) break;
      now = due.t.at;
      if (due.t.repeat) due.t.at += due.t.ms;
      else timers.delete(due.id);
      due.t.fn();
      await flush();
    }
    now = end;
    await flush();
  }

  // Focus: the page starts focused, as a tab opened from Calendar is.
  let focused = true;
  w.document.hasFocus = () => focused;

  const sent = [];
  w.chrome = {
    storage: {
      sync: { get: (defaults, cb) => queueMicrotask(() => cb({ ...defaults, ...settings })) },
      onChanged: { addListener() {} },
    },
    runtime: { sendMessage: (msg) => sent.push(msg) },
  };

  w.navigation = new w.EventTarget();

  w.eval(CONTENT_JS);
  await flush();

  const page = {
    window: w,
    sent,
    tick,
    closed: () => sent.some((m) => m.type === "closeTab"),
    // Zoom's page navigating to its app's URL scheme.
    launch(launchUrl = "zoomus://otter-ai.zoom.us/join?action=join&confno=123456789") {
      const e = new w.Event("navigate", { cancelable: true });
      e.destination = { url: launchUrl };
      w.navigation.dispatchEvent(e);
    },
    // The Zoom app (or Chrome's "Open zoom.us?" prompt) taking focus.
    async blur() {
      focused = false;
      w.dispatchEvent(new w.Event("blur"));
      await flush();
    },
    async focus() {
      focused = true;
      w.dispatchEvent(new w.Event("focus"));
      await flush();
    },
    toast() {
      const host = w.document.querySelector("zoom-tab-closer-toast");
      return host && host.shadowRoot;
    },
    toastText() {
      const root = page.toast();
      return root ? root.querySelector(".message").textContent : null;
    },
  };
  return page;
}

module.exports = { loadPage, flush };
