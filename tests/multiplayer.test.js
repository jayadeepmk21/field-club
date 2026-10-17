import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createGameServer } from '../server/index.js';
import { TypingPrediction } from '../shared/prediction.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function action(socket, event, payload = {}) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`No acknowledgement for ${event}`)), 2500);
    socket.emit(event, payload, (result) => { clearTimeout(timeout); resolve(result); });
  });
}

async function until(predicate, description = 'condition', timeoutMs = 2500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await delay(5);
  }
  assert.fail(`Timed out waiting for ${description}`);
}

async function fixture(t, options = {}) {
  const server = await createGameServer({
    port: 0, host: '127.0.0.1', countdownMs: 35, publicStartDelayMs: 25,
    raceDurationMs: 3000, reconnectGraceMs: 120, tickMs: 10,
    keyRatePerSecond: 10000, keyBurst: 10000, passage: 'cat', ...options,
  });
  const address = await server.listen();
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.socket.disconnect();
    await server.close();
  });
  async function socketClient() {
    const socket = connect(address.url, { transports: ['websocket'], reconnection: false, forceNew: true });
    const client = { socket, state: null, playerId: null, token: null, seq: 0 };
    clients.push(client);
    socket.on('room:state', (state) => { client.state = state; });
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    return client;
  }
  async function join(kind, extra = {}) {
    const client = await socketClient();
    const result = await action(client.socket, 'room:join', { kind, name: `Racer ${clients.length}`, color: '#54ccff', ...extra });
    assert.equal(result.ok, true, result.error);
    Object.assign(client, { state: result.room, playerId: result.playerId, token: result.token, seq: result.lastSeq });
    return client;
  }
  return { server, address, clients, socketClient, join };
}

async function ready(client, value = true) {
  const result = await action(client.socket, 'player:ready', { ready: value });
  assert.equal(result.ok, true, result.error);
}

async function key(client, value, extra = {}) {
  client.seq += 1;
  return action(client.socket, 'typing:key', { key: value, seq: client.seq, ...extra });
}

async function type(client, text) {
  for (const character of text) {
    const result = await key(client, character);
    assert.equal(result.ok, true, result.error);
    assert.equal(result.accepted, true, result.reason);
  }
}

test('six real public clients share live progress, finish order, and a rematch', async (t) => {
  const f = await fixture(t);
  const racers = [];
  for (let index = 0; index < 6; index += 1) racers.push(await f.join('public'));
  assert.equal(new Set(racers.map((racer) => racer.state.id)).size, 1);
  assert.equal(racers[5].state.players.length, 6);
  const overflow = await f.join('public');
  assert.notEqual(overflow.state.id, racers[0].state.id);
  assert.equal(overflow.state.players.length, 1);
  await Promise.all(racers.map((racer) => ready(racer)));
  await until(() => racers.every((racer) => racer.state.status === 'racing'), 'public race start');
  assert.equal(new Set(racers.map((racer) => racer.state.passage)).size, 1);
  await type(racers[0], 'c');
  await until(() => racers[5].state.players.find((player) => player.id === racers[0].playerId).correct === 1, 'live progress on another client');
  await type(racers[0], 'at');
  await type(racers[1], 'cat');
  for (const racer of racers.slice(2)) await type(racer, 'cat');
  await until(() => racers.every((racer) => racer.state.status === 'finished'), 'shared results');
  const result = racers[4].state;
  assert.equal(result.winnerId, racers[0].playerId);
  assert.deepEqual(result.players.map((player) => player.rank), [1, 2, 3, 4, 5, 6]);
  assert.ok(result.players.every((player) => player.finishedAt !== null && player.progress === 1 && player.accuracy === 100));
  assert.equal(result.finishReason, 'all-finished');
  const notHost = await action(racers[1].socket, 'race:rematch');
  assert.equal(notHost.ok, false);
  const rematch = await action(racers[0].socket, 'race:rematch');
  assert.equal(rematch.ok, true);
  assert.equal(rematch.room.status, 'waiting');
  assert.ok(rematch.room.players.every((player) => player.progress === 0 && !player.ready && player.finishedAt === null));
  assert.equal(rematch.room.players.length, 6);
});

test('private room codes enforce six-player capacity, readiness, host start, and countdown', async (t) => {
  const f = await fixture(t, { countdownMs: 100 });
  const host = await f.join('private');
  assert.match(host.state.code, /^[A-HJ-NP-Z2-9]{6}$/);
  const racers = [host];
  for (let index = 1; index < 6; index += 1) racers.push(await f.join('private', { code: host.state.code.toLowerCase() }));
  const outsider = await f.socketClient();
  assert.equal((await action(outsider.socket, 'room:join', { kind: 'private', code: 'BAD000', name: 'Outsider' })).ok, false);
  const full = await action(outsider.socket, 'room:join', { kind: 'private', code: host.state.code, name: 'Outsider' });
  assert.equal(full.ok, false);
  assert.match(full.error, /full/);
  assert.equal((await action(host.socket, 'race:start')).ok, false);
  await Promise.all(racers.map((racer) => ready(racer)));
  assert.equal((await action(racers[1].socket, 'race:start')).ok, false);
  assert.equal((await action(host.socket, 'race:start')).ok, true);
  assert.equal((await key(host, 'c')).ok, false);
  await until(() => host.state.status === 'racing', 'private race start');
  for (const racer of racers) await type(racer, 'cat');
  await until(() => host.state.status === 'finished');
  assert.equal(host.state.players.length, 6);
  assert.equal(host.state.winnerId, host.playerId);
});

test('wrong letters do not lock typing; Backspace corrects them and the server rejects paste, forged progress, and replay', async (t) => {
  const f = await fixture(t);
  const racer = await f.join('practice');
  await ready(racer);
  assert.equal((await action(racer.socket, 'race:start')).ok, true);
  await until(() => racer.state.status === 'racing');
  const paste = await key(racer, 'cat');
  assert.equal(paste.ok, false);
  const first = await key(racer, 'c', {
    progress: 1, wpm: 9999, finishedAt: Date.now(), correct: 3,
    wordIndex: 500, wordInput: 'cat', committedCorrect: 999, wordHistory: [{ index: 499, input: 'cat', credit: 999, correct: true }],
  });
  assert.equal(first.player.correct, 1);
  assert.equal(first.player.lastSeq, racer.seq);
  assert.deepEqual(first.player.inputState, {
    correct: 1, errors: 0, correctKeystrokes: 1, streak: 1, mistake: null, finishedAt: null,
    wordIndex: 0, wordInput: 'c', committedCorrect: 0, wordHistory: [],
  });
  assert.equal(first.player.progress, 1 / 3);
  assert.equal(first.player.finishedAt, null);
  const replay = await action(racer.socket, 'typing:key', { key: 'a', seq: racer.seq });
  assert.equal(replay.ok, false);
  const mistake = await key(racer, 'z');
  assert.equal(mistake.result, 'mistake');
  assert.equal(mistake.player.errors, 1);
  assert.equal(mistake.player.inputState.mistake, 'z');
  assert.equal(mistake.player.inputState.errors, 1);
  assert.equal(mistake.player.correct, 1);
  const continued = await key(racer, 't');
  assert.equal(continued.accepted, true);
  assert.equal(continued.player.correct, 2);
  assert.equal(continued.player.inputState.wordInput, 'czt');
  assert.equal((await key(racer, 'Backspace')).player.correct, 1);
  assert.equal((await key(racer, 'Backspace')).player.mistake, null);
  await type(racer, 'at');
  await until(() => racer.state.status === 'finished');
  assert.equal(racer.state.players[0].accuracy, 80);
  assert.equal((await key(racer, 'c')).ok, false);
});

test('reconnect preserves cursor and sequence while a disconnected host migrates', async (t) => {
  const f = await fixture(t, { passage: 'abcd', reconnectGraceMs: 1000 });
  const host = await f.join('private');
  const second = await f.join('private', { code: host.state.code });
  const third = await f.join('private', { code: host.state.code });
  await Promise.all([host, second, third].map((racer) => ready(racer)));
  await action(host.socket, 'race:start');
  await until(() => host.state.status === 'racing');
  await type(host, 'a');
  host.socket.disconnect();
  await until(() => second.state.hostId === second.playerId, 'host migration');
  assert.equal(second.state.players.find((player) => player.id === host.playerId).connected, false);
  const recovered = await f.join('private', { code: host.state.code, token: host.token });
  assert.equal(recovered.playerId, host.playerId);
  assert.equal(recovered.seq, 1);
  assert.equal(recovered.state.players.length, 3);
  assert.equal(recovered.state.players.find((player) => player.id === host.playerId).correct, 1);
  assert.equal(recovered.state.hostId, second.playerId);
  await type(recovered, 'bcd');
  await type(second, 'abcd');
  await type(third, 'abcd');
  await until(() => second.state.status === 'finished');
  assert.equal(second.state.winnerId, host.playerId);
  assert.equal((await action(second.socket, 'race:rematch')).ok, true);
});

test('incomplete words and extras remain live across reconnect and can be reopened without losing authority', async (t) => {
  const passage = 'cat dog';
  const f = await fixture(t, { passage, reconnectGraceMs: 1000 });
  const host = await f.join('private');
  const guest = await f.join('private', { code: host.state.code });
  await ready(host); await ready(guest);
  assert.equal((await action(host.socket, 'race:start')).ok, true);
  await until(() => host.state.status === 'racing');
  const prediction = new TypingPrediction();
  prediction.reset(host.state.startsAt);
  prediction.receive(host.state.players.find((player) => player.id === host.playerId));
  for (const character of 'ca dXgqq') {
    const predicted = prediction.predict(host.seq + 1, character, passage, host.state.startsAt, Date.now());
    const result = await key(host, character);
    assert.equal(result.ok, true, result.error);
    assert.equal(result.accepted, true, result.reason);
    assert.deepEqual(predicted.state, result.player.inputState, 'pending cursor and authority agree for every word input event');
    prediction.receive(result.player);
  }
  await until(() => guest.state.players.find((player) => player.id === host.playerId)?.inputState.wordInput === 'dXgqq', 'unlocked word input on another client');
  const livePlayer = guest.state.players.find((player) => player.id === host.playerId);
  assert.equal(livePlayer.correct, 4);
  assert.equal(livePlayer.errors, 4, 'early Space and the three wrong/extra letters remain historical errors');
  assert.equal(livePlayer.inputState.wordIndex, 1);
  assert.equal(livePlayer.inputState.wordHistory[0].input, 'ca');
  host.socket.disconnect();
  await until(() => guest.state.hostId === guest.playerId, 'host migration');
  const recovered = await f.join('private', { code: host.state.code, token: host.token });
  assert.equal(recovered.playerId, host.playerId);
  assert.equal(recovered.seq, 8);
  const resumedPlayer = recovered.state.players.find((player) => player.id === host.playerId);
  assert.equal(resumedPlayer.inputState.correct, 4);
  assert.equal(resumedPlayer.inputState.wordInput, 'dXgqq');
  assert.equal(resumedPlayer.inputState.wordIndex, 1);
  assert.deepEqual(resumedPlayer.inputState.wordHistory, [{ index: 0, input: 'ca', credit: 2, correct: false }]);
  prediction.reset('recovered-session');
  prediction.receive(resumedPlayer);
  assert.deepEqual(prediction.view(passage, recovered.state.startsAt, Date.now()).state, resumedPlayer.inputState);
  const cleared = await key(recovered, 'DeleteWord');
  assert.equal(cleared.accepted, true);
  assert.equal(cleared.player.correct, 2);
  const reopened = await key(recovered, 'Backspace');
  assert.equal(reopened.player.inputState.wordIndex, 0);
  assert.equal(reopened.player.inputState.wordInput, 'ca');
  assert.equal(reopened.player.correct, 2);
  await type(recovered, 't dog');
  await type(guest, passage);
  await until(() => guest.state.status === 'finished');
  assert.equal(guest.state.winnerId, recovered.playerId);
  assert.ok(guest.state.players.every((player) => player.correct === passage.length));
  assert.equal(guest.state.players.find((player) => player.id === recovered.playerId).errors, 4);
  assert.equal(guest.state.players.find((player) => player.id === guest.playerId).accuracy, 100);
});

test('erased matches cannot farm a finish and incomplete passages continue into extra words', async (t) => {
  const passage = 'cat dog';
  const f = await fixture(t, { passage });
  const racer = await f.join('practice');
  await ready(racer);
  await action(racer.socket, 'race:start');
  await until(() => racer.state.status === 'racing');
  for (let index = 0; index < 12; index += 1) {
    await type(racer, 'c');
    const erased = await key(racer, 'Backspace');
    assert.equal(erased.player.correct, 0);
    assert.equal(erased.player.finishedAt, null);
  }
  await type(racer, 'ca dog ');
  await until(() => racer.state.players[0].inputState.wordIndex === 2, 'extra-word cycle');
  assert.equal(racer.state.players[0].progress, 5 / passage.length);
  assert.equal(racer.state.players[0].finishedAt, null);
  await type(racer, 'ca');
  await until(() => racer.state.status === 'finished');
  assert.equal(racer.state.winnerId, racer.playerId);
  assert.equal(racer.state.players[0].correct, passage.length);
  assert.equal(racer.state.players[0].progress, 1);
  assert.equal((await key(racer, 't')).ok, false, 'finished state remains immutable');
});

test('disconnect grace yields DNF, removes expired players from rematches, and cancels undersized countdowns', async (t) => {
  const f = await fixture(t, { reconnectGraceMs: 60, countdownMs: 150 });
  const host = await f.join('private');
  const other = await f.join('private', { code: host.state.code });
  await ready(host); await ready(other);
  await action(host.socket, 'race:start');
  other.socket.disconnect();
  await until(() => host.state.status === 'waiting', 'cancelled countdown');
  await until(() => host.state.players.length === 1, 'expired lobby participant');
  assert.equal((await action(host.socket, 'race:start')).ok, false);
  const replacement = await f.join('private', { code: host.state.code });
  const third = await f.join('private', { code: host.state.code });
  await ready(replacement); await ready(third);
  await action(host.socket, 'race:start');
  await until(() => host.state.status === 'racing');
  await type(third, 'c');
  third.socket.disconnect();
  await until(() => host.state.players.find((player) => player.id === third.playerId)?.dnf, 'race disconnect DNF');
  await type(host, 'cat'); await type(replacement, 'cat');
  await until(() => host.state.status === 'finished');
  assert.equal(host.state.players.find((player) => player.id === third.playerId).rank, 3);
  const rematch = await action(host.socket, 'race:rematch');
  assert.equal(rematch.room.players.length, 2);
});

test('deadline produces truthful unfinished results and request floods cannot instant-finish', async (t) => {
  const f = await fixture(t, { raceDurationMs: 130, keyRatePerSecond: 0, keyBurst: 2 });
  const racer = await f.join('practice');
  await ready(racer); await action(racer.socket, 'race:start');
  await until(() => racer.state.status === 'racing');
  await type(racer, 'ca');
  const tooFast = await key(racer, 't');
  assert.equal(tooFast.ok, false);
  assert.match(tooFast.error, /quickly/);
  await until(() => racer.state.status === 'finished');
  assert.equal(racer.state.finishReason, 'time-limit');
  assert.equal(racer.state.winnerId, null);
  assert.equal(racer.state.players[0].progress, 2 / 3);
  assert.equal(racer.state.players[0].dnf, true);
});

test('leaving removes lobby seats and the last disconnected room is cleaned up', async (t) => {
  const f = await fixture(t, { reconnectGraceMs: 40 });
  const host = await f.join('private');
  const guest = await f.join('private', { code: host.state.code });
  assert.equal((await action(guest.socket, 'room:leave')).ok, true);
  await until(() => host.state.players.length === 1);
  host.socket.disconnect();
  await until(() => f.server.rooms.size === 0, 'empty room cleanup');
});

test('an explicit leave during countdown releases the seat when the room returns to waiting', async (t) => {
  const f = await fixture(t, { countdownMs: 200 });
  const host = await f.join('private');
  const guest = await f.join('private', { code: host.state.code });
  const pong = await action(host.socket, 'server:ping');
  assert.equal(pong.ok, true);
  assert.ok(Math.abs(pong.serverTime - Date.now()) < 1000);
  await ready(host); await ready(guest);
  await action(host.socket, 'race:start');
  await action(guest.socket, 'room:leave');
  await until(() => host.state.status === 'waiting');
  assert.equal(host.state.players.length, 1);
  const replacement = await f.join('private', { code: host.state.code });
  assert.equal(replacement.state.players.length, 2);
  assert.ok(!replacement.state.players.some((player) => player.id === guest.playerId));
  await ready(replacement);
  assert.equal((await action(host.socket, 'race:start')).ok, true);
});

test('session takeover cannot duplicate a player and a finished rider keeps the result after disconnect', async (t) => {
  const f = await fixture(t, { reconnectGraceMs: 45 });
  const host = await f.join('private');
  const guest = await f.join('private', { code: host.state.code });
  const takeover = await f.join('private', { code: host.state.code, token: host.token });
  await until(() => !host.socket.connected, 'previous session socket closes');
  assert.equal(takeover.playerId, host.playerId);
  assert.equal(takeover.state.players.length, 2);
  await ready(takeover); await ready(guest);
  await action(takeover.socket, 'race:start');
  await until(() => guest.state.status === 'racing');
  await type(takeover, 'cat');
  takeover.socket.disconnect();
  await delay(70);
  await type(guest, 'cat');
  await until(() => guest.state.status === 'finished');
  const winner = guest.state.players.find((player) => player.id === host.playerId);
  assert.equal(winner.rank, 1);
  assert.equal(winner.progress, 1);
  assert.equal(winner.dnf, false);
  assert.equal(guest.state.winnerId, host.playerId);
});
