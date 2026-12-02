const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadBackground() {
  const removed = [];
  let listener;
  const chrome = {
    runtime: {
      onMessage: { addListener: (fn) => (listener = fn) },
      onInstalled: { addListener() {} },
    },
    tabs: { remove: (id) => removed.push(id) },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8"), { chrome, URL });
  return { removed, send: (message, sender) => listener(message, sender) };
}

test("closes the sending Zoom tab", () => {
  const bg = loadBackground();
  bg.send({ type: "closeTab" }, { tab: { id: 7 }, url: "https://otter-ai.zoom.us/j/123" });
  bg.send({ type: "closeTab" }, { tab: { id: 8 }, url: "https://zoom.us/my/someone" });
  assert.deepEqual(bg.removed, [7, 8]);
});

test("ignores other senders and messages", () => {
  const bg = loadBackground();
  bg.send({ type: "closeTab" }, { tab: { id: 1 }, url: "https://example.com/" });
  bg.send({ type: "closeTab" }, { tab: { id: 2 }, url: "https://zoom.us.example.com/j/1" });
  bg.send({ type: "closeTab" }, { url: "https://zoom.us/j/1" }); // not from a tab
  bg.send({ type: "other" }, { tab: { id: 3 }, url: "https://zoom.us/j/1" });
  assert.deepEqual(bg.removed, []);
});
