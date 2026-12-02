"use strict";

// Keep in sync with content.js.
const DEFAULTS = { delaySeconds: 5, onlyFromCalendar: false };
const MAX_DELAY = 60;

const delayInput = document.getElementById("delay-input");
const delayError = document.getElementById("delay-error");
const statusEl = document.getElementById("status");

function show(settings) {
  delayInput.value = settings.delaySeconds;
  const scope = settings.onlyFromCalendar ? "calendar" : "all";
  document.querySelector(`input[name="scope"][value="${scope}"]`).checked = true;
}

function showSaved() {
  statusEl.classList.add("saved");
  setTimeout(() => statusEl.classList.remove("saved"), 2000);
}

function readDelay() {
  const value = Number(delayInput.value);
  if (delayInput.value.trim() === "" || !Number.isInteger(value) || value < 0 || value > MAX_DELAY) {
    delayError.textContent = `Enter a whole number from 0 to ${MAX_DELAY}.`;
    return null;
  }
  delayError.textContent = "";
  return value;
}

function save(settings) {
  chrome.storage.sync.set(settings, () => {
    show(settings);
    showSaved();
  });
}

document.getElementById("save-btn").addEventListener("click", () => {
  const delaySeconds = readDelay();
  if (delaySeconds === null) return;
  const onlyFromCalendar = document.querySelector('input[name="scope"]:checked').value === "calendar";
  save({ delaySeconds, onlyFromCalendar });
});

document.getElementById("reset-btn").addEventListener("click", () => {
  delayError.textContent = "";
  save({ ...DEFAULTS });
});

chrome.storage.sync.get(DEFAULTS, show);
