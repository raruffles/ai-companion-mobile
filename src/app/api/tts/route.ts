import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { z } from "zod";
import { validateLocalServiceUrl } from "@/lib/safe-url";

const VOICE_NAME_REGEX = /^[a-z]{2,3}-[A-Z]{2}-[A-Za-z0-9-]+$/;
const MAX_LOCAL_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

const TTSRequestSchema = z.object({
  text: z.string().min(1).max(1200),
  voice: z
    .string()
    .min(3)
    .max(80)
    .regex(VOICE_NAME_REGEX, "Invalid neural voice identifier")
    .default("pt-BR-ThalitaMultilingualNeural"),
  provider: z.enum(["edge", "webspeech", "kokoro"]).default("edge"),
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

async function synthesizeEdgeTts(
  text: string,
  voice: string,
  rate: number,
  pitch: string,
): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 6500,
    synthesisTimeoutMs: 12000,
  });

  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

  const safeText = escapeXml(text.trim());
  const { audioStream } = tts.toStream(safeText, {
    rate,
    pitch: /^[+-]\d{1,3}(Hz|%)$/.test(pitch) ? pitch : "+0Hz",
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

/**
 * Resilient HTTPS fallback when Edge WebSockets are blocked by cloud datacenter IPs.
 * Produces natural feminine PT-BR / EN-US MP3 audio instead of robotic offline Android TTS.
 */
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

    const { text, voice, provider, language, rate, pitch, kokoroUrl } = parsed.data;

    // Tier 0 (Optional Local PC): OmniVoice / Kokoro server on loopback
    // Falls through cleanly to Edge/Google Neural if unreachable (e.g. remote Vercel host)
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
        // Fall through to Edge/Google Neural instead of degrading to robotic Android WebSpeech
      }
    }

    // Tier 1: Microsoft Edge Neural Voices (5 distinct feminine voices speaking fluent PT-BR)
    try {
      const audioBuffer = await synthesizeEdgeTts(text, voice, rate, pitch);
      if (audioBuffer.length >= 128) {
        return new Response(new Uint8Array(audioBuffer), {
          headers: {
            "Content-Type": "audio/mpeg",
            "X-TTS-Engine": "edge-neural",
            "Cache-Control": "no-store",
          },
        });
      }
    } catch {
      // Fall through cleanly to Tier 2 HTTPS neural fallback
    }

    // Tier 2: Resilient Cloud HTTPS Feminine Fallback (never blocked on Vercel Serverless)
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
