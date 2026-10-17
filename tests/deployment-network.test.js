import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createGameConnectionConfig } from '../client/network-config.js';
import { createOriginPolicy } from '../server/origin-policy.js';
import { createGameServer } from '../server/index.js';

test('frontend connection defaults to same origin and accepts a normalized remote backend origin', () => {
  assert.equal(createGameConnectionConfig().url, undefined);
  assert.equal(createGameConnectionConfig('   ').url, undefined);
  const remote = createGameConnectionConfig(' https://GAME.example:443/ ');
  assert.equal(remote.url, 'https://game.example');
  assert.deepEqual(remote.options, { reconnection: true, timeout: 10000 });
  assert.equal(createGameConnectionConfig('http://localhost:3000').url, 'http://localhost:3000');
});

test('frontend and backend reject unsafe or misrouted deployment settings', () => {
  for (const value of ['wss://game.example', 'javascript:alert(1)', '//game.example', 'https:game.example',
    'https://game.example/socket.io', 'https://game.example?token=abc', 'https://game.example/#x',
    'https://user:password@game.example', 'https://*.example', 'null']) {
    assert.throws(() => createGameConnectionConfig(value), /VITE_GAME_SERVER_URL/);
    assert.throws(() => createOriginPolicy({ clientOrigins: value }), /CLIENT_ORIGINS/);
  }
  assert.throws(() => createOriginPolicy({ publicServerUrl: 'https://game.example/api' }), /PUBLIC_GAME_SERVER_URL/);
});

test('origin policy preserves native and same-origin clients while requiring exact cross-origin configuration', () => {
  const policy = createOriginPolicy({
    clientOrigins: 'https://field-club.example, https://preview.example/',
    publicServerUrl: 'https://backend.example',
  });
  const request = (origin, extra = {}) => ({ headers: { host: 'localhost:3000', ...(origin === undefined ? {} : { origin }), ...extra }, socket: {} });
  assert.equal(policy.accepts(request(undefined)), true);
  assert.equal(policy.accepts(request('http://localhost:3000')), true);
  assert.equal(policy.accepts(request('https://field-club.example')), true);
  assert.equal(policy.accepts(request('https://preview.example')), true);
  assert.equal(policy.accepts(request('https://backend.example')), true);
  for (const origin of ['null', 'https://other.example', 'https://field-club.example.evil.test', 'http://field-club.example', 'http://localhost:3001']) {
    assert.equal(policy.accepts(request(origin)), false, origin);
  }
  assert.equal(policy.accepts(request('https://evil.test', { 'x-forwarded-host': 'evil.test', 'x-forwarded-proto': 'https' })), false);
  assert.equal(policy.accepts({ headers: { host: 'secure.example', origin: 'https://secure.example' }, socket: { encrypted: true } }), true);
});

async function fixture(t) {
  const server = await createGameServer({
    port: 0, host: '127.0.0.1', clientOrigins: 'https://field-club.example,https://preview.example', publicServerUrl: '',
    passage: 'cat', countdownMs: 20, raceDurationMs: 5000, tickMs: 10, enableBots: false,
  });
  const address = await server.listen();
  const sockets = [];
  t.after(async () => { for (const socket of sockets) socket.disconnect(); await server.close(); });
  async function client(transport, origin) {
    const socket = connect(address.url, { transports: [transport], reconnection: false, forceNew: true, extraHeaders: { Origin: origin } });
    sockets.push(socket);
    await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    return socket;
  }
  return { server, address, client, sockets };
}

function action(socket, event, payload = {}) {
  return new Promise((resolve, reject) => socket.timeout(2000).emit(event, payload, (error, result) => error ? reject(error) : resolve(result)));
}

async function until(predicate) {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('Shared race progress did not arrive.');
}

test('configured frontend origins race together over WebSocket and polling with live authoritative progress', async t => {
  const f = await fixture(t);
  const websocket = await f.client('websocket', 'https://field-club.example');
  const polling = await f.client('polling', 'https://preview.example');
  const host = await action(websocket, 'room:join', { kind: 'private', name: 'WebSocket rider' });
  const guest = await action(polling, 'room:join', { kind: 'private', name: 'Polling rider', code: host.room.code });
  assert.equal(host.ok, true);
  assert.equal(guest.ok, true);
  assert.equal(guest.room.id, host.room.id);
  let state;
  polling.on('room:state', value => { state = value; });
  for (const socket of [websocket, polling]) assert.equal((await action(socket, 'player:ready', { ready: true })).ok, true);
  assert.equal((await action(websocket, 'race:start')).ok, true);
  await until(() => state?.status === 'racing');
  const typed = await action(websocket, 'typing:key', { key: 'c', seq: 1 });
  assert.equal(typed.accepted, true);
  await until(() => state.players.find(player => player.id === host.playerId)?.progress > 0);
  assert.equal(state.players.find(player => player.id === host.playerId).progress, 1 / 3);
});

test('unlisted browser origins cannot establish either Socket.IO transport', async t => {
  const f = await fixture(t);
  for (const transport of ['websocket', 'polling']) {
    await assert.rejects(f.client(transport, 'https://unlisted.example'));
  }
  const response = await fetch(`${f.address.url}/socket.io/?EIO=4&transport=polling`, { headers: { Origin: 'https://unlisted.example' } });
  assert.equal(response.ok, false);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.equal(f.server.io.engine.clientsCount, 0);
});

test('polling CORS allows only the exact frontend and rejects an origin change on an existing session', async t => {
  const f = await fixture(t);
  const endpoint = `${f.address.url}/socket.io/?EIO=4&transport=polling`;
  const response = await fetch(endpoint, { headers: { Origin: 'https://field-club.example' } });
  assert.equal(response.ok, true);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://field-club.example');
  assert.equal(response.headers.get('access-control-allow-credentials'), null);
  const packet = await response.text();
  assert.equal(packet[0], '0');
  const { sid } = JSON.parse(packet.slice(1));
  const rejected = await fetch(`${endpoint}&sid=${sid}`, { method: 'POST', headers: { Origin: 'https://unlisted.example', 'Content-Type': 'text/plain' }, body: '40' });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.headers.get('access-control-allow-origin'), null);
});
