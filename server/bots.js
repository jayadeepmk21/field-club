import { getTypingCursor, getTypingWord } from '../shared/typing.js';

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
const finiteOr = (value, fallback) => Number.isFinite(value) ? value : fallback;

export const BOT_ROSTER = Object.freeze([
  { name: 'Dusty Boots', character: 'woody', color: '#6b8059', wpm: 46, accuracy: .95 },
  { name: 'Star Ranger', character: 'buzz', color: '#c59155', wpm: 62, accuracy: .97 },
  { name: 'Saddle Belle', character: 'jessie', color: '#6d87a0', wpm: 54, accuracy: .96 },
  { name: 'Tiny Rex', character: 'rex', color: '#bd7363', wpm: 38, accuracy: .93 },
  { name: 'Lucky Sprout', character: 'alien', color: '#92789b', wpm: 43, accuracy: .95 },
  { name: 'Blue Ribbon', character: 'bopeep', color: '#e8dfc8', wpm: 58, accuracy: .97 },
].map((profile) => Object.freeze(profile)));

const NEIGHBORS = {
  q: 'wa', w: 'qeas', e: 'wrsd', r: 'etdf', t: 'ryfg', y: 'tugh', u: 'yihj', i: 'uojk', o: 'ipkl', p: 'ol',
  a: 'qwsz', s: 'awedxz', d: 'serfcx', f: 'drtgvc', g: 'ftyhbv', h: 'gyujnb', j: 'huikmn', k: 'jiolm', l: 'kop',
  z: 'asx', x: 'zsdc', c: 'xdfv', v: 'cfgb', b: 'vghn', n: 'bhjm', m: 'njk',
  '.': ',', ',': '.', ';': ':', ':': ';', '!': '?', '?': '!', "'": '"', '"': "'", '-': '=', '=': '-', ' ': 'n',
};

/** A brain schedules individual input; only the authoritative mode changes progress. */
export function createBotBrain({ now = Date.now(), random = Math.random, wpm = 50, accuracy = .96, thinkingMs } = {}) {
  const source = typeof random === 'function' ? random : Math.random;
  const roll = () => clamp(finiteOr(source(), .5), 0, .999999999);
  const initialDelay = thinkingMs === undefined ? 600 + roll() * 850 : clamp(finiteOr(thinkingMs, 600), 0, 5000);
  return {
    random: roll,
    wpm: clamp(finiteOr(wpm, 50), 20, 110),
    accuracy: clamp(finiteOr(accuracy, .96), .85, 1),
    nextAt: finiteOr(now, Date.now()) + initialDelay,
    correcting: false,
  };
}

function regularDelay(brain, key) {
  const interval = 60000 / (brain.wpm * 5);
  let delay = interval * (.74 + brain.random() * .52);
  if (key === ' ') delay += interval * .35 + brain.random() * 100;
  else if (/[.,!?;:]/.test(key)) delay += 130 + brain.random() * 270;
  if (brain.random() < .018) delay += 300 + brain.random() * 500;
  return clamp(delay, 70, 1800);
}

function wrongKey(expected, random) {
  const alternatives = NEIGHBORS[expected.toLowerCase()] ?? 'abcdefghijklmnopqrstuvwxyz';
  let key = alternatives[Math.floor(random() * alternatives.length)];
  if (expected >= 'A' && expected <= 'Z') key = key.toUpperCase();
  return key === expected ? (expected === 'x' ? 'c' : 'x') : key;
}

/** Returns one physical-key equivalent when due. It never changes typingState. */
export function nextBotKey(brain, typingState, passage, now) {
  if (!typingState || typingState.finishedAt !== null || typingState.correct >= passage.length || !Number.isFinite(now) || now < brain.nextAt) return null;
  if (typingState.mistake !== null) {
    brain.correcting = true;
    brain.nextAt = now + 90 + brain.random() * 130;
    return 'Backspace';
  }
  // Distance credit is deliberately separate from the text cursor: a human can
  // skip a wrong word and keep typing, and a later cycle can earn that distance.
  // AI follows the same current word, submitting its separator as an actual key.
  const word = getTypingWord(typingState, passage);
  const { letterIndex } = getTypingCursor(typingState, passage);
  const expected = word[letterIndex] ?? (word && letterIndex >= word.length ? ' ' : null);
  if (!expected || !/^[\x20-\x7e]$/.test(expected)) return null;
  if (!brain.correcting && brain.random() >= brain.accuracy) {
    const key = wrongKey(expected, brain.random);
    brain.correcting = true;
    brain.nextAt = now + 190 + brain.random() * 250;
    return key;
  }
  brain.correcting = false;
  brain.nextAt = now + regularDelay(brain, expected);
  return expected;
}
