# iLoveIMG growth report — October 6, 2026

Source: live Mixpanel MCP queries, project 3976267, workspace 4471961. Queried September 29–October 6 inclusive (eight calendar dates, matching the original supplied report); October 6 is partial. Counts are in the project's reporting timezone, which was not independently verified. No events appeared before October 4 in this window. That does not establish when traffic began.

## Findings

- Download clicks: 113 (October 4: 68; October 5: 41; October 6: 4).
- Recorded download identities: 35. Persistence is disabled in the current website code, so these are not reliable counts of distinct people across page loads or visits.
- Editor: 45 clicks; compress-image: 35; resize-image: 21; crop-image-3x4: 6; crop-image-4x5: 2; compress-image-to-50kb: 2; png-to-webp: 1; rotate-image: 1.
- Explicit ChatGPT UTM: 30 tool views, 29 image-load events, 13 export events, 14 download clicks. The other 99 download clicks have no UTM source. Referring domain on downloads: own site 60, ChatGPT 6, undefined 47. These referrer counts overlap UTM attribution and must not be added to it.
- ChatGPT-tagged downloads: resize 5; editor 3; 4x5 crop 2; 50 KB compression 2; 3x4 crop 1; PNG to WebP 1. Broad compression has no explicitly ChatGPT-tagged downloads in this window.

## One-hour ordered funnel

Unique recorded identities, beginning with tool_viewed. This excludes downloads without a qualifying ordered entry and does not measure verified file saves.

| Segment | Tool viewed | Image loaded | Export completed | Download clicked | Completion |
|---|---:|---:|---:|---:|---:|
| Overall | 81 | 65 | 37 | 34 | 42.0% |
| Desktop | 49 | 38 | 30 | 30 | 61.2% |
| Mobile | 32 | 27 | 7 | 4 | 12.5% |
| ChatGPT UTM | 30 | 26 | 10 | 9 | 30.0% |
| No UTM | 51 | 39 | 27 | 25 | 49.0% |
| Compression | 20 | 17 | 15 | 15 | 75.0% |
| Resize | 13 | 11 | 7 | 7 | 53.8% |
| Editor | 18 | 12 | 8 | 6 | 33.3% |
| Generic crop | 7 | 5 | 0 | 0 | 0% |
| 1x1 crop | 5 | 4 | 0 | 0 | 0% |
| Square image | 3 | 3 | 0 | 0 | 0% |

These are small, unadjusted observational samples. Mobile traffic may have a different tool mix; the gap is a diagnostic priority, not a causal finding. Repeated download clicks can exceed export counts.

## Next steps

1. Days 1–2: establish hostname, landing attribution, session/task/export identifiers and event schema version. Verify events on each tool, separate staff/QA traffic, document identity scope, and track upload/validation failures. Any browser storage changes must be reflected accurately in the privacy policy.
2. Days 2–5: reproduce mobile crop, 1x1, square-image and resize journeys on representative browsers. Inspect export visibility, disabled states, crop application, keyboard overlap and error messages. Prioritize verified problems. Measure image_loaded → export_started separately from export_started → export_completed.
3. Days 5–7: improve the existing resize and aspect-ratio pages receiving ChatGPT traffic with clear dimensions, presets, examples and visible export actions. Improve the compression page, which has the strongest observed overall funnel. Do not assume its traffic is ChatGPT-derived.
4. Week 2: improve the existing 50 KB page and consider 100 KB/200 KB presets/pages only where the tool works reliably and each page serves a distinct task. Add source-aware links for resize → compress and compress → resize after results. Capture whether the next tool actually produces a download.
5. Review after seven complete days of consistent instrumentation, then again after fourteen. Compare counts, device/tool mix, attempt completion and processing errors. At present, prefer sequential fixes over splitting the small audience into many experiments.

Primary metric: percentage of eligible task attempts that reach a download click. Secondary: weekly sessions with at least one completed task. Guardrails: export-failure rate, target-miss rate and p90 processing time. Report by source, landing page, tool and device. Compare complete days; annotate releases.

## Tracking specification

Keep existing tool_viewed, upload_started, image_loaded, task_state_applied, control_changed, export_started, export_completed, export_failed, result_viewed, download_clicked, related_tool_clicked and format_selected. Improve their properties before duplicating them with new event names.

Common context on every event: site_id/hostname, page_path, landing_path, acquisition_source, attribution_method (utm/referrer/direct/unknown), referrer_domain, allowlisted utm_source/medium/campaign, tool_id, family, operation, device_class, session_id, task_attempt_id, analytics_schema_version, app_version, environment and is_internal. Use explicit unknown values where appropriate. Do not send image contents, filenames, attachment URLs or arbitrary query strings. Keep task identity stable through retries; mint a new attempt for a new input/task. Export identifiers distinguish multiple outputs from one attempt.

| Event or enrichment | Trigger / properties | Decision enabled |
|---|---|---|
| page_viewed | Once per actual page view; page_type, landing context | Landing traffic, guide-to-tool conversion, attribution coverage |
| upload_started enrichment | File accepted for loading; upload_method, input_format, input_bytes, input_width/height when decoded | Which input types fail or stall |
| upload_failed | Read/decode/rejection failure; failure_category, stage, input_format, size bucket | Unsupported input versus processing friction |
| task_configured | Valid preset applied or settings committed; preset_id, target_kb, dimensions, aspect_ratio, resize_mode | Which precise jobs deserve better presets/pages |
| validation_failed | User attempts an action blocked by invalid settings; reason_code, stage, field | Why users never reach export_started |
| export_started enrichment | Actual processing begins; export_id, attempt_number, settings snapshot | Retries and processing denominator |
| export_completed enrichment | Blob/output created; export_id, output_bytes/width/height/format, duration_ms, reduction_pct, target_met | Actual outcome quality and speed |
| export_failed enrichment | Every processing exception/failure; export_id, failure_category, stage, duration_ms, retryable | Error rate and fix priorities |
| download_clicked enrichment | Actual download action; export_id, download_click_index, ms_since_result | First download per output versus repeated clicks |
| download_initiated / download_failed | Only when app can observe browser handoff or a handoff exception; export_id, method, reason | Handoff problems; does not prove the OS saved the file |
| editor_action_applied | Committed action; action_type (crop/text/filter/rotate/adjust), preset_id | Which editor capabilities users successfully use |
| related_tool_clicked enrichment | source_tool_id, destination_tool_id, placement | Which next-tool suggestions lead to completed work |
| feedback_submitted | Optional one-tap feedback after result; helpful, reason_code, tool_id | Whether an apparently successful output met the need |

Derive abandonment from task/session inactivity rather than relying on page-unload delivery. Do not fire every slider movement: debounce existing control_changed and use task_configured for committed intent. Return visits require a deliberate persistent identity strategy; current configuration cannot reliably answer retention.

## Mixpanel report links

- Downloads by tool: https://mixpanel.com/project/3976267/view/4471961/app/insights#Y4YMv623AjBv
- Tool completion funnel: https://mixpanel.com/project/3976267/view/4471961/app/insights#aKvXXcsEnVFs
- Device funnel: https://mixpanel.com/project/3976267/view/4471961/app/insights#4MgS7XAzZ2Eb
- Source funnel: https://mixpanel.com/project/3976267/view/4471961/app/insights#mnjYFdxF2ZpH
- ChatGPT tool activity: https://mixpanel.com/project/3976267/view/4471961/app/insights#5yKmVUuqXjJn

This report and specification are prepared for implementation; application tracking and UX have not been changed.
