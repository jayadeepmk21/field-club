const wordCache = new Map();
const HISTORY_LIMIT = 32;
const EXTRA_LETTER_LIMIT = 20;

/** Shared by authority, prediction, AI and display; no client-supplied progress. */
export function getTypingWords(passage) {
  if (!wordCache.has(passage)) {
    if (wordCache.size >= 16) wordCache.delete(wordCache.keys().next().value);
    wordCache.set(passage, Object.freeze(passage.split(' ')));
  }
  return wordCache.get(passage);
}

export function getTypingWord(state, passage) {
  const words = getTypingWords(passage);
  return words[(state.wordIndex ?? 0) % words.length] ?? '';
}

export function getTypingCursor(state, passage) {
  return { wordIndex: state.wordIndex, letterIndex: state.wordInput.length, word: getTypingWord(state, passage), input: state.wordInput };
}

export function createTypingState() {
  return {
    correct: 0, errors: 0, correctKeystrokes: 0, streak: 0, mistake: null, finishedAt: null,
    wordIndex: 0, wordInput: '', committedCorrect: 0, wordHistory: [],
  };
}

export function cloneTypingState(state) {
  return { ...state, wordHistory: state.wordHistory.map((word) => ({ ...word })) };
}

function refreshActiveWord(state, passage) {
  const word = getTypingWord(state, passage);
  let matching = 0;
  state.mistake = null;
  for (let index = 0; index < state.wordInput.length; index += 1) {
    if (state.wordInput[index] === word[index]) matching += 1;
    else state.mistake = state.wordInput[index];
  }
  state.correct = Math.min(passage.length, state.committedCorrect + matching);
}

function reopenIncorrectWord(state) {
  const previous = state.wordHistory.at(-1);
  if (!previous || previous.correct || previous.index !== state.wordIndex - 1) return;
  state.wordHistory.pop();
  state.wordIndex = previous.index;
  state.wordInput = previous.input;
  state.committedCorrect -= previous.credit;
}

export function applyTypingKey(state, passage, key, now) {
  if (state.finishedAt !== null) return { accepted: false, reason: 'finished' };
  if (key === 'Backspace' || key === 'DeleteWord') {
    if (state.wordInput.length === 0) reopenIncorrectWord(state);
    else if (key === 'Backspace') state.wordInput = state.wordInput.slice(0, -1);
    if (key === 'DeleteWord') state.wordInput = '';
    state.streak = 0;
    refreshActiveWord(state, passage);
    return { accepted: true, result: 'backspace' };
  }
  if (typeof key !== 'string' || key.length !== 1 || !/^[\x20-\x7e]$/.test(key)) {
    return { accepted: false, reason: 'individual-key-required' };
  }
  const word = getTypingWord(state, passage);
  if (key === ' ') {
    if (!state.wordInput.length) return { accepted: false, reason: 'empty-word' };
    const correct = state.wordInput === word;
    // Incorrect words remain editable, but never trap input. A separator earns
    // distance only after a complete correct word, matching the course length.
    const separator = correct && state.wordIndex % getTypingWords(passage).length !== getTypingWords(passage).length - 1 ? 1 : 0;
    const credit = state.correct - state.committedCorrect + separator;
    state.wordHistory.push({ index: state.wordIndex, input: state.wordInput, credit, correct });
    if (state.wordHistory.length > HISTORY_LIMIT) state.wordHistory.shift();
    state.committedCorrect += credit;
    state.wordIndex += 1;
    state.wordInput = '';
    if (correct) { state.correctKeystrokes += 1; state.streak += 1; }
    else { state.errors += 1; state.streak = 0; }
    refreshActiveWord(state, passage);
    if (state.correct === passage.length && passage.length > 0) state.finishedAt = now;
    return { accepted: true, result: state.finishedAt !== null ? 'finished' : correct ? 'correct' : 'mistake' };
  }
  if (state.wordInput.length >= word.length + EXTRA_LETTER_LIMIT) return { accepted: false, reason: 'word-too-long' };
  const correct = key === word[state.wordInput.length];
  state.wordInput += key;
  if (correct) { state.correctKeystrokes += 1; state.streak += 1; }
  else { state.errors += 1; state.streak = 0; }
  refreshActiveWord(state, passage);
  if (state.correct === passage.length && passage.length > 0) state.finishedAt = now;
  return { accepted: true, result: state.finishedAt !== null ? 'finished' : correct ? 'correct' : 'mistake' };
}

export function typingMetrics(state, passageLength, startsAt, now) {
  const typed = state.correctKeystrokes + state.errors;
  const elapsedMs = Math.max(1000, (state.finishedAt ?? now) - startsAt);
  return {
    correct: state.correct,
    errors: state.errors,
    mistake: state.mistake,
    wordIndex: state.wordIndex,
    wordInput: state.wordInput,
    progress: passageLength > 0 ? Math.min(1, state.correct / passageLength) : 0,
    wpm: Math.round((state.correct / 5) / (elapsedMs / 60000)),
    accuracy: typed === 0 ? 100 : Math.round((state.correctKeystrokes / typed) * 100),
    combo: state.streak === 0 ? 0 : Math.min(8, 1 + Math.floor(state.streak / 12)),
    finishedAt: state.finishedAt,
  };
}
