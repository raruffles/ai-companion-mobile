import type { LanguageCode, TTSProviderId, VoiceFxMode } from "@/types/companion";
import type { AudioLipSyncAnalyzer } from "./lip-sync";
import { sanitizeTextForSpeech } from "./sentence-splitter";

export interface TTSRequestOptions {
  provider: TTSProviderId;
  voice: string;
  language: LanguageCode;
  rate: number;
  pitch: string;
  voiceFx?: Exclude<VoiceFxMode, "auto">;
  webSpeechPitch?: number;
  volume?: number;
  muted?: boolean;
  kokoroUrl?: string;
}

interface QueuedSpeechItem {
  sequence: number;
  text: string;
  options: TTSRequestOptions;
  audioPromise: Promise<{ blobUrl?: string; fallbackBrowserSpeech: boolean }>;
}

export class TTSQueueManager {
  private analyzer: AudioLipSyncAnalyzer;
  private audioEl: HTMLAudioElement | null = null;
  private queue = new Map<number, QueuedSpeechItem>();
  private nextExpectedSequence = 0;
  private nextSubmitSequence = 0;
  private drainGeneration = 0;
  private processing = false;
  private aborted = false;
  private abortActivePlayback: (() => void) | null = null;
  private activeObjectUrls: string[] = [];
  private onSpeakingChange?: (speaking: boolean) => void;
  private idleResolvers: Array<() => void> = [];

  constructor(
    analyzer: AudioLipSyncAnalyzer,
    onSpeakingChange?: (speaking: boolean) => void,
  ) {
    this.analyzer = analyzer;
    this.onSpeakingChange = onSpeakingChange;
  }

  private ensureAudioElement(): HTMLAudioElement {
    if (!this.audioEl) {
      const el = new Audio();
      el.crossOrigin = "anonymous";
      el.preload = "auto";
      this.analyzer.connectMediaElement(el);
      this.audioEl = el;
    }
    return this.audioEl;
  }

  public enqueue(rawText: string, options: TTSRequestOptions): void {
    const clean = sanitizeTextForSpeech(rawText);
    if (!clean) return;
    if (options.muted || (typeof options.volume === "number" && options.volume <= 0.01)) {
      return;
    }
    this.aborted = false;

    const sequence = this.nextSubmitSequence++;
    const audioPromise = this.fetchSpeechAudio(clean, options);
    this.queue.set(sequence, { sequence, text: clean, options, audioPromise });

    if (!this.processing) {
      void this.drain();
    }
  }

  private async fetchSpeechAudio(
    text: string,
    options: TTSRequestOptions,
  ): Promise<{ blobUrl?: string; fallbackBrowserSpeech: boolean }> {
    if (options.provider === "webspeech") {
      return { fallbackBrowserSpeech: true };
    }

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          voice: options.voice,
          provider: options.provider,
          language: options.language,
          rate: options.rate,
          pitch: options.pitch,
          kokoroUrl: options.kokoroUrl,
        }),
      });

      if (!res.ok) {
        return { fallbackBrowserSpeech: true };
      }

      const blob = await res.blob();
      if (blob.size < 128) {
        return { fallbackBrowserSpeech: true };
      }

      const blobUrl = URL.createObjectURL(blob);
      this.activeObjectUrls.push(blobUrl);
      return { blobUrl, fallbackBrowserSpeech: false };
    } catch {
      return { fallbackBrowserSpeech: true };
    }
  }

  private async drain(): Promise<void> {
    const gen = ++this.drainGeneration;
    this.processing = true;
    this.onSpeakingChange?.(true);

    try {
      while (!this.aborted && gen === this.drainGeneration && this.queue.has(this.nextExpectedSequence)) {
        const item = this.queue.get(this.nextExpectedSequence)!;
        this.queue.delete(this.nextExpectedSequence);
        this.nextExpectedSequence++;

        const result = await item.audioPromise;
        if (this.aborted || gen !== this.drainGeneration) break;

        // Respect live user mute / volume state instead of overwriting with stale queued snapshots
        if (this.analyzer.isMuted()) {
          continue;
        }

        if (result.blobUrl) {
          await this.playAudioUrl(result.blobUrl).catch(async () => {
            if (!this.aborted && gen === this.drainGeneration && !this.analyzer.isMuted()) {
              await this.speakWithBrowserSynthesis(item.text, item.options);
            }
          });
        } else {
          await this.speakWithBrowserSynthesis(item.text, item.options);
        }
      }
    } finally {
      if (gen === this.drainGeneration) {
        this.processing = false;
        this.abortActivePlayback = null;
        this.analyzer.setSyntheticSpeech(false);
        this.onSpeakingChange?.(false);
        this.cleanupUrls();
        for (const resolve of this.idleResolvers.splice(0)) {
          resolve();
        }
      }
    }
  }

  private playAudioUrl(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const audio = this.ensureAudioElement();
      this.analyzer.ensureContext();
      this.analyzer.setSyntheticSpeech(false);

      let settled = false;
      const cleanup = () => {
        audio.removeEventListener("ended", onEnded);
        audio.removeEventListener("error", onError);
        audio.removeEventListener("abort", onEnded);
        audio.removeEventListener("emptied", onEnded);
        if (this.abortActivePlayback === onAbort) {
          this.abortActivePlayback = null;
        }
      };
      const onEnded = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };
      const onError = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error("Audio playback failed"));
      };

      this.abortActivePlayback = onAbort;
      audio.addEventListener("ended", onEnded);
      audio.addEventListener("error", onError);
      audio.addEventListener("abort", onEnded);
      audio.addEventListener("emptied", onEnded);
      audio.src = url;
      void audio.play().catch((err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      });
    });
  }

  private speakWithBrowserSynthesis(
    text: string,
    options: TTSRequestOptions,
  ): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || this.analyzer.isMuted()) {
        resolve();
        return;
      }

      if (options.voiceFx === "robot") {
        this.analyzer.playCharacterCue("robot");
      }

      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = options.language;
      utterance.rate = Math.min(1.25, Math.max(0.85, options.rate));
      utterance.pitch = Math.min(1.3, Math.max(0.85, options.webSpeechPitch ?? 1.06));
      utterance.volume = Math.min(1, Math.max(0, this.analyzer.getVolume()));

      const voices = synth.getVoices();
      const langPrefix = options.language.toLowerCase().slice(0, 2);
      const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
      const femaleVoices = langVoices.filter((v) =>
        /(google|luciana|maria|francisca|thalita|fernanda|vitoria|camila|female|mulher|ava|emma)/i.test(
          v.name,
        ),
      );
      const pool = femaleVoices.length > 0 ? femaleVoices : langVoices;
      if (pool.length > 0) {
        // Map selected neural voice name deterministically across distinct available voices
        let hash = 0;
        for (let i = 0; i < options.voice.length; i++) {
          hash = (hash * 31 + options.voice.charCodeAt(i)) >>> 0;
        }
        utterance.voice = pool[hash % pool.length];
      }

      let settled = false;
      let safetyTimer = 0;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        if (this.abortActivePlayback === finish) {
          this.abortActivePlayback = null;
        }
        this.analyzer.setSyntheticSpeech(false);
        resolve();
      };

      this.abortActivePlayback = finish;
      utterance.onstart = () => {
        this.analyzer.setSyntheticSpeech(true);
      };
      utterance.onend = finish;
      utterance.onerror = finish;

      const maxDurationMs = Math.min(20000, Math.max(3000, text.length * 140));
      safetyTimer = window.setTimeout(finish, maxDurationMs);

      this.analyzer.setSyntheticSpeech(true);
      synth.speak(utterance);
    });
  }

  public waitUntilIdle(): Promise<void> {
    if (!this.processing && this.queue.size === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  public stop(): void {
    this.aborted = true;
    this.drainGeneration++;
    this.processing = false;
    this.queue.clear();
    this.nextExpectedSequence = this.nextSubmitSequence;

    const abortPlayback = this.abortActivePlayback;
    this.abortActivePlayback = null;
    abortPlayback?.();

    this.analyzer.setSyntheticSpeech(false);

    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute("src");
      this.audioEl.load();
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    this.onSpeakingChange?.(false);
    this.cleanupUrls();
    for (const resolve of this.idleResolvers.splice(0)) {
      resolve();
    }
  }

  private cleanupUrls(): void {
    for (const url of this.activeObjectUrls.splice(0)) {
      URL.revokeObjectURL(url);
    }
  }
}
