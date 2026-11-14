# Resize fit/crop example

Source: `tests/fixtures/batch-guides/landscape.png`, an existing first-party geometric illustration. Its README records that the fixture was created from simple SVG shapes on October19,2026 and contains no personal photos. Reused under the user's authorization for this audit correction. No third-party photograph or generated screenshot is used.

`fit-1080.png` and `crop-1080.png` are actual downloads from the existing Resize Image interface on the local staging build. No image processing was performed on production. `measurements.json` records measured dimensions, format, bytes, hashes, browser, platform and capture time. Each Chromium output was downloaded twice and its hash matched.

Reproduce from the repository root after an existing staging build:

`node reports/seo-drop-2026-11-14/implementation/batch-3/measure-resize.mjs`

The script uses the existing Playwright browsers, Sharp dependency and test server; it installs nothing and aborts external browser requests. Changing browser versions can change encodings and byte sizes. If regenerating assets, review the measurements and visible copy together. iPhone emulation evidence remains in the implementation report and is not described as a physical-iPhone test.
