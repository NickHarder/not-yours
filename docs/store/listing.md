# Not Yours: Chrome Web Store listing

## Name

Not Yours

## Summary (127 characters; the manifest's description)

Labels Buy buttons on Kindle, Steam, PlayStation and other stores that sell a license, not a copy. Nothing leaves your browser.

## Description

On most digital stores, Buy gets you a license, not a copy. Not Yours says so under the button.

- One plain line under the Buy button: "License, not a copy. The store can take this from your library."
- "Why?" opens two sentences: what the license means, and a real case of a store taking things back.
- Links to a search for a DRM-free copy you can keep: GOG for computer games, Bookshop.org for books, Libro.fm for audiobooks.
- On films, how many rentals the purchase costs.
- Quiet on free games, print books and music files, and softer on ebooks sold without DRM.
- Works on Kindle, Audible, Prime Video, Google Play, Fandango at Home, Steam, PlayStation Store and Xbox. Turn off any store from the toolbar.
- Reads Steam and PlayStation Store in any language, Google Play, Prime Video and Xbox in many, and the rest in English. The line speaks English, German, Spanish, French, Italian, Japanese and Portuguese, following the page. Amazon and Audible are the .com stores only, in English or, on Amazon, Spanish.

Not Yours never blocks or delays a purchase. It keeps only its switches, has no server and makes no network requests. Nothing leaves your browser.

## Category

Shopping (Privacy & Security as a second choice).

## Single purpose

Shows, next to a digital store's Buy button, that the purchase is a revocable license, with a link
to a DRM-free alternative where one may exist.

## Permission justifications

- **storage**: keeps the person's switches (on or off, which stores, the link and the rental count)
  in local storage on the device. It is the only permission asked for.
- **Host access through content scripts**, to read the item's title, format, description and Buy and
  Rent buttons, and draw the line under the Buy button. No other site is read. Where a store's
  addresses allow it, only its item pages are matched:
  - www.amazon.com: product pages (`/dp/`, `/gp/product/`, `/gp/aw/d/`) and `/gp/video/`, in English or another language, never the
    cart, orders or account pages.
  - www.audible.com `/pd/`, play.google.com `/store/`, store.steampowered.com `/app/`, `/sub/` and
    `/bundle/`, www.xbox.com's games pages.
  - www.primevideo.com, athome.fandango.com and store.playstation.com: the whole site, because these
    stores move from page to page without loading one. The line is drawn on item pages only.
- The popup asks the open tab which store's item it shows, through the content script above. This
  needs no `tabs` permission, and no address or title is read.

## Remote code

No. Every script and rule is in the package.

## Data usage (privacy practices tab)

- Tick **Website content**: on the stores' pages it reads the item's title, format, description,
  buttons and prices, in the page and in memory, to write its line. None of it is stored, and none
  of it is sent anywhere.
- Tick nothing else. It reads no name, address, payment detail, message, location, browsing history,
  click or keystroke. The only thing it stores is its own switches, on the device.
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
| `store/images/screenshot-4-control.png` | "Turn it off for one store, or all." The popup on a game's page. |
| `store/images/screenshot-5-privacy.png` | "Nothing leaves your browser." The permission it asks for and what it keeps. |
| `store/images/promo-tile-440x280.png` | Small promo tile: icon and name, full bleed in slate. |
| `store/images/marquee-tile-1400x560.png` | Marquee tile, in slate: icon, name, "An extension by Nick Harder" and the purchase box with the line. |
| `store/promo-trailer.mp4` | 30 seconds, 1920x1080, with music in D major, for the listing's YouTube video. One film's story: "You buy a film online." ("Mine."), "Later, the store can take it back." (the poster greys out, "Removed"), "Not Yours tells you before you pay." (the family's blade cuts "Mine." and the real line lands under the Buy button), "So you know what you're paying for." (the line, large), and the end card. |
| `store/promo-video.mp4` | 15 seconds, 1280x720, with music, for X and LinkedIn: "Bought films can be taken back.", "Not Yours tells you first.", "Before you pay.", the end card. |
| `store/promo-short.mp4` | The same 15 seconds upright, 1080x1920, for Shorts, Reels and TikTok. |
