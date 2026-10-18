/** Personal results need not wait for other riders' authoritative finishes. */
export function raceResultView(room, selfId) {
  const local = room?.players?.find(player => player.id === selfId);
  const complete = room?.status === 'finished';
  const visible = complete || (room?.status === 'racing' && local?.finishedAt != null);
  const remaining = (room?.players || []).filter(player => player.finishedAt == null && !player.dnf).length;
  const publicReplay = room?.kind === 'public';
  return {
    visible,
    fieldRacing: visible && !complete,
    remaining,
    replay: visible && (publicReplay ? 'matchmake' : complete && room.hostId === selfId ? 'rematch' : null),
  };
}

/** Keep the rider between the race HUD and typing panel, including short keyboards. */
export function raceCameraFrame({ width, height, top = 0, bottom = height }) {
  const fieldTop = Math.max(0, Math.min(height - 1, top));
  const fieldBottom = Math.max(fieldTop + 1, Math.min(height, bottom));
  const fraction = Math.max(0.12, (fieldBottom - fieldTop) / height);
  const distance = Math.max(12.5, Math.min(38, 4.4 / (fraction * 0.72)));
  return {
    distance,
    elevation: 1.8 + distance * 0.36,
    lookHeight: 1.8,
    offsetY: height / 2 - (fieldTop + fieldBottom) / 2,
    width, height,
  };
}

export function gateBlocksRider(gateZ, cameraZ, riderZ) {
  return gateZ < cameraZ + 1 && gateZ > riderZ - 1;
}
