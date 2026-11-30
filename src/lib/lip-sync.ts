import type { AmbientSoundId, VoiceFxMode } from "@/types/companion";

export type VisemeVowel = "aa" | "ih" | "ou" | "ee" | "oh";

export type VisemeWeights = Record<VisemeVowel, number>;

const EMPTY_VISEMES: VisemeWeights = {
  aa: 0,
  ih: 0,
  ou: 0,
  ee: 0,
  oh: 0,
};

type EffectiveVoiceFx = Exclude<VoiceFxMode, "auto">;

/**
 * Real-time Web Audio engine:
 * - Formant & RMS lip-sync analyzer (5 visemes + bass-beat detection)
 * - Real-time character voice DSP (Robot vocoder/ring-mod, Cyber AI, Bright Anime, Deep Tactical)
 * - Master Volume & Mute control (Alexa / Google style)
 * - Built-in offline procedural ambient soundscape (Rain / Cyber Focus)
 */
export class AudioLipSyncAnalyzer {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micAnalyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private fxInput: GainNode | null = null;
  private fxCleanup: (() => void) | null = null;
  private activeFx: EffectiveVoiceFx = "none";

  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));
  private micFreqData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(0));
  private timeData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
  private connectedElements = new WeakSet<HTMLMediaElement>();
  private micSource: MediaStreamAudioSourceNode | null = null;

  private ambientMode: AmbientSoundId = "off";
  private ambientCleanup: (() => void) | null = null;
  private masterVolume = 0.9;
  private muted = false;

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

      this.fxInput = this.ctx.createGain();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;

      this.analyser.connect(this.fxInput);
      this.masterGain.connect(this.ctx.destination);
      this.rebuildVoiceFxChain(this.activeFx);
    }
    return this.ctx;
  }

  public setVolume(volume: number, muted: boolean): void {
    this.masterVolume = Number.isFinite(volume) ? Math.min(1.2, Math.max(0, volume)) : 0.9;
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      const target = this.muted ? 0 : this.masterVolume;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  public getVolume(): number {
    return this.muted ? 0 : this.masterVolume;
  }

  public isMuted(): boolean {
    return this.muted || this.masterVolume <= 0.01;
  }

  public setVoiceFx(fx: EffectiveVoiceFx): void {
    if (this.activeFx === fx && this.fxCleanup) return;
    this.activeFx = fx;
    if (this.ctx && this.fxInput && this.masterGain) {
      this.rebuildVoiceFxChain(fx);
    }
  }

  private rebuildVoiceFxChain(fx: EffectiveVoiceFx): void {
    if (!this.ctx || !this.fxInput || !this.masterGain) return;
    this.fxCleanup?.();
    this.fxCleanup = null;

    const ctx = this.ctx;
    const input = this.fxInput;
    const output = this.masterGain;

    if (fx === "none") {
      // Warm studio clarity: gentle warmth + de-esser removes metallic mobile speaker harshness
      const warmth = ctx.createBiquadFilter();
      warmth.type = "lowshelf";
      warmth.frequency.value = 175;
      warmth.gain.value = 1.8;

      const deEsser = ctx.createBiquadFilter();
      deEsser.type = "peaking";
      deEsser.frequency.value = 6800;
      deEsser.Q.value = 1.4;
      deEsser.gain.value = -1.8;

      input.connect(warmth);
      warmth.connect(deEsser);
      deEsser.connect(output);

      this.fxCleanup = () => {
        try {
          input.disconnect();
          warmth.disconnect();
          deEsser.disconnect();
        } catch {
          // ignore
        }
      };
      return;
    }

    if (fx === "anime-bright") {
      const highPass = ctx.createBiquadFilter();
      highPass.type = "highpass";
      highPass.frequency.value = 135;

      const brilliance = ctx.createBiquadFilter();
      brilliance.type = "highshelf";
      brilliance.frequency.value = 3600;
      brilliance.gain.value = 4.2;

      input.connect(highPass);
      highPass.connect(brilliance);
      brilliance.connect(output);

      this.fxCleanup = () => {
        try {
          input.disconnect();
          highPass.disconnect();
          brilliance.disconnect();
        } catch {
          // ignore
        }
      };
      return;
    }

    if (fx === "deep-tactical") {
      const bass = ctx.createBiquadFilter();
      bass.type = "lowshelf";
      bass.frequency.value = 180;
      bass.gain.value = 4.5;

      const presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 2400;
      presence.Q.value = 1.2;
      presence.gain.value = 2.0;

      input.connect(bass);
      bass.connect(presence);
      presence.connect(output);

      this.fxCleanup = () => {
        try {
          input.disconnect();
          bass.disconnect();
          presence.disconnect();
        } catch {
          // ignore
        }
      };
      return;
    }

    if (fx === "cyber-ai") {
      // Sleek holographic AI voice: crisp presence + subtle micro-delay shimmer
      const dry = ctx.createGain();
      dry.gain.value = 0.72;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = "bandpass";
      bandpass.frequency.value = 1750;
      bandpass.Q.value = 0.75;

      const delay = ctx.createDelay(0.1);
      delay.delayTime.value = 0.017;

      const feedback = ctx.createGain();
      feedback.gain.value = 0.34;

      const wet = ctx.createGain();
      wet.gain.value = 0.42;

      const shimmerGain = ctx.createGain();
      shimmerGain.gain.value = 0.16;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = 46;
      const oscDepth = ctx.createGain();
      oscDepth.gain.value = 0.14;
      osc.connect(oscDepth);
      oscDepth.connect(shimmerGain.gain);
      osc.start();

      input.connect(dry);
      dry.connect(output);

      input.connect(bandpass);
      bandpass.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(wet);
      wet.connect(output);

      input.connect(shimmerGain);
      shimmerGain.connect(output);

      this.fxCleanup = () => {
        try {
          osc.stop();
          osc.disconnect();
          oscDepth.disconnect();
          input.disconnect();
          dry.disconnect();
          bandpass.disconnect();
          delay.disconnect();
          feedback.disconnect();
          wet.disconnect();
          shimmerGain.disconnect();
        } catch {
          // ignore
        }
      };
      return;
    }

    // "robot" — Unmistakable metallic robot vocoder: ring modulator + resonant comb delay + bandpass clarity
    const dry = ctx.createGain();
    dry.gain.value = 0.32;

    const ringGain = ctx.createGain();
    ringGain.gain.value = 0;

    const carrier = ctx.createOscillator();
    carrier.type = "sawtooth";
    carrier.frequency.value = 74;
    const carrierScale = ctx.createGain();
    carrierScale.gain.value = 0.75;
    carrier.connect(carrierScale);
    carrierScale.connect(ringGain.gain);
    carrier.start();

    const combDelay = ctx.createDelay(0.05);
    combDelay.delayTime.value = 0.011;
    const combFeedback = ctx.createGain();
    combFeedback.gain.value = 0.45;

    const voiceBand = ctx.createBiquadFilter();
    voiceBand.type = "bandpass";
    voiceBand.frequency.value = 1450;
    voiceBand.Q.value = 0.9;

    const wet = ctx.createGain();
    wet.gain.value = 0.85;

    input.connect(dry);
    dry.connect(output);

    input.connect(ringGain);
    ringGain.connect(voiceBand);
    voiceBand.connect(combDelay);
    combDelay.connect(combFeedback);
    combFeedback.connect(combDelay);
    combDelay.connect(wet);
    voiceBand.connect(wet);
    wet.connect(output);

    this.fxCleanup = () => {
      try {
        carrier.stop();
        carrier.disconnect();
        carrierScale.disconnect();
        input.disconnect();
        dry.disconnect();
        ringGain.disconnect();
        combDelay.disconnect();
        combFeedback.disconnect();
        voiceBand.disconnect();
        wet.disconnect();
      } catch {
        // ignore
      }
    };
  }

  /**
   * Plays a brief tactile synth chirp matching character style (e.g. Robot / Cyber AI).
   */
  public playCharacterCue(fx: EffectiveVoiceFx): void {
    if (this.muted || this.masterVolume <= 0.02) return;
    try {
      const ctx = this.ensureContext();
      const out = this.masterGain ?? ctx.destination;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      if (fx === "robot") {
        osc.type = "square";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.setValueAtTime(780, now + 0.06);
        osc.frequency.setValueAtTime(640, now + 0.12);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      } else if (fx === "cyber-ai") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      }
      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.22);
    } catch {
      // ignore Web Audio autoplay restriction
    }
  }

  /**
   * Procedural offline focus/ambient soundscape (Rain / Focus mode).
   */
  public setAmbientSound(mode: AmbientSoundId): void {
    if (this.ambientMode === mode && (mode === "off" || this.ambientCleanup)) return;
    this.ambientCleanup?.();
    this.ambientCleanup = null;
    this.ambientMode = mode;

    if (mode === "off") return;

    try {
      const ctx = this.ensureContext();
      const out = this.masterGain ?? ctx.destination;

      if (mode === "rain") {
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.04 * white) / 1.04;
          data[i] = lastOut * 2.4;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 900;
        filter.Q.value = 0.5;

        const gain = ctx.createGain();
        gain.gain.value = 0.14;

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        noise.start();

        this.ambientCleanup = () => {
          try {
            noise.stop();
            noise.disconnect();
            filter.disconnect();
            gain.disconnect();
          } catch {
            // ignore
          }
        };
        return;
      }

      // "cyber-focus" warm ambient synth pad
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = "sine";
      osc2.type = "triangle";
      osc1.frequency.value = 110;
      osc2.frequency.value = 164.81;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 420;

      const gain = ctx.createGain();
      gain.gain.value = 0.055;

      osc1.connect(lowpass);
      osc2.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(out);
      osc1.start();
      osc2.start();

      this.ambientCleanup = () => {
        try {
          osc1.stop();
          osc2.stop();
          osc1.disconnect();
          osc2.disconnect();
          lowpass.disconnect();
          gain.disconnect();
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore autoplay block before gesture
    }
  }

  public connectMediaElement(el: HTMLMediaElement): void {
    const ctx = this.ensureContext();
    if (!this.analyser || this.connectedElements.has(el)) return;
    try {
      const source = ctx.createMediaElementSource(el);
      source.connect(this.analyser);
      this.connectedElements.add(el);
    } catch (err) {
      console.warn("MediaElementSource already attached or unavailable:", err);
    }
  }

  public connectMicrophone(stream: MediaStream): void {
    const ctx = this.ensureContext();
    this.disconnectMicrophone();
    // Dedicated analyser disconnected from destination so live mic NEVER causes speaker feedback
    if (!this.micAnalyser) {
      this.micAnalyser = ctx.createAnalyser();
      this.micAnalyser.fftSize = 1024;
      this.micAnalyser.smoothingTimeConstant = 0.45;
      this.micFreqData = new Uint8Array(new ArrayBuffer(this.micAnalyser.frequencyBinCount));
    }
    this.micSource = ctx.createMediaStreamSource(stream);
    this.micSource.connect(this.micAnalyser);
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
        // ignore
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

  private bandEnergyFrom(
    data: Uint8Array<ArrayBuffer>,
    minHz: number,
    maxHz: number,
  ): number {
    if (!this.ctx || data.length === 0) return 0;
    const nyquist = this.ctx.sampleRate / 2;
    const binHz = nyquist / data.length;
    const start = Math.max(0, Math.floor(minHz / binHz));
    const end = Math.min(data.length - 1, Math.ceil(maxHz / binHz));
    if (end <= start) return 0;
    let sum = 0;
    for (let i = start; i <= end; i++) {
      sum += data[i] / 255;
    }
    return sum / (end - start + 1);
  }

  private bandEnergy(minHz: number, maxHz: number): number {
    if (!this.analyser) return 0;
    return this.bandEnergyFrom(this.freqData, minHz, maxHz);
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
      const order: VisemeVowel[] = ["aa", "ee", "oh", "ih", "ou"];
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

  public sampleBeatEnergy(): { energy: number; isBeat: boolean } {
    const activeAnalyser = this.micSource && this.micAnalyser ? this.micAnalyser : this.analyser;
    const activeData = this.micSource && this.micAnalyser ? this.micFreqData : this.freqData;
    if (!activeAnalyser || !this.ctx || activeData.length === 0) {
      return { energy: 0, isBeat: false };
    }
    activeAnalyser.getByteFrequencyData(activeData);
    const bass = this.bandEnergyFrom(activeData, 40, 180);
    this.beatAverage = this.beatAverage * 0.94 + bass * 0.06;
    const isBeat = bass > Math.max(0.22, this.beatAverage * 1.32);
    return { energy: Math.min(1, bass * 1.35), isBeat };
  }

  public dispose(): void {
    this.disconnectMicrophone();
    this.ambientCleanup?.();
    this.ambientCleanup = null;
    this.fxCleanup?.();
    this.fxCleanup = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.analyser = null;
      this.micAnalyser = null;
      this.fxInput = null;
      this.masterGain = null;
    }
  }
}
