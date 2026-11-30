import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { z } from "zod";
import { validateLocalServiceUrl } from "@/lib/safe-url";

const VOICE_NAME_REGEX = /^[a-z]{2,3}-[A-Z]{2}-[A-Za-z0-9-]+$/;
const GEMINI_VOICE_REGEX = /^(Aoede|Leda|Zephyr|Kore|Puck|Charon|Fenrir|Orus)$/;
const MAX_LOCAL_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

const TTSRequestSchema = z.object({
  text: z.string().min(1).max(1200),
  voice: z
    .string()
    .min(3)
    .max(80)
    .regex(VOICE_NAME_REGEX, "Invalid neural voice identifier")
    .default("pt-BR-ThalitaMultilingualNeural"),
  geminiVoice: z
    .string()
    .regex(GEMINI_VOICE_REGEX)
    .optional()
    .default("Aoede"),
  geminiApiKey: z.string().max(200).optional().default(""),
  provider: z.enum(["edge", "gemini", "webspeech", "kokoro"]).default("edge"),
  language: z.enum(["pt-BR", "en-US"]).default("pt-BR"),
  rate: z.number().min(0.6).max(1.6).default(1.0),
  pitch: z.string().max(16).default("+0Hz"),
  kokoroUrl: z.string().optional().default(""),
});

function escapeXml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function makeBoundedSignal(parent: AbortSignal, timeoutMs: number): AbortSignal {
  if (typeof AbortSignal.any === "function" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.any([parent, AbortSignal.timeout(timeoutMs)]);
  }
  return parent;
}

function pcm16ToWavBuffer(pcmBytes: Buffer, sampleRate = 24000): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBytes.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(1, 22);  // Mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  header.writeUInt16LE(2, 32);  // Block align
  header.writeUInt16LE(16, 34); // Bits per sample
  header.write("data", 36);
  header.writeUInt32LE(pcmBytes.length, 40);
  return Buffer.concat([header, pcmBytes]);
}

/**
 * Gemini 2.5 Flash Native Studio TTS (Free Tier via Google AI Studio API Key).
 * Produces expressive, natural human speech with genuine Brazilian Portuguese inflection.
 */
async function synthesizeGeminiStudioTts(
  text: string,
  voiceName: string,
  language: "pt-BR" | "en-US",
  apiKey: string,
  signal: AbortSignal,
): Promise<Buffer> {
  const prompt =
    language === "pt-BR"
      ? `Fale em português brasileiro natural, caloroso e expressivo, sem parecer robô: ${text}`
      : `Speak warmly, naturally, and expressively: ${text}`;

  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",
    {
      method: "POST",
      redirect: "error",
      signal: makeBoundedSignal(signal, 14000),
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }),
    },
  );

  if (!res.ok) {
    throw new Error(`Gemini TTS HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };
  const inline = data.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inline?.data) {
    throw new Error("Gemini TTS returned empty audio");
  }
  const raw = Buffer.from(inline.data, "base64");
  if (raw.length < 128) {
    throw new Error("Gemini TTS audio too short");
  }
  if (inline.mimeType?.includes("wav")) {
    return raw;
  }
  return pcm16ToWavBuffer(raw, 24000);
}

async function synthesizeEdgeTts(
  text: string,
  voice: string,
  rate: number,
): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 6500,
    synthesisTimeoutMs: 12000,
  });

  // High-fidelity 96kbps 24kHz MP3 (2x bitrate vs 48kbps -> eliminates tinny metallic compression)
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

  const safeText = escapeXml(text.trim());
  const clampedRate = Math.min(1.18, Math.max(0.88, rate));
  // Keep pitch strictly "+0Hz" to prevent robotic vocoder artifacts on neural multilingual models
  const { audioStream } = tts.toStream(safeText, {
    rate: Number(clampedRate.toFixed(2)),
    pitch: "+0Hz",
  });

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      tts.close();
      resolve(Buffer.concat(chunks));
    };
    audioStream.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    audioStream.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      tts.close();
      reject(err);
    });
    audioStream.on("end", done);
    audioStream.on("close", done);
  });
}

function splitForGoogleTts(text: string, maxLen = 175): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return [cleaned];
  const parts: string[] = [];
  let rest = cleaned;
  while (rest.length > maxLen) {
    let cut = rest.lastIndexOf(". ", maxLen);
    if (cut < 40) cut = rest.lastIndexOf(", ", maxLen);
    if (cut < 40) cut = rest.lastIndexOf(" ", maxLen);
    if (cut < 20) cut = maxLen;
    parts.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

async function synthesizeGoogleNeuralFallback(
  text: string,
  language: "pt-BR" | "en-US",
  signal: AbortSignal,
): Promise<Buffer> {
  const chunks = splitForGoogleTts(text);
  const buffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=${encodeURIComponent(language)}&q=${encodeURIComponent(chunk)}`;
    const res = await fetch(url, {
      redirect: "error",
      signal: makeBoundedSignal(signal, 6000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36",
      },
    });
    if (!res.ok) throw new Error(`Google TTS fallback HTTP ${res.status}`);
    const arr = await res.arrayBuffer();
    if (arr.byteLength > 64) buffers.push(Buffer.from(arr));
  }
  return Buffer.concat(buffers);
}

async function synthesizeLocalNeuralTts(
  endpoint: string,
  text: string,
  voice: string,
  language: "pt-BR" | "en-US",
  rate: number,
  signal: AbortSignal,
): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const res = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    signal: makeBoundedSignal(signal, 15000),
    body: JSON.stringify({
      model: "omnivoice",
      input: text,
      voice: voice || "pt-BR-ThalitaMultilingualNeural",
      language: language === "pt-BR" ? "pt" : "en",
      speed: rate,
      response_format: "wav",
    }),
  });
  if (!res.ok) {
    throw new Error("Local TTS endpoint rejected synthesis");
  }
  const rawType = (res.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  const contentType = rawType.startsWith("audio/") ? rawType : "audio/wav";
  const contentLength = Number(res.headers.get("Content-Length") || "0");
  if (contentLength > MAX_LOCAL_AUDIO_BYTES) {
    throw new Error("Local TTS response exceeded safety limit");
  }
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength < 128 || buffer.byteLength > MAX_LOCAL_AUDIO_BYTES) {
    throw new Error("Local TTS audio size invalid");
  }
  return { buffer, contentType };
}

export async function POST(req: Request): Promise<Response> {
  try {
    const raw = await req.json();
    const parsed = TTSRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json({ error: "Invalid TTS payload" }, { status: 400 });
    }

    const { text, voice, geminiVoice, geminiApiKey, provider, language, rate, kokoroUrl } =
      parsed.data;

    // Tier 0A: Local PC OmniVoice / Kokoro server on loopback
    if (provider === "kokoro") {
      const target = (
        process.env.KOKORO_TTS_URL ||
        kokoroUrl ||
        "http://127.0.0.1:8880/v1/audio/speech"
      ).trim();
      const validated = validateLocalServiceUrl(target);
      if (!validated.ok) {
        return Response.json({ error: "Invalid local TTS service URL" }, { status: 400 });
      }
      try {
        const localAudio = await synthesizeLocalNeuralTts(
          validated.url,
          text,
          voice,
          language,
          rate,
          req.signal,
        );
        return new Response(localAudio.buffer, {
          headers: {
            "Content-Type": localAudio.contentType,
            "X-TTS-Engine": "local-omnivoice",
            "Cache-Control": "no-store",
          },
        });
      } catch {
        // Fall through to Edge 96kbps HD
      }
    }

    // Tier 0B: Gemini 2.5 Flash Native Studio TTS (Ultra-Human Free Tier via Gemini API Key)
    const effectiveGeminiKey = (geminiApiKey || process.env.GEMINI_API_KEY || "").trim();
    if (provider === "gemini" && effectiveGeminiKey) {
      try {
        const wavBuf = await synthesizeGeminiStudioTts(
          text,
          geminiVoice,
          language,
          effectiveGeminiKey,
          req.signal,
        );
        return new Response(new Uint8Array(wavBuf), {
          headers: {
            "Content-Type": "audio/wav",
            "X-TTS-Engine": "gemini-studio-hd",
            "Cache-Control": "no-store",
          },
        });
      } catch {
        // Fall through to Edge 96kbps HD
      }
    }

    // Tier 1: Microsoft Edge Neural HD 96kbps (5 distinct female voices + male voice)
    try {
      const audioBuffer = await synthesizeEdgeTts(text, voice, rate);
      if (audioBuffer.length >= 128) {
        return new Response(new Uint8Array(audioBuffer), {
          headers: {
            "Content-Type": "audio/mpeg",
            "X-TTS-Engine": "edge-neural-96k",
            "Cache-Control": "no-store",
          },
        });
      }
    } catch {
      // Fall through cleanly to Tier 2 HTTPS neural fallback
    }

    // Tier 2: Resilient Cloud HTTPS Fallback
    const fallbackBuf = await synthesizeGoogleNeuralFallback(text, language, req.signal);
    if (fallbackBuf.length < 128) {
      return Response.json({ error: "TTS synthesis unavailable" }, { status: 502 });
    }

    return new Response(new Uint8Array(fallbackBuf), {
      headers: {
        "Content-Type": "audio/mpeg",
        "X-TTS-Engine": "google-neural-fallback",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return Response.json(
      {
        error: "TTS synthesis unavailable",
        fallback: "webspeech",
      },
      { status: 502 },
    );
  }
}
