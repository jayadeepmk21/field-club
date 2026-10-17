# Gameplay and extension

The client uses `shared/prediction.js` to show its own correct keystrokes immediately while waiting for network confirmation. Player snapshots contain `lastSeq` and mode-owned `inputState`; pending input is replayed once against the latest confirmed state. Previous-round acknowledgements are discarded. Prediction changes only the local cursor and rendered movement; ranks, finish banners and race completion use server authority. The optional `snapshotInput` mode hook provides the input state for this reconciliation.

The typing panel keeps stable word/letter nodes, a slim smooth caret and three visible lines. Incorrect, missed and extra letters are marked red without stopping input. Rendering pauses in a hidden tab, groups scenery spatially, reduces distant tree detail, and updates shadows at a controlled cadence. `client/render-budget.js` steps quality down after sustained render pressure and recovers gradually; it distinguishes expensive render work from a browser frame-rate cap. Animated horses retain independent skeletons and mixers.

## Shared typing, authoritative results

`shared/typing.js` creates the typing state, applies an individual key, and derives progress, WPM, accuracy and streak/combo metrics. The client uses those rules for immediate feedback; the server applies input against the room's own passage and decides the authoritative state.

Default passages are lowercase without punctuation or numbers; injected custom passages remain exact and case-sensitive. Printable ASCII input appends to `wordInput` and advances the word caret even when incorrect. Space commits a nonempty word and advances to the next even if it is incomplete or wrong. Empty Space is rejected. Backspace removes active input; from an empty word it can reopen the immediately preceding incorrect word. Correct completed words remain committed. Ctrl/Alt+Backspace maps to one server-validated `DeleteWord` action that clears the editable word.

Distance is separate from the text cursor: matching letters earn credit, and a fully correct word earns its following separator where present. Incorrect, omitted and extra letters earn no credit. Removing or reopening input subtracts its credit before retyping, preventing distance farming. The shared word sequence continues cyclically after its initial end if the rider still needs distance. Completion occurs when the server confirms credit equal to `passage.length`; finished state ignores further keys.

State includes `wordIndex`, `wordInput`, `committedCorrect` and a bounded 32-word edit history alongside metrics. Extras are bounded to the expected word length plus twenty characters. `cloneTypingState` deeply clones history for prediction and snapshots; authoritative state is sent to clients but never accepted as a progress claim. Helpers expose the current word and letter position, because `correct` now means earned distance rather than a passage index. WPM uses that distance divided by five and elapsed minutes. Accuracy retains historical correct keystrokes and errors; deleting input does not erase its accuracy history.

The server owns room membership, readiness, countdown, passage, clock, finish order and disconnect handling. The renderer consumes player progress instead of calculating wins from animation positions. This keeps cosmetic animation and network interpolation separate from race rules.

## Room lifecycle

- Public matchmaking chooses a joinable public lobby with a maximum of six riders. A joining human replaces a waiting AI seat before a new room is created.
- Private rooms are looked up by a short room code; the host controls start.
- A multiplayer start requires at least two ready participants, including at least one connected human. AI riders are always ready. Practice explicitly allows one human.
- A shared countdown precedes the race. Only racing input can advance progress.
- The first player to earn the required correct-typing distance wins; other players can continue until the race ends.
- A reconnect token gives a brief disconnected client a chance to resume. A long disconnect removes a lobby player or produces a disconnected racing result.
- A disconnected private host is replaced by a connected human, so room controls can continue. AI never becomes host.
- Current rooms live in one server process. Restarting it clears them.

The default race limit is 120 seconds, with a three-second countdown and a twenty-second reconnect grace period. Tests may use shorter injected timings.

## AI riders

The user changed the initial human-only requirement to include AI opponents. Public lobbies start an eight-second fill timer after a human readies up. Two ready humans still retain that grace window; a full field of six ready humans skips it. Open saddles fill to six, then the public race starts automatically once all connected humans are ready. Manual public start is rejected. Private hosts use `room:bots` with `{ enabled: true | false }` between races. Practice remains solo. AI controls cannot be changed mid-race, AI never hosts a room, and rooms are deleted after their last human leaves or expires.

`server/bots.js` creates a fresh independent brain per AI rider and round. Profiles vary in pace and accuracy, pause between words, make neighbouring-key mistakes and press Backspace before correcting them. The brain returns one due character rather than changing progress. The server applies that key through the same mode `handleKey` used for human input and derives WPM, accuracy, finish order and winners from that typing state. Late ticks never emit catch-up bursts. An AI can win fairly; there is no position teleporting or forced human victory.

Snapshots expose `isBot` on every player plus room `botsEnabled`, `botFillAt`, `humanCount` and `botCount`. The lobby, standings, results and 3D nameplates display AI identity. Bots have no sockets, login tokens or human sessions. Their input pauses while no human is connected during reconnect grace, and all room timers stop on cleanup.

## Character identity

`shared/characters.js` exports the frozen `CHARACTERS` array with `id`, `name`, `color` and `description`, plus `DEFAULT_CHARACTER` and `normalizeCharacter`. The fixed IDs are `woody`, `buzz`, `jessie`, `rex`, `alien` and `bopeep`.

`room:join` accepts a `character` ID. The server trims/lowercases valid strings and maps unknown, oversized or non-string values to `woody`. Every player snapshot carries the normalized `character`. Rejoining an existing token preserves its original character even when a reconnect request supplies another ID. Leaving and entering a new room allows a fresh selection. Character selection is cosmetic; it does not change typing or victory rules.

## Add a mode

The current registry lives in `server/modes/index.js`; `server/modes/race.js` implements the race mode. Keep matchmaking, room access, typing validation and Socket.IO transport shared. The server delegates ranking, player completion, round completion and winner selection to mode hooks:

| Member | Contract |
| --- | --- |
| `id`, `title` | Stable mode ID and display name |
| `minPlayers`, `maxPlayers` | Multiplayer start minimum and room capacity |
| `createPlayerState()` | Fresh per-player state |
| `choosePassage(round)` | Passage selected for a new round |
| `handleKey(state, passage, key, now)` | Apply validated individual input and return its outcome |
| `metrics(state, passageLength, startsAt, now)` | Client snapshot fields for the player's state |
| `snapshotInput(state)` | Optional serializable typing state for local input reconciliation |
| `isPlayerFinished(state)` | Whether this player's objective is complete |
| `isRoundComplete(activePlayers, room)` | Whether the active round should end |
| `winnerId(room)` | Authoritative winning player ID, or `null` |
| `rankPlayers(players, room)` | Players sorted in authoritative rank order |

For a new mode:

1. Create a separate mode module based on the race module's interface.
2. Register a stable mode ID and its display metadata.
3. Define how accepted typing input changes that mode's state, then implement its ranking, player completion, round completion and winner hooks. Add any additional round state required by that mechanic explicitly.
4. Add the corresponding client scene or HUD and render its authoritative snapshots.
5. Add shared-rule tests and a room integration test with multiple clients.
6. Make the mode selectable only after it is playable and verified.

Fighting can turn correctly typed sequences into server-confirmed attacks; obstacle modes can use the same typing state to trigger jumps and interactions; survival can use typed commands against server-controlled threats. These are extension examples, not implemented game modes.

Avoid accepting final WPM, accuracy, progress or winner claims supplied by the browser. Preserve per-key validation, the server clock and server-confirmed results when adding new mechanics. Keyboard events received from a browser still cannot prove that a physical human produced them; competitive anti-cheat and account systems would be separate work.

## Assets and presentation

Game assets belong in `public/` and are served locally. Keep Blender authoring files, scripts and intermediate renders in `work/`; ship runtime exports such as GLB into `public/`. Vite copies public assets into `dist/` for production. The build then runs `scripts/compress-assets.mjs` to create Brotli/gzip GLB sidecars. Production model delivery negotiates `Accept-Encoding`, emits `Vary: Accept-Encoding`, and supports GET/HEAD. The frontend fallback also supports HEAD while leaving missing API routes as 404 responses. Decoding the final compressed model preserves the original GLB hash.

UI and audio should explain readiness, countdown, the current character, correction, progress, results and connectivity. A visually empty lane represents an empty seat; it should never be presented as another player. Future mode cards should state their availability honestly.

## Downloaded audio and lifecycle

`client/audio.js` loads eleven self-hosted CC0 clips into cached Web Audio buffers: three key-click variants, error/click/ready/countdown/start/finish cues, a hoofbeat loop and birds. The media total is 598,377 bytes. [Audio credits](AUDIO-CREDITS.md) retain creator/source/license details; `work/audio/download-manifest.json` records checksums and byte-identical source/runtime copies. Gameplay requests only local assets, not third-party audio services.

The engine unlocks an interactive AudioContext from user gestures and loads/decodes at most four clips concurrently. Every channel routes through the master gain. It bounds one-shot voices to sixteen, key voices to four, and unresolved requests similarly; rate gaps and short cue lifetimes discard delayed sounds rather than releasing a burst after loading. Load failures are reported without interrupting typing. Mute invalidates queued cues, stops sources and suspends the context. Zero master volume stops all channels. Hidden tabs stop/suspend audio; foreground recovery resumes ambience without inventing movement. Disposal aborts queued loads, releases sources/listeners/buffers and closes the context.

`main.js` supplies local scene phase and predicted earned progress; neither key holding nor displayed WPM drives the horse sound. Positive progress adjusts hoofbeat rate/gain, while regressions, resets, finish and roughly 400ms of idle movement stop it with a short fade. Home ambience is synchronized after socket connection. The finish cue uses confirmed finish state. Audio remains cosmetic and cannot change authoritative progress or results.

Fresh preferences enable sound at 65% master volume; stored mute and volume choices are preserved. The UI offers sound icons, a 0–100% volume slider and a Test sound gesture that enables/unlocks audio. Sound and volume are saved separately.
