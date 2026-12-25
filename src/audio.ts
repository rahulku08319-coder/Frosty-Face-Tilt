import { Howl, Howler } from 'howler';
import type { MemeSoundId, SoundpackId } from './types';
import {
  playSoundpackCrystalShatter,
  playSoundpackPreviewCue,
  playSoundpackSfx,
  playSoundpackSlippery,
} from './soundpacks';

export type SfxName =
  | 'crack'
  | 'majorFracture'
  | 'groan'
  | 'creak'
  | 'wind'
  | 'splash'
  | 'woah'
  | 'chime'
  | 'click';

export interface PositionalOptions {
  /** 3D world X offset (-left, +right) relative to listener */
  x?: number;
  /** 3D world Y offset (-below, +above) */
  y?: number;
  /** 3D world Z offset (-front, +behind) */
  z?: number;
  rateJitter?: number;
  volumeScale?: number;
}

export type VoiceTauntCategory = 'edge' | 'save' | 'splash' | 'frost';

interface VoiceTauntEntry {
  id: string;
  src: string;
  caption: string;
  speechText: string;
  howl?: Howl;
}

const VOICE_TAUNTS: Record<VoiceTauntCategory, VoiceTauntEntry[]> = {
  edge: [
    {
      id: 'vo_edge_1',
      src: 'assets/audio/vo_edge_1.mp3',
      caption: 'WHOA, MY TOES!!',
      speechText: 'Whoa, my toes! Watch the toes!',
    },
    {
      id: 'vo_edge_2',
      src: 'assets/audio/vo_edge_2.mp3',
      caption: 'WHOA-OA-OA!! TOO CLOSE!',
      speechText: 'Whoa-oa-oa! Too close to the edge!',
    },
    {
      id: 'vo_edge_3',
      src: 'assets/audio/vo_edge_3.mp3',
      caption: 'NOPE! I DONT SWIM IN ICE!',
      speechText: 'Nope, nope, nope! I do not swim in ice!',
    },
  ],
  save: [
    {
      id: 'vo_save_1',
      src: 'assets/audio/vo_save_1.mp3',
      caption: 'HA! STILL GOT IT!',
      speechText: 'Ha! Still got it! Barely!',
    },
    {
      id: 'vo_save_2',
      src: 'assets/audio/vo_save_2.mp3',
      caption: 'NOT TODAY, FROSTY LAKE!',
      speechText: 'Not today, frosty lake!',
    },
  ],
  splash: [
    {
      id: 'vo_splash_1',
      src: 'assets/audio/vo_splash_1.mp3',
      caption: 'NOT THE ICY BATH!!',
      speechText: 'Not the icy bath! Brrr!',
    },
    {
      id: 'vo_splash_2',
      src: 'assets/audio/vo_splash_2.mp3',
      caption: 'PENGUINS, LOOK AWAY!!',
      speechText: 'Penguin witnesses, look away!',
    },
    {
      id: 'vo_splash_3',
      src: 'assets/audio/vo_splash_3.mp3',
      caption: 'MY HAT!! SAVE THE HAT!',
      speechText: 'My hat! Save the hat!',
    },
  ],
  frost: [
    {
      id: 'vo_frost_1',
      src: 'assets/audio/vo_frost_1.mp3',
      caption: 'BRRR! SHAKE IT OFF!',
      speechText: 'Brrr! Shake it off, shake it off!',
    },
  ],
};

export class AudioManager {
  private bgm: Howl | null = null;
  private sfx: Partial<Record<SfxName, Howl>> = {};
  private activeVoiceHowl: Howl | null = null;
  private lastVoiceIndex: Partial<Record<VoiceTauntCategory, number>> = {};
  private unlocked = false;
  private userMuted = false;
  private systemAudioEnabled = true;
  private systemPaused = false;
  private adMuted = false;
  private voiceEnabled = true;
  private bgmPlaying = false;
  private soundpack: SoundpackId = 'classic';

  private get muted(): boolean {
    return this.userMuted || !this.systemAudioEnabled || this.systemPaused || this.adMuted;
  }

  constructor() {
    this.bgm = new Howl({
      src: ['assets/audio/bgm_winter.mp3'],
      loop: true,
      volume: 0.30,
      preload: false,
    });

    const sfxPaths: Record<SfxName, { src: string; vol: number }> = {
      crack: { src: 'assets/audio/sfx_ice_crack.wav', vol: 0.95 },
      majorFracture: { src: 'assets/audio/sfx_major_fracture.wav', vol: 1.0 },
      groan: { src: 'assets/audio/sfx_ice_groan.wav', vol: 0.96 },
      creak: { src: 'assets/audio/sfx_ice_creak.wav', vol: 0.78 },
      wind: { src: 'assets/audio/sfx_wind_gust.wav', vol: 0.78 },
      splash: { src: 'assets/audio/sfx_splash.wav', vol: 0.9 },
      woah: { src: 'assets/audio/sfx_woah.wav', vol: 0.68 },
      chime: { src: 'assets/audio/sfx_chime.wav', vol: 0.62 },
      click: { src: 'assets/audio/sfx_click.wav', vol: 0.55 },
    };

    for (const [key, cfg] of Object.entries(sfxPaths) as [SfxName, { src: string; vol: number }][]) {
      this.sfx[key] = new Howl({
        src: [cfg.src],
        volume: cfg.vol,
        preload: true,
      });
    }

    // Initialize voice taunt Howls lazily so initial gameReady() is not delayed
    for (const list of Object.values(VOICE_TAUNTS)) {
      for (const entry of list) {
        entry.howl = new Howl({
          src: [entry.src],
          volume: 0.92,
          preload: false,
        });
      }
    }
  }

  public preloadDeferredAudio(): void {
    if (this.bgm && this.bgm.state() === 'unloaded') {
      this.bgm.load();
    }
    for (const list of Object.values(VOICE_TAUNTS)) {
      for (const entry of list) {
        if (entry.howl && entry.howl.state() === 'unloaded') {
          entry.howl.load();
        }
      }
    }
  }

  private configureListener(): void {
    try {
      Howler.pos(0, 0, 0);
      Howler.orientation(0, 0, -1, 0, 1, 0);
    } catch {
      // Ignore if spatial plugin unavailable
    }
  }

  private syncAudioOutputState(): void {
    const effectiveMuted = this.muted;
    Howler.mute(effectiveMuted);
    if (this.bgm) {
      this.bgm.mute(effectiveMuted);
    }
    if (effectiveMuted) {
      this.stopActiveVoice();
      if (this.systemPaused || this.adMuted || !this.systemAudioEnabled) {
        if (this.bgm && this.bgmPlaying) {
          try {
            this.bgm.pause();
          } catch {
            // Ignore pause errors
          }
        }
        if (Howler.ctx && Howler.ctx.state === 'running') {
          Howler.ctx.suspend().catch(() => {});
        }
      }
    } else if (this.unlocked) {
      if (Howler.ctx && Howler.ctx.state === 'suspended') {
        Howler.ctx.resume().catch(() => {});
      }
      if (this.bgm) {
        if (!this.bgmPlaying) {
          this.bgm.play();
          this.bgmPlaying = true;
        } else if (!this.bgm.playing()) {
          this.bgm.play();
        }
      }
    }
  }

  public unlockAndStartBgm(): void {
    this.preloadDeferredAudio();
    if (!this.unlocked) {
      this.unlocked = true;
      if (Howler.ctx && Howler.ctx.state === 'suspended' && !this.systemPaused && !this.adMuted && this.systemAudioEnabled) {
        Howler.ctx.resume().catch(() => {});
      }
      this.configureListener();
    }
    if (!this.muted && this.bgm && (!this.bgmPlaying || !this.bgm.playing())) {
      this.bgm.play();
      this.bgmPlaying = true;
    }
  }

  public setSystemAudioEnabled(enabled: boolean): void {
    this.systemAudioEnabled = Boolean(enabled);
    this.syncAudioOutputState();
  }

  public setSystemPaused(paused: boolean): void {
    this.systemPaused = Boolean(paused);
    this.syncAudioOutputState();
  }

  public setAdPlaying(playing: boolean): void {
    this.adMuted = Boolean(playing);
    this.syncAudioOutputState();
  }

  public setMuted(muted: boolean): void {
    this.userMuted = Boolean(muted);
    this.syncAudioOutputState();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.userMuted);
    if (!this.muted) {
      this.play('click');
    }
    return this.userMuted;
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = Boolean(enabled);
    if (!this.voiceEnabled) {
      this.stopActiveVoice();
    }
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public toggleVoiceEnabled(): boolean {
    this.setVoiceEnabled(!this.voiceEnabled);
    if (!this.muted) {
      this.play('click', 0.04);
    }
    return this.voiceEnabled;
  }

  public stopActiveVoice(): void {
    if (this.activeVoiceHowl) {
      try {
        this.activeVoiceHowl.stop();
      } catch {
        // Ignore stop errors
      }
      this.activeVoiceHowl = null;
    }
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // Ignore speechSynthesis errors
    }
  }

  public setSoundpack(pack: SoundpackId): void {
    this.soundpack = pack === 'retro8bit' || pack === 'cartoon' ? pack : 'classic';
  }

  public getSoundpack(): SoundpackId {
    return this.soundpack;
  }

  public playSoundpackPreview(pack: SoundpackId): void {
    if (this.muted || !this.unlocked) return;
    if (pack === 'classic') {
      this.play('chime', 0.04, 0.9);
    } else {
      playSoundpackPreviewCue(pack);
    }
  }

  public play(name: SfxName, rateJitter = 0.08, volumeScale = 1): void {
    this.playPositional(name, { rateJitter, volumeScale });
  }

  /**
   * Plays a sound effect with 3D spatial positioning via Howler's Web Audio
   * PannerNode (with stereo fallback), anchored relative to the player camera.
   */
  public playPositional(name: SfxName, opts: PositionalOptions = {}): void {
    if (this.muted || !this.unlocked) return;
    const { x = 0, y = 0, z = -1.2, rateJitter = 0.08, volumeScale = 1 } = opts;

    if (this.soundpack !== 'classic') {
      const pan = Math.max(-1, Math.min(1, x / 2.6));
      if (playSoundpackSfx(this.soundpack, name, pan, volumeScale)) {
        return;
      }
    }

    const sound = this.sfx[name];
    if (!sound) return;

    const id = sound.play();

    if (volumeScale !== 1) {
      const baseVol = sound.volume() as number;
      sound.volume(Math.max(0, Math.min(1, baseVol * volumeScale)), id);
    }

    if (rateJitter > 0) {
      const rate = 1 + (Math.random() * 2 - 1) * rateJitter;
      sound.rate(rate, id);
    }

    try {
      sound.pannerAttr(
        {
          panningModel: 'HRTF',
          distanceModel: 'inverse',
          refDistance: 1.8,
          rolloffFactor: 0.65,
          coneInnerAngle: 360,
          coneOuterAngle: 360,
          coneOuterGain: 0,
        },
        id,
      );
      sound.pos(x, y, z, id);
    } catch {
      try {
        sound.stereo(Math.max(-1, Math.min(1, x / 2.6)), id);
      } catch {
        // Ignore spatial errors in minimal audio contexts
      }
    }
  }

  /**
   * Plays a directional wind audio cue — softer upwind whistle during the
   * telegraph phase, and a fuller rushing gust when the wind hits.
   */
  public playWindCue(dir: -1 | 1, isTelegraph: boolean, strength: number): void {
    if (this.muted || !this.unlocked) return;
    // Wind blowing rightward (+1) originates from the left (-x) upwind edge
    const upwindX = -dir * (isTelegraph ? 3.2 : 1.5);
    if (isTelegraph) {
      this.playPositional('wind', {
        x: upwindX,
        y: 0.35,
        z: -1.4,
        rateJitter: 0.05,
        volumeScale: 0.48 + strength * 0.22,
      });
    } else {
      this.playPositional('wind', {
        x: upwindX,
        y: 0.2,
        z: -1.0,
        rateJitter: 0.08,
        volumeScale: Math.min(1.0, 0.85 + strength * 0.25),
      });
    }
  }

  /**
   * Plays a loud, punchy 3D positional ice fracture cue, layering our sharp
   * major fracture / crack sample with a procedural 3D sub-bass glacial groan.
   */
  public playStressFracture(side: -1 | 1, severity: number, isMajor: boolean): void {
    if (this.muted || !this.unlocked) return;
    const clampedSev = Math.max(0.25, Math.min(1, severity));
    const px = side * (2.3 + Math.random() * 0.7);
    const pz = -1.3 - Math.random() * 0.6;

    if (this.soundpack !== 'classic') {
      playSoundpackSfx(
        this.soundpack,
        isMajor ? 'majorFracture' : 'crack',
        Math.max(-1, Math.min(1, px / 2.6)),
        0.9 + clampedSev * 0.2,
      );
      return;
    }

    if (isMajor) {
      this.playPositional('majorFracture', {
        x: px,
        y: -0.7,
        z: pz,
        rateJitter: 0.08,
        volumeScale: 1.0,
      });
      // Layer crisp crack snap slightly offset for wide stereo fracture depth
      this.playPositional('crack', {
        x: px * 0.75,
        y: -0.5,
        z: pz + 0.2,
        rateJitter: 0.12,
        volumeScale: 0.82,
      });
      this.synth3DIceGroan(px, -0.85, pz, 0.85 + clampedSev * 0.35, 1.05);
    } else {
      this.playPositional('crack', {
        x: px,
        y: -0.6,
        z: pz,
        rateJitter: 0.12,
        volumeScale: 0.92 + clampedSev * 0.12,
      });
      this.synth3DIceGroan(px, -0.8, pz, 0.55 + clampedSev * 0.25, 0.72);
    }
  }

  /**
   * Plays a deep, resonant 3D positional ice sheet stress groan when the floe
   * is under heavy tilt load or has developed severe structural fractures.
   */
  public playIceGroan(side: number, intensity: number): void {
    if (this.muted || !this.unlocked) return;
    const clampedInt = Math.max(0.2, Math.min(1, intensity));
    const dir = side === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(side);
    const px = dir * (2.0 + clampedInt * 1.1);
    const pz = -1.1;

    if (this.soundpack !== 'classic') {
      playSoundpackSfx(
        this.soundpack,
        'groan',
        Math.max(-1, Math.min(1, px / 2.6)),
        0.75 + clampedInt * 0.3,
      );
      return;
    }

    this.playPositional('groan', {
      x: px,
      y: -0.8,
      z: pz,
      rateJitter: 0.07,
      volumeScale: Math.min(1.0, 0.72 + clampedInt * 0.35),
    });
    this.synth3DIceGroan(px, -0.9, pz, 0.5 + clampedInt * 0.45, 0.95);
  }

  /**
   * Plays a dramatic tip-over plunge cue: layered major ice fracture, heavy
   * lake splash, and a crisp procedural water-spray & crystalline ice scatter burst.
   */
  public playShatterSplash(tipSide: -1 | 1): void {
    if (this.muted || !this.unlocked) return;
    if (this.soundpack !== 'classic') {
      playSoundpackSfx(this.soundpack, 'splash', tipSide * 0.45, 1.0);
      return;
    }
    this.playStressFracture(tipSide, 1.0, true);
    this.playPositional('splash', {
      x: tipSide * 1.3,
      y: -1.0,
      z: -0.7,
      rateJitter: 0.05,
      volumeScale: 1.0,
    });
    this.play('woah', 0.06);
    this.synthSplashScatter(tipSide);
  }

  private synthSplashScatter(tipSide: -1 | 1): void {
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;

      // 1. Crisp white-noise foaming water spray burst
      const dur = 0.85;
      const bufSize = Math.floor(ctx.sampleRate * dur);
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.28));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1600, now);
      bandpass.frequency.exponentialRampToValueAtTime(480, now + dur);
      bandpass.Q.setValueAtTime(1.1, now);

      const sprayGain = ctx.createGain();
      sprayGain.gain.setValueAtTime(0.001, now);
      sprayGain.gain.linearRampToValueAtTime(0.28, now + 0.03);
      sprayGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(bandpass);
      bandpass.connect(sprayGain);
      sprayGain.connect(destination);
      noise.start(now);

      // 2. High crystalline ice shard clinks scattering outward
      const shardFreqs = [1760, 2240, 2680, 3120];
      for (let i = 0; i < shardFreqs.length; i++) {
        const t0 = now + 0.04 + i * 0.055;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(shardFreqs[i] + Math.random() * 220, t0);
        osc.frequency.exponentialRampToValueAtTime(shardFreqs[i] * 0.72, t0 + 0.14);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.075, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.15);

        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (pan) {
          pan.pan.setValueAtTime(Math.max(-1, Math.min(1, tipSide * 0.35 + (i - 1.5) * 0.35)), t0);
          osc.connect(g);
          g.connect(pan);
          pan.connect(destination);
        } else {
          osc.connect(g);
          g.connect(destination);
        }
        osc.start(t0);
        osc.stop(t0 + 0.17);
      }
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  /**
   * Procedural Web Audio 3D PannerNode sub-bass ice groan & hull resonance,
   * routed into Howler.masterGain so mute & unlock states stay synchronized.
   */
  private synth3DIceGroan(
    x: number,
    y: number,
    z: number,
    gainLevel: number,
    durationSec: number,
  ): void {
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;

      const panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 1.6;
      panner.rolloffFactor = 0.6;
      if (panner.positionX) {
        panner.positionX.setValueAtTime(x, now);
        panner.positionY.setValueAtTime(y, now);
        panner.positionZ.setValueAtTime(z, now);
      } else {
        panner.setPosition(x, y, z);
      }
      panner.connect(destination);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, now);
      filter.frequency.exponentialRampToValueAtTime(75, now + durationSec);
      filter.Q.setValueAtTime(4.8, now);
      filter.connect(panner);

      const env = ctx.createGain();
      const peak = Math.min(0.65, 0.28 * gainLevel);
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.07);
      env.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      env.connect(filter);

      // Deep bending sub-bass groan oscillator
      const oscSub = ctx.createOscillator();
      oscSub.type = 'sawtooth';
      const startFreq = 64 + Math.random() * 14;
      oscSub.frequency.setValueAtTime(startFreq, now);
      oscSub.frequency.exponentialRampToValueAtTime(34, now + durationSec);
      oscSub.connect(env);

      // Detuned resonant stress harmonic
      const oscHarm = ctx.createOscillator();
      oscHarm.type = 'triangle';
      oscHarm.frequency.setValueAtTime(startFreq * 1.52, now);
      oscHarm.frequency.exponentialRampToValueAtTime(51, now + durationSec);
      oscHarm.connect(env);

      oscSub.start(now);
      oscHarm.start(now);
      oscSub.stop(now + durationSec + 0.03);
      oscHarm.stop(now + durationSec + 0.03);
    } catch {
      // Ignore Web Audio node errors on restricted devices
    }
  }

  /**
   * Subtle crystalline wet-ice glaze shimmer when a slippery ice patch appears on the floe.
   */
  public playSlipperyCue(): void {
    if (this.muted || !this.unlocked) return;
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const freqs = [1180, 1560, 2090, 2640];
      for (let i = 0; i < freqs.length; i++) {
        const t0 = now + i * 0.055;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        const f = freqs[i] * (0.98 + Math.random() * 0.04);
        osc.frequency.setValueAtTime(f, t0);
        osc.frequency.exponentialRampToValueAtTime(f * 1.18, t0 + 0.24);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0008, t0);
        g.gain.linearRampToValueAtTime(0.055, t0 + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.28);

        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (pan) {
          pan.pan.setValueAtTime((i - 1.5) * 0.35, t0);
          osc.connect(g);
          g.connect(pan);
          pan.connect(destination);
        } else {
          osc.connect(g);
          g.connect(destination);
        }
        osc.start(t0);
        osc.stop(t0 + 0.30);
      }
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  /**
   * Penguin spectator GASP: startled chorus of upward-sweeping breathy penguin chirps
   * from the left and right snowy banks when the player nearly falls.
   */
  public playPenguinGasp(panBias = 0): void {
    if (this.muted || !this.unlocked) return;
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const voices = [
        { delay: 0.0, pan: -0.68, baseFreq: 490, peakFreq: 960, dur: 0.21, gain: 0.13 },
        { delay: 0.045, pan: 0.65, baseFreq: 560, peakFreq: 1120, dur: 0.19, gain: 0.12 },
        { delay: 0.09, pan: Math.max(-0.85, Math.min(0.85, panBias * 0.5)), baseFreq: 440, peakFreq: 860, dur: 0.22, gain: 0.10 },
      ];

      for (const v of voices) {
        const t0 = now + v.delay;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        const jitter = 0.94 + Math.random() * 0.12;
        osc.frequency.setValueAtTime(v.baseFreq * jitter, t0);
        osc.frequency.exponentialRampToValueAtTime(v.peakFreq * jitter, t0 + v.dur * 0.62);
        osc.frequency.exponentialRampToValueAtTime(v.peakFreq * 0.88 * jitter, t0 + v.dur);

        // Formant bandpass gives a cute beak-like vocal character
        const formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(1050 * jitter, t0);
        formant.frequency.linearRampToValueAtTime(1650 * jitter, t0 + v.dur);
        formant.Q.setValueAtTime(2.6, t0);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, t0);
        env.gain.linearRampToValueAtTime(v.gain, t0 + 0.035);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + v.dur);

        osc.connect(formant);
        formant.connect(env);
        this.connectPanned(ctx, env, destination, v.pan, t0);

        osc.start(t0);
        osc.stop(t0 + v.dur + 0.02);
      }

      // Soft airy intake breath puff layered underneath
      const puffDur = 0.24;
      const bufSize = Math.floor(ctx.sampleRate * puffDur);
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        const u = i / bufSize;
        data[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2100, now);
      hp.frequency.exponentialRampToValueAtTime(3400, now + puffDur);
      hp.Q.setValueAtTime(1.8, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.055, now + 0.07);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + puffDur);

      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(destination);
      noise.start(now);
    } catch {
      // Ignore Web Audio node errors on restricted devices
    }
  }

  /**
   * Penguin spectator CHEER: joyful chorus of rising harmonic penguin chirps & celebratory honks
   * when recovering from a near-fall, clearing a level, or hitting a score milestone.
   */
  public playPenguinCheer(intensity = 1.0): void {
    if (this.muted || !this.unlocked) return;
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const scale = Math.max(0.65, Math.min(1.25, intensity));
      // 5 lively staggered spectator penguins across both banks
      const calls = [
        { delay: 0.0, pan: -0.72, f0: 540, f1: 880, f2: 1120, dur: 0.22, gain: 0.11 },
        { delay: 0.06, pan: 0.70, f0: 620, f1: 980, f2: 1260, dur: 0.24, gain: 0.11 },
        { delay: 0.13, pan: -0.42, f0: 580, f1: 920, f2: 1180, dur: 0.20, gain: 0.10 },
        { delay: 0.20, pan: 0.45, f0: 680, f1: 1080, f2: 1380, dur: 0.26, gain: 0.11 },
        { delay: 0.29, pan: 0.0, f0: 600, f1: 1020, f2: 1320, dur: 0.28, gain: 0.10 },
      ];

      for (const c of calls) {
        const t0 = now + c.delay;
        const j = 0.95 + Math.random() * 0.10;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(c.f0 * j, t0);
        osc.frequency.exponentialRampToValueAtTime(c.f1 * j, t0 + c.dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(c.f2 * j, t0 + c.dur);

        // Quick celebratory vibrato LFO
        const vib = ctx.createOscillator();
        vib.type = 'sine';
        vib.frequency.setValueAtTime(24 + Math.random() * 8, t0);
        const vibGain = ctx.createGain();
        vibGain.gain.setValueAtTime(26, t0);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);

        const formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(1400 * j, t0);
        formant.frequency.linearRampToValueAtTime(2100 * j, t0 + c.dur);
        formant.Q.setValueAtTime(3.2, t0);

        const env = ctx.createGain();
        const peak = c.gain * scale;
        env.gain.setValueAtTime(0.001, t0);
        env.gain.linearRampToValueAtTime(peak, t0 + 0.03);
        env.gain.setValueAtTime(peak * 0.85, t0 + c.dur * 0.65);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + c.dur);

        osc.connect(formant);
        formant.connect(env);
        this.connectPanned(ctx, env, destination, c.pan, t0);

        osc.start(t0);
        vib.start(t0);
        osc.stop(t0 + c.dur + 0.02);
        vib.stop(t0 + c.dur + 0.02);
      }
    } catch {
      // Ignore Web Audio node errors on restricted devices
    }
  }

  /**
   * Penguin spectator LAUGH / CHUCKLE: playful staccato bouncing penguin giggles
   * when the player wobbles wildly or splashes into the freezing lake.
   */
  public playPenguinLaugh(intensity = 1.0): void {
    if (this.muted || !this.unlocked) return;
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const scale = Math.max(0.65, Math.min(1.25, intensity));
      // Two penguins chuckling in playful stereo dialogue ("heh-heh-heh-chirp!")
      const laughers = [
        { startOffset: 0.0, pan: -0.64, basePitch: 860, syllables: 4 },
        { startOffset: 0.14, pan: 0.66, basePitch: 1020, syllables: 4 },
      ];

      for (const l of laughers) {
        const j = 0.94 + Math.random() * 0.12;
        for (let s = 0; s < l.syllables; s++) {
          const t0 = now + l.startOffset + s * 0.105;
          const sylDur = 0.082;
          // Playful descending bouncy chuckle pitch per syllable, with a cheeky chirp on the last
          const pitchDrop = s === l.syllables - 1 ? 0.88 : 1.0 - s * 0.08;
          const startF = l.basePitch * pitchDrop * j;
          const endF = s === l.syllables - 1 ? startF * 1.24 : startF * 0.72;

          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(startF, t0);
          osc.frequency.exponentialRampToValueAtTime(endF, t0 + sylDur);

          // Add a bright harmonic overtone for comical penguin squawk-giggle texture
          const over = ctx.createOscillator();
          over.type = 'sawtooth';
          over.frequency.setValueAtTime(startF * 1.5, t0);
          over.frequency.exponentialRampToValueAtTime(endF * 1.5, t0 + sylDur);

          const overMix = ctx.createGain();
          overMix.gain.setValueAtTime(0.32, t0);

          const formant = ctx.createBiquadFilter();
          formant.type = 'bandpass';
          formant.frequency.setValueAtTime(1550 * j, t0);
          formant.Q.setValueAtTime(3.4, t0);

          const env = ctx.createGain();
          const peak = 0.115 * scale * (1 - s * 0.08);
          env.gain.setValueAtTime(0.001, t0);
          env.gain.linearRampToValueAtTime(peak, t0 + 0.014);
          env.gain.exponentialRampToValueAtTime(0.001, t0 + sylDur);

          osc.connect(formant);
          over.connect(overMix);
          overMix.connect(formant);
          formant.connect(env);
          this.connectPanned(ctx, env, destination, l.pan, t0);

          osc.start(t0);
          over.start(t0);
          osc.stop(t0 + sylDur + 0.015);
          over.stop(t0 + sylDur + 0.015);
        }
      }
    } catch {
      // Ignore Web Audio node errors on restricted devices
    }
  }

  /**
   * Plays an expressive custom voice taunt (pre-generated MP3 clip via Howler,
   * with a clean Web Speech API speechSynthesis fallback if audio isn't loaded yet).
   * Always returns the short comic caption string so the UI/Reaction Cam can display it.
   */
  public playVoiceTaunt(category: VoiceTauntCategory): string | null {
    const list = VOICE_TAUNTS[category];
    if (!list || list.length === 0) return null;

    let idx = Math.floor(Math.random() * list.length);
    if (list.length > 1 && idx === this.lastVoiceIndex[category]) {
      idx = (idx + 1) % list.length;
    }
    this.lastVoiceIndex[category] = idx;
    const entry = list[idx];

    if (this.muted || !this.voiceEnabled || !this.unlocked) {
      return entry.caption;
    }

    this.stopActiveVoice();

    if (entry.howl && entry.howl.state() === 'loaded') {
      try {
        this.activeVoiceHowl = entry.howl;
        const id = entry.howl.play();
        entry.howl.rate(0.97 + Math.random() * 0.07, id);
        return entry.caption;
      } catch {
        // Fall through to speechSynthesis fallback
      }
    }

    // Playful Web Speech API fallback when pre-generated voice isn't loaded yet
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(entry.speechText);
        utter.lang = 'en-US';
        utter.pitch = category === 'edge' ? 1.32 : category === 'splash' ? 1.18 : 1.24;
        utter.rate = category === 'edge' ? 1.22 : 1.12;
        utter.volume = 0.85;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utter);
      }
    } catch {
      // Ignore speechSynthesis errors on headless / restricted environments
    }

    return entry.caption;
  }

  /**
   * Comical terrified upward-swooping yelp ("Eek! / Yikes!") synthesized via formant-filtered Web Audio.
   */
  public playTerrifiedYelp(panSide = 0, intensity = 1.0): void {
    if (this.muted || !this.unlocked) return;
    if (this.soundpack !== 'classic') {
      playSoundpackSfx(this.soundpack, 'woah', panSide * 0.35, intensity);
      return;
    }
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const dur = 0.24 + intensity * 0.08;
      const scale = Math.max(0.55, Math.min(1.25, intensity));

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const base = 360 + Math.random() * 70;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 2.15, now + dur * 0.58);
      osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + dur);

      // Comical nervous vibrato
      const vib = ctx.createOscillator();
      vib.type = 'sine';
      vib.frequency.setValueAtTime(22 + Math.random() * 6, now);
      const vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(28, now);
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(1150, now);
      formant.frequency.exponentialRampToValueAtTime(2100, now + dur * 0.65);
      formant.Q.setValueAtTime(3.2, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.14 * scale, now + 0.025);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(formant);
      formant.connect(env);
      this.connectPanned(ctx, env, destination, panSide * 0.35, now);

      osc.start(now);
      vib.start(now);
      osc.stop(now + dur + 0.02);
      vib.stop(now + dur + 0.02);
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Panicked pitch-wobbling "whoa-oa-oa!" vocal cry when teetering right on the icy edge.
   */
  public playPanickedWhoaWobble(panSide = 0, intensity = 1.0): void {
    if (this.muted || !this.unlocked) return;
    if (this.soundpack !== 'classic') {
      playSoundpackSfx(this.soundpack, 'woah', panSide * 0.3, intensity);
      return;
    }
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const dur = 0.52;
      const scale = Math.max(0.55, Math.min(1.25, intensity));

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const startF = 290 + Math.random() * 45;
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(startF * 1.55, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(startF * 1.15, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(startF * 1.72, now + dur);

      // Strong comedic pitch wobble LFO ("whoa-oa-oa!")
      const wobble = ctx.createOscillator();
      wobble.type = 'sine';
      wobble.frequency.setValueAtTime(14.5, now);
      const wobbleDepth = ctx.createGain();
      wobbleDepth.gain.setValueAtTime(48, now);
      wobble.connect(wobbleDepth);
      wobbleDepth.connect(osc.frequency);

      // Vowel formant sweep ("oo" -> "oh" -> "aa")
      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(640, now);
      formant.frequency.linearRampToValueAtTime(1280, now + 0.28);
      formant.frequency.linearRampToValueAtTime(920, now + dur);
      formant.Q.setValueAtTime(2.8, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.18 * scale, now + 0.04);
      env.gain.setValueAtTime(0.15 * scale, now + dur * 0.72);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(formant);
      formant.connect(env);
      this.connectPanned(ctx, env, destination, panSide * 0.3, now);

      osc.start(now);
      wobble.start(now);
      osc.stop(now + dur + 0.02);
      wobble.stop(now + dur + 0.02);
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Rapid shivering breathy gasp ("Brrr-gasp!") when freezing frost or near-falls hit.
   */
  public playShiveringGasp(panSide = 0, intensity = 1.0): void {
    if (this.muted || !this.unlocked) return;
    if (this.soundpack !== 'classic') {
      playSoundpackSfx(this.soundpack, 'creak', panSide * 0.25, intensity);
      return;
    }
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const dur = 0.34;
      const scale = Math.max(0.55, Math.min(1.25, intensity));

      const bufSize = Math.floor(ctx.sampleRate * dur);
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        const t = i / ctx.sampleRate;
        const chatter = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 26);
        data[i] = (Math.random() * 2 - 1) * chatter * Math.sin((i / bufSize) * Math.PI);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(2900, now + dur);
      bp.Q.setValueAtTime(2.2, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.14 * scale, now + 0.05);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(bp);
      bp.connect(env);
      this.connectPanned(ctx, env, destination, panSide * 0.25, now);
      noise.start(now);
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Musical ascending crystalline shatter chime when breaking a Frost Shake-Off crystal!
   */
  public playCrystalShatter(clearedIndex: number, total: number): void {
    if (this.muted || !this.unlocked) return;
    if (this.soundpack !== 'classic' && playSoundpackCrystalShatter(this.soundpack, clearedIndex, total)) {
      return;
    }
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const step = Math.max(0, Math.min(total, clearedIndex));
      const baseFreq = 880 * Math.pow(1.12, step);
      const freqs = [baseFreq, baseFreq * 1.25, baseFreq * 1.5];

      for (let i = 0; i < freqs.length; i++) {
        const t0 = now + i * 0.028;
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i], t0);
        osc.frequency.exponentialRampToValueAtTime(freqs[i] * 1.08, t0 + 0.16);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.095 - i * 0.02, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.19);

        osc.connect(g);
        this.connectPanned(ctx, g, destination, (i - 1) * 0.35, t0);
        osc.start(t0);
        osc.stop(t0 + 0.21);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Chaotic Penguin Raid squawk chorus: cheeky, honky penguin raid alarm squawks
   * panned toward the side the raiders are waddling in from!
   */
  public playPenguinSquawk(panBias = 0, count = 2): void {
    if (this.muted || !this.unlocked) return;
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      const num = Math.max(1, Math.min(3, count));
      for (let i = 0; i < num; i++) {
        const t0 = now + i * 0.13 + Math.random() * 0.03;
        const dur = 0.17 + Math.random() * 0.05;
        const baseF = 520 + i * 95 + Math.random() * 80;

        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(baseF * 0.86, t0);
        osc.frequency.exponentialRampToValueAtTime(baseF * 1.38, t0 + dur * 0.35);
        osc.frequency.exponentialRampToValueAtTime(baseF * 0.78, t0 + dur);

        const formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(1350 + i * 180, t0);
        formant.frequency.linearRampToValueAtTime(1950 + i * 120, t0 + dur * 0.5);
        formant.frequency.linearRampToValueAtTime(1150, t0 + dur);
        formant.Q.setValueAtTime(3.6, t0);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.001, t0);
        env.gain.linearRampToValueAtTime(0.145, t0 + 0.02);
        env.gain.setValueAtTime(0.12, t0 + dur * 0.65);
        env.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        osc.connect(formant);
        formant.connect(env);
        const pan = Math.max(-0.9, Math.min(0.9, panBias * 0.65 + (i - 1) * 0.25));
        this.connectPanned(ctx, env, destination, pan, t0);

        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Comical rubbery bump + cheeky penguin honk when a raider penguin bumps or tugs the player's hat!
   */
  public playPenguinBump(panSide = 0): void {
    if (this.muted || !this.unlocked) return;
    const ctx = Howler.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      const now = ctx.currentTime;
      // Soft cartoonish "boink" thump
      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(210, now);
      thump.frequency.exponentialRampToValueAtTime(82, now + 0.14);

      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.001, now);
      tg.gain.linearRampToValueAtTime(0.24, now + 0.012);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

      thump.connect(tg);
      this.connectPanned(ctx, tg, destination, panSide * 0.45, now);
      thump.start(now);
      thump.stop(now + 0.18);

      // Cheeky high chirp right after the bump
      this.playPenguinSquawk(panSide, 1);
    } catch {
      // Ignore Web Audio errors
    }
  }

  /**
   * Viral Meme Soundboard synthesized Web Audio SFX:
   * - 'airhorn': punchy brassy MLG triple-stutter airhorn blast
   * - 'bruh': deep deadpan formant-filtered vocal "bruuuh" glide
   * - 'vine_boom': dramatic resonant sub-bass impact thud
   */
  public playMemeSound(sound: MemeSoundId): void {
    if (this.muted) return;
    if (!this.unlocked) {
      this.unlockAndStartBgm();
    }
    const ctx = Howler.ctx;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const destination: AudioNode = Howler.masterGain || ctx.destination;

    try {
      if (sound === 'airhorn') {
        this.synthMemeAirhorn(ctx, destination);
      } else if (sound === 'bruh') {
        this.synthMemeBruh(ctx, destination);
      } else if (sound === 'vine_boom') {
        this.synthMemeVineBoom(ctx, destination);
      }
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  private synthMemeAirhorn(ctx: AudioContext, destination: AudioNode): void {
    const now = ctx.currentTime;
    // Classic hype triple-stutter rhythm: bwa-bwa-bwaaaaah!
    const bursts: Array<{ start: number; dur: number; gain: number }> = [
      { start: 0.0, dur: 0.13, gain: 0.24 },
      { start: 0.16, dur: 0.13, gain: 0.26 },
      { start: 0.32, dur: 0.62, gain: 0.30 },
    ];
    const partials = [
      { freq: 478, weight: 0.38 },
      { freq: 486, weight: 0.34 },
      { freq: 718, weight: 0.24 },
      { freq: 956, weight: 0.18 },
    ];

    for (const b of bursts) {
      const t0 = now + b.start;
      const tEnd = t0 + b.dur;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1250, t0);
      filter.frequency.linearRampToValueAtTime(1650, t0 + 0.04);
      filter.frequency.linearRampToValueAtTime(1320, tEnd);
      filter.Q.setValueAtTime(1.5, t0);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, t0);
      env.gain.linearRampToValueAtTime(b.gain, t0 + 0.016);
      env.gain.setValueAtTime(b.gain * 0.92, tEnd - 0.045);
      env.gain.exponentialRampToValueAtTime(0.001, tEnd);

      filter.connect(env);
      env.connect(destination);

      for (const p of partials) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        // Slight brassy pitch scoop up into the horn blast
        osc.frequency.setValueAtTime(p.freq * 0.94, t0);
        osc.frequency.exponentialRampToValueAtTime(p.freq, t0 + 0.032);
        osc.frequency.setValueAtTime(p.freq * 1.006, tEnd);

        const g = ctx.createGain();
        g.gain.setValueAtTime(p.weight, t0);
        osc.connect(g);
        g.connect(filter);
        osc.start(t0);
        osc.stop(tEnd + 0.02);
      }
    }
  }

  private synthMemeBruh(ctx: AudioContext, destination: AudioNode): void {
    const now = ctx.currentTime;
    const dur = 0.56;

    // 1. Short soft plosive "b-" consonant burst
    const plosiveDur = 0.045;
    const pBufSize = Math.floor(ctx.sampleRate * plosiveDur);
    const pBuf = ctx.createBuffer(1, pBufSize, ctx.sampleRate);
    const pData = pBuf.getChannelData(0);
    for (let i = 0; i < pBufSize; i++) {
      pData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.015));
    }
    const plosive = ctx.createBufferSource();
    plosive.buffer = pBuf;
    const pFilter = ctx.createBiquadFilter();
    pFilter.type = 'lowpass';
    pFilter.frequency.setValueAtTime(420, now);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.22, now);
    plosive.connect(pFilter);
    pFilter.connect(pGain);
    pGain.connect(destination);
    plosive.start(now);

    // 2. Deep deadpan vocal carrier gliding down ("bruuuuh")
    const carrier = ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(126, now + 0.02);
    carrier.frequency.exponentialRampToValueAtTime(98, now + 0.14);
    carrier.frequency.exponentialRampToValueAtTime(79, now + dur);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(63, now + 0.02);
    sub.frequency.exponentialRampToValueAtTime(48, now + dur);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.32, now);

    // Dual vowel formants for "uh" vocal resonance
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(620, now + 0.02);
    f1.frequency.linearRampToValueAtTime(510, now + dur);
    f1.Q.setValueAtTime(4.2, now);

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1180, now + 0.02);
    f2.frequency.linearRampToValueAtTime(960, now + dur);
    f2.Q.setValueAtTime(5.0, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.46, now + 0.055);
    env.gain.setValueAtTime(0.40, now + 0.28);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    carrier.connect(f1);
    carrier.connect(f2);
    sub.connect(subGain);
    subGain.connect(f1);
    f1.connect(env);
    f2.connect(env);
    env.connect(destination);

    carrier.start(now + 0.015);
    sub.start(now + 0.015);
    carrier.stop(now + dur + 0.03);
    sub.stop(now + dur + 0.03);
  }

  private synthMemeVineBoom(ctx: AudioContext, destination: AudioNode): void {
    const now = ctx.currentTime;
    const dur = 0.88;

    // 1. Iconic deep sub-bass drop ("BOOOOOM!")
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(155, now);
    sub.frequency.exponentialRampToValueAtTime(46, now + 0.12);
    sub.frequency.exponentialRampToValueAtTime(32, now + dur);

    const subEnv = ctx.createGain();
    subEnv.gain.setValueAtTime(0.001, now);
    subEnv.gain.linearRampToValueAtTime(0.62, now + 0.012);
    subEnv.gain.exponentialRampToValueAtTime(0.001, now + dur);

    sub.connect(subEnv);
    subEnv.connect(destination);
    sub.start(now);
    sub.stop(now + dur + 0.03);

    // 2. Gritty low-mid harmonic punch
    const punch = ctx.createOscillator();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(220, now);
    punch.frequency.exponentialRampToValueAtTime(58, now + 0.22);

    const punchFilter = ctx.createBiquadFilter();
    punchFilter.type = 'lowpass';
    punchFilter.frequency.setValueAtTime(480, now);
    punchFilter.frequency.exponentialRampToValueAtTime(110, now + 0.45);

    const punchEnv = ctx.createGain();
    punchEnv.gain.setValueAtTime(0.001, now);
    punchEnv.gain.linearRampToValueAtTime(0.36, now + 0.01);
    punchEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    punch.connect(punchFilter);
    punchFilter.connect(punchEnv);
    punchEnv.connect(destination);
    punch.start(now);
    punch.stop(now + 0.5);

    // 3. Filtered impact transient noise thump
    const nDur = 0.28;
    const nSize = Math.floor(ctx.sampleRate * nDur);
    const nBuf = ctx.createBuffer(1, nSize, ctx.sampleRate);
    const nData = nBuf.getChannelData(0);
    for (let i = 0; i < nSize; i++) {
      nData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.055));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = nBuf;
    const nLp = ctx.createBiquadFilter();
    nLp.type = 'lowpass';
    nLp.frequency.setValueAtTime(620, now);
    nLp.frequency.exponentialRampToValueAtTime(120, now + nDur);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + nDur);

    noise.connect(nLp);
    nLp.connect(nGain);
    nGain.connect(destination);
    noise.start(now);
  }

  private connectPanned(
    ctx: AudioContext,
    source: AudioNode,
    destination: AudioNode,
    panValue: number,
    now: number,
  ): void {
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) {
      pan.pan.setValueAtTime(Math.max(-1, Math.min(1, panValue)), now);
      source.connect(pan);
      pan.connect(destination);
    } else {
      source.connect(destination);
    }
  }
}
