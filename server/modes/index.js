import { RaceMode } from './race.js';

// New modes implement the same input/state lifecycle and register here.
export const modes = new Map([[RaceMode.id, RaceMode]]);

export function getMode(id = 'race') {
  return modes.get(id) ?? null;
}
