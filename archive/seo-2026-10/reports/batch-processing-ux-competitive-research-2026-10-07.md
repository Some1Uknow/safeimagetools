# Batch-processing UX competitive research for iloveimg.fun

**Date checked:** 2026-10-07. **Research location:** live Cloud Browser, generally India-localized pages. **Repository:** `/Users/raghavsharma/Documents/iluvimg`, inspected read-only after competitor research.

**Deliverable:** research and recommendations only. Application files were not edited. No implementation, application tests, installation of desktop competitors, account creation, purchase, commit, or push was performed. The only new workspace file is this report.

## Evidence conventions and scope

- **FACT — LIVE:** directly observed in a current browser page or interaction.
- **FACT — DOC:** stated in a current first-party help/product page; the behavior behind login or in a desktop application was not personally exercised.
- **INFERENCE:** interpretation of observed behavior. Product prevalence does not establish conversion rates, revenue, or optimal limits.
- **RECOMMENDATION:** a proposed iloveimg.fun decision, not a competitor fact.
- **NV:** not verified. It does not mean absent, unavailable, free, unlimited, or unsupported.

Coverage: **21 vendors and 22 product surfaces**, counting XnConvert desktop and XnSoft's separate browser converter individually. All named priority vendors were inspected. Research includes normal tool entry pages, dedicated batch pages, pricing/help surfaces where relevant, safe synthetic uploads, several completed two-file jobs, quota boundaries, selected failure cases, and responsive checks. Strongest firsthand depth is on iLoveIMG, TinyPNG, ImageResizer, BIRME, Bulk Resize Photos, Compressor.io, Clipdrop, Photoroom, Fotor, Picsart, Watermarkly, and XnSoft's browser converter.

Safe assets were generated with browser canvas: small synthetic PNGs, generally 320 × 240. These test UX, not image quality, large-file throughput, or real-world crop accuracy. A deliberately invalid PNG tested TinyPNG partial failure. TinyPNG received 21 small files and ImageResizer six to expose free batch limits. Browser timings were not benchmarked. Native programs were researched through first-party UI documentation without installation. Paid/account-only flows stopped at their gates. Mobile observations are **390 × 844 responsive browser emulation**, not physical-device testing or proof of mobile memory capacity.

Sources are identified as **S01–S22** throughout and listed with direct URLs in section 22. Exact short labels are retained when they explain a UX decision; other copy is paraphrased.

## 1. Executive summary

### The answer to the central one-image question

**FACT — LIVE:** iLoveIMG, TinyPNG, ImageResizer, and Compressor.io accept multiple files from the normal tool entry point. They do not require a visitor to decide between single and batch before uploading. TinyPNG's same result list works for one file and expands for additional files. iLoveIMG exposes additional-image controls after selection and applies a shared operation to its image tiles. ImageResizer accepts multiple files on the normal resize page and enters a batch-capable editor. Compressor.io adds rows to the same results table. [S01, S02, S03, S08]

**INFERENCE:** the strongest recurring approach is **make batch an input capability, then reveal the additional UI when there are additional files**. The one-file visitor keeps one main action, familiar settings, and one result. A persistent workspace, mode selector, recipe builder, or subscription choice is unnecessary for that visit.

**RECOMMENDATION:** preserve that principle at iloveimg.fun. Near the existing uploader, use one quiet line such as **“One image or several. Processed on your device.”** A one-file visitor should still get the current single-image editor. Additional-file selection should lead to a focused batch view with shared settings. An **“Add images”** action should be available after initial selection. Do not place a mandatory “Single / Batch” choice before the uploader.

### Architecture conclusion

The best **target UX** is **A: progressive multi-file capability within existing task pages**, accompanied by distinct, useful batch landing URLs for search intent. The best **low-disruption initial experiment** is **C: dedicated focused batch pages using one shared client-side batch component**, with understated links from existing pages. These are compatible stages of one product direction, not different processing engines.

A dedicated first experiment must acknowledge a weakness: switching to a separate page after uploading can require reselection. Do not silently discard a loaded image. A later in-memory handoff inside the same React shell can resolve that. It requires more integration than adding a link.

**B: a persistent public batch workspace** ranks third for the current site. It is suitable for repeated ecommerce jobs, brand assets, and per-image refinement, but adds choices that a one-off resize visitor did not ask for. A shared internal batch component is desirable; a dashboard is not required to obtain that reuse.

### Monetization conclusion

**FACT — LIVE:** guest small-batch ZIP downloads completed on six utility products: iLoveIMG, TinyPNG, ImageResizer, BIRME, Bulk Resize Photos, and Compressor.io. Therefore, “ZIP itself is always a premium capability” is not supported by this sample. [S01–S03, S05, S06, S08]

**RECOMMENDATION:** if testing paid batch, charge for **larger jobs and time saved**, with the count boundary disclosed before processing. Keep a small complete batch usable, including ZIP. A provisional test is **five free files per job, up to 100 with a one-time Batch Pass**, subject to device safeguards and payment feasibility. Five and 100 are test hypotheses, not proven market optima. ImageResizer provides a directly observed five-file boundary; TinyPNG and free local competitors provide strong counterpressure against overly restrictive limits.

Do not add watermarks, withhold already-promised free downloads, upload local files to a server to implement payment, or gate normal single-image tools. Paid AI credits and local utility batch economics are different and should not share a confusing allowance.

## 2. Competitor UX matrix

### 2.1 Entry point, upload, editing model, and observed depth

Models: **A** shared setting for all; **B** per-image settings; **C** shared settings plus overrides; **D** ordered workflow; **E** separate individual editors; **F** catalog/grid selection editor. Multiple models can coexist.

| Vendor / surface | Actual entry architecture | Upload interaction | Editing model | What was actually reached |
|---|---|---|---|---|
| iLoveIMG | Normal resize/compress/convert pages are inherently multi-file | Central picker and drop zone; multiple input; add-more after selection; count and tiles | A; manual crop elsewhere should not be assumed identical | One-file resize state; two-file resize, compress, convert states; compression results and ZIP |
| TinyPNG / Tinify | Normal compressor, no batch tab required | One multiple picker/drop zone; auto-start; list grows | A automatic optimization; optional shared conversion | One/two-file results, ZIP; 21-file limit; mixed successful/invalid-file results |
| ImageResizer | Normal resize accepts multiple; separate bulk landing page also exists | Multiple picker on both; five-file free boundary enforced | A with resize modes, output format, optional target size | Normal and bulk two-file editors; six-file quota response; results and ZIP |
| ResizePixel | Single-image normal editor; no batch entry found in inspected flow | Single-file input; new image replaces current session | E single-image editing | Built-in sample editor; replacement flow; no batch flow found |
| BIRME | Dedicated bulk product homepage | Multiple picker/drop; tile grid; add-more; reordering | C: global size/output plus per-image crop/focal adjustment | Two-file workspace, global controls, ZIP; mobile layout |
| Bulk Resize Photos | Dedicated bulk product homepage | Multiple picker/drop; then focused shared settings | A; optional automatic preset URL | Two-file job, automatic ZIP, completion rows, mobile settings |
| PicResize | Normal page exposes Multiple Pics and navigation to dedicated batch URL | Batch multiple picker; advertised up to 100 | A described; actual post-upload editing NV | Dedicated upload page; safe selection attempted but did not advance |
| Compressor.io | Normal compression page accepts multiple | Multiple picker; automatic result rows | A; advanced shared controls are Pro features | One/two-file result table, comparison/download controls, ZIP |
| Photoroom | Dedicated authenticated batch workspace, with public batch SEO pages | Image and folder import; two image tiles appeared before sign-in gate | C + F; common changes and individual refinements documented | Hydrated workspace, import choices, two-file grid, sign-in gate, explicit Pro export label |
| Pixelcut | Dedicated bulk marketing page leading to account gate | Account prompt before actual uploader reached | C documented; cloud integrations advertised | Start action → sign-up/login modal; authenticated workspace NV |
| remove.bg | Normal single-image entry; bulk routes promote desktop/API/business automation | Web uploader inspected; desktop multi-file/folder behavior documented | A background removal queue; more workflow variants advertised | Bulk entry/product pages; current web upload attempt did not reach a new result |
| Slazzer | Single web tool; separate desktop bulk product | Web input single; desktop folders/large sets described | A background removal/background settings | Actual one-file result; desktop marketing/steps; native flow NV |
| Erase.bg / Pixelbin | Single tool points to separate Pixelbin Batch Editor | Single web input; separate console has login gate | F / workflow claims behind account | Upload quota/account prompt; batch console login |
| Clipdrop | Normal AI tool accepts multiple but free processing is single-file | Multi-input; tiles; count out of ten; add-to-batch; clear | A background removal on selected set | Two-file paywall; reducing selection to one; subsequent login gate |
| Fotor | Dedicated batch app; public bulk marketing page | Multi-input; computer/phone/cloud/Dropbox choices | A + F; different operations in sidebar | Two-file resize previews; Download → login prompt; mobile workspace |
| Picsart | Separate batch landing page and app | Multi-input; guest grid after selection; account modal follows | C + F advertised; selection controls observed | Two-file grid, export count, sign-in prompt; authenticated settings/export NV |
| Cutout.pro | Normal remover promotes bulk but routes large jobs to desktop/API | Inspected web input was single-file; desktop instructions require registration/API key | A queue / credits documented | Web entry, bulk FAQ, desktop setup page; full batch execution NV |
| Clipping Magic | Separate paid bulk page, linked from normal tool navigation | Multiple input present; subscription notice before a job | E rapid individual editing with shared defaults; queue documented | Public bulk gate and detailed first-party workflow; no paid job executed |
| Watermarkly | Normal watermark page embeds a batch-capable app | Multiple-file import; computer and cloud-source menu | C: common watermark plus individual preview adjustment | Sample import → watermark editor → output settings → completed download UI |
| BatchPhoto | Native desktop workflow; website promotes download/trial | Files, folders, masks, clipboard described | D ordered filters; reusable profiles | First-party UI help for input, filters, output, progress; native run NV |
| XnConvert | Native desktop batch application | Files/folders, reorder, drag/drop documented | D ordered actions and output setup | Product/help documentation; native run NV |
| XnSoft Convert Online | Separate free browser converter | Multiple input; two-file rows with remove controls | A shared format/quality/resize/transform | Two-file conversion completed; individual downloads and ZIP control |

**Important qualification:** Cutout.pro, Clipping Magic, and some account-gated products have lower firsthand flow depth than the leading utility comparators. They contribute entry/gate and first-party documented workflow evidence, not invented completed-job behavior. The 21-vendor count includes the 20 named priority vendors plus Clipping Magic; XnSoft's web product is the additional surface.

### 2.2 Layout and export matrix

| Product | Settings location / collection representation | Progress and results observed | Export observed | Individual / remove / retry |
|---|---|---|---|---|
| iLoveIMG | Tile collection to left, shared settings to right; main action at panel bottom | Processing then separate aggregate result screen; compression totals | Guest ZIP downloaded | Add-more visible; per-image result download and retry NV |
| TinyPNG | Upload area above compact result list; little configuration | Overall progress plus active and completed rows; aggregate savings | Guest ZIP plus per-row downloads | Failed row retained alongside good row; error-details link; retry NV |
| ImageResizer | Shared settings left; image tiles right; export at settings bottom | Upload rows initially; result page has a file table | Guest ZIP plus individual result controls | Six-file rejection retained first five uploads; retry/cancel NV |
| BIRME | Large tile area; settings right; export buttons in settings | Preview workspace retained; direct ZIP export rather than separate report screen | Guest ZIP; file and folder-save controls also present | Tile remove and per-image crop controls; failure recovery NV |
| Bulk Resize Photos | Task choices and shared settings; simpler than a catalog editor | Completion list, per-file save controls, aggregate before/after size | ZIP downloaded automatically after Start | Per-file save; processing cancellation/retry NV |
| Compressor.io | Shared compression mode above table | Name, before size, status, after size, action; totals | Guest ZIP; per-row Compare/Download | Clear-list; failure recovery NV |
| Photoroom | Sidebar with templates/position/AI tools; central grid | Account gate interrupted job before processing | Pro download label live; ZIP documented | Individual editing and selection scopes documented; retry NV |
| Clipdrop | Tile grid with add tile; top count/clear; controls below | Payment notice after selecting two, before processing | No guest result reached | Tile removal; free fallback changes selection; retry NV |
| Fotor | Operation sidebar, preset controls, central previews; top Download | Two images show common target size; contextual AI expansion promotion | Download triggers account gate | Per-image failure/export behavior NV |
| Picsart | Central grid and selection toolbar; export count at top | Two imported items and sign-in prompt | Account gate; export behind it NV | Delete selected/reset controls visible; actual retry NV |
| Watermarkly | Watermark editor followed by output-settings modal | Completion screen after processing | Download-all clicked; artifact filename NV | Individual download control; preview adjustment available |
| XnSoft web | File rows/cards and shared output controls | Both rows reached Done; input/output sizes shown | Individual and ZIP buttons; ZIP artifact not downloaded in this study | Row removal before job; retry/cancel NV |
| PicResize | Dedicated bulk uploader | Post-selection advancement not observed | ZIP promised by product page only | NV |
| Desktop products | Input list → action list → output destination | BatchPhoto documents detailed modal with count, estimates, logs, cancel | Native folders/files; BatchPhoto can preserve hierarchy | Documented controls, not firsthand execution |

## 3. Batch entry-point patterns

### 3.1 Integrated into normal utility pages

**FACT — LIVE:** iLoveIMG, TinyPNG, ImageResizer, and Compressor.io make multi-file selection possible without leaving the ordinary tool page. Their primary entry remains an upload action rather than a choice of working modes. ImageResizer additionally maintains a dedicated bulk landing page, demonstrating that integrated capability and batch SEO URLs can coexist. [S01–S03, S08]

**Single-image lesson:** the uploader can have a plural-capable implementation while remaining visually simple. A one-file visitor does not need to learn the word “batch.” The product can introduce quantity only after selection.

### 3.2 Explicit link from normal tool to a dedicated bulk tool

**FACT — LIVE:** PicResize's normal uploader includes a Multiple Pics entry, and its navigation exposes batch resizing. ImageResizer links to a bulk resizer as well as accepting multiple files normally. [S03, S07]

**INFERENCE:** a short adjacent link preserves the main single-image CTA and gives high-intent bulk visitors a route. It is less seamless if a visitor has already loaded a file and navigation drops the current session.

### 3.3 Dedicated bulk-first product

BIRME and Bulk Resize Photos lead directly with bulk processing. They do not solve discoverability on a broad single-image suite; their whole destination already sets a multi-image expectation. BIRME exposes more settings at entry, whereas Bulk Resize Photos delays its detailed settings until file selection. [S05, S06]

### 3.4 Separate professional workspace

Photoroom, Pixelcut, Fotor, Picsart, and Pixelbin emphasize catalog-style editing, templates, account infrastructure, or ecommerce operations. Login appears at different stages: Pixelcut before reaching the uploader; Photoroom and Picsart after sample selection; Fotor at download in the observed flow. [S09, S10, S13, S15, S16]

**INFERENCE:** these products sell a recurring production environment. Their account friction should not automatically be copied by a local one-off utility.

### 3.5 Desktop/API branch

remove.bg, Slazzer, and Cutout.pro promote bulk through desktop/API-related routes. Cutout.pro's web page describes batch capability while its inspected file input accepts one image; its bulk FAQ directs users to desktop/API/Shopify. The desktop setup requires registration and an API key. BatchPhoto and XnConvert are explicitly desktop workflow tools. Batch does not necessarily mean a browser grid. [S11, S12, S17, S19, S20]

### 3.6 Paid bulk queue with individual editing

**FACT — LIVE/DOC:** Clipping Magic's dedicated bulk page presents a subscription-entitlement notice before a job. Its first-party instructions describe background uploads joining a queue, editing files in rapid succession with the next image preloaded, and common default settings. This is an individual-editor queue rather than one global transformation applied blindly to a grid. Download choices include ZIP batches of up to 50 and a CSV of expiring result URLs. These are documented capabilities; no subscribed job was executed. [S22]

**INFERENCE:** this suits repeated product-photo refinement. CSV URLs and preloading are unnecessary for an initial local utility batch, but the distinction between upload count, editing queue, and ZIP count is useful.

## 4. Upload and multi-file interaction patterns

### 4.1 One uploader, quantity-driven interface

**FACT — LIVE:** on TinyPNG, selecting one file produces one row; selecting two produces two rows and aggregate totals. The one-file experience does not acquire a new mode selector. On iLoveIMG, one selected image has the same shared-settings structure as two; the count and collection grow. Compressor.io behaves similarly through result rows. [S01, S02, S08]

**RECOMMENDATION:** use quantity to select the view:

| User action | Proposed response |
|---|---|
| Select one file | Existing single-image editor and result flow |
| Select two or more initially | Batch view for the current task; retain all selected File objects locally |
| Drag multiple files onto initial uploader | Same batch view; never silently take only the first file |
| Add images after loading one | In-memory transition; retain first file and compatible settings |
| Remove all but one from batch | Keep the current batch view and settings; offer an optional single-image editor link rather than unexpectedly changing layout |
| Select unsupported files | Identify rejected files explicitly; keep valid files; explain format/animation constraints |

The last two rules are recommendations, not observed universal competitor behavior.

### 4.2 Normal-page one-image comparison ledger

This directly addresses what a visitor with **one image in mind** encounters. “Batch discoverability” refers to the inspected entry state, not a whole-site audit.

| Product | Before selecting one image | Actual one-image state / confidence | How batch becomes discoverable | Does the visitor need an upfront mode choice? |
|---|---|---|---|---|
| iLoveIMG resize | One central uploader; introductory copy mentions multiple images | One tile, count one, normal shared resize settings observed | Same input can take several; add-more after selection | No |
| TinyPNG | One drop/upload area; quantity/file-size allowance beside it | One result row, aggregate summary, download-all remains available | Stated count and automatic growing list | No |
| ImageResizer normal resize | One picker; file-size/signup note; bulk link elsewhere | Multiple normal-entry editor verified; isolated one-file editor load did not complete within observation window | Same input accepts multiple; dedicated bulk link | No at initial upload; exact one-file editor comparison NV |
| Compressor.io | One picker; shared compression mode | One row in same before/status/after result table | More selected files add rows; no new working mode | No |
| PicResize | Normal single-image source choices | Single-image input inspected; one-file processing not exercised here | Explicit Multiple Pics entry near source choices and batch navigation | A secondary route choice is available; ordinary single task remains primary |
| ResizePixel | Single upload action; sample available | Built-in single-image editor observed | No batch capability discovered in inspected flow | No; only single behavior verified |
| Slazzer | Single-image hero with samples and uploader | Actual single-image cutout result with replacement action | Bulk promoted lower on page through desktop product | No for web single task; bulk is another product route |
| Erase.bg | Single-image uploader | Current quota/account prompt interrupted output | Batch Editor banner and separate Pixelbin console | No initial mode choice; account/credit gates differ |
| Clipdrop | Normal remover advertises up to ten selected files | Two-to-one fallback verified; one-file processing then asked for login | Multiple selection produces grid and batch paywall | No initial mode choice, but free restriction appears later |
| Photoroom public resizer | Single-photo outcome marketing and app CTA | Actual ordinary one-photo editor not exercised | Batch sections/FAQ lower down and separate bulk landing routes | No required mode choice on inspected marketing page |
| Picsart normal photo editor | Single-input creative-tool page | Input inspected; ordinary one-file editor not exercised | No batch link found in inspected normal-page anchor set; separate batch page exists | No batch choice on inspected normal entry |

**INFERENCE:** the most useful lesson is the *absence of required new decisions* at normal utility entry. Batch can be communicated with plural input capability, a brief limit/helper line, or an adjacent secondary link. More elaborate batch controls should be conditional on the selected collection, not shown merely because the product supports batch.

### 4.3 Add-more as a progressive-disclosure action

iLoveIMG, BIRME, and Clipdrop show add-more controls once a collection exists. They make repeated selection possible rather than requiring every file at the first picker. Clipdrop visibly represents the remaining capacity and includes a tile to add more files. [S01, S05, S14]

**RECOMMENDATION:** after a one-file upload, a secondary **“Add images”** action is clearer than a “Batch mode” toggle. Adding files is the user's goal; the interface can handle the mode change. On the single-image result, a quiet **“Process more images with these settings”** link is a secondary discovery opportunity. This latter exact placement is a proposal; the inspected competitors more commonly promote related next tools after export.

### 4.4 Folder support is a later power feature

Photoroom's live import menu distinguishes images and folders. Its help describes nested-folder import. Desktop apps document folders and hierarchy preservation. Watermarkly provides multiple source integrations. [S09, S18–S20]

**RECOMMENDATION:** start with multiple files and drag/drop. Folder import, cloud sources, and folder-preserving output introduce browser compatibility, naming, and expectation complexity. Do not imply folder support merely because ZIP export exists.

### 4.5 Limit visibility matters

TinyPNG states a count and file-size limit at the uploader. Clipdrop states a ten-file selection capacity but exposes free single-file processing only after multiple selection. ImageResizer prominently states file size at entry but the five-file restriction was encountered on selecting six. PicResize prominently advertises its hundred-file batch allowance. [S02, S03, S07, S14]

**RECOMMENDATION:** show a compact policy line before selection and repeat it only when relevant: **“5 images per free batch. Larger batches: Batch Pass.”** This is more transparent than presenting a large upload allowance and later revealing that batch processing itself is unavailable.

## 5. Editing/workflow patterns

### 5.1 Shared operation is the utility default

**FACT — LIVE:** iLoveIMG resize applies common dimensions/percentage settings to its collection; conversion applies a common target format. ImageResizer exposes shared resize modes and output settings. Compressor.io applies a common compression mode. Bulk Resize Photos provides a common resize criterion, output format, and quality. XnSoft's web converter applies common output format, quality, transform, and resize settings. [S01, S03, S06, S08, S21]

**RECOMMENDATION:** initially support **one global operation per job**:

- Resize: width/height or percentage; aspect-ratio preservation; explicit fit behavior; no enlargement unless chosen.
- Compress: one quality/target strategy, output choice where already supported, and accurate per-file outcomes.
- Convert: one output format and quality setting; explain transparency and animation handling.

Do not put every control from all three tasks on every page. An operation-specific batch page should inherit the meaning of its single-image counterpart.

### 5.2 Overrides are useful when visual composition matters

BIRME provides common sizing plus per-image crop adjustment. Watermarkly provides shared watermark settings and individual positioning preview. Photoroom documents common edits with per-image refinement and selection scopes; Fotor and Picsart expose collection selection controls. [S05, S09, S15, S16, S18]

**INFERENCE:** overrides are justified for crop framing, subject positioning, watermark collisions, and AI cleanup. They are less essential for a straightforward conversion job.

**RECOMMENDATION:** leave manual per-image crop, mask refinement, and complex overrides out of the first utility batch test. Permit remove/retry/download per item. For mixed aspect ratios, show the chosen rule clearly and calculate each expected output before processing. A later crop batch needs previews and overrides; it is not merely resize with a new label.

### 5.3 Recipes belong to repeated work

BatchPhoto documents ordered filters, profiles, and output setup. XnConvert documents an actions pipeline and presets. Bulk Resize Photos offers automatic settings through a shareable preset URL, a lighter reuse mechanism. [S06, S19, S20]

**RECOMMENDATION:** a shareable or locally saved preset is a plausible second-stage convenience. A multi-step resize → watermark → rename → metadata → format workflow is a separate product scope. Do not make a visitor configure a recipe just to resize six pictures.

## 6. Paywall and free-limit patterns

### 6.1 Observed boundary table

| Product | Free count / capacity evidence | Where gate appears | Is useful free output preserved? | Paid reason within five seconds? |
|---|---|---|---|---|
| TinyPNG | 20 per session, 5 MB each displayed; 21st file rejected; conversion free allowance three/session in pricing | On excess file, inline row-level upgrade | Yes: allowed files continue, ZIP and individual downloads | Yes: a specific file exceeds a clear quota |
| ImageResizer | Five-file free batch in pricing and six-file live enforcement; paid 20/100 by tier | After selecting too many; notification | First five stayed in upload state; complete partial export on that excess-file attempt NV | Yes after gate; weaker disclosure before selection |
| iLoveIMG | Two guest files completed; exact current maximum not established by this flow | No paywall encountered at two | Yes, ZIP | Not evaluated at paid boundary |
| BIRME | Two guest files completed; no numeric paywall shown | None encountered | Yes, ZIP | Free product; paid boundary NV |
| Bulk Resize Photos | Two guest files completed; unlimited use claimed | None encountered | Yes, ZIP | Free product; paid boundary NV |
| Compressor.io | Two guest files completed; larger files and advanced settings marketed as Pro | Pro controls / size policy; no batch gate at two | Yes, ZIP and per-file download | Specific advanced-control/size rationale; larger count boundary NV |
| Clipdrop | Can select ten; free users must reduce selection to one in observed flow | After multi-selection, before processing | No completed guest output; one-file processing then asked for login | Yes: selected count versus free single-file processing, but late disclosure |
| Photoroom | Live workspace says up to 250; free editing versus paid batch export documented | Login after selection; Pro label on export | Preview editing described; free batch export not offered in current help | Yes for batch export; plan/quota complexity needs explanation |
| Fotor | Two-file preview worked; app capacity displayed 50 | Account gate on Download | Preview useful; guest file export not reached | Account reason clear; exact paid tier requirement NV |
| Picsart | App advertises 50; pricing distinguishes Pro 50 and Ultra 100 | Account modal after upload | Imported grid visible; download NV | Account gate clear; count/plan mismatch less clear |
| Pixelcut | Bulk marketing references up to 10,000; actual allowance enforcement NV | Account prompt before workspace | No guest batch result reached | Not enough flow evidence to judge paid export clarity |
| Erase.bg / Pixelbin | Account/credit messaging and separate batch console | Current web quota prompt and console login | Not established in this session | HD/credit reason visible; free cadence inconsistent across surfaces |
| Watermarkly | Free edition available; numeric batch cap not shown in exercised flow | Edition branding; paid removal of service watermark per pricing | Free processing/export UI reached | Yes: remove vendor branding, although unsuitable for our trust model |
| PicResize | Public batch page says up to 100 free | No gate reached | Product promises ZIP; execution NV | Not evaluated |
| XnSoft web | Two files completed; 40 MB upload notice | None encountered | Yes, individual downloads; ZIP control | No paid boundary observed |
| remove.bg / Slazzer / Cutout.pro | AI bulk/HD/credit propositions vary; browser batch count enforcement NV | Product/API/desktop or credit route | Full batch result NV | Do not infer from public marketing alone |
| Clipping Magic | No preset upload cap claimed in bulk instructions; ZIP batches up to 50 | Bulk subscription entitlement notice at entry | No paid job run | Yes: bulk is explicitly a plan feature |

### 6.2 Boundary frequency in the inspected evidence

These are deliberately **minimum observed counts**, not market shares. A product can appear in several categories. The denominator changes with the behavior; do not compare these counts as conversion effectiveness.

| Behavior | Minimum products with direct evidence here | Which products | Interpretation |
|---|---:|---|---|
| Normal utility page accepts multiple without mandatory mode selection | 4 | iLoveIMG, TinyPNG, ImageResizer, Compressor.io | Strong precedent for a lightweight normal entry |
| Completed guest batch ZIP artifact captured | 6 | iLoveIMG, TinyPNG, ImageResizer, BIRME, Bulk Resize Photos, Compressor.io | Small batch and ZIP can be free together |
| Explicit local/browser-processing claim on exercised batch product | 3 | BIRME, Bulk Resize Photos, Watermarkly | Local batch is an established trust proposition |
| Exact excess-file boundary exercised | 2 | TinyPNG at 21 selected; ImageResizer at six | Clear counts are enforceable; only TinyPNG prominently disclosed its free count at entry |
| Account gate encountered in batch entry/import/export journey | 6 | Photoroom, Pixelcut, Pixelbin, Clipdrop, Fotor, Picsart | Common among AI/creative workspaces, not required for ordinary local batch |
| Separate public batch/bulk intent URL opened | 10 | ImageResizer, PicResize, Photoroom, Pixelcut, remove.bg, Fotor, Picsart, Clipping Magic, Slazzer desktop page, Cutout.pro desktop page | Intent pages and actual editor can be separate; native routes differ from browser tools |
| Individual failed file retained with good output still accessible | 1 | TinyPNG | Strong direct partial-success precedent; other products not comprehensively failure-tested |

The separate-URL row includes desktop-oriented bulk product pages explicitly, rather than pretending all ten are browser batch editors. BIRME/Bulk Resize Photos are bulk-first homepages and are not needed to inflate that count.

### 6.3 Pricing relevant to the UX decision

These are reference offers, not a full repeat of the monetization study. Annual/non-renewing offers must not be presented as equivalent to monthly subscriptions.

| Product | Relevant paid offer / boundary | Evidence meaning |
|---|---|---|
| ImageResizer | Pro $6.99/month: 20 batch images and 50 MB files; Ultra $9.99/month: 100 and 1 GB | Pricing tier counts; five-file free enforcement also directly tested |
| TinyPNG | Web Pro and Ultra remove the free session count boundary; listed file ceilings 75 MB / 150 MB versus free 5 MB | Scale is the upsell; not ZIP alone |
| Watermarkly | $21.95 one-year access without automatic renewal; $43.95 permanent access; paid editions remove vendor watermark | A concrete one-time/non-renewing precedent, not proof of our optimal price |
| Photoroom | Batch export requires Pro/Max/Ultra in current help; ordinary export quotas and AI credits are separate | Avoid calling every batch action one simple credit charge |
| Picsart | Paid tier matrices distinguish 50 versus 100 batch items | Marketing uploader capacity and paid entitlements must be reconciled |
| Local free bulk tools | BIRME and Bulk Resize Photos produced usable free ZIP output | Strong price competition; convenience alone must be convincingly better |

**INFERENCE:** basic utility batch monetization has a tougher free competitive set than high-resolution cloud AI. A low count threshold may monetize some urgent jobs but can also encourage immediate substitution. No observed page proves that five files maximizes revenue.

## 7. Processing/progress UX patterns

### 7.1 Do not confuse upload capacity, concurrency, export quota, and credits

**FACT — LIVE/DOC:** these limits are different concepts in the inspected niche:

- **Photoroom:** live app collection capacity was 250. Current help distinguishes ordinary export allowance from batch-export entitlement: Free 100 exports/month, Pro 1,000, Max 3,000, Ultra 10,000, with free allowance issued in weekly portions. Batch export still requires Pro/Max/Ultra. Individual exported images count toward the allowance; Space/team scope and separate AI credits matter. A free ordinary-export quota is not permission for free batch export. Legacy public bulk-resize copy referenced 50 on mobile and 150 on web; that conflicts with the newer app/help and should not be repeated as the current universal limit. [S09]
- **Picsart:** public batch app copy advertises 50, while pricing distinguishes Pro 50 and Ultra 100. The guest two-file state does not establish entitlement to export 50 free files. [S16]
- **Clipdrop:** ten describes how many can be selected in the inspected tool; free processing of multiple files was blocked at two. It is not ten free processed outputs. [S14]
- **TinyPNG:** twenty is a free session allowance, five MB is per-file input size, and three free conversions/session is a separate conversion allowance. Do not present all three as one generic credit balance. [S02]
- **ImageResizer:** five/20/100 describe batch size by tier; 10 MB/50 MB/1 GB describe per-file sizes; daily premium-tool allowances are a separate dimension. [S03]
- **Clipping Magic:** its public instructions claim no preset bulk upload limit, but ZIP download is grouped into batches up to 50. These are not the same ceiling. [S22]

**RECOMMENDATION:** use only two visible concepts in the first local utility test: files in this job and a safety limit for unusually heavy files. A purchase entitlement can expand the file count. Do not add a monthly credit meter, daily quota, concurrent-processing meter, and ZIP quota to the same simple utility page.

### 7.2 Transparent list versus invisible aggregate

TinyPNG shows active/completed row statuses and overall progress. During the 21-file test, some rows were complete while others were optimizing; this looked concurrent but does **not** prove backend parallelism. Compressor.io shows clear per-file input/output/status information after processing. ImageResizer's result table exposes file-level sizes and dimensions. [S02, S03, S08]

iLoveIMG provides a simpler final aggregate screen and a large download action. It is easy to finish a successful job, but the inspected result screen provides less file-level diagnostic detail. [S01]

### 7.3 Partial success is important

**FACT — LIVE:** TinyPNG retained a successful row alongside an invalid-file error row and still exposed download-all. The failure did not discard the good result. The error-details link was visible; retry behavior was not exercised. [S02]

**RECOMMENDATION:** maintain independent item states: queued, processing, done, failed, cancelled. A failed file must not invalidate successful outputs. Show **“7 ready, 1 failed”**, permit successful ZIP download, and offer retry for failed items. Explain whether retry changes any setting. Cancellation should stop new work and preserve completed outputs.

### 7.4 Browser-side jobs need resource safeguards

BIRME's high-quality option warns about possible browser crashes, and its help recommends experimenting with small numbers for heavier AI work. BatchPhoto's native help describes count, elapsed/estimated time, logs, and cancellation; XnConvert exposes CPU-use controls. These are documented resource-management precedents, not browser-performance measurements. [S05, S19, S20]

**RECOMMENDATION:** start with sequential processing for local utility batches. Decode, process, and release one image at a time. Keep only small thumbnails and compressed output Blobs where necessary. Paid entitlement must never imply every device can process 100 enormous images safely. Use decoded-pixel and total-output budgets separately from the paid file count.

Show count progress rather than invented time estimates: **“Processing 3 of 12”** is credible without a benchmark. Do not show a fake percentage for a step whose duration is unknown.

## 8. Export/download patterns

### 8.1 What actually downloaded

| Product | Two-file result / artifact |
|---|---|
| iLoveIMG compression | `iloveimg-compressed.zip` |
| TinyPNG | `tinified.zip` |
| ImageResizer | `resized-images.zip` |
| BIRME | `birme-512x512.zip` |
| Bulk Resize Photos | `BulkResizePhotos.com.zip`, initiated automatically after Start |
| Compressor.io | `compressor.zip` |
| Watermarkly | Completed download screen and download-all action reached; filename not captured |
| XnSoft web | Both files done; individual downloads and ZIP button visible; ZIP artifact not captured |
| PicResize / Photoroom | ZIP described by product/help pages; not downloaded firsthand |

These filenames identify the observed synthetic jobs; they are not promises about every operation or future release.

### 8.2 Export placement

- TinyPNG and Compressor.io keep per-file download actions near result rows and place download-all near summary controls.
- iLoveIMG uses a dominant download CTA on a separate result screen and offers next tools afterwards.
- ImageResizer uses a prominent download-all action plus a file table on a dedicated results URL.
- BIRME lets users export directly from the configured workspace without a separate success page.
- Watermarkly uses an output-settings modal before generating results.
- Photoroom's current help describes a ZIP export from the batch editor and says batch items are not automatically saved as individual designs. [S01–S03, S05, S08, S09, S18]

### 8.3 Recommended export contract

**RECOMMENDATION:** ZIP is the primary batch result; individual downloads remain accessible. Keep ZIP included in the free small batch. Label the number of successful files inside it. Failed files do not receive empty entries. Preserve recognizable base filenames, change the extension to match output, and deterministically handle collisions. Exact naming rules should be disclosed in advanced options, not required before every job.

Avoid automatic download as the only mechanism on mobile: browser behavior and user expectations vary. Provide a persistent Download ZIP button and a visible completion message. Folder output is a later enhancement; it is not necessary for a credible first batch experience.

## 9. Account/privacy patterns

### 9.1 Guest access and gate placement

**FACT — LIVE:** useful guest utility batches completed across the six ZIP comparators above. BIRME, Bulk Resize Photos, and Watermarkly explicitly claim local/browser processing. Photoroom, Pixelcut, Picsart, Fotor, and Pixelbin exposed account gates at different stages of the batch journey. [S01–S03, S05, S06, S08–S10, S13, S15, S16, S18]

**INFERENCE:** anonymous processing is a credible niche expectation. Requiring an account for a local five-file resize would add friction beyond several established alternatives.

### 9.2 Local versus web is not the same

TinyPNG's help says uploaded files can be retained for 48 hours; an in-browser interface is therefore not evidence of local processing. ImageResizer's different pages state different deletion windows: six, eight, and 24 hours appeared across inspected surfaces. Do not normalize those into one guessed policy. BIRME, Bulk Resize Photos, and Watermarkly make explicit local-processing claims. [S02, S03, S05, S06, S18]

Slazzer's desktop page combines offline wording with instructions involving an API key. That is insufficient to establish a genuinely offline AI pipeline. A downloadable app can still call a cloud API. [S12]

### 9.3 iloveimg.fun implications

**RECOMMENDATION:** the same local-processing promise should apply to single and batch. Payment may require a checkout/entitlement endpoint, but image bytes need not leave the device. Separate these explanations:

- Image processing: local.
- Payment: handled by payment provider.
- Purchase restore: depends on the eventual license approach.
- History: session-only initially; no implied cloud storage.

Do not call a client-only flag secure entitlement enforcement. Durable purchases normally need a signed license, hosted entitlement service, or equivalent verification. Customer accounts are optional; purchase restoration is still a real design requirement. A payment flow should not demand image access.

## 10. Mobile patterns

### 10.1 Direct responsive observations

| Product | What was observed at 390 × 844 | Limitation / lesson |
|---|---|---|
| iLoveIMG resize | Two selected images retained; no horizontal body overflow; add-more visible; main resize action visible near bottom | Compact action area is valuable; real-device large jobs NV |
| TinyPNG | Two results fit a stacked list; uploader language adapts from desktop dropping to uploading; same displayed free count/file limit | Lists transfer well; no evidence of a lower mobile quota |
| BIRME | Tiles/settings stack; ZIP and file-download controls appear much farther down page | Desktop-rich settings create substantial scrolling; do not copy all controls at once |
| Bulk Resize Photos | Choose-images entry stays simple; detailed settings and full-width Start are lower down the page | Straightforward but action discoverability requires attention |
| Fotor | Two-image state retained; body width matched viewport; compact upload/count and long preset/control content | Presence of mobile layout does not establish successful guest export or easy control reach |

Other products' mobile batch UI was **not directly emulated in this study**. Native mobile links and responsive marketing pages are not evidence of a completed mobile batch job.

### 10.2 Recommendation

Use a compact list, not a desktop thumbnail wall. Show filename, status, and a small thumbnail; expand dimensions/bytes on demand. Put shared settings in a collapsible section. Keep count and primary action in a compact sticky footer that respects safe areas and does not obscure list controls. Reuse the current site's mobile full-screen convention when appropriate, with explicit Back and Add images actions.

Do not impose a lower paid entitlement merely because the viewport is narrow. Instead, explain resource limitations when decoded dimensions or accumulated output size justify them. Start sequential processing and offer smaller job splits. If backgrounding interrupts work, report it honestly; do not promise a cloud-like job will continue after closing the page.

## 11. SEO URL/content patterns

| Product | Normal versus batch URLs observed | Positioning / distinctness |
|---|---|---|
| iLoveIMG | `/resize-image`, `/compress-image`, `/convert-to-jpg` | Normal pages describe multiple-image capabilities; batch is part of core task intent |
| TinyPNG | Main compressor homepage | Single and multiple compression intent served together |
| ImageResizer | `/` plus `/bulk-resize` | Similar uploader/editor capability, separate bulk intent landing page |
| PicResize | `/` plus `/en/batch` | Normal entry offers explicit link to distinct bulk upload page |
| BIRME | Homepage | Whole product is bulk-first; title explicitly targets multiple-image resizing |
| Bulk Resize Photos | `/en` | Bulk-first product and task settings, not a broad authenticated suite |
| Photoroom | `/batch`, `/tools/image-resizer`, `/tools/bulk-resize-images`, app `/batch` | Public intent pages separate from account workspace; some quota copy conflicts with current app/help |
| Pixelcut | `/bulk` | SEO/product page leads to account-based editing |
| Fotor | `/batch-photo-editor/` → `/apps/batch/` and task subroute | Public benefit page and actual app differ |
| Picsart | `/batch-photo-editor/` → `/batch/` | Product landing page and editor are distinct |
| Clipdrop | `/remove-background` | Normal tool accepts multiple; payment boundary exposed in collection state |
| Watermarkly | Homepage + embedded `/app/watermark/` | Tool and batch proposition coexist; app embedded in content page |
| remove.bg / Slazzer | Bulk feature/desktop pages separate from single web tool | Automation/Desktop/API intent separated from one-photo use |

**FACT — LIVE:** these pages were publicly reachable with tool/marketing content. **INFERENCE:** public content and dedicated paths support SEO intent targeting. This study did not audit robots directives, canonicals, indexing, search rankings, or duplication quantitatively. Do not call a URL confirmed indexed solely because it loaded.

**RECOMMENDATION:** create useful operation-specific landing pages only if their actual experience and content support that intent: `/batch-resize`, `/batch-compress`, `/batch-convert`. Share the component and operation configuration. A small `/batch-image-tools` hub can explain choices and link to them; it should not be the only route for every search intent. Avoid numerous thin aliases that differ only in headings.

Existing single-image pages should continue serving their original queries and can mention multi-file capability briefly. Do not rewrite every title to emphasize bulk or push the single-image CTA down the page.

## 12. Pattern taxonomy

| Pattern | Competitors / evidence | Strengths | Weaknesses | SEO / conversion implications | Complexity and trust | Fit for iloveimg.fun |
|---|---|---|---|---|---|---|
| A — Multi-file inside normal tool | iLoveIMG, TinyPNG, ImageResizer, Compressor.io | No upfront mode choice; smooth single-to-multiple journey | Requires careful view transition; crowded UI if all controls always exposed | Existing task intent retained; batch intent can be mentioned or given landing routes | Medium integration here; high trust with transparent limits/local processing | **Strong target UX** |
| B — Normal tool with paid batch boundary | Clipdrop; ImageResizer/TinyPNG at larger counts | Paywall tied to visible quantity | Surprise if free restriction not disclosed until selection | High-intent action creates a concrete upgrade moment; late surprise can drive exits | Medium; trust depends on disclosure and usable fallback | **Suitable only with clear small free allowance** |
| C — Dedicated bulk tool/page | BIRME, Bulk Resize Photos, PicResize; ImageResizer also | Clear batch intent; single tools stay simple | Context switch; may require file reselection | Dedicated bulk search targeting; weak discovery if buried in footer | Medium new view, least disruption to existing flows | **Strong initial experiment; use soft links** |
| D — Authenticated batch workspace | Photoroom, Pixelcut, Pixelbin; Fotor/Picsart gates | Catalog refinement, templates, repeated production | Account friction; many unrelated tools; ongoing product scope | Fits ecommerce/repeat users better than casual one-file SEO arrivals | Large if history/teams/cloud included; privacy model changes if uploading | **Defer** |
| E — Desktop/offline workflow | BatchPhoto, XnConvert; remove.bg/Slazzer desktop routes | Files/folders, recipes, large-job control | Installation, licensing, updates; desktop does not guarantee offline AI | Higher-intent downloads; less immediate utility completion | Large distribution scope; local trust possible only if true | **Not first experiment** |
| F — AI queue with quota/credits | Clipdrop, remove.bg, Slazzer, Cutout.pro; Photoroom AI allowances | Compute-linked willingness to pay; visual result can explain value | Credits, HD tiers, accounts, network delays | Stronger economic rationale for cloud AI than commodity resizing | GPU/API costs if cloud; local model capacity still device-dependent | **Separate later experiment** |

**INFERENCE:** A/C address a quantity problem; D/E address repeated production; F addresses costly or premium computation. Mixing all three problems in the first paywall makes value harder to understand.

## 13. What competitors do best

1. **TinyPNG: one image remains lightweight.** Automatic processing, a compact result row, total savings, and ZIP for a completed collection avoid a new editing mode. Partial failures remain visible instead of destroying the job. Best reference for batch compression results. [S02]
2. **iLoveIMG: familiar task plus visible collection.** The main operation stays recognizable, and add-more expands the job. Best reference for shared resize/convert settings and obvious final download. [S01]
3. **ImageResizer: normal and bulk intent can share an editor.** Dedicated SEO entry does not require a separate processing concept. Its file table makes outputs concrete. Improve on its late free-count disclosure. [S03]
4. **BIRME: composition-sensitive overrides.** Per-image crop capability is useful when shared dimensions alone would crop badly. It is a later reference for batch crop, not a reason to expose every setting initially. [S05]
5. **Bulk Resize Photos: local batch can be anonymous and direct.** It demonstrates a focused shared-setting job and usable ZIP without account infrastructure. This raises the value bar for a paid equivalent. [S06]
6. **Photoroom: explicit scope and selection model.** Current help distinguishes global changes, selected items, and individual refinement. Its live Pro export label makes entitlement visible. Account and template machinery are unnecessary for initial commodity utilities. [S09]
7. **Watermarkly: output choices delayed until export.** A separate output-settings step accommodates naming, format, and metadata without front-loading every choice. Its service-watermark monetization is a different trust decision. [S18]
8. **BatchPhoto: deliberate progress/failure design.** Its documented progress dialog and logs show what sustained jobs need. Browser utilities can adopt clear state and cancellation without a desktop-style wizard. [S19]

## 14. Common bad patterns and what not to copy

These are observations or product-fit concerns, not claims about competitor intent.

| Pattern | Evidence / issue | Why to avoid at iloveimg.fun |
|---|---|---|
| Advertise multi-upload without clearly stating free processing restriction | Clipdrop allows a ten-file selection, then shows free single-file restriction | Makes selection feel like sunk effort; disclose small free boundary before selection |
| Conflicting limits across pages | ImageResizer's bulk copy versus current free/paid counts; Photoroom public legacy limits versus current app/help | Users cannot predict whether their job will work; one source of truth needed |
| Hide a count restriction until files are selected | ImageResizer six-file test | Clear after the gate, but avoidable surprise |
| Login interrupts a trivial task | Several AI/catalog apps gate before or after import | Credible for cloud workspace products; excessive for anonymous local resize/compress |
| Add a vendor watermark to normal free output | Watermarkly monetization model | Changes the output users came for; poor fit with existing trust positioning |
| Dense sidebar of unrelated AI/creative tools | Fotor and workspace-style suites | Increases visual load for a single utility task |
| Settings push Start far below mobile viewport | BIRME and Bulk Resize Photos responsive observations | Main action becomes harder to find; collapse advanced controls |
| Treat archive download as premium regardless of free output allowance | Not a dominant boundary among tested utilities | Six guest ZIP precedents weaken the justification; users expect complete small jobs |
| Call a browser interface local without evidence | Cloud compression/AI tools often look browser-native | Trust depends on data flow, not page appearance |
| Destructive native output options | BatchPhoto documents source-deletion capability | An unnecessary risk for a simple utility product; never copy by default |
| Create a batch workspace that requires setup before any useful result | Mature catalogs and recipe apps are richer by design | The one-off visitor should not learn folders, projects, brands, teams, and recipes to resize files |

**RECOMMENDATION:** do not copy mature-suite upsell density, fabricated urgency, account gates for ordinary downloads, hidden recurrent billing, or claims that paid access guarantees safe unlimited local processing.

## 15. iloveimg.fun options comparison

### 15.1 Definitions

- **A: existing task pages gain progressive multi-file capability.** Same uploader; one file keeps current UI; multiple files reveal a dedicated batch view inside the same task shell. This is not “make every current editor control multi-image.”
- **B: public shared Batch Mode/workspace.** A visible generic workspace with operation selection, collection management, and potentially several tools. Auth/history are optional, but the user must understand a broader working environment.
- **C: dedicated task-specific batch pages.** Separate resize/compress/convert routes using the same internal batch component. Existing pages softly link to them. A hub is optional. This is not three independently maintained batch applications.

Scores are **RECOMMENDATION / judgment**, not measured competitor metrics. All axes use **5 = most favorable**, including engineering simplicity and safety to existing single-image conversion. Weighted score emphasizes user clarity, SEO, consistency, and conversion safety. Expandability is not allowed to dominate the simple-task goal.

| Criterion | Weight | A existing pages | B workspace | C dedicated pages |
|---|---:|---:|---:|---:|
| User clarity | 15% | 5 | 3 | 5 |
| Discoverability | 10% | 5 | 3 | 3 |
| SEO fit | 15% | 4 | 3 | 5 |
| Monetization clarity | 10% | 4 | 4 | 4 |
| Mobile UX potential | 10% | 4 | 3 | 4 |
| Engineering simplicity in current repository | 10% | 2 | 2 | 4 |
| Consistency with existing simple utility positioning | 10% | 5 | 2 | 4 |
| Ability to expand later | 5% | 4 | 5 | 4 |
| Safety to current single-image conversion | 10% | 4 | 2 | 5 |
| Competitor precedent in this niche | 5% | 5 | 4 | 4 |
| **Weighted score / 5** | **100%** | **4.20** | **2.95** | **4.30** |
| **Initial rollout ranking** | | **2** | **3** | **1** |

The small C-over-A difference is not proof of superior conversion. A wins seamless discoverability; C wins initial separation of risk and intent. A is the stronger eventual integrated experience if implemented without increasing the one-file UI's weight.

### 15.2 Five-second willingness-to-pay screen

| Proposed paid capability | Would a one-off visitor immediately understand the value? | Decision |
|---|---|---|
| Process 40 images in one operation, download ready ZIP | Usually yes: avoids repeating the same task | Best utility batch test; validate versus free competitors |
| ZIP for three images already processed | Weak: looks like a convenience withheld after doing the work | Include with free small batch |
| Generic Pro workspace | Weak without a recurring job or specific outcome | Downgrade |
| Complex recipes/history/team seats | Weak for an ordinary SEO visitor | Defer |
| Batch watermark on 80 product photos | Yes for the relevant merchant; narrower audience | Plausible second workflow after utilities |
| Batch background removal at genuine high quality | Yes if preview demonstrates quality and useful output | Separate quality/compute validation; not assumed cheap |
| Larger dimensions as an arbitrary paywall | Weak if existing free support is removed | Avoid degrading normal single-image limits |

## 16. Recommended UX architecture

### Direct answers to the ten product questions

1. **Where should resize/compress/convert batch live?** Target: existing task pages can accept multiple files and display task-specific batch views. Initial test: separate `/batch-resize`, `/batch-compress`, `/batch-convert` pages with one shared engine and soft entry from normal pages. Evidence supports both integrated capability and dedicated SEO entry; it does not support a mandatory dashboard.
2. **Same uploader, toggle, or Add more?** Same uploader should ultimately accept multiple files. No mandatory toggle. After one selection, an Add images action transitions in memory. Dedicated first-version links must be explicit about reselection until that handoff exists.
3. **Universal or separate URLs?** Hybrid: distinct task-specific URLs plus an optional lightweight `/batch-image-tools` hub. Avoid a universal tool that requires choosing an operation even after arriving from a “batch compress” query.
4. **What should a one-file user see?** One quiet uploader hint and, after selection, a secondary Add images action. A post-export reuse link is supplemental. Keep the existing primary CTA, settings, and download intact. Batch should be discoverable without becoming a compulsory decision.
5. **What should a six-plus-file user see?** Accept the selection into a local preview, show all files and count, then clearly offer larger-job purchase or a complete free subset. Do not begin a paid-only job and surprise the user at ZIP. Never silently drop the sixth file.
6. **Global operation, workflow, or per-image overrides?** One global task initially. Per-item remove/retry/download. Overrides for visual composition later. Recipes deferred.
7. **Results display?** Compact table/list for compress/convert; small thumbnail cards with dimensions for resize configuration; common list-style result layer with total summary and per-item details. A huge before/after gallery is unnecessary for successful format conversion.
8. **Lowest credible complexity?** Multiple selection → shared task settings → explicit count boundary → sequential job progress → useful partial results → ZIP and individual downloads. No account, history, folders, recipes, integrations, or teams required for processing.
9. **What not to copy?** Late hidden gates, free-output watermarks, artificial HD restrictions on local utilities, dense unrelated tool sidebars, login before a small local job, conflicting quotas, and thin SEO aliases.
10. **What changes on mobile?** Compact list, collapsible settings, reachable primary action, sequential processing, realistic resource messages, no reliance on hover or automatic downloads. Entitlements stay consistent; device safety limits are separate.

### One-file complexity budget

**RECOMMENDATION:** before upload, introduce at most one understated secondary line/link. After uploading one file, introduce at most one secondary Add images action. Do not introduce a count dashboard, pricing table, Pro banner, batch preset selector, or ZIP panel into that one-file state.

A single-file visitor should be able to ignore batch completely and still complete the task using the same primary actions. The usefulness of the hint is discoverability; no experiment should measure only upgrades while ignoring single-image export completion.

## 17. Recommended desktop flow

### 17.1 Normal single-image arrival

1. Page H1 and task explanation remain task-specific.
2. Main Select image control remains visually dominant. Small helper copy mentions multiple-image capability once that capability truly exists.
3. One selected image opens the existing focused editor. Add images is secondary, separate from replacement/open-another behavior.
4. Normal export produces the existing result. The batch reuse link is subordinate to Download.

### 17.2 Multi-file arrival or transition

1. Keep all File objects locally and identify supported/rejected items.
2. Show a compact collection with count, filename, dimensions, remove, and Add images.
3. Present only current task settings in a right panel; on narrow desktop widths let the panel stack cleanly.
4. Calculate expected dimensions/format and show an example or selected thumbnail. Settings explicitly apply to all files.
5. If count is within free allowance, primary action includes count: **“Resize 4 images.”** If larger, show the larger-job choice before processing.
6. During processing: overall count, per-item status, stop control, and explanation that the tab must remain open. Disable incompatible settings changes until job completion or explicit restart.
7. Results: success/failure count, aggregate byte savings for compression, output dimensions where relevant, Download ZIP, individual downloads, failed-item retry.
8. Keep settings available for another run. A settings change invalidates old previews/output clearly; never label stale output as newly processed.

**RECOMMENDATION:** avoid a separate export modal for ordinary resize/convert unless it contains necessary decisions. Format and quality already chosen in settings need not be requested again. Filename pattern and optional metadata behavior can remain advanced options.

## 18. Recommended mobile flow

1. Normal one-file flow remains the current focused experience.
2. Multi-file selection is available through the system picker where supported. Drag/drop copy should not dominate touch entry.
3. In batch view, show count and a short file list first; settings collapse into a named section.
4. Limit thumbnail resolution and lazy-render long lists.
5. Use a compact footer for Process/Download, with count and Back; respect browser safe area.
6. Keep progress visible as a status line; expand per-file failures. Do not require scrolling through 100 previews to reach Download.
7. Require a user download tap and keep the ZIP action available afterwards.
8. If the job exceeds a resource estimate, explain which files make it large and offer splitting or removing files. Do not reinterpret a paid count entitlement as a performance guarantee.

**INFERENCE:** the inspected mobile utility sites show that batch can remain available, but they also show the cost of stacking all desktop controls. A deliberate mobile layout is preferable to shrinking a catalog grid.

## 19. Recommended free → paid transition

### 19.1 Concrete first experiment

**RECOMMENDATION — unproven commercial hypothesis:** test a one-time larger-batch unlock after the free batch UX exists. Proposed working name: **Batch Pass**. Cover resize, compression, and format conversion with the same entitlement. Do not create three subscriptions.

**Free:**

- Existing single-image tools and current supported dimensions/formats.
- Up to **five files per batch**, all processed locally.
- Shared task settings, per-file results, individual downloads, ZIP.
- Usable complete output with no watermark.
- Remove invalid files and retry failed items without requiring payment.

**Paid test:**

- Up to **100 files per job**, subject to device/resource safeguards.
- Same local processing and output quality; the value is scale and reduced repeated work.
- No compulsory subscription and no image upload requirement.
- Purchase restore designed explicitly before sale; account creation optional if a secure alternative is feasible.

Do not lower an existing free single-image capability to manufacture the paid boundary. Do not charge for “higher quality” if the same local algorithm is being used with a different count.

### 19.2 Exact six-plus selection interaction

Keep the selected set visible. Example proposed notice:

> 12 images selected. Free batches include 5 images and ZIP download. Process all 12 with Batch Pass, or choose 5 for a free batch.

Primary paid action: **“Process all 12 — Batch Pass.”** Secondary: **“Choose 5 free.”** The free choice must be complete and easy to find. It should not secretly discard the remaining files. Let users choose a subset or clearly show which subset is selected. Remaining items stay visible as not processed.

Do not start processing the first five without agreement if doing so would confuse the job's state. A preview is local thumbnails and expected output, not a fake completed transformation. If sample output is offered, explain exactly which file was processed.

### 19.3 Suggested price options and validation

The broader pricing research is in `reports/image-tools-monetization-competitive-research-2026-10-07.md`. The current flow evidence adds a caution: multiple credible local tools offer free ZIP batch results.

| Test option | Model | Rationale / limitation |
|---|---|---|
| **$4.99 short-duration Batch Pass** | One-time, explicitly scoped access period such as seven days | Concrete fit for an urgent one-off job; access period must be disclosed; restoration and expiry need implementation |
| **$9.99 permanent utility-batch unlock** | One-time license for these named local utilities | Simple to understand; below observed mature utility subscription entry annual cost and Watermarkly permanent license; no promise of all future AI tools |
| **Free batch pilot before paid offer** | No payment initially; measure usage and completion | Best if checkout/licensing would otherwise dominate effort; validates workflow demand but not willingness to pay |

The first two prices are **suggested experiment prices**, not competitor prices or validated demand. Watermarkly's permanent/non-renewing offers support the model's existence; ImageResizer supports a count-based paid boundary. Neither proves $9.99 will convert for iloveimg.fun. A permanent license has support and product-maintenance obligations even without server compute.

**Preferred order:** validate a small complete local batch experience and discovery; then test the $9.99 named utility unlock against a $4.99 time-scoped pass. Do not offer both until the choice itself proves useful. No arbitrary credit pack for local resize/compress is recommended; credits imply a consumable resource that this pipeline does not naturally have.

### 19.4 Research-only experiment specification

Measure single-image upload-to-download completion, time to first useful result, multi-selection rate, Add images usage, free-batch completion, count distribution, upgrade view/checkout/purchase rates, ZIP success, job failure by decoded pixel load, and abandonment after the limit notice. Do not log image contents or filenames into analytics. Evaluate single-image completion separately so batch discovery does not conceal damage to the core funnel.

Traffic and baseline data are needed before choosing numeric success targets. This report does not invent conversion rates, revenue, or sample sizes.

## 20. Repository feasibility notes

### 20.1 Current architecture — read-only facts

Paths below are relative to `/Users/raghavsharma/Documents/iluvimg`.

| Existing primitive | Observed behavior | Batch implication |
|---|---|---|
| `src/components/ToolPage.astro:113` | Dispatches task definitions to FormatConverter, transform, portrait-AI, or ImageEditor; title/content frame surrounds React island | Dedicated batch routes can reuse page framing, but require a new view/dispatch path |
| `src/pages/[slug].astro:13` | Static paths generated from indexable tool definitions | Operation-specific batch SEO pages fit the routing pattern; content/validation need explicit additions |
| `lib/tools.ts:16` | Typed tool kind/operation/configuration; no batch operation in current union | Cannot add a new arbitrary batch operation without updating definitions/validation/dispatch |
| `components/editor/UploadZone.tsx:7` | Callback accepts one File; drop handler at line 42 takes the first dropped file | Current drop behavior is not batch-capable; collection acceptance and messaging must change |
| `components/editor/ImageEditor.tsx:793` | File selection reads first file; editor stores one image/source/result | Adding `multiple` alone would silently lose files; batch needs an independent collection controller |
| `components/editor/ImageEditor.tsx:1689` | Upload can be embedded; post-upload editor is a fixed full-viewport layer | An Astro-only batch link outside the island may be hidden after upload; transition controls need to live inside visible React UI |
| `components/editor/TaskToolbar.tsx` | Existing open-another action is replacement-oriented | Add images must be a separate action; do not silently change the meaning of replacement |
| `components/editor/ResultStage.tsx:8` | One result prop; one preview Blob URL; one download; cleanup on change/unmount | Good single-item display/data concepts; no batch list, queue, aggregate result, or archive state |
| `components/FormatConverter.tsx:153` | Separate single-source controller; first file from picker and drop at line 262 | Converter integration needs its own transition or shared wrapper; changing ImageEditor alone is insufficient |
| `components/FormatConverter.tsx:291` | Result/settings are full-screen on mobile, embedded/static on large screens | Existing responsive treatment differs from ImageEditor; batch should define one consistent responsive contract |
| `lib/resize.ts:334` | Browser resize pipeline and calculation helpers; max dimension constant 16,384 | Reusable operation; batch queue/resource limits still missing |
| `lib/compress.ts`, `lib/export.ts`, `lib/render.ts` | Browser image-processing/export primitives already exist | Avoid a server service for utility batch; reuse operation functions with independent item state |
| FormatConverter's conversion handler and format helpers | Encoding orchestration is partly inside component rather than one batch-ready job function | Extract/reuse pure conversion operation later; don't duplicate encoder behavior in three views |
| `lib/analytics.ts:6` | Existing typed events cover upload/export/result/download and related tools | Batch discovery, counts, queue, limit, and purchase events not currently modeled |
| `package.json` | Astro/React static site; no ZIP/payment/auth/database package in listed dependencies | Archive and entitlement infrastructure would be new work; image processing need not become server-side |
| `astro.config.ts:50` | Static output | Client-side batch fits; a verified paid entitlement needs a separate suitable service or endpoint |
| `mcp-app/tools/batch-transform.mjs` | Existing server/Node batch transform uses Sharp and a bounded input set | It is not a browser batch UI primitive. Do not route private browser files into it just because it exists |

These observations describe the current code, not implemented changes. No source modification or application test was performed.

### 20.2 Top three patterns mapped to the repository

| Pattern | What can be reused | What is missing | Complexity | Client-side / backend / account | Main disruption risk |
|---|---|---|---|---|---|
| **C: dedicated focused batch pages** | ToolPage frame, static routing/config conventions, browser resize/compress/export, format helpers, analytics conventions | Shared BatchProcessor island, file collection, task adapters, queue, ZIP, aggregate results, responsive UI, distinct SEO content | **Medium** for useful free resize/compress; conversion adds extraction work; payment separate | Image processing fully client-side; no auth/DB/server/GPU required for utility processing; paid entitlement requires verification service/design | Lowest risk to current single-image controllers; weaker handoff if navigation requires reselection |
| **A: progressive multi-file within normal pages** | Same primitives plus existing picker/editor/result visual language | Shared selection/controller wrapper across ImageEditor and FormatConverter, in-memory handoff, separate replacement/add actions, batch view branch, preserved settings, viewport behavior | **Medium–large** integration, not a tiny input-attribute change | Client-side processing possible; same payment caveat; accounts optional | Accidental changes to one-file state, focused controls, and full-screen editor behavior |
| **B: generic public workspace** | Shared batch engine can reuse all operations; ToolPage can host entry | Operation switcher, generic settings schema, context preservation, selected-item scopes; recipes/history if included | **Large** if genuinely richer; a simple local selector is medium but still a broader UX | Local base possible; cloud history/teams/auth/DB only if explicitly added; no GPU for utility ops | Broad controls weaken focused pages; more state and product surface to maintain |

**INFERENCE:** the repository makes **processing reuse relatively cheap and collection UX relatively new**. This is why dedicated pages are an inexpensive isolation boundary, while a seamless same-uploader transition is more integration work. The latter still deserves consideration because competitors show its clarity; engineering cost alone is not the recommendation criterion.

### 20.3 Recommended paid feature feasibility

| Feature | Existing support | Actually missing | Complexity | Infra/account needs | Architecture economics |
|---|---|---|---|---|---|
| Larger batch resize | `lib/resize.ts`, dimension/preset logic, export result shape | Collection, item decode lifetime, shared config, queue, results, ZIP | **Medium** | Client-side; no server/GPU/auth/DB for operation | Cheap per-job infrastructure; memory risk comes from decoded pixels, not count alone |
| Larger batch compression | `lib/compress.ts`, bytes/savings concepts in ResultStage | Independent item jobs, totals, errors, resource control, archive | **Medium** | Client-side; payment verification separate | Existing compression logic helps; accurate success/savings reporting required |
| Larger batch conversion | Existing converter/format behavior | Reusable conversion job extracted from single controller; collection and result layer | **Medium** | Client-side; no image backend/GPU | Some orchestration extraction needed; format-specific failures must remain visible |
| ZIP export within allowed batch | Output Blobs and filenames already conceptually available | ZIP library/worker strategy, collision naming, output budget, download state | **Small–medium** | Client-side; no account/server required | Low server cost; output accumulation can consume browser memory; recommend free inclusion |
| One-time named utility unlock | No existing paid entitlement primitive identified | Checkout, verified entitlement, restore/recovery, license scope, expiry if short pass | **Medium**, potentially comparable to initial batch UI | Payment provider/service; backend or hosted equivalent for robust verification; customer account optional | Local operations keep compute cheap, but licensing/support is not zero-cost |
| Batch watermarking, second workflow candidate | General render/editor text/image concepts may help | Dedicated global placement, scaling, per-image preview, export queue; robustness research | **Medium–large** | Client-side possible; no GPU | Useful higher-intent niche; not interchangeable with existing general drawing UI |
| Batch background removal, deferred | Local portrait-AI tools/model dependencies already exist | Batch-safe inference lifecycle, scheduling, subject quality, memory/recovery, output previews | **Large** relative to ordinary batch | Can potentially remain local; server/GPU only if choosing cloud; accounts not inherent | No cloud compute does not mean cheap browser performance; validate before promising large paid jobs |

The watermark row is an exploratory second workflow, not an implementation finding that a complete watermark primitive already exists. API access, desktop distribution, teams, cloud history, advanced recipes, and GPU-backed AI are not recommended first batch monetization features.

### 20.4 Resource and correctness requirements

- The 16,384 edge ceiling is not a safe batch budget. A 16,384 × 16,384 RGBA surface alone is approximately 1 GiB before additional buffers. This is arithmetic, not an observed browser allocation benchmark.
- Use decoded pixel area and concurrent surfaces, not only source file MB.
- Existing Blob URL cleanup is a useful pattern; batch must clean every thumbnail/output lifecycle.
- Preserve file extension/MIME agreement and per-format transparency semantics.
- Do not market metadata removal unless every success path actually re-encodes or strips it. Any original-file pass-through must be handled explicitly.
- Animation/vector expectations need explicit rules; existing single-tool caveats should carry through.
- Existing analytics should gain counts and outcomes without transmitting filenames/images.
- A separate route cannot preserve File objects merely by putting a Blob URL in a query string. Use a deliberate in-memory controller, explicit reselection, or a carefully designed local persistence mechanism; do not invent seamless transfer where none exists.

## 21. Open questions before implementation

These are decisions to settle after research, not requests to stop this report.

1. **Demand distribution:** how many existing visitors want two–five, six–20, or 20-plus files? Use consent-appropriate event counts, not image contents.
2. **Actual paid value:** will users buy a local batch convenience when BIRME/Bulk Resize Photos are free? A paid-intent test must include this competitive reality.
3. **Initial rollout:** isolated dedicated pages or immediate in-memory transition? C reduces current-flow risk; A better handles discovering batch after one upload.
4. **Resource policy:** safe decoded-pixel/output limits and sequential scheduling need real-device validation before any advertised large-job promise.
5. **Resize semantics:** exact dimensions, fit, fill/crop, and percentage need unambiguous mixed-aspect behavior. Defaults must not unexpectedly distort images.
6. **Compression contract:** target size may be unattainable for some images. Report those per item rather than falsely declaring the whole batch successful.
7. **License scope and restoration:** named utility license, permanence or duration, device handling, refunds, and purchase recovery must be clear.
8. **Mobile continuity:** what happens when the tab is backgrounded or closed? Do not imply server-style persistence for local work.
9. **Archive budget:** how large may the ZIP become before suggesting splitting or individual downloads?
10. **Single-image guardrail:** what reduction in existing export completion would invalidate a more prominent batch CTA? Decide from baseline data rather than guessing.
11. **Search content:** each batch page needs meaningful task guidance and a functioning bulk experience; do not publish copied thin landing pages.
12. **AI separation:** is later background removal genuinely local, high-quality, and batch-safe? Keep that decision separate from ordinary utility batch pricing.

### Final recommendation, with confidence

**High confidence:** no compulsory mode decision before upload; progressive quantity-driven UI; preserve the current one-file path; shared operation first; transparent limits before processing; usable small batches with ZIP; local privacy continuity.

**Moderate confidence:** focused dedicated batch pages are the least disruptive initial vehicle here, with eventual same-uploader integration and shared internal engine. The evidence supports the UX direction; relative conversion performance is not measured.

**Low/unvalidated confidence:** five free files, 100 paid files, and $4.99/$9.99 offers. These are concrete experiments to validate, not facts established by competitor adoption.

## 22. Sources and date checked

All sources below were checked **2026-10-07**. Live means opened in Cloud Browser; docs means first-party page read, not desktop/authenticated behavior executed. No search snippet alone supports a recommendation. Some initial short-load/guessed-route attempts failed; corrected URLs and longer-load observations take precedence.

| ID | Product | Direct first-party URLs | Evidence type / qualification |
|---|---|---|---|
| S01 | iLoveIMG | https://www.iloveimg.com/resize-image · https://www.iloveimg.com/compress-image · https://www.iloveimg.com/convert-to-jpg | Live one/two-file selection, shared settings, compression result and ZIP; session result URLs are ephemeral |
| S02 | TinyPNG / Tinify | https://tinypng.com/ · https://tinify.com/pricing/web | Live one/two-file/21-file/invalid-file flows, ZIP, mobile; pricing/help limit and retention statements |
| S03 | ImageResizer | https://imageresizer.com/ · https://imageresizer.com/bulk-resize · https://imageresizer.com/image-compressor · https://imageresizer.com/image-converter · https://imageresizer.com/pricing | Live multi-upload editors, six-file gate, resize result and ZIP; price/count matrix; deletion-policy differences |
| S04 | ResizePixel | https://www.resizepixel.com/ · https://www.resizepixel.com/edit?sample=true · https://www.resizepixel.com/edit/ | Live single-file input and built-in sample editing; no batch flow found in inspected surface |
| S05 | BIRME | https://www.birme.net/ | Live two-file grid/settings/ZIP/mobile; local-processing and browser-resource claims |
| S06 | Bulk Resize Photos | https://bulkresizephotos.com/en | Live two-file settings/process/ZIP/completion/mobile; local/privacy/preset claims |
| S07 | PicResize | https://picresize.com/ · https://picresize.com/en/batch | Live normal-to-batch entry; batch limits/copy; selected samples did not advance |
| S08 | Compressor.io | https://compressor.io/ · https://compressor.io/pricing | Live one/two-file result table and ZIP; advanced Pro feature presentation; pricing inspected in companion same-day research |
| S09 | Photoroom | https://www.photoroom.com/batch · https://www.photoroom.com/tools/image-resizer · https://www.photoroom.com/tools/bulk-resize-images · https://app.photoroom.com/batch | Live hydrated workspace, image/folder import, two-file tiles, account prompt, Pro download label |
| S09a | Photoroom concept | https://help.photoroom.com/en/articles/11784338-what-is-the-batch-feature | DOC: free editing versus Pro/Max/Ultra batch export |
| S09b | Photoroom creation | https://help.photoroom.com/en/articles/14170189-create-a-batch-of-images-web-app | DOC: image/folder/subfolder import and workflow |
| S09c | Photoroom editing | https://help.photoroom.com/en/articles/14178650-how-to-edit-a-batch-of-images-workflow-web-app | DOC: updated 2026 editor, common changes, individual edits, ZIP, designs not automatically saved |
| S09d | Photoroom editor UI | https://help.photoroom.com/en/articles/14181758-quick-guide-to-the-batch-editor-ui-web-app | DOC: grid/fullscreen, selections, layers, thumbnails |
| S09e | Photoroom export quotas | https://help.photoroom.com/en/articles/15284788-export-limit | DOC: export limits distinct from AI credits; ordinary free exports do not establish free batch export |
| S10 | Pixelcut | https://www.pixelcut.ai/bulk | Live public proposition and start → account gate; bulk marketing/import/export claims, not executed workspace |
| S11 | remove.bg | https://www.remove.bg/ · https://www.remove.bg/upload · https://www.remove.bg/f/batch-editing · https://www.remove.bg/a/background-remover-windows-mac-linux | Live web/desktop/API entry pages; desktop queue claims; current upload attempt incomplete |
| S12 | Slazzer | https://www.slazzer.com/ · https://www.slazzer.com/upload · https://www.slazzer.com/background-remover-app | Live single-file result and desktop bulk/offline/API-key copy; native behavior NV |
| S13 | Erase.bg / Pixelbin | https://www.erase.bg/ · https://www.erase.bg/upload · https://console.pixelbin.io/organization/13538063/studio/batch-editor | Live single-tool quota/account messaging, separate console login; organization-scoped URL is observed session entry, not a universal route |
| S14 | Clipdrop | https://clipdrop.co/remove-background · https://clipdrop.co/ · https://clipdrop.co/pricing | Live two-file free restriction, remove-one fallback, single-file login gate; price page in companion same-day research |
| S15 | Fotor | https://www.fotor.com/ · https://www.fotor.com/batch-photo-editor/ · https://www.fotor.com/apps/batch/ · https://www.fotor.com/apps/batch/resize/ | Live two-file shared resize, account gate on Download, mobile; marketing cap distinct from verified guest export entitlement |
| S16 | Picsart | https://picsart.com/batch-photo-editor/ · https://picsart.com/batch/ · https://picsart.com/pricing/ · https://picsart.com/photo-editor/ | Live two-file import/grid/account prompt; tier count comparison; guessed `/batch-editor` was invalid and is not evidence |
| S17 | Cutout.pro | https://www.cutout.pro/ · https://www.cutout.pro/remove-background · https://www.cutout.pro/download-mac-windows-desktop-app · https://www.cutout.pro/pricing | Live single-input web entry, bulk FAQ, desktop registration/API-key setup; completed batch execution NV |
| S18 | Watermarkly | https://watermarkly.com/ · https://watermarkly.com/app/watermark/ · https://watermarkly.com/pricing/ | Live embedded app, sample editor/output-settings/completion; local claims and edition pricing |
| S19 | BatchPhoto | https://www.batchphoto.com/ · https://www.batchphoto.com/features.html · https://www.batchphoto.com/support.html · https://www.batchphoto.com/help/hmcontent.html | DOC: native product and help, not installed |
| S19a | BatchPhoto input | https://www.batchphoto.com/help/user-interface_step1_add-photos.html | DOC: folders, lists, previews, ordering |
| S19b | BatchPhoto actions | https://www.batchphoto.com/help/user-interface_step2_add-filters.html | DOC: ordered filters and preview |
| S19c | BatchPhoto output | https://www.batchphoto.com/help/user-interface_step3_setup.html | DOC: destinations, folder hierarchy, output options |
| S19d | BatchPhoto progress | https://www.batchphoto.com/help/user-interface_process-photos.html | DOC: progress, details/log, cancellation |
| S19e | BatchPhoto profiles | https://www.batchphoto.com/help/user-interface_profiles.html · https://www.batchphoto.com/help/user-interface_rename.html | DOC: presets and naming |
| S20 | XnConvert | https://www.xnview.com/en/xnconvert/ · https://www.xnview.com/en/how-to-batch-convert-and-batch-process/ | DOC: native Input/Actions/Output/Status model, formats/actions/licensing |
| S21 | XnSoft browser converter | https://convert.xnview.com/ | Live two-file shared conversion, completed rows, individual/ZIP controls |
| S22 | Clipping Magic | https://clippingmagic.com/ · https://clippingmagic.com/bulk · https://clippingmagic.com/pricing | Live bulk entitlement notice; DOC on upload/editing queue, ZIP/CSV, naming; no subscribed job executed |

### Representative visual records and notes

The Cloud Browser produced representative screenshots. These are remote session artifacts, **not guaranteed local files or permanent share links**. This report preserves the relevant visual observations instead of embedding broken filesystem references.

| Representative state | Visual observation | Cloud Browser artifact |
|---|---|---|
| iLoveIMG compression result | Large central blue download action; aggregate savings immediately below; next-tool suggestions after output action; less per-file result detail | `.playwright-mcp/page-2026-10-07T14-15-10-764Z.png` |
| Clipdrop two-file paywall | Two image tiles plus add tile; count and clear controls; inline warm-colored free restriction; selection-reduction action beside stronger Subscribe action | `.playwright-mcp/page-2026-10-07T14-16-15-709Z.png` |
| BIRME two-file workspace | Broad thumbnail area, filename/crop controls, settings column, add-more, ZIP/file/folder output choices | `.playwright-mcp/page-2026-10-07T14-17-29-857Z.png` |

### Known limits of this research

No competitor's revenue, conversion rate, retention, or ranking is inferred as a fact. Publicly exposed features do not prove commercial success. Two small synthetic images cannot establish limits for giant files or quality on real portraits/products. Authentication and paid checkout were not bypassed. Native UI behavior is documented rather than executed. Some sites' marketing and plan limits disagree; those disagreements are retained. Exact retry/cancellation/folder-naming behavior is marked NV where not exercised. Responsive observation does not establish physical-device reliability.

**Report path:** `/Users/raghavsharma/Documents/iluvimg/reports/batch-processing-ux-competitive-research-2026-10-07.md`
