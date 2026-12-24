import type { GameScreen, GraphicsQuality, PlayerState } from './types';

interface CrystalSpec {
  /** Which edge the crystal anchors to: 0=top, 1=right, 2=bottom, 3=left */
  edge: 0 | 1 | 2 | 3;
  /** Normalized position along the edge [0, 1] */
  t: number;
  /** Base length relative to min(w, h) */
  length: number;
  /** Width relative to length */
  widthRatio: number;
  /** Angle jitter in radians */
  angleOffset: number;
  /** Danger threshold at which this crystal starts creeping in [0.02, 0.52] */
  threshold: number;
  /** Number of side frost needles */
  branches: number;
  /** Shimmer phase */
  phase: number;
  /** Whether this is a corner anchor crystal (larger, appears earliest) */
  isCorner: boolean;
}

interface EncrustedCrystal {
  nx: number;
  ny: number;
  radius: number;
  rot: number;
  sides: number;
  phase: number;
}

interface CrystalShatterShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  life: number;
  maxLife: number;
}

interface ShatterShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
}

/**
 * Full-viewport 2D overlay canvas rendering:
 * 1. Animated frost vignette & creeping edge crystals during precarious balance
 * 2. Crisp radial & directional motion blur during extreme windstorms, swoops & close falls
 * 3. Large translucent encrusted frost crystals, progress rings & shatter bursts for Frost Shake-Off
 * 4. Subtle slow-motion cinema vignette & letterbox framing during Instant Replay
 * Works identically over both the 3D WebGL renderer and the 2D Canvas fallback.
 */
export class FrostOverlayRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private quality: GraphicsQuality = 'ultra8k';

  private elapsed = 0;
  private level = 0;
  private tiltBias = 0;
  private blurLevel = 0;
  private blurDir = 0;
  private replayBlend = 0;
  private wasClear = true;
  private crystals: CrystalSpec[] = [];

  // Frost Shake-Off mini-game visuals
  private encrustedSpecs: EncrustedCrystal[] = [
    { nx: 0.17, ny: 0.34, radius: 0.145, rot: -0.35, sides: 6, phase: 0.2 },
    { nx: 0.83, ny: 0.36, radius: 0.15, rot: 0.42, sides: 6, phase: 1.4 },
    { nx: 0.20, ny: 0.68, radius: 0.155, rot: 0.28, sides: 7, phase: 2.6 },
    { nx: 0.80, ny: 0.67, radius: 0.148, rot: -0.48, sides: 6, phase: 3.8 },
    { nx: 0.37, ny: 0.50, radius: 0.135, rot: 0.14, sides: 6, phase: 4.9 },
    { nx: 0.63, ny: 0.52, radius: 0.138, rot: -0.22, sides: 7, phase: 5.7 },
  ];
  private shakeActive = false;
  private shakeRemaining = 0;
  private shakeTotal = 6;
  private shakeProgress = 0;
  private shakeImpulse = 0;
  private shakeAppear = 0;
  private prevShakeRemaining = 0;
  private shatterShards: CrystalShatterShard[] = [];
  private shatterRings: ShatterShockRing[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.buildCrystalSpecs();
    const w = Math.max(1, window.innerWidth || 800);
    const h = Math.max(1, window.innerHeight || 600);
    this.resize(w, h);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.quality = quality;
  }

  private buildCrystalSpecs(): void {
    // Deterministic pseudo-random generator for consistent, art-directed edge framing
    let seed = 13379;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const specs: CrystalSpec[] = [];

    // 1. Dense corner clusters (appear first when balance gets shaky)
    const cornerConfigs: Array<{ edge: 0 | 1 | 2 | 3; t: number; angle: number }> = [
      // Top-left corner
      { edge: 0, t: 0.02, angle: 0.35 },
      { edge: 0, t: 0.07, angle: 0.15 },
      { edge: 3, t: 0.03, angle: -0.35 },
      { edge: 3, t: 0.10, angle: -0.15 },
      // Top-right corner
      { edge: 0, t: 0.98, angle: -0.35 },
      { edge: 0, t: 0.93, angle: -0.15 },
      { edge: 1, t: 0.03, angle: 0.35 },
      { edge: 1, t: 0.10, angle: 0.15 },
      // Bottom-left corner
      { edge: 2, t: 0.02, angle: -0.35 },
      { edge: 2, t: 0.08, angle: -0.15 },
      { edge: 3, t: 0.97, angle: 0.35 },
      { edge: 3, t: 0.89, angle: 0.15 },
      // Bottom-right corner
      { edge: 2, t: 0.98, angle: 0.35 },
      { edge: 2, t: 0.92, angle: 0.15 },
      { edge: 1, t: 0.97, angle: -0.35 },
      { edge: 1, t: 0.89, angle: -0.15 },
    ];

    for (const c of cornerConfigs) {
      specs.push({
        edge: c.edge,
        t: c.t,
        length: 0.13 + rand() * 0.09,
        widthRatio: 0.22 + rand() * 0.10,
        angleOffset: c.angle + (rand() - 0.5) * 0.22,
        threshold: 0.02 + rand() * 0.14,
        branches: 2 + Math.floor(rand() * 2),
        phase: rand() * Math.PI * 2,
        isCorner: true,
      });
    }

    // 2. Left & right edge crystals (creep inward heavily as tipping worsens)
    for (const edge of [1, 3] as const) {
      const count = 9;
      for (let i = 0; i < count; i++) {
        const t = 0.14 + (i / (count - 1)) * 0.72 + (rand() - 0.5) * 0.04;
        const distFromCorner = Math.min(t, 1 - t);
        specs.push({
          edge,
          t: Math.max(0.06, Math.min(0.94, t)),
          length: 0.08 + rand() * 0.085,
          widthRatio: 0.20 + rand() * 0.11,
          angleOffset: (rand() - 0.5) * 0.55,
          threshold: 0.10 + distFromCorner * 0.55 + rand() * 0.12,
          branches: 1 + Math.floor(rand() * 3),
          phase: rand() * Math.PI * 2,
          isCorner: false,
        });
      }
    }

    // 3. Top & bottom edge frost spikes (stay compact so HUD stays legible)
    for (const edge of [0, 2] as const) {
      const count = 7;
      for (let i = 0; i < count; i++) {
        const t = 0.15 + (i / (count - 1)) * 0.70 + (rand() - 0.5) * 0.04;
        const distFromCorner = Math.min(t, 1 - t);
        specs.push({
          edge,
          t: Math.max(0.08, Math.min(0.92, t)),
          length: 0.06 + rand() * 0.055,
          widthRatio: 0.22 + rand() * 0.10,
          angleOffset: (rand() - 0.5) * 0.5,
          threshold: 0.22 + distFromCorner * 0.58 + rand() * 0.12,
          branches: 1 + Math.floor(rand() * 2),
          phase: rand() * Math.PI * 2,
          isCorner: false,
        });
      }
    }

    this.crystals = specs;
  }

  private spawnCrystalShatter(spec: EncrustedCrystal): void {
    const cx = spec.nx * this.width;
    const cy = spec.ny * this.height;
    const minDim = Math.min(this.width, this.height);
    const shardCount = this.quality === 'ultra8k' ? 18 : 10;
    for (let i = 0; i < shardCount; i++) {
      const ang = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const spd = (190 + Math.random() * 360) * (minDim / 720);
      const maxLife = 0.55 + Math.random() * 0.45;
      this.shatterShards.push({
        x: cx + (Math.random() - 0.5) * 28,
        y: cy + (Math.random() - 0.5) * 28,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 95,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        size: (11 + Math.random() * 18) * (minDim / 720),
        life: maxLife,
        maxLife,
      });
    }
    this.shatterRings.push({
      x: cx,
      y: cy,
      radius: spec.radius * minDim * 0.45,
      maxRadius: spec.radius * minDim * 1.95,
      life: 0.42,
      maxLife: 0.42,
    });
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.wasClear = false;
  }

  public update(dt: number, player: PlayerState, screen: GameScreen, replayActive = false): void {
    this.elapsed += dt;

    let target = 0;
    if (screen === 'playing') {
      target = Math.max(0, Math.min(1, player.frostDanger));
    } else if (screen === 'gameover') {
      target = replayActive ? 0.35 : 0.85;
    }

    const rate = target > this.level ? 7.5 : 3.2;
    const alpha = 1 - Math.exp(-rate * dt);
    this.level += (target - this.level) * alpha;
    if (this.level < 0.005 && target === 0) {
      this.level = 0;
    }

    const replayTarget = replayActive ? 1 : 0;
    this.replayBlend += (replayTarget - this.replayBlend) * Math.min(1, dt * 6.5);
    if (this.replayBlend < 0.005 && replayTarget === 0) this.replayBlend = 0;

    const biasTarget = screen === 'playing' ? player.tilt : 0;
    this.tiltBias += (biasTarget - this.tiltBias) * Math.min(1, dt * 8);

    // Smooth radial/directional motion blur state
    const blurTarget = screen === 'playing' ? Math.max(0, Math.min(1, player.motionBlurIntensity)) : 0;
    const blurRate = blurTarget > this.blurLevel ? 9.0 : 4.2;
    this.blurLevel += (blurTarget - this.blurLevel) * (1 - Math.exp(-blurRate * dt));
    if (this.blurLevel < 0.005 && blurTarget === 0) this.blurLevel = 0;
    const dirTarget = screen === 'playing' ? player.motionBlurDir : 0;
    this.blurDir += (dirTarget - this.blurDir) * Math.min(1, dt * 8);

    // Frost Shake-Off encrusted crystals & shatter bursts
    const fs = player.frostShake;
    const wasActive = this.shakeActive;
    this.shakeActive = screen === 'playing' && fs.active;
    this.shakeTotal = Math.max(1, fs.crystalsTotal);
    this.shakeRemaining = this.shakeActive ? fs.crystalsRemaining : 0;
    this.shakeProgress = fs.progress;
    this.shakeImpulse = fs.shakeImpulse;

    if (this.shakeActive) {
      this.shakeAppear = Math.min(1, this.shakeAppear + dt * 5.2);
      if (wasActive && this.shakeRemaining < this.prevShakeRemaining) {
        for (let idx = this.shakeRemaining; idx < this.prevShakeRemaining; idx++) {
          const spec = this.encrustedSpecs[idx % this.encrustedSpecs.length];
          if (spec) this.spawnCrystalShatter(spec);
        }
      }
      this.prevShakeRemaining = this.shakeRemaining;
    } else {
      if (wasActive && fs.completed && this.prevShakeRemaining > 0) {
        for (let idx = 0; idx < this.prevShakeRemaining; idx++) {
          const spec = this.encrustedSpecs[idx % this.encrustedSpecs.length];
          if (spec) this.spawnCrystalShatter(spec);
        }
      }
      this.shakeAppear = Math.max(0, this.shakeAppear - dt * 5.5);
      this.prevShakeRemaining = 0;
    }

    for (let i = this.shatterShards.length - 1; i >= 0; i--) {
      const sh = this.shatterShards[i];
      sh.life -= dt;
      sh.vy += 820 * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.rot += sh.vrot * dt;
      if (sh.life <= 0) {
        this.shatterShards.splice(i, 1);
      }
    }

    for (let i = this.shatterRings.length - 1; i >= 0; i--) {
      const ring = this.shatterRings[i];
      ring.life -= dt;
      const u = 1 - Math.max(0, ring.life / ring.maxLife);
      ring.radius = ring.maxRadius * (0.25 + 0.75 * (1 - Math.pow(1 - u, 3)));
      if (ring.life <= 0) {
        this.shatterRings.splice(i, 1);
      }
    }
  }

  public render(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;

    const hasMotionBlur = this.blurLevel > 0.015;
    const hasFrostEdge = this.level > 0.006;
    const hasShakeCrystals = this.shakeAppear > 0.01 && this.shakeRemaining > 0;
    const hasShards = this.shatterShards.length > 0 || this.shatterRings.length > 0;
    const hasReplay = this.replayBlend > 0.01;

    if (!hasFrostEdge && !hasMotionBlur && !hasShakeCrystals && !hasShards && !hasReplay) {
      if (!this.wasClear) {
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        this.wasClear = true;
      }
      return;
    }

    this.wasClear = false;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 0. Crisp Radial & Directional Motion Blur (extreme windstorms, close falls, camera swoops)
    if (hasMotionBlur) {
      this.drawMotionBlur(ctx, w, h);
    }

    if (hasFrostEdge) {

    const lvl = this.level;
    // Urgent icy heartbeat pulse when danger is high
    const pulse = lvl > 0.45 ? 1 + Math.sin(this.elapsed * (6.5 + lvl * 5.5)) * 0.09 * lvl : 1;
    const effective = Math.min(1.12, lvl * pulse);
    const minDim = Math.min(w, h);

    // 1. Radial icy frost vignette around the viewport perimeter
    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.05;
    const innerR = outerR * (0.68 - Math.min(0.28, effective * 0.25));

    const vig = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(186, 236, 255, 0)');
    vig.addColorStop(0.55, `rgba(125, 211, 252, ${(effective * 0.22).toFixed(3)})`);
    vig.addColorStop(0.84, `rgba(186, 240, 255, ${(effective * 0.46).toFixed(3)})`);
    vig.addColorStop(1, `rgba(240, 252, 255, ${(Math.min(0.78, effective * 0.68)).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // 2. Directional tipping-side frost surge (heavier ice creep on the side you're falling toward)
    const sideMag = Math.abs(this.tiltBias);
    if (sideMag > 0.35) {
      const sideStrength = Math.min(1, (sideMag - 0.35) / 0.65) * effective;
      const bandW = w * (0.14 + sideStrength * 0.14);
      const isRight = this.tiltBias > 0;
      const sideGrad = isRight
        ? ctx.createLinearGradient(w, 0, w - bandW, 0)
        : ctx.createLinearGradient(0, 0, bandW, 0);
      sideGrad.addColorStop(0, `rgba(224, 249, 255, ${(sideStrength * 0.55).toFixed(3)})`);
      sideGrad.addColorStop(0.5, `rgba(56, 189, 248, ${(sideStrength * 0.24).toFixed(3)})`);
      sideGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = sideGrad;
      ctx.fillRect(isRight ? w - bandW : 0, 0, bandW, h);
    }

    // 3. Creeping crystalline ice formations & frost dendrites along screen edges
    for (const c of this.crystals) {
      // Boost crystals on the side the player is tipping toward
      let localLevel = effective;
      if (c.edge === 1 && this.tiltBias > 0.25) {
        localLevel = Math.min(1.18, localLevel + this.tiltBias * 0.28);
      } else if (c.edge === 3 && this.tiltBias < -0.25) {
        localLevel = Math.min(1.18, localLevel + -this.tiltBias * 0.28);
      }

      if (localLevel <= c.threshold) continue;
      const grow = Math.min(1, (localLevel - c.threshold) / Math.max(0.18, 0.92 - c.threshold));
      // Smooth ease-out cubic growth
      const easeGrow = 1 - Math.pow(1 - grow, 3);
      if (easeGrow <= 0.02) continue;

      let ox = 0;
      let oy = 0;
      let baseAngle = 0;
      if (c.edge === 0) {
        ox = c.t * w;
        oy = -4;
        baseAngle = Math.PI * 0.5;
      } else if (c.edge === 1) {
        ox = w + 4;
        oy = c.t * h;
        baseAngle = Math.PI;
      } else if (c.edge === 2) {
        ox = c.t * w;
        oy = h + 4;
        baseAngle = -Math.PI * 0.5;
      } else {
        ox = -4;
        oy = c.t * h;
        baseAngle = 0;
      }

      const len = c.length * minDim * (0.35 + easeGrow * 0.95);
      const halfW = len * c.widthRatio;
      const shimmer = 0.78 + 0.22 * Math.sin(this.elapsed * 4.5 + c.phase);
      const alpha = Math.min(0.88, easeGrow * (c.isCorner ? 0.82 : 0.68) * shimmer);

      this.drawIceCrystal(ctx, ox, oy, baseAngle + c.angleOffset, len, halfW, c.branches, alpha);
    }

    // 4. Subtle sparkling frost dust flecks near the rim when danger is extreme
    if (lvl > 0.52) {
      const dustAlpha = Math.min(0.7, (lvl - 0.52) * 1.4);
      ctx.fillStyle = `rgba(255, 255, 255, ${dustAlpha.toFixed(2)})`;
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2 + this.elapsed * 0.12;
        const rimFrac = 0.82 + 0.14 * Math.sin(i * 3.7 + this.elapsed * 2.1);
        const px = cx + Math.cos(angle) * (w * 0.5) * rimFrac;
        const py = cy + Math.sin(angle) * (h * 0.5) * rimFrac;
        const r = (1.5 + (i % 3) * 1.1) * (0.5 + 0.5 * Math.sin(this.elapsed * 7 + i * 2.3));
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    } // end if (hasFrostEdge)

    // 5. Large translucent encrusted frost crystals for Frost Shake-Off bonus mini-game
    if (hasShakeCrystals) {
      this.drawEncrustedShakeCrystals(ctx, w, h);
    }

    // 6. Shattering crystal shard particles & shockwave rings
    if (hasShards) {
      this.drawShatterShards(ctx);
    }

    // 7. Subtle Slow-Motion Instant Replay cinema vignette & framing bars
    if (hasReplay) {
      this.drawReplayCinemaFrame(ctx, w, h);
    }

    ctx.restore();
  }

  private drawReplayCinemaFrame(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const b = Math.max(0, Math.min(1, this.replayBlend));
    const barH = Math.round(Math.min(34, h * 0.048) * b);
    ctx.save();
    // Subtle translucent letterbox bars for broadcast instant-replay feel
    ctx.fillStyle = `rgba(6, 18, 36, ${(0.58 * b).toFixed(3)})`;
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);

    // Subtle cool broadcast vignette rim
    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.04;
    const vig = ctx.createRadialGradient(cx, cy, outerR * 0.55, cx, cy, outerR);
    vig.addColorStop(0, 'rgba(56, 189, 248, 0)');
    vig.addColorStop(1, `rgba(7, 24, 48, ${(0.34 * b).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  private drawMotionBlur(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const b = Math.min(1, this.blurLevel);
    const dir = this.blurDir;
    const absDir = Math.min(1, Math.abs(dir));
    const cx = w * 0.5;
    const cy = h * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.08;
    const isUltra = this.quality === 'ultra8k';

    ctx.save();

    // 1. Peripheral radial zoom-blur speed streaks (strong during close falls, swoops & storms)
    const radialCount = isUltra ? 42 : 20;
    ctx.lineCap = 'round';
    for (let i = 0; i < radialCount; i++) {
      const baseAngle = (i / radialCount) * Math.PI * 2;
      const jitter = Math.sin(i * 12.9898 + Math.floor(this.elapsed * 22) * 0.13) * 0.045;
      const ang = baseAngle + jitter;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      const innerFrac = 0.52 - b * 0.14 + (i % 3) * 0.055;
      const x1 = cx + cosA * outerR * innerFrac;
      const y1 = cy + sinA * outerR * innerFrac;
      const x2 = cx + cosA * outerR * 1.04;
      const y2 = cy + sinA * outerR * 1.04;
      const streakAlpha = b * (isUltra ? 0.34 : 0.28) * (0.55 + 0.45 * Math.sin(this.elapsed * 18 + i * 1.7));

      const grad = ctx.createLinearGradient(x1, y1, x2, y2);
      grad.addColorStop(0, 'rgba(224, 247, 255, 0)');
      grad.addColorStop(0.55, `rgba(186, 236, 255, ${(streakAlpha * 0.65).toFixed(3)})`);
      grad.addColorStop(1, `rgba(255, 255, 255, ${streakAlpha.toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = (isUltra ? 2.4 : 2.8) + b * 2.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // 2. Directional horizontal gale motion-blur smears when an extreme windstorm or lateral swoop hits
    if (absDir > 0.12) {
      const dirSign = dir >= 0 ? 1 : -1;
      const dirStrength = b * absDir;
      const lineCount = isUltra ? 26 : 12;
      for (let i = 0; i < lineCount; i++) {
        const yNorm = ((i + 0.5) / lineCount) + Math.sin(i * 7.3 + this.elapsed * 5.2) * 0.02;
        const py = yNorm * h;
        const speed = 1.45 + (i % 4) * 0.42;
        const phase = ((this.elapsed * speed * dirSign + i * 0.37) % 1 + 1) % 1;
        const len = w * (0.14 + dirStrength * 0.24) * (0.7 + (i % 3) * 0.2);
        const xStart = phase * (w + len) - len * 0.5;
        const xEnd = xStart + dirSign * len;
        const alpha = dirStrength * (isUltra ? 0.36 : 0.3) * (0.5 + 0.5 * Math.sin(i * 3.1 + this.elapsed * 14));

        const lGrad = ctx.createLinearGradient(xStart, py, xEnd, py);
        lGrad.addColorStop(0, 'rgba(240, 252, 255, 0)');
        lGrad.addColorStop(0.45, `rgba(210, 245, 255, ${alpha.toFixed(3)})`);
        lGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = lGrad;
        ctx.lineWidth = 2.0 + dirStrength * 3.5;
        ctx.beginPath();
        ctx.moveTo(xStart, py);
        ctx.lineTo(xEnd, py + dirSign * 3);
        ctx.stroke();
      }
    }

    // 3. Soft radial speed-tunnel vignette to sell high-velocity focus
    const tunnel = ctx.createRadialGradient(cx, cy, outerR * (0.48 - b * 0.1), cx, cy, outerR);
    tunnel.addColorStop(0, 'rgba(200, 240, 255, 0)');
    tunnel.addColorStop(0.76, `rgba(125, 211, 252, ${(b * 0.12).toFixed(3)})`);
    tunnel.addColorStop(1, `rgba(14, 116, 144, ${(b * 0.28).toFixed(3)})`);
    ctx.fillStyle = tunnel;
    ctx.fillRect(0, 0, w, h);

    ctx.restore();
  }

  private drawEncrustedShakeCrystals(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const minDim = Math.min(w, h);
    const appear = this.shakeAppear;
    const jiggleAmt = this.shakeImpulse * 16 + Math.sin(this.elapsed * 24) * (1.2 + this.shakeProgress * 3.2);

    ctx.save();
    // Subtle icy screen glaze while crystals encrust the viewport
    const glazeAlpha = appear * (0.10 + (this.shakeRemaining / this.shakeTotal) * 0.16);
    ctx.fillStyle = `rgba(186, 240, 255, ${glazeAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < this.shakeRemaining; i++) {
      const spec = this.encrustedSpecs[i % this.encrustedSpecs.length];
      const isNextTarget = i === this.shakeRemaining - 1;
      const crackFrac = isNextTarget ? this.shakeProgress : 0;
      const jitterX = Math.sin(this.elapsed * 42 + spec.phase) * jiggleAmt * (isNextTarget ? 1.35 : 0.75);
      const jitterY = Math.cos(this.elapsed * 37 + spec.phase) * jiggleAmt * (isNextTarget ? 1.15 : 0.65);

      const cx = spec.nx * w + jitterX;
      const cy = spec.ny * h + jitterY;
      const r = spec.radius * minDim * (0.72 + appear * 0.34) * (1 + (isNextTarget ? this.shakeImpulse * 0.08 : 0));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(spec.rot + Math.sin(this.elapsed * 18 + spec.phase) * this.shakeImpulse * 0.12);

      // Large translucent faceted frost crystal polygon
      const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.08, 0, 0, r * 1.1);
      grad.addColorStop(0, `rgba(255, 255, 255, ${(0.84 * appear).toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(165, 236, 255, ${(0.64 * appear).toFixed(3)})`);
      grad.addColorStop(0.85, `rgba(56, 189, 248, ${(0.44 * appear).toFixed(3)})`);
      grad.addColorStop(1, `rgba(14, 165, 233, ${(0.22 * appear).toFixed(3)})`);

      ctx.beginPath();
      for (let s = 0; s < spec.sides; s++) {
        const a = (s / spec.sides) * Math.PI * 2;
        const spoke = s % 2 === 0 ? r * 1.05 : r * 0.68;
        const px = Math.cos(a) * spoke;
        const py = Math.sin(a) * spoke;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Crisp specular white/cyan border
      ctx.strokeStyle = isNextTarget
        ? `rgba(254, 240, 138, ${(0.95 * appear).toFixed(3)})`
        : `rgba(224, 249, 255, ${(0.88 * appear).toFixed(3)})`;
      ctx.lineWidth = isNextTarget ? 3.2 : 2.2;
      ctx.stroke();

      // Internal crystalline facet ridges
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.65 * appear).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      for (let s = 0; s < spec.sides; s += 2) {
        const a = (s / spec.sides) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
        ctx.stroke();
      }

      // Fracture lines growing across the active crystal as player shakes!
      if (crackFrac > 0.08) {
        ctx.strokeStyle = `rgba(11, 37, 69, ${(0.85 * appear).toFixed(3)})`;
        ctx.lineWidth = 2.4;
        const crackLines = Math.min(5, Math.ceil(crackFrac * 5));
        for (let k = 0; k < crackLines; k++) {
          const ca = (k / 5) * Math.PI * 2 + 0.4;
          const clen = r * (0.35 + crackFrac * 0.62);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ca + 0.14) * clen * 0.55, Math.sin(ca + 0.14) * clen * 0.55);
          ctx.lineTo(Math.cos(ca) * clen, Math.sin(ca) * clen);
          ctx.stroke();
        }
      }

      // Golden target progress ring around the active crystal being shaken
      if (isNextTarget) {
        const ringR = r * 1.12;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.32 * appear).toFixed(3)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();

        if (crackFrac > 0.02) {
          ctx.strokeStyle = `rgba(253, 224, 71, ${(0.96 * appear).toFixed(3)})`;
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.min(1, crackFrac));
          ctx.stroke();
        }
      }

      ctx.restore();
    }
    ctx.restore();
  }

  private drawShatterShards(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const ring of this.shatterRings) {
      const alpha = Math.max(0, Math.min(1, ring.life / ring.maxLife));
      ctx.save();
      ctx.strokeStyle = `rgba(224, 249, 255, ${(alpha * 0.92).toFixed(3)})`;
      ctx.lineWidth = 2.5 + alpha * 5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    for (const sh of this.shatterShards) {
      const alpha = Math.max(0, Math.min(1, sh.life / sh.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.fillStyle = '#e0f7ff';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-sh.size, 0);
      ctx.lineTo(-sh.size * 0.25, -sh.size * 0.55);
      ctx.lineTo(sh.size, -sh.size * 0.12);
      ctx.lineTo(sh.size * 0.28, sh.size * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawIceCrystal(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    angle: number,
    len: number,
    halfW: number,
    branches: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(angle);

    // Main faceted crystal spear
    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, `rgba(235, 252, 255, ${(alpha * 0.95).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(147, 224, 255, ${(alpha * 0.72).toFixed(3)})`);
    grad.addColorStop(1, `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(3)})`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -halfW * 0.95);
    ctx.lineTo(len * 0.62, -halfW * 0.42);
    ctx.lineTo(len, 0);
    ctx.lineTo(len * 0.62, halfW * 0.42);
    ctx.lineTo(0, halfW * 0.95);
    ctx.closePath();
    ctx.fill();

    // Bright crystalline specular ridge along the upper facet
    ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.95).toFixed(3)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // Crisp arctic cyan outline
    ctx.strokeStyle = `rgba(56, 189, 248, ${(alpha * 0.55).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -halfW * 0.95);
    ctx.lineTo(len * 0.62, -halfW * 0.42);
    ctx.lineTo(len, 0);
    ctx.lineTo(len * 0.62, halfW * 0.42);
    ctx.lineTo(0, halfW * 0.95);
    ctx.stroke();

    // Branching frost needles (fern-like ice dendrites)
    ctx.strokeStyle = `rgba(240, 252, 255, ${(alpha * 0.85).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    for (let b = 1; b <= branches; b++) {
      const frac = 0.26 + (b / (branches + 1)) * 0.52;
      const bx = len * frac;
      const blen = len * (0.34 - frac * 0.18);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + blen * 0.72, side * blen * 0.68);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}
