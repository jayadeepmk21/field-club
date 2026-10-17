# Field Club art direction

## Willow Park

The chosen direction is a warm countryside horse race with a playful, tactile 3D world. A flat 650-metre course forms its spine, with mown turf and worn shoulders meeting rolling meadow ground. Grass tufts, small flowers, soil patches and approach paths share the same green/earth palette as the distant terrain, sky and fog.

The user's JAYFRONT painted leaf-card, branch, bark and wind construction supplies four distinct profiles: spreading oaks, white-bark birches, outer-slope pines and compact orchard plantings. There are 232 trees in deliberate groves and clearings. The exact construction and rendering adaptations are documented in [JAYFRONT-TREES.md](JAYFRONT-TREES.md).

Nine cottages use three different forms: a timber-trimmed gable, a cross-gabled bay cottage and a hipped-roof orchard house. Two barns anchor the course. Roof thickness, eaves, fitted windows and shutters, chimneys, porches, stone foundations and garden edges give the village physical detail. The terrain, village and vegetation use one layout and palette in `client/countryside-layout.js`. The integrated home and six-rider race were inspected in the local and public browser; timing evidence is scoped in [verification](VERIFICATION.md).

This Toy Story fan character build uses the six selected crew identities: Woody, Buzz Lightyear, Jessie, Rex, Alien and Bo Peep. Each has its own recognizable silhouette and colours. The multiplayer protocol preserves that choice for everyone in the room. All choices share the same typing mechanics.

## Premium website, focused race

The Field Club website takes its editorial cues from UNLOCKED: cream and forest green, a spacious serif headline, quiet metadata, a clear primary action and a framed scenic view. Joining a public race, creating a private room, entering a code and starting practice stay easy to find. Character choices should read as a considered cast selection.

During a race, the menu header gives way to the full game view. Three lines of words, a smooth slim caret, time and live standings have priority. Correct letters are distinguished from red incorrect, missed or extra letters. Input keeps flowing through errors; Space advances words, Backspace edits and Ctrl+Backspace clears the editable word. UI should remain readable over daylight scenery. Horse motion supports typing feedback while the word panel keeps the current line in view.

## Local project references

The existing projects were inspected read-only:

- JAYFRONT, `making_games/game1/src/game/environment.ts`: layered grass, shrubs, broadleaf trees and pines; bark and leaf texture variation; gentle wind; warm sun and fog-softened distant scenery.
- UNLOCKED, `AR-VR Project/VR1/VR1/Unlocked/src/rooms/room5/`: countryside farmhouses, barns, pitched roofs, porches, wooden trim, textured walls, and separate near/middle/far vegetation bands.
- UNLOCKED, `src/components/CampaignUI.tsx` and `src/app/globals.css`: serif-led split composition, a selected-world preview, restrained sage actions, subtle borders and generous space.

The earlier sci-fi design notes and verification reports are retained under `work/design-history/` as historical work. Current art and animation quality must be judged from the Field Club build and its own verification evidence.

## Gameplay requirements

Room seats represent human players or explicitly labelled AI rivals. AI identity appears in the lobby, standings, results and 3D nameplates; it is never presented as a connected human. Matching letters earn horse distance while incorrect letters remain editable without blocking the next input. Fully correct words also earn their following separator; further shared word cycles supply opportunities to earn distance missed through errors. AI emits individual keys through the same authoritative typing rules. Local prediction makes human typing responsive while server confirmation determines finishes and winners. Future fighting, obstacle and survival modes remain future work. The word-based typing revision preserves the site, 3D scene and room flows.
