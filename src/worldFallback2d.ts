import type { GraphicsQuality, HatId, PlayerState, ReplayFrame } from './types';

export interface IWinterWorld {
  readonly canvas: HTMLCanvasElement;
  readonly mode: 'webgl' | 'canvas2d';
  addSuddenCrack(side: -1 | 1): void;
  triggerShatter(tipSide: number): void;
  triggerPenguinCheer(): void;
  triggerRaiderSplash?(floeX: number, floeZ: number): void;
  triggerSlipperyBurst?(): void;
  triggerAuroraBurst?(duration?: number): void;
  triggerCameraSwoop?(dir?: -1 | 1, intensity?: number): void;
  setGraphicsQuality?(quality: GraphicsQuality): void;
  setReplayMode?(
    active: boolean,
    frame: ReplayFrame | null,
    progress: number,
    tipSide: -1 | 1,
    hatId: HatId,
  ): void;
  reset(): void;
  update(dt: number, player: PlayerState, isGameOver: boolean): void;
  render(): void;
  resize(width: number, height: number): void;
  dispose?(): void;
}

interface CrackSegment2D {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

interface Shard2D {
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

interface SplashDrop2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  isFoam: boolean;
  life: number;
  maxLife: number;
}

interface SwirlFlake2D {
  cx: number;
  cy: number;
  angle: number;
  radius: number;
  radialSpeed: number;
  angularSpeed: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

interface SnowFlake2D {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

interface WindStreak2D {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

/**
 * Playable 2D Canvas fallback renderer for environments where WebGL2 is unavailable
 * or cannot initialize. Mirrors the first-person winter wonderland framing, cracks,
 * flailing mittens, boots, penguins, snow, wind gusts, and shatter plunge.
 */
export class WinterWorld2D implements IWinterWorld {
  public readonly canvas: HTMLCanvasElement;
  public readonly mode = 'canvas2d' as const;

  private ctx: CanvasRenderingContext2D | null;
  private width = 1280;
  private height = 720;
  private dpr = 1;

  private elapsed = 0;
  private cameraJolt = 0;
  private joltDir = 1;
  private swoopImpulse = 0;
  private swoopDir = 1;
  private smoothZoom = 1.0;
  private fallProgress = 0;
  private shattered = false;
  private penguinExcitement = 0;
  private penguinCheerTimer = 0;
  private penguinTumbleProgress = 0;
  private replayActive = false;
  private replayPrevShattered = false;
  private replayProgress = 0;

  private lastPlayer: PlayerState | null = null;
  private lastGameOver = false;

  private cracks: CrackSegment2D[] = [];
  private shards: Shard2D[] = [];
  private splashDrops: SplashDrop2D[] = [];
  private swirlFlakes: SwirlFlake2D[] = [];
  private snow: SnowFlake2D[] = [];
  private windStreaks: WindStreak2D[] = [];
  private clouds = [
    { x: 0.14, y: 0.14, s: 1.0, speed: 0.008 },
    { x: 0.52, y: 0.1, s: 1.25, speed: 0.006 },
    { x: 0.84, y: 0.16, s: 0.9, speed: 0.01 },
  ];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    for (let i = 0; i < 120; i++) {
      this.snow.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.5 + Math.random() * 2.8,
        speed: 0.09 + Math.random() * 0.14,
        phase: Math.random() * Math.PI * 2,
      });
    }
    for (let i = 0; i < 28; i++) {
      this.windStreaks.push({
        x: Math.random(),
        y: 0.08 + Math.random() * 0.82,
        len: 0.07 + Math.random() * 0.12,
        speed: 0.85 + Math.random() * 0.95,
        alpha: 0.35 + Math.random() * 0.45,
      });
    }
    const w = Math.max(1, canvas.parentElement?.clientWidth || window.innerWidth || 800);
    const h = Math.max(1, canvas.parentElement?.clientHeight || window.innerHeight || 600);
    this.resize(w, h);
  }

  public setReplayMode(
    active: boolean,
    frame: ReplayFrame | null,
    progress: number,
    tipSide: -1 | 1,
    _hatId: HatId,
  ): void {
    this.replayActive = active;
    this.replayProgress = progress;
    if (!active || !frame) {
      this.replayPrevShattered = false;
      return;
    }
    if (frame.shattered && !this.replayPrevShattered) {
      this.shattered = false;
      this.triggerShatter(tipSide);
    } else if (!frame.shattered && this.replayPrevShattered) {
      this.shattered = false;
      this.fallProgress = 0;
      this.penguinTumbleProgress = 0;
      this.shards = [];
      this.splashDrops = [];
      this.swirlFlakes = [];
    }
    this.replayPrevShattered = frame.shattered;
    this.shattered = frame.shattered;
    this.fallProgress = frame.fallProgress;
    this.smoothZoom = 1.06 + progress * 0.08;
  }

  public triggerPenguinCheer(): void {
    this.penguinCheerTimer = 2.0;
    this.penguinExcitement = 1.0;
  }

  public triggerRaiderSplash(floeX: number, _floeZ: number): void {
    const dir = floeX >= 0 ? 1 : -1;
    const ox = 0.5 + dir * 0.26;
    const oy = 0.74;
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI * (0.18 + Math.random() * 0.64);
      const speed = 0.18 + Math.random() * 0.42;
      const maxLife = 0.65 + Math.random() * 0.45;
      this.splashDrops.push({
        x: ox + (Math.random() - 0.5) * 0.1,
        y: oy,
        vx: Math.cos(ang) * speed + dir * 0.06,
        vy: Math.sin(ang) * speed - 0.1,
        r: 3 + Math.random() * 5,
        isFoam: i % 2 === 0,
        life: maxLife,
        maxLife,
      });
    }
  }

  public triggerCameraSwoop(dir: -1 | 1 = 1, intensity = 1.0): void {
    this.swoopDir = dir;
    this.swoopImpulse = Math.min(1.5, Math.max(this.swoopImpulse, intensity));
    this.cameraJolt = Math.min(1.3, Math.max(this.cameraJolt, 0.7 * intensity));
    this.joltDir = dir;
  }

  public addSuddenCrack(side: -1 | 1): void {
    this.cameraJolt = 1.0;
    this.joltDir = side;
    this.penguinExcitement = 1.0;

    // Normalized coordinates on the foreground ice floe ellipse: x in [-1, 1], y in [-1, 1]
    const startAngle =
      side > 0
        ? -Math.PI * 0.24 + (Math.random() - 0.5) * 0.4
        : -Math.PI * 0.76 + (Math.random() - 0.5) * 0.4;

    const addBranch = (
      sx: number,
      sy: number,
      angle: number,
      len: number,
      w: number,
      depth: number,
    ) => {
      const segs = 4;
      let cx = sx;
      let cy = sy;
      let a = angle;
      for (let i = 0; i < segs; i++) {
        const segLen = (len / segs) * (0.85 + Math.random() * 0.3);
        a += (Math.random() - 0.5) * 0.45;
        const nx = cx + Math.cos(a) * segLen;
        const ny = cy + Math.sin(a) * segLen;
        if (Math.hypot(nx, ny) > 0.98) break;
        const segW = w * (1 - (i / segs) * 0.4);
        this.cracks.push({ x1: cx, y1: cy, x2: nx, y2: ny, width: segW });
        if (depth > 0 && i >= 1 && i <= 2) {
          const bSide = i % 2 === 0 ? 1 : -1;
          addBranch(nx, ny, a + bSide * (0.55 + Math.random() * 0.35), len * 0.55, segW * 0.65, depth - 1);
        }
        cx = nx;
        cy = ny;
      }
    };

    const sx = Math.cos(startAngle) * 0.92;
    const sy = Math.sin(startAngle) * 0.85;
    addBranch(sx, sy, startAngle + Math.PI + (Math.random() - 0.5) * 0.25, 1.15, 7.5, 1);

    this.spawnShards(7, 0.5 + side * 0.22, 0.72, 0.26);
  }

  public triggerShatter(tipSide: number): void {
    if (this.shattered) return;
    this.shattered = true;
    this.fallProgress = 0;
    this.penguinTumbleProgress = 0;

    const ox = 0.5 + tipSide * 0.06;
    const oy = 0.76;

    // 1. Tumbling faceted ice shards
    this.spawnShards(34, ox, oy, 0.68);

    // 2. High-impact water droplets & white foam spray erupting upward/outward
    for (let i = 0; i < 48; i++) {
      const ang = -Math.PI * (0.12 + Math.random() * 0.76);
      const speed = 0.28 + Math.random() * 0.72;
      const maxLife = 0.9 + Math.random() * 0.9;
      this.splashDrops.push({
        x: ox + (Math.random() - 0.5) * 0.22,
        y: oy + (Math.random() - 0.5) * 0.06,
        vx: Math.cos(ang) * speed * 1.15 + tipSide * 0.08,
        vy: Math.sin(ang) * speed * 1.35 - 0.14,
        r: 4 + Math.random() * 9,
        isFoam: i % 2 === 0,
        life: maxLife,
        maxLife,
      });
    }

    // 3. Swirling snowflake vortex around the impact zone
    for (let i = 0; i < 54; i++) {
      const maxLife = 1.6 + Math.random() * 1.1;
      this.swirlFlakes.push({
        cx: ox,
        cy: oy - 0.04,
        angle: (i / 54) * Math.PI * 2 + Math.random() * 0.5,
        radius: 0.02 + Math.random() * 0.08,
        radialSpeed: 0.12 + Math.random() * 0.26,
        angularSpeed: (i % 2 === 0 ? 1 : -1) * (3.2 + Math.random() * 3.4),
        vy: -0.09 - Math.random() * 0.2,
        r: 2.5 + Math.random() * 4.2,
        life: maxLife,
        maxLife,
      });
    }
  }

  private spawnShards(count: number, nx: number, ny: number, spread: number): void {
    for (let i = 0; i < count; i++) {
      const maxLife = 2.0 + Math.random() * 0.8;
      this.shards.push({
        x: nx + (Math.random() - 0.5) * 0.28,
        y: ny + (Math.random() - 0.5) * 0.1,
        vx: (Math.random() - 0.5) * spread * 2.4,
        vy: -0.32 - Math.random() * 0.65,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        size: 10 + Math.random() * 22,
        life: maxLife,
        maxLife,
      });
    }
  }

  public reset(): void {
    this.shattered = false;
    this.fallProgress = 0;
    this.cameraJolt = 0;
    this.swoopImpulse = 0;
    this.smoothZoom = 1.0;
    this.penguinExcitement = 0;
    this.penguinCheerTimer = 0;
    this.penguinTumbleProgress = 0;
    this.cracks = [];
    this.shards = [];
    this.splashDrops = [];
    this.swirlFlakes = [];
  }

  public update(dt: number, player: PlayerState, isGameOver: boolean): void {
    this.elapsed += dt;
    this.cameraJolt = Math.max(0, this.cameraJolt - dt * 3.8);
    this.swoopImpulse = Math.max(0, this.swoopImpulse - dt * 1.9);
    this.penguinExcitement = Math.max(0, this.penguinExcitement - dt * 0.9);
    this.penguinCheerTimer = Math.max(0, this.penguinCheerTimer - dt);
    this.lastPlayer = player;
    this.lastGameOver = isGameOver;

    const normDanger = Math.min(1, Math.abs(player.tilt) / Math.max(0.65, player.safeBalanceLimit || 1));
    const closeFall = Math.max(0, (normDanger - 0.58) / 0.42);
    const stormBoost = player.isExtremeWindstorm ? Math.abs(player.windForce) : 0;
    const targetZoom = 1.0 + closeFall * 0.06 + stormBoost * 0.055 + this.swoopImpulse * 0.045;
    this.smoothZoom += (targetZoom - this.smoothZoom) * Math.min(1, dt * 6.5);

    if (isGameOver) {
      this.fallProgress = Math.min(1, this.fallProgress + dt * 1.55);
      this.penguinTumbleProgress = Math.min(1, this.penguinTumbleProgress + dt * 2.1);
    }

    const cloudWind = player.windForce * 0.045;
    for (const c of this.clouds) {
      c.x += (c.speed + cloudWind) * dt;
      if (c.x > 1.18) c.x = -0.18;
      if (c.x < -0.18) c.x = 1.18;
    }

    const isTelegraph = player.windPhase === 'telegraph';
    const telegraphVis = isTelegraph ? player.windWarning * 0.42 : 0;
    const effectiveWindDir = player.windDir !== 0 ? player.windDir : Math.sign(player.windForce);
    const gustMag = Math.max(Math.abs(player.windForce), telegraphVis);
    const visualWind =
      Math.abs(player.windForce) >= telegraphVis
        ? player.windForce
        : effectiveWindDir * telegraphVis;

    const windX = visualWind * 1.05;
    for (const f of this.snow) {
      f.x += (windX + Math.sin(this.elapsed * 1.5 + f.phase) * 0.02) * dt;
      f.y += (f.speed + gustMag * 0.09) * dt;
      if (f.y > 1.04) {
        f.y = -0.04;
        f.x = Math.random();
      }
      if (f.x > 1.04) f.x -= 1.08;
      if (f.x < -0.04) f.x += 1.08;
    }

    if (gustMag > 0.06 && effectiveWindDir !== 0) {
      const dir = effectiveWindDir;
      for (const ws of this.windStreaks) {
        ws.x += dir * ws.speed * (0.65 + gustMag * 1.75) * dt;
        ws.y += Math.sin(this.elapsed * 5 + ws.speed * 4) * 0.015 * dt;
        if (ws.x > 1.25) {
          ws.x = -0.25;
          ws.y = 0.08 + Math.random() * 0.82;
        } else if (ws.x < -0.25) {
          ws.x = 1.25;
          ws.y = 0.08 + Math.random() * 0.82;
        }
      }
    }

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.life -= dt;
      s.vy += 1.45 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vrot * dt;
      if (s.life <= 0 || s.y > 1.25) {
        this.shards.splice(i, 1);
      }
    }

    for (let i = this.splashDrops.length - 1; i >= 0; i--) {
      const d = this.splashDrops[i];
      d.life -= dt;
      d.vy += 1.95 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.life <= 0 || d.y > 1.22) {
        this.splashDrops.splice(i, 1);
      }
    }

    for (let i = this.swirlFlakes.length - 1; i >= 0; i--) {
      const f = this.swirlFlakes[i];
      f.life -= dt;
      f.angle += f.angularSpeed * dt;
      f.radius += f.radialSpeed * dt;
      f.cy += f.vy * dt;
      if (f.life <= 0) {
        this.swirlFlakes.splice(i, 1);
      }
    }
  }

  public render(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    const player = this.lastPlayer;
    const tilt = player?.tilt ?? 0;
    const danger = Math.min(1, Math.abs(tilt));

    const buoyY = Math.sin(this.elapsed * 2.1) * 5;
    const joltRoll = Math.sin(this.cameraJolt * 26) * this.cameraJolt * 0.08 * this.joltDir;
    const joltY = Math.sin(this.cameraJolt * 32) * this.cameraJolt * 8;
    const swoopRoll = Math.sin(this.swoopImpulse * Math.PI) * this.swoopImpulse * 0.08 * this.swoopDir;
    const microShakeX =
      (this.swoopImpulse * 6 + (player?.isExtremeWindstorm ? Math.abs(player.windForce) * 5 : 0)) *
      Math.sin(this.elapsed * 45);
    const easeFall = this.fallProgress * this.fallProgress;
    const tipDir = tilt >= 0 ? 1 : -1;

    const camRoll = this.lastGameOver
      ? -tilt * 0.45 - tipDir * easeFall * 0.45
      : -tilt * 0.36 + joltRoll + swoopRoll;
    const horizonY = h * 0.46 + buoyY + joltY - (this.lastGameOver ? easeFall * h * 0.35 : 0);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Sky backdrop (fills even rotated corners)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, '#38b6ff');
    skyGrad.addColorStop(0.45, '#9be2ff');
    skyGrad.addColorStop(1, '#1792d6');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // World-space camera tilt + cinematic swoop zoom transform
    ctx.save();
    ctx.translate(w * 0.5 + microShakeX, h * 0.55);
    ctx.scale(this.smoothZoom, this.smoothZoom);
    ctx.rotate(camRoll);
    ctx.translate(-w * 0.5 - tilt * w * 0.06, -h * 0.55);

    const pad = Math.max(w, h) * 0.35;

    // Sky fill in world coords
    const worldSky = ctx.createLinearGradient(0, -pad, 0, horizonY);
    worldSky.addColorStop(0, '#2fa4f5');
    worldSky.addColorStop(0.65, '#88dbff');
    worldSky.addColorStop(1, '#dcf6ff');
    ctx.fillStyle = worldSky;
    ctx.fillRect(-pad, -pad, w + pad * 2, horizonY + pad + 4);

    // Bright winter sun
    ctx.fillStyle = '#fffce6';
    ctx.beginPath();
    ctx.arc(w * 0.78, horizonY - h * 0.28, Math.min(w, h) * 0.055, 0, Math.PI * 2);
    ctx.fill();

    // Drifting low-poly clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (const c of this.clouds) {
      const cx = c.x * w;
      const cy = horizonY - h * (0.28 - c.y * 0.4);
      const r = Math.min(w, h) * 0.032 * c.s;
      ctx.beginPath();
      ctx.arc(cx - r * 1.1, cy, r * 0.8, 0, Math.PI * 2);
      ctx.arc(cx, cy - r * 0.35, r * 1.05, 0, Math.PI * 2);
      ctx.arc(cx + r * 1.15, cy, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Distant alpine ice mountains
    this.drawMountains(ctx, w, h, horizonY);

    // 3. Snowy shoreline & pine trees
    ctx.fillStyle = '#e8f7ff';
    ctx.fillRect(-pad, horizonY - 12, w + pad * 2, 22);
    this.drawPineTrees(ctx, w, h, horizonY);

    // 4. Arctic lake water with subtle animated wave bands
    const waterGrad = ctx.createLinearGradient(0, horizonY, 0, h + pad);
    waterGrad.addColorStop(0, '#1aa3e8');
    waterGrad.addColorStop(0.5, '#127fc2');
    waterGrad.addColorStop(1, '#0b5c94');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(-pad, horizonY + 4, w + pad * 2, h - horizonY + pad);

    ctx.strokeStyle = 'rgba(186, 238, 255, 0.35)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const wy = horizonY + 24 + i * ((h - horizonY) * 0.13);
      const shift = Math.sin(this.elapsed * 1.8 + i * 1.3) * 18;
      ctx.beginPath();
      ctx.moveTo(-pad + shift, wy);
      for (let x = -pad; x <= w + pad; x += 64) {
        ctx.lineTo(x + shift, wy + Math.sin(x * 0.025 + this.elapsed * 2 + i) * 4);
      }
      ctx.stroke();
    }

    // 5. Snowy shoreline banks & cute waddling penguin spectators!
    const pScale = Math.min(w, h) * 0.072;
    this.drawPenguinBank(ctx, w * 0.14, horizonY + h * 0.09, pScale, [
      { ox: -0.45, phase: 0.0, tumbleDir: -1 },
      { ox: 0.45, phase: 1.7, tumbleDir: 1 },
    ], player);
    this.drawPenguinBank(ctx, w * 0.86, horizonY + h * 0.085, pScale, [
      { ox: -0.42, phase: 2.6, tumbleDir: -1 },
      { ox: 0.46, phase: 4.1, tumbleDir: 1 },
    ], player);

    // 6. Hero Floating Ice Floe + Cracks + Boots
    if (!this.shattered) {
      this.drawHeroFloe(ctx, w, h, horizonY, tilt);
    } else {
      // Dual expanding water ripple rings on shatter
      const ringAlpha = Math.max(0, 0.9 * (1 - this.fallProgress * 0.82));
      if (ringAlpha > 0.01) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${ringAlpha.toFixed(2)})`;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.ellipse(
          w * 0.5,
          h * 0.74,
          (42 + this.fallProgress * 240) * (w / 1280),
          (18 + this.fallProgress * 95) * (h / 720),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();

        ctx.strokeStyle = `rgba(186, 230, 253, ${(ringAlpha * 0.72).toFixed(2)})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(
          w * 0.5,
          h * 0.74,
          (88 + this.fallProgress * 330) * (w / 1280),
          (34 + this.fallProgress * 130) * (h / 720),
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
    }

    // 7a. Water splash droplets & foam spray
    for (const d of this.splashDrops) {
      const alpha = Math.max(0, Math.min(1, d.life / d.maxLife));
      const r = d.r * (0.45 + alpha * 0.65);
      ctx.fillStyle = d.isFoam
        ? `rgba(248, 253, 255, ${(alpha * 0.92).toFixed(2)})`
        : `rgba(125, 211, 252, ${(alpha * 0.88).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(d.x * w, d.y * h, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7b. Flying faceted ice shards
    for (const s of this.shards) {
      const alpha = Math.max(0, Math.min(1, s.life / Math.max(0.1, s.maxLife * 0.45)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x * w, s.y * h);
      ctx.rotate(s.rot);
      ctx.fillStyle = '#e0f7ff';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-s.size, 0);
      ctx.lineTo(-s.size * 0.3, -s.size * 0.58);
      ctx.lineTo(s.size, -s.size * 0.12);
      ctx.lineTo(s.size * 0.25, s.size * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Shaded crystalline facet
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.moveTo(-s.size, 0);
      ctx.lineTo(s.size, -s.size * 0.12);
      ctx.lineTo(s.size * 0.25, s.size * 0.56);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 7c. Swirling snowflake vortex around impact zone
    for (const f of this.swirlFlakes) {
      const alpha = Math.max(0, Math.min(1, f.life / f.maxLife));
      const fx = (f.cx + Math.cos(f.angle) * f.radius) * w;
      const fy = (f.cy + Math.sin(f.angle) * f.radius * 0.48) * h;
      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.95).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore(); // end world tilt transform

    // 8. First-person flailing mittens (attached to camera space)
    this.drawMittens(ctx, w, h, tilt, danger);

    // 9. Falling snow particles (stretch into diagonal dashes during telegraph & wind gusts)
    const windForce = player?.windForce ?? 0;
    const isTelegraph = player?.windPhase === 'telegraph';
    const telegraphVis = isTelegraph ? (player?.windWarning ?? 0) * 0.42 : 0;
    const effectiveWindDir = (player?.windDir ?? 0) !== 0 ? (player?.windDir ?? 0) : Math.sign(windForce);
    const gustMag = Math.min(1, Math.max(Math.abs(windForce), telegraphVis));
    const visualWind =
      Math.abs(windForce) >= telegraphVis
        ? windForce
        : effectiveWindDir * telegraphVis;

    if (gustMag > 0.18) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineCap = 'round';
      for (const f of this.snow) {
        const sx = f.x * w;
        const sy = f.y * h;
        const dx = visualWind * (12 + f.r * 5);
        const dy = 4 + f.r * 1.4;
        ctx.lineWidth = Math.max(1.4, f.r * 0.8);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - dx, sy - dy);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      for (const f of this.snow) {
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 9b. Dramatic blowing wind gust streaks + subtle upwind frosted edge wash
    if (gustMag > 0.08 && effectiveWindDir !== 0) {
      const windDir = effectiveWindDir;
      ctx.save();
      ctx.lineCap = 'round';
      for (const ws of this.windStreaks) {
        const x1 = ws.x * w;
        const y1 = ws.y * h;
        const len = ws.len * w * (0.5 + gustMag * 1.0);
        const alpha = isTelegraph
          ? Math.min(0.45, ws.alpha * (0.25 + (player?.windWarning ?? 0) * 0.5))
          : Math.min(0.84, ws.alpha * gustMag * 1.18);
        ctx.strokeStyle = `rgba(224, 247, 255, ${alpha.toFixed(2)})`;
        ctx.lineWidth = (isTelegraph ? 1.6 : 2.2) + gustMag * 1.8;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - windDir * len, y1 + 4);
        ctx.stroke();
      }

      // Soft icy wind wash from the upwind screen edge
      const washW = w * 0.22;
      const edgeGrad =
        windDir > 0
          ? ctx.createLinearGradient(0, 0, washW, 0)
          : ctx.createLinearGradient(w, 0, w - washW, 0);
      edgeGrad.addColorStop(0, `rgba(186, 230, 253, ${(gustMag * 0.34).toFixed(2)})`);
      edgeGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(windDir > 0 ? 0 : w - washW, 0, washW, h);
      ctx.restore();
    }

    // 10. Cold icy water vignette when plunging into water
    if (this.lastGameOver && this.fallProgress > 0.2) {
      const alpha = Math.min(0.45, (this.fallProgress - 0.2) * 0.6);
      ctx.fillStyle = `rgba(12, 74, 110, ${alpha.toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawMountains(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number): void {
    const peaks = [
      { x: 0.06, baseW: 0.28, peakH: 0.34 },
      { x: 0.38, baseW: 0.32, peakH: 0.42 },
      { x: 0.68, baseW: 0.3, peakH: 0.36 },
      { x: 0.94, baseW: 0.26, peakH: 0.3 },
    ];
    for (const p of peaks) {
      const cx = p.x * w;
      const bw = p.baseW * w;
      const ph = p.peakH * h;
      // Lit left face
      ctx.fillStyle = '#e4f6ff';
      ctx.beginPath();
      ctx.moveTo(cx, horizonY - ph);
      ctx.lineTo(cx - bw * 0.55, horizonY);
      ctx.lineTo(cx + bw * 0.08, horizonY);
      ctx.closePath();
      ctx.fill();
      // Shaded right face
      ctx.fillStyle = '#b9e3f7';
      ctx.beginPath();
      ctx.moveTo(cx, horizonY - ph);
      ctx.lineTo(cx + bw * 0.08, horizonY);
      ctx.lineTo(cx + bw * 0.55, horizonY);
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawPineTrees(ctx: CanvasRenderingContext2D, w: number, h: number, horizonY: number): void {
    const trees = [0.08, 0.16, 0.28, 0.41, 0.55, 0.64, 0.74, 0.86, 0.93];
    for (let i = 0; i < trees.length; i++) {
      const tx = trees[i] * w;
      const scale = (0.75 + (i % 3) * 0.22) * (Math.min(w, h) / 720);
      const baseY = horizonY - 4;
      // Trunk
      ctx.fillStyle = '#6b4f3a';
      ctx.fillRect(tx - 5 * scale, baseY - 22 * scale, 10 * scale, 22 * scale);
      // 3 stacked snowy low-poly tiers
      for (let t = 0; t < 3; t++) {
        const ty = baseY - (20 + t * 24) * scale;
        const tw = (36 - t * 8) * scale;
        const th = 34 * scale;
        ctx.fillStyle = '#4e9a8e';
        ctx.beginPath();
        ctx.moveTo(tx, ty - th);
        ctx.lineTo(tx - tw, ty);
        ctx.lineTo(tx + tw, ty);
        ctx.closePath();
        ctx.fill();
        // Snow cap
        ctx.fillStyle = '#eefaff';
        ctx.beginPath();
        ctx.moveTo(tx, ty - th);
        ctx.lineTo(tx - tw * 0.65, ty - th * 0.35);
        ctx.lineTo(tx + tw * 0.65, ty - th * 0.35);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private drawPenguinBank(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    spectators: Array<{ ox: number; phase: number; tumbleDir: -1 | 1 }>,
    player: PlayerState | null,
  ): void {
    // Snowy shoreline bank ledge
    ctx.fillStyle = '#93d5f5';
    ctx.beginPath();
    ctx.ellipse(cx, cy + scale * 0.48, scale * 1.75, scale * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f1faff';
    ctx.beginPath();
    ctx.ellipse(cx, cy + scale * 0.34, scale * 1.65, scale * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    const isTumble = this.lastGameOver || this.shattered;
    const isCheer = !isTumble && this.penguinCheerTimer > 0;
    const isGasp =
      !isTumble &&
      !isCheer &&
      (Math.abs(player?.tilt ?? 0) > 0.52 || this.penguinExcitement > 0.35);

    for (const sp of spectators) {
      let px = cx + sp.ox * scale * 1.35;
      let py = cy;
      let bodyRot = 0;
      let leftFlipRot = -0.35;
      let rightFlipRot = 0.35;

      if (isTumble) {
        const t = Math.min(1, this.penguinTumbleProgress);
        const bounce = Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t) * scale * 0.35;
        px += sp.tumbleDir * t * scale * 0.45;
        py = cy + scale * 0.22 * t - bounce;
        bodyRot = sp.tumbleDir * t * 1.55;
        const flail = Math.sin(this.elapsed * 22 + sp.phase) * 0.55;
        leftFlipRot = -1.7 + flail;
        rightFlipRot = 1.7 - flail;
      } else if (isCheer) {
        const hop = Math.abs(Math.sin(this.elapsed * 10.5 + sp.phase)) * scale * 0.48;
        py = cy - hop;
        bodyRot = Math.sin(this.elapsed * 9.0 + sp.phase) * 0.16;
        const flap = Math.sin(this.elapsed * 20 + sp.phase) * 0.95;
        leftFlipRot = -1.35 - flap;
        rightFlipRot = 1.35 + flap;
      } else if (isGasp) {
        const tremble = Math.sin(this.elapsed * 32 + sp.phase) * 0.09;
        py = cy - Math.abs(Math.sin(this.elapsed * 12 + sp.phase)) * scale * 0.12;
        bodyRot = -sp.tumbleDir * 0.22 + tremble;
        leftFlipRot = -2.25 + tremble;
        rightFlipRot = 2.25 - tremble;
      } else {
        // Cute idle waddling on snowy bank
        const waddle = Math.sin(this.elapsed * 3.1 + sp.phase);
        px += Math.sin(this.elapsed * 1.1 + sp.phase) * scale * 0.14;
        py = cy - Math.abs(waddle) * scale * 0.09;
        bodyRot = waddle * 0.16;
        leftFlipRot = -0.35 + waddle * 0.28;
        rightFlipRot = 0.35 + waddle * 0.28;
      }

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(bodyRot);

      // Left & Right articulated flippers
      for (const side of [-1, 1] as const) {
        ctx.save();
        ctx.translate(side * scale * 0.3, -scale * 0.04);
        ctx.rotate(side < 0 ? leftFlipRot : rightFlipRot);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.ellipse(side * scale * 0.06, scale * 0.14, scale * 0.1, scale * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Feet
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.ellipse(-scale * 0.14, scale * 0.39, scale * 0.11, scale * 0.055, 0, 0, Math.PI * 2);
      ctx.ellipse(scale * 0.14, scale * 0.39, scale * 0.11, scale * 0.055, 0, 0, Math.PI * 2);
      ctx.fill();

      // Body
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(0, 0, scale * 0.34, scale * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      // White belly
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.ellipse(0, scale * 0.06, scale * 0.22, scale * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      // Scarf
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(-scale * 0.24, -scale * 0.2, scale * 0.48, scale * 0.1);
      // Eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-scale * 0.1, -scale * 0.3, scale * (isGasp ? 0.065 : 0.048), 0, Math.PI * 2);
      ctx.arc(scale * 0.1, -scale * 0.3, scale * (isGasp ? 0.065 : 0.048), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-scale * 0.1, -scale * 0.3, scale * 0.025, 0, Math.PI * 2);
      ctx.arc(scale * 0.1, -scale * 0.3, scale * 0.025, 0, Math.PI * 2);
      ctx.fill();
      // Beak (open O when gasping!)
      ctx.fillStyle = '#f59e0b';
      if (isGasp) {
        ctx.beginPath();
        ctx.ellipse(0, -scale * 0.21, scale * 0.065, scale * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-scale * 0.08, -scale * 0.24);
        ctx.lineTo(scale * 0.08, -scale * 0.24);
        ctx.lineTo(0, -scale * 0.14);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawHeroFloe(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    horizonY: number,
    tilt: number,
  ): void {
    const floeScale = Math.max(0.42, Math.min(1.0, this.lastPlayer?.floeScale ?? 1.0));
    const cx = w * 0.5;
    const cy = Math.max(horizonY + h * 0.38, h * 0.84);
    const rx = w * 0.52 * floeScale;
    const ry = h * 0.32 * floeScale;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-tilt * 0.12);

    // Thick cyan ice rim
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.ellipse(0, 20, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crystalline top surface
    const floeGrad = ctx.createRadialGradient(0, -ry * 0.2, rx * 0.08, 0, 0, rx);
    floeGrad.addColorStop(0, '#eefaff');
    floeGrad.addColorStop(0.6, '#c8eeff');
    floeGrad.addColorStop(1, '#98d9f8');
    ctx.fillStyle = floeGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle low-poly ice facets
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * rx * 0.24, -ry * 0.85);
      ctx.lineTo((i + 0.5) * rx * 0.28, ry * 0.7);
      ctx.stroke();
    }

    // High-contrast glowing cyan + deep navy cracks
    ctx.lineCap = 'round';
    for (const seg of this.cracks) {
      const x1 = seg.x1 * rx * 0.85;
      const y1 = seg.y1 * ry * 0.85;
      const x2 = seg.x2 * rx * 0.85;
      const y2 = seg.y2 * ry * 0.85;

      ctx.strokeStyle = 'rgba(0, 240, 255, 0.92)';
      ctx.lineWidth = seg.width * 2.1;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = '#031326';
      ctx.lineWidth = seg.width;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // First-person red winter boots on the floe
    const bootW = Math.min(w, h) * 0.095;
    const bootH = Math.min(w, h) * 0.13;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * bootW * 1.15, ry * 0.34);
      ctx.rotate(-side * 0.1);
      // Sole
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-bootW * 0.52, -bootH * 0.45, bootW * 1.04, bootH, 12);
      ctx.fill();
      // Red boot body
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.roundRect(-bootW * 0.46, -bootH * 0.52, bootW * 0.92, bootH * 0.92, 10);
      ctx.fill();
      // White fur cuff
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(-bootW * 0.48, bootH * 0.12, bootW * 0.96, bootH * 0.28, 8);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawMittens(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    tilt: number,
    danger: number,
  ): void {
    const flail = Math.sin(this.elapsed * (6 + danger * 16)) * (8 + danger * 34);
    const lift = danger * h * 0.12 + this.cameraJolt * 24;
    const r = Math.min(w, h) * 0.068;

    for (const side of [-1, 1]) {
      const mx = side < 0 ? w * 0.12 - danger * 12 : w * 0.88 + danger * 12;
      const my =
        h * 0.94 -
        lift -
        (side * tilt > 0 ? 18 : -6) +
        (side < 0 ? flail : -flail);

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(side * (-0.25 - danger * 0.55) + (side < 0 ? flail : -flail) * 0.012);

      // Teal parka sleeve
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.roundRect(-r * 0.65, r * 0.4, r * 1.3, r * 2.2, 12);
      ctx.fill();
      // Yellow cuff
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.roundRect(-r * 0.72, r * 0.15, r * 1.44, r * 0.45, 10);
      ctx.fill();
      // Coral mitten palm + thumb
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.3, r * 0.82, r * 1.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-side * r * 0.78, -r * 0.15, r * 0.42, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }
}
