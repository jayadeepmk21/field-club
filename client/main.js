import './style.css';
import { io } from 'socket.io-client';
import { createIcons, ArrowLeft, ArrowRight, ArrowUpRight, Check, Copy, Flag, Keyboard, Layers, LogIn, LogOut, Monitor, Plus, Radio, RotateCcw, SlidersHorizontal, Sparkles, Sunset, Trophy, Users, UsersRound, Volume2, VolumeX, X, Zap } from 'lucide';
import { GameAudio } from './audio.js';
import { TypingPrediction } from '../shared/prediction.js';
import { getTypingWords, getTypingCursor } from '../shared/typing.js';
import { wordLetterStates, wordDisplayState } from './typing-display.js';
import { NativeTypingInput } from './mobile-input.js';
import { createGameConnectionConfig } from './network-config.js';
import { CHARACTERS } from '../shared/characters.js';
import { typingViewportShift } from './typing-viewport.js';
import { raceResultView } from './race-view.js';

const $ = (id) => document.getElementById(id);
const icons = { ArrowLeft, ArrowRight, ArrowUpRight, Check, Copy, Flag, Keyboard, Layers, LogIn, LogOut, Monitor, Plus, Radio, RotateCcw, SlidersHorizontal, Sparkles, Sunset, Trophy, Users, UsersRound, Volume2, VolumeX, X, Zap };
const escape = (text) => String(text ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const storage = { get(key, fallback = null) { try { return localStorage.getItem(`typerush:${key}`) ?? fallback; } catch { return fallback; } }, set(key, value) { try { localStorage.setItem(`typerush:${key}`, value); } catch {} } };
const session = { get(key) { try { return sessionStorage.getItem(`typerush:${key}`); } catch { return null; } }, set(key, value) { try { value == null ? sessionStorage.removeItem(`typerush:${key}`) : sessionStorage.setItem(`typerush:${key}`, value); } catch {} } };
const colors = [ ['#6b8059','SAGE'], ['#c59155','OCHRE'], ['#6d87a0','SKY'], ['#bd7363','TERRACOTTA'], ['#92789b','HEATHER'], ['#e8dfc8','OAT'] ];
let color = storage.get('color', colors[0][0]);
if (!colors.some(c => c[0] === color)) color = colors[0][0];
let character = storage.get('character','woody');
if (!CHARACTERS.some(c => c.id === character)) character = 'woody';
let room = null, selfId = null, token = session.get('token'), seq = 0, screen = 'home', offset = 0, world = null, lastStatus = null;
let joining = false, replaying = false, toastTimer, lastCountdown, finishSound = false;
let resultsKey = '';
let worldPromise = null, appDisposed = false, typingNoticeTimer = null, pendingResume = false;
let passageKey = '', passageWords = [], passageNodes = [], passageSignatures = new Map(), passageCursor = '', standingsKey = '';
let typingLayoutDirty = true, caretFrame = null, capsLock = false;
const connection = createGameConnectionConfig(import.meta.env.VITE_GAME_SERVER_URL);
const socket = io(connection.url, connection.options);
const audio = new GameAudio(true, {
  volume:Number(storage.get('sound-volume','0.65')),
  onState:state=> { $('sound-button').dataset.audioState = JSON.stringify(state); },
});
const prediction = new TypingPrediction();
const touchKeyboard = window.matchMedia('(pointer: coarse)');
const typingInput = new NativeTypingInput($('race-input'), {
  isActive:canType,
  sendKey:dispatchTypingKey,
  onBlocked:notifyTypingBlocked,
});
let viewportWidth = window.innerWidth, viewportHeight = window.innerHeight;
$('player-name').value = '';
$('quality').value = storage.get('quality', 'high');
$('sound-toggle').checked = audio.enabled;

function syncAudioScene(local = displayedTyping()) {
  audio.setScene({ phase:socket.connected ? (screen === 'home' ? 'home' : room?.status || 'home') : 'disconnected', progress:local?.progress || 0, finished:local?.finishedAt != null });
}
function renderSoundControls() {
  $('sound-toggle').checked = audio.enabled;
  $('sound-volume').value = Math.round(audio.volume * 100);
  $('sound-volume-value').textContent = `${Math.round(audio.volume * 100)}%`;
  for (const id of ['sound-button','race-sound-button']) {
    $(id).setAttribute('aria-label',audio.enabled ? 'Mute sound' : 'Enable sound');
    $(id).setAttribute('aria-pressed',String(audio.enabled));
    $(id).innerHTML = `<i data-lucide="${audio.enabled ? 'volume-2' : 'volume-x'}"></i>`;
  }
  refreshIcons();
  updateAudioStatus();
}
function updateAudioStatus() {
  const state = audio.getState();
  $('sound-button').dataset.audioState = JSON.stringify(state);
  const message = !state.enabled ? 'Sounds muted.' : state.volume === 0 ? 'Volume is at zero.' : state.failed.length ? 'Some sounds could not load. Try refreshing.' : state.contextState !== 'running' ? 'Click Test sound to start audio.' : state.loaded < 11 ? 'Preparing game sounds…' : 'Game sounds are ready.';
  if ($('audio-status').textContent !== message) $('audio-status').textContent = message;
}

function refreshIcons() { createIcons({ icons, attrs: { 'stroke-width': 1.7 } }); }
function toast(message, error = false) {
  $('toast').textContent = message; $('toast').classList.toggle('error', error); $('toast').classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.add('hidden'), 4300);
}
function notifyTypingBlocked() {
  const message = $('typing-status-message');
  if (!message || !canType()) return;
  clearTimeout(typingNoticeTimer);
  message.textContent = 'Type letter by letter';
  message.parentElement.classList.add('input-notice');
  typingNoticeTimer = setTimeout(() => {
    message.textContent = 'FIND YOUR STRIDE';
    message.parentElement.classList.remove('input-notice');
  }, 2600);
}
function loadingStage(index, message) {
  $('loading-message').textContent = message;
  $('loading').dataset.stage = String(index);
  document.querySelectorAll('.loading-step').forEach((step, i) => {
    step.dataset.state = i < index ? 'done' : i === index ? 'active' : 'waiting';
  });
}
function waitForConnection() {
  if (socket.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const finish = () => { clearTimeout(timeout); socket.off('connect', connected); };
    const connected = () => { finish(); resolve(); };
    const timeout = setTimeout(() => { finish(); reject(new Error('The paddock is taking longer to connect. Please try again.')); }, 65000);
    socket.once('connect', connected);
  });
}
function ensureWorld() {
  if (worldPromise) return worldPromise;
  loadingStage(0, 'Opening the gates to Willow Park…');
  worldPromise = (async () => {
    // Paint the preparation card before cached imports can begin heavy work.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const { RaceWorld } = await import('./world.js');
    if (appDisposed) throw new Error('The game has closed.');
    loadingStage(1, 'Saddling your rider. A good run is almost here.');
    const canvas = $('world');
    canvas.classList.remove('hidden');
    canvas.style.visibility = 'hidden';
    await new Promise((resolve, reject) => {
      world = new RaceWorld(canvas, { onReady: error => {
        if (error) { reject(error); return; }
        // Let the renderer draw the prepared horse before exposing play.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (appDisposed) reject(new Error('The game has closed.'));
          else resolve();
        }));
      }});
      world.setQuality($('quality').value);
      if (room && selfId) {
        world.setPlayers(visualPlayers(), selfId);
        world.setPhase(room.status);
        world.setFocus?.(room.status === 'waiting' ? 'lobby' : 'race');
      } else previewRider();
    });
    if (appDisposed) throw new Error('The game has closed.');
    canvas.style.visibility = '';
    $('course-preview').classList.add('hidden');
    loadingStage(2, 'Finding your place at the paddock…');
    return world;
  })().catch(error => {
    world?.dispose(); world = null; worldPromise = null;
    $('world').classList.add('hidden');
    $('course-preview').classList.remove('hidden');
    if (!appDisposed) {
      $('graphics-error').textContent = error.message;
      $('graphics-error').classList.remove('hidden');
    }
    throw error;
  });
  return worldPromise;
}
function now() { return Date.now() + offset; }
function me() { return room?.players.find(p => p.id === selfId); }
function roundKey() { return room ? `${room.id}:${room.startsAt ?? 'waiting'}` : 'garage'; }
function displayedTyping() {
  const local = me();
  return local && local.inputState && socket.connected && room.status === 'racing'
    ? { ...local, ...prediction.view(room.passage,room.startsAt,now()) }
    : local;
}
function visualPlayers() {
  const displayed = displayedTyping();
  return (room?.players || []).map(p => p.id === selfId && displayed ? { ...p, progress:displayed.progress } : p);
}
function request(event, payload = {}) {
  return new Promise((resolve, reject) => {
    if (!socket.connected) return reject(new Error('Connection lost. Reconnecting to the race server…'));
    socket.timeout(7000).emit(event, payload, (error, response) => {
      if (error) return reject(new Error('The server did not respond. Please try again.'));
      if (!response?.ok) return reject(new Error(response?.error || 'That action could not be completed.'));
      resolve(response);
    });
  });
}
function previewRider() {
  if (room) return;
  world?.setPlayers([{id:'preview', name:$('player-name').value || 'Your rider', color, character, progress:0, wpm:0}], 'preview');
  world?.setPhase('waiting'); world?.setFocus?.('home');
}
function preparePreview() {
  if (world?.canvas.dataset.assetState === 'ready') { previewRider(); return; }
  $('graphics-error').classList.add('hidden');
  $('loading').classList.remove('hidden');
  void ensureWorld().then(previewRider).catch(error => toast(error.message, true)).finally(() => {
    if (!joining) $('loading').classList.add('hidden');
  });
}
function showScreen(next) {
  const changed = screen !== next; screen = next;
  for (const id of ['home','lobby','race','results']) $(id).classList.toggle('hidden', id !== next);
  document.body.classList.toggle('in-game', next === 'race' || next === 'results');
  document.body.dataset.screen = next;
  if (next !== 'race') $('race-input').blur();
  syncViewport();
  syncAudioScene();
  if (changed) {
    if (next === 'results') {
      $('results-content').scrollTop = 0;
      $('results-title').focus({ preventScroll:true });
    }
    world?.resize();
  }
}
function renderColors() {
  $('color-picker').innerHTML = colors.map(([value, name]) => `<button class="color-swatch ${color === value ? 'selected' : ''}" style="--swatch:${value}" data-color="${value}" title="${name}" aria-label="${name}" aria-pressed="${color === value}"></button>`).join('');
  $('color-name').textContent = colors.find(c => c[0] === color)?.[1] || 'SAGE';
  $('color-name').style.color = color;
}
function renderCharacters() {
  $('character-picker').innerHTML = CHARACTERS.map(c => `<button class="character-option ${c.id === character ? 'selected' : ''}" data-character="${c.id}" aria-label="Choose ${escape(c.name)}" aria-pressed="${c.id === character}"><span class="character-portrait" style="--toy-color:${c.color || '#788263'}"><img src="/assets/portraits/${c.id}.png" alt="" /></span><span>${escape(c.name)}</span></button>`).join('');
}
function avatar(player) {
  const toy = CHARACTERS.find(c => c.id === player.character) || CHARACTERS[0];
  return `<span class="avatar" style="--rider-color:${escape(player.color)}" title="${escape(toy.name)}"><img src="/assets/portraits/${toy.id}.png" alt="" /></span>`;
}
function aiBadge(player) { return player.isBot ? '<span class="ai-badge" title="AI-controlled rider">AI</span>' : ''; }
function sortedPlayers() {
  return [...(room?.players || [])].sort((a,b) => {
    if (Number.isFinite(a.rank) && Number.isFinite(b.rank)) return a.rank - b.rank;
    if (a.finishedAt != null || b.finishedAt != null) return (a.finishedAt ?? Infinity) - (b.finishedAt ?? Infinity);
    return b.progress - a.progress || (a.lane ?? 0) - (b.lane ?? 0);
  });
}
function lobbyRender() {
  const local = me(), isHost = room.hostId === selfId, practice = room.kind === 'practice';
  $('lobby-kind').textContent = practice ? 'SOLO PRACTICE' : room.kind === 'private' ? 'A FRIENDS’ MEETING' : 'PUBLIC PADDOCK';
  $('lobby-title').textContent = practice ? 'Find your stride.' : room.kind === 'private' ? 'Keep good company.' : 'Meet at the paddock.';
  $('lobby-description').textContent = practice ? 'One horse, an open track, and a little time to yourself.' : room.kind === 'private' ? 'Share the room code. Bring your friendly rivals.' : 'Players get first pick. AI rivals fill the open saddles.';
  $('room-code').textContent = room.code || room.id.slice(0,6).toUpperCase();
  $('copy-code').disabled = !room.code;
  $('copy-code').title = room.code ? 'Copy room code' : 'Session identifier';
  $('copy-code').previousElementSibling.textContent = room.kind === 'private' ? 'ROOM CODE' : 'SESSION';
  $('copy-code').querySelector('svg')?.classList.toggle('hidden', !room.code);
  $('room-count').textContent = `${room.players.length} / ${practice ? 1 : 6}`;
  const slots = Array.from({length:practice ? 1 : 6}, (_,i) => room.players[i]);
  $('player-grid').innerHTML = slots.map(p => p ? `<div class="player-slot ${p.ready ? 'ready' : ''}">${avatar(p)}<div class="slot-info"><b>${escape(p.name)}${p.id === selfId ? ' <span class="you-label">(you)</span>' : ''}${aiBadge(p)}</b><small>${!p.connected ? 'RECONNECTING…' : p.ready ? '✓ READY' : 'GETTING READY'}${p.id === room.hostId ? ' · HOST' : ''}</small></div></div>` : '<div class="player-slot empty"><span class="avatar" style="--rider-color:#9ca98a">+</span>Waiting for a rider</div>').join('');
  $('bot-controls').classList.toggle('hidden',practice);
  $('fill-bots').checked = Boolean(room.botsEnabled);
  $('fill-bots').disabled = !isHost || room.kind !== 'private';
  $('bot-setting-note').textContent = room.kind === 'public' ? 'Open saddles fill automatically after you ready up.' : isHost ? 'Give every empty saddle a friendly rival.' : 'Your host chooses whether AI riders join.';
  $('bot-count-label').textContent = `${room.humanCount ?? room.players.filter(p=>!p.isBot).length} player${room.humanCount===1?'':'s'} · ${room.botCount || 0} AI`;
  $('ready-button').querySelector('span').textContent = local?.ready ? 'Ready — click to unready' : 'Ready to ride';
  $('ready-button').style.background = local?.ready ? '#dfe5d2' : '';
  $('ready-button').style.color = local?.ready ? '#3d573e' : '';
  $('start-button').classList.toggle('hidden', !isHost || room.kind === 'public');
  const connected = room.players.filter(p=>p.connected);
  const enough = connected.length >= (practice ? 1 : 2);
  $('start-button').disabled = !enough || connected.some(p=>!p.ready);
  $('start-button').textContent = practice ? 'Start practice' : 'Start the derby';
  $('lobby-note').textContent = practice ? 'Ready up, then start whenever you like.' : room.kind === 'public' ? local?.ready ? 'Your field is getting ready. The derby starts automatically.' : 'Ready up. We will find players and fill open saddles with AI.' : isHost ? room.botsEnabled || room.players.length>=2 ? 'Everyone ready? You can start the derby.' : 'Invite a friend or enable AI riders, then ready up.' : 'Ready up. Your host will start when everyone is ready.';
}
function renderStandings() {
  const players = sortedPlayers();
  const key = players.map(p=>`${p.id}:${p.name}:${p.character}:${p.color}:${p.connected}:${p.isBot}`).join('|');
  if (key !== standingsKey) {
    standingsKey = key;
    $('standings').innerHTML = players.map((p,i) => `<div class="standing ${p.id===selfId?'self':''}" style="--rider-color:${escape(p.color)}"><span class="place">${i+1}</span>${avatar(p)}<div class="standing-name"><b>${escape(p.name)}${p.id===selfId?' · YOU':''}${aiBadge(p)}${!p.connected?' ↻':''}</b><div class="mini-progress"><i></i></div></div><strong></strong></div>`).join('');
  }
  [...$('standings').children].forEach((row,i)=> {
    const p = players[i], progress = Math.round(p.progress*100);
    row.querySelector('.mini-progress i').style.width = `${progress}%`;
    const text = p.finishedAt != null ? '✓' : `${progress}%`;
    if (row.lastElementChild.textContent !== text) row.lastElementChild.textContent = text;
  });
}
function appendPassageCycle() {
  const fragment = document.createDocumentFragment();
  for (const word of passageWords) {
    const node = document.createElement('span');
    node.className = 'typing-word'; node.dataset.wordIndex = passageNodes.length;
    for (const char of word) {
      const letter = document.createElement('span');
      letter.className = 'letter pending'; letter.textContent = char; node.append(letter);
    }
    passageNodes.push(node); fragment.append(node);
  }
  $('passage').append(fragment);
}
function layoutTypingCaret(cursor) {
  const wordNode = passageNodes[cursor.wordIndex];
  if (!wordNode || !$('passage-window').clientWidth) { typingLayoutDirty = true; return; }
  const computed = getComputedStyle($('passage'));
  const lineHeight = parseFloat(computed.lineHeight), fontSize = parseFloat(computed.fontSize);
  const letter = wordNode.children[cursor.letterIndex];
  const previous = wordNode.children[cursor.letterIndex - 1];
  const x = wordNode.offsetLeft + (letter?.offsetLeft ?? (previous ? previous.offsetLeft + previous.offsetWidth : 0));
  const y = wordNode.offsetTop + (lineHeight - fontSize) / 2;
  const shift = typingViewportShift(wordNode.offsetTop, lineHeight, $('passage-window').clientHeight);
  // The caret lives in the moving text layer, so word scrolling moves both together.
  $('typing-caret').style.height = `${fontSize * 1.1}px`;
  $('typing-caret').style.transform = `translate(${x}px, ${y}px)`;
  $('passage').style.transform = `translateY(-${shift}px)`;
  typingLayoutDirty = false;
}
function renderTyping() {
  const local = me(); if (!local || !room) return;
  const displayed = displayedTyping();
  const state = displayed.state || displayed.inputState;
  if (!state) return;
  const cursor = getTypingCursor(state, room.passage);
  const key = `${roundKey()}:${room.passage}`;
  if (key !== passageKey) {
    passageKey = key; passageCursor = ''; passageWords = getTypingWords(room.passage);
    passageNodes = []; passageSignatures = new Map(); typingLayoutDirty = true;
    $('passage').replaceChildren($('typing-caret'));
    $('passage').style.transform = 'translateY(0)';
    appendPassageCycle();
  }
  while (passageWords.length && cursor.wordIndex >= passageNodes.length) appendPassageCycle();
  // Words and expected letters keep their nodes through every local key and acknowledgement.
  // Only the current word and editable history need fresh classes; extras append in place.
  const first = Math.max(0, cursor.wordIndex - 33);
  for (let index = first; index <= Math.min(passageNodes.length - 1, cursor.wordIndex + 1); index++) {
    const view = wordDisplayState(index, state);
    const signature = `${view.input}\u0000${view.committed}\u0000${view.active}\u0000${view.correct}`;
    if (passageSignatures.get(index) === signature) continue;
    passageSignatures.set(index, signature);
    const node = passageNodes[index], expected = passageWords[index % passageWords.length];
    const letters = wordLetterStates(expected, view.input ?? expected, view.committed);
    node.className = `typing-word${view.active ? ' active' : ''}${view.committed && !view.correct ? ' error-word' : ''}`;
    while (node.children.length > letters.length) node.lastElementChild.remove();
    letters.forEach(({char, state: letterState}, letterIndex) => {
      let letter = node.children[letterIndex];
      if (!letter) { letter = document.createElement('span'); node.append(letter); }
      if (letter.textContent !== char) letter.textContent = char;
      letter.className = `letter ${letterState}`;
    });
    typingLayoutDirty = true;
  }
  const cursorKey = `${cursor.wordIndex}:${cursor.letterIndex}`;
  if (passageCursor !== cursorKey || typingLayoutDirty) {
    passageCursor = cursorKey; layoutTypingCaret(cursor);
  }
  $('race-input').dataset.wordIndex = cursor.wordIndex;
  $('race-input').dataset.letterIndex = cursor.letterIndex;
  $('race-input').dataset.wordInput = cursor.input;
  typingInput.sync(cursor.input);
  $('metric-wpm').textContent = displayed.wpm;
  $('metric-accuracy').firstChild.nodeValue = String(displayed.accuracy);
  $('metric-combo').firstChild.nodeValue = String(displayed.combo);
  $('metric-position').textContent = `#${sortedPlayers().findIndex(p=>p.id===selfId)+1}`;
  $('metric-progress').textContent = `${Math.round(displayed.progress*100)}% COMPLETE`;
  $('progress-fill').style.width = `${displayed.progress*100}%`;
  $('typing-hint').textContent = local.finishedAt ? 'Across the line! Waiting for the rest of the field.' : cursor.wordIndex >= passageWords.length ? 'Keep typing — a few more words will carry you to the finish.' : 'Correct letters move your horse. Space starts the next word.';
  $('caps-lock').classList.toggle('hidden', !capsLock || local.finishedAt != null);
  $('typing-caret').classList.toggle('hidden', local.finishedAt != null || room.status !== 'racing');
  $('passage-window').classList.toggle('typing-focused', document.activeElement === $('race-input'));
  $('finish-banner').classList.toggle('hidden', !local.finishedAt || room.status === 'finished');
  if (local.finishedAt && !finishSound) { finishSound = true; audio.play('finish'); }
  $('focus-race').classList.toggle('hidden', room.status !== 'racing' || local.finishedAt != null || document.activeElement === $('race-input'));
  syncAudioScene(displayed);
}
function renderResults() {
  const local = me(), players = sortedPlayers(), index = players.findIndex(p=>p.id===selfId), isHost = room.hostId === selfId;
  const view = raceResultView(room, selfId);
  const key = JSON.stringify([roundKey(),room.status,room.hostId,room.winnerId,replaying,players.map(p=>[p.id,p.name,p.character,p.color,p.finishedAt,p.dnf,p.wpm,p.accuracy,Math.round(p.progress*100)])]);
  if (key === resultsKey) return;
  resultsKey = key;
  $('results-kind').textContent = room.kind === 'practice' ? 'A GOOD PRACTICE RUN' : 'THE RESULTS / WILLOW PARK';
  $('results-title').textContent = local?.finishedAt ? room.kind === 'practice' ? 'You found your stride.' : room.winnerId === selfId ? 'First past the post.' : `A ${index===1?'second':index===2?'third':`${index+1}th`}-place finish.` : 'Another day, another ride.';
  $('results-subtitle').textContent = local?.finishedAt ? room.kind==='practice' ? 'Ready to bring that pace to the field?' : `${players[0]?.name || 'A rider'} crossed the line first. There’s always another race.` : 'Time is up. Take a breath, then find your stride again.';
  if (view.fieldRacing) $('results-subtitle').textContent = `Your finish is saved. ${view.remaining} rider${view.remaining === 1 ? ' is' : 's are'} still racing.${room.kind === 'private' ? ' The next round opens when the field finishes.' : ' You can play again now.'}`;
  else if (room.kind === 'private' && !isHost) $('results-subtitle').textContent += ' Your host can open the next round.';
  $('result-stats').innerHTML = `<div class="result-stat"><b>${local?.wpm || 0}</b><span>WORDS PER MINUTE</span></div><div class="result-stat"><b>${local?.accuracy ?? 100}%</b><span>ACCURACY</span></div><div class="result-stat"><b>${local?.finishedAt ? ((local.finishedAt-room.startsAt)/1000).toFixed(1)+'s' : Math.round((local?.progress||0)*100)+'%'}</b><span>${local?.finishedAt?'FINISH TIME':'PASSAGE COMPLETED'}</span></div>`;
  $('results-rows').innerHTML = players.map((p,i) => `<div class="results-row ${p.id===selfId?'self':''}"><span class="result-racer"><span class="rank">${p.finishedAt != null ? i+1 : '–'}</span>${avatar(p)}<b>${escape(p.name)}${p.id===selfId?' (you)':''}${aiBadge(p)}</b></span><span>${p.wpm}</span><span>${p.accuracy}%</span><span>${p.finishedAt != null ? `${((p.finishedAt-room.startsAt)/1000).toFixed(1)}s` : `${view.fieldRacing && !p.dnf ? 'Racing' : 'DNF'} · ${Math.round(p.progress*100)}%`}</span></div>`).join('');
  $('rematch').disabled = replaying || !view.replay;
  $('rematch').innerHTML = `<i data-lucide="rotate-ccw"></i>${replaying ? 'Joining…' : 'Play again'}<i data-lucide="arrow-right"></i>`;
  refreshIcons();
}
function receiveRoom(snapshot) {
  if (!snapshot) return;
  const previous = lastStatus;
  room = snapshot; offset = snapshot.serverTime - Date.now();
  if ($('accessible-passage').textContent !== snapshot.passage) $('accessible-passage').textContent = snapshot.passage || '';
  if (!selfId) return;
  const local = me();
  if (!local) { clearSession(); showScreen('home'); previewRider(); toast('Your room session ended. Join a new race.'); return; }
  prediction.reset(roundKey());
  prediction.receive(local);
  world?.setPlayers(room.players,selfId);
  world?.setProgress(visualPlayers(),selfId);
  world?.setPhase(room.status);
  world?.setFocus?.(room.status === 'waiting' ? 'lobby' : 'race');
  if (local.finishedAt != null && !finishSound) { finishSound = true; audio.play('finish'); }
  if (room.status === 'waiting') {
    showScreen('lobby'); lobbyRender();
  } else if (room.status === 'countdown' || room.status === 'racing') {
    const resultView = raceResultView(room, selfId);
    showScreen(resultView.visible ? 'results' : 'race');
    $('race-kind').textContent = room.kind === 'practice' ? 'SOLO PRACTICE' : 'LIVE DERBY';
    $('race-room-label').textContent = `${room.kind.toUpperCase()} / ${room.code || room.id.slice(0,6).toUpperCase()}`;
    $('countdown').classList.toggle('hidden', room.status !== 'countdown');
    if (room.status === 'countdown' && previous !== 'countdown') { seq = 0; finishSound = false; lastCountdown = null; }
    if (resultView.visible) renderResults();
    else { renderStandings(); renderTyping(); }
    if (room.status === 'racing' && previous !== 'racing' && !resultView.visible) { audio.play('go'); focusTyping(); }
  } else if (room.status === 'finished') {
    showScreen('results'); renderResults();
  }
  lastStatus = room.status;
  updateTimer();
}
function clearSession() {
  pendingResume = false;
  room=null; selfId=null; token=null; lastStatus=null; seq=0; finishSound=false;
  session.set('token',null); session.set('room',null);
  prediction.reset('garage');
  typingInput.sync('');
  audio.setScene({phase:'home',progress:0,finished:false});
}
async function join(kind, code, resume = false) {
  if (joining) { if (resume) pendingResume = true; return false; }
  if (resume) pendingResume = false;
  let saved = null;
  if (resume) { try { saved = JSON.parse(session.get('room')); } catch {} }
  const name = (saved?.name || $('player-name').value).trim();
  const joinColor = saved?.color || color;
  const joinCharacter = saved?.character || character;
  if (!name) { toast('Give your rider a name first.',true); $('player-name').focus(); return false; }
  joining = true;
  for(const id of ['matchmake','create-room','practice']) $(id).disabled=true;
  try {
    audio.unlock();
    $('graphics-error').classList.add('hidden');
    $('loading').classList.remove('hidden');
    // Reconnect the session promptly; fresh rooms wait until the horse is ready.
    const preparation = ensureWorld().then(value => ({ value }), error => ({ error }));
    if (!resume) {
      const prepared = await preparation;
      if (prepared.error) throw prepared.error;
    }
    await waitForConnection();
    if (appDisposed) return false;
    const response = await request('room:join',{kind,name,color:joinColor,character:joinCharacter,code:code?.trim().toUpperCase(),token:resume?token:undefined});
    selfId=response.playerId; token=response.token; seq=response.lastSeq||0;
    session.set('token',token); session.set('room',JSON.stringify({kind,code:response.room.code,name,color:joinColor,character:joinCharacter}));
    receiveRoom(response.room);
    if (resume) {
      const prepared = await preparation;
      if (prepared.error) throw prepared.error;
      // Snapshots can change while the scene prepares after a reconnect.
      if (!room || room.id !== response.room.id || selfId !== response.playerId) return false;
      world.setPlayers(visualPlayers(),selfId); world.setPhase(room.status);
      world.setFocus?.(room.status === 'waiting' ? 'lobby' : 'race');
    }
    return true;
  } catch(error) {
    toast(error.message,true);
    if (resume) {clearSession(); showScreen('home'); previewRider();}
    return false;
  } finally {
    joining=false; $('loading').classList.add('hidden');
    for(const id of ['matchmake','create-room','practice']) $(id).disabled=false;
    if (pendingResume && token && socket.connected && !appDisposed) {
      pendingResume = false;
      queueMicrotask(() => {
        try { const saved = JSON.parse(session.get('room')); if (saved && token) void join(saved.kind, saved.code, true); }
        catch { clearSession(); }
      });
    } else if (resume) focusTyping();
  }
}
async function leave() {
  try {if(socket.connected) await request('room:leave');} catch(error) {toast(error.message,true); return false;}
  clearSession(); showScreen('home'); previewRider();
  return true;
}
async function playAgain() {
  if (replaying || !room) return;
  const action = raceResultView(room, selfId).replay;
  if (!action) return;
  replaying = true; renderResults();
  try {
    if (action === 'matchmake') {
      const name = me().name;
      if (!await leave()) return;
      $('player-name').value = name;
      if (await join('public')) {
        const response = await request('player:ready', { ready:true });
        if (response.room) receiveRoom(response.room);
      }
    } else {
      const response = await request('race:rematch');
      if (response.room) receiveRoom(response.room);
    }
  } catch(error) { toast(error.message,true); }
  finally { replaying = false; if (room && screen === 'results') renderResults(); }
}
function canType() {
  return screen === 'race' && room?.status === 'racing' && me()?.finishedAt == null && $('loading').classList.contains('hidden') && world?.canvas.dataset.assetState === 'ready' && !document.querySelector('dialog[open]') && socket.connected;
}
function focusTyping(event) {
  // Mobile browsers open their keyboard only inside a direct user gesture.
  // Keep the tap target visible when countdown/reconnect arrives asynchronously.
  if (touchKeyboard.matches && event?.type !== 'click' && event?.type !== 'keydown') return;
  if(canType()) { $('race-input').focus({preventScroll:true}); renderTyping(); syncViewport(); }
}
function syncViewport() {
  const viewport = window.visualViewport;
  const width = window.innerWidth, height = viewport?.height || window.innerHeight;
  const layoutHeight = Math.max(window.innerHeight, document.documentElement.clientHeight, height);
  viewportHeight = Math.abs(width - viewportWidth) > 100 ? layoutHeight : Math.max(viewportHeight, layoutHeight);
  viewportWidth = width;
  document.documentElement.style.setProperty('--app-height', `${height}px`);
  document.documentElement.style.setProperty('--app-offset-top', `${viewport?.offsetTop || 0}px`);
  document.body.dataset.keyboard = touchKeyboard.matches && screen === 'race' && document.activeElement === $('race-input') && viewportHeight - height >= 150 ? 'open' : 'closed';
}
function updateFocusHint() {
  $('focus-race').innerHTML = `<i data-lucide="keyboard"></i> ${touchKeyboard.matches ? 'Tap to type' : 'Click or start typing'} <span>${touchKeyboard.matches ? 'Open your keyboard' : 'Use your keyboard'}</span>`;
  refreshIcons();
}
function updateTimer() {
  if(room && screen==='lobby' && room.kind==='public' && room.botFillAt) {
    $('lobby-note').textContent=`Looking for players. AI riders join in ${Math.max(0,Math.ceil((room.botFillAt-now())/1000))}s.`;
  }
  if(!room || screen!=='race') return;
  const countdown=room.status==='countdown', milliseconds=Math.max(0,(countdown?room.startsAt:room.endsAt)-now());
  const seconds=Math.ceil(milliseconds/1000);
  $('timer-label').textContent=countdown?'STARTING IN':'TIME LEFT';
  $('timer-text').textContent=countdown ? `${seconds}` : `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  $('timer-text').style.color=!countdown&&seconds<=15?'#b1604c':'';
  if(countdown) {
    $('countdown').querySelector('b').textContent=seconds>0?seconds:'GO';
    if(lastCountdown!==seconds && seconds>0) {audio.play('tick');lastCountdown=seconds;}
  }
}
function setSound(enabled) {
  audio.setEnabled(enabled);
  if (enabled) audio.unlock();
  renderSoundControls();
}

socket.on('connect',async()=> {
  $('connection-dot').classList.remove('offline'); $('connection-text').textContent='Club online';
  syncAudioScene();
  const previous=session.get('room');
  if(token && previous) {try {const data=JSON.parse(previous); await join(data.kind,data.code,true);} catch {clearSession();}}
});
socket.on('disconnect',(reason)=> {
  $('connection-dot').classList.add('offline'); $('connection-text').textContent='Reconnecting'; $('ping').textContent='';
  if(room) {toast('Connection lost. Rejoining your room…',true);$('race-input').blur();}
  prediction.reset('disconnected');
  audio.setScene({phase:'disconnected',progress:0,finished:false});
  if(reason === 'io server disconnect') socket.connect();
});
socket.on('connect_error',()=> {$('connection-dot').classList.add('offline');$('connection-text').textContent='Club offline';});
socket.on('room:state',receiveRoom);
socket.on('room:error',data=>toast(data?.error||'The room is unavailable.',true));
socket.on('room:closed',()=> {clearSession();showScreen('home');previewRider();toast('This room has closed. Start a new race.');});
socket.on('session:replaced',()=> {clearSession();showScreen('home');previewRider();toast('This rider connected in another tab.',true);});

$('matchmake').addEventListener('click',()=>join('public'));
$('create-room').addEventListener('click',()=>join('private'));
$('practice').addEventListener('click',()=>join('practice'));
$('join-room').addEventListener('click',()=>{$('join-dialog').showModal();setTimeout(()=>$('join-code').focus(),0);});
$('join-form').addEventListener('submit',async event=>{event.preventDefault(); if(await join('private',$('join-code').value)) $('join-dialog').close();});
$('join-code').addEventListener('input',()=>{$('join-code').value=$('join-code').value.toUpperCase().replace(/[^A-Z0-9]/g,'');});
$('player-name').addEventListener('input',previewRider);
$('color-picker').addEventListener('click',event=>{const button=event.target.closest('[data-color]');if(button){color=button.dataset.color;storage.set('color',color);renderColors();preparePreview();}});
$('character-picker').addEventListener('click',event=>{const button=event.target.closest('[data-character]');if(button){character=button.dataset.character;storage.set('character',character);renderCharacters();preparePreview();}});
$('copy-code').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(room.code);toast('Room code copied. Share it with your friends.');}catch{toast(`Your room code: ${room.code}`);}});
$('ready-button').addEventListener('click',async()=>{try{audio.unlock();const response=await request('player:ready',{ready:!me()?.ready});if(response.room)receiveRoom(response.room);audio.play('ready');}catch(error){toast(error.message,true);}});
$('fill-bots').addEventListener('change',async()=>{try{const response=await request('room:bots',{enabled:$('fill-bots').checked});if(response.room)receiveRoom(response.room);}catch(error){$('fill-bots').checked=Boolean(room?.botsEnabled);toast(error.message,true);}});
$('start-button').addEventListener('click',async()=>{try{const response=await request('race:start');if(response.room)receiveRoom(response.room);}catch(error){toast(error.message,true);}});
$('rematch').addEventListener('click', playAgain);
for(const id of ['leave-lobby','leave-race','back-home'])$(id).addEventListener('click',leave);
$('brand').addEventListener('click',()=>{if(!room){showScreen('home');previewRider();}});
$('how-button').addEventListener('click',()=>$('how-dialog').showModal());
$('settings-button').addEventListener('click',()=>$('settings-dialog').showModal());
$('race-settings-button').addEventListener('click',()=>$('settings-dialog').showModal());
for(const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
  dialog.querySelector('.dialog-done')?.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',focusTyping);
  dialog.addEventListener('click',event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();}});
}
$('quality').addEventListener('change',()=>{storage.set('quality',$('quality').value);world?.setQuality($('quality').value);});
$('sound-toggle').addEventListener('change',()=>setSound($('sound-toggle').checked));
$('sound-button').addEventListener('click',()=>setSound(!audio.enabled));
$('race-sound-button').addEventListener('click',()=>setSound(!audio.enabled));
$('sound-volume').addEventListener('input',()=> {
  audio.setVolume(Number($('sound-volume').value)/100);
  storage.set('sound-volume',audio.volume);
  $('sound-volume-value').textContent = `${Math.round(audio.volume*100)}%`;
  if (audio.enabled) audio.unlock();
  updateAudioStatus();
});
$('test-sound').addEventListener('click',async()=> {
  if (!audio.enabled) setSound(true);
  await audio.unlock(); audio.play('ready'); updateAudioStatus();
});
document.addEventListener('click',event=> {
  const button = event.target.closest('button');
  if (!button || !audio.enabled || ['sound-button','race-sound-button','test-sound'].includes(button.id)) return;
  audio.unlock(); audio.play('click');
});
$('focus-race').addEventListener('click',focusTyping);
$('typing-panel').addEventListener('click',event=>{if(!event.target.closest('button'))focusTyping(event);});
$('world').addEventListener('click',focusTyping);
$('race-input').addEventListener('focus',()=>{renderTyping();syncViewport();});
$('race-input').addEventListener('blur',()=>setTimeout(()=>{renderTyping();syncViewport();},0));
document.addEventListener('keydown',event=> {
  // Canvas clicks and browser focus changes must not swallow physical keys.
  if(screen!=='race' || document.querySelector('dialog[open]')) return;
  capsLock = Boolean(event.getModifierState?.('CapsLock'));
  $('caps-lock').classList.toggle('hidden', !capsLock || me()?.finishedAt != null);
  const active=document.activeElement;
  if(active && active!==$('race-input') && active.matches('input,textarea,select,[contenteditable="true"]')) return;
  const deleteWord = event.key === 'Backspace' && (event.ctrlKey || event.altKey) && !event.metaKey;
  if(event.metaKey||event.isComposing||event.keyCode === 229||(!deleteWord && (event.ctrlKey||event.altKey))||(event.repeat && event.key !== 'Backspace')) return;
  const key=deleteWord ? 'DeleteWord' : event.key;
  if(key!=='Backspace' && key!=='DeleteWord' && (key.length!==1 || !/^[\x20-\x7e]$/.test(key))) return;
  event.preventDefault();
  typingInput.hardwareKey(key);
  if(document.activeElement!==$('race-input')) $('race-input').focus({preventScroll:true});
  dispatchTypingKey(key,event,'hardware');
});
function dispatchTypingKey(key,event,source) {
  if(!canType()) return false;
  const inputStarted = performance.now();
  $('race-input').dataset.inputSource = source;
  const localSeq=++seq;
  const sentRound = roundKey();
  const before = displayedTyping();
  const projected = prediction.predict(localSeq,key,room.passage,room.startsAt,now());
  if (projected.correct !== before.correct || projected.wordIndex !== before.wordIndex || projected.wordInput !== before.wordInput || projected.errors !== before.errors) audio.play(projected.errors > before.errors ? 'error' : 'key');
  renderTyping();world?.setProgress(visualPlayers(),selfId);
  $('race-input').dataset.inputWorkMs = (performance.now()-inputStarted).toFixed(1);
  $('race-input').dataset.keyQueueMs = Math.max(0,inputStarted-(event?.timeStamp ?? inputStarted)).toFixed(1);
  requestAnimationFrame(()=> { $('race-input').dataset.inputNextFrameMs = (performance.now()-inputStarted).toFixed(1); });
  socket.timeout(5000).emit('typing:key',{key,seq:localSeq},(error,response)=> {
    $('race-input').dataset.serverAckMs = (performance.now()-inputStarted).toFixed(1);
    if(sentRound !== roundKey())return;
    if(error) {prediction.reject(localSeq);renderTyping();toast('A keystroke could not reach the server. Check your connection.',true);return;}
    if(response?.ok && response.player && room) {
      const index=room.players.findIndex(p=>p.id===selfId);
      prediction.receive(response.player);
      if(index!==-1 && response.player.lastSeq >= (room.players[index].lastSeq || 0)) room.players[index]={...room.players[index],...response.player};
      renderTyping();world?.setProgress(visualPlayers(),selfId);
    } else if(!response?.ok) {prediction.reject(localSeq);renderTyping();world?.setProgress(visualPlayers(),selfId);toast(response?.error||'Keystroke rejected by the server.',true);}
  });
  return true;
}
document.addEventListener('keyup',event=> {
  typingInput.hardwareKeyUp();
  if(screen!=='race') return;
  capsLock = Boolean(event.getModifierState?.('CapsLock'));
  $('caps-lock').classList.toggle('hidden', !capsLock || me()?.finishedAt != null);
});
document.addEventListener('keydown',event=> {
  if(event.key!=='Enter' || screen!=='race' || document.querySelector('dialog[open]')) return;
  if(event.target.closest('button,a,select,textarea,input:not(#race-input),[contenteditable="true"]')) return;
  event.preventDefault();focusTyping(event);
});
setInterval(updateTimer,100);
setInterval(()=>{if(socket.connected){const start=performance.now();socket.timeout(3000).emit('server:ping',{},(error)=>{if(!error)$('ping').textContent=`${Math.round(performance.now()-start)} MS`;});}},5000);
renderColors();renderCharacters();renderSoundControls();syncAudioScene();updateFocusHint();syncViewport();refreshIcons();
setInterval(updateAudioStatus,1000);
window.addEventListener('resize',()=>{syncViewport();world?.resize();});
window.visualViewport?.addEventListener('resize',syncViewport);
window.visualViewport?.addEventListener('scroll',syncViewport);
touchKeyboard.addEventListener('change',()=>{updateFocusHint();syncViewport();});
new ResizeObserver(()=> {
  typingLayoutDirty = true;
  if (screen !== 'race' || caretFrame !== null) return;
  caretFrame = requestAnimationFrame(()=> { caretFrame = null; renderTyping(); });
}).observe($('passage-window'));
window.addEventListener('pagehide',()=> { appDisposed = true; clearTimeout(typingNoticeTimer); typingInput.dispose(); world?.dispose(); audio.dispose(); });
