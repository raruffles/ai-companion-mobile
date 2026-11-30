import type {
  CompanionControlCommand,
  CompanionSettings,
  DeviceActionRequest,
  EmotionTag,
  PersonaPreset,
  ToolInvocationRecord,
  VrmaClipId,
} from "@/types/companion";
import { StreamingEmotionParser } from "./emotion-parser";
import { StreamingSentenceSplitter } from "./sentence-splitter";
import { executeCompanionTool } from "./tools";
import type { TTSQueueManager, TTSRequestOptions } from "./tts-queue";

export interface RunChatPipelineParams {
  settings: CompanionSettings;
  persona: PersonaPreset;
  memorySummary: string;
  recentMessages: Array<{ role: "user" | "assistant"; content: string }>;
  tts: TTSQueueManager | null;
  onSubtitle: (text: string) => void;
  onEmotion: (emotion: EmotionTag) => void;
  onAction: (action: VrmaClipId) => void;
  onDataChanged: () => void;
  onControlCommand?: (command: CompanionControlCommand) => void;
  onDeviceAction?: (req: DeviceActionRequest) => Promise<{ ok: boolean; detail: string }>;
}

export interface RunChatPipelineResult {
  text: string;
  emotion: EmotionTag;
  action?: VrmaClipId;
  toolsUsed: ToolInvocationRecord[];
}

const MAX_TOOL_ROUNDS = 3;

function getProviderApiKey(settings: CompanionSettings): string {
  if (settings.llmProvider === "groq") return settings.apiKeys.groq;
  if (settings.llmProvider === "openrouter") return settings.apiKeys.openrouter;
  if (settings.llmProvider === "gemini") return settings.apiKeys.gemini;
  return "";
}

function buildTtsOptions(
  settings: CompanionSettings,
  persona: PersonaPreset,
): TTSRequestOptions {
  return {
    provider: settings.ttsProvider,
    voice: settings.ttsVoice,
    language: settings.language,
    rate: persona.speechRate,
    pitch: persona.speechPitch,
    kokoroUrl: settings.kokoroUrl,
  };
}

export async function runCompanionChatPipeline(
  params: RunChatPipelineParams,
): Promise<RunChatPipelineResult> {
  const {
    settings,
    persona,
    memorySummary,
    recentMessages,
    tts,
    onSubtitle,
    onEmotion,
    onAction,
    onDataChanged,
    onControlCommand,
    onDeviceAction,
  } = params;

  const apiKey = getProviderApiKey(settings);
  const ttsOptions = buildTtsOptions(settings, persona);
  const toolsUsed: ToolInvocationRecord[] = [];
  const splitter = new StreamingSentenceSplitter(16);

  let finalEmotion: EmotionTag = persona.defaultEmotion;
  let finalAction: VrmaClipId | undefined;
  let streamedText = "";

  const enqueueSentences = (sentences: string[]) => {
    for (const sentence of sentences) {
      tts?.enqueue(sentence, ttsOptions);
    }
  };

  const executeTurn = async (
    turnMessages: Array<Record<string, unknown>>,
    pendingToolResults?: ToolInvocationRecord[],
    depth = 0,
  ): Promise<void> => {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: settings.llmProvider,
        model: settings.llmModel,
        apiKey,
        ollamaBaseUrl: settings.ollamaBaseUrl,
        language: settings.language,
        personaId: settings.personaId,
        memorySummary,
        messages: turnMessages,
        pendingToolResults,
      }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`Chat failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let sseBuffer = "";
    let turnRawText = "";
    let detectedTools: Array<{ id: string; name: string; arguments: string }> = [];

    const emotionParser = new StreamingEmotionParser(persona.defaultEmotion, {
      onEmotion: (em) => {
        finalEmotion = em;
        onEmotion(em);
      },
      onAction: (act) => {
        finalAction = act;
        onAction(act);
      },
    });

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const lines = sseBuffer.split("\n");
      sseBuffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const jsonStr = line.slice(6).trim();
        if (!jsonStr) continue;

        const ev = JSON.parse(jsonStr) as {
          type: string;
          content?: string;
          calls?: Array<{ id: string; name: string; arguments: string }>;
          message?: string;
        };

        if (ev.type === "delta" && ev.content) {
          turnRawText += ev.content;
          const visibleDelta = emotionParser.push(ev.content);
          if (visibleDelta) {
            streamedText += visibleDelta;
            onSubtitle(streamedText);
            enqueueSentences(splitter.push(visibleDelta));
          }
        } else if (ev.type === "tool_calls" && ev.calls) {
          detectedTools = ev.calls;
        } else if (ev.type === "error" && ev.message) {
          throw new Error(ev.message);
        }
      }
    }

    if (detectedTools.length > 0 && depth < MAX_TOOL_ROUNDS) {
      const assistantToolTurn = {
        role: "assistant",
        content: turnRawText || null,
        tool_calls: detectedTools.map((tc) => ({
          id: tc.id,
          type: "function",
          function: { name: tc.name, arguments: tc.arguments },
        })),
      };

      const toolMessages: Array<Record<string, unknown>> = [];
      const newRecords: ToolInvocationRecord[] = [];

      for (const tc of detectedTools) {
        let parsedArgs: Record<string, unknown> = {};
        try {
          parsedArgs = JSON.parse(tc.arguments || "{}") as Record<string, unknown>;
        } catch {
          parsedArgs = {};
        }
        const result = await executeCompanionTool(
          tc.name,
          parsedArgs,
          settings.language,
          {
            onDataChanged,
            onControlCommand,
            onDeviceAction,
          },
        );
        const rec = { name: tc.name, args: parsedArgs, result };
        toolsUsed.push(rec);
        newRecords.push(rec);
        toolMessages.push({
          role: "tool",
          tool_call_id: tc.id,
          name: tc.name,
          content: result,
        });
      }

      await executeTurn(
        [...turnMessages, assistantToolTurn, ...toolMessages],
        newRecords,
        depth + 1,
      );
      return;
    }

    const flushed = emotionParser.flush();
    if (flushed.trailingText) {
      streamedText +=
        (streamedText && !streamedText.endsWith(" ") ? " " : "") + flushed.trailingText;
      onSubtitle(streamedText);
      enqueueSentences(splitter.push(flushed.trailingText));
    }
    const remaining = splitter.flush();
    if (remaining) {
      enqueueSentences([remaining]);
    }
  };

  await executeTurn(recentMessages);

  return {
    text: streamedText.trim(),
    emotion: finalEmotion,
    action: finalAction,
    toolsUsed,
  };
}
