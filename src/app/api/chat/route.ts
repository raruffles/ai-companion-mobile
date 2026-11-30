import OpenAI from "openai";
import { z } from "zod";
import { decideDemoResponse } from "@/lib/demo-brain";
import { PERSONA_PRESETS } from "@/lib/personas";
import { validateLocalServiceUrl } from "@/lib/safe-url";
import { COMPANION_TOOL_SCHEMAS } from "@/lib/tools";
import type { LLMProviderId } from "@/types/companion";

const ChatMessageInputSchema = z.object({
  role: z.enum(["system", "user", "assistant", "tool"]),
  content: z.string().nullable().optional(),
  tool_call_id: z.string().optional(),
  name: z.string().optional(),
  tool_calls: z
    .array(
      z.object({
        id: z.string(),
        type: z.literal("function"),
        function: z.object({
          name: z.string(),
          arguments: z.string(),
        }),
      }),
    )
    .optional(),
});

const ChatRequestSchema = z.object({
  provider: z.enum(["demo", "groq", "openrouter", "gemini", "ollama"]).default("demo"),
  model: z.string().optional().default(""),
  apiKey: z.string().optional().default(""),
  ollamaBaseUrl: z.string().optional().default("http://127.0.0.1:11434/v1"),
  language: z.enum(["pt-BR", "en-US"]).default("pt-BR"),
  personaId: z.enum(["openbot", "gamer", "sarcastic", "jarvis", "zen"]).default("openbot"),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  memorySummary: z.string().optional().default(""),
  messages: z.array(ChatMessageInputSchema).min(1),
  pendingToolResults: z
    .array(
      z.object({
        name: z.string(),
        args: z.record(z.string(), z.unknown()),
        result: z.string(),
      }),
    )
    .optional(),
});

const DEFAULT_MODELS: Record<Exclude<LLMProviderId, "demo">, string> = {
  groq: "llama-3.3-70b-versatile",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  gemini: "gemini-2.5-flash",
  ollama: "llama3.2",
};

const PROVIDER_BASE_URLS: Record<Exclude<LLMProviderId, "demo" | "ollama">, string> = {
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
};

function resolveCredentials(
  provider: LLMProviderId,
  clientKey: string,
  ollamaBaseUrl: string,
): { activeProvider: LLMProviderId; apiKey: string; baseURL?: string } {
  if (provider === "demo") {
    return { activeProvider: "demo", apiKey: "" };
  }
  if (provider === "ollama") {
    const rawTarget = ollamaBaseUrl || process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434/v1";
    const validated = validateLocalServiceUrl(rawTarget);
    if (!validated.ok) {
      throw new Error(`Invalid Ollama URL: ${validated.error}`);
    }
    return {
      activeProvider: "ollama",
      apiKey: "ollama",
      baseURL: validated.url,
    };
  }
  const envKey =
    provider === "groq"
      ? process.env.GROQ_API_KEY
      : provider === "openrouter"
        ? process.env.OPENROUTER_API_KEY
        : process.env.GEMINI_API_KEY;
  const resolvedKey = (clientKey || envKey || "").trim();
  if (!resolvedKey) {
    return { activeProvider: "demo", apiKey: "" };
  }
  return {
    activeProvider: provider,
    apiKey: resolvedKey,
    baseURL: PROVIDER_BASE_URLS[provider],
  };
}

function sseEncode(payload: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(payload)}\n\n`);
}

export async function POST(req: Request): Promise<Response> {
  try {
    const raw = await req.json();
    const parsed = ChatRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid chat request payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const input = parsed.data;
    const { activeProvider, apiKey, baseURL } = resolveCredentials(
      input.provider,
      input.apiKey,
      input.ollamaBaseUrl,
    );

    const persona = PERSONA_PRESETS[input.personaId];
    const nowLocal = new Date();
    const todayIso =
      input.localDate ||
      `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, "0")}-${String(nowLocal.getDate()).padStart(2, "0")}`;
    const liveContextLine =
      input.language === "pt-BR"
        ? `Data atual de referência: ${todayIso}. Sempre que o usuário compartilhar dados pessoais, preferências ou pedir para lembrar/gravar algo, chame save_memory imediatamente. Sempre que mencionar compromissos com data/horário, chame manage_agenda (action: "add"). Sempre consulte a memória/agenda abaixo ao responder.`
        : `Current reference date: ${todayIso}. Whenever the user shares personal info, preferences, or asks to remember something, call save_memory immediately. Whenever they mention scheduled appointments, call manage_agenda (action: "add"). Always use the memory and agenda below when replying.`;
    const systemParts = [
      persona.systemPrompt[input.language],
      liveContextLine,
      input.memorySummary.trim(),
    ].filter(Boolean);

    if (activeProvider === "demo") {
      const lastUser = [...input.messages]
        .reverse()
        .find((m) => m.role === "user")?.content ?? "";
      const decision = decideDemoResponse(
        lastUser,
        input.personaId,
        input.language,
        input.pendingToolResults,
        input.memorySummary,
        input.messages,
      );

      const stream = new ReadableStream({
        async start(controller) {
          if (decision.toolCall) {
            controller.enqueue(
              sseEncode({
                type: "tool_calls",
                calls: [
                  {
                    id: decision.toolCall.id,
                    name: decision.toolCall.name,
                    arguments: JSON.stringify(decision.toolCall.arguments),
                  },
                ],
              }),
            );
          } else if (decision.text) {
            const words = decision.text.split(/(\s+)/);
            for (const token of words) {
              controller.enqueue(sseEncode({ type: "delta", content: token }));
              await new Promise((r) => setTimeout(r, 12));
            }
          }
          controller.enqueue(
            sseEncode({ type: "done", provider: "demo", model: "kora-local-demo" }),
          );
          controller.close();
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    const model =
      input.model.trim() ||
      process.env.LLM_MODEL?.trim() ||
      DEFAULT_MODELS[activeProvider];

    const client = new OpenAI({
      apiKey,
      baseURL,
      defaultHeaders:
        activeProvider === "openrouter"
          ? {
              "HTTP-Referer": "https://github.com/raruffles/ai-companion-mobile",
              "X-Title": "KORA 3D AI Companion",
            }
          : undefined,
    });

    const formattedMessages = [
      { role: "system" as const, content: systemParts.join("\n\n") },
      ...input.messages.map((m) => {
        if (m.role === "tool") {
          return {
            role: "tool" as const,
            tool_call_id: m.tool_call_id ?? "tool_0",
            content: m.content ?? "",
          };
        }
        if (m.role === "assistant" && m.tool_calls && m.tool_calls.length > 0) {
          return {
            role: "assistant" as const,
            content: m.content ?? null,
            tool_calls: m.tool_calls,
          };
        }
        return {
          role: m.role as "user" | "assistant" | "system",
          content: m.content ?? "",
        };
      }),
    ];

    const completion = await client.chat.completions.create(
      {
        model,
        messages: formattedMessages,
        tools: COMPANION_TOOL_SCHEMAS,
        tool_choice: "auto",
        stream: true,
        temperature: 0.7,
        max_tokens: 450,
      },
      { signal: req.signal },
    );

    const stream = new ReadableStream({
      async start(controller) {
        const toolAccum = new Map<
          number,
          { id: string; name: string; arguments: string }
        >();

        try {
          for await (const chunk of completion) {
            const delta = chunk.choices[0]?.delta;
            if (!delta) continue;

            if (delta.content) {
              controller.enqueue(sseEncode({ type: "delta", content: delta.content }));
            }

            if (delta.tool_calls) {
              for (const tc of delta.tool_calls) {
                const idx = tc.index ?? 0;
                const prev = toolAccum.get(idx) ?? {
                  id: tc.id ?? `call_${idx}`,
                  name: "",
                  arguments: "",
                };
                if (tc.id) prev.id = tc.id;
                if (tc.function?.name) prev.name += tc.function.name;
                if (tc.function?.arguments) prev.arguments += tc.function.arguments;
                toolAccum.set(idx, prev);
              }
            }
          }

          if (toolAccum.size > 0) {
            controller.enqueue(
              sseEncode({
                type: "tool_calls",
                calls: Array.from(toolAccum.values()),
              }),
            );
          }

          controller.enqueue(sseEncode({ type: "done", provider: activeProvider, model }));
        } catch (streamErr) {
          controller.enqueue(
            sseEncode({
              type: "error",
              message:
                streamErr instanceof Error ? streamErr.message : "LLM stream failed",
            }),
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Chat API error" },
      { status: 500 },
    );
  }
}
