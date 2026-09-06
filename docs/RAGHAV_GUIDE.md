Bilkul. Ye **₹0 Raghav Guide** bana le. Har baar jab new iLoveIMG tool add karna ho, **isi order mein chalna hai**. Goal ye hai ki tu feature “soch” ke na banaye; **data dekh ke decide kare**.

# Raghav Guide: New Tool Decide Karne Ka Exact Process

## Step 0 — Category bhi research se nikalo, invent mat karo

> Haan exactly — **“aaj conversion category karte hain” random hua toh poora system hi half-baked ho gaya.** Category bhi data se choose honi chahiye.

Har 2–4 weeks ek baar **Category Discovery Session** kar. Isme actual tool nahi choose karna; bas ye decide karna hai ki next research kis area mein karni hai.

Category ideas 4 jagah se aayengi:

### 1. Competitor homepage/tool directories dekho

Open:

* iLoveIMG
* TinyPNG
* ImageResizer
* ResizePixel
* CloudConvert
* Canva image tools
* Adobe image tools

Unke tool groups note kar:

```text
compress
resize
convert
crop
background
watermark
rotate
blur
pixelate
upscale
social sizes
forms/passport
```

Ab ek simple tally bana:

| Category   | Competitors offering it |
| ---------- | ----------------------: |
| Compress   |                       6 |
| Resize     |                       6 |
| Convert    |                       5 |
| Background |                       4 |
| Watermark  |                       3 |
| Blur       |                       3 |

Agar **5 competitors independently ek category carry kar rahe hain**, probably real demand hai.

Ye validation #1.

---

### 2. Competitors ke organic keywords se category nikalo

Ye aur better hai.

Ahrefs free tools / public SEO pages / Google pe competitor search karke dekho they're getting traffic for what.

Example:

Suppose `simpleimageresizer.com` ki visible ranking terms repeatedly hain:

```text
resize image
photo resizer
resize image to 100kb
resize photo online
```

That's not just one keyword.

That's evidence:

> **Resize is a whole search category.**

Similarly:

```text
webp to jpg
png to jpg
jpg to png
heic to jpg
```

→ **conversion category**

```text
compress image
reduce image size
photo size reducer
image compressor
```

→ **compression category**

So category = **cluster of related search intents**, not something tu imagination se chooses.

---

### 3. Google autocomplete se category breadth check

Google pe broad words type kar:

```text
image...
photo...
jpg...
png...
```

Then:

```text
image c
image r
image b
image w
```

You'll start seeing patterns:

```text
image compressor
image converter
image resizer
image background remover
image watermark
```

Then deeper:

```text
compress image...
resize image...
convert image...
```

A category jo autocomplete mein repeatedly explode kar rahi hai = interesting.

This is free and surprisingly useful.

---

### 4. Apne existing product ke gaps

Ab apni site dekho.

Current iLoveIMG roughly has:

```text
editor          ✅
crop            ✅
adjustments     ✅
filters         ✅
compression     ✅
resize          ✅

conversion      ❌
watermark       ❌
background      ❌
pixelate        ❌
...
```

This gives you **gap list**, but gap alone reason nahi hai.

For each missing category ask:

> competitors have it?
> people search it?
> can we build it?

If all three yes → category enters queue.

---

### 5. Later: GSC becomes strongest category source

Abhi site new hai, toh GSC limited hoga.

But imagine 2 months later `/compress-image` starts showing impressions for:

```text
resize image size
reduce image dimensions
change image dimensions
image 300x300
```

That's Google itself basically telling you:

> “Raghav, resize category dekh.”

At that point category discovery is no longer speculative.

GSC → adjacent intent → research category.

This eventually becomes our #1 source.

---

### So category selection ka score bhi bana

Ek baar maybe 8–12 categories collect kar.

Then har category ko bas **rough** score do:

| Category   | Competitor proof | Search breadth | Site gap | Buildability |   Score |
| ---------- | ---------------: | -------------: | -------: | -----------: | ------: |
| Resize     |               10 |             10 |       10 |            9 | **9.8** |
| Convert    |                9 |              9 |       10 |           10 | **9.5** |
| Background |               10 |             10 |       10 |            3 | **8.3** |
| Watermark  |                6 |              6 |       10 |            9 | **7.5** |
| Pixelate   |                4 |              4 |       10 |           10 | **7.0** |

This is **not final tool scoring**.

Bas tells you:

> which category deserves a 30-minute deep keyword session next.

---

### Even simpler: category funnel

Every time you need next category:

#### Check A — Is it common among successful image sites?

If no → low priority.

#### Check B — Does Google show multiple distinct searches around it?

If no → probably tiny category.

#### Check C — Is it missing from iLoveIMG?

If no → probably optimize existing first.

#### Check D — Can we build a genuinely good version reasonably?

If no → park it.

If all yes:

> **research category.**

Then inside category use our earlier full process:

> discover keywords → cluster intents → volume → KD → SERP → pain → score → choose exact tool.

---

### Current product snapshot and next research candidates

The existing product now covers editor, crop, adjustments, filters, compression, and resize. Do a fresh category discovery session before selecting the next category; do not rely on the historical queue below as a current decision.

The remaining candidate areas are roughly:

**Conversion**
**rotate/flip**
**blur/pixelate**
**watermark**
**background removal** only if the product and infrastructure case is strong.

This is a research queue, not a shipping order. Start with the category that has the strongest current evidence from competitor coverage, search breadth, product fit, buildability, and Search Console signals.

> **Category isn't the decision. Category is just the search space.**

That search space should come from competitor patterns, Google patterns, current product gaps, and eventually Search Console.


## Step 1: Choose one category to research

Use the category score from Step 0 and select only one category for the next 30-minute research session.

Choose it only when:

- several successful image sites independently offer it;
- Google suggests multiple distinct tool-intent searches around it;
- it is a genuine gap in the current product;
- the team can build a truthful, useful version without creating a large maintenance burden.

Then move to keyword research. Do not choose an exact URL or create child pages at this stage.

---

## Step 2: Ahrefs Free Keyword Generator kholo

Google pe search kar:

**Ahrefs Keyword Generator**

Seed words ek-ek karke daal:

```text
image converter
jpg converter
png converter
webp converter
convert image
```

Country:

* pehle **India**
* phir **United States**

Har seed ke useful keywords copy kar.

Example output type:

```text
webp to jpg
jpg to png
png to jpg
heic to jpg
webp converter
convert jpg to png
```

### Rule

Abhi:

* volume pe obsess nahi karna
* KD pe obsess nahi karna
* bas actual search language collect karni hai

Target:

> 30–100 sensible keywords.

---

# Step 3: Google Keyword Planner se volume check kar

Google Ads kholo:

**Tools → Planning → Keyword Planner → Discover new keywords**

Paste apni shortlisted keywords.

Location runs separately kar:

### Run A

India

### Run B

United States

Optional:
Global / broad countries.

Sheet mein ye columns bana:

| Keyword     | India searches | US searches |
| ----------- | -------------: | ----------: |
| webp to jpg |                |             |
| png to jpg  |                |             |
| heic to jpg |                |             |

Keyword Planner agar ranges deta hai, tab bhi enough hai.

Example:

```text
10k–100k
1k–10k
100–1k
```

Hume exact finance model nahi banana. Bas relative demand dekhna hai.

### Quick filter

Generally:

* `10k+` = very interesting
* `1k–10k` = strong
* `300–1k` = still worth checking
* `<300` = usually later

Low volume ko automatically reject mat kar.

---

# Step 4: Synonyms ko tools mat samajhna

Ab keywords ko **user job** ke hisaab se cluster kar.

Example:

```text
compress image
reduce image size
image size reducer
photo size reducer
```

Ye 4 tools nahi hain.

Ye ek intent hai:

> make my image file smaller

Canonical tool:

`/compress-image`

Similarly:

```text
webp to jpg
convert webp to jpg
webp jpg converter
change webp to jpg
```

Ek tool:

`/webp-to-jpg`

### Golden rule

**One user job = one canonical URL.**

Keyword count ≠ page count.

---

# Step 5: Ahrefs Free Keyword Difficulty Checker kholo

Ab saare 100 keywords nahi.

Sirf **top 10–30 candidate intents**.

Google:

**Ahrefs Keyword Difficulty Checker**

Each main keyword check kar.

Sheet mein add:

| Keyword      | Volume | KD |
| ------------ | -----: | -: |
| webp to jpg  |   high |  7 |
| image editor |   huge | 82 |

Interpretation:

```text
KD 0–10   = sexy
KD 11–20  = investigate
KD 21–40  = harder
KD 40+    = probably not now
```

But KD final decision nahi hai.

---

# Step 6: Actual Google SERP manually inspect kar

Ye **sabse important step** hai.

Incognito/private window kholo.

Keyword Google karo:

> webp to jpg

Top 10 dekho.

### Green flags

Agar ranking mein aaye:

* random small utilities
* ugly old websites
* niche single-purpose tools
* low-authority domains
* pages with poor UX
* pages with weak content

Ye opportunity hai.

### Red flags

Agar full top 10:

* Adobe
* Canva
* CloudConvert
* iLoveIMG
* TinyPNG
* Google
* Microsoft
* huge established sites

toh difficult ho sakta hai.

### Extra check

Google:

**Ahrefs Website Authority Checker**

Top-ranking small domains ka DR check kar.

Example:

```text
#3 site DR 9
#5 site DR 17
```

Very nice signal.

If DR 5–20 sites rank kar rahe hain, hum bhi theoretically compete kar sakte hain.

---

# Step 7: Search result quality gap dekho

Ab competitors actually kholo.

Question:

> Kya main objectively better tool bana sakta hoon?

Check:

* page slow hai?
* ads se bhar rakha?
* upload confusing hai?
* signup mangta?
* target KB nahi deta?
* privacy unclear?
* mobile UX bakwas?
* output flow bad?
* exact intent fulfill nahi karta?

Example:

Search:

> compress image to 100kb

Competitor:

* only generic quality slider
* exact target nahi
* server upload
* 4 ads
* output sometimes 130KB

Then we have clear product wedge:

> exact target, browser-only, clean UX.

This is extremely important.

Low KD + high volume but **no way to differentiate** bhi mediocre opportunity ho sakti hai.

---

# Step 8: Reddit / real pain check

Google pe search:

```text
site:reddit.com "100kb image"
site:reddit.com "image too large upload"
site:reddit.com "compress image visa"
site:reddit.com "resize photo form"
```

Or Reddit directly.

Tu proof dhoondh raha hai ki log actual problem complain karte hain.

Good examples:

> government portal only accepts 50KB

> visa form rejects my photo

> compressor can't get below 100KB

> need exact 300x300 image

Aise complaints **gold** hain.

Because keyword says demand.

Complaint says pain.

---

# Step 9: Build difficulty score kar

Ab repo ko dekh ke estimate kar:

### 1 = almost free

Existing capability ko focused workflow banana.

Example:
WebP → JPG if exporter already supports JPG.

### 3

Small new logic.

Example:
rotate/flip.

### 5

Meaningful engine addition.

Example:
exact resize.

### 7

Complex browser algorithm.

Example:
exact target-size compression.

### 10

Heavy AI/server/ML/infrastructure.

Example:
background removal model.

Sheet:

| Tool               | Build effort |
| ------------------ | -----------: |
| WebP → JPG         |            2 |
| Resize             |            4 |
| Compressor         |            6 |
| Background remover |            9 |

Lower is better.

---

# Step 10: Maintenance risk check

Ask:

> Kya ye tool 1 saal baad bhi same kaam karega?

Low maintenance:

* resize
* crop
* WebP → JPG
* compression
* rotate

Higher maintenance:

* Instagram 2026 dimensions
* UPSC photo specs
* passport rules
* exam form requirements
* AI models/APIs

Score:

```text
10 = almost timeless
1 = constantly changes
```

This prevents us from accidentally building SEO debt.

---

# Step 11: iLoveIMG fit check

Tool ideally:

* browser-local ho
* account ke bina chale
* instantly useful ho
* existing site design mein fit kare
* correct family, breadcrumb, and categorized footer mein naturally fit kare
* reusable engine create kare

Strong example:

`/resize-image`

It enables later:

```text
resize image to 300x300
resize image for passport
resize image to 1920x1080
```

if GSC later proves those intents.

Weak example:

> AI logo generator

Totally different product architecture.

---

# Step 12: Tool cluster potential check

Ask:

> Is parent tool se future evidence-backed children naturally nikal sakte hain?

Compression:

```text
/compress-image
↓
maybe later:
/compress-image-to-100kb
/compress-image-to-50kb
```

Resize:

```text
/resize-image
↓
maybe:
/resize-image-to-300x300
```

Conversion:

```text
/webp-to-jpg
/png-to-jpg
/jpg-to-png
```

This doesn't mean **abhi children banao**.

It just means one engine multiple future opportunities unlock kar sakta hai.

High cluster potential = better build.

---

# Step 13: Final score sheet

Har candidate ko 1–10 do.

Use:

| Factor             | Weight |
| ------------------ | -----: |
| Search demand      |    25% |
| SEO winnability    |    25% |
| Tool intent        |    15% |
| Pain/urgency       |    10% |
| Build ease         |    10% |
| Cluster potential  |    10% |
| Maintenance safety |     5% |

Simple formula:

```text
Score =
Demand*0.25
+ Winnability*0.25
+ ToolIntent*0.15
+ Pain*0.10
+ BuildEase*0.10
+ Cluster*0.10
+ Maintenance*0.05
```

Build ease mein:

```text
10 = trivial
1 = hard
```

Then sort descending.

---

# Step 14: Top 3 pe final sanity check

Suppose score comes:

```text
Compress Image        9.1
Resize Image          8.8
WebP → JPG            8.3
Blur Image            6.7
Background Remover    6.1
```

Top 3 ko final questions:

### A.

Can we actually make the tool work properly?

### B.

Is there one clear canonical intent?

### C.

Can we make page/tool better than current SERP?

### D.

Will it cannibalize an existing page?

### E.

Can Codex ship it cleanly within reasonable time?

If yes → build.

---

# Step 15: Tool brief likh

Before Codex, maximum 10–15 lines:

```text
Tool: Compress Image
URL: /compress-image

User job:
Reduce image filesize, optionally to an exact KB limit.

Primary keyword:
compress image

Secondary terms:
reduce image size
image size reducer
photo compressor

Why now:
Strong search demand + weak long-tail competition + real upload-limit pain.

Behavior:
Upload → target KB → JPEG/WebP → compress → download.

Must:
Browser-local.
Highest quality under target.
Preserve dimensions unless required.

Do not:
Create 20KB/50KB/100KB child pages yet.
```

Then attach:

> follow `docs/ADDING_A_NEW_TOOL.md`

Codex does implementation.

---

# Step 16: Ship only ONE intent

Ye very important hai.

Research mein agar dikhe:

```text
compress image
compress image 100kb
compress image 50kb
image size reducer
```

Don't get excited and ship 4 pages.

First:

`/compress-image`

Let Google crawl it.

---

# Step 17: GSC ko feedback system bana

After page indexed, wait for impressions.

GSC:

**Performance → Search results → Pages → choose `/compress-image` → Queries**

Now you'll see real queries:

```text
compress image
compress image to 100kb
reduce photo size 50kb
image under 200kb
```

And actual:

* impressions
* clicks
* position
* CTR

This is better than Ahrefs estimate because it's **our actual Google performance**.

---

# Step 18: Child page only when GSC asks for it

Example after few weeks:

```text
compress image to 100kb
2,800 impressions
position 13.8
```

Now:

`/compress-image-to-100kb`

may genuinely deserve a page.

But if:

```text
compress image to 20kb
7 impressions
```

don't build it.

Existing focused pages remain valid when they provide a distinct working state and useful guidance. For new child pages, prefer Search Console evidence after the broad parent page has had time to earn impressions. This is how we avoid pSEO garbage.

---

# The exact browser-tab routine

Every new tool research session mein literally ye tabs khol:

1. **Ahrefs Keyword Generator**
   keyword discovery.

2. **Google Keyword Planner**
   volume.

3. **Ahrefs Keyword Difficulty Checker**
   difficulty.

4. **Google Search**
   real SERP.

5. **Ahrefs Website Authority Checker**
   weak domains ranking?

6. **Reddit / Google `site:reddit.com`**
   actual pain.

7. **Google Sheets**
   score everything.

That's it.

No Semrush subscription.

No $129 Ahrefs.

No 15 SEO tools.

---

# 30-minute version

Agar tu speed run karna chahta hai:

### Minutes 0–5

Ahrefs Keyword Generator:
20–30 keywords.

### 5–10

Cluster → 5 actual tools.

### 10–15

Keyword Planner volumes.

### 15–20

Ahrefs KD.

### 20–25

Google SERPs + weak-domain check.

### 25–28

Reddit pain.

### 28–30

Score.

Then choose:

> **one tool.**

---

# The one-line decision rule

Ultimately new tool tabhi banana hai jab:

> **People search for it + intent clearly means “use a tool” + we have a realistic SERP entry point + we can build a genuinely useful version cheaply.**

Bas.

**High volume alone = no.**
**Low KD alone = no.**
**Easy to code alone = no.**

Chaaro intersect kare → **ship.**

Aur phir loop:

> **discover → cluster → volume → KD → SERP → pain → score → build → GSC → repeat**

Ye teri permanent iLoveIMG operating system samajh le.
