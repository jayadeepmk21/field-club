import express from 'express';
import { createServer } from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { Server } from 'socket.io';
import { getMode } from './modes/index.js';
import { normalizeCharacter } from '../shared/characters.js';
import { BOT_ROSTER, createBotBrain, nextBotKey } from './bots.js';
import { createOriginPolicy } from './origin-policy.js';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COLORS = ['#ffae4a', '#54ccff', '#a986ff', '#64e5ba', '#ff6488', '#e2e8ff'];
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function normalizeName(value) {
  return typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f<>]/g, '').trim().slice(0, 18) : '';
}

function privateCode() {
  const bytes = randomBytes(6);
  return [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');
}

export async function createGameServer(options = {}) {
  const distRoot = resolve(options.distRoot ?? join(projectRoot, 'dist'));
  const config = {
    port: Number(options.port ?? process.env.PORT ?? 3000),
    host: options.host ?? process.env.HOST ?? '0.0.0.0',
    countdownMs: options.countdownMs ?? 3000,
    raceDurationMs: options.raceDurationMs ?? 120000,
    publicStartDelayMs: options.publicStartDelayMs ?? 3000,
    reconnectGraceMs: options.reconnectGraceMs ?? 20000,
    keyRatePerSecond: options.keyRatePerSecond ?? 35,
    keyBurst: options.keyBurst ?? 12,
    minKeyIntervalMs: options.minKeyIntervalMs ?? 0,
    tickMs: options.tickMs ?? 100,
    vite: options.vite ?? false,
    passage: options.passage,
    enableBots: options.enableBots ?? true,
    botFillDelayMs: options.botFillDelayMs ?? 8000,
    botThinkingMs: options.botThinkingMs,
    botAccuracy: options.botAccuracy,
    botRandom: options.botRandom ?? Math.random,
  };
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  const httpServer = createServer(app);
  const origins = createOriginPolicy({
    clientOrigins: options.clientOrigins ?? process.env.CLIENT_ORIGINS ?? '',
    publicServerUrl: options.publicServerUrl ?? process.env.PUBLIC_GAME_SERVER_URL ?? process.env.RENDER_EXTERNAL_URL ?? '',
  });
  const io = new Server(httpServer, { maxHttpBufferSize: 16384, serveClient: false, ...origins.socketOptions });
  const rooms = new Map();
  const sessions = new Map();
  const privateRooms = new Map();
  const timers = new Set();
  let viteServer = null;
  let closing = false;

  function timer(callback, delay) {
    const handle = setTimeout(() => { timers.delete(handle); callback(); }, delay);
    handle.unref?.();
    timers.add(handle);
    return handle;
  }

  function cancel(handle) {
    if (!handle) return;
    clearTimeout(handle);
    timers.delete(handle);
  }

  function connectedPlayers(room) {
    return [...room.players.values()].filter((player) => player.connected && !player.retired);
  }

  function connectedHumans(room) {
    return connectedPlayers(room).filter((player) => !player.isBot);
  }

  function removeBotForHuman(room) {
    if (room.players.size < room.mode.maxPlayers) return true;
    const bot = [...room.players.values()].find((player) => player.isBot);
    if (!bot) return false;
    room.players.delete(bot.id);
    return true;
  }

  function fillBots(room) {
    if (!room.botsEnabled || room.kind === 'practice' || room.status !== 'waiting' || !connectedHumans(room).length) return;
    while (room.players.size < room.mode.maxPlayers) {
      const used = new Set([...room.players.values()].map((player) => player.character));
      const names = new Set([...room.players.values()].map((player) => player.name));
      const profile = BOT_ROSTER.find((entry) => !used.has(entry.character) && !names.has(entry.name)) || BOT_ROSTER.find((entry) => !names.has(entry.name)) || BOT_ROSTER[0];
      const bot = {
        id: `ai-${randomUUID()}`, name: profile.name, color: profile.color, character: profile.character,
        isBot: true, profile, ready: true, connected: true, retired: false,
        typing: room.mode.createPlayerState(), joinedAt: Date.now(), joinOrder: room.nextJoinOrder++,
        lastSeq: 0, brain: null, disconnectTimer: null,
      };
      room.players.set(bot.id, bot);
    }
  }

  function cancelBotFill(room) {
    cancel(room.botFillTimer); room.botFillTimer = null; room.botFillAt = null;
  }

  function scheduleBotFill(room) {
    if (room.kind !== 'public' || room.status !== 'waiting' || !room.botsEnabled || !connectedHumans(room).some((player) => player.ready) || room.players.size >= room.mode.maxPlayers) {
      cancelBotFill(room); return;
    }
    if (room.botFillTimer) return;
    room.botFillAt = Date.now() + config.botFillDelayMs;
    room.botFillTimer = timer(() => {
      room.botFillTimer = null; room.botFillAt = null;
      if (!rooms.has(room.id) || room.status !== 'waiting' || !connectedHumans(room).some((player) => player.ready)) return;
      fillBots(room); schedulePublicStart(room); broadcast(room);
    }, config.botFillDelayMs);
  }

  function rankPlayers(room) {
    const ordered = room.mode.rankPlayers([...room.players.values()], room);
    return new Map(ordered.map((player, index) => [player.id, index + 1]));
  }

  function playerSnapshot(room, player, now, ranks = rankPlayers(room)) {
    return {
      id: player.id, name: player.name, color: player.color, character: normalizeCharacter(player.character),
      ready: player.ready, connected: player.connected, isBot: Boolean(player.isBot),
      lastSeq: player.lastSeq,
      inputState: room.mode.snapshotInput?.(player.typing) ?? null,
      ...room.mode.metrics(player.typing, room.passage.length, room.startsAt ?? now, now),
      rank: ranks.get(player.id),
      dnf: !room.mode.isPlayerFinished(player.typing) && (player.retired || room.status === 'finished'),
    };
  }

  function snapshot(room) {
    const now = Date.now();
    const ranks = rankPlayers(room);
    return {
      id: room.id, code: room.code, kind: room.kind, status: room.status,
      hostId: room.hostId,
      players: [...room.players.values()].map((player) => playerSnapshot(room, player, now, ranks)),
      passage: room.passage, startsAt: room.startsAt, endsAt: room.endsAt,
      serverTime: now, mode: room.mode.id, maxPlayers: room.mode.maxPlayers,
      winnerId: room.mode.winnerId(room), finishReason: room.finishReason,
      botsEnabled: room.botsEnabled, botFillAt: room.botFillAt,
      humanCount: [...room.players.values()].filter((player) => !player.isBot).length,
      botCount: [...room.players.values()].filter((player) => player.isBot).length,
    };
  }

  function broadcast(room) {
    if (rooms.has(room.id)) io.to(room.id).emit('room:state', snapshot(room));
  }

  function migrateHost(room) {
    const current = room.players.get(room.hostId);
    if (current?.connected && !current.retired && !current.isBot) return;
    room.hostId = connectedHumans(room)[0]?.id ?? null;
  }

  function deleteRoom(room) {
    cancel(room.startTimer);
    cancel(room.phaseTimer);
    cancel(room.cleanupTimer);
    cancelBotFill(room);
    for (const player of room.players.values()) cancel(player.disconnectTimer);
    rooms.delete(room.id);
    if (room.code) privateRooms.delete(room.code);
  }

  function emptyRoomCleanup(room) {
    if (![...room.players.values()].some((player) => !player.isBot && !player.retired)) deleteRoom(room);
  }

  function finishRace(room, reason) {
    if (room.status !== 'racing') return;
    cancel(room.phaseTimer);
    room.status = 'finished';
    room.finishReason = reason;
    broadcast(room);
    emptyRoomCleanup(room);
  }

  function checkRaceComplete(room) {
    if (room.status !== 'racing') return;
    const active = [...room.players.values()].filter((player) => !player.retired);
    if (room.mode.isRoundComplete(active, room)) { finishRace(room, 'all-finished'); return; }
    const humans = active.filter(player => !player.isBot);
    if (room.mode.finishAfterHumans && humans.length && humans.every(player => room.mode.isPlayerFinished(player.typing))) {
      finishRace(room, 'humans-finished');
    }
  }

  function canStart(room) {
    const active = connectedPlayers(room);
    const minimum = room.kind === 'practice' ? 1 : room.mode.minPlayers;
    return connectedHumans(room).length > 0 && active.length >= minimum && active.every((player) => player.ready);
  }

  function cancelCountdown(room) {
    if (room.status !== 'countdown') return;
    cancel(room.phaseTimer);
    room.status = 'waiting';
    room.startsAt = null;
    room.endsAt = null;
    room.passage = '';
    // Explicit departures during a cancelled countdown must release lobby seats.
    for (const player of [...room.players.values()]) {
      if (player.retired) { cancel(player.disconnectTimer); room.players.delete(player.id); }
    }
    migrateHost(room);
    broadcast(room);
    schedulePublicStart(room);
  }

  function startCountdown(room) {
    if (room.status !== 'waiting') return false;
    if (!canStart(room)) return false;
    cancel(room.startTimer);
    cancelBotFill(room);
    room.startTimer = null;
    room.status = 'countdown';
    room.passage = config.passage ?? room.mode.choosePassage(room.round);
    room.round += 1;
    room.startsAt = Date.now() + config.countdownMs;
    room.endsAt = room.startsAt + config.raceDurationMs;
    room.finishOrder = [];
    room.finishReason = null;
    for (const player of room.players.values()) {
      player.typing = room.mode.createPlayerState();
      player.lastSeq = 0;
      player.tokens = config.keyBurst;
      player.lastKeyAt = 0;
      player.tokenUpdatedAt = room.startsAt;
      if (player.isBot) player.brain = createBotBrain({ now: room.startsAt, random: config.botRandom, wpm: player.profile.wpm, accuracy: config.botAccuracy ?? player.profile.accuracy, thinkingMs: config.botThinkingMs });
    }
    broadcast(room);
    room.phaseTimer = timer(() => {
      if (!rooms.has(room.id) || room.status !== 'countdown') return;
      if (!canStart(room)) { cancelCountdown(room); return; }
      room.status = 'racing';
      broadcast(room);
      room.phaseTimer = timer(() => finishRace(room, 'time-limit'), Math.max(0, room.endsAt - Date.now()));
    }, config.countdownMs);
    return true;
  }

  function schedulePublicStart(room) {
    cancel(room.startTimer);
    room.startTimer = null;
    scheduleBotFill(room);
    if (room.kind === 'public' && room.status === 'waiting' && !room.botFillTimer && canStart(room)) {
      room.startTimer = timer(() => startCountdown(room), config.publicStartDelayMs);
    }
  }

  function createRoom(kind, mode) {
    let code = null;
    if (kind === 'private') {
      do { code = privateCode(); } while (privateRooms.has(code));
    }
    const room = {
      id: randomUUID(), code, kind, mode, status: 'waiting', hostId: null,
      players: new Map(), passage: '', startsAt: null, endsAt: null,
      finishOrder: [], finishReason: null, startTimer: null, phaseTimer: null,
      cleanupTimer: null, round: Math.floor(Math.random() * 5), nextJoinOrder: 0,
      botsEnabled: config.enableBots && kind === 'public', botFillTimer: null, botFillAt: null,
    };
    rooms.set(room.id, room);
    if (code) privateRooms.set(code, room);
    return room;
  }

  function detachSession(session) {
    const room = rooms.get(session.roomId);
    session.roomId = null;
    if (!room) return;
    const player = room.players.get(session.id);
    if (!player) return;
    cancel(player.disconnectTimer);
    io.sockets.sockets.get(session.socketId)?.leave(room.id);
    if (room.status === 'waiting') room.players.delete(player.id);
    else { player.connected = false; player.retired = true; player.ready = false; }
    migrateHost(room);
    if (room.status === 'countdown' && !canStart(room)) cancelCountdown(room);
    schedulePublicStart(room);
    checkRaceComplete(room);
    broadcast(room);
    emptyRoomCleanup(room);
  }

  function context(socket) {
    const session = sessions.get(socket.data.token);
    const room = session && rooms.get(session.roomId);
    const player = room?.players.get(session.id);
    if (!session || session.socketId !== socket.id || !room || !player || player.retired) return null;
    return { session, room, player };
  }

  function acknowledge(ack, payload) {
    if (typeof ack === 'function') ack(payload);
  }

  function reject(ack, error) {
    acknowledge(ack, { ok: false, error });
  }

  io.on('connection', (socket) => {
    socket.on('server:ping', (_payload, ack) => acknowledge(ack, { ok: true, serverTime: Date.now() }));

    socket.on('room:join', (payload, ack) => {
      if (!payload || typeof payload !== 'object') { reject(ack, 'Invalid join request.'); return; }
      const { kind } = payload;
      if (!['public', 'private', 'practice'].includes(kind)) { reject(ack, 'Choose public, private, or practice.'); return; }
      const mode = getMode(payload.mode ?? 'race');
      if (!mode) { reject(ack, 'This game mode is not available yet.'); return; }
      const name = normalizeName(payload.name);
      if (!name) { reject(ack, 'Enter a racer name.'); return; }
      const color = typeof payload.color === 'string' && /^#[\da-f]{6}$/i.test(payload.color) ? payload.color : COLORS[0];
      const character = normalizeCharacter(payload.character);
      let session = typeof payload.token === 'string' ? sessions.get(payload.token) : null;
      const current = sessions.get(socket.data.token);
      if (!session && current) session = current;
      if (!session) {
        const token = randomBytes(24).toString('hex');
        session = { token, id: randomUUID(), roomId: null, socketId: null, lastSeen: Date.now() };
        sessions.set(token, session);
      }
      if (current && current !== session) { detachSession(current); current.socketId = null; }
      let room = rooms.get(session.roomId);
      let player = room?.players.get(session.id);
      if (player?.retired) { room = null; player = null; session.roomId = null; }
      if (!room) {
        if (kind === 'private' && payload.code) {
          const code = String(payload.code).trim().toUpperCase();
          room = privateRooms.get(code);
          if (!room) { reject(ack, 'Room code not found. Check the six characters and try again.'); return; }
          if (room.status !== 'waiting') { reject(ack, 'That room is already racing. Wait for the next round.'); return; }
          if (!removeBotForHuman(room)) { reject(ack, 'That room is full.'); return; }
        } else if (kind === 'public') {
          room = [...rooms.values()].find((candidate) => candidate.kind === 'public' && candidate.mode.id === mode.id && candidate.status === 'waiting' && (candidate.players.size < mode.maxPlayers || [...candidate.players.values()].some((player) => player.isBot)));
          if (room) removeBotForHuman(room);
        }
        room ??= createRoom(kind, mode);
        player = {
          id: session.id, name, color, character, connected: true, ready: false, retired: false, isBot: false,
          typing: mode.createPlayerState(), joinedAt: Date.now(), joinOrder: room.nextJoinOrder++,
          lastSeq: 0, tokens: config.keyBurst, tokenUpdatedAt: Date.now(), lastKeyAt: 0,
          disconnectTimer: null,
        };
        room.players.set(player.id, player);
        session.roomId = room.id;
        room.hostId ??= player.id;
      }
      const previousSocket = session.socketId && io.sockets.sockets.get(session.socketId);
      if (previousSocket && previousSocket.id !== socket.id) {
        previousSocket.data.token = null;
        previousSocket.emit('session:replaced');
        previousSocket.disconnect(true);
      }
      cancel(player.disconnectTimer);
      player.disconnectTimer = null;
      player.connected = true;
      if (room.status === 'waiting') { player.name = name; player.color = color; }
      session.socketId = socket.id;
      session.lastSeen = Date.now();
      socket.data.token = session.token;
      socket.join(room.id);
      migrateHost(room);
      acknowledge(ack, { ok: true, room: snapshot(room), playerId: player.id, token: session.token, lastSeq: player.lastSeq });
      broadcast(room);
      schedulePublicStart(room);
    });

    socket.on('player:ready', (payload, ack) => {
      const ctx = context(socket);
      if (!ctx) { reject(ack, 'Join a room first.'); return; }
      if (ctx.room.status !== 'waiting') { reject(ack, 'Ready status can only change in the lobby.'); return; }
      if (typeof payload?.ready !== 'boolean') { reject(ack, 'Ready must be true or false.'); return; }
      ctx.player.ready = payload.ready;
      schedulePublicStart(ctx.room);
      broadcast(ctx.room);
      acknowledge(ack, { ok: true, room: snapshot(ctx.room) });
    });

    socket.on('room:bots', (payload, ack) => {
      const ctx = context(socket);
      if (!ctx) { reject(ack, 'Join a room first.'); return; }
      const { room, player } = ctx;
      if (room.kind !== 'private' || room.hostId !== player.id) { reject(ack, 'Only the private-room host can change AI riders.'); return; }
      if (room.status !== 'waiting') { reject(ack, 'Change AI riders between races.'); return; }
      if (typeof payload?.enabled !== 'boolean') { reject(ack, 'Choose whether AI riders are enabled.'); return; }
      if (!config.enableBots && payload.enabled) { reject(ack, 'AI riders are disabled on this server.'); return; }
      room.botsEnabled = payload.enabled;
      if (room.botsEnabled) fillBots(room);
      else for (const entry of [...room.players.values()]) if (entry.isBot) room.players.delete(entry.id);
      broadcast(room);
      acknowledge(ack, { ok: true, room: snapshot(room) });
    });

    socket.on('race:start', (_payload, ack) => {
      const ctx = context(socket);
      if (!ctx) { reject(ack, 'Join a room first.'); return; }
      if (ctx.room.kind === 'public') { reject(ack, 'Public derbies start automatically when the field is ready.'); return; }
      if (ctx.room.hostId !== ctx.player.id) { reject(ack, 'Only the room host can start the race.'); return; }
      if (ctx.room.status !== 'waiting') { reject(ack, 'The race has already started.'); return; }
      if (!canStart(ctx.room)) { reject(ack, ctx.room.kind === 'practice' ? 'Get ready before starting.' : 'At least two connected racers must be ready, and every connected racer must be ready.'); return; }
      startCountdown(ctx.room);
      acknowledge(ack, { ok: true, room: snapshot(ctx.room) });
    });

    socket.on('typing:key', (payload, ack) => {
      const ctx = context(socket);
      if (!ctx) { reject(ack, 'Join a room first.'); return; }
      const { room, player } = ctx;
      const now = Date.now();
      if (room.status !== 'racing' || now < room.startsAt || now >= room.endsAt) { reject(ack, 'Typing is only accepted during the race.'); return; }
      if (!payload || !Number.isSafeInteger(payload.seq) || payload.seq <= player.lastSeq || payload.seq <= 0) { reject(ack, 'Invalid or repeated key sequence.'); return; }
      if (typeof payload.key !== 'string' || (!['Backspace', 'DeleteWord'].includes(payload.key) && (payload.key.length !== 1 || !/^[\x20-\x7e]$/.test(payload.key)))) { reject(ack, 'Send one physical keyboard key at a time.'); return; }
      player.lastSeq = payload.seq;
      player.tokens = Math.min(config.keyBurst, player.tokens + Math.max(0, now - player.tokenUpdatedAt) * config.keyRatePerSecond / 1000);
      player.tokenUpdatedAt = now;
      if (player.tokens < 1 || (config.minKeyIntervalMs && now - player.lastKeyAt < config.minKeyIntervalMs)) { reject(ack, 'Typing input arrived too quickly.'); return; }
      player.tokens -= 1;
      player.lastKeyAt = now;
      const result = room.mode.handleKey(player.typing, room.passage, payload.key, now);
      if (room.mode.isPlayerFinished(player.typing) && !room.finishOrder.includes(player.id)) {
        room.finishOrder.push(player.id);
        checkRaceComplete(room);
        broadcast(room);
      }
      acknowledge(ack, { ok: true, ...result, playerId: player.id, player: playerSnapshot(room, player, now) });
    });

    socket.on('race:rematch', (_payload, ack) => {
      const ctx = context(socket);
      if (!ctx) { reject(ack, 'Join a room first.'); return; }
      const { room } = ctx;
      if (room.hostId !== ctx.player.id) { reject(ack, 'Only the room host can open a rematch.'); return; }
      if (room.status !== 'finished') { reject(ack, 'Finish the current race before starting a rematch.'); return; }
      for (const player of [...room.players.values()]) {
        if (player.retired) room.players.delete(player.id);
        else { player.typing = room.mode.createPlayerState(); player.ready = Boolean(player.isBot); player.lastSeq = 0; player.brain = null; }
      }
      room.status = 'waiting';
      room.passage = '';
      room.startsAt = null;
      room.endsAt = null;
      room.finishOrder = [];
      room.finishReason = null;
      // Private hosts keep their fill preference; public vacancies get a fresh
      // readiness-triggered matchmaking window after each round.
      if (room.kind === 'private') fillBots(room);
      migrateHost(room);
      schedulePublicStart(room);
      broadcast(room);
      acknowledge(ack, { ok: true, room: snapshot(room) });
    });

    socket.on('room:leave', (_payload, ack) => {
      const session = sessions.get(socket.data.token);
      if (session) detachSession(session);
      acknowledge(ack, { ok: true });
    });

    socket.on('disconnect', () => {
      if (closing) return;
      const session = sessions.get(socket.data.token);
      if (!session || session.socketId !== socket.id) return;
      session.socketId = null;
      session.lastSeen = Date.now();
      const room = rooms.get(session.roomId);
      const player = room?.players.get(session.id);
      if (!room || !player) return;
      player.connected = false;
      if (room.status === 'waiting') player.ready = false;
      migrateHost(room);
      if (room.status === 'countdown' && !canStart(room)) cancelCountdown(room);
      schedulePublicStart(room);
      broadcast(room);
      player.disconnectTimer = timer(() => {
        if (player.connected || session.roomId !== room.id) return;
        detachSession(session);
      }, config.reconnectGraceMs);
    });
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true, connected: io.engine.clientsCount, rooms: rooms.size, mode: 'race' }));
  if (config.vite) {
    const { createServer: createViteServer } = await import('vite');
    viteServer = await createViteServer({ root: projectRoot, server: { middlewareMode: true, hmr: { server: httpServer } }, appType: 'spa' });
    app.use(viteServer.middlewares);
  } else if (existsSync(join(distRoot, 'index.html'))) {
    // Keep the fixed GLB URL while transferring its much smaller build-time
    // representation. Socket.IO and dynamic responses never enter this path.
    app.use((req, res, next) => {
      if (!['GET', 'HEAD'].includes(req.method) || req.path !== '/assets/racehorse.glb') { next(); return; }
      const modelPath = join(distRoot, 'assets', 'racehorse.glb');
      if (!existsSync(modelPath)) { next(); return; }
      const representations = [
        { encoding: 'br', path: `${modelPath}.br` },
        { encoding: 'gzip', path: `${modelPath}.gz` },
        { encoding: 'identity', path: modelPath },
      ].filter((entry) => existsSync(entry.path));
      res.vary('Accept-Encoding');
      const encoding = req.headers['accept-encoding']
        ? req.acceptsEncodings(...representations.map((entry) => entry.encoding))
        : 'identity';
      const representation = representations.find((entry) => entry.encoding === encoding);
      if (!representation) { res.status(406).send('No acceptable model encoding.'); return; }
      res.type('model/gltf-binary');
      if (encoding !== 'identity') res.set('Content-Encoding', encoding);
      res.sendFile(representation.path);
    });
    app.use(express.static(distRoot, { index: false }));
    app.use((req, res, next) => {
      if (['GET', 'HEAD'].includes(req.method) && !req.path.startsWith('/api/')) res.sendFile(join(distRoot, 'index.html'));
      else next();
    });
  }

  const tick = setInterval(() => {
    for (const room of rooms.values()) {
      if (room.status === 'racing' && Date.now() < room.endsAt && connectedHumans(room).length) {
        const now = Date.now();
        for (const player of room.players.values()) {
          if (!player.isBot || player.retired || room.mode.isPlayerFinished(player.typing)) continue;
          const key = nextBotKey(player.brain, player.typing, room.passage, now);
          if (key === null) continue;
          player.lastSeq += 1;
          room.mode.handleKey(player.typing, room.passage, key, now);
          if (room.mode.isPlayerFinished(player.typing) && !room.finishOrder.includes(player.id)) room.finishOrder.push(player.id);
        }
        checkRaceComplete(room);
      }
      if (room.status === 'racing' || room.status === 'countdown') broadcast(room);
    }
    const now = Date.now();
    for (const [token, session] of sessions) if (!session.roomId && !session.socketId && now - session.lastSeen > 1800000) sessions.delete(token);
  }, config.tickMs);
  tick.unref?.();

  return {
    app, httpServer, io, rooms,
    async listen() {
      await new Promise((resolveListen, rejectListen) => {
        httpServer.once('error', rejectListen);
        httpServer.listen(config.port, config.host, () => { httpServer.off('error', rejectListen); resolveListen(); });
      });
      const address = httpServer.address();
      return { port: address.port, host: config.host, url: `http://127.0.0.1:${address.port}` };
    },
    async close() {
      if (closing) return;
      closing = true;
      clearInterval(tick);
      for (const handle of timers) clearTimeout(handle);
      timers.clear();
      await new Promise((resolveClose) => io.close(resolveClose));
      await viteServer?.close();
      if (httpServer.listening) await new Promise((resolveClose) => httpServer.close(resolveClose));
    },
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const server = await createGameServer({ vite: process.env.NODE_ENV !== 'production' });
  const address = await server.listen();
  console.log(`Field Club is running at http://localhost:${address.port}`);
  const shutdown = async () => { await server.close(); process.exit(0); };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
