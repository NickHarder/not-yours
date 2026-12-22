# Not Yours: instructions for coding agents

Read `README.md` first. Before a commit: `npm run typecheck && npm run lint && npm test`, and
`npm run e2e` when anything under `src/`, `tests/pages/` or the manifest changes.

- Strict TypeScript, Biome, `.ts` suffixes on relative imports. Names say what the thing is; a doc
  comment on every module, class, function and exported constant.
- Test first under `tests/` with vitest. Never weaken a test to make it pass.
- `src/stores.ts`, `src/label-view.ts`, `src/line-words.ts`, `src/money.ts` and `src/settings.ts` are pure: no `chrome`,
  no network. Each store rule has a made-up page in its markup under `tests/pages/`, never the
  store's look or a real listing.
- A store rule finds the Buy button by its words inside the store's purchase area. When it can't
  place the line, it draws nothing: a wrong line is worse than none.
- The line goes after the purchase area, never inside the button, and never blocks or delays it.
- Nothing leaves the browser: no `fetch`, no remote code, no analytics. The only permission is
  `storage`; a new one needs the owner's say and a line in `docs/store/listing.md`.
- Wording follows the family's brand guide: "your browser", one-line popup instructions, no
  exclamation marks, no "AI", "powerful", "seamless" or "simply". The line states what the store's
  own terms say; it never calls a store a scam.
- Conventional Commits. Work on a branch and open a pull request; never push to `main`.
