# Audio sources

Downloaded and source licenses checked on 17 October 2026. These audio files are
served locally by the game; no third-party request is required during play.

| Runtime file | Sound and creator | License | Preparation |
| --- | --- | --- | --- |
| `public/assets/audio/horse-gallop.mp3` | [Horse Gallop Loop.wav](https://freesound.org/people/DeadxCreed/sounds/322448/) by [DeadxCreed](https://freesound.org/people/DeadxCreed/) | [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) | Unchanged HQ MP3 preview, renamed. The source describes modified coconut hoofbeat foley and credits HebronTheatre for the original coconut clacking sound. |
| `public/assets/audio/countryside-birds.mp3` | [Birds Loop](https://freesound.org/people/vdr3/sounds/393699/) by [vdr3](https://freesound.org/people/vdr3/) | [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) | Unchanged HQ MP3 preview, renamed. The creator recorded spring birds in Keszthely, Hungary, then applied low-cut, compression and a 20-second loop edit. |

The Freesound pages above explicitly publish both sounds under CC0. Attribution
is retained as provenance even though CC0 does not require it.

## Interface sounds and finish jingle

The following files are by [Kenney](https://kenney.nl/), from the official
[Interface Sounds](https://kenney.nl/assets/interface-sounds) and
[Music Jingles](https://kenney.nl/assets/music-jingles) packs. Both pack pages and
their included `License.txt` files explicitly publish the assets under
[CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). The game
includes those original license files as
`public/assets/audio/kenney-interface-license.txt` and
`public/assets/audio/kenney-jingles-license.txt`.

| Runtime file in `public/assets/audio/` | Original archive entry | Official pack |
| --- | --- | --- |
| `type-1.ogg` | `Audio/click_001.ogg` | Interface Sounds |
| `type-2.ogg` | `Audio/click_002.ogg` | Interface Sounds |
| `type-3.ogg` | `Audio/click_003.ogg` | Interface Sounds |
| `error.ogg` | `Audio/error_004.ogg` | Interface Sounds |
| `click.ogg` | `Audio/click_004.ogg` | Interface Sounds |
| `ready.ogg` | `Audio/confirmation_001.ogg` | Interface Sounds |
| `countdown.ogg` | `Audio/bong_001.ogg` | Interface Sounds |
| `start.ogg` | `Audio/confirmation_002.ogg` | Interface Sounds |
| `finish.ogg` | `Audio/Pizzicato jingles/jingles_PIZZI00.ogg` | Music Jingles |

These nine Ogg Vorbis files are unmodified archive entries, renamed for the game.
The official ZIPs are retained in `work/audio/kenney/`; the exact selected archive
entries and expected checksums are retained in `work/audio/kenney-selection.json`.

## Local verification and file budget

Original downloaded files are retained under `work/audio/original/`. Exact source
and CDN URLs, byte sizes, SHA-256 checksums and format checks are recorded in
`work/audio/download-manifest.json`. Re-run `python work/audio/verify_downloads.py`
to check all file hashes, MP3 frame structures and original/runtime byte identity.
For the Ogg files the script validates page CRCs, serial/sequence continuity,
packet boundaries, codec identification and comment/setup headers, stream start
and end flags, monotonically increasing sample granules and positive durations.
It also compares every selected Kenney file directly against its original ZIP
entry, checks the expected 11 audio files and enforces a 650,000-byte audio budget.
These are offline structural checks; they do not replace browser decoding or
listening during integration.

The hoof loop is nominally 2.995 seconds, mono 44.1 kHz (70,825 bytes); the birds
loop is nominally 20 seconds, stereo 48 kHz (464,784 bytes). MP3 encoder padding
can make the encoded frame durations slightly longer than these source durations.
All 11 runtime audio assets together are **598,377 bytes**; the directory including
the two license files is **599,433 bytes**. No audio file was cropped, normalized
or re-encoded locally; the game applies volume and playback-rate changes at runtime.
