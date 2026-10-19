# IndexNow production setup

Completed 19 October 2026.

- Released commit `2c173dcb488a70eaf32bf6f69b23ffcdb16bbe43` to main. Only five IndexNow files were included; the new tools and guides remain outside this release.
- Verification file: https://safeimagetools.com/9bc736b82c684cb5ad9fbe872c079f07.txt
- Live verification file returned HTTP 200 and the exact configured key.
- Five focused IndexNow tests passed. The isolated release passed the complete production build and static verifiers.
- Production checks and Cloudflare deployment succeeded: https://github.com/Some1Uknow/iluvimg/actions/runs/39256847720
- Automatic submission succeeded: https://github.com/Some1Uknow/iluvimg/actions/runs/39257128396
- Automatic submission response: `IndexNow 202: 65 live canonical URL(s).`
- Subsequent homepage submission response: `IndexNow 200: 1 live canonical URL(s).` This confirms successful submission after the initial validation-pending response.
- Automatic submission follows successful Production checks and main-branch Cloudflare deployment. It validates the live key and sitemap before notifying Bing.

The old verification file remains available. The submission script uses the new key.
