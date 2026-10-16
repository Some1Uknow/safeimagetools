# Editor layout implementation

Implemented the approved top toolbar and persistent navbar for /editor. Tool icons are 28px with permanent labels. Open image, undo/redo and Download are separate actions. Desktop settings use a 300px panel; mobile uses a bounded scrollable bottom panel. Close settings restores canvas space. A single Fit/zoom control group replaces the redundant canvas HUD. Navigating away or reloading warns about losing the editing session.

Resize uses the composed image, including text, drawing, shapes, adjustments and crop, rather than silently using the original upload. Resizing produces the existing result/download screen. Dedicated task pages retain their existing workflow.

Verification:
- Full production build: 70 routes; static/SEO checks and 103 logic/SEO tests passed.
- Existing editor interactions: 24 checks passed across desktop Chromium/WebKit and mobile Chromium/narrow WebKit. Two initial Chromium requests hit transient 500s while output was rebuilding; both passed after the build completed.
- Two additional desktop Chromium/narrow WebKit checks passed: navbar sits above toolbar, resized PNG retains composed edit pixels with explicitly transparent padding, no horizontal overflow.
- Screenshots inspected at 1440px, 390px and 320px using a real landscape photo. Duplicate zoom HUD removed in the confirmation pass.
- git diff --check passed.

No deployment or commit. Screenshots: editor-1440.png, editor-390.png, editor-320.png.
