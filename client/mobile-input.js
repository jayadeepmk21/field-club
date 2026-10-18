const ASCII_KEY = /^[\x20-\x7e]$/;
const isAsciiKey = value => typeof value === 'string' && value.length === 1 && ASCII_KEY.test(value);
const INSERT_TYPES = new Set(['insertText', 'insertCompositionText', 'insertFromComposition']);
const DELETE_TYPES = new Set(['deleteContentBackward', 'deleteWordBackward']);

/** Bridges native keyboards to the same individual-key authority used on desktop. */
export class NativeTypingInput {
  constructor(input, { isActive, sendKey, onBlocked = () => {}, now = () => performance.now() }) {
    this.input = input;
    this.isActive = isActive;
    this.sendKey = sendKey;
    this.onBlocked = onBlocked;
    this.now = now;
    this.composing = false;
    this.handling = false;
    this.value = input.value || '';
    this.canonical = this.value;
    this.pending = null;
    this.hardware = null;
    this.listeners = {
      beforeinput: event => this.beforeInput(event),
      input: event => this.onInput(event),
      compositionstart: () => { this.composing = true; this.pending = null; this.hardware = null; },
      compositionend: event => this.endComposition(event),
      blur: () => { this.composing = false; this.hardware = null; this.restore(); },
      paste: event => this.blockTransfer(event),
      drop: event => this.blockTransfer(event),
    };
    for (const [name, listener] of Object.entries(this.listeners)) input.addEventListener(name, listener);
  }

  sync(value) {
    this.canonical = value || '';
    // Replacing .value during a legitimate Android composing word cancels its IME.
    if (!this.composing && !this.handling) this.restore();
  }

  restore() {
    this.value = this.canonical;
    if (this.input.value !== this.value) this.input.value = this.value;
    if (this.input.selectionStart !== this.value.length || this.input.selectionEnd !== this.value.length) {
      this.input.setSelectionRange(this.value.length, this.value.length);
    }
  }

  hardwareKey(key) { this.hardware = { key, at: this.now() }; }
  hardwareKeyUp() { this.hardware = null; }

  blockNextNativeEdit() {
    const pending = this.pending = { blocked: true };
    // A canceled beforeinput normally has no following input. Do not let that
    // marker swallow a later keyboard's input-only event in a different task.
    queueMicrotask(() => { if (this.pending === pending) this.pending = null; });
  }

  matchesHardware(type, data) {
    if (!this.hardware || this.now() - this.hardware.at > 250) return false;
    return this.hardware.key === 'Backspace' ? type === 'deleteContentBackward'
      : this.hardware.key === 'DeleteWord' ? type === 'deleteWordBackward'
      : type === 'insertText' && data === this.hardware.key;
  }

  blockTransfer(event) {
    event.preventDefault();
    this.blockNextNativeEdit();
    this.onBlocked();
  }

  beforeInput(event) {
    const type = event.inputType || '';
    this.pending = null;
    if (!this.isActive()) {
      event.preventDefault();
      this.blockNextNativeEdit();
      return;
    }
    if (this.matchesHardware(type, event.data)) {
      event.preventDefault();
      this.blockNextNativeEdit();
      this.hardware = null;
      return;
    }
    const atEnd = this.input.selectionStart === this.input.value.length && this.input.selectionEnd === this.input.value.length;
    if ((!INSERT_TYPES.has(type) && !DELETE_TYPES.has(type)) || !atEnd) {
      event.preventDefault();
      this.blockNextNativeEdit();
      this.onBlocked();
      return;
    }
    if (DELETE_TYPES.has(type) && !this.input.value.length) {
      // An empty text input has no DOM deletion to diff, but race Backspace can
      // still reopen the preceding incorrect word through the shared rules.
      event.preventDefault();
      this.blockNextNativeEdit();
      this.emit(type === 'deleteWordBackward' ? 'DeleteWord' : 'Backspace', event, 'virtual');
      this.restore();
      return;
    }
    // Composition edits are often non-cancelable. Diff their real DOM value in
    // input rather than assuming event.data contains just the newest letter.
    if (this.composing || event.isComposing || type === 'insertCompositionText' || type === 'insertFromComposition') return;
    const key = type === 'deleteContentBackward' ? 'Backspace'
      : type === 'deleteWordBackward' ? 'DeleteWord'
      : isAsciiKey(event.data) ? event.data : null;
    if (key && event.cancelable) {
      event.preventDefault();
      this.blockNextNativeEdit();
      this.emit(key, event, 'virtual');
    } else if (type === 'insertText' && event.data != null && !isAsciiKey(event.data)) {
      event.preventDefault();
      this.blockNextNativeEdit();
      this.onBlocked();
    }
  }

  emit(key, event, source) {
    this.handling = true;
    try { return this.sendKey(key, event, source); }
    finally {
      this.handling = false;
      if (!this.composing) this.restore();
    }
  }

  onInput(event) {
    const type = event.inputType || '';
    if (this.pending?.blocked || !this.isActive() || this.matchesHardware(type, event.data)) {
      this.pending = null;
      this.hardware = null;
      this.restore();
      return;
    }
    this.pending = null;
    if (!INSERT_TYPES.has(type) && !DELETE_TYPES.has(type)) {
      this.restore(); this.onBlocked(); return;
    }
    const next = this.input.value;
    if (next === this.value) return; // Some keyboards repeat their final composition unchanged.
    let key = null;
    if (INSERT_TYPES.has(type) && next.startsWith(this.value) && next.length === this.value.length + 1 && ASCII_KEY.test(next.at(-1))) key = next.at(-1);
    else if ((DELETE_TYPES.has(type) || type === 'insertCompositionText') && this.value.startsWith(next) && next.length === this.value.length - 1) key = 'Backspace';
    else if (type === 'deleteWordBackward' && !next && this.value) key = 'DeleteWord';
    if (!key) {
      // Paste, suggestions, dictation and bulk replacements never become a burst
      // of synthetic racing keys, even when a browser cannot cancel beforeinput.
      this.restore(); this.onBlocked(); return;
    }
    this.value = next;
    const accepted = this.emit(key, event, this.composing || event.isComposing ? 'composition' : 'virtual');
    if (accepted === false) this.restore();
  }

  endComposition(event) {
    // The last DOM update can precede compositionend without a separate input.
    if (this.input.value !== this.value) this.onInput({ inputType: 'insertCompositionText', isComposing: true, timeStamp: event.timeStamp });
    this.composing = false;
    this.pending = null;
    this.restore();
  }

  dispose() {
    for (const [name, listener] of Object.entries(this.listeners)) this.input.removeEventListener(name, listener);
  }
}
