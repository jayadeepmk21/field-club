# Field Club

A 3D multiplayer typing horse race set in Willow Park. This Toy Story fan character build offers Woody, Buzz Lightyear, Jessie, Rex, Alien and Bo Peep as rider choices. Type with a flowing word-based input: incorrect letters turn red while you continue, and matching letters earn distance. The server decides finish order.

**Preferred address:** [fieldclub.devs.surf](https://fieldclub.devs.surf/). The domain is verified in Vercel and serves the website over valid HTTPS; final search-release and multiplayer checks are pending. The previously verified [Vercel address](https://field-club.vercel.app) remains available. **Source:** [jayadeepmk21/field-club](https://github.com/jayadeepmk21/field-club) (private repository). The website connects to the [Render game server](https://field-club-server.onrender.com); both deploy from GitHub. See [deployment instructions](docs/DEPLOYMENT.md) for configuration and hosting limits. Earlier temporary tunnel URLs are historical.

## Start on Windows

Use Node.js 22.12 or newer. Open PowerShell in this folder:

```powershell
npm install
npm run dev
```

Open **http://localhost:3000**. Keep the terminal running while you play. The same Node server serves the game and its multiplayer connection; no second frontend terminal is required.

You can also double-click **Launch Game.cmd** in this folder. It installs dependencies if needed and starts the development server. Open the displayed URL in your browser and keep the launcher terminal open.

For a production build:

```powershell
npm run build
npm start
```

For a repeatable install after the lockfile is present, use `npm ci`.

## Play

Use a browser with WebGL. Desktop physical keyboards and phone onscreen keyboards share the same typing rules. On a phone, tap the typing panel after the countdown to open your keyboard. Choose a name, character and riding colour, then enter a room. Type the lowercase words; default races have no punctuation or numbers. Paste and word suggestions do not count. A reconnect preserves your character and word input.

The phone layout follows the visible screen when the keyboard opens, with compact standings and typing controls. Native-input event tests and phone-size browser checks pass. The user also confirmed that the keyboard opens and typing works on their phone; the device/browser was not specified.

Incorrect and extra letters appear red without locking the caret. **Space** advances a nonempty word even when it is incomplete or incorrect. **Backspace** edits the current word; from an empty word it can reopen the immediately previous incorrect word. Completed correct words stay committed. **Ctrl+Backspace** (also Alt+Backspace) clears the editable word.

Only letters matching their expected positions earn distance. A fully correct word also earns its following separator where present. Editing recomputes the word's credit rather than awarding it again, so retyping cannot farm distance. If mistakes leave a gap after the initial passage, the same shared words cycle again until you earn the required distance or time ends. The first server-confirmed finish wins.

- **Practice** is a solo race for learning the controls.
- **Public matchmaking** gives players an eight-second window after readying up, then fills open saddles with labelled AI riders. A full field of six ready humans skips that wait. Public races start automatically once the field is ready; a human joining a waiting room takes an AI seat first.
- **Private rooms** have a room code to share with friends. The host can toggle AI riders to fill the field, ready up and start even when playing alone against AI. With AI off, at least two players must be ready.
- Everyone in a room receives the same word sequence and sees live progress. The first rider to earn the required correct-typing distance wins; remaining racers can continue until the time limit.

Opening two browser windows on one machine is a useful connection check. For a real race, have each person join from their own device and keyboard. Players must connect to the **same server address**. A room code does not connect separate local servers together.

## Friends and online play

The local server is playable on your machine immediately. On the same network, friends can open `http://YOUR-LAN-IP:3000` if Windows Firewall permits the server. See [running and troubleshooting](docs/RUNNING.md).

For internet play, the release architecture serves the website and assets on **Vercel**, with one **Render Docker service** running the authoritative Socket.IO game server. Every player on the Vercel website connects to that same backend. [Deployment instructions](docs/DEPLOYMENT.md) cover the included `vercel.json`, `render.yaml` and environment settings.

The Render free service sleeps when idle; waking it can take 50 seconds or longer. A backend restart clears rooms; players must rejoin. The local setup remains a single server with no cloud configuration required.

For a temporary online friend test from this computer, start the game and run **Share Online.cmd**. Share the HTTPS address it prints and keep both terminals open. [Temporary sharing instructions](docs/SHARING.md) explain the included local Cloudflare utility and its lifetime.

## Gameplay foundation

The first implemented mode is typing race. Fighting, obstacle courses and survival are future modes. The shared typing rules and a server mode registry keep those additions separate from matchmaking and transport. See [architecture and mode extension](docs/ARCHITECTURE.md).

## Sound

The game uses eleven locally served CC0 audio clips: key-click variants, error/click/ready cues, countdown and start sounds, a finish jingle, hoofbeats and countryside birds. Hoofbeats follow your own earned movement and fade when you stop typing or finish.

New players start with sound enabled at 65% volume; an existing saved mute or volume preference is preserved. Use the sound icon or **Settings → Game sounds**, adjust **Sound volume**, and click **Test sound** to unlock browser audio. Test sound enables sound if it was muted. Audio pauses in hidden tabs. [Audio credits](docs/AUDIO-CREDITS.md) record the sources and licenses.

## Check the game

```powershell
npm test
npm run build
```

All **87 automated tests** and the production build passed on 18 October 2026, including 14 native-keyboard input tests. Phone-size browser checks covered portrait, reduced-height and landscape gameplay. Hosted multiplayer checks passed on 17 October: two independent QA clients completed a private race through WebSocket and polling, recovered input after a disconnect, and agreed on the winner. Public matchmaking showed both clients plus four labelled AI riders with live progress. These are protocol-client checks, not a six-human or separate-device playtest. Results retain their dates and scope in the [verification guide](docs/VERIFICATION.md).

The 18 October search/sharing update targets the preferred domain with consistent canonical metadata, a screenshot preview, crawler files and structured data. All **90 tests and the production build passed**. The custom domain returned HTTP 200 over valid HTTPS, but the new search files and multiplayer connection still await final hosted checks. [Search setup](docs/SEO.md) separates the launch checklist from Google Search Console verification and indexing, which have not been claimed as complete.

## Structure

| Location | Purpose |
| --- | --- |
| `client/` | Game UI, keyboard input, audio and 3D renderer |
| `public/` | Locally served game assets |
| `shared/typing.js` | Shared typing state and input rules |
| `shared/prediction.js` | Immediate local input with server reconciliation |
| `shared/characters.js` | Six character IDs, display roster and safe normalization |
| `server/index.js` | Express server and Socket.IO integration |
| `server/bots.js` | Varied AI typing profiles, mistakes and correction timing |
| `server/modes/` | Authoritative game mode registry and race rules |
| `vercel.json` / `render.yaml` | Website build and single-instance game-server deployment |
| `tests/` | Typing and multiplayer regression checks |
| `docs/` | Run, deployment, extension and verification guides |
| `work/` | Asset authoring sources and intermediate work |

## Design direction

Willow Park combines rolling meadow ground, mown race turf, grass and flowers with nine cottages and two barns in one daylight palette. The user's JAYFRONT tree construction supplies distinct oak, birch, pine and orchard groves. The Field Club website uses cream, forest green, serif headlines and a framed scenic view, informed by the premium UNLOCKED website. [Art direction](docs/DESIGN.md) records the composition and local project references.

The integrated countryside scene was inspected in the local and public browser on 16 October, including a live six-rider AI race. The site and 3D scene are retained in the current typing revision. This is a fan character project; the character names are not an affiliation or endorsement claim. Measurements and their limits are recorded in [verification](docs/VERIFICATION.md).
