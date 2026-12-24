import { Howler } from 'howler';
import type { SoundpackId } from './types';
import type { SfxName } from './audio';

/**
 * Procedural Web Audio synthesizers for the alternate Soundpacks:
 * - 'retro8bit': crisp NES/arcade square waves, triangle arpeggios, and stepped noise
 * - 'cartoon': springy boings, slide whistles, rubber duck squeaks, bike honks, and comical splats
 *
 * All nodes route into Howler.masterGain so global mute & unlock states stay synchronized.
 */
function getCtxAndDest(): { ctx: AudioContext; dest: AudioNode; now: number } | null {
  const ctx = Howler.ctx;
  if (!ctx || ctx.state !== 'running') return null;
  const dest: AudioNode = Howler.masterGain || ctx.destination;
  return { ctx, dest, now: ctx.currentTime };
}

function connectPan(ctx: AudioContext, src: AudioNode, dest: AudioNode, panVal: number, now: number): void {
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan) {
    pan.pan.setValueAtTime(Math.max(-1, Math.min(1, panVal)), now);
    src.connect(pan);
    pan.connect(dest);
  } else {
    src.connect(dest);
  }
}

function createNoiseBuffer(ctx: AudioContext, durSec: number, stepped = false): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let held = 0;
  const stepN = stepped ? 12 : 1;
  for (let i = 0; i < len; i++) {
    if (i % stepN === 0) held = Math.random() * 2 - 1;
    data[i] = held;
  }
  return buf;
}

function play8BitArp(
  ctx: AudioContext,
  dest: AudioNode,
  now: number,
  freqs: number[],
  stepDur: number,
  gainPeak: number,
  wave: OscillatorType = 'square',
  panVal = 0,
): void {
  for (let i = 0; i < freqs.length; i++) {
    const t0 = now + i * stepDur;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freqs[i], t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + stepDur * 0.96);
    osc.connect(g);
    connectPan(ctx, g, dest, panVal, t0);
    osc.start(t0);
    osc.stop(t0 + stepDur + 0.01);
  }
}

export function playSoundpackSfx(
  pack: SoundpackId,
  name: SfxName,
  pan = 0,
  volumeScale = 1,
): boolean {
  if (pack === 'classic') return false;
  const env = getCtxAndDest();
  if (!env) return true;
  const { ctx, dest, now } = env;
  const vol = Math.max(0.2, Math.min(1.25, volumeScale));

  try {
    if (pack === 'retro8bit') {
      switch (name) {
        case 'click':
          play8BitArp(ctx, dest, now, [880, 1320], 0.032, 0.12 * vol, 'square', pan);
          break;
        case 'chime':
          play8BitArp(ctx, dest, now, [523.25, 659.25, 783.99, 1046.5], 0.062, 0.13 * vol, 'square', pan);
          break;
        case 'crack':
        case 'majorFracture': {
          const isMajor = name === 'majorFracture';
          const dur = isMajor ? 0.28 : 0.17;
          const noise = ctx.createBufferSource();
          noise.buffer = createNoiseBuffer(ctx, dur, true);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(isMajor ? 900 : 1400, now);
          bp.frequency.exponentialRampToValueAtTime(220, now + dur);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.24 * vol, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);
          noise.connect(bp);
          bp.connect(g);
          connectPan(ctx, g, dest, pan, now);
          noise.start(now);

          const osc = ctx.createOscillator();
          osc.type = 'square';
          osc.frequency.setValueAtTime(isMajor ? 340 : 520, now);
          osc.frequency.exponentialRampToValueAtTime(72, now + dur);
          const og = ctx.createGain();
          og.gain.setValueAtTime(0.16 * vol, now);
          og.gain.exponentialRampToValueAtTime(0.001, now + dur);
          osc.connect(og);
          connectPan(ctx, og, dest, pan, now);
          osc.start(now);
          osc.stop(now + dur + 0.02);
          break;
        }
        case 'groan':
        case 'creak': {
          const dur = name === 'groan' ? 0.36 : 0.2;
          const osc = ctx.createOscillator();
          osc.type = 'square';
          osc.frequency.setValueAtTime(name === 'groan' ? 128 : 260, now);
          osc.frequency.exponentialRampToValueAtTime(name === 'groan' ? 68 : 170, now + dur);
          const lfo = ctx.createOscillator();
          lfo.type = 'square';
          lfo.frequency.setValueAtTime(18, now);
          const lfoG = ctx.createGain();
          lfoG.gain.setValueAtTime(16, now);
          lfo.connect(lfoG);
          lfoG.connect(osc.frequency);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.11 * vol, now + 0.03);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);
          osc.connect(g);
          connectPan(ctx, g, dest, pan, now);
          osc.start(now);
          lfo.start(now);
          osc.stop(now + dur + 0.02);
          lfo.stop(now + dur + 0.02);
          break;
        }
        case 'wind': {
          const dur = 0.42;
          const noise = ctx.createBufferSource();
          noise.buffer = createNoiseBuffer(ctx, dur, true);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(420, now);
          bp.frequency.exponentialRampToValueAtTime(1700, now + dur * 0.5);
          bp.frequency.exponentialRampToValueAtTime(520, now + dur);
          bp.Q.setValueAtTime(2.6, now);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.18 * vol, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);
          noise.connect(bp);
          bp.connect(g);
          connectPan(ctx, g, dest, pan, now);
          noise.start(now);
          break;
        }
        case 'splash': {
          // Retro game-over downward arpeggio + 8-bit splash noise
          play8BitArp(ctx, dest, now, [587.33, 523.25, 440, 349.23, 261.63, 196], 0.075, 0.14 * vol, 'square', pan);
          const noise = ctx.createBufferSource();
          noise.buffer = createNoiseBuffer(ctx, 0.55, true);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(2200, now);
          lp.frequency.exponentialRampToValueAtTime(280, now + 0.55);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.22 * vol, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
          noise.connect(lp);
          lp.connect(g);
          connectPan(ctx, g, dest, pan, now);
          noise.start(now);
          break;
        }
        case 'woah':
          play8BitArp(ctx, dest, now, [440, 620, 480, 740, 520], 0.05, 0.12 * vol, 'square', pan);
          break;
      }
      return true;
    }

    if (pack === 'cartoon') {
      switch (name) {
        case 'click': {
          // Bouncy bubble pop
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(340, now);
          osc.frequency.exponentialRampToValueAtTime(920, now + 0.065);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.2 * vol, now + 0.012);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
          osc.connect(g);
          connectPan(ctx, g, dest, pan, now);
          osc.start(now);
          osc.stop(now + 0.085);
          break;
        }
        case 'chime': {
          // Zany cartoon xylophone + slide whistle "Ta-da!"
          const notes = [523.25, 659.25, 783.99, 1046.5];
          notes.forEach((f, idx) => {
            const t0 = now + idx * 0.055;
            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(f, t0);
            osc.frequency.exponentialRampToValueAtTime(f * 1.06, t0 + 0.14);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.18 * vol, t0);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
            osc.connect(g);
            connectPan(ctx, g, dest, pan, t0);
            osc.start(t0);
            osc.stop(t0 + 0.18);
          });
          break;
        }
        case 'crack':
        case 'majorFracture': {
          // Comical springy "BOING!" jaw-harp wobble
          const isMajor = name === 'majorFracture';
          const dur = isMajor ? 0.45 : 0.32;
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          const base = isMajor ? 145 : 195;
          osc.frequency.setValueAtTime(base, now);
          osc.frequency.exponentialRampToValueAtTime(base * 2.5, now + 0.11);
          osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + dur);

          const vib = ctx.createOscillator();
          vib.type = 'sine';
          vib.frequency.setValueAtTime(22, now);
          const vibG = ctx.createGain();
          vibG.gain.setValueAtTime(isMajor ? 65 : 42, now);
          vib.connect(vibG);
          vibG.connect(osc.frequency);

          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(950, now);
          bp.Q.setValueAtTime(3.2, now);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.24 * vol, now + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);

          osc.connect(bp);
          bp.connect(g);
          connectPan(ctx, g, dest, pan, now);
          osc.start(now);
          vib.start(now);
          osc.stop(now + dur + 0.02);
          vib.stop(now + dur + 0.02);
          break;
        }
        case 'groan':
        case 'creak': {
          // Rubber balloon squeak / honk
          const dur = 0.28;
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(390, now);
          osc.frequency.exponentialRampToValueAtTime(640, now + 0.12);
          osc.frequency.exponentialRampToValueAtTime(280, now + dur);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1100, now);
          bp.Q.setValueAtTime(4.5, now);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.18 * vol, now + 0.03);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);
          osc.connect(bp);
          bp.connect(g);
          connectPan(ctx, g, dest, pan, now);
          osc.start(now);
          osc.stop(now + dur + 0.02);
          break;
        }
        case 'wind': {
          // Cartoon slide whistle up-down whoosh!
          const dur = 0.44;
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(420, now);
          osc.frequency.exponentialRampToValueAtTime(1480, now + dur * 0.48);
          osc.frequency.exponentialRampToValueAtTime(560, now + dur);
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.17 * vol, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);
          osc.connect(g);
          connectPan(ctx, g, dest, pan, now);
          osc.start(now);
          osc.stop(now + dur + 0.02);
          break;
        }
        case 'splash': {
          // Classic cartoon falling slide-whistle + wet SPLAT + clown HONK!
          const whistle = ctx.createOscillator();
          whistle.type = 'sine';
          whistle.frequency.setValueAtTime(1520, now);
          whistle.frequency.exponentialRampToValueAtTime(220, now + 0.34);
          const wg = ctx.createGain();
          wg.gain.setValueAtTime(0.18 * vol, now);
          wg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
          whistle.connect(wg);
          connectPan(ctx, wg, dest, pan, now);
          whistle.start(now);
          whistle.stop(now + 0.38);

          // Wet splat noise at t+0.26s
          const splatT = now + 0.24;
          const noise = ctx.createBufferSource();
          noise.buffer = createNoiseBuffer(ctx, 0.28, false);
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(780, splatT);
          bp.frequency.exponentialRampToValueAtTime(190, splatT + 0.26);
          bp.Q.setValueAtTime(2.4, splatT);
          const sg = ctx.createGain();
          sg.gain.setValueAtTime(0.32 * vol, splatT);
          sg.gain.exponentialRampToValueAtTime(0.001, splatT + 0.28);
          noise.connect(bp);
          bp.connect(sg);
          connectPan(ctx, sg, dest, pan, splatT);
          noise.start(splatT);

          // Cheeky clown honk at t+0.38s
          const honkT = now + 0.36;
          const honk = ctx.createOscillator();
          honk.type = 'sawtooth';
          honk.frequency.setValueAtTime(310, honkT);
          honk.frequency.linearRampToValueAtTime(270, honkT + 0.16);
          const hbp = ctx.createBiquadFilter();
          hbp.type = 'bandpass';
          hbp.frequency.setValueAtTime(920, honkT);
          hbp.Q.setValueAtTime(4.0, honkT);
          const hg = ctx.createGain();
          hg.gain.setValueAtTime(0.001, honkT);
          hg.gain.linearRampToValueAtTime(0.22 * vol, honkT + 0.02);
          hg.gain.exponentialRampToValueAtTime(0.001, honkT + 0.18);
          honk.connect(hbp);
          hbp.connect(hg);
          connectPan(ctx, hg, dest, pan, honkT);
          honk.start(honkT);
          honk.stop(honkT + 0.2);
          break;
        }
        case 'woah': {
          // Bike horn double-honk ("HONK-HONK!")
          for (let i = 0; i < 2; i++) {
            const t0 = now + i * 0.14;
            const osc = ctx.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(340 + i * 35, t0);
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(980, t0);
            bp.Q.setValueAtTime(4.2, t0);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.001, t0);
            g.gain.linearRampToValueAtTime(0.2 * vol, t0 + 0.015);
            g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
            osc.connect(bp);
            bp.connect(g);
            connectPan(ctx, g, dest, pan, t0);
            osc.start(t0);
            osc.stop(t0 + 0.12);
          }
          break;
        }
      }
      return true;
    }
  } catch {
    // Ignore Web Audio errors on restricted devices
  }

  return true;
}

export function playSoundpackCrystalShatter(
  pack: SoundpackId,
  clearedIndex: number,
  total: number,
): boolean {
  if (pack === 'classic') return false;
  const env = getCtxAndDest();
  if (!env) return true;
  const { ctx, dest, now } = env;
  const step = Math.max(0, Math.min(total, clearedIndex));
  const base = 520 * Math.pow(1.13, step);

  try {
    if (pack === 'retro8bit') {
      play8BitArp(ctx, dest, now, [base, base * 1.5], 0.045, 0.14, 'square', 0);
      return true;
    }
    if (pack === 'cartoon') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * 0.7, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.16);
      return true;
    }
  } catch {
    // Ignore Web Audio errors
  }
  return true;
}

export function playSoundpackSlippery(pack: SoundpackId): boolean {
  if (pack === 'classic') return false;
  const env = getCtxAndDest();
  if (!env) return true;
  const { ctx, dest, now } = env;

  try {
    if (pack === 'retro8bit') {
      play8BitArp(ctx, dest, now, [784, 988, 1175, 1568, 1175], 0.04, 0.11, 'triangle', 0);
      return true;
    }
    if (pack === 'cartoon') {
      // Classic cartoon banana-peel slip whistle!
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(1750, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.34);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.2, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(g);
      g.connect(dest);
      osc.start(now);
      osc.stop(now + 0.38);
      return true;
    }
  } catch {
    // Ignore
  }
  return true;
}

export function playSoundpackPreviewCue(pack: SoundpackId): void {
  if (pack === 'retro8bit') {
    playSoundpackSfx('retro8bit', 'chime', 0, 1.0);
  } else if (pack === 'cartoon') {
    playSoundpackSfx('cartoon', 'crack', 0, 1.0);
  }
}
