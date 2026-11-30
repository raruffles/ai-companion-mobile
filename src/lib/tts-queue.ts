import type { LanguageCode, TTSProviderId, VoiceFxMode } from "@/types/companion";
import type { AudioLipSyncAnalyzer } from "./lip-sync";
import { sanitizeTextForSpeech } from "./sentence-splitter";

export interface TTSRequestOptions {
  provider: TTSProviderId;
  voice: string;
  geminiVoice?: string;
  geminiApiKey?: string;
  language: LanguageCode;
  rate: number;
  pitch: string;
  voiceFx?: Exclude<VoiceFxMode, "auto">;
  webSpeechPitch?: number;
  volume?: number;
  muted?: boolean;
  kokoroUrl?: string;
}

interface FetchedSpeechAudio {
  arrayBuffer?: ArrayBuffer;
  mimeType?: string;
  engine?: string;
  fallbackBrowserSpeech: boolean;
}

interface QueuedSpeechItem {
  sequence: number;
  text: string;
  options: TTSRequestOptions;
  audioPromise: Promise<FetchedSpeechAudio>;
}

/**
 * Low-latency sentence-queued neural TTS player.
 * Uses Web Audio API (decodeAudioData + AudioBufferSourceNode) as primary playback
 * so mobile browsers (Poco M3 / Android Chrome) NEVER fail with HTMLAudioElement
 * autoplay NotAllowedError and silently degrade to robotic Android WebSpeech.
 */
export class TTSQueueManager {
  private analyzer: AudioLipSyncAnalyzer;
  private audioEl: HTMLAudioElement | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private queue = new Map<number, QueuedSpeechItem>();
  private nextExpectedSequence = 0;
  private nextSubmitSequence = 0;
  private drainGeneration = 0;
  private processing = false;
  private turnLocked = false;
  private turnWakeResolver: (() => void) | null = null;
  private aborted = false;
  private abortActivePlayback: (() => void) | null = null;
  private activeObjectUrls: string[] = [];
  private onSpeakingChange?: (speaking: boolean) => void;
  private idleResolvers: Array<() => void> = [];
  public lastEngine = "";

  constructor(
    analyzer: AudioLipSyncAnalyzer,
    onSpeakingChange?: (speaking: boolean) => void,
  ) {
    this.analyzer = analyzer;
    this.onSpeakingChange = onSpeakingChange;
  }

  /**
   * Holds the active speaking session across streamed sentence chunks so
   * drain() never prematurely emits onSpeakingChange(false) mid-reply and
   * never re-opens the microphone between sentences.
   */
  public beginTurn(): void {
    this.aborted = false;
    this.turnLocked = true;
  }

  public endTurn(): void {
    if (!this.turnLocked) return;
    this.turnLocked = false;
    this.wakeDrainWaiter();
    if (!this.processing && this.queue.size === 0) {
      for (const resolve of this.idleResolvers.splice(0)) {
        resolve();
      }
    }
  }

  private wakeDrainWaiter(): void {
    const wake = this.turnWakeResolver;
    this.turnWakeResolver = null;
    wake?.();
  }

  private waitForNextChunkOrTurnEnd(): Promise<void> {
    return new Promise((resolve) => {
      this.turnWakeResolver = resolve;
    });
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
    const fetchGen = this.drainGeneration;
    const audioPromise = this.fetchSpeechAudio(clean, options, fetchGen);
    this.queue.set(sequence, { sequence, text: clean, options, audioPromise });
    this.wakeDrainWaiter();

    if (!this.processing) {
      void this.drain();
    }
  }

  private async fetchSpeechAudio(
    text: string,
    options: TTSRequestOptions,
    fetchGen: number,
  ): Promise<FetchedSpeechAudio> {
    if (options.provider === "webspeech") {
      return { fallbackBrowserSpeech: true, engine: "webspeech" };
    }

    const payload = JSON.stringify({
      text,
      voice: options.voice,
      geminiVoice: options.geminiVoice,
      geminiApiKey: options.geminiApiKey,
      provider: options.provider,
      language: options.language,
      rate: options.rate,
      pitch: options.pitch,
      kokoroUrl: options.kokoroUrl,
    });

    // Attempt once + 1 fast retry on transient Edge/network hiccup before falling back to browser TTS
    for (let attempt = 0; attempt < 2; attempt++) {
      if (this.aborted || fetchGen !== this.drainGeneration) {
        return { fallbackBrowserSpeech: false, engine: "aborted" };
      }
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
        });

        if (res.ok) {
          const arrayBuffer = await res.arrayBuffer();
          if (arrayBuffer.byteLength >= 128) {
            return {
              arrayBuffer,
              mimeType: res.headers.get("Content-Type") || "audio/mpeg",
              engine: res.headers.get("X-TTS-Engine") || "edge-neural-96k",
              fallbackBrowserSpeech: false,
            };
          }
        }
      } catch {
        // retry once below
      }
      if (attempt === 0 && !this.aborted && fetchGen === this.drainGeneration) {
        await new Promise((r) => setTimeout(r, 180));
      }
    }

    return { fallbackBrowserSpeech: true, engine: "webspeech" };
  }

  private async drain(): Promise<void> {
    const gen = ++this.drainGeneration;
    this.processing = true;
    this.onSpeakingChange?.(true);

    try {
      while (!this.aborted && gen === this.drainGeneration) {
        if (!this.queue.has(this.nextExpectedSequence)) {
          if (!this.turnLocked) break;
          await this.waitForNextChunkOrTurnEnd();
          continue;
        }
        const item = this.queue.get(this.nextExpectedSequence)!;
        this.queue.delete(this.nextExpectedSequence);
        this.nextExpectedSequence++;

        const result = await item.audioPromise;
        if (this.aborted || gen !== this.drainGeneration) break;
        if (this.analyzer.isMuted()) continue;

        if (result.arrayBuffer) {
          this.lastEngine = result.engine || "neural";
          const playedWebAudio = await this.playAudioBuffer(result.arrayBuffer, gen)
            .then(() => true)
            .catch(() => false);

          if (!playedWebAudio && !this.aborted && gen === this.drainGeneration) {
            const blob = new Blob([result.arrayBuffer], {
              type: result.mimeType || "audio/mpeg",
            });
            const blobUrl = URL.createObjectURL(blob);
            this.activeObjectUrls.push(blobUrl);
            await this.playAudioUrl(blobUrl).catch(async () => {
              if (!this.aborted && gen === this.drainGeneration && !this.analyzer.isMuted()) {
                this.lastEngine = "webspeech";
                await this.speakWithBrowserSynthesis(item.text, item.options);
              }
            });
          }
        } else if (result.fallbackBrowserSpeech) {
          this.lastEngine = "webspeech";
          await this.speakWithBrowserSynthesis(item.text, item.options);
        }
      }
    } finally {
      if (gen === this.drainGeneration) {
        this.processing = false;
        this.turnWakeResolver = null;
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

  private async playAudioBuffer(rawBuffer: ArrayBuffer, gen: number): Promise<void> {
    const ctx = this.analyzer.ensureContext();
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }
    if (this.aborted || gen !== this.drainGeneration) return;
    // Clone buffer because decodeAudioData detaches the passed ArrayBuffer
    const copy = rawBuffer.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    if (this.aborted || gen !== this.drainGeneration) return;

    return new Promise((resolve, reject) => {
      try {
        const source = ctx.createBufferSource();
        source.buffer = decoded;
        this.analyzer.setSyntheticSpeech(false);
        this.analyzer.connectNode(source);
        this.activeBufferSource = source;

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          try {
            source.disconnect();
          } catch {
            // ignore
          }
          if (this.activeBufferSource === source) {
            this.activeBufferSource = null;
          }
          if (this.abortActivePlayback === onAbort) {
            this.abortActivePlayback = null;
          }
          resolve();
        };
        const onAbort = () => {
          try {
            source.stop();
          } catch {
            // ignore
          }
          finish();
        };

        this.abortActivePlayback = onAbort;
        source.onended = finish;
        source.start(0);
      } catch (err) {
        reject(err);
      }
    });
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
      utterance.rate = Math.min(1.2, Math.max(0.88, options.rate));
      utterance.pitch = Math.min(1.18, Math.max(0.9, options.webSpeechPitch ?? 1.04));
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
    if (!this.processing && !this.turnLocked && this.queue.size === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  public stop(): void {
    const wasSpeaking = this.processing || this.turnLocked;
    this.aborted = true;
    this.turnLocked = false;
    this.drainGeneration++;
    this.processing = false;
    this.queue.clear();
    this.nextExpectedSequence = this.nextSubmitSequence;
    this.wakeDrainWaiter();

    const abortPlayback = this.abortActivePlayback;
    this.abortActivePlayback = null;
    abortPlayback?.();

    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {
        // ignore
      }
      this.activeBufferSource = null;
    }

    this.analyzer.setSyntheticSpeech(false);

    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute("src");
      this.audioEl.load();
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    if (wasSpeaking) {
      this.onSpeakingChange?.(false);
    }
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
