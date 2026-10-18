import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createGameServer } from '../server/index.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function action(socket, event, payload = {}) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`No acknowledgement for ${event}`)), 2500);
    socket.emit(event, payload, (response) => { clearTimeout(timeout); resolve(response); });
  });
}

async function until(predicate, message = 'condition', timeoutMs = 3500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await delay(5);
  }
  assert.fail(`Timed out waiting for ${message}`);
}

async function fixture(t, options = {}) {
  const server = await createGameServer({
    port: 0, host: '127.0.0.1', enableBots: true, botFillDelayMs: 35,
    botThinkingMs: 0, botAccuracy: 1, botRandom: () => .5,
    publicStartDelayMs: 25, countdownMs: 25, raceDurationMs: 5000,
    reconnectGraceMs: 65, tickMs: 10, keyBurst: 100,
    passage: 'cat', ...options,
  });
  const address = await server.listen();
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.socket.disconnect();
    await server.close();
  });
  async function join(kind, extra = {}) {
    const socket = connect(address.url, { transports: ['websocket'], forceNew: true, reconnection: false });
    const client = { socket, state: null, playerId: null, token: null, seq: 0, samples: [] };
    clients.push(client);
    socket.on('room:state', (state) => { client.state = state; client.samples.push(state); });
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    const response = await action(socket, 'room:join', { kind, name: `Human ${clients.length}`, character: 'woody', ...extra });
    assert.equal(response.ok, true, response.error);
    Object.assign(client, { state: response.room, playerId: response.playerId, token: response.token, seq: response.lastSeq });
    return client;
  }
  return { server, clients, join };
}

async function ready(client) {
  assert.equal((await action(client.socket, 'player:ready', { ready: true })).ok, true);
}

async function type(client, passage) {
  for (const key of passage) {
    client.seq += 1;
    const response = await action(client.socket, 'typing:key', { key, seq: client.seq });
    assert.equal(response.ok, true, response.error);
    assert.equal(response.accepted, true, response.reason);
  }
}

test('a human finisher gets an immediate final result and rematch without waiting for AI', async (t) => {
  const f=await fixture(t,{botThinkingMs:60000});
  const host=await f.join('private');
  await action(host.socket,'room:bots',{enabled:true});
  await ready(host); await action(host.socket,'race:start');
  await until(()=>host.state.status==='racing');
  await type(host,'cat');
  await until(()=>host.state.status==='finished','immediate human result');
  assert.equal(host.state.winnerId,host.playerId);
  assert.equal(host.state.finishReason,'humans-finished');
  assert.ok(host.state.players.filter(player=>player.isBot).every(player=>player.finishedAt===null && player.dnf && player.progress===0));
  const response=await action(host.socket,'race:rematch');
  assert.equal(response.ok,true);
  assert.equal(response.room.status,'waiting');
  assert.equal(response.room.botCount,5);
});

test('one human crossing the line never ends another human’s active race', async (t) => {
  const f=await fixture(t,{botThinkingMs:60000});
  const host=await f.join('private');
  const guest=await f.join('private',{code:host.state.code});
  await action(host.socket,'room:bots',{enabled:true});
  await ready(host); await ready(guest); await action(host.socket,'race:start');
  await until(()=>host.state.status==='racing');
  await type(host,'cat');
  await until(()=>guest.state.players.find(player=>player.id===host.playerId).finishedAt!==null);
  assert.equal(guest.state.status,'racing');
  assert.equal(guest.state.players.find(player=>player.id===guest.playerId).dnf,false);
  assert.equal((await action(host.socket,'race:rematch')).ok,false);
  await type(guest,'cat');
  await until(()=>guest.state.status==='finished');
  assert.equal(guest.state.winnerId,host.playerId);
  assert.equal(guest.state.finishReason,'humans-finished');
});

test('public AI waits for a ready human and never types before the race starts', async (t) => {
  const f = await fixture(t, { publicStartDelayMs: 100, countdownMs: 100 });
  const human = await f.join('public');
  assert.equal(human.state.botsEnabled, true);
  assert.equal(human.state.botFillAt, null);
  await delay(90);
  assert.equal(human.state.botCount, 0, 'the timer does not run while the human is unready');
  assert.equal(f.server.rooms.get(human.state.id).players.size, 1);
  const readyAck = await action(human.socket, 'player:ready', { ready: true });
  assert.ok(readyAck.room.botFillAt > readyAck.room.serverTime);
  await until(() => human.state.botCount === 5, 'five AI seats fill');
  assert.equal(human.state.humanCount, 1);
  assert.equal(human.state.status, 'waiting');
  assert.equal(human.state.hostId, human.playerId);
  const waitingBots = [...f.server.rooms.get(human.state.id).players.values()].filter((player) => player.isBot);
  assert.ok(waitingBots.every((player) => player.brain === null && player.typing.correct === 0 && player.lastSeq === 0));
  await until(() => human.state.status === 'countdown', 'AI-assisted countdown');
  assert.ok(human.state.players.filter((player) => player.isBot).every((player) => player.ready && player.correct === 0 && player.lastSeq === 0));
  await delay(25);
  assert.equal(human.state.status, 'countdown');
  assert.ok(human.state.players.every((player) => player.correct === 0));
  await until(() => human.state.status === 'racing');
  await until(() => human.state.players.some((player) => player.isBot && player.correct === 1), 'first individual AI keystroke');
  assert.ok(human.state.players.filter((player) => player.isBot).every((player) => player.correct <= 1));
});

test('two ready humans retain the full public grace window before AI fill and automatic start', async (t) => {
  const f = await fixture(t, { botFillDelayMs: 180, publicStartDelayMs: 20, countdownMs: 30 });
  const first = await f.join('public');
  const second = await f.join('public', { character: 'buzz' });
  assert.equal(second.state.id, first.state.id);
  await ready(first); await ready(second);
  const advertisedFillAt = second.state.botFillAt;
  assert.ok(advertisedFillAt > second.state.serverTime);
  const manualStart = await action(first.socket, 'race:start');
  assert.equal(manualStart.ok, false, 'public host cannot bypass automatic matchmaking');
  await delay(60);
  assert.equal(first.state.status, 'waiting');
  assert.equal(first.state.botCount, 0);
  assert.equal(first.state.players.length, 2);
  assert.equal(first.state.botFillAt, advertisedFillAt);
  await until(() => first.state.botCount === 4, 'AI fills only after the advertised grace');
  assert.ok(first.state.serverTime >= advertisedFillAt);
  assert.equal(first.state.humanCount, 2);
  assert.equal(first.state.players.length, 6);
  await until(() => first.state.status === 'racing' && second.state.status === 'racing', 'full field starts automatically');
});

test('six ready humans skip the AI grace and start without replacing any real racer', async (t) => {
  const f = await fixture(t, { botFillDelayMs: 5000, publicStartDelayMs: 20 });
  const racers = [];
  for (let index = 0; index < 6; index += 1) racers.push(await f.join('public'));
  await Promise.all(racers.map(ready));
  await until(() => racers.every((racer) => racer.state.status === 'racing'), 'full human field skips grace', 1200);
  const state = racers[0].state;
  assert.equal(state.humanCount, 6);
  assert.equal(state.botCount, 0);
  assert.equal(state.botFillAt, null);
  assert.ok(state.players.every((player) => !player.isBot));
  assert.deepEqual(new Set(state.players.map((player) => player.id)), new Set(racers.map((racer) => racer.playerId)));
});

test('public rematch vacancies wait for fresh readiness and AI grace instead of filling immediately', async (t) => {
  const f = await fixture(t, { botFillDelayMs: 150, publicStartDelayMs: 20 });
  const racers = [];
  for (let index = 0; index < 6; index += 1) racers.push(await f.join('public'));
  await Promise.all(racers.map(ready));
  await until(() => racers[0].state.status === 'racing');
  for (const racer of racers) await type(racer, 'cat');
  await until(() => racers[0].state.status === 'finished');
  await action(racers[5].socket, 'room:leave');
  const rematch = await action(racers[0].socket, 'race:rematch');
  assert.equal(rematch.ok, true);
  assert.equal(rematch.room.humanCount, 5);
  assert.equal(rematch.room.botCount, 0);
  assert.equal(rematch.room.botFillAt, null);
  assert.ok(rematch.room.players.every((player) => !player.ready));
  await delay(60);
  assert.equal(racers[0].state.botCount, 0, 'an unready rematch does not create AI');
  await Promise.all(racers.slice(0, 5).map(ready));
  await delay(60);
  assert.equal(racers[0].state.status, 'waiting');
  assert.equal(racers[0].state.botCount, 0, 'fresh readiness cannot bypass the grace');
  await until(() => racers[0].state.botCount === 1, 'one AI fills the vacated seat');
  await until(() => racers.slice(0, 5).every((racer) => racer.state.status === 'racing'));
});

test('AI progress and winners are authoritative on real clients and rematches reset humans and bots', async (t) => {
  const f = await fixture(t);
  const host = await f.join('private');
  const guest = await f.join('private', { code: host.state.code, character: 'jessie' });
  assert.equal((await action(host.socket, 'room:bots', { enabled: true })).ok, true);
  await ready(host); await ready(guest);
  assert.equal((await action(host.socket, 'race:start')).ok, true);
  await until(() => host.state.status === 'racing');
  assert.equal((await action(host.socket, 'room:bots', { enabled: false })).ok, false, 'AI seats cannot change mid-race');
  await until(() => host.state.players.filter((player) => player.isBot).every((player) => player.finishedAt !== null), 'AI finish through key input');
  assert.equal(host.state.status, 'racing', 'unfinished humans still have time to type');
  const winningBot = host.state.players.find((player) => player.id === host.state.winnerId);
  assert.equal(winningBot.isBot, true);
  assert.equal(winningBot.rank, 1);
  assert.equal(winningBot.lastSeq, 3);
  assert.equal(winningBot.inputState.correct, 3);
  assert.equal(winningBot.inputState.correctKeystrokes, 3);
  assert.equal(winningBot.accuracy, 100);
  const recordedSteps = host.samples.flatMap((state) => state.players.filter((player) => player.isBot).map((player) => player.correct));
  assert.ok(recordedSteps.includes(1) && recordedSteps.includes(2) && recordedSteps.includes(3));
  await type(host, 'cat'); await type(guest, 'cat');
  await until(() => host.state.status === 'finished' && guest.state.status === 'finished');
  assert.equal(host.state.winnerId, guest.state.winnerId);
  assert.deepEqual(host.state.players.map((player) => [player.id, player.rank, player.finishedAt]), guest.state.players.map((player) => [player.id, player.rank, player.finishedAt]));
  assert.deepEqual([...host.state.players.map((player) => player.rank)].sort((a,b) => a-b), [1,2,3,4,5,6]);
  const rematch = await action(host.socket, 'race:rematch');
  assert.equal(rematch.ok, true);
  assert.equal(rematch.room.status, 'waiting');
  assert.equal(rematch.room.botCount, 4);
  assert.ok(rematch.room.players.every((player) => player.correct === 0 && player.lastSeq === 0 && player.finishedAt === null));
  assert.ok(rematch.room.players.every((player) => player.ready === player.isBot));
  assert.ok([...f.server.rooms.get(host.state.id).players.values()].filter((player) => player.isBot).every((player) => player.brain === null));
});

test('AI submits exact words and separators while a human can continue past a wrong word', async (t) => {
  const f = await fixture(t, { passage: 'Cat dog' });
  const host = await f.join('private');
  await action(host.socket, 'room:bots', { enabled: true });
  await ready(host);
  await action(host.socket, 'race:start');
  await until(() => host.state.status === 'racing');

  await type(host, 'x ');
  await until(() => host.state.players.find((player) => player.id === host.playerId)?.inputState.wordIndex === 1, 'human skips a wrong word');
  const skipped = host.state.players.find((player) => player.id === host.playerId);
  assert.equal(skipped.correct, 0, 'wrong letters and their separator earn no horse distance');
  assert.equal(skipped.inputState.wordInput, '');
  assert.equal(skipped.inputState.wordHistory[0].input, 'x');

  await until(() => host.state.players.filter((player) => player.isBot).every((player) => player.finishedAt !== null), 'all AI finish multiple exact words');
  for (const bot of host.state.players.filter((player) => player.isBot)) {
    assert.equal(bot.correct, 7);
    assert.equal(bot.lastSeq, 7, 'word separator uses one authoritative key');
    assert.equal(bot.inputState.wordIndex, 1);
    assert.equal(bot.inputState.wordInput, 'dog');
    assert.equal(bot.inputState.wordHistory[0].input, 'Cat');
    assert.equal(bot.inputState.wordHistory[0].correct, true);
    assert.equal(bot.accuracy, 100);
  }

  await type(host, 'dog Cat ');
  await until(() => host.state.status === 'finished');
  const human = host.state.players.find((player) => player.id === host.playerId);
  assert.equal(human.correct, 7, 'later words recover missing distance without changing the race rules');
  assert.notEqual(human.finishedAt, null, 'earning final distance on Space finishes before the race timeout');
  assert.equal(human.inputState.wordIndex, 3);
  assert.equal(human.inputState.wordInput, '');
  assert.equal(human.errors, 2, 'the incorrect letter and incorrectly committed word affect accuracy');
});

test('only private hosts control AI seats and a joining human replaces a waiting bot', async (t) => {
  const f = await fixture(t);
  const host = await f.join('private');
  const guest = await f.join('private', { code: host.state.code });
  assert.equal(host.state.botsEnabled, false);
  assert.equal((await action(guest.socket, 'room:bots', { enabled: true })).ok, false);
  const enabled = await action(host.socket, 'room:bots', { enabled: true });
  assert.equal(enabled.ok, true);
  assert.equal(enabled.room.botCount, 4);
  assert.equal(enabled.room.players.length, 6);
  const originalBots = new Set(enabled.room.players.filter((player) => player.isBot).map((player) => player.id));
  const third = await f.join('private', { code: host.state.code });
  assert.equal(third.state.id, host.state.id);
  assert.equal(third.state.players.length, 6);
  assert.equal(third.state.humanCount, 3);
  assert.equal(third.state.botCount, 3);
  assert.equal(third.state.hostId, host.playerId);
  assert.equal(third.state.players.filter((player) => originalBots.has(player.id)).length, 3);
  assert.equal(third.state.players.find((player) => player.id === third.playerId).isBot, false);
  const disabled = await action(host.socket, 'room:bots', { enabled: false });
  assert.equal(disabled.ok, true);
  assert.equal(disabled.room.players.length, 3);
  assert.equal(disabled.room.botCount, 0);
  assert.ok(disabled.room.players.every((player) => !player.isBot));
});

test('host migration always chooses a human and the last human departure cleans up AI rooms', async (t) => {
  const f = await fixture(t);
  const host = await f.join('private');
  await action(host.socket, 'room:bots', { enabled: true });
  const guest = await f.join('private', { code: host.state.code });
  host.socket.disconnect();
  await until(() => guest.state.hostId === guest.playerId, 'human host migration');
  assert.equal(guest.state.players.find((player) => player.id === guest.state.hostId).isBot, false);
  await until(() => guest.state.humanCount === 1, 'disconnected human expires');
  assert.equal((await action(guest.socket, 'room:leave')).ok, true);
  await until(() => f.server.rooms.size === 0, 'AI-only lobby removed');
  const racer = await f.join('private');
  await action(racer.socket, 'room:bots', { enabled: true });
  await ready(racer); await action(racer.socket, 'race:start');
  await until(() => racer.state.status === 'racing');
  await action(racer.socket, 'room:leave');
  await until(() => f.server.rooms.size === 0, 'AI-only active race removed');
});

test('solo practice stays AI-free and server-wide disabling rejects private AI requests', async (t) => {
  const f = await fixture(t, { enableBots: false });
  const publicRacer = await f.join('public');
  await ready(publicRacer); await delay(90);
  assert.equal(publicRacer.state.botCount, 0);
  assert.equal(publicRacer.state.status, 'waiting');
  const host = await f.join('private');
  assert.equal((await action(host.socket, 'room:bots', { enabled: true })).ok, false);
  const practice = await f.join('practice');
  assert.equal(practice.state.botsEnabled, false);
  assert.equal(practice.state.botCount, 0);
  assert.equal((await action(practice.socket, 'room:bots', { enabled: true })).ok, false);
});
