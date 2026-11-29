import OpenAI from "openai";

export async function POST(req: Request): Promise<Response> {
  try {
    const formData = await req.formData();
    const audio = formData.get("audio");
    const language = String(formData.get("language") || "pt-BR");
    const clientApiKey = String(formData.get("apiKey") || "").trim();

    if (!(audio instanceof File) || audio.size === 0) {
      return Response.json({ error: "Missing audio file" }, { status: 400 });
    }

    const apiKey = clientApiKey || process.env.GROQ_API_KEY?.trim() || "";
    if (!apiKey) {
      return Response.json(
        { error: "Groq API key required for Whisper STT" },
        { status: 400 },
      );
    }

    const groq = new OpenAI({
      apiKey,
      baseURL: "https://api.groq.com/openai/v1",
    });

    const transcription = await groq.audio.transcriptions.create({
      file: audio,
      model: "whisper-large-v3-turbo",
      language: language.startsWith("pt") ? "pt" : "en",
      response_format: "json",
    });

    return Response.json({ text: transcription.text ?? "" });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Whisper STT failed" },
      { status: 502 },
    );
  }
}
