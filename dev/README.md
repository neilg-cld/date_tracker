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
| `tests/dedup.test.js` | A chat mention of a logged date updates it, never duplicates it |
| `tests/panel.test.js` | Home headline block and stage chart |
| `tests/refine.test.js` | Photo edge snapping on page, grid, full-bleed, dark mode and Bumble layouts |
| `tests/slicing.test.js` | Profile slicing finds the gaps at any capture width |
| `tests/profile-import.test.js` | Whole profile import against a mocked Anthropic API: crops, face check, origin, duplicates, failure paths |

Every important assertion has been checked by breaking the code it guards and
confirming the test fails.

## Environment notes

- jsdom 27+ needs `@napi-rs/canvas` for images and canvas (the `canvas`
  package is used directly by the tests to draw fixtures).
- Node 22's `navigator` is getter-only: the harness uses `Object.defineProperty`.
- jsdom logs "navigation to another Document" on `<a download>` clicks; harmless.
- `body.textContent` includes the embedded source, so tests assert on `#root`.
- Never use `toISOString()` for calendar days; the app has `isoLocal()` and `TODAY()`.
