// Original, ASCII-only passages. Every participant receives the same passage.
export const PASSAGES = Object.freeze([
  'The morning sun warms the white rails as the horses gather at the gate. Beyond the track, a red barn rests between the trees. Take a breath and settle into your stride. Every careful word brings the finish a little closer. The field is open, and a good race is waiting for us.',
  'A gentle breeze moves through the paddock. Boots tap against the fence while friends share stories of the last race. Soon the bell will ring and the quiet will turn to thunder. Keep your hands relaxed, watch the next word, and trust the steady rhythm that carries you home.',
  'Past the little houses and the tall oak trees, the course opens into a sea of green. Six riders share the same starting line. Each has a different style, but the finish is there for everyone. Find a pace you can hold, correct a small stumble, and give the final stretch your best.',
  'The stable doors open to another bright afternoon. We brush the horses, straighten the saddles, and walk slowly toward the track. There is no secret to a fine ride. Be patient at the start, stay focused through the middle, and leave a little courage for the run to the post.',
  'Some days the best adventure is waiting just outside the door. A winding path, a wooden fence, and a few familiar faces can make an ordinary afternoon feel special. Today we race for the fun of it. Let the words come one at a time, and enjoy the open fields along the way.',
].map((passage) => passage.toLowerCase().replace(/[^a-z ]/g, '').replace(/ +/g, ' ').trim()));

export function selectPassage(index = Math.floor(Math.random() * PASSAGES.length)) {
  return PASSAGES[((index % PASSAGES.length) + PASSAGES.length) % PASSAGES.length];
}
