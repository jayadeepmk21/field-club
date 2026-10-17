import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { CHARACTERS, DEFAULT_CHARACTER, normalizeCharacter } from '../shared/characters.js';
import { createGameServer } from '../server/index.js';

function action(socket, event, payload) {
  return new Promise((resolve, reject) => {
    socket.timeout(2000).emit(event, payload, (error, result) => error ? reject(error) : resolve(result));
  });
}

async function until(predicate) {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail('Character snapshots did not arrive.');
}

async function fixture(t) {
  const server = await createGameServer({ port: 0, host: '127.0.0.1', reconnectGraceMs: 1500 });
  const address = await server.listen();
  const clients = [];
  t.after(async () => {
    for (const client of clients) client.socket.disconnect();
    await server.close();
  });
  async function join(extra = {}) {
    const socket = connect(address.url, { transports: ['websocket'], reconnection: false, forceNew: true });
    const client = { socket, state: null };
    clients.push(client);
    socket.on('room:state', (state) => { client.state = state; });
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    const result = await action(socket, 'room:join', { kind: 'private', name: `Rider ${clients.length}`, ...extra });
    assert.equal(result.ok, true, result.error);
    Object.assign(client, { state: result.room, playerId: result.playerId, token: result.token });
    return client;
  }
  return { join };
}

test('character IDs normalize to the fixed roster and unsafe values resolve to the default', () => {
  assert.deepEqual(CHARACTERS.map(({ id }) => id), ['woody', 'buzz', 'jessie', 'rex', 'alien', 'bopeep']);
  assert.equal(new Set(CHARACTERS.map(({ id }) => id)).size, 6);
  assert.equal(normalizeCharacter('  BoPeep  '), 'bopeep');
  for (const character of CHARACTERS) assert.equal(normalizeCharacter(character.id), character.id);
  for (const value of [undefined, null, '', 12, {}, ['rex'], '__proto__', '../../buzz', '<img src=x>', 'x'.repeat(1000)]) {
    assert.equal(normalizeCharacter(value), DEFAULT_CHARACTER);
  }
});

test('six clients retain distinct character choices in shared snapshots and through reconnect', async (t) => {
  const f = await fixture(t);
  const riders = [await f.join({ character: 'woody' })];
  const code = riders[0].state.code;
  for (const character of CHARACTERS.slice(1)) riders.push(await f.join({ code, character: character.id }));
  await until(() => riders.every((rider) => rider.state.players.length === 6));
  const expected = Object.fromEntries(riders.map((rider, index) => [rider.playerId, CHARACTERS[index].id]));
  for (const rider of riders) {
    assert.deepEqual(Object.fromEntries(rider.state.players.map((player) => [player.id, player.character])), expected);
  }
  const original = riders[1];
  original.socket.disconnect();
  await until(() => riders[0].state.players.find((player) => player.id === original.playerId)?.connected === false);
  const resumed = await f.join({ code, token: original.token, character: 'rex' });
  assert.equal(resumed.playerId, original.playerId);
  assert.equal(resumed.state.players.length, 6);
  assert.equal(resumed.state.players.find((player) => player.id === original.playerId).character, 'buzz');
  await until(() => riders[0].state.players.find((player) => player.id === original.playerId)?.connected === true);
  assert.equal(riders[0].state.players.find((player) => player.id === original.playerId).character, 'buzz');
});

test('join snapshots expose only normalized roster IDs for untrusted character payloads', async (t) => {
  const f = await fixture(t);
  for (const value of ['<script>rex</script>', { id: 'alien' }, '__proto__', 'jessie/../buzz', 'x'.repeat(256)]) {
    const rider = await f.join({ kind: 'practice', character: value });
    assert.equal(rider.state.players[0].character, 'woody');
  }
  const normalized = await f.join({ kind: 'practice', character: '  ALIEN  ' });
  assert.equal(normalized.state.players[0].character, 'alien');
});
