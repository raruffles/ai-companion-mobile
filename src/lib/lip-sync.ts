export type VisemeVowel = "aa" | "ih" | "ou" | "ee" | "oh";

export type VisemeWeights = Record<VisemeVowel, number>;

const EMPTY_VISEMES: VisemeWeights = {
  aa: 0,
  ih: 0,
  ou: 0,
  ee: 0,
  oh: 0,
};

/**
 * Real-time Web Audio AnalyserNode formant & RMS lip-sync analyzer,
 * plus music bass-beat detection and synthetic fallback for offline SpeechSynthesis.
 */
export class AudioLipSyncAnalyzer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));
  private timeData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
  private connectedElements = new WeakSet<HTMLMediaElement>();
  private micSource: MediaStreamAudioSourceNode | null = null;

  private smoothed: VisemeWeights = { ...EMPTY_VISEMES };
  private peakRms = 0.06;
  private lastActiveAt = 0;
  private syntheticActive = false;
  private syntheticPhase = 0;
  private beatAverage = 0.08;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.45;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
      this.timeData = new Float32Array(new ArrayBuffer(this.analyser.fftSize));
    }
    return this.ctx;
  }

  public connectMediaElement(el: HTMLMediaElement): void {
    const ctx = this.ensureContext();
    if (!this.analyser || this.connectedElements.has(el)) return;
    try {
      const source = ctx.createMediaElementSource(el);
      source.connect(this.analyser);
      this.analyser.connect(ctx.destination);
      this.connectedElements.add(el);
    } catch (err) {
      console.warn("MediaElementSource already attached or unavailable:", err);
    }
  }

  public connectMicrophone(stream: MediaStream): void {
    const ctx = this.ensureContext();
    this.disconnectMicrophone();
    if (!this.analyser) return;
    this.micSource = ctx.createMediaStreamSource(stream);
    this.micSource.connect(this.analyser);
  }

  public connectNode(node: AudioNode): void {
    this.ensureContext();
    if (!this.analyser) return;
    node.connect(this.analyser);
  }

  public disconnectMicrophone(): void {
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // ignore already disconnected node
      }
      this.micSource = null;
    }
  }

  public setSyntheticSpeech(active: boolean): void {
    this.syntheticActive = active;
    if (!active) {
      this.syntheticPhase = 0;
    }
  }

  private bandEnergy(minHz: number, maxHz: number): number {
    if (!this.ctx || !this.analyser || this.freqData.length === 0) return 0;
    const nyquist = this.ctx.sampleRate / 2;
    const binHz = nyquist / this.freqData.length;
    const start = Math.max(0, Math.floor(minHz / binHz));
    const end = Math.min(this.freqData.length - 1, Math.ceil(maxHz / binHz));
    if (end <= start) return 0;
    let sum = 0;
    for (let i = start; i <= end; i++) {
      sum += this.freqData[i] / 255;
    }
    return sum / (end - start + 1);
  }

  public sampleVisemes(deltaSeconds: number, isSpeaking: boolean): VisemeWeights {
    const dt = Math.min(0.05, Math.max(0.001, deltaSeconds));
    const target: VisemeWeights = { ...EMPTY_VISEMES };

    if (isSpeaking && this.syntheticActive) {
      this.syntheticPhase += dt * 11.5;
      const env = Math.max(
        0,
        0.45 + 0.38 * Math.sin(this.syntheticPhase) + 0.17 * Math.sin(this.syntheticPhase * 2.3),
      );
      const selector = Math.floor(this.syntheticPhase * 0.45) % 5;
      const order: VisemeVowel[] = ["aa", "eh" as never, "oh", "ih", "ou"].map((v) =>
        v === ("eh" as never) ? "ee" : v,
      ) as VisemeVowel[];
      const mainVowel = order[selector];
      const nextVowel = order[(selector + 1) % order.length];
      target[mainVowel] = Math.min(0.75, env * 0.78);
      target[nextVowel] = Math.min(0.35, env * 0.3);
    } else if (isSpeaking && this.analyser && this.ctx) {
      this.analyser.getFloatTimeDomainData(this.timeData);
      this.analyser.getByteFrequencyData(this.freqData);

      let sq = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        const s = this.timeData[i];
        sq += s * s;
      }
      const rms = Math.sqrt(sq / Math.max(1, this.timeData.length));
      this.peakRms = Math.max(0.05, this.peakRms * 0.994, rms);
      const normAmp = Math.min(1, (rms / this.peakRms) ** 0.72);

      const now = performance.now();
      if (normAmp > 0.06) {
        this.lastActiveAt = now;
      }
      const silent = normAmp < 0.045 || now - this.lastActiveAt > 180;

      if (!silent) {
        // Approximate vowel formant energy bands across speech frequencies
        const lowBand = this.bandEnergy(240, 580);
        const lowMidBand = this.bandEnergy(580, 950);
        const midBand = this.bandEnergy(950, 1550);
        const highMidBand = this.bandEnergy(1550, 2600);

        const raw: VisemeWeights = {
          ou: lowBand * 0.9 * normAmp,
          oh: (lowBand * 0.5 + lowMidBand * 0.75) * normAmp,
          aa: (lowMidBand * 0.65 + midBand * 0.9) * normAmp,
          ee: (midBand * 0.45 + highMidBand * 0.85) * normAmp,
          ih: highMidBand * 0.95 * normAmp,
        };

        const ranked = (Object.entries(raw) as Array<[VisemeVowel, number]>).sort(
          (a, b) => b[1] - a[1],
        );
        const [winner, winnerVal] = ranked[0];
        const [runner, runnerVal] = ranked[1];

        target[winner] = Math.min(0.78, Math.max(normAmp * 0.55, winnerVal));
        target[runner] = Math.min(0.36, runnerVal * 0.55);
      }
    }

    for (const key of Object.keys(EMPTY_VISEMES) as VisemeVowel[]) {
      const from = this.smoothed[key];
      const to = target[key];
      const speed = to > from ? 42 : 24;
      const k = 1 - Math.exp(-speed * dt);
      const val = from + (to - from) * k;
      this.smoothed[key] = val < 0.01 ? 0 : val;
    }

    return { ...this.smoothed };
  }

  /**
   * Measures low-frequency beat intensity (40–180Hz) for Music Reactive Mode.
   */
  public sampleBeatEnergy(): { energy: number; isBeat: boolean } {
    if (!this.analyser || !this.ctx || this.freqData.length === 0) {
      return { energy: 0, isBeat: false };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const bass = this.bandEnergy(40, 180);
    this.beatAverage = this.beatAverage * 0.94 + bass * 0.06;
    const isBeat = bass > Math.max(0.22, this.beatAverage * 1.32);
    return { energy: Math.min(1, bass * 1.35), isBeat };
  }

  public dispose(): void {
    this.disconnectMicrophone();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.analyser = null;
    }
  }
}
