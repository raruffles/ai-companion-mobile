import type { LanguageCode, STTProviderId } from "@/types/companion";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface SpeechInputCallbacks {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onVoiceActivity?: (level: number) => void;
  onBargeIn?: () => void;
  onStateChange?: (listening: boolean) => void;
  onError?: (message: string) => void;
}

/**
 * Hybrid always-on mobile Speech-to-Text controller:
 * - Native Web Speech API (Always-On continuous loop + Push-to-Talk)
 * - Echo-safe half-duplex pause/resume while TTS is speaking
 * - Resilient auto-restart on transient drops
 * - Groq Whisper Free fallback via MediaRecorder + /api/stt
 */
export class SpeechInputController {
  private callbacks: SpeechInputCallbacks;
  private recognition: SpeechRecognitionLike | null = null;
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private vadRaf = 0;
  private restartTimer: number | null = null;

  private active = false;
  private pausedForTts = false;
  private resumePending = false;
  private continuous = true;
  private language: LanguageCode = "pt-BR";
  private provider: STTProviderId = "webspeech";
  private groqApiKey = "";
  private consecutiveErrors = 0;

  private recordedChunks: BlobPart[] = [];
  private speechDetectedInChunk = false;
  private lastVoiceAt = 0;
  private lastResumedAt = 0;
  private lastFinalNorm = "";
  private lastFinalAt = 0;

  constructor(callbacks: SpeechInputCallbacks) {
    this.callbacks = callbacks;
  }

  public static isWebSpeechSupported(): boolean {
    if (typeof window === "undefined") return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  public isActive(): boolean {
    return this.active;
  }

  public configure(opts: {
    language: LanguageCode;
    provider: STTProviderId;
    continuous: boolean;
    groqApiKey?: string;
  }): void {
    this.language = opts.language;
    this.provider = opts.provider;
    this.continuous = opts.continuous;
    this.groqApiKey = opts.groqApiKey ?? "";
    if (this.recognition) {
      this.recognition.lang = opts.language;
      this.recognition.continuous = opts.continuous;
    }
  }

  public async start(options?: { silentError?: boolean }): Promise<boolean> {
    if (this.active) return true;
    this.active = true;
    this.pausedForTts = false;
    this.consecutiveErrors = 0;
    this.clearRestartTimer();

    const canWebSpeech = SpeechInputController.isWebSpeechSupported();
    const useWhisper = this.provider === "groq-whisper" || !canWebSpeech;

    // CRITICAL ANDROID/MOBILE FIX:
    // Never hold a competing getUserMedia stream while Web Speech API is active — on Android Chrome
    // only one capture stream can own the mic hardware at a time! Reserve getUserMedia for Whisper.
    if (!useWhisper && canWebSpeech) {
      this.callbacks.onStateChange?.(true);
      this.startWebSpeech(Boolean(options?.silentError));
      return true;
    }

    const micOk = await this.startMicVadMonitor(true, Boolean(options?.silentError));
    if (!this.active) return false;

    if (micOk) {
      this.callbacks.onStateChange?.(true);
      return true;
    }

    this.active = false;
    this.callbacks.onStateChange?.(false);
    return false;
  }

  /**
   * Temporarily suspends recognition while assistant TTS plays so smartphone
   * speakers do not trigger self-echo loops, keeping always-on intent alive.
   */
  public pauseForTts(): void {
    if (!this.active) return;
    const wasAlreadyPaused = this.pausedForTts && !this.resumePending;
    this.pausedForTts = true;
    this.resumePending = false;
    this.clearRestartTimer();
    if (wasAlreadyPaused && !this.recognition) return;
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      // Detach handlers BEFORE abort() so queued onend/onerror cannot trigger a premature restart
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
    if (this.mediaRecorder && this.mediaRecorder.state === "recording") {
      try {
        this.speechDetectedInChunk = false;
        this.recordedChunks = [];
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
  }

  /**
   * Resumes always-on listening right after TTS audio finishes playing.
   * Keeps pausedForTts=true throughout the 650ms cooldown so Whisper VAD and
   * stray events cannot fire during speaker echo decay.
   */
  public resumeAfterTts(): void {
    if (!this.active || !this.pausedForTts || this.resumePending) return;
    this.resumePending = true;
    this.clearRestartTimer();

    this.restartTimer = window.setTimeout(() => {
      this.restartTimer = null;
      if (!this.active || !this.resumePending) return;
      this.resumePending = false;
      this.pausedForTts = false;
      this.lastResumedAt = Date.now();
      const canWebSpeech = SpeechInputController.isWebSpeechSupported();
      const useWhisper = this.provider === "groq-whisper" || !canWebSpeech;
      if (!useWhisper && canWebSpeech) {
        this.startWebSpeech(true);
      } else if (useWhisper && this.mediaStream) {
        this.startMediaRecording(this.mediaStream);
      }
      this.callbacks.onStateChange?.(true);
    }, 650);
  }

  public stop(): void {
    if (!this.active) return;
    this.active = false;
    this.pausedForTts = false;
    this.resumePending = false;
    this.clearRestartTimer();
    this.callbacks.onStateChange?.(false);
    this.callbacks.onVoiceActivity?.(0);

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.stopMicVadMonitor();
  }

  private clearRestartTimer(): void {
    if (this.restartTimer !== null) {
      window.clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  private scheduleWebSpeechRestart(): void {
    if (!this.active || !this.continuous || this.pausedForTts) return;
    this.clearRestartTimer();
    const delay = Math.min(2000, 260 + this.consecutiveErrors * 350);
    this.restartTimer = window.setTimeout(() => {
      if (this.active && this.continuous && !this.pausedForTts) {
        this.startWebSpeech(true);
      }
    }, delay);
  }

  private startWebSpeech(silentError = false): void {
    if (!this.active || this.pausedForTts) return;
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = this.language;
    rec.continuous = this.continuous;
    rec.interimResults = true;

    rec.onresult = (event) => {
      this.consecutiveErrors = 0;
      if (this.pausedForTts) return;
      let interim = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript ?? "";
        if (res.isFinal) {
          finalText += transcript;
        } else {
          interim += transcript;
        }
      }
      const cleanInterim = interim.trim();
      const nowMs = Date.now();
      if (cleanInterim) {
        if (cleanInterim.length >= 5 && nowMs - this.lastResumedAt > 450) {
          this.callbacks.onBargeIn?.();
        }
        this.callbacks.onInterim?.(cleanInterim);
      }
      const cleanFinal = finalText.trim();
      if (cleanFinal) {
        const norm = cleanFinal.toLowerCase().replace(/\s+/g, " ");
        // Deduplicate back-to-back Android Chrome SpeechRecognition identical onFinal events
        if (norm === this.lastFinalNorm && nowMs - this.lastFinalAt < 1800) {
          return;
        }
        this.lastFinalNorm = norm;
        this.lastFinalAt = nowMs;
        this.callbacks.onFinal(cleanFinal);
        if (!this.continuous) {
          this.stop();
        }
      }
    };

    rec.onerror = (ev) => {
      if (this.pausedForTts) return;
      if (ev.error === "no-speech" || ev.error === "aborted") {
        return;
      }
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        if (!silentError) {
          this.callbacks.onError?.(`STT permission: ${ev.error}`);
        }
        this.stop();
        return;
      }
      this.consecutiveErrors++;
      if (!silentError && this.consecutiveErrors <= 1) {
        this.callbacks.onError?.(`STT: ${ev.error}`);
      }
      if (!this.continuous) {
        this.stop();
      }
    };

    rec.onend = () => {
      if (this.recognition === rec) {
        this.recognition = null;
      }
      if (this.pausedForTts) return;
      if (this.active && this.continuous) {
        this.scheduleWebSpeechRestart();
      } else if (this.active) {
        this.stop();
      }
    };

    this.recognition = rec;
    this.lastResumedAt = Date.now();
    try {
      rec.start();
    } catch (err) {
      this.recognition = null;
      if (this.continuous && this.active && !this.pausedForTts) {
        this.consecutiveErrors++;
        if (this.consecutiveErrors <= 4) {
          this.scheduleWebSpeechRestart();
          return;
        }
      }
      if (!silentError) {
        this.callbacks.onError?.(
          err instanceof Error ? err.message : "Failed to start SpeechRecognition",
        );
      }
      this.stop();
    }
  }

  private async startMicVadMonitor(
    recordForWhisper: boolean,
    silentError: boolean,
  ): Promise<boolean> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      if (recordForWhisper && !silentError) {
        this.callbacks.onError?.("Microphone API unavailable in this browser.");
        this.stop();
      }
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (!this.active) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }

      this.mediaStream = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();
      const source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      source.connect(this.analyser);

      if (recordForWhisper && typeof MediaRecorder !== "undefined") {
        this.startMediaRecording(stream);
      }

      const buf = new Float32Array(this.analyser.fftSize);
      const tick = () => {
        if (!this.active || !this.analyser) return;
        this.analyser.getFloatTimeDomainData(buf);
        let sq = 0;
        for (let i = 0; i < buf.length; i++) sq += buf[i] * buf[i];
        const rms = Math.sqrt(sq / buf.length);
        const level = this.pausedForTts ? 0 : Math.min(1, rms * 8);
        this.callbacks.onVoiceActivity?.(level);

        const now = performance.now();
        if (!this.pausedForTts && level > 0.16) {
          this.lastVoiceAt = now;
          this.speechDetectedInChunk = true;
          if (Date.now() - this.lastResumedAt > 450) {
            this.callbacks.onBargeIn?.();
          }
        } else if (
          !this.pausedForTts &&
          recordForWhisper &&
          this.speechDetectedInChunk &&
          this.lastVoiceAt > 0 &&
          now - this.lastVoiceAt > 1250
        ) {
          this.speechDetectedInChunk = false;
          this.lastVoiceAt = 0;
          if (this.mediaRecorder && this.mediaRecorder.state === "recording") {
            this.mediaRecorder.stop();
          }
        }

        this.vadRaf = requestAnimationFrame(tick);
      };
      this.vadRaf = requestAnimationFrame(tick);
      return true;
    } catch {
      if (recordForWhisper) {
        if (!silentError) {
          this.callbacks.onError?.("Microphone permission denied.");
        }
        this.stop();
      }
      return false;
    }
  }

  private startMediaRecording(stream: MediaStream): void {
    if (this.pausedForTts) return;
    this.recordedChunks = [];
    const mimeType = MediaRecorder.isTypeSupported("audio/webm")
      ? "audio/webm"
      : "";
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0 && !this.pausedForTts) {
        this.recordedChunks.push(ev.data);
      }
    };

    recorder.onstop = () => {
      const chunks = this.recordedChunks.splice(0);
      if (chunks.length > 0 && !this.pausedForTts) {
        const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
        if (blob.size > 1500) {
          void this.transcribeWhisper(blob);
        }
      }
      if (this.active && this.continuous && !this.pausedForTts && this.mediaStream) {
        this.startMediaRecording(this.mediaStream);
      }
    };

    this.mediaRecorder = recorder;
    this.lastResumedAt = Date.now();
    recorder.start(250);
  }

  private async transcribeWhisper(blob: Blob): Promise<void> {
    try {
      const form = new FormData();
      form.append("audio", blob, "speech.webm");
      form.append("language", this.language.slice(0, 2));
      if (this.groqApiKey) {
        form.append("apiKey", this.groqApiKey);
      }
      const res = await fetch("/api/stt", { method: "POST", body: form });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "STT failed" }));
        this.callbacks.onError?.(err.error ?? `STT HTTP ${res.status}`);
        return;
      }
      const data = (await res.json()) as { text?: string };
      if (data.text?.trim()) {
        this.callbacks.onFinal(data.text.trim());
      }
    } catch (err) {
      this.callbacks.onError?.(
        err instanceof Error ? err.message : "Whisper transcription error",
      );
    }
  }

  private stopMicVadMonitor(): void {
    cancelAnimationFrame(this.vadRaf);
    this.vadRaf = 0;
    this.analyser = null;
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    this.mediaRecorder = null;
  }
}
