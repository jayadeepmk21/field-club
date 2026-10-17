import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_ROSTER, createBotBrain, nextBotKey } from '../server/bots.js';
import { applyTypingKey, createTypingState, typingMetrics } from '../shared/typing.js';

function seeded(seed = 41) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

test('bot roster has six distinct character profiles with realistic difficulty', () => {
  assert.equal(BOT_ROSTER.length, 6);
  assert.equal(new Set(BOT_ROSTER.map((profile) => profile.character)).size, 6);
  assert.ok(BOT_ROSTER.every((profile) => profile.name && /^#[\da-f]{6}$/i.test(profile.color) && profile.wpm >= 30 && profile.wpm <= 80 && profile.accuracy > .9 && profile.accuracy < 1));
});

test('thinking delay and per-key pacing are bounded, do not catch up in bursts, and leave state untouched', () => {
  const brain = createBotBrain({ now: 1000, random: () => .5, wpm: 60, accuracy: 1, thinkingMs: 500 });
  const state = createTypingState(), before = structuredClone(state);
  assert.equal(brain.nextAt, 1500);
  assert.equal(nextBotKey(brain, state, 'cat', 1499), null);
  assert.equal(nextBotKey(brain, state, 'cat', 1500), 'c');
  assert.deepEqual(state, before, 'caller must apply returned input through the mode');
  assert.ok(brain.nextAt > 1570 && brain.nextAt < 2100);
  assert.equal(nextBotKey(brain, state, 'cat', 1500), null);
  assert.equal(nextBotKey(brain, state, 'cat', 9000), 'c');
  assert.ok(brain.nextAt > 9000, 'a late tick emits one key rather than replaying missed ticks');
  assert.equal(nextBotKey(brain, state, 'cat', 9000), null);
  assert.equal(createBotBrain({ wpm: 999, accuracy: 0, thinkingMs: -100, now: 0 }).wpm, 110);
});

test('a mistake must use Backspace and then the correct letter through the same typing engine', () => {
  const brain = createBotBrain({ now: 0, random: () => .99, accuracy: .9, thinkingMs: 0 });
  const state = createTypingState();
  const wrong = nextBotKey(brain, state, 'cat', 0);
  assert.notEqual(wrong, 'c'); assert.equal(wrong.length, 1);
  assert.equal(applyTypingKey(state, 'cat', wrong, 0).result, 'mistake');
  assert.equal(state.correct, 0); assert.equal(state.errors, 1);
  assert.equal(state.wordInput, wrong, 'incorrect input advances the word cursor instead of locking it');
  const repairAt = brain.nextAt;
  assert.equal(nextBotKey(brain, state, 'cat', repairAt - 1), null);
  assert.equal(nextBotKey(brain, state, 'cat', repairAt), 'Backspace');
  applyTypingKey(state, 'cat', 'Backspace', repairAt);
  const correctAt = brain.nextAt;
  assert.equal(nextBotKey(brain, state, 'cat', correctAt), 'c');
  applyTypingKey(state, 'cat', 'c', correctAt);
  assert.equal(state.correct, 1); assert.equal(state.mistake, null); assert.equal(state.errors, 1);
});

test('word and punctuation pauses add readable breathing room at the same base tempo', () => {
  const interval = (passage, prefix, expected) => {
    const brain = createBotBrain({ now: 0, random: () => .5, wpm: 60, accuracy: 1, thinkingMs: 0 });
    const state = createTypingState();
    for (const key of prefix) applyTypingKey(state, passage, key, 0);
    assert.equal(nextBotKey(brain, state, passage, 0), expected);
    return brain.nextAt;
  };
  const letter = interval('a b', '', 'a');
  const separator = interval('a b', 'a', ' ');
  const punctuation = interval('a. b', 'a', '.');
  assert.ok(separator > letter);
  assert.ok(punctuation > separator);
});

test('AI follows the word cursor after a skipped mistake, then earns missing distance in another cycle', () => {
  const passage = 'cat dog';
  const state = createTypingState();
  applyTypingKey(state, passage, 'x', 0);
  applyTypingKey(state, passage, ' ', 1);
  applyTypingKey(state, passage, 'd', 2);
  assert.equal(state.correct, 1);
  assert.equal(state.wordIndex, 1);
  assert.equal(state.wordInput, 'd');
  const before = structuredClone(state);
  const brain = createBotBrain({ now: 2, random: () => .5, wpm: 60, accuracy: 1, thinkingMs: 0 });
  assert.equal(nextBotKey(brain, state, passage, 2), 'o', 'distance index 1 would incorrectly choose a');
  assert.deepEqual(state, before, 'AI cannot mutate active input or committed history');
  applyTypingKey(state, passage, 'o', 2);
  const transcript = ['o'];
  for (let attempts = 0; attempts < 20 && state.finishedAt === null; attempts += 1) {
    const now = brain.nextAt, key = nextBotKey(brain, state, passage, now);
    assert.notEqual(key, null);
    transcript.push(key);
    applyTypingKey(state, passage, key, now);
  }
  assert.equal(state.correct, passage.length);
  assert.ok(state.wordIndex >= 2, 'missing distance is completed using the continued word sequence');
  assert.equal(transcript.join(''), 'og cat ');
});

test('AI respects exact uppercase and punctuation in custom words', () => {
  const passage = 'Past the trees.';
  const state = createTypingState();
  const brain = createBotBrain({ now: 0, random: () => .5, wpm: 60, accuracy: 1, thinkingMs: 0 });
  let transcript = '';
  for (let attempts = 0; attempts < passage.length + 5 && state.finishedAt === null; attempts += 1) {
    const now = brain.nextAt, key = nextBotKey(brain, state, passage, now);
    assert.notEqual(key, null);
    transcript += key;
    applyTypingKey(state, passage, key, now);
  }
  assert.equal(transcript, passage);
  assert.equal(state.errors, 0);
  assert.equal(state.correct, passage.length);
  assert.notEqual(state.finishedAt, null);
});

test('seeded brains finish deterministically with real errors, variable intervals, and plausible measured WPM', () => {
  const passage = 'The sunny field is ready for a friendly race. Keep your rhythm and ride toward the finish line.';
  const run = () => {
    const brain = createBotBrain({ now: 0, random: seeded(), wpm: 55, accuracy: .94, thinkingMs: 0 });
    const state = createTypingState(), transcript = [];
    for (let attempts = 0; attempts < passage.length * 4 && state.finishedAt === null; attempts += 1) {
      const now = brain.nextAt, key = nextBotKey(brain, state, passage, now);
      assert.ok(key !== null);
      transcript.push([now, key]);
      applyTypingKey(state, passage, key, now);
    }
    assert.equal(state.correct, passage.length);
    assert.ok(state.finishedAt !== null && state.errors > 0);
    assert.ok(transcript.some(([, key]) => key === 'Backspace'));
    const metrics = typingMetrics(state, passage.length, 0, state.finishedAt);
    assert.ok(metrics.wpm > 25 && metrics.wpm < 65);
    assert.equal(nextBotKey(brain, state, passage, brain.nextAt), null);
    return { state, transcript, metrics };
  };
  assert.deepEqual(run(), run());
});

test('the six profiles finish at distinct natural paces while correcting their own errors', () => {
  const passage = 'the sunny field is ready for a friendly race keep your rhythm and ride toward the finish line';
  const finishes = BOT_ROSTER.map((profile, index) => {
    const brain = createBotBrain({ now: 0, random: seeded(71 + index), ...profile, thinkingMs: 0 });
    const state = createTypingState();
    let backspaces = 0;
    for (let attempts = 0; attempts < passage.length * 4 && state.finishedAt === null; attempts += 1) {
      const now = brain.nextAt, key = nextBotKey(brain, state, passage, now);
      assert.notEqual(key, null);
      if (key === 'Backspace') backspaces += 1;
      applyTypingKey(state, passage, key, now);
      assert.ok(brain.nextAt > now, 'AI never emits a same-tick catch-up burst');
    }
    assert.equal(state.correct, passage.length, profile.name);
    assert.notEqual(state.finishedAt, null, profile.name);
    assert.ok(state.errors > 0 && backspaces > 0, `${profile.name} repairs real mistakes`);
    return state.finishedAt;
  });
  assert.equal(new Set(finishes).size, BOT_ROSTER.length);
  assert.ok(Math.max(...finishes) - Math.min(...finishes) > 8000);
});
