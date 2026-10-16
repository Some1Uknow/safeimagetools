# Acquisition material for the existing image tools

Six finished articles and two recording scripts. Nothing has been published, and the videos have not been recorded. The copy was edited using the humanizer skill and checked against the existing tool behavior. It contains no synthetic-fixture statistics, invented customer stories or promises of traffic growth.

## Articles

| Channel | Article | Destination |
|---|---|---|
| Medium | [Make a photo fit a 50KB upload limit](articles/medium-50kb-photo.md) | 50KB compressor |
| Medium | [Shrink a screenshot and keep its text readable](articles/medium-screenshot-text.md) | General compressor |
| Medium | [Resize a photo for a form without stretching it](articles/medium-resize-form.md) | Resize |
| LinkedIn | [Choosing a smaller photo file you can still use](articles/linkedin-smaller-photo.md) | General compressor |
| LinkedIn | [Your photo is under 50KB. Why is the upload still failing?](articles/linkedin-50kb-rejected.md) | 50KB compressor |
| LinkedIn | [When to resize a photo before compressing it](articles/linkedin-resize-before-compress.md) | Resize |

The LinkedIn articles are short enough to use as native text posts. Each piece includes its tracked destination link and identifies the author as the team building iLoveIMG at www.iloveimg.fun. Publish from an account that can truthfully make that statement.

## Demo scripts

- [Make a photo fit a 50KB limit](demos/demo-50kb.md): shot list, voiceover, description and tagged tool link.
- [Resize without stretching the subject](demos/demo-resize.md): visual Fit versus Crop comparison, shot list, voiceover and tagged link.

Record the real tool and saved output. Use an owned or licensed photo. Show illustrative upload requirements as examples rather than attributing them to an institution. Publish a video's actual downloaded result even if the output differs from a previous run. The scripts don't depend on the local before/after component being deployed.

## Focused source changes

[focused-growth.patch](focused-growth.patch) contains ten files: campaign attribution and QA marking, converter task/export correlation, contextual text and links on existing pages, the existing form guide update, the visual photo comparison and its two assets, privacy wording for utm_content, and the focused browser tests. It excludes the unrelated AI tools and payment work already in the workspace.

The patch is relative to workspace HEAD 4d5c4f6ab59b59eaa34ad2dfb80a3943b4511c26. Do not apply it over this dirty workspace: the changes already exist here. Its applicability was checked against a temporary reference checkout. Full workspace verification is recorded in validation.md; this is a review patch, not a deployment bundle.

## Publication and measurement

1. Publish the Medium 50KB article and LinkedIn compression article first, keeping their full tagged links. Log the resulting public URLs in campaigns.csv.
2. Publish the remaining four pieces with their own links. Record and publish both demonstrations. If distributing a video on another platform, update utm_source to that platform and keep a distinct creative ID.
3. Confirm each link opens the matching live tool. Check campaign attribution with a separate QA tab marked analytics_internal=1 and exclude that tab's events from growth reports.
4. Compare campaign-attributed tool starts, loaded images and distinct export IDs that reach download_clicked. Exclude is_internal=true and nonproduction environments. A download click measures intent to download; it does not prove an image was accepted by an external destination.
5. Keep the campaign label tool_growth_202610. Review traffic quality after real users arrive. Use completed tasks alongside impressions and article/video views; eight published pieces by themselves are not an acquisition result.

[campaigns.csv](campaigns.csv) contains all eight tracked links and current publication status. The approach follows the earlier BHW distribution research; first-party tool behavior supplies the factual claims in the copy. No ranking or citation uplift has been measured.
