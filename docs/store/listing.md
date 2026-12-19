# Not Yours: Chrome Web Store listing

## Name

Not Yours

## Summary (127 characters; the manifest's description)

Labels Buy buttons on Kindle, Steam, PlayStation and other stores that sell a license, not a copy. Nothing leaves your browser.

## Description

On most digital stores, Buy gets you a license, not a copy. Not Yours says so under the button.

- One plain line under the Buy button: "License, not a copy. The store can take this from your library."
- "Why?" opens two sentences: what the license means, and a real case of a store taking things back.
- Links to a search for a DRM-free copy you can keep: GOG for games, ebooks.com for books, Libro.fm for audiobooks.
- On films, how many rentals the purchase costs.
- Quiet on free games, print books and music files, and softer on ebooks sold without DRM.
- Works on Kindle, Audible, Prime Video, Apple TV, Google Play, Fandango at Home, Steam, PlayStation Store and Xbox. Turn off any store from the toolbar.

Not Yours never blocks or delays a purchase. It keeps only its switches, has no server and makes no network requests. Nothing leaves your browser.

## Category

Shopping (Privacy & Security as a second choice).

## Single purpose

Shows, next to a digital store's Buy button, that the purchase is a revocable license, with a link
to a DRM-free alternative where one may exist.

## Permission justifications

- **storage**: keeps the person's switches (on or off, which stores, the link and the rental count)
  in local storage on the device.
- **Host access through content scripts** on www.amazon.com, www.primevideo.com, www.audible.com,
  tv.apple.com, play.google.com, athome.fandango.com, store.steampowered.com,
  store.playstation.com and www.xbox.com: to read the item's format, title and Buy and Rent buttons
  on those stores' pages, and draw the line under the Buy button. No other site is read.

## Remote code

No. Every script and rule is in the package.

## Data usage (privacy practices tab)

- Does not collect any of the listed data types. Store pages are read in the page, in memory, and
  nothing read is stored or transmitted.
- Certify: not sold to third parties; not used or transferred for purposes unrelated to the single
  purpose; not used for creditworthiness or lending.

## Privacy policy URL

https://nickharder.github.io/plot-armor-site/not-yours/privacy.html (a copy of `src/privacy.html`,
to be placed in the plot-armor-site repository with a "Not Yours" section on `support.html`).

## Images and video

Made from the built extension on made-up store pages, in the family's frames, by
`node tools/make-store-images.ts` and `node tools/make-promo-videos.ts` after `npm run build`.

| File | What it shows |
|---|---|
| `store/images/screenshot-1-effect.png` | "Buy doesn't always mean yours." The line under a made-up game's Add to Cart. |
| `store/images/screenshot-2-before-after.png` | "See the small print at the Buy button." The purchase box without and with the line. |
| `store/images/screenshot-3-rentals.png` | "See what renting costs instead." A made-up film with "Buying costs about 4 rentals." |
| `store/images/screenshot-4-control.png` | "Choose the stores." The popup. |
| `store/images/screenshot-5-privacy.png` | "Nothing leaves your browser." The welcome page. |
| `store/images/promo-tile-440x280.png` | Small promo tile: icon and name, full bleed in slate. |
| `store/images/marquee-tile-1400x560.png` | Marquee tile, in slate: icon, name, "An extension by Nick Harder" and the purchase box with the line. |
| `store/promo-trailer.mp4` | 40 seconds, 1920x1080, with music in D major, for the listing's YouTube video: "You bought it.", a library emptying ("Then the store took it back."), the line at Buy, the family's blade cutting the bare purchase box as the labelled one flies in ("Know what Buy means."), the rental count, the stores, and the end card. |
| `store/promo-video.mp4` | 15 seconds, 1280x720, with music, for X and LinkedIn: the library, the cut, the end card. |
| `store/promo-short.mp4` | The same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok. |
