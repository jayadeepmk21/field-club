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

1. Confirm the custom domain resolves, has valid HTTPS, and returns the public homepage with status 200. Check that the previous website host permanently redirects to it if that redirect is configured. Never redirect `/socket.io/` traffic away from the Render backend.
2. View the returned HTML source and confirm there is one canonical, one description and the expected JSON-LD. Verify `/robots.txt`, `/sitemap.xml`, `/favicon.svg` and `/social-preview.png` return their actual files with the correct content types, rather than an HTML fallback.
3. Validate the page with the [Schema Markup Validator](https://validator.schema.org/). Google's [Rich Results Test](https://search.google.com/test/rich-results) checks its supported search features; missing genuine reviews are not a reason to invent ratings.
4. Share the canonical URL in an actual chat to check the title and screenshot. Social services may cache previews; allow their cache to refresh after changes.
5. Check [PageSpeed Insights](https://pagespeed.web.dev/) on the canonical URL, then review actual user field data as it becomes available. A full 3D game needs measured mobile loading and interaction performance; metadata alone does not establish a performance score.
6. Run `npm test` and `npm run build`. The SEO tests catch canonical/social/schema/sitemap disagreements and a preview image whose format or dimensions no longer match the advertised metadata.

## Google Search Console — owner action after launch

These account actions are separate from publishing the code; this document does not claim they have been completed.

1. Open [Google Search Console](https://search.google.com/search-console) using the owner's Google account.
2. Add the URL-prefix property `https://fieldclub.devs.surf/`. Use one verification method the owner can complete: a Google-provided HTML meta tag in `index.html` or an HTML verification file in `public/`, followed by a deployment. If using a Domain property instead, verify ownership with the exact DNS record Google provides; the free subdomain provider must support that record.
3. Submit `https://fieldclub.devs.surf/sitemap.xml` in **Sitemaps**.
4. Inspect `https://fieldclub.devs.surf/` in **URL Inspection**, test the live URL and request indexing once after the launch is verified. Repeated requests do not speed crawling.
5. Review Page indexing, HTTPS, Core Web Vitals and Performance after Google has collected data. Investigate actual errors and search queries before changing copy or creating new pages.

Google controls crawling, indexing and ranking. No account verification, sitemap submission, search position, traffic volume or indexing date is guaranteed by these files. See [Google's recrawl guidance](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl).

## Ongoing improvements

Keep the public homepage factual as features change. Add a separate guide or help page only when it contains useful, original information, then link it from the site and add its canonical URL to the sitemap. Continue testing phone input, accessibility, loading and multiplayer reliability. Avoid keyword-stuffed text, hidden SEO paragraphs, invented testimonials or large batches of empty landing pages.
