/**
 * Procedural Web Audio synthesizer for Nordic Eve:
 * - Cozy fireplace soundscape: warm low-pass hearth rumble, continuous gentle sizzling resin hiss,
 *   and randomized organic birch/oak wood crackle & pop impulses
 * - Match strike friction scrape + ignition pop
 * - Candle ignition gentle airy whoosh
 * - Blow-out puff / sweeping winter gust
 * - Looping soft candle crackle bed scaled dynamically by lit candle count
 * - Delicate celesta / music-box arpeggiated birthday wish chord
 */
const SWEDISH_SONG_ITUNES_ID = '1711185865';
const SWEDISH_SONG_DEFAULT_PREVIEW_URL =
  'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/2a/71/a6/2a71a623-fecf-8791-494d-efe84a2d59c6/mzaf_9977947100889705471.plus.aac.p.m4a';
const FELIZ_NAVIDAD_URL = '/assets/aistudio/Jose__Feliciano_-_Feliz_Navidad__Official_Audio__402c91a8.mp3';
const HEARTH_FIRE_URL = '/assets/aistudio/prem_adhikary-warm-camp-fire-high-quality-176816_3ed84091.mp3';
const HURRA_AUDIO_URL = '/assets/aistudio/3-kickers-hurra.mp3';
const SANTA_DANCE_URL = '/assets/aistudio/christmas-brazilian-dance.mp3';
const HEARTH_TARGET_VOLUME = 0.16;
const HURRA_TARGET_VOLUME = 0.72;
const SANTA_DANCE_TARGET_VOLUME = 0.72;
const SONG_TARGET_VOLUME = 0.56;
const SONG_LOOP_END_SEC = 20;

export type BirthdaySongMode = 'track' | 'musicbox' | 'feliz';

export class NordicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crackleGain: GainNode | null = null;
  private songGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private songTimer: number | null = null;
  private songFadeTimer: number | null = null;
  private felizFadeTimer: number | null = null;
  private songLoopTimer: number | null = null;
  private hearthAudio: HTMLAudioElement | null = null;
  private hurraAudio: HTMLAudioElement | null = null;
  private santaDanceAudio: HTMLAudioElement | null = null;
  private songAudio: HTMLAudioElement | null = null;
  private felizAudio: HTMLAudioElement | null = null;
  private songPreviewUrl: string = SWEDISH_SONG_DEFAULT_PREVIEW_URL;
  private songLookupAttempted = false;
  private songUsingSynth = false;
  private songMode: BirthdaySongMode = 'track';
  private songNoteIndex = 0;
  private songPlaying = false;
  private trackEndedForCurrentRun = false;
  private onTrackComplete: (() => void) | null = null;
  private muted = false;
  private disposed = false;
  private litCount = 0;

  public setOnTrackComplete(cb: (() => void) | null): void {
    this.onTrackComplete = cb;
  }

  public resetTrackCompletion(): void {
    this.trackEndedForCurrentRun = false;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || this.disposed) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.78;
      this.masterGain.connect(this.ctx.destination);

      // Build reusable 2.5-second noise buffer for match & candle SFX
      const length = Math.floor(this.ctx.sampleRate * 2.5);
      this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Dedicated gentle bus for Swedish Birthday Song music box fallback / Village cake
      this.songGain = this.ctx.createGain();
      this.songGain.gain.value = 0.0001;
      this.songGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureHearthAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.disposed) return null;
    if (!this.hearthAudio) {
      const audio = new Audio();
      audio.src = HEARTH_FIRE_URL;
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = HEARTH_TARGET_VOLUME;
      audio.muted = this.muted;
      audio.setAttribute('playsinline', '');
      this.hearthAudio = audio;
    }
    return this.hearthAudio;
  }

  private startHearthPlayback(): void {
    const audio = this.ensureHearthAudio();
    if (!audio || this.disposed) return;
    audio.volume = HEARTH_TARGET_VOLUME;
    audio.muted = this.muted;
    if (audio.paused && !this.muted) {
      audio.play().catch(() => {});
    }
  }

  private ensureHurraAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.disposed) return null;
    if (!this.hurraAudio) {
      const audio = new Audio();
      audio.src = HURRA_AUDIO_URL;
      audio.loop = false;
      audio.preload = 'auto';
      audio.volume = HURRA_TARGET_VOLUME;
      audio.muted = this.muted;
      audio.setAttribute('playsinline', '');
      this.hurraAudio = audio;
    }
    return this.hurraAudio;
  }

  private ensureSantaDanceAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined' || this.disposed) return null;
    if (!this.santaDanceAudio) {
      const audio = new Audio();
      audio.src = SANTA_DANCE_URL;
      audio.loop = false;
      audio.preload = 'auto';
      audio.volume = SANTA_DANCE_TARGET_VOLUME;
      audio.muted = this.muted;
      audio.setAttribute('playsinline', '');
      this.santaDanceAudio = audio;
    }
    return this.santaDanceAudio;
  }

  public unlock(): void {
    if (this.disposed) return;
    this.ensureContext();
    this.startHearthPlayback();
    this.ensureHurraAudio();
    this.ensureSantaDanceAudio();
    this.ensureSongAudio();
    this.ensureFelizAudio();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.78, this.ctx.currentTime, 0.06);
    }
    if (this.hearthAudio) {
      this.hearthAudio.muted = muted;
      if (!muted && this.hearthAudio.paused && !this.disposed) {
        this.hearthAudio.volume = HEARTH_TARGET_VOLUME;
        this.hearthAudio.play().catch(() => {});
      }
    }
    if (this.hurraAudio) {
      this.hurraAudio.muted = muted;
    }
    if (this.santaDanceAudio) {
      this.santaDanceAudio.muted = muted;
    }
    if (this.songAudio) {
      this.songAudio.muted = muted;
    }
    if (this.felizAudio) {
      this.felizAudio.muted = muted;
    }
  }

  public setLitCount(count: number): void {
    this.litCount = count;
    if (this.ctx && this.crackleGain) {
      this.crackleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
  }

  private ensureSongAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.songAudio) {
      const audio = new Audio();
      audio.src = this.songPreviewUrl;
      audio.loop = false;
      audio.preload = 'auto';
      audio.volume = 0;
      audio.muted = this.muted;
      audio.setAttribute('playsinline', '');
      audio.addEventListener('error', this.handleSongAudioError);
      audio.addEventListener('timeupdate', this.handleSongTimeUpdate);
      audio.addEventListener('ended', this.handleSongEnded);
      this.songAudio = audio;

      // Quietly refresh previewUrl from Apple's public iTunes Lookup API in case the CDN path rotates
      void this.refreshSongPreviewUrl(false);
    }
    return this.songAudio;
  }

  private finishTrackRun(): void {
    if (this.trackEndedForCurrentRun || this.songMode !== 'track') return;
    this.trackEndedForCurrentRun = true;
    this.songPlaying = false;
    this.stopSynthSong();
    this.stopTrackPlayback();
    this.onTrackComplete?.();
  }

  private handleSongEnded = (): void => {
    if (!this.songPlaying || this.songMode !== 'track') return;
    this.finishTrackRun();
  };

  private handleSongTimeUpdate = (): void => {
    const audio = this.songAudio;
    if (!audio || !this.songPlaying || this.songMode !== 'track') return;
    if (audio.currentTime >= SONG_LOOP_END_SEC) {
      this.finishTrackRun();
    }
  };

  private startSongLoopGuard(): void {
    this.stopSongLoopGuard();
    if (typeof window === 'undefined') return;
    this.songLoopTimer = window.setInterval(() => {
      this.handleSongTimeUpdate();
    }, 100);
  }

  private stopSongLoopGuard(): void {
    if (this.songLoopTimer !== null) {
      window.clearInterval(this.songLoopTimer);
      this.songLoopTimer = null;
    }
  }

  private handleSongAudioError = (): void => {
    if (!this.songLookupAttempted) {
      void this.refreshSongPreviewUrl(true);
      return;
    }
    if (this.songPlaying && !this.songUsingSynth) {
      this.startSynthSong();
    }
  };

  private async refreshSongPreviewUrl(retryPlay: boolean): Promise<void> {
    if (this.songLookupAttempted) return;
    this.songLookupAttempted = true;
    try {
      const res = await fetch(`https://itunes.apple.com/lookup?id=${SWEDISH_SONG_ITUNES_ID}`);
      if (!res.ok) return;
      const data = (await res.json()) as { results?: Array<{ previewUrl?: string }> };
      const freshUrl = data.results?.[0]?.previewUrl;
      if (!freshUrl || !this.songAudio) return;

      if (freshUrl !== this.songPreviewUrl) {
        this.songPreviewUrl = freshUrl;
        const wasPaused = this.songAudio.paused;
        if (wasPaused || retryPlay) {
          this.songAudio.src = freshUrl;
          this.songAudio.load();
        }
      }

      if (retryPlay && this.songPlaying && this.songMode === 'track') {
        this.songAudio
          .play()
          .then(() => {
            if (!this.songPlaying || this.songMode !== 'track') {
              this.songAudio?.pause();
              return;
            }
            this.stopSynthSong();
            this.startSongLoopGuard();
            this.fadeSongAudio(SONG_TARGET_VOLUME, 450);
          })
          .catch(() => {
            if (this.songPlaying && !this.songUsingSynth) {
              this.startSynthSong();
            }
          });
      }
    } catch {
      if (retryPlay && this.songPlaying && !this.songUsingSynth) {
        this.startSynthSong();
      }
    }
  }

  private clearSongFade(): void {
    if (this.songFadeTimer !== null) {
      window.clearInterval(this.songFadeTimer);
      this.songFadeTimer = null;
    }
  }

  private fadeSongAudio(targetVolume: number, durationMs: number, onComplete?: () => void): void {
    const audio = this.songAudio;
    if (!audio || typeof window === 'undefined') {
      onComplete?.();
      return;
    }
    this.clearSongFade();

    const startVolume = audio.volume;
    const clampedTarget = Math.max(0, Math.min(1, targetVolume));
    const stepMs = 30;
    const steps = Math.max(1, Math.round(durationMs / stepMs));
    let currentStep = 0;

    this.songFadeTimer = window.setInterval(() => {
      currentStep += 1;
      const t = Math.min(1, currentStep / steps);
      audio.volume = Math.max(0, Math.min(1, startVolume + (clampedTarget - startVolume) * t));
      if (t >= 1) {
        this.clearSongFade();
        onComplete?.();
      }
    }, stepMs);
  }

  private startSynthSong(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.songGain) return;
    this.songUsingSynth = true;
    this.songGain.gain.cancelScheduledValues(ctx.currentTime);
    this.songGain.gain.setTargetAtTime(0.68, ctx.currentTime, 0.18);
    if (this.songTimer === null) {
      this.songNoteIndex = 0;
      this.scheduleNextSongNote();
    }
  }

  private stopSynthSong(): void {
    this.songUsingSynth = false;
    if (this.songTimer !== null) {
      window.clearTimeout(this.songTimer);
      this.songTimer = null;
    }
    if (this.ctx && this.songGain) {
      this.songGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.songGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.22);
    }
  }

  private startTrackPlayback(): void {
    const audio = this.ensureSongAudio();
    if (!audio) {
      this.startSynthSong();
      return;
    }

    audio.muted = this.muted;
    this.clearSongFade();
    audio
      .play()
      .then(() => {
        if (!this.songPlaying || this.songMode !== 'track') {
          audio.pause();
          audio.currentTime = 0;
          audio.volume = 0;
          return;
        }
        this.stopSynthSong();
        this.startSongLoopGuard();
        this.fadeSongAudio(SONG_TARGET_VOLUME, 450);
      })
      .catch(() => {
        if (this.songPlaying && !this.songUsingSynth) {
          this.startSynthSong();
        }
      });
  }

  private stopTrackPlayback(): void {
    this.stopSongLoopGuard();
    const audio = this.songAudio;
    if (!audio) return;
    this.fadeSongAudio(0, 520, () => {
      if (!this.songPlaying || this.songMode !== 'track') {
        audio.pause();
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore seek errors if audio was never ready
        }
      }
    });
  }

  private ensureFelizAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.felizAudio) {
      const audio = new Audio();
      audio.src = FELIZ_NAVIDAD_URL;
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = 0;
      audio.muted = this.muted;
      audio.setAttribute('playsinline', '');
      this.felizAudio = audio;
    }
    return this.felizAudio;
  }

  private clearFelizFade(): void {
    if (this.felizFadeTimer !== null) {
      window.clearInterval(this.felizFadeTimer);
      this.felizFadeTimer = null;
    }
  }

  private fadeFelizAudio(targetVolume: number, durationMs: number, onComplete?: () => void): void {
    const audio = this.felizAudio;
    if (!audio || typeof window === 'undefined') {
      onComplete?.();
      return;
    }
    this.clearFelizFade();

    const startVolume = audio.volume;
    const clampedTarget = Math.max(0, Math.min(1, targetVolume));
    const stepMs = 30;
    const steps = Math.max(1, Math.round(durationMs / stepMs));
    let currentStep = 0;

    this.felizFadeTimer = window.setInterval(() => {
      currentStep += 1;
      const t = Math.min(1, currentStep / steps);
      audio.volume = Math.max(0, Math.min(1, startVolume + (clampedTarget - startVolume) * t));
      if (t >= 1) {
        this.clearFelizFade();
        onComplete?.();
      }
    }, stepMs);
  }

  private startFelizPlayback(): void {
    const audio = this.ensureFelizAudio();
    if (!audio) {
      this.startSynthSong();
      return;
    }

    audio.muted = this.muted;
    this.clearFelizFade();
    audio
      .play()
      .then(() => {
        if (!this.songPlaying || this.songMode !== 'feliz') {
          audio.pause();
          audio.currentTime = 0;
          audio.volume = 0;
          return;
        }
        this.stopSynthSong();
        this.fadeFelizAudio(SONG_TARGET_VOLUME, 450);
      })
      .catch(() => {
        if (this.songPlaying && !this.songUsingSynth) {
          this.startSynthSong();
        }
      });
  }

  private stopFelizPlayback(): void {
    const audio = this.felizAudio;
    if (!audio) return;
    this.fadeFelizAudio(0, 520, () => {
      if (!this.songPlaying || this.songMode !== 'feliz') {
        audio.pause();
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore seek errors if audio was never ready
        }
      }
    });
  }

  /**
   * Selects which soundtrack loops when all candles are lit:
   * - 'track': Albin Olsson & Beatsocker ("Ja, må du leva alldeles för länge")
   * - 'feliz': José Feliciano ("Feliz Navidad") for the 3rd Daisy cake
   * - 'musicbox': Original celesta / music-box arrangement (used for the Village cake)
   */
  public setBirthdaySongMode(mode: BirthdaySongMode): void {
    if (mode === this.songMode) return;
    this.songMode = mode;
    this.trackEndedForCurrentRun = false;

    if (!this.songPlaying) return;
    this.ensureContext();
    if (mode === 'musicbox') {
      this.stopTrackPlayback();
      this.stopFelizPlayback();
      this.startSynthSong();
    } else if (mode === 'feliz') {
      this.stopTrackPlayback();
      this.stopSynthSong();
      this.startFelizPlayback();
    } else {
      this.stopFelizPlayback();
      this.startTrackPlayback();
    }
  }

  /**
   * Plays the active birthday soundtrack while all candles are lit.
   * For the 1st and 2nd cakes ('track'), plays once and triggers the Santa Family Hurra! finale.
   * Falls back to the synthesized music box if offline or blocked.
   */
  public setBirthdaySongPlaying(shouldPlay: boolean): void {
    if (!shouldPlay) {
      // Candles blown out: reset completion so relighting can play again
      this.trackEndedForCurrentRun = false;
      if (!this.songPlaying) return;
      this.songPlaying = false;
      this.stopSynthSong();
      this.stopTrackPlayback();
      this.stopFelizPlayback();
      return;
    }

    // Do not auto-restart the Swedish track after it already completed for this lighting run
    if (this.songMode === 'track' && this.trackEndedForCurrentRun) return;
    if (this.songPlaying) return;

    this.songPlaying = true;
    this.ensureContext();
    if (this.songMode === 'musicbox') {
      this.stopTrackPlayback();
      this.stopFelizPlayback();
      this.startSynthSong();
    } else if (this.songMode === 'feliz') {
      this.stopTrackPlayback();
      this.stopSynthSong();
      this.startFelizPlayback();
    } else {
      this.stopFelizPlayback();
      this.startTrackPlayback();
    }
  }

  private scheduleNextSongNote(): void {
    if (!this.songPlaying || !this.songUsingSynth || typeof window === 'undefined') return;
    const beatMs = 460; // warm festive ~130 BPM feel
    // Traditional "Ja, må hon leva!" in C major: [melodyHz, beats, optionalBassHz]
    const MELODY: [number, number, number?][] = [
      // "Ja, må hon le-va!"
      [523.25, 1.0, 261.63], // C5 / C4
      [392.0, 0.5],          // G4
      [523.25, 0.5],         // C5
      [659.25, 1.0, 329.63], // E5 / E4
      [523.25, 1.0],         // C5
      // "Ja, må hon le-va!"
      [587.33, 1.0, 196.0],  // D5 / G3
      [392.0, 0.5],          // G4
      [587.33, 0.5],         // D5
      [698.46, 1.0, 246.94], // F5 / B3
      [587.33, 1.0],         // D5
      // "Ja, må hon le-va u-ti hun-dra-de år!"
      [659.25, 0.5, 261.63], // E5 / C4
      [659.25, 0.5],         // E5
      [659.25, 0.5],         // E5
      [523.25, 0.5],         // C5
      [698.46, 0.5, 220.0],  // F5 / A3
      [659.25, 0.5],         // E5
      [587.33, 0.5],         // D5
      [523.25, 0.5],         // C5
      [493.88, 0.5, 196.0],  // B4 / G3
      [440.0, 0.5],          // A4
      [392.0, 1.0],          // G4
      [523.25, 1.5, 261.63], // C5 / C4
      [0, 0.5],              // soft breath
      // "Ja-visst ska hon le-va!"
      [783.99, 0.5, 261.63], // G5 / C4
      [783.99, 0.5],         // G5
      [783.99, 0.5],         // G5
      [659.25, 0.5],         // E5
      [698.46, 1.0, 293.66], // F5 / D4
      [587.33, 1.0],         // D5
      // "Ja-visst ska hon le-va!"
      [698.46, 0.5, 196.0],  // F5 / G3
      [698.46, 0.5],         // F5
      [698.46, 0.5],         // F5
      [587.33, 0.5],         // D5
      [659.25, 1.0, 261.63], // E5 / C4
      [523.25, 1.0],         // C5
      // "Ja-visst ska hon le-va u-ti hun-dra-de år!"
      [659.25, 0.5, 220.0],  // E5 / A3
      [659.25, 0.5],         // E5
      [659.25, 0.5],         // E5
      [523.25, 0.5],         // C5
      [587.33, 0.5, 196.0],  // D5 / G3
      [659.25, 0.5],         // E5
      [698.46, 0.5],         // F5
      [587.33, 0.5],         // D5
      [523.25, 2.0, 261.63], // C5 / C4
      [0, 1.2],              // gentle loop turnaround pause
    ];

    const isLastNote = this.songNoteIndex === MELODY.length - 1;
    const [freq, beats, bassFreq] = MELODY[this.songNoteIndex % MELODY.length];
    this.songNoteIndex = (this.songNoteIndex + 1) % MELODY.length;

    if (freq > 0 && this.ctx && this.songGain && this.ctx.state === 'running' && !this.muted) {
      this.playMusicBoxNote(freq, (beats * beatMs) / 1000, 0.14);
      if (bassFreq) {
        this.playMusicBoxNote(bassFreq, 1.4, 0.065);
      }
    }

    if (this.songMode === 'track' && isLastNote) {
      this.songTimer = window.setTimeout(() => {
        this.songTimer = null;
        this.finishTrackRun();
      }, beats * beatMs);
      return;
    }

    this.songTimer = window.setTimeout(() => this.scheduleNextSongNote(), beats * beatMs);
  }

  private playMusicBoxNote(freq: number, durSec: number, peakGain: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.songGain) return;
    const now = ctx.currentTime;

    // Warm celesta fundamental
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    // Delicate bell shimmer overtone
    const bell = ctx.createOscillator();
    bell.type = 'triangle';
    bell.frequency.setValueAtTime(freq * 2, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peakGain, now + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.55, durSec * 2.1));

    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.linearRampToValueAtTime(peakGain * 0.22, now + 0.01);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.28, durSec * 0.9));

    osc.connect(g);
    bell.connect(bg);
    g.connect(this.songGain);
    bg.connect(this.songGain);

    osc.start(now);
    bell.start(now);
    osc.stop(now + Math.max(0.6, durSec * 2.2));
    bell.stop(now + Math.max(0.32, durSec * 0.95));
  }

  public playMatchStrike(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = ctx.currentTime;

    const scrape = ctx.createBufferSource();
    scrape.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2100, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.11);
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.028);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    scrape.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    scrape.start(now);
    scrape.stop(now + 0.16);

    const flare = ctx.createBufferSource();
    flare.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now + 0.09);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.36);

    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.001, now + 0.085);
    fg.gain.linearRampToValueAtTime(0.32, now + 0.12);
    fg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    flare.connect(lp);
    lp.connect(fg);
    fg.connect(this.masterGain);
    flare.start(now + 0.08);
    flare.stop(now + 0.44);
  }

  public playCandleIgnite(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620 + Math.random() * 140, now);
    bp.frequency.exponentialRampToValueAtTime(1450, now + 0.08);
    bp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playCandleBlow(isGust = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.masterGain) return;
    const now = ctx.currentTime;
    const dur = isGust ? 0.68 : 0.24;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(isGust ? 480 : 680, now);
    lp.frequency.exponentialRampToValueAtTime(isGust ? 190 : 280, now + dur);
    lp.Q.value = isGust ? 0.9 : 1.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isGust ? 0.34 : 0.22, now + (isGust ? 0.09 : 0.03));
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  public playWishChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const freqs = [349.23, 440.0, 523.25, 659.25, 783.99, 1046.5];

    freqs.forEach((f, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);

      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(f * 2, start);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.11, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 2.2);

      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, start);
      og.gain.linearRampToValueAtTime(0.024, start + 0.015);
      og.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);

      osc.connect(g);
      overtone.connect(og);
      g.connect(this.masterGain!);
      og.connect(this.masterGain!);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + 2.3);
      overtone.stop(start + 1.0);
    });
  }

  /**
   * Plays the celebratory "3. Kickers Hurra" audio track for the Santa family finale.
   */
  public playHurraTrack(): void {
    const audio = this.ensureHurraAudio();
    if (!audio || this.disposed) return;
    audio.muted = this.muted;
    audio.volume = HURRA_TARGET_VOLUME;
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore if metadata not yet loaded
    }
    if (!this.muted) {
      audio.play().catch(() => {});
    }
  }

  public stopHurraTrack(): void {
    if (!this.hurraAudio) return;
    this.hurraAudio.pause();
    try {
      this.hurraAudio.currentTime = 0;
    } catch {
      // Ignore if metadata not yet loaded
    }
  }

  /**
   * Toggles the Christmas Brazilian Dance track played when clicking Santa on the cake.
   * Returns true if playback started, false if paused/stopped.
   */
  public toggleSantaDance(): boolean {
    const audio = this.ensureSantaDanceAudio();
    if (!audio || this.disposed) return false;
    if (!audio.paused && !audio.ended) {
      this.stopSantaDance();
      return false;
    }
    audio.muted = this.muted;
    audio.volume = SANTA_DANCE_TARGET_VOLUME;
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore if metadata not yet loaded
    }
    if (!this.muted) {
      audio.play().catch(() => {});
      return true;
    }
    return false;
  }

  public stopSantaDance(): void {
    if (!this.santaDanceAudio) return;
    this.santaDanceAudio.pause();
    try {
      this.santaDanceAudio.currentTime = 0;
    } catch {
      // Ignore if metadata not yet loaded
    }
  }

  public isSantaDancePlaying(): boolean {
    return Boolean(this.santaDanceAudio && !this.santaDanceAudio.paused && !this.santaDanceAudio.ended);
  }

  public dispose(): void {
    this.disposed = true;
    this.songPlaying = false;
    this.clearSongFade();
    this.clearFelizFade();
    this.stopSongLoopGuard();
    if (this.hearthAudio) {
      this.hearthAudio.pause();
      this.hearthAudio.removeAttribute('src');
      this.hearthAudio.load();
      this.hearthAudio = null;
    }
    if (this.hurraAudio) {
      this.hurraAudio.pause();
      this.hurraAudio.removeAttribute('src');
      this.hurraAudio.load();
      this.hurraAudio = null;
    }
    if (this.santaDanceAudio) {
      this.santaDanceAudio.pause();
      this.santaDanceAudio.removeAttribute('src');
      this.santaDanceAudio.load();
      this.santaDanceAudio = null;
    }
    if (this.songAudio) {
      this.songAudio.removeEventListener('error', this.handleSongAudioError);
      this.songAudio.removeEventListener('timeupdate', this.handleSongTimeUpdate);
      this.songAudio.removeEventListener('ended', this.handleSongEnded);
      this.songAudio.pause();
      this.songAudio.removeAttribute('src');
      this.songAudio.load();
      this.songAudio = null;
    }
    if (this.felizAudio) {
      this.felizAudio.pause();
      this.felizAudio.removeAttribute('src');
      this.felizAudio.load();
      this.felizAudio = null;
    }
    if (this.songTimer !== null) {
      window.clearTimeout(this.songTimer);
      this.songTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.crackleGain = null;
      this.songGain = null;
      this.noiseBuffer = null;
    }
    void this.litCount;
  }
}
