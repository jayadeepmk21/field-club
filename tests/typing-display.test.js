import test from 'node:test';
import assert from 'node:assert/strict';
import { wordLetterStates, wordDisplayState } from '../client/typing-display.js';

test('a wrong letter stays red while following matching letters can still turn correct', () => {
  assert.deepEqual(wordLetterStates('past', 'pxst').map(letter => letter.state), ['correct', 'incorrect', 'correct', 'correct']);
  assert.equal(wordLetterStates('Past', 'past')[0].state, 'incorrect', 'custom passages retain exact case');
});

test('extra letters remain visible, and early Space shows omitted letters as missed', () => {
  assert.deepEqual(wordLetterStates('past', 'pasts').at(-1), { char: 's', state: 'incorrect extra' });
  assert.deepEqual(wordLetterStates('past', 'pa', true).map(letter => letter.state), ['correct', 'correct', 'missed', 'missed']);
  assert.deepEqual(wordLetterStates('past', 'pa').map(letter => letter.state), ['correct', 'correct', 'pending', 'pending']);
});

test('committed errors survive snapshots and reopening restores the active word', () => {
  const state = { wordIndex: 2, wordInput: 'gr', wordHistory: [{ index: 0, input: 'past', correct: true }, { index: 1, input: 'te', correct: false }] };
  assert.deepEqual(wordDisplayState(1, state), { input: 'te', committed: true, active: false, correct: false });
  assert.deepEqual(wordDisplayState(2, state), { input: 'gr', committed: false, active: true, correct: false });
  assert.deepEqual(wordDisplayState(3, state), { input: '', committed: false, active: false, correct: false });
  state.wordIndex = 1; state.wordInput = 'te'; state.wordHistory.pop();
  assert.deepEqual(wordDisplayState(1, state), { input: 'te', committed: false, active: true, correct: false });
});
