import { applyTypingKey, createTypingState, cloneTypingState, typingMetrics } from './typing.js';

const MAX_PENDING = 128;

/** Predicts only the local typing cursor. Ranking and race completion remain server-owned. */
export class TypingPrediction {
  constructor() {
    this.roundKey = null;
    this.confirmedSeq = -1;
    this.confirmed = createTypingState();
    this.pending = new Map();
  }

  reset(roundKey) {
    if (roundKey === this.roundKey) return;
    this.roundKey = roundKey;
    this.confirmedSeq = -1;
    this.confirmed = createTypingState();
    this.pending.clear();
  }

  receive(player) {
    if (!player?.inputState || !Number.isSafeInteger(player.lastSeq) || player.lastSeq < 0 || player.lastSeq < this.confirmedSeq) return false;
    this.confirmed = cloneTypingState(player.inputState);
    this.confirmedSeq = player.lastSeq;
    for (const seq of this.pending.keys()) if (seq <= this.confirmedSeq) this.pending.delete(seq);
    return true;
  }

  predict(seq, key, passage, startsAt, now) {
    const validKey = typeof key === 'string' && (key === 'Backspace' || key === 'DeleteWord' || (key.length === 1 && /^[\x20-\x7e]$/.test(key)));
    if (Number.isSafeInteger(seq) && seq > this.confirmedSeq && seq > 0 && validKey && !this.pending.has(seq) && this.pending.size < MAX_PENDING) {
      this.pending.set(seq, { key, now });
    }
    return this.view(passage, startsAt, now);
  }

  reject(seq) {
    this.pending.delete(seq);
  }

  view(passage, startsAt, now) {
    const state = cloneTypingState(this.confirmed);
    const events = [...this.pending].sort(([seqA], [seqB]) => seqA - seqB);
    for (const [, event] of events) applyTypingKey(state, passage, event.key, event.now);
    const metrics = typingMetrics(state, passage.length, startsAt, now);
    return {
      ...metrics,
      // A locally completed passage is visual prediction until the server confirms it.
      finishedAt: this.confirmed.finishedAt,
      state,
      pendingCount: this.pending.size,
      predictedFinished: state.finishedAt !== null && this.confirmed.finishedAt === null,
    };
  }
}
