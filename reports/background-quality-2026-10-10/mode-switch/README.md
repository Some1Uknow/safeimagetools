# Immediate Fast mode renderer crash

The reported failure was **Aw, Snap! Error code: 5 immediately when selecting Fast mode**, before pressing Remove background. It was observed directly in the user's Brave tab.

## Root cause

The new dropdown's `onBlur` handler closed its native `<details>` element whenever `relatedTarget` was outside it, including `null`. Clicking the option's **label text** briefly transfers focus from `SUMMARY` to no element before the associated radio takes focus. The handler therefore hid the menu during the label's native click sequence. This caused a fatal renderer crash in this Brave version.

The earlier automated checks used `radio.check()`, which directly clicks the input and skips the label's focus transition. Those checks missed the failure.

## Evidence

- `before-label-click.json` records an actual renderer crash from the visible Brave label-click reproduction, with no processing or model workers started.
- The user's crash dump and the reproduction dump both faulted at framework offset `0xbb80aa8`, matching the crash site. No full crash dumps or their private memory contents are copied into this repository.
- Removing **only** the dropdown `onBlur` handler made the exact label-click reproduction pass six switches.
- Focus tracing after that change recorded `SUMMARY → null` during label clicks, confirming the transition the removed handler mishandled.
- The final `processing.json` records six Quality/Fast selections and six successful processing results with zero renderer crashes or page errors, with accessibility enabled in visible Brave.

## Fix and regression

Removed the blur handler. Choosing an option and pressing Escape still close the dropdown. No inference, model, GPU, or memory settings were changed for this fix.

The regression test in `tests/e2e/background-mode.spec.ts` clicks option **text** instead of only the radio input. It checks mode selection, focus, renderer survival, and that no model workers start on selection. Desktop and mobile Chromium checks pass.

Reproduce the original trigger or verify the fix:

```sh
node scripts/check-background-mode-switch.mjs --accessibility --no-process --label-click
```

Verify repeated processing after label selection:

```sh
node scripts/check-background-mode-switch.mjs --accessibility --label-click
```

The full production build passed after the fix. This is a local change; no deployment was made.
