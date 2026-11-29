import type { LanguageCode, TTSProviderId } from "@/types/companion";
import type { AudioLipSyncAnalyzer } from "./lip-sync";
import { sanitizeTextForSpeech } from "./sentence-splitter";

export interface TTSRequestOptions {
  provider: TTSProviderId;
  voice: string;
  language: LanguageCode;
  rate: number;
  pitch: string;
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
  private processing = false;
  private aborted = false;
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
    this.processing = true;
    this.onSpeakingChange?.(true);

    try {
      while (!this.aborted && this.queue.has(this.nextExpectedSequence)) {
        const item = this.queue.get(this.nextExpectedSequence)!;
        this.queue.delete(this.nextExpectedSequence);
        this.nextExpectedSequence++;

        const result = await item.audioPromise;
        if (this.aborted) break;

        if (result.blobUrl) {
          await this.playAudioUrl(result.blobUrl).catch(async () => {
            if (!this.aborted) {
              await this.speakWithBrowserSynthesis(item.text, item.options);
            }
          });
        } else {
          await this.speakWithBrowserSynthesis(item.text, item.options);
        }
      }
    } finally {
      this.processing = false;
      this.analyzer.setSyntheticSpeech(false);
      this.onSpeakingChange?.(false);
      this.cleanupUrls();
      for (const resolve of this.idleResolvers.splice(0)) {
        resolve();
      }
    }
  }

  private playAudioUrl(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const audio = this.ensureAudioElement();
      this.analyzer.ensureContext();
      this.analyzer.setSyntheticSpeech(false);

      const onEnded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("Audio playback failed"));
      };
      const cleanup = () => {
        audio.removeEventListener("ended", onEnded);
        audio.removeEventListener("error", onError);
      };

      audio.addEventListener("ended", onEnded);
      audio.addEventListener("error", onError);
      audio.src = url;
      void audio.play().catch((err) => {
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
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        resolve();
        return;
      }

      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = options.language;
      utterance.rate = Math.min(1.4, Math.max(0.7, options.rate));

      const voices = synth.getVoices();
      const matched = voices.find((v) =>
        v.lang.toLowerCase().startsWith(options.language.toLowerCase().slice(0, 2)),
      );
      if (matched) utterance.voice = matched;

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.analyzer.setSyntheticSpeech(false);
        resolve();
      };

      utterance.onstart = () => {
        this.analyzer.setSyntheticSpeech(true);
      };
      utterance.onend = finish;
      utterance.onerror = finish;

      // Safety timeout in case mobile WebView drops onend event
      const maxDurationMs = Math.min(20000, Math.max(3000, text.length * 140));
      window.setTimeout(finish, maxDurationMs);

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
    this.queue.clear();
    this.nextExpectedSequence = this.nextSubmitSequence;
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
