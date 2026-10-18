import test from 'node:test';
import assert from 'node:assert/strict';
import { typingViewportShift } from '../client/typing-viewport.js';

test('one-line typing view keeps the active line visible from the first word onward', () => {
  for (const wordTop of [0, 32, 64, 320]) {
    const shift = typingViewportShift(wordTop, 32, 32);
    assert.equal(wordTop - shift, 0);
    assert.equal(wordTop + 32 - shift, 32);
  }
});

test('a partial second line cannot push the active line below the visible area', () => {
  for (const viewportHeight of [32.5, 48, 63.99]) {
    const shift = typingViewportShift(96, 32, viewportHeight);
    assert.equal(96 - shift, 0, 'context must not consume the only complete line');
    assert.ok(96 + 32 - shift <= viewportHeight);
  }
  assert.equal(typingViewportShift(96, 32, 24), 96, 'a clipped viewport shows the active line from its top');
});

test('two- and three-line views retain one prior line without scrolling above the passage', () => {
  for (const viewportHeight of [64, 96]) {
    assert.equal(typingViewportShift(0, 32, viewportHeight), 0);
    assert.equal(typingViewportShift(32, 32, viewportHeight), 0);
    const shift = typingViewportShift(128, 32, viewportHeight);
    assert.equal(128 - shift, 32, 'one prior line remains visible');
    assert.ok(128 + 32 - shift <= viewportHeight);
  }
});

test('keyboard shrink, reopening and width reflow recompute visibility for the same active word', () => {
  const lineHeight = 30;
  const layouts = [
    { wordTop: 90, height: 90 },
    { wordTop: 90, height: 30 },
    { wordTop: 150, height: 45 },
    { wordTop: 150, height: 90 },
    { wordTop: 30, height: 60 }
  ];
  for (const { wordTop, height } of layouts) {
    const shift = typingViewportShift(wordTop, lineHeight, height);
    assert.ok(wordTop - shift >= 0, 'the current word must not scroll above the viewport');
    assert.ok(wordTop + lineHeight - shift <= height, 'the active line must remain fully visible after each layout');
  }
});

test('fractional line geometry preserves full active-line bounds across wrapped positions', () => {
  for (const lineHeight of [23.5, 29.25, 32, 47.75]) {
    for (const visibleLines of [1, 1.1, 1.99, 2, 2.1, 3]) {
      const height = lineHeight * visibleLines;
      for (const wordTop of [0, lineHeight, lineHeight * 7, lineHeight * 13 + 0.25]) {
        const shift = typingViewportShift(wordTop, lineHeight, height);
        assert.ok(shift >= 0 && shift <= wordTop);
        assert.ok(wordTop - shift >= -1e-9);
        assert.ok(wordTop + lineHeight - shift <= height + 1e-9);
      }
    }
  }
});

test('temporarily unavailable layout dimensions never produce invalid CSS scroll values', () => {
  assert.equal(typingViewportShift(64, 32, 0), 64);
  assert.equal(typingViewportShift(64, 32, Number.NaN), 64);
  assert.equal(typingViewportShift(64, 0, 96), 64);
  assert.equal(typingViewportShift(Number.NaN, 32, 96), 0);
  assert.equal(typingViewportShift(-20, 32, 96), 0);
});
