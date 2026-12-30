/**
 * SAOAudioEngine — Procedural Sword Art Online UI Sound Synthesizer
 * Uses Web Audio API (zero external audio files required).
 * Designed for crystalline, glassy, futuristic anime HUD soundscapes.
 */
class SAOAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.reverbNode = null;
    this.muted = false;
    this.volume = 0.8;
    this.pitchMultiplier = 1.0;
    this.reverbMix = 0.35;
    this.useRealAudio = true;

    // Authentic SAO UI .wav sound map (works on both localhost and file://)
    this.realSoundFiles = {
      menuOpen: "assets/sounds/Popup.SAO.Launcher.wav",
      menuClose: "assets/sounds/Dismiss.SAO.Launcher.wav",
      confirm: "assets/sounds/Feedback.SAO.Click.wav",
      cancel: "assets/sounds/Dismiss.SAO.Message.wav",
      panelSlide: "assets/sounds/Popup.SAO.Panel.wav",
      dialogOpen: "assets/sounds/Popup.SAO.Message.wav",
      equip: "assets/sounds/Notify.SAO.Present.wav",
      alert: "assets/sounds/Notify.SAO.Alert.wav",
      warning: "assets/sounds/Notify.SAO.Warning.wav",
      notify: "assets/sounds/Notify.SAO.Message.wav",
      system: "assets/sounds/Notify.SAO.System.wav",
      welcome: "assets/sounds/Ready.SAO.Welcome.wav",
      linkStart: "assets/sounds/Startup.SAO.NerveGear.wav",
      linkStartVoice: "assets/sounds/LinkStart.SAO.Kirito.wav",
      menuSub: "assets/sounds/Popup.SAO.Menu.wav",
    };

    // Preload audio elements for zero-latency playback
    this._audioCache = {};
    for (const [key, src] of Object.entries(this.realSoundFiles)) {
      const a = new Audio(src);
      a.preload = "auto";
      this._audioCache[key] = a;
    }
  }

  /** Play a real preloaded .wav clip (supports overlapping playback) */
  _playReal(key, volumeScale = 1.0) {
    if (this.muted) return true;
    const base = this._audioCache[key];
    if (!base) return false;
    try {
      const clip = base.cloneNode();
      clip.volume = Math.max(0, Math.min(1, this.volume * volumeScale));
      clip.playbackRate = this.pitchMultiplier;
      clip.play().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  /** Lazily initialize AudioContext on first user gesture */
  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      // Subtle crystalline stereo impulse reverb for holographic depth
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = this._createGlassImpulse(0.45, 3.2);

      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.value = this.reverbMix;

      this.dryGain = this.ctx.createGain();
      this.dryGain.gain.value = 0.9;

      this.dryGain.connect(this.masterGain);
      this.reverbNode.connect(this.reverbGain);
      this.reverbGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  setPitch(mult) {
    this.pitchMultiplier = Math.max(0.6, Math.min(1.6, mult));
  }

  setReverb(mix) {
    this.reverbMix = Math.max(0, Math.min(0.85, mix));
    if (this.reverbGain) {
      this.reverbGain.gain.setTargetAtTime(this.reverbMix, this.ctx.currentTime, 0.02);
    }
  }

  /** Creates a bright, short stereo reverb tail for glass/hologram resonance */
  _createGlassImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  /** Helper: play a crystalline harmonic tone (sine + FM/overtone shimmer) */
  _crystalTone({
    freq,
    endFreq = null,
    startTime = 0,
    duration = 0.16,
    gain = 0.22,
    type = "sine",
    overtoneRatio = 2.0,
    overtoneGain = 0.08,
    sendReverb = true,
  }) {
    const t0 = this.ctx.currentTime + startTime;
    const f0 = freq * this.pitchMultiplier;
    const f1 = (endFreq || freq) * this.pitchMultiplier;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(f1, t0 + duration);
    }

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(env);
    env.connect(this.dryGain);
    if (sendReverb) env.connect(this.reverbNode);

    osc.start(t0);
    osc.stop(t0 + duration + 0.02);

    // Metallic glass overtone
    if (overtoneGain > 0) {
      const ot = this.ctx.createOscillator();
      const otEnv = this.ctx.createGain();
      ot.type = "triangle";
      ot.frequency.setValueAtTime(f0 * overtoneRatio, t0);
      otEnv.gain.setValueAtTime(0.0001, t0);
      otEnv.gain.linearRampToValueAtTime(overtoneGain, t0 + 0.003);
      otEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * 0.7);
      ot.connect(otEnv);
      otEnv.connect(this.dryGain);
      if (sendReverb) otEnv.connect(this.reverbNode);
      ot.start(t0);
      ot.stop(t0 + duration + 0.02);
    }
  }

  /** Helper: filtered airy whoosh for swipe/panel slide */
  _whoosh({ startTime = 0, duration = 0.18, startFreq = 2600, endFreq = 600, gain = 0.1 }) {
    const t0 = this.ctx.currentTime + startTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 3.5;
    filter.frequency.setValueAtTime(startFreq * this.pitchMultiplier, t0);
    filter.frequency.exponentialRampToValueAtTime(endFreq * this.pitchMultiplier, t0 + duration);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + duration * 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    noise.connect(filter);
    filter.connect(env);
    env.connect(this.dryGain);
    env.connect(this.reverbNode);

    noise.start(t0);
    noise.stop(t0 + duration + 0.02);
  }

  // =========================================================================
  // ICONIC SAO SOUND PRESETS
  // =========================================================================

  /** 1. Menu Summon (Two-Finger Swipe Down): crisp whoosh + 3-note crystal cascade */
  playMenuOpen() {
    if (this.useRealAudio && this._playReal("menuOpen")) return;
    this.init();
    this._whoosh({ duration: 0.16, startFreq: 3400, endFreq: 950, gain: 0.09 });
    // D6 -> A6 -> D7 iconic glassy open chime
    this._crystalTone({ freq: 1174.66, startTime: 0.0, duration: 0.22, gain: 0.18, overtoneRatio: 2.5 });
    this._crystalTone({ freq: 1760.0, startTime: 0.045, duration: 0.24, gain: 0.16, overtoneRatio: 2.0 });
    this._crystalTone({ freq: 2349.32, startTime: 0.09, duration: 0.32, gain: 0.14, overtoneRatio: 1.5 });
  }

  /** 2. Menu Dismiss: soft descending crystal fade */
  playMenuClose() {
    if (this.useRealAudio && this._playReal("menuClose")) return;
    this.init();
    this._whoosh({ duration: 0.14, startFreq: 1200, endFreq: 2800, gain: 0.06 });
    this._crystalTone({ freq: 1760.0, startTime: 0.0, duration: 0.14, gain: 0.14, overtoneGain: 0.04 });
    this._crystalTone({ freq: 1174.66, startTime: 0.05, duration: 0.2, gain: 0.12, overtoneGain: 0.03 });
  }

  /** 3. Hover / Focus Tick: ultra-clean glassy micro-click */
  playHover() {
    if (this.muted) return;
    this.init();
    this._crystalTone({
      freq: 2100,
      endFreq: 2550,
      duration: 0.035,
      gain: 0.065,
      overtoneRatio: 2.0,
      overtoneGain: 0.02,
      sendReverb: false,
    });
  }

  /** 4. Select / Confirm (O Button): bright dual-tone SAO glass chime */
  playConfirm() {
    if (this.useRealAudio && this._playReal("confirm")) return;
    this.init();
    // Classic bright A5 + E6 crystalline ping
    this._crystalTone({ freq: 1318.5, startTime: 0.0, duration: 0.14, gain: 0.2, overtoneRatio: 2.0, overtoneGain: 0.08 });
    this._crystalTone({ freq: 1975.5, startTime: 0.04, duration: 0.24, gain: 0.2, overtoneRatio: 2.5, overtoneGain: 0.09 });
  }

  /** 5. Cancel / Back (X Button): muted descending dual-tone */
  playCancel() {
    if (this.useRealAudio && this._playReal("cancel")) return;
    this.init();
    this._crystalTone({ freq: 987.77, startTime: 0.0, duration: 0.1, gain: 0.15, type: "triangle", overtoneGain: 0.02 });
    this._crystalTone({ freq: 659.25, startTime: 0.055, duration: 0.16, gain: 0.15, type: "triangle", overtoneGain: 0.01 });
  }

  /** 6. Panel Slide / Tab Switch: sleek mechanical slide + shimmer */
  playPanelSlide() {
    if (this.useRealAudio && this._playReal("panelSlide")) return;
    this.init();
    this._whoosh({ duration: 0.12, startFreq: 1800, endFreq: 3200, gain: 0.065 });
    this._crystalTone({ freq: 1567.98, startTime: 0.02, duration: 0.14, gain: 0.13, overtoneRatio: 2.0 });
  }

  /** 7. Equip / Materialize Item: resonant metallic chord */
  playEquip() {
    if (this.useRealAudio && this._playReal("equip")) return;
    this.init();
    const notes = [880, 1318.5, 1760, 2637];
    notes.forEach((n, idx) => {
      this._crystalTone({
        freq: n,
        startTime: idx * 0.032,
        duration: 0.34,
        gain: 0.14,
        overtoneRatio: 3.0,
        overtoneGain: 0.07,
      });
    });
  }

  /** 8. Alert / Danger Warning: sharp holographic double-beep */
  playAlert() {
    if (this.useRealAudio && this._playReal("alert")) return;
    this.init();
    [0, 0.13].forEach((offset) => {
      this._crystalTone({
        freq: 1046.5,
        startTime: offset,
        duration: 0.095,
        gain: 0.2,
        type: "sawtooth",
        overtoneRatio: 1.5,
        overtoneGain: 0.06,
      });
    });
  }

  /** 9. Notification / Message: gentle futuristic 2-note bell */
  playNotify() {
    if (this.useRealAudio && this._playReal("notify")) return;
    this.init();
    this._crystalTone({ freq: 1046.5, startTime: 0.0, duration: 0.18, gain: 0.14, overtoneRatio: 2.0 });
    this._crystalTone({ freq: 1567.98, startTime: 0.08, duration: 0.28, gain: 0.16, overtoneRatio: 2.0 });
  }

  /** 10. Link Start!: rising data-stream arpeggio + warm sci-fi swell */
  playLinkStart() {
    if (this.useRealAudio && this._playReal("linkStart")) return;
    this.init();
    this._whoosh({ duration: 0.48, startFreq: 400, endFreq: 4800, gain: 0.11 });
    const arp = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0];
    arp.forEach((freq, i) => {
      this._crystalTone({
        freq,
        startTime: i * 0.055,
        duration: 0.42,
        gain: 0.14,
        overtoneRatio: 2.0,
        overtoneGain: 0.07,
      });
    });
  }

  /** Trigger by preset key */
  play(key) {
    const map = {
      menuOpen: () => this.playMenuOpen(),
      menuClose: () => this.playMenuClose(),
      hover: () => this.playHover(),
      confirm: () => this.playConfirm(),
      cancel: () => this.playCancel(),
      panelSlide: () => this.playPanelSlide(),
      equip: () => this.playEquip(),
      alert: () => this.playAlert(),
      notify: () => this.playNotify(),
      linkStart: () => this.playLinkStart(),
      dialogOpen: () => this._playReal("dialogOpen") || this.playPanelSlide(),
      warning: () => this._playReal("warning") || this.playAlert(),
      system: () => this._playReal("system") || this.playNotify(),
      welcome: () => this._playReal("welcome") || this.playLinkStart(),
      linkStartVoice: () => this._playReal("linkStartVoice") || this.playLinkStart(),
    };
    if (map[key]) map[key]();
  }
}

window.saoAudio = new SAOAudioEngine();
