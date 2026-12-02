# Zoom Tab Closer

A Chromium extension that closes the browser tab Zoom leaves behind when you join a meeting, for example from Google Calendar's **Join with Zoom**. Once the Zoom app opens, the tab shows a short countdown and then closes. It needs no Zoom account access, no tokens and no network requests.

## How it works

1. You open a Zoom meeting link (`zoom.us/j/…`, `/s/…`, `/my/…` or `/w/…`, on `zoom.us` or a company subdomain like `otter-ai.zoom.us`).
2. Zoom's page asks Chrome to open the Zoom app (a `zoommtg://` or, on Mac, `zoomus://` link).
3. When the app, or Chrome's **Open zoom.us?** prompt, takes focus from the page, a toast appears: *Zoom opened. Closing this tab in 5 seconds*, with a **Cancel** button.
4. When the countdown ends, the tab closes.

The tab stays open if:

- you press **Cancel**,
- you click anywhere on the page (such as **Join from your browser** or **Launch Meeting**) or start typing,
- the app never opens, e.g. Zoom isn't installed or you dismissed Chrome's prompt (the page doesn't lose focus within 3 seconds of the launch, or gets it back),
- you come back to the page during the countdown,
- you've chosen **Only tabs opened from Google Calendar** and the link came from somewhere else.

If you cancel and then click **Launch Meeting**, the new launch starts a new countdown.

**Tip:** the first time, Chrome asks whether to open zoom.us. Tick **Always allow zoom.us to open links of this type**. Otherwise, if you take longer than the countdown to click **Open**, the tab closes along with the prompt. Coming back to the page with the prompt still up is fine: the countdown stops, and starts again when you click **Open**.

## Install

1. Clone this repo
2. Open `chrome://extensions` in Chrome/Edge/Brave and enable **Developer mode**
3. Click **Load unpacked** and select the folder

To update, pull and click the reload icon on the extension.

## Options

Right-click the extension icon → **Options**:

- **Close after (seconds)**: the countdown, 0 to 60. Default 5. 0 closes the tab as soon as the app opens, with no countdown.
- **Which tabs to close**: **Any Zoom meeting tab that opened the app** (default), or **Only tabs opened from Google Calendar**. The second checks the page's referrer is `calendar.google.com`; links from Slack, email or elsewhere are left alone, as are links opened in a way that sends no referrer.

Settings sync across your Chrome profiles.

## Permissions

- **Host access to `*.zoom.us`**, only on meeting launch pages (`/j/`, `/s/`, `/my/`, `/w/`): runs the content script that watches for the app launch and shows the countdown. The web client (`/wc/`) and the rest of zoom.us are untouched.
- **storage**: saves the two options.

There's no `tabs` permission: the background service worker closes only the tab whose content script asks, using `chrome.tabs.remove` on the sender's tab, which needs no permission. It ignores requests from pages that aren't on zoom.us. A page script can't do this itself, since `window.close()` only works on tabs the script opened.

## Development

Tests use Node's test runner and jsdom:

```bash
npm install
```

```bash
npm test
```

They cover the countdown, Cancel, typing and clicking on the page, the app never launching, Chrome's prompt, the Calendar-only option and the background worker. Clicking through a real meeting launch still needs a manual check in Chrome.

### How the launch is detected

Zoom's launch page sets `location.href` to the app's URL scheme. Chrome reports that as a `navigate` event on the [Navigation API](https://developer.mozilla.org/docs/Web/API/Navigation_API), which content scripts can listen to. A page can't tell directly whether the app opened, so, like Zoom's own page, the extension treats the page losing focus within a few seconds as the sign it did. As a fallback, Zoom marks the page `#success` after a launch attempt; that counts only if focus has already left.
