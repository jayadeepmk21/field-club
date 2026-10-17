import test from 'node:test';
import assert from 'node:assert/strict';
import { TypingPrediction } from '../shared/prediction.js';
import { applyTypingKey, createTypingState } from '../shared/typing.js';

function authority(lastSeq, keys, passage = 'cat', startsAt = 1000) {
  const inputState = createTypingState();
  keys.forEach((key, index) => applyTypingKey(inputState, passage, key, startsAt + 100 * (index + 1)));
  return { lastSeq, inputState };
}

test('delayed confirmations replay pending inputs once and older acknowledgements cannot roll the cursor back', () => {
  const prediction = new TypingPrediction();
  prediction.reset('round-one');
  prediction.receive(authority(0, []));
  assert.equal(prediction.predict(1, 'c', 'cat', 1000, 1100).correct, 1);
  assert.equal(prediction.predict(2, 'a', 'cat', 1000, 1200).correct, 2);
  assert.equal(prediction.view('cat', 1000, 1250).correct, 2);
  assert.equal(prediction.view('cat', 1000, 1275).state.correctKeystrokes, 2);
  assert.equal(prediction.receive(authority(2, ['c', 'a'])), true);
  assert.equal(prediction.view('cat', 1000, 1300).pendingCount, 0);
  assert.equal(prediction.receive(authority(1, ['c'])), false);
  assert.equal(prediction.view('cat', 1000, 1350).correct, 2);
  const newer = authority(2, ['c', 'a']);
  prediction.receive(newer);
  newer.inputState.correct = 0;
  assert.equal(prediction.view('cat', 1000, 1400).correct, 2, 'authority is cloned');
});

test('pending typos advance the word input and Backspace correction replays accurately after partial confirmation', () => {
  const prediction = new TypingPrediction();
  prediction.reset('round-one');
  prediction.receive(authority(0, []));
  prediction.predict(1, 'c', 'cat', 1000, 1100);
  const typo = prediction.predict(2, 'z', 'cat', 1000, 1200);
  assert.equal(typo.mistake, 'z');
  assert.equal(typo.errors, 1);
  const continued = prediction.predict(3, 't', 'cat', 1000, 1300);
  assert.equal(continued.correct, 2, 'a matching later position earns distance despite the earlier typo');
  assert.equal(continued.state.wordInput, 'czt');
  prediction.predict(4, 'Backspace', 'cat', 1000, 1400);
  prediction.predict(5, 'Backspace', 'cat', 1000, 1500);
  assert.equal(prediction.predict(6, 'a', 'cat', 1000, 1600).correct, 2);
  prediction.receive(authority(3, ['c', 'z', 't']));
  const reconciled = prediction.view('cat', 1000, 1700);
  assert.equal(reconciled.correct, 2);
  assert.equal(reconciled.errors, 1);
  assert.equal(reconciled.accuracy, 75);
  assert.equal(reconciled.mistake, null);
  assert.equal(reconciled.state.wordInput, 'ca');
  assert.equal(reconciled.pendingCount, 3);
});

test('early spaces, extras, and incorrect-word re-entry survive reconciliation without sharing history', () => {
  const passage = 'cat dog';
  const keys = ['c', 'a', ' ', 'd', 'o', 'g', 's', ' '];
  const prediction = new TypingPrediction();
  prediction.reset('word-input-round');
  prediction.receive(authority(0, [], passage));
  for (let index = 0; index < keys.length; index += 1) prediction.predict(index + 1, keys[index], passage, 1000, 1100 + index * 100);
  const initial = prediction.view(passage, 1000, 2000);
  assert.equal(initial.correct, 5, 'missing and extra characters award no distance or separator');
  assert.equal(initial.state.wordIndex, 2);
  assert.equal(initial.state.wordInput, '');
  assert.equal(initial.errors, 3, 'one extra letter and two incorrect word commits count as historical errors');
  const snapshot = authority(3, keys.slice(0, 3), passage);
  prediction.receive(snapshot);
  snapshot.inputState.wordHistory[0].input = 'mutated';
  snapshot.inputState.wordHistory[0].credit = 1000;
  const replayed = prediction.view(passage, 1000, 2100);
  assert.equal(replayed.correct, 5);
  assert.equal(replayed.state.wordHistory[0].input, 'ca', 'incoming history is deeply cloned');
  replayed.state.wordHistory[0].input = 'view-mutated';
  assert.equal(prediction.view(passage, 1000, 2150).state.wordHistory[0].input, 'ca', 'views cannot mutate future reconciliation');
  const reopened = prediction.predict(9, 'Backspace', passage, 1000, 2200);
  assert.equal(reopened.state.wordIndex, 1);
  assert.equal(reopened.state.wordInput, 'dogs');
  assert.equal(reopened.correct, 5);
  const cleared = prediction.predict(10, 'DeleteWord', passage, 1000, 2300);
  assert.equal(cleared.state.wordInput, '');
  assert.equal(cleared.correct, 2, 'clearing the reopened word removes its earned distance');
  prediction.receive(authority(8, keys, passage));
  const reconciled = prediction.view(passage, 1000, 2400);
  assert.equal(reconciled.state.wordIndex, 1);
  assert.equal(reconciled.state.wordInput, '');
  assert.equal(reconciled.correct, 2);
  assert.equal(reconciled.pendingCount, 2);
});

test('disjoint confirmed sequences and rate rejections remove only covered or rejected inputs', () => {
  const prediction = new TypingPrediction();
  prediction.reset('round-one');
  prediction.receive(authority(0, []));
  prediction.predict(1, 'c', 'cats', 1000, 1100);
  prediction.predict(3, 'a', 'cats', 1000, 1200);
  prediction.predict(7, 't', 'cats', 1000, 1300);
  prediction.predict(8, 's', 'cats', 1000, 1400);
  prediction.reject(7);
  const rateRejected = prediction.view('cats', 1000, 1500);
  assert.equal(rateRejected.correct, 2);
  assert.equal(rateRejected.mistake, 's', 'subsequent physical input is replayed against the corrected cursor');
  assert.equal(rateRejected.pendingCount, 3);
  prediction.receive(authority(7, ['c', 'a'], 'cats'));
  assert.equal(prediction.view('cats', 1000, 1600).pendingCount, 1);
  assert.equal(prediction.view('cats', 1000, 1600).correct, 2);
  prediction.receive(authority(3, ['c', 'a'], 'cats'));
  prediction.reject(1);
  assert.equal(prediction.view('cats', 1000, 1700).pendingCount, 1);
});

test('local completion is visual until server confirmation; reset starts a fresh bounded round', () => {
  const prediction = new TypingPrediction();
  prediction.reset('round-one');
  prediction.receive(authority(0, []));
  prediction.predict(1, 'c', 'cat', 1000, 1100);
  prediction.predict(2, 'a', 'cat', 1000, 1200);
  const finish = prediction.predict(3, 't', 'cat', 1000, 1300);
  assert.equal(finish.progress, 1);
  assert.equal(finish.predictedFinished, true);
  assert.equal(finish.finishedAt, null);
  prediction.receive(authority(3, ['c', 'a', 't']));
  assert.equal(prediction.view('cat', 1000, 1400).finishedAt, 1300);
  assert.equal(prediction.view('cat', 1000, 1400).predictedFinished, false);
  prediction.reset('round-one');
  assert.equal(prediction.view('cat', 1000, 1400).correct, 3, 'repeat snapshots do not reset the same round');
  prediction.reset('round-two');
  assert.equal(prediction.view('cat', 2000, 2100).correct, 0);
  prediction.receive(authority(0, []));
  const longPassage = 'a'.repeat(500);
  for (let seq = 1; seq <= 256; seq += 1) prediction.predict(seq, 'a', longPassage, 2000, 2000 + seq);
  const bounded = prediction.view(longPassage, 2000, 2300);
  assert.equal(bounded.pendingCount, 128);
  assert.equal(bounded.correct, 128);
  prediction.reset('round-three');
  assert.equal(prediction.view(longPassage, 3000, 3100).pendingCount, 0);
  assert.equal(prediction.predict(1, 'paste', 'cat', 3000, 3100).pendingCount, 0);
});
