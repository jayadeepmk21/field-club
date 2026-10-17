import test from 'node:test';
import assert from 'node:assert/strict';
import { createTypingState, cloneTypingState, applyTypingKey, typingMetrics, getTypingWords, getTypingCursor } from '../shared/typing.js';
import { PASSAGES, selectPassage } from '../shared/passages.js';

function type(state, passage, input, now = 1000) {
  for (const key of input) applyTypingKey(state, passage, key, now);
}

test('a wrong letter moves the caret and later letters still earn distance', () => {
  const state = createTypingState();
  type(state, 'cat dog', 'czt');
  assert.equal(state.wordInput, 'czt');
  assert.equal(state.correct, 2);
  assert.equal(state.errors, 1);
  assert.equal(state.mistake, 'z');
  assert.deepEqual(getTypingCursor(state, 'cat dog'), { wordIndex: 0, letterIndex: 3, word: 'cat', input: 'czt' });
  applyTypingKey(state, 'cat dog', ' ', 1100);
  assert.equal(state.wordIndex, 1);
  assert.equal(state.wordInput, '');
  assert.equal(state.mistake, null);
  assert.equal(state.correct, 2, 'an incorrect word earns no separator distance');
  assert.equal(state.wordHistory[0].correct, false);
});

test('Backspace and word deletion correct input without farming distance or erasing accuracy history', () => {
  const state = createTypingState();
  type(state, 'cat dog', 'cz');
  applyTypingKey(state, 'cat dog', 'Backspace', 1100);
  assert.equal(state.mistake, null);
  assert.equal(state.wordInput, 'c');
  type(state, 'cat dog', 'at');
  assert.equal(state.correct, 3);
  applyTypingKey(state, 'cat dog', 'Backspace', 1200);
  assert.equal(state.correct, 2);
  applyTypingKey(state, 'cat dog', 't', 1300);
  assert.equal(state.correct, 3);
  applyTypingKey(state, 'cat dog', 'DeleteWord', 1400);
  assert.equal(state.correct, 0);
  assert.equal(state.correctKeystrokes, 4);
  assert.equal(typingMetrics(state, 7, 0, 60000).accuracy, 80);
  assert.equal(state.errors, 1);
});

test('early Space and extra letters never block the next word or award missing distance', () => {
  const state = createTypingState();
  type(state, 'cat dog', 'ca dognn ');
  assert.equal(state.wordIndex, 2);
  assert.equal(state.correct, 5);
  assert.equal(state.errors, 4);
  assert.equal(state.wordHistory[0].input, 'ca');
  assert.equal(state.wordHistory[1].input, 'dognn');
  type(state, 'cat dog', 'ca', 2000);
  assert.equal(state.correct, 7);
  assert.equal(state.finishedAt, 2000, 'shared words continue until earned distance reaches the line');
});

test('only previous incorrect words reopen and their credit is removed before retyping', () => {
  const state = createTypingState();
  type(state, 'cat dog pig', 'ca ');
  applyTypingKey(state, 'cat dog pig', 'Backspace', 1100);
  assert.equal(state.wordIndex, 0);
  assert.equal(state.wordInput, 'ca');
  assert.equal(state.committedCorrect, 0);
  assert.equal(state.correct, 2);
  type(state, 'cat dog pig', 't ');
  assert.equal(state.correct, 4);
  applyTypingKey(state, 'cat dog pig', 'Backspace', 1200);
  assert.equal(state.wordIndex, 1, 'a correct submitted word stays committed');
  assert.equal(state.correct, 4);
  type(state, 'cat dog pig', 'dXg ');
  applyTypingKey(state, 'cat dog pig', 'DeleteWord', 1300);
  assert.equal(state.wordIndex, 1);
  assert.equal(state.wordInput, '');
  assert.equal(state.correct, 4);
  type(state, 'cat dog pig', 'dog pig', 2000);
  assert.equal(state.finishedAt, 2000);
  assert.equal(state.correct, 11);
});

test('default text is lowercase without punctuation; custom text still marks case and punctuation errors', () => {
  assert.ok(PASSAGES.every((passage) => /^[a-z]+(?: [a-z]+)*$/.test(passage)));
  const passage = selectPassage(2);
  assert.ok(passage.startsWith('past '));
  const state = createTypingState();
  type(state, passage, 'past');
  assert.equal(state.correct, 4);
  assert.equal(state.errors, 0);
  const custom = createTypingState();
  type(custom, 'Past, gate.', 'past.');
  assert.equal(custom.wordInput, 'past.');
  assert.equal(custom.correct, 3);
  assert.equal(custom.errors, 2);
});

test('paste, navigation, control keys, empty Space and arbitrary payloads cannot advance', () => {
  const state = createTypingState();
  for (const key of ['race', 'Enter', 'Tab', '\n', 'ArrowRight', {}, null, '', ' ']) {
    assert.equal(applyTypingKey(state, 'race', key, 1000).accepted, false);
  }
  assert.equal(state.correct, 0);
  assert.equal(state.errors, 0);
});

test('input extras and editable history are bounded and cloned independently', () => {
  const state = createTypingState(), passage = 'a '.repeat(100).trim();
  for (let index = 0; index < 50; index += 1) type(state, passage, 'x ');
  assert.equal(state.wordHistory.length, 32);
  for (let index = 0; index < 21; index += 1) applyTypingKey(state, passage, 'x', 1000);
  assert.equal(state.wordInput.length, 21);
  assert.equal(applyTypingKey(state, passage, 'x', 1000).reason, 'word-too-long');
  const copy = cloneTypingState(state);
  copy.wordHistory[0].input = 'changed';
  assert.equal(state.wordHistory[0].input, 'x');
  assert.ok(Object.isFrozen(getTypingWords(passage)));
});

test('finish freezes state, WPM and combo, including an extra-cycle separator finish', () => {
  const state = createTypingState(), passage = 'a'.repeat(100);
  for (let index = 0; index < 100; index += 1) applyTypingKey(state, passage, 'a', index * 600);
  const first = typingMetrics(state, passage.length, 0, 60000);
  assert.equal(first.combo, 8);
  assert.equal(first.progress, 1);
  assert.equal(first.wpm, 20);
  const frozen = cloneTypingState(state);
  assert.equal(applyTypingKey(state, passage, 'Backspace', 65000).reason, 'finished');
  assert.deepEqual(state, frozen);
  assert.deepEqual(typingMetrics(state, passage.length, 0, 120000), first);
  const separatorFinish = createTypingState();
  type(separatorFinish, 'cat dog', 'catx xxx cat', 1000);
  assert.equal(separatorFinish.correct, 6);
  assert.equal(separatorFinish.finishedAt, null);
  assert.equal(applyTypingKey(separatorFinish, 'cat dog', ' ', 2000).result, 'finished');
  assert.equal(separatorFinish.correct, 7);
  assert.equal(separatorFinish.finishedAt, 2000);
});
