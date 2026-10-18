# Search and sharing setup

The preferred public address is **https://fieldclub.devs.surf/**. The original Vercel host and Render backend remain deployment infrastructure; use the preferred address in public links and room invitations.

## Included in the application

- A descriptive English title and description are present in the initial HTML, alongside the existing visible heading and an accurate description of the 3D typing horse race. Crawlers do not need to execute the game to read them.
- With JavaScript disabled, the loading overlay and inactive game controls are hidden. The original heading stays visible with practical game instructions and a request to enable JavaScript to play. This fallback does not affect the normal game interface.
- One absolute HTTPS canonical URL agrees with `og:url`, the sitemap and JSON-LD identifiers. When the public domain changes, update all four together.
- Open Graph and Twitter card metadata use a real 1200 × 630 game screenshot at `/social-preview.png`, with descriptive alternative text. Keep this file publicly accessible without authentication.
- The original SVG mark is accompanied by a 96 × 96 PNG favicon and a 180 × 180 Apple touch icon for browsers and saved phone shortcuts.
- Linked `WebSite` and `VideoGame`/`WebApplication` JSON-LD describes the free browser game, solo and multiplayer modes, and one-to-six-player capacity. There are no fabricated ratings, reviews, awards or search actions.
- `/robots.txt` permits the website and its rendering assets, declares the sitemap, and excludes API and Socket.IO transport paths from crawling. Robots rules are crawler guidance, not access control.
- `/sitemap.xml` includes the single public landing page. Lobby codes, session tokens, race state and query variants are not separate search pages. No speculative pages or invented modification dates are listed.

Google recommends descriptive titles and consistent canonical signals; it chooses the final result title and canonical itself. A sitemap helps discovery and does not guarantee indexing. See [title guidance](https://developers.google.com/search/docs/appearance/title-link), [canonical guidance](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) and [sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap).

The game schema uses [Schema.org VideoGame](https://schema.org/VideoGame) and [WebApplication](https://schema.org/WebApplication). Google's software-app rich result requires a genuine review or aggregate rating as well as other required properties. This new game does not yet collect those reviews, so its schema is descriptive and does not claim rich-result eligibility. See [Google's software-app requirements](https://developers.google.com/search/docs/appearance/structured-data/software-app).

## Launch verification

On **18 October 2026**, all **90 tests** and the production build passed. The search/sharing release deployed to Vercel and Render. The preferred domain passed **39 live checks** covering HTTPS/200, returned metadata and structured data, crawler files, screenshot/icon dimensions and MIME types, cache policy, genuine 404s and multiplayer origin/transports. A separate browser private-room check started a race and confirmed shared typing progress. The old Vercel website also passed HTTP 308 redirect checks for the homepage, room query and crawler-file path, preserving paths and queries on the preferred domain. Evidence is recorded in [verification](VERIFICATION.md) and `work/run/custom-domain-release.json`.

The actual preferred URL was checked in the Schema.org validator: **zero errors and zero warnings**, with a `WebSite` linked to the `VideoGame`/`WebApplication`. An actual social-chat preview and Google rich-result eligibility are not claimed by this schema check.

## Mobile performance before and after deferred 3D loading

The [baseline mobile report](https://pagespeed.web.dev/analysis/https-fieldclub-devs-surf/e4youoh9oj?form_factor=mobile) measured release `5fde4e6`. The [new mobile report](https://pagespeed.web.dev/analysis/https-fieldclub-devs-surf/tml5t1ietr?form_factor=mobile) measured deployed release `3e5c790` on **18 October 2026 at 22:25 IST**:

| Lab measurement | Before | After |
| --- | --- | --- |
| Performance | 28 | 100 |
| Accessibility | 96 | 96 |
| Best practices | 85 | 85 |
| SEO | 100 | 100 |
| First Contentful Paint | 4.0s | 1.2s |
| Largest Contentful Paint | 18.1s | 1.4s |
| Total Blocking Time | 31,890ms | 0ms |
| Cumulative Layout Shift | 0 | 0.008 |
| Speed Index | Not recorded here | 2.2s |

These are individual mobile lab runs, not field Core Web Vitals, broad-device results or a gameplay FPS guarantee. The deployed update starts the home view with a **26,762-byte course poster** and imports the 3D world only after play, character or colour intent. Fresh room entry waits for world readiness; session recovery rejoins before loading the world, preserving acknowledged input order. A phase-based loader reports real work without a fabricated progress percentage.

All **96 tests and the final production build passed**; Vercel and Render deployments are live. Public browser checks confirmed the initial poster without starting the world, then real 3D/audio readiness and practice typing after play.

The audit still scored **85 for best practices**. Its remaining findings include the intentional race-paste restriction and an audit WebSocket `ERR_NAME_NOT_RESOLVED` for the Render host. The real public browser connection and typing check passed separately; this does not erase the audit error or establish that every audit environment can reach the backend. Accessibility remains **96**, not a perfect score. The performance proof screenshot is `outputs/field-club-mobile-performance.png` in the chat delivery folder.

Use this checklist for later releases:

1. Confirm the custom domain resolves, has valid HTTPS, and returns the public homepage with status 200. Check that the previous website host permanently redirects to it if that redirect is configured. Never redirect `/socket.io/` traffic away from the Render backend.
2. View the returned HTML source and confirm there is one canonical, one description and the expected JSON-LD. Verify `/robots.txt`, `/sitemap.xml`, `/favicon.svg` and `/social-preview.png` return their actual files with the correct content types, rather than an HTML fallback.
3. Validate the page with the [Schema Markup Validator](https://validator.schema.org/). Google's [Rich Results Test](https://search.google.com/test/rich-results) checks its supported search features; missing genuine reviews are not a reason to invent ratings.
4. Share the canonical URL in an actual chat to check the title and screenshot. Social services may cache previews; allow their cache to refresh after changes.
5. Check [PageSpeed Insights](https://pagespeed.web.dev/) on the canonical URL, then review actual user field data as it becomes available. A full 3D game needs measured mobile loading and interaction performance; metadata alone does not establish a performance score.
6. Run `npm test` and `npm run build`. The SEO tests catch canonical/social/schema/sitemap disagreements and a preview image whose format or dimensions no longer match the advertised metadata.

## Google Search Console — current state and follow-up

On **18 October 2026**, the URL-prefix property `https://fieldclub.devs.surf/` was verified with the deployed HTML meta tag. The submitted `https://fieldclub.devs.surf/sitemap.xml` reports **Success**, with **one discovered page**. The live URL test completed at **16:17 IST** and reports **URL is available to Google** and **Page can be indexed**. Google confirmed **Indexing requested** and added the URL to its priority crawl queue. Actual indexing is pending: the stored homepage status remains **Discovered — currently not indexed**. No indexed result or ranking is claimed.

1. Keep the verification meta tag in `index.html` on future deployments to retain ownership verification.
2. Allow Google to process the confirmed indexing request. Repeated requests do not speed crawling.
3. Recheck the submitted sitemap and Page indexing after Google processes them.
4. Review HTTPS, Core Web Vitals and Performance as Google collects data. Investigate actual errors and search queries before changing copy or creating new pages.

The property is available in [Google Search Console](https://search.google.com/search-console) using the owner's account. Google controls crawling, indexing and ranking; successful ownership verification and sitemap processing do not guarantee a search position, traffic volume or indexing date. See [Google's recrawl guidance](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl).

## Ongoing improvements

Keep the public homepage factual as features change. Add a separate guide or help page only when it contains useful, original information, then link it from the site and add its canonical URL to the sitemap. Continue testing phone input, accessibility, loading and multiplayer reliability. Avoid keyword-stuffed text, hidden SEO paragraphs, invented testimonials or large batches of empty landing pages.
