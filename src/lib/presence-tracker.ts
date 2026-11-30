import type { PresenceTrackingMode } from "@/types/companion";

export interface PresenceSample {
  /** Normalized horizontal user position: -1 (left) to +1 (right) */
  x: number;
  /** Normalized vertical user position: -1 (down) to +1 (up) */
  y: number;
  /** True when live user movement/face is actively detected */
  detected: boolean;
  source: "camera-face" | "camera-motion" | "gyro" | "pointer" | "idle";
}

export interface PresenceTrackerCallbacks {
  onSample: (sample: PresenceSample) => void;
  onSourceChange?: (source: PresenceSample["source"]) => void;
}

interface NativeFaceDetector {
  detect(source: CanvasImageSource): Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * 100% client-side, zero-upload position tracker modeled after Razer Project Ava / Gatebox:
 * - "camera": uses front camera at tiny 160x120 / ~10fps with FaceDetector (if available)
 *   or YCbCr skin+motion centroid fallback so moving left/right makes the avatar follow you.
 * - "sensors": uses mobile DeviceOrientation (tilt) + desktop pointer tracking.
 * - "off": disables external tracking completely.
 */
export class PresenceTracker {
  private mode: PresenceTrackingMode = "off";
  private callbacks: PresenceTrackerCallbacks;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private prevLuma: Uint8Array | null = null;
  private faceDetector: NativeFaceDetector | null = null;
  private pollTimer: number | null = null;
  private smoothX = 0;
  private smoothY = 0;
  private baselineGamma: number | null = null;
  private baselineBeta: number | null = null;
  private activeSource: PresenceSample["source"] = "idle";
  private running = false;
  private runToken = 0;

  constructor(callbacks: PresenceTrackerCallbacks) {
    this.callbacks = callbacks;
  }

  public async setMode(mode: PresenceTrackingMode): Promise<void> {
    if (this.mode === mode && this.running) return;
    this.stop();
    this.mode = mode;
    if (mode === "off" || typeof window === "undefined") {
      this.emitSource("idle");
      this.callbacks.onSample({ x: 0, y: 0, detected: false, source: "idle" });
      return;
    }

    this.running = true;
    const token = ++this.runToken;

    if (mode === "camera") {
      const ok = await this.startCameraTracking(token);
      if (ok || token !== this.runToken) return;
      // Graceful fallback to gyro + pointer when camera permission denied or unavailable
    }

    if (token === this.runToken) {
      this.startSensorTracking();
    }
  }

  private emitSource(source: PresenceSample["source"]): void {
    if (this.activeSource !== source) {
      this.activeSource = source;
      this.callbacks.onSourceChange?.(source);
    }
  }

  private async startCameraTracking(token: number): Promise<boolean> {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 160 },
          height: { ideal: 120 },
          frameRate: { ideal: 12, max: 15 },
        },
        audio: false,
      });

      if (!this.running || token !== this.runToken) {
        stream.getTracks().forEach((tr) => tr.stop());
        return false;
      }

      this.stream = stream;
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      this.video = video;
      await video.play();

      if (!this.running || token !== this.runToken) {
        this.stopCameraOnly();
        return false;
      }

      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 48;
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d", { willReadFrequently: true });
      this.prevLuma = null;

      const FaceDetCtor = (
        window as unknown as {
          FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => NativeFaceDetector;
        }
      ).FaceDetector;
      if (FaceDetCtor) {
        try {
          this.faceDetector = new FaceDetCtor({ fastMode: true, maxDetectedFaces: 1 });
        } catch {
          this.faceDetector = null;
        }
      }

      this.emitSource(this.faceDetector ? "camera-face" : "camera-motion");
      this.scheduleCameraTick(token);
      return true;
    } catch {
      return false;
    }
  }

  private scheduleCameraTick(token: number): void {
    if (!this.running || token !== this.runToken) return;
    this.pollTimer = window.setTimeout(() => {
      void this.processCameraFrame(token)
        .catch(() => {})
        .finally(() => {
          if (this.running && token === this.runToken) {
            this.scheduleCameraTick(token);
          }
        });
    }, 100);
  }

  private async processCameraFrame(token: number): Promise<void> {
    if (!this.running || token !== this.runToken) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    if (!this.video || !this.canvas || !this.ctx || this.video.readyState < 2) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.drawImage(this.video, 0, 0, w, h);

    // Path A: Native hardware FaceDetector API (Android Chrome / Desktop Chromium)
    if (this.faceDetector) {
      try {
        const faces = await this.faceDetector.detect(this.canvas);
        if (!this.running || token !== this.runToken || !this.ctx || !this.canvas) return;
        if (faces.length > 0) {
          const box = faces[0].boundingBox;
          const cx = (box.x + box.width * 0.5) / w;
          const cy = (box.y + box.height * 0.5) / h;
          // Mirror X because front camera is selfie-mirrored: user moving right => +1
          const rawX = clamp((0.5 - cx) * 2.2, -1, 1);
          const rawY = clamp((0.5 - cy) * 1.8, -0.8, 0.8);
          this.emitSource("camera-face");
          this.emitSmoothed(rawX, rawY, true, "camera-face");
          return;
        }
      } catch {
        this.faceDetector = null;
      }
    }

    if (!this.running || token !== this.runToken || !this.ctx) return;

    // Path B: Universal low-CPU skin + motion centroid (works on every mobile/desktop browser)
    const frame = this.ctx.getImageData(0, 0, w, h).data;
    const pixelCount = w * h;
    const luma = new Uint8Array(pixelCount);

    let sumX = 0;
    let sumY = 0;
    let totalWeight = 0;
    let motionPixels = 0;

    for (let i = 0; i < pixelCount; i++) {
      const idx = i * 4;
      const r = frame[idx];
      const g = frame[idx + 1];
      const b = frame[idx + 2];

      const yVal = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      luma[i] = yVal;

      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const isSkin = yVal > 55 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173;

      let motion = 0;
      if (this.prevLuma) {
        const diff = Math.abs(yVal - this.prevLuma[i]);
        if (diff > 18) {
          motion = Math.min(3, diff / 20);
          motionPixels++;
        }
      }

      const weight = motion * 2.2 + (isSkin ? 0.85 : 0);
      if (weight > 0.4) {
        const px = i % w;
        const py = Math.floor(i / w);
        sumX += px * weight;
        sumY += py * weight;
        totalWeight += weight;
      }
    }

    this.prevLuma = luma;

    if (totalWeight > 18) {
      const cx = sumX / totalWeight / w;
      const cy = sumY / totalWeight / h;
      const rawX = clamp((0.5 - cx) * 2.1, -1, 1);
      const rawY = clamp((0.5 - cy) * 1.6, -0.75, 0.75);
      this.emitSource("camera-motion");
      this.emitSmoothed(rawX, rawY, motionPixels > 12 || totalWeight > 45, "camera-motion");
    } else {
      // Gently decay toward center if nobody is detected
      this.emitSmoothed(this.smoothX * 0.9, this.smoothY * 0.9, false, "camera-motion");
    }
  }

  private emitSmoothed(
    targetX: number,
    targetY: number,
    detected: boolean,
    source: PresenceSample["source"],
  ): void {
    const deadband = 0.03;
    const dx = Math.abs(targetX - this.smoothX) < deadband ? 0 : targetX - this.smoothX;
    const dy = Math.abs(targetY - this.smoothY) < deadband ? 0 : targetY - this.smoothY;
    this.smoothX = clamp(this.smoothX + dx * 0.28, -1, 1);
    this.smoothY = clamp(this.smoothY + dy * 0.25, -0.8, 0.8);
    this.callbacks.onSample({
      x: this.smoothX,
      y: this.smoothY,
      detected,
      source,
    });
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.running || this.mode === "off") return;
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const rawX = clamp((e.clientX / w - 0.5) * 2, -1, 1);
    const rawY = clamp((0.5 - e.clientY / h) * 1.5, -0.75, 0.75);
    this.emitSource("pointer");
    this.emitSmoothed(rawX, rawY, true, "pointer");
  };

  private handleDeviceOrientation = (e: DeviceOrientationEvent) => {
    if (!this.running || this.mode === "off") return;
    if (typeof e.gamma !== "number" || typeof e.beta !== "number") return;
    if (this.baselineGamma === null) this.baselineGamma = e.gamma;
    if (this.baselineBeta === null) this.baselineBeta = e.beta;
    const relGamma = e.gamma - this.baselineGamma;
    const relBeta = e.beta - this.baselineBeta;
    const rawX = clamp(relGamma / 32, -1, 1);
    const rawY = clamp(-relBeta / 35, -0.7, 0.7);
    this.emitSource("gyro");
    this.emitSmoothed(rawX, rawY, Math.abs(relGamma) > 3, "gyro");
  };

  private startSensorTracking(): void {
    this.baselineGamma = null;
    this.baselineBeta = null;
    window.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    window.addEventListener("deviceorientation", this.handleDeviceOrientation, { passive: true });
    this.emitSource("pointer");
  }

  private stopCameraOnly(): void {
    if (this.pollTimer !== null) {
      window.clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((tr) => tr.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }
    this.canvas = null;
    this.ctx = null;
    this.prevLuma = null;
    this.faceDetector = null;
  }

  public stop(): void {
    this.running = false;
    this.runToken++;
    this.stopCameraOnly();
    if (typeof window !== "undefined") {
      window.removeEventListener("pointermove", this.handlePointerMove);
      window.removeEventListener("deviceorientation", this.handleDeviceOrientation);
    }
  }
}
