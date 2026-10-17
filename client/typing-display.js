/** Presentation only: all typing authority and distance stay in shared/typing.js. */
export function wordLetterStates(word, input = '', committed = false) {
  const expected = [...word], typed = [...input];
  return [...Array(Math.max(expected.length, typed.length))].map((_, index) => {
    if (index >= expected.length) return { char: typed[index], state: 'incorrect extra' };
    if (index >= typed.length) return { char: expected[index], state: committed ? 'missed' : 'pending' };
    return { char: expected[index], state: typed[index] === expected[index] ? 'correct' : 'incorrect' };
  });
}

/** A missing old history entry is outside the editable history window. */
export function wordDisplayState(index, state) {
  if (index === state.wordIndex) return { input: state.wordInput || '', committed: false, active: true, correct: false };
  if (index > state.wordIndex) return { input: '', committed: false, active: false, correct: false };
  const record = state.wordHistory?.find(word => word.index === index);
  return record
    ? { input: record.input, committed: true, active: false, correct: record.correct }
    : { input: null, committed: true, active: false, correct: true };
}
