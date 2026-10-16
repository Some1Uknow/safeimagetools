# Mixpanel editor event map

This map describes the explicit events emitted by the image editor. It is intended to make Mixpanel reports readable and to answer which editor features people try, which exports finish, and where an image attempt stops.

## Suggested reports

These are report ideas; they are not saved Mixpanel boards.

1. **Editor funnel:** `editor_opened` → `upload_started` → `image_loaded` → `export_started` → `export_completed` → `download_clicked`. Break down by `tool_id`, `device_class`, or `editor_mode`.
2. **What people do:** count `editor_tool_selected` by `editor_tool`; count `editor_action_applied` by `action_type`; use `control_changed` for adjustment, compression target, resize, and export setting changes.
3. **Export health:** compare `export_started`, `export_completed`, and `export_failed` by `editor_tool`, `output_format`, and `failure_category`. Review `duration_ms`, `target_met`, `input_size_bucket`, and output size/dimensions.
4. **Where attempts stop:** follow `task_attempt_id` from upload through exports. An image that loaded but has no `export_started` or `export_completed` is a stronger abandonment signal than a page exit event. Page-exit events are intentionally not used because browsers do not reliably deliver them.

Filter reports to `is_internal = false` for user behavior. Preview and local development events are marked internal automatically. On production, append `?analytics_internal=1` while testing to mark your own events internal.

## Shared event properties

- `tool_id`, `canonical_slug`, `family`, and `operation` identify the page's tool; `editor_mode` distinguishes standalone `/editor` from a tool page. Standalone editor events use `image-editor` and `/editor`.
- `page_path`, `hostname`, and `site_id` identify where the event happened without including the URL query string.
- `device_class` is a viewport-width category: `mobile` at 767 px or narrower, otherwise `desktop`.
- `session_id` and attribution fields (`landing_path`, `acquisition_source`, `attribution_method`, optional `referrer_domain` and sanitized UTM values) describe the tab's first landing.
- `environment`, `is_internal`, and `analytics_schema_version` help separate production behavior from QA and identify the tracking schema.

## Event definitions

| Event | Meaning | Useful properties |
| --- | --- | --- |
| `editor_opened` | Editor UI mounted, including standalone `/editor` | `editor_mode`, `tool_id`, `canonical_slug` |
| `editor_tool_selected` | User changed the active editor panel/tool | `editor_tool`, `previous_editor_tool`, `task_attempt_id` |
| `upload_started` | A supported file was selected or dropped and read began | `upload_method`, `input_format`, `input_size_bucket`, `task_attempt_id` |
| `upload_failed` | File type, read, or browser decode failed | `stage`, `failure_category`, `upload_duration_ms` |
| `image_loaded` | Browser decoded the image and editor is ready | `input_pixel_bucket`, `upload_duration_ms`, `editor_tool`, `task_attempt_id` |
| `task_state_applied` | A task page applied its initial editor settings | `editor_tool`, `task_attempt_id` |
| `editor_action_applied` | A discrete edit was applied | `action_type`, `editor_tool`, optional safe category such as `shape_type` |
| `control_changed` | A setting changed; fast slider updates are debounced for 400 ms | `control_key`, `control_value`, `action_type`, `editor_tool` |
| `format_selected` | Output format changed | `output_format`, `format_scope`, `task_attempt_id` |
| `validation_failed` | A setting did not pass validation | `field`, `reason_code`, `failure_category` |
| `export_started` | An export/compress/resize attempt began | `export_id`, `attempt_number`, `editor_tool`, selected settings, `actions_used` |
| `export_completed` | Browser produced an output | `export_id`, `duration_ms`, output format/size/dimensions, `reduction_percent`, `target_met` |
| `export_failed` | Browser could not produce the requested output | `export_id`, `duration_ms`, `failure_category`, settings and action summary |
| `result_viewed` | Result screen was shown after a successful export | Same attempt and output properties as `export_completed` |
| `download_clicked` | User clicked the result download button | `export_id`, `download_click_index`, `ms_since_result`, `output_format` |

`action_type` uses these readable categories: `adjustment_changed`, `filter_applied`, `crop_applied`, `crop_aspect_ratio_selected`, `rotate_left`, `rotate_right`, `flip_horizontal`, `flip_vertical`, `drawing_added`, `drawings_cleared`, `text_added`, `text_removed`, `shape_added`, `shape_removed`, `undo`, `redo`, `compression_target_changed`, `resize_dimensions_changed`, `resize_mode_changed`, `export_format_selected`, `export_scale_changed`, `export_quality_changed`, `edit_after_export`, and `start_over`.

Existing site events such as `page_viewed`, `tool_viewed`, and `related_tool_clicked` remain unchanged. For a standalone editor visit, the tool identity is `tool_id = image-editor` and `canonical_slug = /editor`; on a tool page those fields identify the relevant tool page.

`tool_viewed` measures a tool page visit; `editor_opened` measures the editor component mounting. Both can fire on one tool page, so use one event at a time for view totals.

## Connecting events

- `session_id` identifies one browser tab session and is stored in `sessionStorage`.
- `task_attempt_id` is created for each selected image. Upload, edits, exports, and downloads for that image carry the same value.
- `export_id` identifies one export attempt. A single image can have multiple export IDs if the user edits the image again or retries.
- `attempt_number` increments within one image attempt and restarts with a new image.
- `actions_used` and `edit_action_count` summarize discrete edits and debounced setting changes by the time an export starts or finishes.

## Data limits

Events do not include filenames, image bytes or pixels, text overlay content, drawing points, or edit placement coordinates. Input size and pixel dimensions are sent as broad bands. Output file size and pixel dimensions are included to understand export behavior. The Mixpanel SDK is configured to omit full current/referring URLs, URL query strings, exact screen dimensions, and device model; attribution uses only sanitized source/medium/campaign values and an external referring hostname.
