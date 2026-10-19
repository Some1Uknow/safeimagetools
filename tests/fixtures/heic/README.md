HEIC fixtures from [exifr](https://github.com/MikeKovarik/exifr), revision `6cbf6e921688faf7723e1f2e0b9e672d1f0aa21c` (MIT license, included).

- `iphone.heic`: upstream `test/fixtures/heic-iphone.heic`, a 4032 × 3024 iPhone photo.
- `collection.heic`: upstream `test/fixtures/heic-collection.heic`, a collection with a 1440 × 960 primary image.

These are test inputs, not public website assets. Additional iPhone 7 and sequence files were checked locally during implementation.

The collection reference was generated from the first (primary) image emitted by `heif-convert`.

The 48 × 48 reference PNGs were generated with the installed `heif-convert` CLI, independently of the browser decoder. The rotated reference uses the same iPhone fixture with its existing `irot` property set to one counterclockwise quarter-turn. Browser tests compare dimensions and coarse pixels to detect rotation errors.
