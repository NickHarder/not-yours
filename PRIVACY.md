# Privacy Policy — Not Yours

**Last updated:** December 2026

**Nothing leaves your browser.** Not Yours runs entirely locally in Chrome to label Buy buttons on digital stores that sell a revocable license rather than a DRM-free copy.

## Data Collection, Analytics, and Accounts

- **No accounts:** Not Yours does not require or support user accounts.
- **No analytics or telemetry:** Not Yours collects zero usage analytics, crash reports, or tracking metrics.
- **No network requests or data sharing:** Not Yours makes zero network requests, operates no remote server, and never transmits, shares, or sells your personal data, browsing history, or purchases to the developer or any third party.

## What Not Yours Reads

- **Supported digital storefronts only:** Not Yours runs content scripts solely on specific product and store URLs on `www.amazon.com`, `www.primevideo.com`, `www.audible.com`, `play.google.com/store/*`, `athome.fandango.com`, `store.steampowered.com`, `store.playstation.com`, and `www.xbox.com/*/games*`.
- On those pages, it reads the item title, format/description, and Buy or Rent buttons (including displayed prices) strictly in-browser to render its license label and optional rental ratio.
- It reads nothing you type and retains nothing from the pages you visit. When you open the toolbar popup, the popup asks the active tab which store item is shown; that response stays strictly inside the extension.
- Optional DRM-free alternative links (such as GOG, Bookshop.org, or Libro.fm) open a search in your browser only if you explicitly click them.

## Local Storage (`chrome.storage`)

Not Yours uses `chrome.storage.local` strictly in your browser (never synced off-device) to save only your preferences:

- Master on/off switch
- Per-store enable/disable switches
- Display toggles for DRM-free copy links and rental-count comparisons

Nothing about the pages you visit or items you purchase is ever stored.

## Deleting Your Data

Uninstalling Not Yours from Chrome permanently deletes all locally stored settings.

## Contact

If you have privacy questions or want to report an issue, email **me@nickharder.dev** or open an issue at <https://github.com/NickHarder/not-yours/issues>.
