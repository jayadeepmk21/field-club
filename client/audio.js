const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Downloaded CC0 recordings are served locally; no audio request leaves the game.
export const AUDIO_MANIFEST = Object.freeze({
  key: { urls: ['type-1.ogg', 'type-2.ogg', 'type-3.ogg'], gain: .15, limit: 4, gap: 30, ttl: 140 },
  error: { urls: ['error.ogg'], gain: .13, limit: 2, gap: 90, ttl: 180 },
  click: { urls: ['click.ogg'], gain: .18, limit: 2, gap: 50, ttl: 500 },
  ready: { urls: ['ready.ogg'], gain: .24, limit: 2, gap: 120, ttl: 1000 },
  tick: { urls: ['countdown.ogg'], gain: .26, limit: 2, gap: 200, ttl: 500 },
  go: { urls: ['start.ogg'], gain: .32, limit: 1, gap: 600, ttl: 1200 },
  finish: { urls: ['finish.ogg'], gain: .34, limit: 1, gap: 1000, ttl: 1200 },
  gallop: { urls: ['horse-gallop.mp3'], gain: .19 },
  ambient: { urls: ['countryside-birds.mp3'], gain: .17 },
});

export class GameAudio {
  constructor(enabled = false, options = {}) {
    this.enabled = Boolean(enabled);
    this.volume = clamp(Number.isFinite(options.volume) ? options.volume : .65, 0, 1);
    this.ctx = null;
    this.master = null;
    this.manifest = options.manifest || AUDIO_MANIFEST;
    this.onState = options.onState;
    // Injected browser boundaries let lifecycle tests exercise the real engine.
    const environment = options.environment || {};
    this.document = environment.document ?? globalThis.document;
    this.fetch = environment.fetch || globalThis.fetch?.bind(globalThis);
    this.now = environment.now || (() => globalThis.performance?.now() ?? Date.now());
    this.makeContext = environment.createContext || (() => {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      return Context ? new Context({ latencyHint: 'interactive' }) : null;
    });
    this.setInterval = environment.setInterval || globalThis.setInterval.bind(globalThis);
    this.clearInterval = environment.clearInterval || globalThis.clearInterval.bind(globalThis);
    this.hidden = Boolean(this.document?.hidden);
    this.disposed = false;
    this.buffers = new Map();
    this.loads = new Map();
    this.failed = new Set();
    this.queue = [];
    this.downloading = 0;
    this.voices = new Set();
    this.loops = new Map();
    this.fadingLoops = new Set();
    this.requestTimes = new Map();
    this.variants = new Map();
    this.playCounts = {};
    this.pending = new Set();
    this.generation = 0;
    this.scene = { phase: 'home', progress: 0, finished: false };
    this.speed = 0;
    this.lastMove = -Infinity;
    this.timer = null;
    this.abort = new AbortController();
    this.visibilityListener = () => this._visibilityChanged();
    this.document?.addEventListener('visibilitychange', this.visibilityListener);
  }

  getState() {
    return {
      enabled: this.enabled, volume: this.volume, contextState: this.ctx?.state || 'locked',
      loaded: this.buffers.size, loadedNames: [...this.buffers.keys()].map(url => url.split('/').pop()),
      failed: [...this.failed], activeVoices: this.voices.size, playCounts: { ...this.playCounts },
      ambience: this.loops.has('ambient'), gallop: this.loops.has('gallop'),
      phase: this.scene.phase, hidden: this.hidden,
    };
  }

  _publish() {
    try { this.onState?.(this.getState()); } catch { /* Diagnostics must never affect play. */ }
  }

  setEnabled(enabled) {
    const changed = this.enabled !== Boolean(enabled);
    this.enabled = Boolean(enabled);
    if (!this.enabled) {
      this.generation++;
      this.pending.clear();
      this._stopAll();
      try { this.ctx?.suspend()?.catch?.(() => {}); } catch { /* Optional browser audio. */ }
    } else if (changed) this.unlock();
    this._publish();
  }

  setVolume(volume) {
    const number = Number(volume);
    if (!Number.isFinite(number) || this.disposed) return;
    this.volume = clamp(number, 0, 1);
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, .025);
    if (!this.volume) { this.generation++; this.pending.clear(); this._stopAll(); }
    else this._reconcile();
    this._publish();
  }

  // Called by a pointer/key gesture. Loading is deliberately not awaited here.
  async unlock() {
    if (!this.enabled || this.disposed) return false;
    try {
      if (!this.ctx) {
        this.ctx = this.makeContext();
        if (!this.ctx) { this._publish(); return false; }
        this.master = this.ctx.createGain();
        this.master.gain.setValueAtTime(this.volume, this.ctx.currentTime);
        this.master.connect(this.ctx.destination);
      }
      this._preload();
      if (!this.hidden && this.ctx.state !== 'running') await this.ctx.resume();
      if (this.disposed || !this.enabled || this.hidden) return false;
      this._reconcile(); this._publish();
      return this.ctx.state === 'running';
    } catch { this._publish(); return false; }
  }

  _url(file) { return file.startsWith('/') ? file : `/assets/audio/${file}`; }

  _preload() {
    for (const config of Object.values(this.manifest)) for (const file of config.urls) this._load(this._url(file));
  }

  _load(url) {
    if (this.loads.has(url)) return this.loads.get(url);
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    this.loads.set(url, promise);
    this.queue.push({ url, resolve });
    this._pumpDownloads();
    return promise;
  }

  _pumpDownloads() {
    while (!this.disposed && this.ctx && this.downloading < 4 && this.queue.length) {
      const job = this.queue.shift();
      this.downloading++;
      (async () => {
        let buffer = null;
        try {
          const response = await this.fetch(job.url, { cache: 'force-cache', signal: this.abort.signal });
          if (!response.ok) throw new Error(`Audio HTTP ${response.status}`);
          const data = await response.arrayBuffer();
          if (!this.disposed) buffer = await this.ctx.decodeAudioData(data);
          if (!this.disposed && buffer) this.buffers.set(job.url, buffer);
        } catch { if (!this.disposed) this.failed.add(job.url); }
        finally {
          this.downloading--;
          job.resolve(this.disposed ? null : buffer);
          if (!this.disposed) { this._reconcile(); this._publish(); this._pumpDownloads(); }
        }
      })();
    }
  }

  _audible() { return this.enabled && this.volume > 0 && !this.hidden && !this.disposed && this.ctx?.state === 'running'; }

  play(kind) {
    const config = this.manifest[kind];
    if (!config || kind === 'ambient' || kind === 'gallop' || !this._audible()) return false;
    const now = this.now();
    if (now - (this.requestTimes.get(kind) ?? -Infinity) < (config.gap || 0)) return false;
    if ([...this.voices].filter(voice => voice.kind === kind).length >= (config.limit || 2)) return false;
    // Cap unresolved keys too: network/decode stalls must never create a burst later.
    if (this.pending.size >= 16 || kind === 'key' && [...this.pending].filter(item => item.kind === kind).length >= 4) return false;
    this.requestTimes.set(kind, now);
    const variant = this.variants.get(kind) || 0;
    this.variants.set(kind, variant + 1);
    const url = this._url(config.urls[variant % config.urls.length]);
    const buffer = this.buffers.get(url);
    if (buffer) { this._oneShot(kind, config, buffer); return true; }
    const request = { kind, generation: this.generation, time: now };
    this.pending.add(request);
    this._load(url).then(decoded => {
      this.pending.delete(request);
      if (decoded && request.generation === this.generation && this.now() - request.time <= (config.ttl || 500) && this._audible()) this._oneShot(kind, config, decoded);
    });
    return true;
  }

  _oneShot(kind, config, buffer) {
    if (!this._audible()) return;
    if ([...this.voices].filter(voice => voice.kind === kind).length >= (config.limit || 2)) return;
    while (this.voices.size >= 16) this._stopVoice(this.voices.values().next().value);
    try {
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = buffer;
      gain.gain.setValueAtTime(config.gain ?? .2, this.ctx.currentTime);
      source.connect(gain); gain.connect(this.master);
      const voice = { kind, source, gain };
      source.onended = () => this._releaseVoice(voice);
      this.voices.add(voice);
      source.start();
      this.playCounts[kind] = (this.playCounts[kind] || 0) + 1;
    } catch { /* A sound must never interrupt input or a race event. */ }
  }

  _releaseVoice(voice) {
    this.voices.delete(voice);
    try { voice.source.disconnect(); voice.gain.disconnect(); } catch { /* Already released. */ }
  }

  _stopVoice(voice) {
    try { voice.source.stop(); } catch { /* Already ended. */ }
    this._releaseVoice(voice);
  }

  setScene({ phase = this.scene.phase, progress = this.scene.progress, finished = false } = {}) {
    if (this.disposed) return;
    const next = clamp(Number(progress) || 0, 0, 1), now = this.now();
    const reset = phase !== this.scene.phase || next < this.scene.progress || next - this.scene.progress > .08;
    if (reset) { this.speed = 0; this.lastMove = -Infinity; }
    else if (phase === 'racing' && !finished && next > this.scene.progress) {
      // Positive predicted distance drives the horse; WPM and held keys do not.
      const seconds = clamp((now - this.lastMove) / 1000, .06, .35);
      const measured = clamp((next - this.scene.progress) * 650 / seconds, 0, 35);
      this.speed = this.speed * .5 + measured * .5;
      this.lastMove = now;
    }
    this.scene = { phase, progress: next, finished: Boolean(finished) };
    this._reconcile();
  }

  _reconcile() {
    if (!this._audible() || !['home', 'waiting', 'countdown', 'racing', 'finished'].includes(this.scene.phase)) { this._stopAll(); return; }
    this._startLoop('ambient');
    const racing = this.scene.phase === 'racing' && !this.scene.finished;
    const moving = racing && this.now() - this.lastMove <= 400 && this.speed > .2;
    if (moving) {
      const loop = this._startLoop('gallop');
      if (loop) {
        loop.source.playbackRate.setTargetAtTime(clamp(.75 + this.speed / 40, .78, 1.35), this.ctx.currentTime, .12);
        loop.gain.gain.setTargetAtTime((this.manifest.gallop.gain ?? .19) * clamp(this.speed / 7, .25, 1), this.ctx.currentTime, .08);
      }
    } else this._stopLoop('gallop');
    if (racing && !this.timer) this.timer = this.setInterval(() => this._reconcile(), 50);
    if (!racing && this.timer) { this.clearInterval(this.timer); this.timer = null; }
  }

  _startLoop(kind) {
    if (this.loops.has(kind)) return this.loops.get(kind);
    const config = this.manifest[kind];
    const buffer = config && this.buffers.get(this._url(config.urls[0]));
    if (!buffer) return null;
    try {
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      source.buffer = buffer; source.loop = true;
      gain.gain.setValueAtTime(0, this.ctx.currentTime);
      gain.gain.setTargetAtTime(config.gain ?? .15, this.ctx.currentTime, .15);
      source.connect(gain); gain.connect(this.master);
      const loop = { source, gain };
      source.onended = () => { this.fadingLoops.delete(loop); try { source.disconnect(); gain.disconnect(); } catch { /* Closed context. */ } };
      this.loops.set(kind, loop); source.start();
      this.playCounts[kind] = (this.playCounts[kind] || 0) + 1;
      this._publish();
      return loop;
    } catch { return null; }
  }

  _stopLoop(kind, immediate = false) {
    const loop = this.loops.get(kind);
    if (!loop) return;
    this.loops.delete(kind);
    try {
      if (!immediate && this.ctx.state === 'running') {
        this.fadingLoops.add(loop);
        loop.gain.gain.setTargetAtTime(0, this.ctx.currentTime, .025);
        loop.source.stop(this.ctx.currentTime + .12);
      } else loop.source.stop();
    } catch { /* Already stopped. */ }
    this._publish();
  }

  _stopAll() {
    if (this.timer) { this.clearInterval(this.timer); this.timer = null; }
    for (const kind of [...this.loops.keys()]) this._stopLoop(kind, true);
    for (const loop of [...this.fadingLoops]) {
      try { loop.source.stop(); } catch { /* Already stopped. */ }
      this.fadingLoops.delete(loop);
    }
    for (const voice of [...this.voices]) this._stopVoice(voice);
  }

  _visibilityChanged() {
    this.hidden = Boolean(this.document?.hidden);
    this.generation++; this.pending.clear(); this.speed = 0; this.lastMove = -Infinity;
    if (this.hidden) {
      this._stopAll();
      try { this.ctx?.suspend()?.catch?.(() => {}); } catch { /* Optional browser audio. */ }
    } else if (this.ctx && this.enabled) this.unlock();
    this._publish();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true; this.generation++; this.pending.clear();
    this.abort.abort(); this._stopAll();
    this.document?.removeEventListener('visibilitychange', this.visibilityListener);
    for (const job of this.queue) job.resolve(null);
    this.queue = [];
    try { this.ctx?.close()?.catch?.(() => {}); } catch { /* Browser already closing. */ }
    this.buffers.clear(); this.loads.clear(); this._publish();
  }
}
