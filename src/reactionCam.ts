import type { HatId, MemeFilterId, PlayerState } from './types';

/**
 * Renders the comical stylized 2D cartoony winter explorer inside the
 * "LIVE REACTION CAM" HUD frame, reacting in real time to tilt, cracks, splash,
 * wearing an unlockable comical hat with wild springy wobble physics,
 * and firing viral meme filters (floating tears, laser eyes, epic sunglasses) in critical danger!
 */
export class ReactionCamRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private animTime = 0;
  private blinkTimer = 2.4;
  private blinkDur = 0;
  private crackShock = 0;
  private gustFlash = 0;

  // Spring-mass physics for wildly wobbling comical hats
  private hatAngle = 0;
  private hatAngleVel = 0;
  private hatLift = 0;
  private hatLiftVel = 0;
  private hatSlideX = 0;
  private hatSlideVel = 0;
  private prevTilt = 0;

  // Viral meme filter transition state (for smooth sunglasses drop-in & beam pulse)
  private lastMemeFilter: MemeFilterId = 'none';
  private memeFilterAge = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize ReactionCam 2D context');
    this.ctx = ctx;
  }

  public triggerShock(): void {
    this.crackShock = 1.0;
    const dir = Math.random() < 0.5 ? -1 : 1;
    this.hatLiftVel += 155;
    this.hatAngleVel += dir * 10.5;
    this.hatSlideVel += dir * 75;
  }

  public triggerGust(): void {
    this.gustFlash = 1.0;
    this.hatLiftVel += 52;
    this.hatAngleVel += (Math.random() < 0.5 ? -1 : 1) * 5.2;
  }

  public triggerHatTug(dir: -1 | 1 = 1): void {
    this.crackShock = Math.max(this.crackShock, 0.72);
    this.hatLiftVel += 185;
    this.hatAngleVel += dir * 13.5;
    this.hatSlideVel += dir * 95;
  }

  public render(
    dt: number,
    player: PlayerState,
    webcamVideo: HTMLVideoElement | null,
    isPlaying: boolean,
    equippedHat: HatId = 'icicle_crown',
    replayActive = false,
    tauntBubble = '',
  ): void {
    const rawDt = Math.min(0.05, Math.max(0.001, dt));
    const safeDt = replayActive ? rawDt * 0.35 : rawDt;
    this.animTime += safeDt;
    this.crackShock = Math.max(0, this.crackShock - safeDt * 1.85);
    this.gustFlash = Math.max(0, this.gustFlash - safeDt * 1.4);

    const activeFilter: MemeFilterId = player.activeMemeFilter ?? 'none';
    if (activeFilter !== this.lastMemeFilter) {
      this.lastMemeFilter = activeFilter;
      this.memeFilterAge = 0;
    } else if (activeFilter !== 'none') {
      this.memeFilterAge += safeDt;
    }

    // Update springy hat wobble physics driven by tilt, velocity, wind & struggle!
    const tiltDelta = (player.tilt - this.prevTilt) / safeDt;
    this.prevTilt = player.tilt;
    const absTilt = Math.abs(player.tilt);
    const struggle = Math.max(0, (absTilt - 0.28) / 0.72);
    const windMagForHat = Math.min(1, Math.abs(player.windForce));

    const targetAngle =
      player.mood === 'splashed'
        ? 0.56 + Math.sin(this.animTime * 9) * 0.08
        : player.tilt * 0.42 +
          player.windForce * 0.34 +
          Math.sin(this.animTime * (12 + struggle * 11)) * (0.04 + struggle * 0.44);
    const angleAccel =
      (targetAngle - this.hatAngle) * 72 -
      this.hatAngleVel * 5.2 +
      player.tiltVel * 4.4 +
      Math.max(-12, Math.min(12, tiltDelta * 1.6)) +
      player.windForce * 5.5;
    this.hatAngleVel += angleAccel * safeDt;
    this.hatAngle += this.hatAngleVel * safeDt;
    this.hatAngle = Math.max(-0.92, Math.min(0.92, this.hatAngle));

    const targetLift =
      player.mood === 'splashed'
        ? 6
        : Math.abs(Math.sin(this.animTime * (10 + struggle * 12))) * (struggle * 10 + windMagForHat * 4);
    const liftAccel = (targetLift - this.hatLift) * 110 - this.hatLiftVel * 7.5;
    this.hatLiftVel += liftAccel * safeDt;
    this.hatLift = Math.max(-2, Math.min(26, this.hatLift + this.hatLiftVel * safeDt));

    const targetSlide =
      player.mood === 'splashed'
        ? 10
        : player.tilt * 9 + player.windForce * 11 + Math.sin(this.animTime * 15) * struggle * 6;
    const slideAccel = (targetSlide - this.hatSlideX) * 85 - this.hatSlideVel * 6.4 + player.tiltVel * 14;
    this.hatSlideVel += slideAccel * safeDt;
    this.hatSlideX = Math.max(-18, Math.min(18, this.hatSlideX + this.hatSlideVel * safeDt));

    // Occasional natural blink when calm or relieved
    this.blinkTimer -= safeDt;
    if (this.blinkTimer <= 0) {
      this.blinkDur = 0.13;
      this.blinkTimer = 2.4 + Math.random() * 2.5;
    }
    if (this.blinkDur > 0) this.blinkDur = Math.max(0, this.blinkDur - safeDt);

    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const danger = Math.min(1, Math.abs(player.tilt));
    const windMag = Math.min(1, Math.abs(player.windForce));
    const windDir = Math.sign(player.windForce);
    const isSplashed = player.mood === 'splashed';
    const isShocked = player.mood === 'shocked' || this.crackShock > 0.25;
    const isPanicked = player.mood === 'panicked' || danger > 0.62;
    const isNervous = player.mood === 'nervous' || danger > 0.36;
    const isFocused = player.mood === 'focused';
    const isRelieved = player.mood === 'relieved';
    const isClutch = player.mood === 'clutch';

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // 1. Studio / snowy background reactive to mood & wind
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    if (isSplashed) {
      bgGrad.addColorStop(0, '#0c4a6e');
      bgGrad.addColorStop(1, '#082f49');
    } else if (isShocked) {
      bgGrad.addColorStop(0, '#ff595e');
      bgGrad.addColorStop(1, '#991b1b');
    } else if (isPanicked) {
      bgGrad.addColorStop(0, '#f97316');
      bgGrad.addColorStop(1, '#dc2626');
    } else if (isClutch) {
      bgGrad.addColorStop(0, '#fbbf24');
      bgGrad.addColorStop(1, '#f59e0b');
    } else if (isRelieved) {
      bgGrad.addColorStop(0, '#34d399');
      bgGrad.addColorStop(1, '#0284c7');
    } else if (windMag > 0.28) {
      bgGrad.addColorStop(0, '#7dd3fc');
      bgGrad.addColorStop(1, '#0369a1');
    } else {
      bgGrad.addColorStop(0, '#38bdf8');
      bgGrad.addColorStop(1, '#0284c7');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Radial speed lines when shocked, panicked, or clutch
    if (isShocked || isPanicked || isClutch) {
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.strokeStyle = isShocked
        ? 'rgba(255,255,255,0.52)'
        : isClutch
          ? 'rgba(255,251,235,0.38)'
          : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = isShocked ? 3.5 : 2.6;
      const rays = 16;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + this.animTime * (isShocked ? 3.2 : 2.1);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 48, Math.sin(a) * 48);
        ctx.lineTo(Math.cos(a) * 145, Math.sin(a) * 145);
        ctx.stroke();
      }
      ctx.restore();
    } else if (isSplashed) {
      // Rising icy underwater bubbles
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.7)';
      ctx.fillStyle = 'rgba(224, 242, 254, 0.22)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 10; i++) {
        const bx = ((i * 29 + Math.sin(this.animTime * 2 + i) * 10) % (w - 16)) + 8;
        const by = h - (((this.animTime * (28 + (i % 3) * 10) + i * 27) % (h + 24)) - 12);
        const br = 3 + (i % 4) * 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // Drifting snow dots (slanted strongly during wind gusts)
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      const driftX = 18 + player.windForce * 140;
      for (let i = 0; i < 14; i++) {
        const rawX = (i * 37 + this.animTime * driftX) % (w + 16);
        const sx = (rawX < 0 ? rawX + w + 16 : rawX) - 8;
        const sy = ((i * 29 + this.animTime * (22 + (i % 3) * 8)) % (h + 10)) - 5;
        ctx.beginPath();
        ctx.arc(sx, sy, 2 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Horizontal wind streaks inside PiP when a gust blows
    if (windMag > 0.22 && !isSplashed) {
      ctx.save();
      ctx.strokeStyle = `rgba(224, 247, 255, ${(0.28 + windMag * 0.45).toFixed(2)})`;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const speed = 220 + (i % 3) * 70;
        const rawX = ((this.animTime * speed * (windDir || 1) + i * 47) % (w + 80));
        const x = (rawX < 0 ? rawX + w + 80 : rawX) - 40;
        const y = 14 + i * 19;
        const len = 24 + windMag * 34;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - (windDir || 1) * len, y + 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Character transform (tilts + shivers/shakes!)
    const shakeAmp = isSplashed ? 3.8 : isShocked ? 6.2 : isPanicked ? 3.4 : windMag > 0.45 ? 1.4 : 0;
    const shakeX = shakeAmp * Math.sin(this.animTime * 52);
    const shakeY = shakeAmp * Math.cos(this.animTime * 58);
    const bobY = Math.sin(this.animTime * (isPlaying ? 4.2 : 2.2)) * 2.4;
    const headRoll = player.tilt * 0.46 + player.windForce * 0.08;
    const shockHop = this.crackShock * 7.5;

    ctx.save();
    ctx.translate(w * 0.5 + player.tilt * 16 + shakeX, h * 0.65 + bobY + shakeY - shockHop * 0.35);
    ctx.rotate(headRoll);

    // --- Puffy Winter Parka Shoulders ---
    ctx.fillStyle = '#0f766e';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 56, 62, 42, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(62, 76);
    ctx.lineTo(-62, 76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Parka fluffy fur hood rim
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(0, 26, 48, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // --- Flying Knit Scarf Tail (whips with tilt AND wind gusts!) ---
    const scarfWhip =
      -player.tilt * 26 +
      player.windForce * 42 +
      Math.sin(this.animTime * (11 + windMag * 14)) * (4 + danger * 9 + windMag * 10);
    ctx.save();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(22, 24);
    ctx.quadraticCurveTo(46 + scarfWhip * 0.5, 20, 64 + scarfWhip, 32 + Math.abs(player.tilt) * 8);
    ctx.lineTo(54 + scarfWhip, 46 + Math.abs(player.tilt) * 8);
    ctx.quadraticCurveTo(36 + scarfWhip * 0.5, 36, 18, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gold stripe on scarf
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(46 + scarfWhip * 0.75, 27);
    ctx.lineTo(41 + scarfWhip * 0.75, 40);
    ctx.stroke();
    ctx.restore();

    // Scarf neck wrap
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-34, 18, 68, 18, 9);
    ctx.fill();
    ctx.stroke();

    // --- Coral Earmuffs (behind head sides) ---
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(-44, -8, 13, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(44, -8, 13, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // --- Round Expressive Cartoon Head ---
    ctx.fillStyle = isSplashed ? '#bae6fd' : '#ffdbba';
    ctx.beginPath();
    ctx.arc(0, -10, 41, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rosy winter cheeks (turns icy cyan when splashed, flushed pink when panicked/relieved)
    ctx.fillStyle = isSplashed
      ? 'rgba(56,189,248,0.52)'
      : isPanicked || isShocked
        ? 'rgba(244,63,94,0.42)'
        : 'rgba(251,113,133,0.48)';
    ctx.beginPath();
    ctx.ellipse(-22, 0, 9.5, 5.8, 0, 0, Math.PI * 2);
    ctx.ellipse(22, 0, 9.5, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // --- Unlockable Comical Wobbling Hat (spring-mass wobble + wind + crack pop!) ---
    this.drawEquippedHat(ctx, equippedHat, player, windMag, shockHop, isSplashed);

    // --- Expressive Eyes ---
    const eyeScale = isShocked ? 1.38 : isPanicked ? 1.3 : isNervous ? 1.14 : 1.0;
    const lookX = Math.max(-5, Math.min(5, player.tilt * 7));
    const lookY = isShocked ? -1.5 : isPanicked ? 2.2 : 0;
    const isBlinking =
      this.blinkDur > 0 && !isShocked && !isPanicked && !isSplashed && !isClutch;

    if (isClutch) {
      // Cool triumph shades!
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-30, -21, 25, 16, 5);
      ctx.roundRect(5, -21, 25, 16, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5, -14);
      ctx.lineTo(5, -14);
      ctx.stroke();
      // Glint on lenses
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-24, -18);
      ctx.lineTo(-16, -10);
      ctx.moveTo(11, -18);
      ctx.lineTo(19, -10);
      ctx.stroke();
    } else {
      for (const side of [-1, 1]) {
        const ex = side * 15;
        const ey = -11;
        if (isSplashed) {
          // Spinning dizzy spiral / X eyes!
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(this.animTime * 6 * side);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(-6, -6);
          ctx.lineTo(6, 6);
          ctx.moveTo(6, -6);
          ctx.lineTo(-6, 6);
          ctx.stroke();
          ctx.restore();
        } else if (isRelieved) {
          // Happy relieved crescent eyes ^_^
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(ex, ey + 2, 8, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        } else if (isBlinking) {
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(ex - 8, ey);
          ctx.lineTo(ex + 8, ey);
          ctx.stroke();
        } else {
          // White sclera
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2.6;
          const ry = isFocused ? 7.8 : 11 * eyeScale;
          ctx.beginPath();
          ctx.ellipse(ex, ey, 9.5 * eyeScale, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Pupil shrinks dramatically & trembles when shocked/panicked!
          const pupilR = isShocked ? 2.6 : isPanicked ? 3.2 : 5.1;
          const jitterX = isShocked || isPanicked ? Math.sin(this.animTime * 65 + side) * 1.4 : 0;
          const jitterY = isShocked || isPanicked ? Math.cos(this.animTime * 71 + side) * 1.2 : 0;
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(ex + lookX + jitterX, ey + lookY + jitterY, pupilR, 0, Math.PI * 2);
          ctx.fill();

          // Catchlight
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex + lookX + 1.6, ey + lookY - 2.0, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // --- Expressive Eyebrows ---
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const bx = side * 15;
      const by = isShocked ? -31 : isPanicked ? -28 : isFocused ? -22 : -24;
      const tiltSlope = isFocused
        ? side * 4.5
        : isShocked || isPanicked || isNervous
          ? -side * 6
          : side * 1.2;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by + tiltSlope * 0.5);
      ctx.lineTo(bx + 8, by - tiltSlope * 0.5);
      ctx.stroke();
    }

    // --- Expressive Mouth ---
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.8;
    if (isSplashed) {
      // Shivering chattering icy teeth!
      const chatter = Math.sin(this.animTime * 46) * 1.8;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-14, 5 + chatter, 28, 12, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-14, 11 + chatter);
      ctx.lineTo(14, 11 + chatter);
      ctx.moveTo(-5, 5 + chatter);
      ctx.lineTo(-5, 17 + chatter);
      ctx.moveTo(5, 5 + chatter);
      ctx.lineTo(5, 17 + chatter);
      ctx.stroke();
    } else if (isShocked) {
      // Huge comical jaw-dropped scream!
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(0, 13, 15, 17.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Upper teeth strip
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-10, -3, 20, 4.5);
      // Tongue
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, 23, 8.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (isPanicked) {
      // Wavy terrified "WHOA!!" scream mouth
      const openH = 11 + Math.sin(this.animTime * 28) * 2.6;
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(0, 13, 13.5, openH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, 18, 7, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (isNervous) {
      // Tight grimace / wobbly "uh oh" mouth
      ctx.beginPath();
      ctx.moveTo(-12, 10);
      ctx.quadraticCurveTo(-6, 5, 0, 10);
      ctx.quadraticCurveTo(6, 15, 12, 10);
      ctx.stroke();
    } else if (isFocused) {
      // Determined gritty smirk / braced lips
      ctx.beginPath();
      ctx.moveTo(-10, 10);
      ctx.quadraticCurveTo(0, 8, 10, 11);
      ctx.stroke();
    } else if (isClutch) {
      // Big triumphant toothy grin!
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 6, 14, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (isRelieved) {
      // Warm relieved smile + frosty sigh puff
      ctx.beginPath();
      ctx.arc(0, 6, 10, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
      const puffT = (this.animTime * 1.4) % 1;
      ctx.fillStyle = `rgba(240, 249, 255, ${(0.75 * (1 - puffT)).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(14 + puffT * 18, 12 - puffT * 8, 4 + puffT * 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Confident frosty smile
      ctx.beginPath();
      ctx.arc(0, 5, 10, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    // --- Classic Cartoon Panic Mittens Raised Beside Cheeks when Panicked or Shocked! ---
    if ((isPanicked || isShocked) && !isSplashed) {
      const handBounce = Math.sin(this.animTime * 34) * 3.5;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * 42, 14 + handBounce * side);
        ctx.rotate(side * -0.22);
        ctx.fillStyle = '#fb7185';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 11, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Mitten thumb
        ctx.beginPath();
        ctx.ellipse(-side * 9, 2, 5.5, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // --- Flying Sweat Drops when nervous/panicked/shocked ---
    if ((isNervous || isPanicked || isShocked) && !isSplashed) {
      const dropY = ((this.animTime * 42) % 26) - 20;
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      for (const sx of [-36, 36]) {
        ctx.beginPath();
        ctx.moveTo(sx, dropY - 7);
        ctx.quadraticCurveTo(sx + 6, dropY + 2, sx, dropY + 5);
        ctx.quadraticCurveTo(sx - 6, dropY + 2, sx, dropY - 7);
        ctx.fill();
        ctx.stroke();
      }
    }

    // --- Comic Shock Bolts on Ice Crack ---
    if (isShocked) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * 46, -42);
        ctx.lineTo(side * 62, -58);
        ctx.lineTo(side * 55, -36);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // --- Funny Viral Meme Filters (track head tilt & wobble!) ---
    if (activeFilter !== 'none') {
      this.drawMemeFilter(ctx, activeFilter);
    }

    ctx.restore(); // end character transform

    // 2b. Viral Meme Filter Badge Pill in bottom-right corner of Reaction Cam
    if (activeFilter !== 'none') {
      const badgeLabel =
        activeFilter === 'floating_tears'
          ? 'FLOATING TEARS'
          : activeFilter === 'laser_eyes'
            ? 'LASER EYES'
            : 'DEAL WITH IT';
      const badgeBg =
        activeFilter === 'floating_tears'
          ? 'rgba(2, 132, 199, 0.92)'
          : activeFilter === 'laser_eyes'
            ? 'rgba(220, 38, 38, 0.94)'
            : 'rgba(15, 23, 42, 0.92)';
      ctx.save();
      ctx.font = 'bold 9.5px "LilitaOne", "VarelaRound", sans-serif';
      const bw = ctx.measureText(badgeLabel).width + 12;
      const bh = 16;
      const bx = w - bw - 6;
      const by = h - bh - 10;
      ctx.fillStyle = badgeBg;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeLabel, bx + bw * 0.5, by + bh * 0.5 + 0.5);
      ctx.restore();
    }

    // 3. Optional framed live webcam inset in bottom-left when webcam is enabled
    if (webcamVideo && webcamVideo.readyState >= 2) {
      const pw = 66;
      const ph = 48;
      const px = 6;
      const py = h - ph - 12;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 8);
      ctx.clip();
      ctx.translate(px + pw, py);
      ctx.scale(-1, 1);
      ctx.drawImage(webcamVideo, 0, 0, pw, ph);
      ctx.restore();
      ctx.strokeStyle = isPanicked || isShocked ? '#fde047' : '#67e8f9';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 8);
      ctx.stroke();
    }

    // 4. Subtle live steer/tilt bar along bottom edge of PiP frame
    if (isPlaying) {
      const barY = h - 6;
      ctx.fillStyle = 'rgba(11, 37, 69, 0.45)';
      ctx.fillRect(0, barY, w, 6);
      const steerPx = w * 0.5 + player.steerInput * (w * 0.44);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(w * 0.5 - 1, barY, 2, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(Math.min(w * 0.5, steerPx), barY + 1, Math.abs(steerPx - w * 0.5), 4, 2);
      ctx.fill();
    }

    // 5. Brief white flash on sudden crack or wind blast
    if (this.crackShock > 0.72) {
      const flashAlpha = (this.crackShock - 0.72) * 1.4;
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    } else if (this.gustFlash > 0.65) {
      const flashAlpha = (this.gustFlash - 0.65) * 0.55;
      ctx.fillStyle = `rgba(186, 230, 253, ${flashAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }

    // 6. Comic voice taunt callout bubble at top of Reaction Cam when speaking
    if (tauntBubble) {
      ctx.save();
      ctx.font = 'bold 11px "LilitaOne", "VarelaRound", sans-serif';
      const maxTextW = w - 22;
      let label = tauntBubble;
      while (label.length > 8 && ctx.measureText(label).width > maxTextW) {
        label = label.slice(0, -2) + '…';
      }
      const tw = Math.min(maxTextW, ctx.measureText(label).width);
      const pillW = tw + 16;
      const pillH = 20;
      const px = (w - pillW) * 0.5;
      const py = 5;
      ctx.fillStyle = 'rgba(255, 251, 235, 0.96)';
      ctx.strokeStyle = '#0b2545';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0b2545';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, w * 0.5, py + pillH * 0.5 + 0.5);
      ctx.restore();
    }

    // 7. Subtle slow-mo film tint border during Instant Replay
    if (replayActive) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
    }

    ctx.restore();
  }

  private drawEquippedHat(
    ctx: CanvasRenderingContext2D,
    hat: HatId,
    player: PlayerState,
    windMag: number,
    shockHop: number,
    isSplashed: boolean,
  ): void {
    ctx.save();
    // Pivot right on the crown of the explorer's head so the hat wobbles, lifts, and slides comically!
    ctx.translate(this.hatSlideX, -28 - this.hatLift - shockHop * 0.85);
    ctx.rotate(this.hatAngle);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;

    if (hat === 'icicle_crown') {
      // Sparkling Frozen Icicle Crown with faceted crystal spikes + frosty gold rim!
      const spikes: Array<[number, number, number, number]> = [
        [-34, 4, -28, -24],
        [-20, 4, -12, -32],
        [-5, 4, 0, -40],
        [10, 4, 15, -31],
        [24, 4, 30, -22],
      ];
      for (let i = 0; i < spikes.length; i++) {
        const [bx, by, tx, ty] = spikes[i];
        const halfW = i === 2 ? 10 : 8;
        ctx.fillStyle = i % 2 === 0 ? '#bae6fd' : '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(bx - halfW, by);
        ctx.lineTo(tx, ty);
        ctx.lineTo(bx + halfW, by);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Bright white ice highlight facet
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.moveTo(bx - halfW * 0.45, by - 2);
        ctx.lineTo(tx, ty + 3);
        ctx.lineTo(bx + halfW * 0.15, by - 2);
        ctx.closePath();
        ctx.fill();
      }

      // Snow-dusted gold crown band
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(-41, -4, 82, 13, 6);
      ctx.fill();
      ctx.stroke();

      // Central frosty diamond gem
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(7, 2);
      ctx.lineTo(0, 12);
      ctx.lineTo(-7, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Twinkling sparkle near center spike
      const twinkle = 0.5 + 0.5 * Math.sin(this.animTime * 8);
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.45 + twinkle * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(4, -33, 2.8 + twinkle * 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (hat === 'viking_helmet') {
      // Chunky Horned Viking Helmet with curved ivory horns & gold rivets!
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(side * 30, -8);
        ctx.quadraticCurveTo(side * 58, -16, side * 52, -46);
        ctx.quadraticCurveTo(side * 42, -30, side * 34, -22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Horn tip shading band
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(side * 42, -24);
        ctx.lineTo(side * 49, -30);
        ctx.stroke();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
      }

      // Metallic slate helmet dome
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(0, 6, 39, Math.PI * 1.04, Math.PI * 1.96);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Metallic sheen stripe
      ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-12, -16, 8, 16, 0.35, 0, Math.PI * 2);
      ctx.fill();

      // Center iron crest ridge
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.roundRect(-5, -35, 10, 34, 4);
      ctx.fill();
      ctx.stroke();

      // Brass rim band + rivets
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.roundRect(-42, -5, 84, 13, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      for (const rx of [-28, -14, 0, 14, 28]) {
        ctx.beginPath();
        ctx.arc(rx, 1.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (hat === 'top_hat') {
      // Fancy Silk Top Hat with glossy crown, wide curved brim, crimson satin ribbon & gold buckle!
      // Tall silk cylinder crown (slightly tapered)
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-30, 0);
      ctx.lineTo(-34, -46);
      ctx.quadraticCurveTo(0, -52, 34, -46);
      ctx.lineTo(30, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glossy silk highlight stripe
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(-22, -4);
      ctx.lineTo(-24, -43);
      ctx.lineTo(-12, -45);
      ctx.lineTo(-10, -4);
      ctx.closePath();
      ctx.fill();

      // Crimson satin ribbon band
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(-31, -13, 62, 11, 3);
      ctx.fill();
      ctx.stroke();

      // Gold buckle on ribbon
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(-7, -14, 14, 13, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-3.5, -10.5, 7, 6);

      // Wide dapper curved brim
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(0, 2, 48, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'propeller_cap') {
      // Colorful 4-panel Propeller Cap with animated turbo-spinning propeller blades!
      // Dome base
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 7, 40, Math.PI * 1.04, Math.PI * 1.96);
      ctx.closePath();
      ctx.fill();

      // Multi-color panels clipped to dome
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 7, 39, Math.PI * 1.04, Math.PI * 1.96);
      ctx.closePath();
      ctx.clip();

      // Left yellow panel
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-42, -36, 28, 46);
      // Center blue panel
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-14, -36, 28, 46);
      // Right green panel
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(14, -36, 28, 46);
      // Red left edge accent
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-42, -36, 12, 46);
      ctx.restore();

      // Crisp dome outline + panel seam lines
      ctx.beginPath();
      ctx.arc(0, 7, 40, Math.PI * 1.04, Math.PI * 1.96);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, -30);
      ctx.quadraticCurveTo(-18, -12, -16, 4);
      ctx.moveTo(14, -30);
      ctx.quadraticCurveTo(18, -12, 16, 4);
      ctx.stroke();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;

      // Bright blue baseball cap visor brim
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.roundRect(-43, -2, 86, 12, 6);
      ctx.fill();
      ctx.stroke();

      // Propeller stem + top button
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(-3.5, -45, 7, 15, 3);
      ctx.fill();
      ctx.stroke();

      // Animated spinning propeller blades (spins faster with wind, tilt velocity & shocks!)
      const spinSpeed = 14 + windMag * 28 + Math.abs(player.tiltVel) * 14 + this.crackShock * 22;
      const spinPhase = this.animTime * spinSpeed;
      const bladeSpan = Math.cos(spinPhase);
      const bladeW = Math.max(4, Math.abs(bladeSpan) * 30);

      // Subtle motion blur oval when spinning fast
      ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, -45, 31, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Left blade (orange-red)
      ctx.fillStyle = bladeSpan >= 0 ? '#f97316' : '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(-bladeW * 0.52, -45, bladeW * 0.52, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Right blade (bright cyan / orange alternating as it rotates)
      ctx.fillStyle = bladeSpan >= 0 ? '#38bdf8' : '#f97316';
      ctx.beginPath();
      ctx.ellipse(bladeW * 0.52, -45, bladeW * 0.52, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Center spinner hub
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, -45, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Warm Wool Beanie with knitted stripe + chunky cuff + wildly bouncing pom-pom!
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(0, 8, 41, Math.PI * 1.05, Math.PI * 1.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cozy knitted teal stripe across dome
      ctx.strokeStyle = '#0d9488';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 8, 30, Math.PI * 1.18, Math.PI * 1.82);
      ctx.stroke();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;

      // Chunky ribbed yellow cuff
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.roundRect(-42, -5, 84, 14, 7);
      ctx.fill();
      ctx.stroke();

      // Ribbing lines on cuff
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.35)';
      ctx.lineWidth = 2;
      for (let rx = -30; rx <= 30; rx += 12) {
        ctx.beginPath();
        ctx.moveTo(rx, -4);
        ctx.lineTo(rx, 8);
        ctx.stroke();
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;

      // Oversized pom-pom whips extra wildly with hat angle & wind!
      const pomX = player.windForce * 12 + this.hatAngle * 16 + Math.sin(this.animTime * 15) * (2 + windMag * 4);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pomX, -36, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Hanging icicles on any hat when splashed into the freezing lake!
    if (isSplashed) {
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.8;
      for (const ix of [-26, -6, 18]) {
        ctx.beginPath();
        ctx.moveTo(ix - 4, 8);
        ctx.lineTo(ix + 4, 8);
        ctx.lineTo(ix, 20 + (ix === -6 ? 4 : 0));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Renders viral meme filters over the explorer's face during critical balance danger:
   * - 'floating_tears': gushing anime/cartoon cyan tear streams & floating droplets
   * - 'laser_eyes': glowing red/cyan energy beams & lens flares blasting from both eyes
   * - 'epic_sunglasses': chunky 8-bit pixel "Deal With It" shades dropping smoothly onto the eyes
   */
  private drawMemeFilter(ctx: CanvasRenderingContext2D, filter: MemeFilterId): void {
    ctx.save();

    if (filter === 'floating_tears') {
      // Streaming anime waterfalls from outer corners of eyes + floating cartoon teardrops!
      for (const side of [-1, 1]) {
        const eyeX = side * 15;
        const eyeY = -6;
        const wave = Math.sin(this.animTime * 18 + side) * 2.5;

        // Main gushing tear waterfall ribbon
        const streamGrad = ctx.createLinearGradient(eyeX, eyeY, eyeX + side * 46, eyeY + 22);
        streamGrad.addColorStop(0, 'rgba(224, 247, 255, 0.95)');
        streamGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.88)');
        streamGrad.addColorStop(1, 'rgba(14, 165, 233, 0.15)');

        ctx.fillStyle = streamGrad;
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(eyeX, eyeY - 2);
        ctx.quadraticCurveTo(eyeX + side * 24, eyeY - 12 + wave, eyeX + side * 48, eyeY + 12 + wave * 1.4);
        ctx.lineTo(eyeX + side * 44, eyeY + 23 + wave * 1.2);
        ctx.quadraticCurveTo(eyeX + side * 20, eyeY + 2 + wave, eyeX - side * 2, eyeY + 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Floating cartoon teardrops orbiting & drifting upward/outward
        for (let i = 0; i < 4; i++) {
          const cycle = (this.animTime * 1.9 + i * 0.25 + (side > 0 ? 0.12 : 0)) % 1;
          const tx = eyeX + side * (16 + cycle * 44);
          const ty = eyeY - 4 - Math.sin(cycle * Math.PI) * 18 + cycle * 12 + (i % 2 === 0 ? -5 : 6);
          const r = (4.6 - cycle * 2.1) * (i % 2 === 0 ? 1 : 0.82);

          ctx.save();
          ctx.globalAlpha = Math.max(0.15, 1 - cycle * 0.85);
          ctx.translate(tx, ty);
          ctx.rotate(side * (0.45 + cycle * 0.5));
          ctx.fillStyle = '#bae6fd';
          ctx.strokeStyle = '#0284c7';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.5);
          ctx.quadraticCurveTo(r * 1.15, r * 0.4, 0, r * 1.1);
          ctx.quadraticCurveTo(-r * 1.15, r * 0.4, 0, -r * 1.5);
          ctx.fill();
          ctx.stroke();
          // Tiny white sparkle inside droplet
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(-r * 0.25, 0, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    } else if (filter === 'laser_eyes') {
      // Intense glowing red & electric cyan anime meme laser beams blasting from both eyes!
      const pulse = 0.82 + 0.18 * Math.sin(this.animTime * 42);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (const side of [-1, 1]) {
        const ex = side * 15;
        const ey = -11;
        const beamAngle = side * 0.28 + Math.sin(this.animTime * 14) * 0.04;
        const beamLen = 155;
        const endX = ex + Math.sin(beamAngle) * beamLen + side * 62;
        const endY = ey + Math.cos(beamAngle) * 28 + 18;

        // Outer crimson energy glow beam
        ctx.strokeStyle = `rgba(239, 68, 68, ${(0.58 * pulse).toFixed(2)})`;
        ctx.lineWidth = 16 * pulse;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Mid electric cyan/magenta energy core
        ctx.strokeStyle = `rgba(56, 189, 248, ${(0.72 * pulse).toFixed(2)})`;
        ctx.lineWidth = 8.5 * pulse;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Blinding white-hot center laser
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(endX, endY);
        ctx.stroke();

        // Intense eye lens-flare star burst
        const flareR = 20 * pulse;
        const flareGrad = ctx.createRadialGradient(ex, ey, 1, ex, ey, flareR);
        flareGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
        flareGrad.addColorStop(0.32, 'rgba(254, 202, 202, 0.92)');
        flareGrad.addColorStop(0.65, 'rgba(239, 68, 68, 0.65)');
        flareGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = flareGrad;
        ctx.beginPath();
        ctx.arc(ex, ey, flareR, 0, Math.PI * 2);
        ctx.fill();

        // Horizontal anime lens-flare streak
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ex - 26 * pulse, ey);
        ctx.lineTo(ex + 26 * pulse, ey);
        ctx.moveTo(ex, ey - 14 * pulse);
        ctx.lineTo(ex, ey + 14 * pulse);
        ctx.stroke();
      }
      ctx.restore();
    } else if (filter === 'epic_sunglasses') {
      // Iconic 8-bit pixel "DEAL WITH IT" sunglasses that drop smoothly from the top onto the eyes!
      const dropT = Math.min(1, this.memeFilterAge / 0.34);
      // Overshoot bounce easing
      const easeOutBack =
        dropT >= 1
          ? 1
          : 1 + 2.1 * Math.pow(dropT - 1, 3) + 1.1 * Math.pow(dropT - 1, 2);
      const dropY = -56 * (1 - easeOutBack);
      const p = 3.6; // pixel block size

      ctx.save();
      ctx.translate(0, -14 + dropY);

      // Chunky black 8-bit pixel frames
      ctx.fillStyle = '#090d16';
      // Top full bar
      ctx.fillRect(-10 * p, -2 * p, 20 * p, 2 * p);
      // Left lens stepped pixel silhouette
      ctx.fillRect(-9 * p, 0, 7 * p, 2 * p);
      ctx.fillRect(-8 * p, 2 * p, 5 * p, 1.4 * p);
      // Right lens stepped pixel silhouette
      ctx.fillRect(2 * p, 0, 7 * p, 2 * p);
      ctx.fillRect(3 * p, 2 * p, 5 * p, 1.4 * p);
      // Nose bridge
      ctx.fillRect(-2 * p, -1 * p, 4 * p, 1.4 * p);

      // Crisp animated white pixel diagonal glint reflections!
      const shimmerShift = Math.sin(this.animTime * 7) * 1.4;
      ctx.fillStyle = '#ffffff';
      // Left lens pixel glint
      ctx.fillRect(-7.8 * p + shimmerShift, -0.8 * p, 1.3 * p, 1.3 * p);
      ctx.fillRect(-6.5 * p + shimmerShift, 0.5 * p, 1.3 * p, 1.3 * p);
      ctx.fillRect(-5.2 * p + shimmerShift, -0.8 * p, 1.1 * p, 1.1 * p);
      // Right lens pixel glint
      ctx.fillRect(3.2 * p + shimmerShift, -0.8 * p, 1.3 * p, 1.3 * p);
      ctx.fillRect(4.5 * p + shimmerShift, 0.5 * p, 1.3 * p, 1.3 * p);
      ctx.fillRect(5.8 * p + shimmerShift, -0.8 * p, 1.1 * p, 1.1 * p);

      // Subtle gold sparkle star on right temple corner once landed
      if (dropT >= 0.92) {
        const sp = 0.65 + 0.35 * Math.sin(this.animTime * 14);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.moveTo(9.8 * p, -2.2 * p - 6 * sp);
        ctx.lineTo(9.8 * p + 2 * sp, -2.2 * p - 2 * sp);
        ctx.lineTo(9.8 * p + 6 * sp, -2.2 * p);
        ctx.lineTo(9.8 * p + 2 * sp, -2.2 * p + 2 * sp);
        ctx.lineTo(9.8 * p, -2.2 * p + 6 * sp);
        ctx.lineTo(9.8 * p - 2 * sp, -2.2 * p + 2 * sp);
        ctx.lineTo(9.8 * p - 6 * sp, -2.2 * p);
        ctx.lineTo(9.8 * p - 2 * sp, -2.2 * p - 2 * sp);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
