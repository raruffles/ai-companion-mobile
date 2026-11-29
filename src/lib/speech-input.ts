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
 * Hybrid mobile Speech-to-Text controller:
 * - Native Web Speech API (Push-to-Talk & Continuous VAD mode)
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

  private active = false;
  private continuous = false;
  private language: LanguageCode = "pt-BR";
  private provider: STTProviderId = "webspeech";
  private groqApiKey = "";

  private recordedChunks: BlobPart[] = [];
  private speechDetectedInChunk = false;
  private lastVoiceAt = 0;

  constructor(callbacks: SpeechInputCallbacks) {
    this.callbacks = callbacks;
  }

  public static isWebSpeechSupported(): boolean {
    if (typeof window === "undefined") return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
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

  public async start(): Promise<void> {
    if (this.active) return;
    this.active = true;
    this.callbacks.onStateChange?.(true);

    const canWebSpeech = SpeechInputController.isWebSpeechSupported();
    const useWhisper = this.provider === "groq-whisper" || !canWebSpeech;

    await this.startMicVadMonitor(useWhisper);

    if (!useWhisper && canWebSpeech) {
      this.startWebSpeech();
    }
  }

  public stop(): void {
    if (!this.active) return;
    this.active = false;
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
      this.mediaRecorder.stop();
    }
    this.stopMicVadMonitor();
  }

  private startWebSpeech(): void {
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
      if (interim.trim()) {
        this.callbacks.onBargeIn?.();
        this.callbacks.onInterim?.(interim.trim());
      }
      if (finalText.trim()) {
        this.callbacks.onFinal(finalText.trim());
        if (!this.continuous) {
          this.stop();
        }
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === "no-speech" && this.continuous && this.active) {
        return;
      }
      if (ev.error !== "aborted") {
        this.callbacks.onError?.(`STT error: ${ev.error}`);
      }
      if (!this.continuous) {
        this.stop();
      }
    };

    rec.onend = () => {
      if (this.active && this.continuous) {
        try {
          rec.start();
        } catch {
          this.stop();
        }
      } else if (this.active) {
        this.stop();
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch (err) {
      this.callbacks.onError?.(
        err instanceof Error ? err.message : "Failed to start SpeechRecognition",
      );
      this.stop();
    }
  }

  private async startMicVadMonitor(recordForWhisper: boolean): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      if (recordForWhisper) {
        this.callbacks.onError?.("Microphone API unavailable in this browser.");
        this.stop();
      }
      return;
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
        return;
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
        const level = Math.min(1, rms * 8);
        this.callbacks.onVoiceActivity?.(level);

        const now = performance.now();
        if (level > 0.16) {
          this.lastVoiceAt = now;
          this.speechDetectedInChunk = true;
          this.callbacks.onBargeIn?.();
        } else if (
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
    } catch {
      if (recordForWhisper) {
        this.callbacks.onError?.("Microphone permission denied.");
        this.stop();
      }
    }
  }

  private startMediaRecording(stream: MediaStream): void {
    this.recordedChunks = [];
    const mimeType = MediaRecorder.isTypeSupported("audio/webm")
      ? "audio/webm"
      : "";
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) {
        this.recordedChunks.push(ev.data);
      }
    };

    recorder.onstop = () => {
      const chunks = this.recordedChunks.splice(0);
      if (chunks.length > 0) {
        const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
        if (blob.size > 1500) {
          void this.transcribeWhisper(blob);
        }
      }
      if (this.active && this.continuous && this.mediaStream) {
        this.startMediaRecording(this.mediaStream);
      }
    };

    this.mediaRecorder = recorder;
    recorder.start(250);
  }

  private async transcribeWhisper(blob: Blob): Promise<void> {
    try {
      const form = new FormData();
      form.append("audio", new File([blob], "speech.webm", { type: blob.type }));
      form.append("language", this.language);
      if (this.groqApiKey) {
        form.append("apiKey", this.groqApiKey);
      }
      const res = await fetch("/api/stt", { method: "POST", body: form });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        this.callbacks.onError?.(err.error || "Groq Whisper failed");
        return;
      }
      const data = (await res.json()) as { text?: string };
      if (data.text?.trim()) {
        this.callbacks.onFinal(data.text.trim());
      }
    } catch (err) {
      this.callbacks.onError?.(
        err instanceof Error ? err.message : "Whisper upload failed",
      );
    }
  }

  private stopMicVadMonitor(): void {
    cancelAnimationFrame(this.vadRaf);
    this.mediaRecorder = null;
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
      this.analyser = null;
    }
  }
}
