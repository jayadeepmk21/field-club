/** Stable cosmetic IDs shared by the garage, authoritative rooms, and 3D scene. */
export const CHARACTERS = Object.freeze([
  Object.freeze({ id: 'woody', name: 'Woody', color: '#b78443', description: 'The friendly cowboy and a dependable leader.' }),
  Object.freeze({ id: 'buzz', name: 'Buzz Lightyear', color: '#83a84d', description: 'A space ranger with a brave racing spirit.' }),
  Object.freeze({ id: 'jessie', name: 'Jessie', color: '#bd6550', description: 'The energetic cowgirl, always ready for a ride.' }),
  Object.freeze({ id: 'rex', name: 'Rex', color: '#7d9858', description: 'A cheerful green dinosaur with plenty of heart.' }),
  Object.freeze({ id: 'alien', name: 'Alien', color: '#81a477', description: 'A little three-eyed explorer joining the crew.' }),
  Object.freeze({ id: 'bopeep', name: 'Bo Peep', color: '#83adb8', description: 'A resourceful shepherdess with her own sense of adventure.' }),
]);

export const DEFAULT_CHARACTER = 'woody';
const characterIds = new Set(CHARACTERS.map(({ id }) => id));

/** Untrusted cosmetic input can only resolve to an existing roster entry. */
export function normalizeCharacter(value) {
  if (typeof value !== 'string' || value.length > 32) return DEFAULT_CHARACTER;
  const id = value.trim().toLowerCase();
  return characterIds.has(id) ? id : DEFAULT_CHARACTER;
}
