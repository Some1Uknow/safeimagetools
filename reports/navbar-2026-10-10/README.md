# Navigation update

The desktop navbar follows the supplied reference: wordmark, direct tool links, More tools, and Login/Sign up or an account icon. The separate Open editor button is removed. Photo editor remains a normal tool link because it leads usage. Current tool families are highlighted; exact destinations use aria-current. At widths below 1024px the direct links move into the Tools dropdown.

## Mixpanel evidence

Project 3976267, workspace 4471961. Queried the last 30 days through Mixpanel Insights, grouped export_completed by canonical_slug, with $current_url containing iloveimg.fun. The live-domain filter returned 386 exports. These are event counts, not unique people, and the older events do not have the newer is_internal field, so live-site staff activity cannot be excluded.

| Direct link | Completed exports |
| --- | ---: |
| Photo editor | 209 |
| Resize image | 73 |
| Compress image | 63, including 10 from the 50 KB preset |
| Crop image | 24, including square and portrait crop presets |

This order covers 369 of 386 recorded exports (95.6%). The directory dropdown exposes the remaining tools, including conversion and both AI background tools. Ranking is stored in the navigation source; no analytics query runs for visitors.

[Mixpanel report](https://mixpanel.com/project/3976267/view/4471961/app/insights#XkdJPYavQebx). Raw aggregate results are in mixpanel.json. An initial query using the new hostname/is_internal properties returned no results because historical events lack those fields; the final query uses the existing $current_url property.

## Account behavior

Signed-out visitors see Login and Sign up. Signed-in visitors see an account icon with their name/email, Account settings, Premium plans, and Log out. Log out uses the existing Better Auth client, refreshes its session, and keeps the current page open so editor state is not discarded. Auth loading, failed sign-out, keyboard focus, Escape and outside-click dismissal are handled. Native details links remain keyboard accessible. User text renders through React without inserting raw HTML.

## Validation

Production build and static/content checks passed. The guide pages permit only the small account-navigation island and still reject editor hydration. The full build passed 91 logic and 12 SEO tests. The Impeccable source scan returned no findings. Browser tests in tests/premium/navbar.e2e.mjs exercise direct-link order, active state, native menu keyboard dismissal/focus, widths 1365/1024/768/390/320, logged-in menus, outside clicks and actual sign-out of disposable local test accounts in Chromium and WebKit. Screenshots are in this folder.

Local changes only. No deployment or payment configuration changes.
