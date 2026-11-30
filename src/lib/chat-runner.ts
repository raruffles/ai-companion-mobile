import type {
  AvatarEntry,
  CompanionControlCommand,
  CompanionSettings,
  DeviceActionRequest,
  EmotionTag,
  PersonaPreset,
  ToolInvocationRecord,
  VrmaClipId,
} from "@/types/companion";
import { resolveEffectiveVoiceFx } from "./avatars";
import { StreamingEmotionParser } from "./emotion-parser";
import { StreamingSentenceSplitter } from "./sentence-splitter";
import { getTodayIsoDate } from "./storage";
import { executeCompanionTool } from "./tools";
import type { TTSQueueManager, TTSRequestOptions } from "./tts-queue";

export interface RunChatPipelineParams {
  settings: CompanionSettings;
  avatar: AvatarEntry;
  persona: PersonaPreset;
  memorySummary: string;
  recentMessages: Array<{ role: "user" | "assistant"; content: string }>;
  tts: TTSQueueManager | null;
  signal?: AbortSignal;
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

export function buildCharacterTtsOptions(
  settings: CompanionSettings,
  avatar: AvatarEntry | undefined,
  persona: PersonaPreset,
): TTSRequestOptions {
  const voiceFx = resolveEffectiveVoiceFx(settings.voiceFx, avatar);
  const profile = avatar?.voiceProfile;
  return {
    provider: settings.ttsProvider,
    voice: settings.ttsVoice,
    geminiVoice: settings.geminiVoice,
    geminiApiKey: settings.apiKeys.gemini,
    language: settings.language,
    rate: profile?.rate ?? persona.speechRate,
    pitch: profile?.pitch ?? persona.speechPitch,
    voiceFx,
    webSpeechPitch: profile?.webSpeechPitch ?? 1.04,
    volume: settings.masterVolume,
    muted: settings.muted,
    kokoroUrl: settings.kokoroUrl,
  };
}

export async function runCompanionChatPipeline(
  params: RunChatPipelineParams,
): Promise<RunChatPipelineResult> {
  const {
    settings,
    avatar,
    persona,
    memorySummary,
    recentMessages,
    tts,
    signal,
    onSubtitle,
    onEmotion,
    onAction,
    onDataChanged,
    onControlCommand,
    onDeviceAction,
  } = params;

  const apiKey = getProviderApiKey(settings);
  let activeTtsOptions = buildCharacterTtsOptions(settings, avatar, persona);
  const toolsUsed: ToolInvocationRecord[] = [];
  // Keep 1-2 sentence replies in ONE seamless neural audio buffer to eliminate mid-speech stutter
  const splitter = new StreamingSentenceSplitter(95);

  let finalEmotion: EmotionTag = persona.defaultEmotion;
  let finalAction: VrmaClipId | undefined;
  let streamedText = "";

  const enqueueSentences = (sentences: string[]) => {
    if (signal?.aborted) return;
    for (const sentence of sentences) {
      tts?.enqueue(sentence, activeTtsOptions);
    }
  };

  const executeTurn = async (
    turnMessages: Array<Record<string, unknown>>,
    pendingToolResults?: ToolInvocationRecord[],
    depth = 0,
  ): Promise<void> => {
    if (signal?.aborted) return;
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        provider: settings.llmProvider,
        model: settings.llmModel,
        apiKey,
        ollamaBaseUrl: settings.ollamaBaseUrl,
        language: settings.language,
        personaId: settings.personaId,
        localDate: getTodayIsoDate(),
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
      if (signal?.aborted) {
        await reader.cancel().catch(() => {});
        return;
      }
      const { done, value } = await reader.read();
      if (done || signal?.aborted) break;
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
        const result = await executeCompanionTool(tc.name, parsedArgs, settings.language, {
          onDataChanged,
          onControlCommand: (cmd) => {
            // Immediately reflect voice FX / volume / mute changes on this turn's spoken confirmation
            if (cmd.voiceFx) {
              activeTtsOptions = {
                ...activeTtsOptions,
                voiceFx: resolveEffectiveVoiceFx(cmd.voiceFx, avatar),
              };
            }
            if (typeof cmd.volumeSet === "number") {
              const v = Math.min(1, Math.max(0, cmd.volumeSet));
              activeTtsOptions = { ...activeTtsOptions, volume: v, muted: v <= 0.01 };
            } else if (typeof cmd.volumeDelta === "number") {
              const base = activeTtsOptions.muted ? 0 : (activeTtsOptions.volume ?? 0.9);
              const v = Math.min(1, Math.max(0, base + cmd.volumeDelta));
              activeTtsOptions = { ...activeTtsOptions, volume: v, muted: v <= 0.01 };
            }
            if (typeof cmd.muted === "boolean") {
              activeTtsOptions = { ...activeTtsOptions, muted: cmd.muted };
            }
            onControlCommand?.(cmd);
          },
          onDeviceAction,
        });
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

  tts?.beginTurn();
  try {
    await executeTurn(recentMessages);
  } finally {
    tts?.endTurn();
  }

  return {
    text: streamedText.trim(),
    emotion: finalEmotion,
    action: finalAction,
    toolsUsed,
  };
}
