import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  AvatarEntry,
  ChatMessage,
  CompanionNote,
  CompanionSettings,
  CompanionTimer,
  MemoryFact,
} from "@/types/companion";

const DB_NAME = "kora-companion-db";
const DB_VERSION = 1;
const SETTINGS_KEY = "kora_companion_settings_v1";

export interface StoredCustomAvatar {
  id: string;
  name: string;
  sizeLabel: string;
  vrmVersion: "1.0" | "0.x" | "custom";
  blob: Blob;
  createdAt: number;
}

interface CompanionDBSchema extends DBSchema {
  messages: {
    key: string;
    value: ChatMessage;
    indexes: { "by-created": number };
  };
  memories: {
    key: string;
    value: MemoryFact;
    indexes: { "by-updated": number };
  };
  notes: {
    key: string;
    value: CompanionNote;
    indexes: { "by-created": number };
  };
  timers: {
    key: string;
    value: CompanionTimer;
    indexes: { "by-target": number };
  };
  customAvatars: {
    key: string;
    value: StoredCustomAvatar;
    indexes: { "by-created": number };
  };
}

export const DEFAULT_SETTINGS: CompanionSettings = {
  language: "pt-BR",
  avatarId: "nova",
  personaId: "sarcastic",
  llmProvider: "demo",
  llmModel: "",
  apiKeys: {
    groq: "",
    openrouter: "",
    gemini: "",
  },
  ollamaBaseUrl: "http://127.0.0.1:11434/v1",
  ttsProvider: "edge",
  ttsVoice: "pt-BR-ThalitaMultilingualNeural",
  kokoroUrl: "",
  sttProvider: "webspeech",
  continuousListening: false,
  musicReactive: false,
  showSubtitles: true,
  lowPowerGraphics: false,
};

let dbPromise: Promise<IDBPDatabase<CompanionDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<CompanionDBSchema>> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("IndexedDB is only available in browser"));
  }
  if (!dbPromise) {
    dbPromise = openDB<CompanionDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("messages")) {
          const store = db.createObjectStore("messages", { keyPath: "id" });
          store.createIndex("by-created", "createdAt");
        }
        if (!db.objectStoreNames.contains("memories")) {
          const store = db.createObjectStore("memories", { keyPath: "id" });
          store.createIndex("by-updated", "updatedAt");
        }
        if (!db.objectStoreNames.contains("notes")) {
          const store = db.createObjectStore("notes", { keyPath: "id" });
          store.createIndex("by-created", "createdAt");
        }
        if (!db.objectStoreNames.contains("timers")) {
          const store = db.createObjectStore("timers", { keyPath: "id" });
          store.createIndex("by-target", "targetAt");
        }
        if (!db.objectStoreNames.contains("customAvatars")) {
          const store = db.createObjectStore("customAvatars", { keyPath: "id" });
          store.createIndex("by-created", "createdAt");
        }
      },
    });
  }
  return dbPromise;
}

export function loadSettings(): CompanionSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CompanionSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      apiKeys: {
        ...DEFAULT_SETTINGS.apiKeys,
        ...(parsed.apiKeys ?? {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(next: CompanionSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn("Failed to persist settings:", err);
  }
}

export async function listMessages(limit = 60): Promise<ChatMessage[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("messages", "by-created");
  return all.slice(-limit);
}

export async function saveMessage(msg: ChatMessage): Promise<void> {
  const db = await getDb();
  await db.put("messages", msg);
}

export async function clearMessages(): Promise<void> {
  const db = await getDb();
  await db.clear("messages");
}

export async function listMemories(): Promise<MemoryFact[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("memories", "by-updated");
  return all.reverse();
}

export async function upsertMemory(
  fact: string,
  category: MemoryFact["category"] = "context",
): Promise<MemoryFact> {
  const db = await getDb();
  const cleanFact = fact.trim();
  const existing = await db.getAll("memories");
  const normalized = cleanFact.toLowerCase();
  const match = existing.find((m) => m.fact.toLowerCase() === normalized);
  const now = Date.now();
  const item: MemoryFact = match
    ? { ...match, fact: cleanFact, category, updatedAt: now }
    : {
        id: crypto.randomUUID(),
        fact: cleanFact,
        category,
        createdAt: now,
        updatedAt: now,
      };
  await db.put("memories", item);
  return item;
}

export async function deleteMemory(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("memories", id);
}

export async function listNotes(): Promise<CompanionNote[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("notes", "by-created");
  return all.reverse();
}

export async function addNote(text: string): Promise<CompanionNote> {
  const db = await getDb();
  const note: CompanionNote = {
    id: crypto.randomUUID(),
    text: text.trim(),
    done: false,
    createdAt: Date.now(),
  };
  await db.put("notes", note);
  return note;
}

export async function toggleNote(id: string): Promise<CompanionNote | null> {
  const db = await getDb();
  const existing = await db.get("notes", id);
  if (!existing) return null;
  const updated: CompanionNote = { ...existing, done: !existing.done };
  await db.put("notes", updated);
  return updated;
}

export async function deleteNote(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("notes", id);
}

export async function listTimers(): Promise<CompanionTimer[]> {
  const db = await getDb();
  return db.getAllFromIndex("timers", "by-target");
}

export async function addTimer(label: string, durationSeconds: number): Promise<CompanionTimer> {
  const db = await getDb();
  const now = Date.now();
  const timer: CompanionTimer = {
    id: crypto.randomUUID(),
    label: label.trim() || "Timer",
    durationSeconds,
    targetAt: now + durationSeconds * 1000,
    triggered: false,
    createdAt: now,
  };
  await db.put("timers", timer);
  return timer;
}

export async function markTimerTriggered(id: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get("timers", id);
  if (!existing) return;
  await db.put("timers", { ...existing, triggered: true });
}

export async function deleteTimer(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("timers", id);
}

export async function saveCustomAvatar(file: File): Promise<AvatarEntry> {
  const db = await getDb();
  const id = `custom-${crypto.randomUUID()}`;
  const cleanName = file.name.replace(/\.vrm$/i, "").slice(0, 28) || "Custom VRM";
  const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
  const record: StoredCustomAvatar = {
    id,
    name: cleanName,
    sizeLabel: `${sizeMb} MB`,
    vrmVersion: "custom",
    blob: file,
    createdAt: Date.now(),
  };
  await db.put("customAvatars", record);
  const objectUrl = URL.createObjectURL(file);
  return {
    id,
    name: cleanName,
    subtitle: {
      "pt-BR": "Avatar customizado local (.vrm)",
      "en-US": "Local custom avatar (.vrm)",
    },
    url: objectUrl,
    license: "User Uploaded",
    vrmVersion: "custom",
    sizeLabel: `${sizeMb} MB`,
    defaultVoicePt: "pt-BR-FranciscaNeural",
    defaultVoiceEn: "en-US-AvaNeural",
    accentHint: "#38BDF8",
    isCustom: true,
  };
}

export async function listCustomAvatars(): Promise<AvatarEntry[]> {
  const db = await getDb();
  const items = await db.getAllFromIndex("customAvatars", "by-created");
  return items.map((item) => ({
    id: item.id,
    name: item.name,
    subtitle: {
      "pt-BR": "Avatar customizado local (.vrm)",
      "en-US": "Local custom avatar (.vrm)",
    },
    url: URL.createObjectURL(item.blob),
    license: "User Uploaded",
    vrmVersion: item.vrmVersion,
    sizeLabel: item.sizeLabel,
    defaultVoicePt: "pt-BR-FranciscaNeural",
    defaultVoiceEn: "en-US-AvaNeural",
    accentHint: "#38BDF8",
    isCustom: true,
  }));
}

export async function deleteCustomAvatar(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("customAvatars", id);
}
