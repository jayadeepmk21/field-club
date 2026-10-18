# Deploy Field Club

The live release uses **Vercel for the website and assets** and **one Render Docker service for multiplayer**. Both are connected to `main` in the private [GitHub repository](https://github.com/jayadeepmk21/field-club) for automatic deployment.

| Service | Live address | Configuration |
| --- | --- | --- |
| Preferred website | [fieldclub.devs.surf](https://fieldclub.devs.surf/) | Valid HTTPS; search assets and multiplayer checks passed |
| Previous website | [field-club.vercel.app](https://field-club.vercel.app) | HTTP 308 redirect to the preferred address, preserving path and query |
| Game server | [field-club-server.onrender.com](https://field-club-server.onrender.com) | Free Docker service, Singapore, one instance |
| Backend health | [API health](https://field-club-server.onrender.com/api/health) | JSON `ok: true` when the server is ready |

The website uses `VITE_GAME_SERVER_URL=https://field-club-server.onrender.com`. Render retains both exact origins in `CLIENT_ORIGINS`: `https://field-club.vercel.app,https://fieldclub.devs.surf`. WebSocket, polling and preflight checks passed for both; an unlisted origin was rejected. Render ignores changes under `docs/**`, `README.md` and `work/**` for automatic builds. Source/configuration changes still deploy normally.

The game server keeps rooms, matchmaking and authoritative race state in memory. It needs one long-running process with WebSocket and Socket.IO polling support. The Vercel deployment in this repository is a static Vite build; it does not run that process. Moving the current server into an autoscaled Socket.IO service would also require durable shared room state and coordinated ownership.

## Render game server

1. Connect Render to the GitHub repository and grant it access to this private repo.
2. Create a Blueprint from `render.yaml`. It specifies a **free** Docker web service in **Singapore**, one instance, and health checks at `/api/health`.
3. Set `CLIENT_ORIGINS` to the exact HTTPS origin of the Vercel website, for example `https://your-project.vercel.app`. Multiple approved origins are comma-separated. Include a custom domain separately if used; wildcard domains are rejected.
4. Deploy and retain the assigned `https://…onrender.com` origin. Confirm that `/api/health` returns JSON with `ok: true`.

The Dockerfile builds the client and runs the production Node server as the unprivileged `node` user. Render supplies `PORT` and `RENDER_EXTERNAL_URL`; the server binds to `0.0.0.0`. The Render URL is automatically accepted as the backend's own browser origin.

The free service sleeps when idle; waking it can take 50 seconds or longer. A process restart or deployment clears rooms, so connected players must rejoin. Keep one instance: increasing the count would split room codes and matchmaking until shared state, a Socket.IO adapter and polling session routing are implemented.

## Vercel website

1. Import the GitHub repository as a Vercel project. `vercel.json` selects Vite, runs `npm ci --include=dev` and `npm run build`, and publishes `dist/`.
2. Add `VITE_GAME_SERVER_URL` with the Render **origin only**, for example `https://your-server.onrender.com`. Apply it to the environments being deployed.
3. Deploy, then put the final website origin in Render's `CLIENT_ORIGINS` and redeploy the backend if that setting changed.
4. If the website was first deployed before its backend URL existed, set `VITE_GAME_SERVER_URL` and redeploy the website. Vite embeds this value at build time; changing the variable alone does not update an existing build.

The two services may be created in either order, but both settings must match before testing multiplayer. A Vercel preview URL needs its own exact entry in `CLIENT_ORIGINS` if it should connect. Prefer a stable website origin for players and shared room codes.

Do not add `/socket.io/` or another path to `VITE_GAME_SERVER_URL`; Socket.IO uses its normal transport path automatically. HTTPS websites must use an HTTPS backend origin. These URL settings are public configuration, not credentials.

## Environment

| Variable | Where | Default / purpose |
| --- | --- | --- |
| `VITE_GAME_SERVER_URL` | Website build | Empty uses the page origin for local or single-server hosting; set to the Render origin for Vercel |
| `CLIENT_ORIGINS` | Game server | Empty allows local same-origin use; comma-separated exact HTTP/HTTPS origins permit the deployed website |
| `PUBLIC_GAME_SERVER_URL` | Game server, optional | Explicit public backend origin; otherwise `RENDER_EXTERNAL_URL` is used when available |
| `NODE_ENV` | Game server | Docker and `npm start` set `production`, serving `dist/` |
| `PORT` | Game server | Host-assigned listener; defaults to `3000` locally |
| `HOST` | Game server | Defaults to `0.0.0.0` |

Browser origins are checked for both polling and WebSocket handshakes. A rejected origin should be corrected in configuration; do not replace the allowlist with a wildcard.

## Custom-domain and search release — 18 October 2026

The preferred address is `https://fieldclub.devs.surf/`. All **90 tests and the production build passed**. Release `5fde4e643f7b4f558dd9b4ee8e52cdbe03ad0d2a` reached Vercel READY and Render LIVE. The custom domain returned HTTP 200 over valid HTTPS, and **39 live checks** passed for deployed canonical/social metadata, JSON-LD, crawler files, image dimensions/content types, cache policy, genuine missing-file 404s and both Socket.IO transports. A browser private room also started and showed shared typing progress. See [verification evidence](VERIFICATION.md).

The previous Vercel website returns HTTP 308 to the preferred domain, preserving paths and query strings; checks passed for `/`, `/?room=TESTQA` and `/robots.txt`. The Render backend remains at its own origin.

Google Search Console URL-prefix ownership is verified with the deployed HTML tag. Sitemap submission reports Success and one discovered page. The live test reports **URL is available to Google** and **Page can be indexed**. Google confirmed **Indexing requested** and added the URL to its priority crawl queue; actual indexing is pending. The stored homepage status remains **Discovered — currently not indexed**. [Search setup](SEO.md) records the account and indexing state.

## Confirm the hosted game

The phone update passed a production build and **87 tests** on 18 October 2026. Hosted multiplayer checks passed on 17 October: backend health, exact-origin acceptance and unlisted-origin rejection, decoded model integrity, a completed private race through WebSocket and polling, input-preserving reconnect, consistent winner, and public matchmaking with two QA clients plus four labelled AI. See [verification evidence](VERIFICATION.md) for scope. The multiplayer checks used independent protocol clients, not separate physical devices. The user subsequently confirmed working keyboard/typing on their phone; the device/browser was not specified.

For a subsequent release, run `npm test` and `npm run build`, then repeat hosted checks:

Open the Vercel URL on two devices, ideally on different networks. Check that the website, 3D characters and audio load, then create and join the same private room. Ready both players and complete a race, confirming countdown, immediate typing, shared progress, finish order and results. Repeat public matchmaking and briefly disconnect/reconnect one player. Confirm `/api/health` on Render and inspect deployment logs if connections fail.

If the website loads but rooms do not connect, first check the built `VITE_GAME_SERVER_URL`, Render service status and exact `CLIENT_ORIGINS`. After inactivity, allow the free backend to wake. A room code connects players on one backend; it does not connect separate local servers.

## Single-server and local alternatives

The same application can still serve its website and sockets together. Leave `VITE_GAME_SERVER_URL` empty, then use Node.js 22.12+ with `npm ci`, `npm run build` and `npm start`, or build the Docker image:

```powershell
docker build -t field-club .
docker run --rm --name field-club -p 3000:3000 field-club
```

Open `http://localhost:3000`. For a persistent Docker host, configure HTTPS and a restart policy, and forward HTTP plus WebSocket upgrades to the server. Retain polling fallback and keep the process alive while players are connected. For a temporary friend test from this computer, see [Share Online.cmd and the sharing guide](SHARING.md); those addresses depend on the local computer remaining online.
