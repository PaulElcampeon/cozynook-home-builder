export type MusicTrack = 'off' | 'lofi' | 'piano' | 'musicbox';

export const MUSIC_TRACKS: { id: MusicTrack; label: string; emoji: string }[] = [
  { id: 'off', label: 'Off', emoji: '🔇' },
  { id: 'lofi', label: 'Lo-Fi Study', emoji: '🎧' },
  { id: 'piano', label: 'Gentle Piano', emoji: '🎹' },
  { id: 'musicbox', label: 'Music Box', emoji: '✨' },
];

/**
 * Synthesized cozy tactile audio + 3 selectable generative background music tracks.
 * Uses pure Web Audio API (zero external audio files, zero 404s, instant offline playback).
 */
class CozyAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicTrack: MusicTrack = 'off';
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private rainEnabled = false;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private rainDripTimer: number | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  isMuted(): boolean {
    return this.muted;
  }

  isMusicOn(): boolean {
    return this.musicTrack !== 'off';
  }

  getMusicTrack(): MusicTrack {
    return this.musicTrack;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopMusicLoop();
      this.stopRainAudio();
    } else {
      if (this.musicTrack !== 'off') this.startMusicLoop();
      if (this.rainEnabled) this.startRainAudio();
    }
    return this.muted;
  }

  setRain(enabled: boolean): void {
    this.rainEnabled = enabled;
    if (enabled && !this.muted) {
      this.startRainAudio();
    } else {
      this.stopRainAudio();
    }
  }

  setMusicTrack(track: MusicTrack): MusicTrack {
    this.musicTrack = track;
    this.stopMusicLoop();
    this.stepIdx = 0;
    if (track !== 'off' && !this.muted) {
      this.startMusicLoop();
    }
    return this.musicTrack;
  }

  toggleMusic(): boolean {
    this.setMusicTrack(this.musicTrack === 'off' ? 'lofi' : 'off');
    return this.musicTrack !== 'off';
  }

  /** Warm wooden marimba-like pop when placing or snapping an item */
  playPop(pitch = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(520 * pitch, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(340 * pitch, now + 0.12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Crisp soft click when selecting or rotating */
  playTick(pitch = 1.0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(380 * pitch, now + 0.045);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.10, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Soft magical chime when changing paint, floor, or mood */
  playChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);
      gain.gain.setValueAtTime(0.001, now + i * 0.045);
      gain.gain.linearRampToValueAtTime(0.065, now + i * 0.045 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.30);
    });
  }

  /** Lamp switch / blind click */
  playSwitch(on: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 420 : 540, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 760 : 300, now + 0.06);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /** Cute warm synthesized cat meow when poking/petting the cozy cat! */
  playMeow(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    const overGain = ctx.createGain();

    osc.type = 'sawtooth';
    overtone.type = 'triangle';

    // Sweet rising-then-falling cat "mee-oww" pitch contour
    const jitter = 0.94 + Math.random() * 0.14;
    osc.frequency.setValueAtTime(480 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(760 * jitter, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(620 * jitter, now + 0.24);
    osc.frequency.exponentialRampToValueAtTime(410 * jitter, now + 0.42);

    overtone.frequency.setValueAtTime(960 * jitter, now);
    overtone.frequency.exponentialRampToValueAtTime(1520 * jitter, now + 0.12);
    overtone.frequency.exponentialRampToValueAtTime(820 * jitter, now + 0.42);

    // Vocal formant filter ("ee" -> "aa" -> "oo")
    filter.type = 'bandpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.13);
    filter.frequency.exponentialRampToValueAtTime(780, now + 0.42);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    gain.gain.setValueAtTime(0.14, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

    overGain.gain.value = 0.25;

    osc.connect(filter);
    overtone.connect(overGain);
    overGain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.46);
    overtone.stop(now + 0.46);
  }

  /** Cute gentle cat purr-chirp */
  playPurr(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.32);
    lfo.frequency.setValueAtTime(24, now);
    lfoGain.gain.setValueAtTime(18, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.36);
    lfo.stop(now + 0.36);
  }

  /** Cute rising water-bubble bloops when feeding the goldfish! */
  playBubbles(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [380, 520, 680, 840];
    freqs.forEach((f, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.45, t + 0.065);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.085);
    });
  }

  /** Soft running tap / splash burst for kitchen sink & bathroom vanity */
  playWaterTap(on: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = on ? 0.38 : 0.16;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(on ? 1200 : 850, now);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Cozy stovetop sizzle / espresso steam puff */
  playSizzle(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.42;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3200, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  /** Classic bright microwave bell "DING!" */
  playMicrowaveDing(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [freq, amp] of [[2180, 0.14], [4360, 0.05]] as [number, number][]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.75);
    }
  }

  /** Springy metallic toaster pop */
  playToasterPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.075);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** Warm acoustic upright piano arpeggio */
  playPianoChord(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 493.88, 587.33]; // Cmaj9!
    notes.forEach((f, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

  /** Rhythmic office printer paper-feed whir */
  playPrinter(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160 + (i % 2) * 35, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.10);
    }
  }

  /** Playful happy golden puppy double-woof! */
  playBark(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.16].forEach((delay, idx) => {
      const t = now + delay;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const base = idx === 0 ? 310 : 355;
      osc.frequency.setValueAtTime(base * 0.78, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.25, t + 0.045);
      osc.frequency.exponentialRampToValueAtTime(base * 0.65, t + 0.12);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(880, t);
      filter.Q.value = 2.4;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.125);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  /** Soft delete swoosh */
  playDelete(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.13);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Crisp postcard camera shutter */
  playShutter(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.05);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.value = 0.16;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || this.musicTrack === 'off') return;
    const track = this.musicTrack;

    if (track === 'lofi') {
      const bars = [
        { bass: 130.81, chord: [261.63, 329.63, 392.0, 493.88] }, // Cmaj7
        { bass: 110.00, chord: [220.00, 261.63, 329.63, 392.00] }, // Am7
        { bass: 174.61, chord: [220.00, 261.63, 329.63, 349.23] }, // Fmaj7
        { bass: 196.00, chord: [246.94, 293.66, 329.63, 392.00] }, // G6
      ];
      const playBar = () => {
        if (this.musicTrack !== 'lofi' || this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const bar = bars[this.stepIdx % bars.length];
        this.stepIdx++;
        const now = ctx.currentTime;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 920;
        lp.connect(ctx.destination);

        const bOsc = ctx.createOscillator();
        const bGain = ctx.createGain();
        bOsc.type = 'triangle';
        bOsc.frequency.setValueAtTime(bar.bass, now);
        bGain.gain.setValueAtTime(0.0001, now);
        bGain.gain.linearRampToValueAtTime(0.036, now + 0.08);
        bGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
        bOsc.connect(bGain);
        bGain.connect(lp);
        bOsc.start(now);
        bOsc.stop(now + 2.7);

        bar.chord.forEach((freq, i) => {
          const t = now + i * 0.09;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.022, t + 0.06);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.35);
          osc.connect(gain);
          gain.connect(lp);
          osc.start(t);
          osc.stop(t + 2.45);
        });
      };
      playBar();
      this.musicTimer = window.setInterval(playBar, 2700);
    } else if (track === 'piano') {
      const phrases = [
        [293.66, 369.99, 440.00, 587.33, 554.37, 440.00], // Dmaj7
        [246.94, 293.66, 369.99, 493.88, 440.00, 369.99], // Bm7
        [196.00, 293.66, 369.99, 440.00, 392.00, 293.66], // Gmaj7
        [220.00, 277.18, 329.63, 440.00, 369.99, 329.63], // A6
      ];
      const playStep = () => {
        if (this.musicTrack !== 'piano' || this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const phrase = phrases[Math.floor(this.stepIdx / 6) % phrases.length];
        const freq = phrase[this.stepIdx % 6];
        this.stepIdx++;
        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const gain = ctx.createGain();
        const overGain = ctx.createGain();
        osc.type = 'triangle';
        over.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        over.frequency.setValueAtTime(freq * 2, now);
        overGain.gain.value = 0.14;

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.032, now + 0.022);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);

        osc.connect(gain);
        over.connect(overGain);
        overGain.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        over.start(now);
        osc.stop(now + 1.6);
        over.stop(now + 1.6);
      };
      playStep();
      this.musicTimer = window.setInterval(playStep, 540);
    } else if (track === 'musicbox') {
      const melody = [
        698.46, 880.00, 1046.50, 783.99,
        659.25, 880.00, 783.99, 523.25,
        587.33, 698.46, 880.00, 1046.50,
        932.33, 880.00, 783.99, 698.46,
      ];
      const playNote = () => {
        if (this.musicTrack !== 'musicbox' || this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const freq = melody[this.stepIdx % melody.length];
        this.stepIdx++;
        const now = ctx.currentTime;

        const osc = ctx.createOscillator();
        const bell = ctx.createOscillator();
        const gain = ctx.createGain();
        const bellGain = ctx.createGain();
        osc.type = 'sine';
        bell.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        bell.frequency.setValueAtTime(freq * 3, now);
        bellGain.gain.setValueAtTime(0.08, now);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.024, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);

        osc.connect(gain);
        bell.connect(bellGain);
        bellGain.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        bell.start(now);
        osc.stop(now + 1.7);
        bell.stop(now + 0.4);
      };
      playNote();
      this.musicTimer = window.setInterval(playNote, 680);
    }
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startRainAudio(): void {
    if (this.rainNode) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // 3-second seamless pink-tinted noise buffer for soft cozy rain on window glass
    const len = Math.floor(ctx.sampleRate * 3.0);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    // Gentle crossfade loop boundaries so it never clicks
    const fade = Math.min(2000, Math.floor(len * 0.08));
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[len - fade + i] = data[len - fade + i] * (1 - t) + data[i] * t;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    lp.Q.value = 0.5;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 240;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.65);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    this.rainNode = src;
    this.rainGain = gain;

    // Occasional soft raindrop tap on glass
    this.rainDripTimer = window.setInterval(() => {
      if (!this.rainEnabled || this.muted || !this.ctx) return;
      if (Math.random() > 0.52) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const f = 900 + Math.random() * 900;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.035);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.014, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.045);
    }, 340);
  }

  private stopRainAudio(): void {
    if (this.rainDripTimer !== null) {
      window.clearInterval(this.rainDripTimer);
      this.rainDripTimer = null;
    }
    if (this.rainNode && this.rainGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this.rainGain.gain.cancelScheduledValues(now);
        this.rainGain.gain.setValueAtTime(this.rainGain.gain.value, now);
        this.rainGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
        const node = this.rainNode;
        window.setTimeout(() => {
          try { node.stop(); } catch { /* ignore */ }
        }, 280);
      } catch {
        try { this.rainNode.stop(); } catch { /* ignore */ }
      }
    }
    this.rainNode = null;
    this.rainGain = null;
  }
}

export const cozyAudio = new CozyAudio();
