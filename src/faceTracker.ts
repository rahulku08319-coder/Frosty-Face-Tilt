/**
 * Local zero-CDN browser webcam head-tilt tracker.
 * Uses native FaceDetector eye landmarks when supported, and falls back
 * to a fast skin/foreground upper-frame roll + horizontal head-lean estimator.
 */

interface DetectedFace {
  landmarks?: Array<{ type: string; locations: Array<{ x: number; y: number }> }>;
  boundingBox?: { x: number; y: number; width: number; height: number };
}

interface NativeFaceDetector {
  detect(source: HTMLVideoElement | HTMLCanvasElement): Promise<DetectedFace[]>;
}

export class FaceTiltTracker {
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private active = false;
  private status = 'Off';
  private rawTilt = 0;
  private smoothTilt = 0;
  private baselineX = 0.5;
  private baselineAngle = 0;
  private calibFrames = 0;
  private calibSumX = 0;
  private calibSumAngle = 0;
  private faceDetector: NativeFaceDetector | null = null;
  private detectingNative = false;
  private lastSampleTime = 0;
  private lastUpdateTime = 0;
  private sensitivity = 1.0;
  private deadzone = 0.06;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 80;
    this.canvas.height = 60;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });

    const win = window as unknown as { FaceDetector?: new (opts?: unknown) => NativeFaceDetector };
    if (typeof win.FaceDetector === 'function') {
      try {
        this.faceDetector = new win.FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
      } catch {
        this.faceDetector = null;
      }
    }
  }

  public setControlSettings(sensitivity: number, deadzone: number): void {
    this.sensitivity = Math.max(0.5, Math.min(2.0, sensitivity));
    this.deadzone = Math.max(0.0, Math.min(0.25, deadzone));
  }

  public isActive(): boolean {
    return this.active;
  }

  public getStatus(): string {
    return this.status;
  }

  public getTilt(): number {
    return this.active ? this.smoothTilt : 0;
  }

  public getVideoElement(): HTMLVideoElement | null {
    return this.active ? this.video : null;
  }

  public recenter(): void {
    this.calibFrames = 0;
    this.calibSumX = 0;
    this.calibSumAngle = 0;
  }

  public static isCameraSupported(): boolean {
    if (typeof ytgame !== 'undefined' && ytgame.IN_PLAYABLES_ENV) {
      return false;
    }
    if (typeof document !== 'undefined') {
      const doc = document as Document & {
        permissionsPolicy?: { allowsFeature?: (feature: string) => boolean };
        featurePolicy?: { allowsFeature?: (feature: string) => boolean };
      };
      if (typeof doc.permissionsPolicy?.allowsFeature === 'function') {
        if (!doc.permissionsPolicy.allowsFeature('camera')) return false;
      }
      if (typeof doc.featurePolicy?.allowsFeature === 'function') {
        if (!doc.featurePolicy.allowsFeature('camera')) return false;
      }
    }
    return Boolean(typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia);
  }

  public async enable(): Promise<boolean> {
    if (this.active) return true;
    if (!FaceTiltTracker.isCameraSupported()) {
      this.status = 'Using keys/mouse/touch';
      return false;
    }

    this.status = 'Requesting camera...';
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 320 },
          height: { ideal: 240 },
        },
        audio: false,
      });

      const video = document.createElement('video');
      video.srcObject = this.stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();

      this.video = video;
      this.active = true;
      this.rawTilt = 0;
      this.smoothTilt = 0;
      this.lastUpdateTime = performance.now();
      this.recenter();
      this.status = 'Face Tilt Active';
      return true;
    } catch {
      this.disable();
      this.status = 'Camera unavailable — using keys/mouse/touch';
      return false;
    }
  }

  public disable(): void {
    this.active = false;
    this.rawTilt = 0;
    this.smoothTilt = 0;
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.status = 'Off';
  }

  public update(nowMs: number): void {
    if (!this.active || !this.video || this.video.readyState < 2) return;

    const dt = Math.max(0.004, Math.min(0.05, (nowMs - (this.lastUpdateTime || nowMs)) / 1000));
    this.lastUpdateTime = nowMs;

    // Adaptive One-Euro-style smoothing: steady near small jitters, snappy on quick head tilts
    const delta = Math.abs(this.rawTilt - this.smoothTilt);
    const followRate = 8.2 + Math.min(15, delta * 26);
    const alpha = 1 - Math.exp(-followRate * dt);
    this.smoothTilt += (this.rawTilt - this.smoothTilt) * alpha;

    // Sample video frames at ~30Hz for low CPU usage
    if (nowMs - this.lastSampleTime < 33) {
      return;
    }
    this.lastSampleTime = nowMs;

    if (this.faceDetector && !this.detectingNative) {
      this.detectingNative = true;
      this.faceDetector
        .detect(this.video)
        .then((faces) => {
          this.detectingNative = false;
          if (!this.active) return;
          if (faces.length > 0) {
            const f = faces[0];
            const eyes = (f.landmarks ?? []).filter((l) => l.type === 'eye' && l.locations.length > 0);
            if (eyes.length >= 2) {
              const p1 = eyes[0].locations[0];
              const p2 = eyes[1].locations[0];
              const left = p1.x < p2.x ? p1 : p2;
              const right = p1.x < p2.x ? p2 : p1;
              // Mirrored webcam: tilting head right raises left side in raw camera
              const angle = -Math.atan2(right.y - left.y, right.x - left.x);
              const cx =
                f.boundingBox && this.video && this.video.videoWidth > 0
                  ? 1 - (f.boundingBox.x + f.boundingBox.width * 0.5) / this.video.videoWidth
                  : 0.5;
              this.applyCalibratedMeasurement(cx, angle, true);
              return;
            }
            if (f.boundingBox && this.video && this.video.videoWidth > 0) {
              const cx = 1 - (f.boundingBox.x + f.boundingBox.width * 0.5) / this.video.videoWidth;
              this.applyCalibratedMeasurement(cx, 0, false);
              return;
            }
          }
          this.sampleSkinCentroid();
        })
        .catch(() => {
          this.detectingNative = false;
          this.faceDetector = null;
          this.sampleSkinCentroid();
        });
    } else {
      this.sampleSkinCentroid();
    }
  }

  private sampleSkinCentroid(): void {
    if (!this.ctx || !this.video) return;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Mirror horizontally so leaning right moves centroid right
    this.ctx.save();
    this.ctx.scale(-1, 1);
    this.ctx.drawImage(this.video, -w, 0, w, h);
    this.ctx.restore();

    const data = this.ctx.getImageData(0, 0, w, h).data;
    let sumW = 0;
    let sumX = 0;
    let sumY = 0;
    let sumXX = 0;
    let sumYY = 0;
    let sumXY = 0;

    // Focus on upper-center portrait region where head resides
    const xMin = Math.floor(w * 0.14);
    const xMax = Math.floor(w * 0.86);
    const yMin = Math.floor(h * 0.06);
    const yMax = Math.floor(h * 0.72);

    for (let y = yMin; y < yMax; y += 2) {
      for (let x = xMin; x < xMax; x += 2) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        // YCbCr skin-tone likelihood (works broadly across skin tones & lighting)
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const isSkin = cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && r > 55;
        if (!isSkin) continue;

        const nx = x / w;
        const ny = y / h;
        const weight = 1.0 + (1.0 - ny) * 0.6;
        sumW += weight;
        sumX += nx * weight;
        sumY += ny * weight;
        sumXX += nx * nx * weight;
        sumYY += ny * ny * weight;
        sumXY += nx * ny * weight;
      }
    }

    if (sumW < 12) return;
    const meanX = sumX / sumW;
    const meanY = sumY / sumW;
    const covXX = sumXX / sumW - meanX * meanX;
    const covYY = sumYY / sumW - meanY * meanY;
    const covXY = sumXY / sumW - meanX * meanY;

    // Principal axis tilt angle of head ellipse
    const rollAngle = 0.5 * Math.atan2(2 * covXY, covYY - covXX);
    this.applyCalibratedMeasurement(meanX, rollAngle, false);
  }

  private applyCalibratedMeasurement(cx: number, rollAngle: number, isNativeEyes: boolean): void {
    if (this.calibFrames < 12) {
      this.calibFrames++;
      this.calibSumX += cx;
      this.calibSumAngle += rollAngle;
      this.baselineX = this.calibSumX / this.calibFrames;
      this.baselineAngle = this.calibSumAngle / this.calibFrames;
      this.rawTilt = 0;
      return;
    }

    const dx = cx - this.baselineX;
    const dAngle = rollAngle - this.baselineAngle;

    // Blend head roll + natural lateral lean with fine-tuned sensitivity
    const baseCombined = isNativeEyes
      ? dAngle * 2.35 + dx * 2.6
      : dx * 4.5 + dAngle * 1.25;

    // Apply player-configured center deadzone cleanly before sensitivity scaling
    const deadzone = this.deadzone;
    const absVal = Math.abs(baseCombined);
    if (absVal <= deadzone) {
      this.rawTilt = 0;
      return;
    }

    const normalized = Math.min(1, ((absVal - deadzone) / Math.max(0.15, 1 - deadzone)) * this.sensitivity);
    // Gentle non-linear curve: crisp micro-control near center, full authority on deep tilts
    const curved = 0.55 * normalized + 0.45 * normalized * normalized;
    this.rawTilt = Math.sign(baseCombined) * curved;
  }
}
