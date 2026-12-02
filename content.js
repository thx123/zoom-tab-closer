(() => {
  "use strict";

  // Keep in sync with options.js.
  const DEFAULTS = { delaySeconds: 5, onlyFromCalendar: false };
  // Zoom launches its desktop app with zoommtg:// (zoomus:// on Mac).
  const LAUNCH_URL = /^(zoommtg|zoomus):/i;
  // How long after a launch to wait for the app (or Chrome's "Open
  // zoom.us?" prompt) to take focus from the page. Zoom's own page waits 2s.
  const HANDOFF_MS = 3000;
  const CALENDAR_HOST = "calendar.google.com";

  const settings = { ...DEFAULTS };
  const settingsLoaded = new Promise((resolve) =>
    chrome.storage.sync.get(DEFAULTS, (data) => {
      Object.assign(settings, data);
      resolve();
    })
  );
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    for (const key in DEFAULTS) if (changes[key]) settings[key] = changes[key].newValue;
  });

  // idle -> waiting (launch seen) -> counting (focus left) -> closing.
  // Any user input, Cancel, or the app never taking focus returns to idle;
  // a later launch (e.g. clicking "Launch Meeting") arms it again.
  let state = "idle";
  let handoffTimer = null;
  let tickTimer = null;
  let remaining = 0;
  let toast = null;

  function fromCalendar() {
    try {
      return new URL(document.referrer).hostname === CALENDAR_HOST;
    } catch {
      return false;
    }
  }

  function clearTimers() {
    clearTimeout(handoffTimer);
    clearInterval(tickTimer);
    handoffTimer = tickTimer = null;
  }

  function reset() {
    clearTimers();
    removeToast();
    state = "idle";
  }

  // Zoom tried to open its app. Wait for the page to lose focus, which is
  // the only sign a page gets that the app (or Chrome's prompt) opened.
  function onLaunch() {
    if (state === "closing") return;
    clearTimers();
    removeToast();
    state = "waiting";
    handoffTimer = setTimeout(reset, HANDOFF_MS);
  }

  function onFocusLost() {
    if (state === "waiting") startCountdown();
  }

  // Back on the page while counting down: the user dismissed Chrome's
  // prompt, or came back to the tab. Stop, and close only if focus leaves
  // again soon (clicking "Open" in the prompt hands focus to the app).
  function onFocusBack() {
    if (state !== "counting") return;
    clearTimers();
    removeToast();
    state = "waiting";
    handoffTimer = setTimeout(reset, HANDOFF_MS);
  }

  async function startCountdown() {
    clearTimers();
    state = "counting";
    await settingsLoaded;
    if (state !== "counting") return;
    if (settings.onlyFromCalendar && !fromCalendar()) return reset();
    remaining = Math.max(0, Math.round(Number(settings.delaySeconds) || 0));
    if (remaining === 0) return closeTab();
    showToast();
    tickTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) closeTab();
      else updateToast();
    }, 1000);
  }

  function closeTab() {
    clearTimers();
    state = "closing";
    // A content script can't window.close() a tab it didn't open.
    chrome.runtime.sendMessage({ type: "closeTab" });
  }

  function cancel() {
    if (state === "waiting" || state === "counting") reset();
  }

  // --- Toast ---

  function showToast() {
    removeToast();
    const host = document.createElement("zoom-tab-closer-toast");
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        .toast {
          position: fixed; z-index: 2147483647; top: 16px; left: 50%;
          transform: translateX(-50%);
          display: flex; align-items: center; gap: 12px;
          padding: 10px 12px 10px 16px; border-radius: 8px;
          background: #1f2328; color: #fff;
          font: 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
        }
        button {
          font: inherit; color: #fff; background: #0b5cff; border: 0;
          border-radius: 6px; padding: 4px 12px; cursor: pointer;
        }
        button:hover { background: #0a4fdb; }
      </style>
      <div class="toast" role="status">
        <span class="message"></span>
        <button type="button">Cancel</button>
      </div>`;
    root.querySelector("button").addEventListener("click", cancel);
    toast = { host, message: root.querySelector(".message") };
    updateToast();
    document.documentElement.appendChild(host);
  }

  function updateToast() {
    if (!toast) return;
    const unit = remaining === 1 ? "second" : "seconds";
    toast.message.textContent = `Zoom opened. Closing this tab in ${remaining} ${unit}`;
  }

  function removeToast() {
    if (toast) toast.host.remove();
    toast = null;
  }

  // --- Listeners ---

  if (window.navigation) {
    window.navigation.addEventListener("navigate", (e) => {
      if (LAUNCH_URL.test(e.destination.url)) onLaunch();
    });
  }
  // Fallback for launches the Navigation API doesn't report (e.g. from a
  // hidden iframe): Zoom marks the page #success after trying. By then its
  // own focus check has run, so only count it if focus has already left.
  window.addEventListener("hashchange", () => {
    if (location.hash !== "#success" || state !== "idle") return;
    onLaunch();
    if (!document.hasFocus()) startCountdown();
  });

  window.addEventListener("blur", onFocusLost);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") onFocusLost();
  });
  window.addEventListener("focus", onFocusBack);

  // Typing or clicking on the page (e.g. "Join from your browser") keeps
  // the tab. Clicks inside the toast are handled by its button.
  const isToast = (e) => toast && e.target === toast.host;
  window.addEventListener("keydown", (e) => { if (!isToast(e)) cancel(); }, true);
  window.addEventListener("pointerdown", (e) => { if (!isToast(e)) cancel(); }, true);
})();
