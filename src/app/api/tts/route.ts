import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { z } from "zod";
import { validateLocalServiceUrl } from "@/lib/safe-url";

const TTSRequestSchema = z.object({
  text: z.string().min(1).max(1200),
  voice: z.string().min(3).max(80).default("pt-BR-FranciscaNeural"),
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

async function synthesizeEdgeTts(
  text: string,
  voice: string,
  rate: number,
  pitch: string,
): Promise<Buffer> {
  const tts = new MsEdgeTTS({
    connectionTimeoutMs: 7000,
    synthesisTimeoutMs: 15000,
  });

  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

  const safeText = escapeXml(text.trim());
  const { audioStream } = tts.toStream(safeText, {
    rate,
    pitch: /^[+-]\d{1,3}(Hz|%)$/.test(pitch) ? pitch : "+0Hz",
  });

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    audioStream.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    audioStream.on("error", (err: Error) => {
      tts.close();
      reject(err);
    });
    audioStream.on("close", () => {
      tts.close();
      resolve(Buffer.concat(chunks));
    });
  });
}

async function synthesizeKokoro(
  endpoint: string,
  text: string,
  voice: string,
  rate: number,
): Promise<Response> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "kokoro",
      input: text,
      voice: voice || "af_bella",
      speed: rate,
      response_format: "mp3",
    }),
  });
  if (!res.ok) {
    throw new Error(`Kokoro endpoint failed with HTTP ${res.status}`);
  }
  return res;
}

export async function POST(req: Request): Promise<Response> {
  try {
    const raw = await req.json();
    const parsed = TTSRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json({ error: "Invalid TTS payload" }, { status: 400 });
    }

    const { text, voice, provider, rate, pitch, kokoroUrl } = parsed.data;

    if (provider === "kokoro") {
      const target = (kokoroUrl || process.env.KOKORO_TTS_URL || "").trim();
      const validated = validateLocalServiceUrl(target);
      if (!validated.ok) {
        return Response.json(
          { error: `Invalid Kokoro TTS URL: ${validated.error}` },
          { status: 400 },
        );
      }
      const upstream = await synthesizeKokoro(validated.url, text, voice, rate);
      const buffer = await upstream.arrayBuffer();
      return new Response(buffer, {
        headers: {
          "Content-Type": upstream.headers.get("Content-Type") || "audio/mpeg",
          "Cache-Control": "no-store",
        },
      });
    }

    const audioBuffer = await synthesizeEdgeTts(text, voice, rate, pitch);
    if (audioBuffer.length < 64) {
      return Response.json({ error: "Empty TTS audio stream" }, { status: 502 });
    }

    return new Response(new Uint8Array(audioBuffer), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return Response.json(
      {
        error: err instanceof Error ? err.message : "Edge-TTS synthesis failed",
        fallback: "webspeech",
      },
      { status: 502 },
    );
  }
}
