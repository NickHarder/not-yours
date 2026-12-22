# Not Yours

A Chrome extension that puts one plain line under the Buy button of a digital store: **License,
not a copy. The store can take this from your library.** Nothing leaves your browser.

Part of the same family as No Sale, Plainlink, Plot Armor, Stand-In, Same Size and Pen Name: one
quiet change to the page, made on your device.

## What it does

- On Kindle, Audible, Prime Video, Google Play, Fandango at Home, Steam, PlayStation
  Store and Xbox, one line right after the purchase area of a paid digital item.
- **Why?** at the end of the line opens two sentences in place: what the license means, and a real
  case of a store taking things back.
- Where a DRM-free copy may exist, a link to a search for it: GOG for games, Bookshop.org for
  books (its results say which are DRM-free), Libro.fm for audiobooks. On PlayStation and Xbox it says "PC copy", since GOG sells for computers.
  Films get none, since there is no common DRM-free film store.
- Where a film is also for rent, how many rentals the purchase costs: "Buying costs about 4
  rentals."
- Quiet where you get a file to keep: free games, print books, MP3s. An ebook the store marks as
  sold without DRM gets a softer line instead.
- The toolbar popup: one switch, what happened on the open page with that store's switch, a switch
  per store, and the link and the rental count each on or
  off.

The plan it carries out is the project's "Plan: Not Yours" doc.

## Build and try it

```bash
npm ci
npm run build       # dist/: load it at chrome://extensions with Developer mode, "Load unpacked"
npm run typecheck && npm run lint && npm test
npm run e2e         # build, then the extension in Chromium on made-up store pages
npm run package     # not-yours-<version>.zip for the Chrome Web Store
node tools/make-icons.ts   # redraw the PNG icons from src/icons/*.svg
node tools/make-store-images.ts    # after a build: the store screenshots and tiles
node tools/make-promo-videos.ts    # after a build: the trailer, the 15-second cut and the upright short
```

## Layout

| Path | What it is |
|---|---|
| `src/stores.ts` | The store rules: the addresses, the test for a paid digital item, the Buy and Rent buttons found by their words, where the line goes. |
| `src/label-view.ts` | What the line shows for a page: its sentences, the rental count and the copy-you-keep links. |
| `src/line-words.ts` | The line's words in each language. |
| `src/money.ts` | Prices on buttons, and rentals per purchase. |
| `src/settings.ts`, `src/store-ids.ts` | The switches, and the stores' names. |
| `src/page-status.ts` | What the popup asks the open tab. |
| `src/content-script.ts` | Reads the page, draws the line in its own shadow root, and redraws when the page or the settings change. |
| `src/popup.*`, `src/welcome.html`, `src/privacy.html` | The family's popup, welcome page and privacy page. |
| `tests/pages/` | Made-up store pages in each store's markup, for the unit and end-to-end tests. |
| `docs/store/listing.md` | The Chrome Web Store listing, permission justifications and privacy answers. |
| `store/`, `tools/make-store-images.ts`, `tools/make-promo-videos.ts` | The store images and videos, from the built extension on the made-up pages, in the family's shared frames (`tools/store-frames.ts`, `tools/promo-stage.ts`, `tools/promo-music.ts`) with the pinned Inter (OFL). |

## Look

The family's brand guide: cream `#f5f1e8` and ink `#1f2430`, Not Yours's slate `#4a5568` and pale
slate `#c3ccd9` on dark grounds. The icon is the 96 px slate tile with a white price tag whose hole
is a keyhole. The line carries its own cream ground, so it reads the same on a white store page and
on Steam's or PlayStation's dark one.

## Limits

- Steam and PlayStation Store are read in any language. Google Play, Prime Video and Xbox are read
  in the languages whose Buy words are in `src/stores.ts`, Amazon in English and Spanish, Audible
  and Fandango in English.
- The line speaks the page's language in English, German, Spanish, French, Italian, Japanese and
  Portuguese, and English everywhere else. The popup and the welcome page are in English.
- Amazon and Audible are read on their .com stores only.
- When a store changes its page so far that no Buy button is found, no line is drawn.

## Not built yet

- A bundled, reviewed list of titles that exist on GOG and DRM-free ebook stores, so the link
  appears only where a copy exists.
- Nintendo eShop, Epic Games Store, Kobo and YouTube movies.
