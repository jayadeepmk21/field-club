# Verify playable behavior

## Finish, camera and result actions — 19 October 2026

All **103 automated tests and the production build passed**. Seven new regression checks cover immediate completion when all humans finish ahead of AI, preserving another human's active race, personal result visibility, public replay without host ownership, all six lanes at five camera viewports, gate occlusion, and retaining independently hideable gate headers through environment batching.

The client now shows an authoritative personal finish immediately while remaining human racers continue. Public **Play again** joins a fresh ready matchmaking queue. Private rematches retain host control, and a round ends as soon as all humans finish rather than waiting for unfinished AI. Unfinished humans are labelled Racing while the round remains active; DNF is reserved for an ended round or retired player.

Local browser checks used the real game with a short `cat dog sun` server fixture. A six-rider private race showed the local horse at the starting line at 390×740 and 390×360. A human win opened results immediately with AI still at zero, and Play again returned to the same private lobby. Back returned home. Public Play again changed the room/session and readied the rider in the fresh queue. These fixture checks are functional checks, not measurements of normal passage completion time or human typing ability.

At 390×360 and 320×568, result content scrolls independently above two visible 48px buttons. DOM bounds confirmed both Play again and Back stay inside the viewport with no horizontal overflow. Camera projection tests cover 1920×1080, 390×740, 320×568, 390×360 and 740×360, all six lanes and start, mid-course and finish positions. Phone-size browser fixtures do not emulate a particular physical phone or its native keyboard.

## Loading and mobile visibility release — 18 October 2026

All **96 tests and the final production build passed**. Six new tests cover one-, two- and three-line passage views, partial heights, keyboard shrinking, width reflow, fractional geometry and temporarily missing dimensions. Release `3e5c790bea5ab3e97dbf63040f25da2a27f1a41c` reached Vercel READY (`dpl_HXFwxhF6aBzFipFU1xv6pw1vbmxV`) and Render LIVE (`dep-dbafifqvcj2c73a66m1g`, approximately 40 seconds). The 90- and 87-test release evidence below remains historical.

`work/run/mobile-viewport-fix.json` records browser checks at **390×480, 390×320, 320×400, 844×390 and 390×844**. The active word's complete line remained visible, the typing panel fit the viewport, and no horizontal overflow was present at all five sizes. The repair keeps one previous line only when two full lines fit, uses two compact passage lines at visible heights of at least 360px and one below that, and removes the phone passage transition. Blocked paste/suggestion feedback appeared above the passage as **Type letter by letter**, with the overlay toast hidden. After deployment, the user separately confirmed on their phone that the active word stays visible with the keyboard open and the warning no longer covers letters. This user-reported check does not establish coverage of every phone or keyboard.

The deployed update starts the home view with a **26,762-byte course poster** and dynamically imports the 3D world after play, character or colour intent. Fresh room entry waits for world readiness. Existing sessions rejoin first; queued reconnect work keeps input sequence acknowledgement from rewinding. The new loader presents actual phases without an invented percentage.

Public HTML returned HTTP 200 with the new loader and blank name field. A fresh public browser visit confirmed the empty name, sound button `aria-pressed=true`, poster ready and world not started, ignoring old saved nickname/mute preferences. After play, the real 3D world became ready and all eleven audio clips loaded with sound enabled, a running audio context and no failed loads. Nine individual practice keys (`a gentle `) advanced to word index two, 3% progress and 100% accuracy.

The revised defaults start each visit with sound enabled, preserve the volume preference and keep mute within the current visit. Audio still requires a real user gesture to unlock. The rider-name field starts blank and requires a name rather than automatically restoring it; reconnecting an existing session preserves that session's name. A separate local active-race reload preserved word index one and accepted the next `g` with 100% accuracy and no errors. That single key's acknowledgement was 15.5ms; it is not a public latency percentile.

The preceding `5fde4e6` release's [PageSpeed mobile baseline](https://pagespeed.web.dev/analysis/https-fieldclub-devs-surf/e4youoh9oj?form_factor=mobile) scored **28 performance, 96 accessibility, 85 best practices and 100 SEO**: FCP 4.0s, LCP 18.1s, TBT 31,890ms and CLS 0. The [new mobile report](https://pagespeed.web.dev/analysis/https-fieldclub-devs-surf/tml5t1ietr?form_factor=mobile), run on 18 October at **22:25 IST**, scored **100 performance, 96 accessibility, 85 best practices and 100 SEO**, with FCP 1.2s, LCP 1.4s, TBT 0ms, CLS 0.008 and Speed Index 2.2s. These are individual lab runs, not field Core Web Vitals or a gameplay FPS guarantee. The proof screenshot is `outputs/field-club-mobile-performance.png` in the chat delivery folder.

The best-practices audit still includes the intentional race-paste restriction and a WebSocket `ERR_NAME_NOT_RESOLVED` for the Render host. The real public browser connection and typing check passed separately; the audit error is retained rather than treating every category as perfect. The actual preferred URL also passed Schema.org validation with **zero errors and zero warnings**, exposing a `WebSite` linked to the `VideoGame`/`WebApplication`.

## Custom domain and search release — 18 October 2026

The preferred public address is [fieldclub.devs.surf](https://fieldclub.devs.surf/). All **90 automated tests and the production build passed**. Release `5fde4e643f7b4f558dd9b4ee8e52cdbe03ad0d2a` reached Vercel READY (`dpl_41qHmtVbVqnZHMSnSCuSaS5uiR1d`) and Render LIVE. This does not change the original URLs or dates of the 17 October measurements below.

`work/run/custom-domain-release.json` records **39 successful live checks** on 18 October 2026, 10:45–10:46 UTC:

- The preferred domain served HTTP 200 over valid HTTPS, with one exact canonical and matching Open Graph, Twitter, JSON-LD and sitemap identity. The initial HTML contains meaningful game copy and a no-script fallback; no fabricated rating/review is present.
- `robots.txt`, `sitemap.xml`, SVG favicon and all three PNG assets returned their actual content types. Image dimensions matched the advertised 1200×630 preview, 96×96 favicon and 180×180 touch icon.
- Hashed CSS, JavaScript and font files used immutable caching; unversioned model/audio files revalidated. Model/audio MIME types passed, and a missing URL returned a genuine 404.
- Both the preferred and existing Vercel origins connected and acknowledged pings through WebSocket and polling. Exact preflight origins passed; an unlisted origin was rejected through both transports and preflight.
- Backend health passed before and after the checks. These transport probes created no rooms or game actions and disconnected after their checks.

A separate browser check joined, readied and started a private room with two browser clients on the new domain. Nine individual keys advanced the host by two words to 3%, also visible in the other client's standings. This is a browser input/shared-progress check, not a completed custom-domain race or a separate-device playtest; the earlier full hosted-race evidence remains below.

The old Vercel website's HTTP 308 redirect passed checks for `/`, `/?room=TESTQA` and `/robots.txt`, preserving the path and query on the preferred domain. This is recorded under `oldHostRedirect` in the release report.

Google Search Console URL-prefix ownership is verified using the deployed HTML tag. The submitted sitemap reports Success and one discovered page on 18 October. The live URL test completed at 16:17 IST with **URL is available to Google** and **Page can be indexed**. Google then confirmed **Indexing requested**, adding the URL to its priority crawl queue; the screenshot is `outputs/field-club-indexing-requested.png` in the chat delivery folder. Actual indexing is pending: the stored homepage status remains **Discovered — currently not indexed**. The [search guide](SEO.md) records the remaining work; no ranking, Core Web Vitals or social-provider preview result is claimed.

## Phone input and layout — 18 October 2026

The update passed **87 tests** and a production build. Fourteen native-input tests cover single letters, mistakes, Space, Backspace, word deletion, cumulative composition, repeated composition completion, non-cancelable events, input-only fallback, hardware/native duplicate prevention, and rejected paste, suggestions and bulk edits. These exercise the real shared typing rules using event fixtures; they are not physical phone tests.

An isolated browser practice race was checked at 390×844, 390×480, 320×568 and 844×390. The passage and typing panel stayed inside the viewport without horizontal overflow. Nine individual keyboard events advanced exactly two words (`a gentle `) and earned the expected distance. The reduced-height check approximates available keyboard space; it does not open an actual Android/iOS software keyboard.

After the update was published, the user confirmed on 18 October that the keyboard opens and typing works on their phone. This is a user-reported real-device check; the phone/browser was not specified, and it does not establish coverage of every Android/iOS keyboard.

## Hosted multiplayer checks — 17 October 2026

The deployed build passed **73 automated tests** and the production build on 17 October 2026: the audio/typing suite's 67 checks plus six deployment network checks. The website tested that day was [field-club.vercel.app](https://field-club.vercel.app), backed by [field-club-server.onrender.com](https://field-club-server.onrender.com). Both deploy from the private [GitHub repository](https://github.com/jayadeepmk21/field-club). Earlier temporary tunnel URLs below are historical/offline.

`work/run/live-deployment-verification.json` records successful checks from **17 October 2026, 12:00–12:02 UTC** against those hosted URLs:

- Backend health returned `ok: true`; the exact Vercel origin was accepted and an unlisted origin was blocked.
- The public model decoded to 6,510,456 bytes with SHA256 `ff851098bfaba8093a0a53da76426b739df34588e088899d1b2f8df109435026`, matching the published asset. This request used identity encoding.
- Two independent QA clients used WebSocket and polling in one private room. A synchronized countdown preceded a full 267-character race; wrong-letter continuation, Backspace correction and live opponent progress passed. Rejoining after 15.771 seconds preserved input and sequence state. Both clients agreed on the winner; the finishing client recorded 44 WPM and 99% accuracy.
- Public matchmaking retained both QA clients, waited the eight-second AI grace, filled the remaining four seats with labelled AI and started automatically. Human and AI progress changed live.
- Across 272 accepted key samples, server acknowledgement averaged 121ms, with a 136ms p95 and a 532ms maximum. This is one network-client run, not physical key-to-pixel latency or a mobile performance measurement.
- Connected QA clients left their rooms and all QA sockets were disconnected. No session tokens or room codes were written to the report.

These cloud checks establish transport and authoritative game behavior with two independent protocol clients. They do not represent two real devices, a six-human race, or mobile touch-keyboard testing. The free Render backend can take 50 seconds or longer to wake after inactivity; restarts reset in-memory rooms. The deployment configuration and service limits are described in [deployment](DEPLOYMENT.md).

The earlier audio-only revision passed 67 tests. Its browser checks below retain their original scope and dates. The website, countryside scene, models and room flows are retained. The local production address is [localhost:3000](http://localhost:3000); local process identities are recorded in `work/run/processes.json`.

Verified by those tests:

- Wrong letters advance the word cursor without locking later input; incorrect and extra input is retained in authoritative state.
- Early Space advances a nonempty incomplete/incorrect word without awarding missing distance; empty Space is rejected.
- Backspace and DeleteWord edit the active word or reopen the immediately preceding incorrect word, preserving committed correct words and historical accuracy.
- Removing/retyping or reopening input cannot farm distance; missing credit can be earned in later shared word cycles.
- Default passages are lowercase without punctuation; custom fixture passages preserve exact case and punctuation.
- Bounded extras/history, independent cloned prediction/snapshots, WPM/combo, authoritative finish and finished-state immutability.
- Rejection of pasted strings, unsupported keys, forged progress and repeated input sequences.
- Six-player public matchmaking, shared passage, live progress, consistent finish ranks and rematch reset.
- Private room codes, capacity, readiness, host-only start and countdown input blocking.
- Reconnection preserving cursor/sequence, host migration, disconnect expiry and DNF.
- Countdown cancellation and explicit-leave seat pruning.
- Time-limit results, input flood limits, room cleanup and single-session takeover.
- Preservation of a completed winner's finish after its disconnect grace expires.
- Immediate local prediction, replay of pending inputs, stale-confirmation protection and server-authoritative completion.
- All six distinct character selections visible across six clients, preserved through token reconnect, with unsafe/unknown IDs normalized to the default.
- AI emits paced individual keys, makes mistakes, Backspaces and corrects them through the same typing engine; seeded simulations finish deterministically.
- Public AI waits for human readiness and the full eight-second grace window, including with two ready humans; six ready humans skip the grace and keep all six seats.
- Private AI controls are host-only and unavailable mid-race; a waiting AI seat yields to a joining human.
- AI progress, winner and finish ranks agree across real socket clients; rematches reset human input and keep AI ready.
- Host migration selects a human; the last human leaving or expiring cleans up AI-filled lobbies and active races.
- Public rematch vacancies remain empty until fresh human readiness and a new AI grace window; private hosts retain their AI-fill preference.
- Renderer regressions cover transient stalls, gradual pressure/recovery, compositor frame-rate caps, instance placement/colour preservation and transformed static batching. The new cases preserve or recover image quality when cheap render work is paired with 1 Hz callback throttling, while sustained expensive work still lowers quality.
- Asset-delivery tests cover compressed representation negotiation, decoded model integrity, identity fallback, GET/HEAD behavior and missing-API handling without an HTML fallback.
- Audio tests exercise gesture unlock, one-time buffer decoding, four-job loading concurrency, progress-driven hoofbeats/idle stop, mute and hidden-tab cleanup, master-volume routing, zero volume, disconnected scenes, bounded rapid-input voices, download failure handling and invalidation of late/muted cues.
- Deployment network tests cover exact frontend origins, rejected origins, WebSocket and polling connections, and shared authoritative race progress.

The new audio assets are eleven downloaded CC0 clips totalling **598,377 bytes**, served locally. `docs/AUDIO-CREDITS.md` records the source licenses and `work/audio/download-manifest.json` records hashes, formats and byte identity. Offline format/hash checks passed. The actual browser decoded all eleven Ogg/MP3 clips into a real AudioContext with an empty failed list. A controlled practice race started ready/click/key/error cues, three countdown ticks, one start cue, movement-driven gallop and exactly one server-confirmed finish cue. Idle stopped gallop while birds continued; the practice result had 98% accuracy.

The browser also verified zero volume stopping sources, mute stopping/suspending audio, and a saved 35% volume surviving reload. A muted reload preserved the setting without creating an AudioContext. After the final build, a fresh production verification tab confirmed home phase, running context, all eleven buffers, no failed loads, birds ambience and Test sound at 65%. No browser warning or error was recorded. `work/run/audio-verification.json` retains source-start counters and lifecycle states; these checks cover Web Audio decoding/graph behavior, not a measurement of physical device output volume. The current settings screenshot is `outputs/field-club-sound-controls.png` in the chat delivery folder.

Only agent-owned QA tabs and the isolated port-3002 QA server were closed. The user's existing active game tab was preserved without a reload, keystrokes or leaving its room. Final health reported one connected client and one room; only production port 3000 remained listening. This cleanup does not claim that all game rooms are empty or that the user's game returned home.

## Word-flow browser evidence — 17 October 2026, before audio integration

`work/run/typing-flow-verification.json` records the earlier 58-test typing build and its browser checks. Its test count and timing samples describe that revision and have not been overwritten by the audio update.

The new flow passed a controlled **45-character browser fixture** using the built production frontend on localhost:3002. A correct first word remained green while wrong letters in the following word and extra letters in the next word appeared red; input continued through both. Ctrl+Backspace cleared the active word, a completed correct word could not be reopened, and Backspace reopened an early-submitted incomplete word for correction. After the initial passage left two distance credits missing, Space showed the extra-words hint and the next two matching letters produced a server-confirmed practice finish. Results showed 91% accuracy after the deliberate errors and QA pauses; no browser warning or error was recorded.

A full browser race then passed on **localhost:3000**, with one browser-controlled player and five labelled AI. Its **265-character lowercase passage** continued into the next word cycle after deliberate wrong/extra letters; three matching letters earned the remaining distance. The server confirmed first place at **44 WPM, 98% accuracy and 73.0 seconds**. Four AI finished at 78.3, 83.1, 90.5 and 103.5 seconds; the remaining AI was truthfully marked DNF at 95% when the 120-second race limit ended. Red errors/extras, a three-line 102-pixel word viewport and the caret staying within that viewport after line scrolling were inspected. No browser warning or error was recorded.

That local six-rider render sample measured **60.1 FPS**, **6.5ms render work**, high quality at tier zero and a 1.25 pixel ratio. The report's final recorded input sample measured 0.5ms input work, 0.5ms queue time, 5.2ms to the next animation-frame callback and 26.7ms server acknowledgement. These are pre-audio single local browser samples, not physical key-to-pixel latency or broad-device percentiles. `work/run/typing-flow-verification.json` preserves the full typing report. Its screenshots are `outputs/field-club-monkeytype-flow.png` and `outputs/field-club-monkeytype-results.png` in the chat delivery folder. At the end of that earlier typing-only check, its QA server stopped, its test room was left and its preview returned home with zero rooms. Those historical cleanup facts do not describe the user's active session during the later audio handoff.

## Historical browser, scene and asset evidence — 16 October 2026

The following checks preceded the word-based typing revision. Their original JSON reports and screenshots are preserved; error-lock behavior in those reports describes the former engine, not the current controls. That build had 44 passing tests.

The document-level keyboard-focus repair passed browser checks: typing while a HUD control had focus advanced progress; lower/uppercase characters, spaces and punctuation worked; a typo blocked progress until Backspace; and the practice result finished at 96% accuracy after one error. Settings prevented gameplay input while open and closing the dialog restored it. Enter activated a keyboard-focused settings button. Private AI controls were checked in the browser: default off, host toggle filled six seats, toggle off removed five AI, AI labels were visible and rivals showed different live progress. Evidence is in `work/run/keyboard-ai-browser-verification.json`.

A separate browser check completed a full 273-character passage with six riders at 98% accuracy and second place, with an AI winning. A later 22-character input sample measured the last key at 0.6ms input work, 0.4ms queue time, 21.1ms to the next animation-frame callback and 23.2ms to the server acknowledgement. This is one synthetic browser-event sample, not a percentile, physical-keyboard benchmark or direct pixel-presentation measurement. It preceded further asset/render refinements. Details are in `work/run/input-latency-check.json`.

The 16 October session used localhost:3000, a localhost:3001 redirect and the [former temporary tunnel](https://leone-beverage-generate-fluid.trycloudflare.com). Those processes had ended by the 17 October resume, and that tunnel is offline.

The integrated **`countryside-v2`** scene was inspected in the home view and a live six-rider race through that public URL and localhost. The model reached its ready state, AI standings changed live, and the view showed mixed oak/birch/pine/orchard trees, coherent meadow ground and race turf, grass and flowers. The shared scene layout contains nine cottages and two barns. `work/run/countryside-verification.json` records that build, 44 tests, actual browser review and measurement limits. Its screenshots are `outputs/field-club-countryside-preview.png` and `outputs/field-club-countryside-race.png` in the chat delivery folder; their race typing HUD predates the current word-based flow.

In the new local scene, a 22-correct-character synthetic input sample measured **0.8ms input work**, **0.9ms queue time**, **138.3ms to the next animation-frame callback** and **55.3ms server acknowledgement**. Browser callbacks were throttled to approximately 1 Hz; the accompanying 7.1ms render-work sample therefore does not establish an interactive frame rate. Next-animation-frame timing is a scheduling measurement, not physical key-to-pixel latency. The earlier 60 FPS results below apply to the scene before this environment revision.

After the final build and refresh, the public home view confirmed the model ready, the club online, high quality at tier zero and a 1.25 pixel ratio. No browser warning or error was recorded. The new render-budget cases prevent cheap work under callback throttling from unnecessarily lowering image quality; callback cadence remained around 1 Hz in this browser session. Local and public health checks passed after the QA room was left and the local test tab closed. The public preview was left on the home view as the deliverable.

The refined GLB is **6,510,456 bytes** and **242,556 aggregate triangles** across six distinct rebuilt heads/costumes, retaining the sixteen-bone horse and `Idle`/`Gallop` clips. Fresh inspection passed its hard gate with an empty issue list and zero reported invalid-geometry counts. Its SHA256 is `ff851098bfaba8093a0a53da76426b739df34588e088899d1b2f8df109435026`. The final Rex teeth repair was rendered and inspected, the asset was published into `public/` and built into `dist/`, and all six final mounted characters and portraits were inspected in the production browser. `work/art/horse/iteration_review.json` records the decision to retain the repair, before/after evidence and preserved rig contract.

A production home-view sample before the `countryside-v2` environment reached **60 FPS** with **1.4ms average render work**, high quality and a 1.25 pixel ratio. The asset-ready state was confirmed. This is one browser/hardware sample; home rendering does not measure six-rider race performance.

The accepted-model six-rider local browser check reached **60 FPS** with **6.0ms average render work**, high quality and a 1.25 pixel ratio. The scene reported 673,776 colour-pass triangles and 781,812 total triangles including shadow work. A 22-character input sample measured 0.3ms input work, 0.2ms queue time, 8.4ms to the next animation-frame callback and 10.6ms to the local server acknowledgement. These synthetic browser-event samples are not physical-keyboard percentiles or direct pixel-presentation measurements. They precede the separate countryside environment revision.

The model ships with native compressed sidecars: **2,483,428 bytes Brotli** or **3,174,635 bytes gzip**, decoding to the same 6,510,456-byte GLB hash. After a QUIC tunnel timed out/reset during transfer, it was stopped and replaced with HTTP/2. On that session's public URL, gzip transfer completed in **2.298 seconds** with exact decoded integrity. A transport check connected its WebSocket in 2.295 seconds and measured a 111ms ping; the actual in-app browser reached `assetState=ready` and measured 120ms ping. These are historical single-session samples and do not establish current availability or latency for other players or routes.

## Public transport evidence — 15 October 2026

Public HTTPS health and WebSocket AI-race verification passed at the [previous temporary address](https://admit-incredible-walls-needle.trycloudflare.com): one human transport client and five AI, an 8,208ms fill wait, a full 280-character production passage, typo/Backspace recovery and a completed human finish with consistent rank-one/winner state. The AI showed distinct live progress from 60% to 92% at that finish. The check took 92.8 seconds; it did not wait for every AI to finish. `work/run/ai-online-verification.json` retains the original URL and timestamp. That address is historical/offline, and the report predates the current typing flow.

## Earlier browser, artwork and public evidence

Earlier Field Club browser checks used an isolated QA server with a short passage; the production configuration retains its full passages. Solo practice accepted individual keyboard events, required Backspace after a typo, and produced a completed result with 96% accuracy after one error.

Two independent browser clients joined the same private room as Jessie and Buzz, readied up, shared the countdown and saw each other's 42% and 79% progress. Refreshing the client at 42% preserved its cursor, selected character and rider name despite the other tab changing shared local preferences. The connected player inherited host controls after the refresh disconnect. Both clients completed and received the same ordered results.

All six mounted characters were inspected in the actual browser: Woody, Buzz Lightyear, Jessie, Rex, Alien and Bo Peep had distinct appearances, their portraits loaded, and the home view showed their faces from a front three-quarter angle. That earlier scene showed sunny rounded trees, a barn, hills and white course rails. The race filled the viewport, hid the website header and kept horse hooves clear of the typing HUD.

The 390-pixel-wide menu had no horizontal overflow after its spacing adjustment. Results remained scrollable at 844 × 390. A rematch returned both browser clients to the waiting state. Performance quality and enabled sound persisted after reloading; the defaults were then restored to high quality and muted sound. That earlier production build and its then-twenty automated tests passed after the earlier art files were stable.

An earlier production build passed public HTTPS and WebSocket verification at an [older temporary address](https://climb-query-conclusions-friends.trycloudflare.com), which is not the current sharing URL. Two synthetic transport clients selected Woody and Buzz and completed the same **273-character full passage** in a 61-second check. Typo/Backspace correction, live progress, matching ranks, winner and completed results all passed. The result is recorded in `work/run/online-verification.json`. A browser also loaded those models over public HTTPS and confirmed the then-human-only public lobby. Test clients were cleaned up afterward.

The previously validated `public/assets/racehorse.glb` was **5,087,688 bytes**, with **175,948 aggregate triangles across the six crew variants, 34 materials and 16 bones**, plus `Idle` and `Gallop` animations. A fresh import reported no issues, degenerate faces, zero-length edges or invalid vertices. The runtime clone check confirmed independent clones and motion across fifteen animated bones. Those measurements apply to that asset revision, which is superseded by the refined GLB described above.

The historical evidence above covered 44 tests and the former public AI transport race; the word-based typing build later passed 58 and the audio suite passed 67. The deployed build passed 73, including network checks, and its live cloud checks are recorded at the top of this guide. Earlier browser/public evidence covers six simultaneous protocol clients, two independent browser clients, and two public HTTP/WSS transport clients. It does not represent a six-human race on separate devices. Broad GPU/device compatibility remains unverified. Local Docker execution was unavailable during earlier checks; the live Render release now runs the Docker service. Prior art reports are historical evidence under `work/design-history/`. Fighting, obstacle courses and survival remain future work.

## Automated checks

Run `npm test` and `npm run build` from the project folder. The unit and integration tests should exercise shared typing rules and actual Socket.IO clients against a running test server. Test clients simulate network events for verification; they are not game opponents and are not added to player rooms.

## Solo typing

Enter practice. Confirm the countdown blocks early input and GO accepts the lowercase default words. Type a wrong letter followed by another letter: the caret should continue while errors remain red. Type extras, then Space to advance. Submit an incomplete word and reopen it using Backspace from the next empty word. Confirm a completed correct word cannot be reopened. Use Ctrl+Backspace to clear the editable word. Erasing/retyping must not increase earned distance beyond the matching input. If errors leave missing distance after the first word cycle, verify the extra-words hint and continue until the server confirms a finish or time expires. A new race resets the word input and distance.

## Two to six players

Open independent browser windows or devices connected to the same server:

1. Join public matchmaking with two humans; confirm both real names appear and all AI participants carry their AI identity.
2. Ready both humans; check the eight-second fill window, AI fill and synchronized countdown/passage. A full six-human field should start without waiting for AI.
3. Type at different speeds and confirm live progress changes in each browser.
4. Finish in a known order; check that both players see the same winner and order.
5. Run a private room, join by room code, and start through the host controls.
6. Fill a private room with six connections. A seventh should receive a clear full-room response.
7. Try an invalid room code and confirm a useful error without losing menu controls.
8. Disconnect the host in the lobby; confirm another connected player can host.
9. Briefly disconnect/reconnect during a race; check recovery and the long-disconnect result.
10. Leave a room and join another; confirm old progress and seats do not leak into the new room.

## Browser and visual checks

- Typing input remains focused through the countdown and after returning from permitted controls.
- The keyboard does not accidentally type a nickname or trigger browser shortcuts when gameplay is active.
- The racers, world and finish line render with no console errors or missing assets.
- Characters animate and progress interpolate smoothly as packets arrive.
- The typing passage is readable and the current character stays visible.
- Results explain completed and disconnected players without inventing scores.
- Audio can be muted and does not bypass browser interaction requirements.
- A small window keeps the typing area and essential room controls usable.
- Hardware acceleration/WebGL failures produce actionable feedback.
- Refresh, rematch and repeated room changes do not leave duplicate sockets or worlds.

Automated clients establish protocol correctness. Human players on separate keyboards remain necessary to judge typing feel, visual polish and real network latency. Record completed checks and any remaining limitations when delivering a build.
