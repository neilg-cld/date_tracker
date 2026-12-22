# Building Spinning Plates

The live app is `../index.html` (served by GitHub Pages from `main`). Its JSX
source is embedded inside it, so the published file is the source of truth:
there is no separate source file to keep in step.

## Start (any new machine or chat)

    cd dev
    npm install
    npm run setup      # copies React into vendor/, extracts app.html from ../index.html

## Change, check, release

1. Edit `app.html` (the `<script type="text/babel">` block). Never hardcode the
   build date: the source must contain `__BUILD_STAMP__` exactly once.
2. `npm run check` after every edit:
   - `scopecheck` catches undefined names and duplicated declarations.
   - `csscheck` catches class names with no rule. Tailwind is not live: a new
     class needs a rule in `<style id="tw">` or it silently does nothing.
3. Bump `APP_VERSION` and add a CHANGELOG entry, newest first.
4. `npm run release` checks, builds with a Dublin-time stamp, runs every test,
   and copies `dist.html` over `../index.html`. Then commit and push.

## Tests

All tests drive the real built app in jsdom with real pixels (node-canvas,
seeded structured textures — never flat fills or per-pixel noise).

| File | Covers |
|---|---|
| `smoke.js` | The app boots with no errors |
| `tests/crypto.test.js` | Encryption core: seals and opens, refuses wrong passphrases and tampering |
| `tests/encryption.test.js` | Encrypted sync across devices against a simulated GitHub with full Gist history; backups |
| `tests/coach-steps.test.js` | Next up advice only from the coaches; out-of-date flag to the minute; done steps not repeated |
| `tests/person-page.test.js` | Her page order, Next up and follow-ups, dates in the timeline, folds, one date format |
| `tests/home.test.js` | Home list shows last real contact, never a booked date |
| `tests/condense.test.js` | Chat days condensed to one sentence and up to 3 highlights, no advice; Full chat screen; Tidy up |
| `tests/chat-dates.test.js` | Chat days come from the confirmed capture date, never the reader's guess; moving a wrongly dated day |
| `tests/dedup.test.js` | A chat mention of a logged date updates it, never duplicates it |
| `tests/panel.test.js` | Home headline block and stage chart |
| `tests/refine.test.js` | Photo edge snapping on page, grid, full-bleed, dark mode and Bumble layouts |
| `tests/slicing.test.js` | Profile slicing finds the gaps at any capture width |
| `tests/profile-import.test.js` | Whole profile import against a mocked Anthropic API: crops, face check, origin, duplicates, failure paths, the attraction ratings gate and the first read |
| `tests/first-impressions.test.js` | Attraction ratings required on every new entry, starting interest, what you want in Settings (synced, newest wins) with per-person override, out-of-date on change, first read after a chat import |
| `tests/period.test.js` | Start and end worked out from exact dates and following the record; typed end dates stand; old guessed months cleared |
| `tests/timeline.test.js` | Relationship timeline: bars by start date and stage, periods and filters, month lines, zoom, landscape PDF pages |
| `tests/sync-merge.test.js` | Two devices on one store: uploads combine rather than overwrite (the Rachael case, which fails on 4.2.1), newest edit leads, deletions sync, restore beats a deletion, catch-up on return, timeouts |
| `tests/intentions.test.js` | What you want as several outcomes (old choices carried over), his sex and who he dates in Settings, sex per person when dating both, pronouns in the app and the AI prompts |
| `tests/statuses.test.js` | Co-habiting/engaged/married/separated/divorced/annulled, dated stage changes and history editing, timeline colours, inferred stage changes, met-in-person markers, label formats, sticky header |
| `tests/highlights.test.js` | Highlights cards (order, fields, the light line, own line), backup folder, start date = match/met date (Annette case) |
| `tests/stages.test.js` | Stages built by hand with dates, held between start and end; end dated by the end date; leave out of Highlights |
| `tests/status-check.test.js` | Status check after quiet spells, unsettled statuses on the timeline, AI highlight lines from the record and notes (fingerprinted, 15-word cap, discreet) |

Every important assertion has been checked by breaking the code it guards and
confirming the test fails.

## Environment notes

- jsdom has no Web Crypto `subtle` or CompressionStream: the harness plugs in
  Node's real implementations (never a fake).
- jsdom 27+ needs `@napi-rs/canvas` for images and canvas (the `canvas`
  package is used directly by the tests to draw fixtures).
- Node 22's `navigator` is getter-only: the harness uses `Object.defineProperty`.
- jsdom logs "navigation to another Document" on `<a download>` clicks; harmless.
- `body.textContent` includes the embedded source, so tests assert on `#root`.
- Never use `toISOString()` for calendar days; the app has `isoLocal()` and `TODAY()`.
