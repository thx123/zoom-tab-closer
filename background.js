// Closes the tab a Zoom launch page asks to close. Content scripts can't
// window.close() a tab they didn't open, but the extension can remove it
// without the "tabs" permission.
const ZOOM_HOST = /(^|\.)zoom\.us$/;

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "closeTab" || !sender.tab) return;
  // Only tabs still on a Zoom page, in case something else sends this.
  let host;
  try {
    host = new URL(sender.url).hostname;
  } catch {
    return;
  }
  if (!ZOOM_HOST.test(host)) return;
  chrome.tabs.remove(sender.tab.id);
});

// v1.0.0 had a "only tabs opened from Google Calendar" option. Calendar
// sends no referrer, so it never worked; every launch tab is closed now.
chrome.runtime.onInstalled.addListener(() => chrome.storage.sync.remove("onlyFromCalendar"));
