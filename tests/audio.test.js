import test from 'node:test';
import assert from 'node:assert/strict';
import { GameAudio, AUDIO_MANIFEST } from '../client/audio.js';

const flush = () => new Promise(resolve => setImmediate(resolve));

function harness(options = {}) {
  let time = 0, contexts = 0, timerIndex = 0;
  const calls = [], sources = [], gains = [], timers = new Map(), listeners = new Map();
  const parameter = () => ({ value: 0, setValueAtTime(value) { this.value = value; }, setTargetAtTime(value) { this.value = value; } });
  const document = {
    hidden: false,
    addEventListener(event, handler) { listeners.set(event, handler); },
    removeEventListener(event, handler) { if (listeners.get(event) === handler) listeners.delete(event); },
  };
  const context = {
    state: 'suspended', destination: {}, get currentTime() { return time / 1000; },
    resume() { this.state = 'running'; return Promise.resolve(); },
    suspend() { this.state = 'suspended'; return Promise.resolve(); },
    close() { this.state = 'closed'; return Promise.resolve(); },
    decodeAudioData() { return Promise.resolve({ duration: .1 }); },
    createGain() { const gain = { gain: parameter(), connect() {}, disconnect() {} }; gains.push(gain); return gain; },
    createBufferSource() {
      const source = {
        playbackRate: parameter(), started: false, stopped: false, loop: false,
        connect() {}, disconnect() {}, start() { this.started = true; },
        stop(at) { this.stopped = true; this.stopAt = at; if (!at || at <= context.currentTime) this.onended?.(); },
        finish() { this.onended?.(); },
      };
      sources.push(source); return source;
    },
  };
  const environment = {
    document, now: () => time, createContext: () => { contexts++; return context; },
    fetch: async url => { calls.push(url); return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) }; },
    setInterval(callback) { const id = ++timerIndex; timers.set(id, callback); return id; },
    clearInterval(id) { timers.delete(id); },
    ...options.environment,
  };
  const audio = new GameAudio(options.enabled ?? true, { ...options, environment });
  return {
    audio, calls, sources, gains, context, document, listeners, timers,
    contexts: () => contexts,
    advance(ms) { time += ms; for (const timer of [...timers.values()]) timer(); },
    async hide(hidden) { document.hidden = hidden; listeners.get('visibilitychange')?.(); await flush(); },
    async load() { await audio.unlock(); await flush(); await flush(); },
  };
}

test('downloaded audio is gesture-unlocked, decoded once, and played from local buffers', async () => {
  const h = harness();
  assert.equal(h.contexts(), 0);
  assert.equal(h.audio.play('key'), false);
  assert.deepEqual(h.calls, []);
  h.audio.setEnabled(true); // Initialization with an existing preference is not a gesture.
  assert.equal(h.contexts(), 0);
  await h.load();
  assert.equal(h.contexts(), 1);
  assert.equal(h.audio.getState().loaded, 11);
  assert.equal(h.calls.length, 11);
  assert.ok(h.calls.every(url => url.startsWith('/assets/audio/')));
  await h.audio.unlock();
  assert.equal(h.calls.length, 11);
  assert.equal(h.audio.play('key'), true);
  assert.equal(h.audio.getState().playCounts.key, 1);
  assert.ok(h.sources.filter(source => !source.loop).every(source => source.buffer));
  h.audio.dispose();
});

test('at most four downloads/decode operations run concurrently', async () => {
  const releases = [], requested = [];
  const h = harness({ environment: { fetch: url => {
    requested.push(url);
    return new Promise(resolve => releases.push(() => resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })));
  } } });
  await h.audio.unlock();
  assert.equal(requested.length, 4);
  releases.shift()(); await flush();
  assert.equal(requested.length, 5);
  while (releases.length) { for (const release of releases.splice(0)) release(); await flush(); }
  assert.equal(h.audio.getState().loaded, 11);
  h.audio.dispose();
});

test('movement audio follows positive local progress and stops while idle, correcting, or finished', async () => {
  const h = harness(); await h.load();
  assert.equal(h.audio.getState().ambience, true);
  h.audio.setScene({ phase: 'countdown', progress: 0 });
  h.advance(200); h.audio.setScene({ phase: 'countdown', progress: .01 });
  assert.equal(h.audio.getState().gallop, false);
  h.audio.setScene({ phase: 'racing', progress: 0 });
  h.advance(100); h.audio.setScene({ phase: 'racing', progress: .004 });
  assert.equal(h.audio.getState().gallop, true);
  const firstLoop = h.sources.find(source => source.loop && source !== h.sources[0]);
  h.advance(100); h.audio.setScene({ phase: 'racing', progress: .008 });
  assert.equal(h.audio.getState().playCounts.gallop, 1); // One continuous recording, no overlapping retriggers.
  assert.ok(firstLoop.playbackRate.value >= .78 && firstLoop.playbackRate.value <= 1.35);
  h.advance(450);
  assert.equal(h.audio.getState().gallop, false);
  h.audio.setScene({ phase: 'racing', progress: .006 });
  assert.equal(h.audio.getState().gallop, false);
  h.advance(100); h.audio.setScene({ phase: 'racing', progress: .01 });
  assert.equal(h.audio.getState().gallop, true);
  h.audio.setScene({ phase: 'racing', progress: 1, finished: true });
  assert.equal(h.audio.getState().gallop, false);
  h.audio.setScene({ phase: 'home', progress: 0 });
  assert.equal(h.timers.size, 0);
  h.audio.dispose();
});

test('mute and hidden tabs stop every source, and foreground resumes ambience without fabricated movement', async () => {
  const h = harness(); await h.load();
  h.audio.setScene({ phase: 'racing', progress: 0 });
  h.advance(100); h.audio.setScene({ phase: 'racing', progress: .003 });
  h.audio.play('ready');
  await h.hide(true);
  assert.equal(h.context.state, 'suspended');
  assert.equal(h.audio.getState().activeVoices, 0);
  assert.equal(h.audio.getState().ambience, false);
  assert.equal(h.audio.getState().gallop, false);
  assert.equal(h.timers.size, 0);
  assert.ok(h.sources.every(source => source.stopped));
  await h.hide(false);
  assert.equal(h.audio.getState().ambience, true);
  assert.equal(h.audio.getState().gallop, false);
  h.audio.setEnabled(false);
  assert.equal(h.context.state, 'suspended');
  assert.equal(h.audio.play('finish'), false);
  assert.equal(h.audio.getState().ambience, false);
  assert.equal(h.timers.size, 0);
  h.audio.dispose();
  assert.equal(h.context.state, 'closed');
  assert.equal(h.listeners.size, 0);
});

test('volume zero clears sounds immediately and every channel routes through the master gain', async () => {
  const h = harness({ volume: .4 }); await h.load();
  assert.equal(h.gains[0].gain.value, .4);
  h.audio.play('ready');
  h.audio.setVolume(0);
  assert.equal(h.gains[0].gain.value, 0);
  assert.equal(h.audio.getState().ambience, false);
  assert.equal(h.audio.getState().activeVoices, 0);
  assert.equal(h.audio.play('key'), false);
  h.audio.setVolume(.8);
  assert.equal(h.gains[0].gain.value, .8);
  assert.equal(h.audio.getState().ambience, true);
  h.audio.setVolume(NaN);
  assert.equal(h.audio.volume, .8);
  h.audio.setVolume(2);
  assert.equal(h.audio.volume, 1);
  h.audio.dispose();
});

test('disconnected or unknown scenes stop existing loops, effects, and movement timers', async () => {
  const h = harness(); await h.load();
  h.audio.setScene({ phase: 'racing', progress: 0 });
  h.advance(100); h.audio.setScene({ phase: 'racing', progress: .003 });
  h.audio.play('ready');
  assert.equal(h.audio.getState().gallop, true);
  h.audio.setScene({ phase: 'disconnected' });
  assert.equal(h.audio.getState().ambience, false);
  assert.equal(h.audio.getState().gallop, false);
  assert.equal(h.audio.getState().activeVoices, 0);
  assert.equal(h.timers.size, 0);
  assert.ok(h.sources.every(source => source.stopped));
  h.audio.setScene({ phase: 'home', progress: 0 });
  assert.equal(h.audio.getState().ambience, true);
  h.audio.setScene({ phase: 'unrecognized' });
  assert.equal(h.audio.getState().ambience, false);
  assert.equal(h.timers.size, 0);
  h.audio.dispose();
});

test('fast input has a bounded voice count and does not accumulate deferred key sounds', async () => {
  const h = harness(); await h.load();
  for (let index = 0; index < 30; index++) { h.audio.play('key'); h.advance(40); }
  assert.equal(h.audio.getState().activeVoices, 4);
  assert.equal(h.audio.getState().playCounts.key, 4);
  h.sources.find(source => !source.loop).finish();
  assert.equal(h.audio.play('key'), true);
  assert.equal(h.audio.getState().activeVoices, 4);
  const errorsBefore = h.audio.getState().playCounts.error || 0;
  h.audio.play('error'); h.advance(20); h.audio.play('error');
  assert.equal(h.audio.getState().playCounts.error - errorsBefore, 1);
  h.audio.dispose();
});

test('failed audio downloads are reported without rejected promises or blocked gameplay', async () => {
  const h = harness({ environment: { fetch: async () => { throw new Error('offline'); } } });
  await h.load();
  assert.equal(h.audio.getState().loaded, 0);
  assert.equal(h.audio.getState().failed.length, 11);
  h.audio.play('go'); await flush();
  h.audio.setScene({ phase: 'racing', progress: .1 });
  h.advance(100); h.audio.setScene({ phase: 'racing', progress: .105 });
  assert.equal(h.audio.getState().activeVoices, 0);
  assert.equal(h.audio.getState().gallop, false);
  h.audio.dispose();
});

test('late key sounds and cues invalidated by mute are discarded after decoding', async () => {
  const releases = [];
  const manifest = { key: AUDIO_MANIFEST.key, ready: AUDIO_MANIFEST.ready };
  const h = harness({ manifest, environment: { fetch: () => new Promise(resolve => releases.push(() => resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }))) } });
  await h.audio.unlock();
  h.audio.play('key'); h.audio.play('ready');
  h.advance(500);
  for (const release of releases.splice(0)) release(); await flush();
  assert.equal(h.audio.getState().playCounts.key, undefined);
  assert.equal(h.audio.getState().playCounts.ready, 1);
  h.audio.dispose();

  const muted = harness({ manifest, environment: { fetch: () => new Promise(resolve => releases.push(() => resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }))) } });
  await muted.audio.unlock(); muted.audio.play('ready'); muted.audio.setEnabled(false);
  for (const release of releases.splice(0)) release(); await flush();
  assert.equal(muted.audio.getState().playCounts.ready, undefined);
  muted.audio.dispose();
});
