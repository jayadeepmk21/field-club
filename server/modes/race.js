import { createTypingState, cloneTypingState, applyTypingKey, typingMetrics } from '../../shared/typing.js';
import { selectPassage } from '../../shared/passages.js';

export const RaceMode = Object.freeze({
  id: 'race',
  title: 'Willow Park',
  minPlayers: 2,
  maxPlayers: 6,
  createPlayerState: createTypingState,
  choosePassage: selectPassage,
  handleKey: applyTypingKey,
  metrics: typingMetrics,
  snapshotInput: cloneTypingState,
  isPlayerFinished: (state) => state.finishedAt !== null,
  isRoundComplete: (players) => players.every((player) => player.typing.finishedAt !== null),
  finishAfterHumans: true,
  winnerId: (room) => room.finishOrder[0] ?? null,
  rankPlayers(players, room) {
    return [...players].sort((a, b) => {
      const finishA = room.finishOrder.indexOf(a.id);
      const finishB = room.finishOrder.indexOf(b.id);
      if (finishA !== -1 || finishB !== -1) {
        if (finishA === -1) return 1;
        if (finishB === -1) return -1;
        return finishA - finishB;
      }
      return b.typing.correct - a.typing.correct || a.joinedAt - b.joinedAt || a.joinOrder - b.joinOrder;
    });
  },
});
