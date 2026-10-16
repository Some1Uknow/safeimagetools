# Physical iPhone touch follow-up

The user reports that the LAN preview still fails all touch controls. The original Chrome touch emulation did not establish real iPhone/Safari compatibility. The preview serves the current production build, and WebKit receives real taps without page errors. Desktop WebKit cannot reproduce physical iOS multi-touch via Playwright's public touchscreen API, so the exact device failure is still unconfirmed.

## Changes

- Crop gestures now use native, non-passive touchstart/touchmove/touchend/touchcancel listeners. These prevent browser gesture takeover and track touch identifiers directly, without depending on pointer capture. Mouse and other editor tools retain pointer handling; touch pointer events are ignored for crop to avoid processing the same input twice.
- Crop drag start, handle and original frame live in a synchronous ref, so immediate movement does not depend on a React state commit.
- Explicit touch-action, text selection and iOS touch callout suppression on the canvas surface.
- Mobile crop panel uses content height rather than the previous 45dvh reservation. One dimensions/ratio row and the crop button remain; generic crop uses one compact ratio select. Removed heading, instruction card, Live badge and ratio grid.
- Opt-in `?touchdebug=1` displays event type and movement count. No files, photos or traces are sent to an external service.

## Verification and limits

Full production build (type check, lint, logic, SEO and static checks) passes. All 30 Chrome touch workflows pass across five screen sizes, three crop routes and photo/panorama fixtures, including drag, resize, pinch and download. Two WebKit integration workflows pass immediate synthetic native-touch event sequences (start/move dispatched before a React commit), corner resizing, compact panel height <=112px, and a real touchscreen tap to crop to the result. These WebKit fixture checks do not establish physical iOS gesture compatibility.

Phone feedback is the remaining required evidence: open `http://192.168.1.4:4321/crop-image-1x1?touchdebug=1&v=2`, select a photo and drag the frame. Report whether it moves and the trace text after release (e.g. touchend, number of moves, or touchcancel). If moves are delivered but the frame stays still, geometry/state is implicated; if no moves arrive or cancel occurs, browser/device gesture delivery is implicated. Neither branch is yet confirmed on the user's device.
