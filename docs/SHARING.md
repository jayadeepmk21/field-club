# Temporary online friend races

No temporary public tunnel is running in the resumed 17 October 2026 session. Use [the local game](http://localhost:3000). The former `leone-beverage-generate-fluid.trycloudflare.com` address and all earlier sharing URLs are historical and offline. The instructions below create a new temporary address when sharing is needed.

The 15 October public HTTPS/WebSocket check passed a full 280-character race with one human transport client and five AI, including the eight-second fill window, correction, live progress and matching winner. `work/run/ai-online-verification.json` retains that test's original address and timestamp; it is evidence for that earlier session, not a health check of the current tunnel. See [verification](VERIFICATION.md) for the current handoff checks.

`Share Online.cmd` forwards the game already running on this computer through a Cloudflare Quick Tunnel. Cloudflare provides a temporary HTTPS address without requiring an account or domain. This option is intended for development and friend testing. [Official Quick Tunnel documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

## Start and share

1. In the project folder, run `npm run build`, then `npm start`. Keep that game terminal open. `Launch Game.cmd` also works for development sharing.
2. Open `http://localhost:3000` and confirm the game is available.
3. Double-click `Share Online.cmd`.
4. Find the printed `https://...trycloudflare.com` address in the sharing terminal. Send that address to your friends.
5. Everyone opens that same address. Create a private room and share its six-character code, or join public matchmaking.
6. Keep the host computer online and both terminals running throughout the race.

The launcher forwards port 3000 and selects `--protocol http2`. If you chose another game port, change its `--url` argument to match. It routes browser requests to the running local game server; it does not perform a persistent application deployment or configure a Cloudflare account.

Anyone who has the URL can reach this game server. A private room code controls entry to that room. Closing the sharing terminal stops the URL; restarting produces a new hostname. Cloudflare offers no uptime guarantee for Quick Tunnels, so use [persistent Node hosting](DEPLOYMENT.md) for a stable public game. [Quick Tunnel behavior and limits](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

## Local utility

The current session runs the local game without a sharing tunnel or old-preview redirect. `Stop Game.cmd` stops only recorded background processes after checking executable and creation time. Logs and process records are in `work/run/`; `processes.json` identifies the current session. These processes are not Windows services and end when the computer shuts down. Close sharing terminals you start manually yourself.

The official Windows amd64 executable is stored in `work/tools/cloudflared.exe`. It is not installed globally or registered as a Windows service. The initial download is **cloudflared 2026.10.0**, obtained from Cloudflare's official GitHub release; its SHA256 was checked against the published asset digest. The recorded source URL, version and digest are in `work/tools/cloudflared-download.json`. [Cloudflare downloads](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/).

If that local executable is missing, download `cloudflared-windows-amd64.exe` from the official Windows 64-bit link on the downloads page, place it in `work/tools/`, and rename it `cloudflared.exe`. The launcher disables automatic binary updates.

## Verify

Have two devices open the HTTPS address, ready in the same private room and finish a race. Confirm progress and results in both browsers. A successful local page alone does not confirm the tunnel's multiplayer transport; test the public address and its socket connection too.
