# Run Field Club and connect

## Addresses and process lifetime

The local play address for the resumed 17 October 2026 session is [localhost:3000](http://localhost:3000). The earlier server, port-3001 redirect and temporary public tunnel had ended before the session resumed. The old sharing URLs are historical and offline; no current public tunnel is running. Public and local browser results, with their dates and scope, are in [verification](VERIFICATION.md).

Current background processes are recorded in `work/run/processes.json`, including creation times. `Stop Game.cmd` stops only the matching recorded processes; separately close terminals you start manually. These processes end when the computer shuts down. Starting a new temporary tunnel produces a new address.

## Local development

For a future development session, stop the existing server first, then run `npm install` and `npm run dev` from the project folder. Open `http://localhost:3000`. Vite runs inside the Node server, so browser assets and Socket.IO share a port and origin.

Choose a character from the six-rider crew before joining. Room snapshots preserve each player's choice, including a reconnect. All character choices use the same typing rules and race conditions.

On Windows, double-click `Launch Game.cmd` for the same development startup. It checks for Node, installs dependencies when `node_modules/` is absent, and starts the game in its terminal. The launcher displays the browser URL; keep that terminal open throughout play.

The default listener is `0.0.0.0:3000`. Change it for the current PowerShell session if necessary:

```powershell
$env:PORT = '3001'
npm run dev
```

The previous port-3001 preview redirect is no longer running. Use the production address on port 3000 for this session, or choose a free port for separate development.

To restrict access to this computer, set `$env:HOST = '127.0.0.1'` before starting. To restore the default after setting a variable, use `Remove-Item Env:PORT` or `Remove-Item Env:HOST`.

## Same network

1. Start the server on the host computer.
2. Use `ipconfig` to find its active Wi-Fi or Ethernet IPv4 address.
3. On another computer on the same network, open `http://THAT-IP:3000`.
4. Create a private room and share its code, or join public matchmaking.
5. Set every player ready. The private host starts a private race; public rooms start automatically when their requirements are met.

If Windows asks whether Node can use the network, allow the intended private network. Managed, guest and school Wi-Fi may isolate devices. A phone can display the game, but competitive input is designed for a physical keyboard.

## Production preview

Run `npm run build` then `npm start`. The build creates `dist/` and native Brotli/gzip sidecars for `assets/racehorse.glb`; the server negotiates a supported compressed representation at that model's existing URL. Rebuild after changes to frontend source or public assets. Server changes require restarting the process.

## Audio controls

Use the home or race sound icon to mute/unmute. Settings provides **Game sounds**, a saved **Sound volume** slider from 0–100%, and **Test sound**. New preferences default to enabled at 65%; an earlier saved mute remains muted. Test sound enables and unlocks audio through a browser gesture, then plays the ready cue. At zero volume all channels stop; muting also suspends the audio context. A hidden tab stops its sounds and resumes ambience when it returns.

Hoofbeats follow positive earned progress from your own typing. They fade after about 400ms without movement, during correction that removes distance, and at finish. Birds provide the home/lobby/race ambience. All eleven clips are served from `public/assets/audio/`; their [sources and CC0 licenses](AUDIO-CREDITS.md) are documented locally.

## Common issues

| Symptom | Check |
| --- | --- |
| Port already in use | Stop the previous server or choose another `PORT` |
| A friend cannot open the page | Check the host IP, same network, `HOST`, firewall and whether the terminal is still running |
| A room code cannot be found | Both players must use the same server URL; local servers have separate rooms |
| Public room waits | Ready up first. Open seats fill with AI after eight seconds; six ready humans skip this wait. The derby starts automatically when every connected human is ready |
| Private race does not start | Invite a friend or enable AI riders, ready up, then have the connected host start |
| Multiplayer disconnects online | Verify the reverse proxy supports the `/socket.io/` WebSocket upgrade and HTTP polling |
| Blank 3D world | Enable browser hardware acceleration and use a browser/device with WebGL support |
| Sound is silent | Open Settings, enable Game sounds, set Sound volume above zero and click Test sound. Existing saved mute preferences are preserved. Also check the browser tab/site mute and system output |
| Hoofbeats stop while idle | Hoofbeats follow your own positive typing progress and fade after about 400ms without movement; birds and interface cues have separate channels |
| No typing response | Wait until GO, close open dialogs, then click the word panel or press Enter. Typing while a game control has focus is supported. Errors appear red and do not lock input |
| Horse distance differs from the word caret | Only matching letters and separators after fully correct words earn distance. Errors and skipped letters can require another cycle of shared words |
| Cannot Backspace into a completed word | Only the current word and immediately previous incorrect word are editable; correct committed words stay complete. Ctrl+Backspace clears the editable word |
| Production assets look old | Rebuild, restart and refresh the browser |

A short disconnect has a reconnect grace period. Staying disconnected beyond that period removes a lobby seat or marks a racing player as disconnected. A server restart discards its in-memory rooms and requires everyone to join a new room.
