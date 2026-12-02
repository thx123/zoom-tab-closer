const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPage, flush } = require("./harness");

test("closes the tab after the countdown once the app takes focus", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  assert.equal(page.toastText(), "Zoom opened. Closing this tab in 5 seconds");
  await page.tick(4000);
  assert.equal(page.toastText(), "Zoom opened. Closing this tab in 1 second");
  assert.equal(page.closed(), false);
  await page.tick(1000);
  assert.equal(JSON.stringify(page.sent), JSON.stringify([{ type: "closeTab" }]));
});

test("Cancel keeps the tab open", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  page.toast().querySelector("button").click();
  assert.equal(page.toast(), null);
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("doesn't close if the app never launched (no focus change)", async () => {
  const page = await loadPage();
  page.launch();
  await page.tick(30000);
  assert.equal(page.toast(), null);
  assert.equal(page.closed(), false);
});

test("a focus change long after a failed launch doesn't close the tab", async () => {
  const page = await loadPage();
  page.launch();
  await page.tick(3000);
  await page.blur(); // e.g. the user switching windows later
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("doesn't close without a launch, even if the page loses focus", async () => {
  const page = await loadPage();
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("ignores navigations that aren't a Zoom app launch", async () => {
  const page = await loadPage();
  page.launch("https://otter-ai.zoom.us/wc/join/123456789");
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("typing on the page keeps the tab open", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  page.window.document.body.dispatchEvent(new page.window.KeyboardEvent("keydown", { key: "a", bubbles: true }));
  assert.equal(page.toast(), null);
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("clicking Join from your browser keeps the tab open", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  await page.focus();
  const link = page.window.document.getElementById("browser-join");
  link.dispatchEvent(new page.window.Event("pointerdown", { bubbles: true }));
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("typing before the app takes focus also keeps the tab open", async () => {
  const page = await loadPage();
  page.launch();
  page.window.document.body.dispatchEvent(new page.window.KeyboardEvent("keydown", { key: "a", bubbles: true }));
  await page.blur();
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("coming back to the page (e.g. dismissing Chrome's prompt) stops the countdown", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  await page.tick(2000);
  await page.focus();
  assert.equal(page.toast(), null);
  await page.tick(30000);
  assert.equal(page.closed(), false);
});

test("clicking Open in Chrome's prompt still closes the tab", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur(); // Chrome's "Open zoom.us?" prompt
  await page.tick(1000);
  await page.focus(); // the prompt closes
  await page.blur(); // the app opens
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("relaunching after Cancel arms it again", async () => {
  const page = await loadPage();
  page.launch();
  await page.blur();
  page.toast().querySelector("button").click();
  await page.focus();
  page.launch(); // the user clicks "Launch Meeting"
  await page.blur();
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("uses the configured delay", async () => {
  const page = await loadPage({ settings: { delaySeconds: 2 } });
  page.launch();
  await page.blur();
  assert.equal(page.toastText(), "Zoom opened. Closing this tab in 2 seconds");
  await page.tick(1000);
  assert.equal(page.closed(), false);
  await page.tick(1000);
  assert.equal(page.closed(), true);
});

test("a delay of 0 closes as soon as the app takes focus", async () => {
  const page = await loadPage({ settings: { delaySeconds: 0 } });
  page.launch();
  await page.blur();
  assert.equal(page.toast(), null);
  assert.equal(page.closed(), true);
});

test("Calendar-only mode closes tabs opened from Google Calendar", async () => {
  const page = await loadPage({ settings: { onlyFromCalendar: true } });
  page.launch();
  await page.blur();
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("Calendar-only mode leaves other tabs alone", async () => {
  for (const referrer of ["https://app.slack.com/", ""]) {
    const page = await loadPage({ referrer, settings: { onlyFromCalendar: true } });
    page.launch();
    await page.blur();
    assert.equal(page.toast(), null, `referrer ${referrer || "(none)"}`);
    await page.tick(30000);
    assert.equal(page.closed(), false, `referrer ${referrer || "(none)"}`);
  }
});

test("by default, tabs opened from anywhere are closed", async () => {
  const page = await loadPage({ referrer: "" });
  page.launch();
  await page.blur();
  await page.tick(5000);
  assert.equal(page.closed(), true);
});

test("#success counts as a launch only if focus already left", async () => {
  const unfocused = await loadPage();
  await unfocused.blur();
  unfocused.window.location.hash = "success";
  unfocused.window.dispatchEvent(new unfocused.window.HashChangeEvent("hashchange"));
  await flush();
  await unfocused.tick(5000);
  assert.equal(unfocused.closed(), true);

  const focused = await loadPage();
  focused.window.location.hash = "success";
  focused.window.dispatchEvent(new focused.window.HashChangeEvent("hashchange"));
  await flush();
  await focused.tick(30000);
  assert.equal(focused.closed(), false);
});
