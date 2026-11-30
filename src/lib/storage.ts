import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type {
  AgendaEvent,
  AvatarEntry,
  ChatMessage,
  CompanionNote,
  CompanionSettings,
  CompanionTask,
  CompanionTimer,
  MemoryFact,
} from "@/types/companion";
import { DEFAULT_APPEARANCE, DEFAULT_CUSTOM_VOICE_PROFILE } from "./avatars";
import { DEFAULT_IDLE_LIFE, DEFAULT_INTEGRATIONS, DEFAULT_WARDROBE } from "./wardrobe";

const DB_NAME = "kora-companion-db";
const DB_VERSION = 3;
const SETTINGS_KEY = "kora_companion_settings_v1";

export interface StoredCustomAvatar {
  id: string;
  name: string;
  sizeLabel: string;
  vrmVersion: "1.0" | "0.x" | "custom";
  blob?: Blob;
  remoteUrl?: string;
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
  tasks: {
    key: string;
    value: CompanionTask;
    indexes: { "by-created": number };
  };
  agendaEvents: {
    key: string;
    value: AgendaEvent;
    indexes: { "by-date": string };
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

export function detectDeviceType(): "mobile" | "pc" {
  if (typeof navigator === "undefined") return "pc";
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|Mobile|webOS/i.test(ua)) return "mobile";
  if (typeof window !== "undefined" && window.innerWidth <= 820) return "mobile";
  return "pc";
}

export function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const part = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `AINE-${part}`;
}

export function detectLowPowerMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  const cores = navigator.hardwareConcurrency || 8;
  return isMobile || (typeof mem === "number" && mem <= 4) || cores <= 4;
}

export function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const SETTINGS_VERSION = 7;

export const DEFAULT_SETTINGS: CompanionSettings = {
  settingsVersion: SETTINGS_VERSION,
  companionName: "AINE",
  language: "pt-BR",
  avatarId: "hikari",
  personaId: "openbot",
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
  geminiVoice: "Aoede",
  voiceFx: "none",
  masterVolume: 0.9,
  muted: false,
  screenBrightness: 1,
  ambientSound: "off",
  gamingMode: false,
  kokoroUrl: "http://127.0.0.1:8880/v1/audio/speech",
  sttProvider: "webspeech",
  alwaysOnVoice: true,
  wakeWordEnabled: false,
  continuousListening: true,
  musicReactive: false,
  showSubtitles: true,
  showAmbientClock: true,
  lowPowerGraphics: false,
  batterySaverMode: false,
  autoFullscreen: true,
  appearance: { ...DEFAULT_APPEARANCE },
  wardrobe: { ...DEFAULT_WARDROBE },
  idleLife: { ...DEFAULT_IDLE_LIFE },
  integrations: { ...DEFAULT_INTEGRATIONS },
  sync: {
    enabled: false,
    roomCode: "",
    deviceId: "",
    deviceLabel: "",
    deviceType: "mobile",
    customSyncUrl: "",
    syncAppearance: true,
    openBotWebhookUrl: "",
  },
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
        if (!db.objectStoreNames.contains("tasks")) {
          const store = db.createObjectStore("tasks", { keyPath: "id" });
          store.createIndex("by-created", "createdAt");
        }
        if (!db.objectStoreNames.contains("agendaEvents")) {
          const store = db.createObjectStore("agendaEvents", { keyPath: "id" });
          store.createIndex("by-date", "date");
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

export function loadSettings(options?: { forceResetAmbient?: boolean }): CompanionSettings {
  const forceResetAmbient = options?.forceResetAmbient ?? true;
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  const deviceType = detectDeviceType();
  const defaultDeviceLabel = deviceType === "mobile" ? "Celular" : "PC";
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      const mobileLite = detectLowPowerMobile();
      const fresh: CompanionSettings = {
        ...DEFAULT_SETTINGS,
        lowPowerGraphics: mobileLite,
        idleLife: {
          ...DEFAULT_IDLE_LIFE,
          // Keep heavy camera tracking OFF on mobile by default (gyro/mini-life stays silky smooth on Poco M3)
          trackingMode: mobileLite ? "off" : DEFAULT_IDLE_LIFE.trackingMode,
        },
        sync: {
          ...DEFAULT_SETTINGS.sync,
          deviceId: crypto.randomUUID(),
          deviceType,
          deviceLabel: defaultDeviceLabel,
        },
      };
      saveSettings(fresh);
      return fresh;
    }
    const parsed = JSON.parse(raw) as Omit<Partial<CompanionSettings>, "personaId" | "wardrobe"> & {
      personaId?: string;
      wardrobe?: Partial<CompanionSettings["wardrobe"]> & { preset?: string; orbMode?: boolean };
    };
    const prevVersion = parsed.settingsVersion ?? 0;
    const needsMigration = prevVersion < 3;
    const needsSaveUpgrade =
      prevVersion < SETTINGS_VERSION ||
      (forceResetAmbient && Boolean(parsed.ambientSound) && parsed.ambientSound !== "off");
    const rawPersona = parsed.personaId === "razer" ? "gamer" : parsed.personaId;
    const validPersona =
      rawPersona === "openbot" ||
      rawPersona === "gamer" ||
      rawPersona === "sarcastic" ||
      rawPersona === "jarvis" ||
      rawPersona === "zen"
        ? rawPersona
        : DEFAULT_SETTINGS.personaId;

    const validPresets = new Set<CompanionSettings["wardrobe"]["preset"]>([
      "original",
      "sakura-dream",
      "midnight-cyan",
      "violet-star",
      "emerald-pulse",
      "sunset-gold",
      "custom",
    ]);
    const legacyPresetMap: Record<string, CompanionSettings["wardrobe"]["preset"]> = {
      "razer-cyber": "emerald-pulse",
      "cyber-neon": "emerald-pulse",
      "gatebox-neon": "midnight-cyan",
      "colegial-xadrez": "midnight-cyan",
      "sakura-gold": "sakura-dream",
      "sakura-pop": "sakura-dream",
      "stealth-violet": "violet-star",
      "street-violet": "violet-star",
      "casual-jeans": "original",
      esportivo: "emerald-pulse",
      "intimo-casa": "original",
    };
    const rawPreset = parsed.wardrobe?.preset;
    const mappedPreset = rawPreset
      ? legacyPresetMap[rawPreset] ??
        (validPresets.has(rawPreset as CompanionSettings["wardrobe"]["preset"])
          ? (rawPreset as CompanionSettings["wardrobe"]["preset"])
          : DEFAULT_WARDROBE.preset)
      : DEFAULT_WARDROBE.preset;

    // Migrate removed robot (botbunny) -> hikari, and legacy orbMode -> dedicated ORBX character
    let migratedAvatarId = parsed.avatarId || DEFAULT_SETTINGS.avatarId;
    if (migratedAvatarId === "botbunny") {
      migratedAvatarId = "hikari";
    } else if (needsMigration && migratedAvatarId === "nova") {
      migratedAvatarId = "hikari";
    }
    if (parsed.wardrobe?.orbMode === true) {
      migratedAvatarId = "orbx";
    }

    const migratedName =
      needsMigration && (!parsed.companionName || parsed.companionName === "Lyra")
        ? "AINE"
        : (parsed.companionName || DEFAULT_SETTINGS.companionName).trim() || "AINE";

    const safeVolume =
      typeof parsed.masterVolume === "number" && Number.isFinite(parsed.masterVolume)
        ? Math.min(1, Math.max(0, parsed.masterVolume))
        : DEFAULT_SETTINGS.masterVolume;
    const safeBrightness =
      typeof parsed.screenBrightness === "number" && Number.isFinite(parsed.screenBrightness)
        ? Math.min(1, Math.max(0.35, parsed.screenBrightness))
        : DEFAULT_SETTINGS.screenBrightness;

    const migrated: CompanionSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      settingsVersion: SETTINGS_VERSION,
      companionName: migratedName,
      avatarId: migratedAvatarId,
      personaId: validPersona,
      voiceFx: needsMigration ? "none" : (parsed.voiceFx ?? "none"),
      ttsVoice: needsMigration
        ? DEFAULT_SETTINGS.ttsVoice
        : (parsed.ttsVoice || DEFAULT_SETTINGS.ttsVoice),
      geminiVoice: parsed.geminiVoice || DEFAULT_SETTINGS.geminiVoice,
      masterVolume: safeVolume,
      screenBrightness: safeBrightness,
      muted: typeof parsed.muted === "boolean" ? parsed.muted : DEFAULT_SETTINGS.muted,
      // Always start with ambient rain/focus audio OFF on boot so rain never auto-plays unexpectedly
      ambientSound: forceResetAmbient
        ? "off"
        : parsed.ambientSound === "rain" ||
            parsed.ambientSound === "cyber-focus" ||
            parsed.ambientSound === "off"
          ? parsed.ambientSound
          : "off",
      showAmbientClock:
        typeof parsed.showAmbientClock === "boolean"
          ? parsed.showAmbientClock
          : DEFAULT_SETTINGS.showAmbientClock,
      batterySaverMode:
        typeof parsed.batterySaverMode === "boolean"
          ? parsed.batterySaverMode
          : DEFAULT_SETTINGS.batterySaverMode,
      wakeWordEnabled:
        typeof parsed.wakeWordEnabled === "boolean"
          ? parsed.wakeWordEnabled
          : DEFAULT_SETTINGS.wakeWordEnabled,
      apiKeys: {
        ...DEFAULT_SETTINGS.apiKeys,
        ...(parsed.apiKeys ?? {}),
      },
      appearance: {
        ...DEFAULT_APPEARANCE,
        ...(parsed.appearance ?? {}),
      },
      wardrobe: {
        ...DEFAULT_WARDROBE,
        preset: needsMigration ? "original" : mappedPreset,
        outfitStyle: parsed.wardrobe?.outfitStyle ?? DEFAULT_WARDROBE.outfitStyle,
        fabricPattern: parsed.wardrobe?.fabricPattern ?? DEFAULT_WARDROBE.fabricPattern,
        hairStyle: parsed.wardrobe?.hairStyle ?? DEFAULT_WARDROBE.hairStyle,
        topPiece: parsed.wardrobe?.topPiece ?? DEFAULT_WARDROBE.topPiece,
        bottomPiece: parsed.wardrobe?.bottomPiece ?? DEFAULT_WARDROBE.bottomPiece,
        dressPiece: parsed.wardrobe?.dressPiece ?? DEFAULT_WARDROBE.dressPiece,
        socksPiece: parsed.wardrobe?.socksPiece ?? DEFAULT_WARDROBE.socksPiece,
        shoesPiece: parsed.wardrobe?.shoesPiece ?? DEFAULT_WARDROBE.shoesPiece,
        baseLayerColor: parsed.wardrobe?.baseLayerColor ?? DEFAULT_WARDROBE.baseLayerColor,
        topColor: needsMigration ? "" : (parsed.wardrobe?.topColor ?? ""),
        bottomColor: needsMigration ? "" : (parsed.wardrobe?.bottomColor ?? ""),
        shoesColor: needsMigration ? "" : (parsed.wardrobe?.shoesColor ?? ""),
        hairColor: needsMigration ? "" : (parsed.wardrobe?.hairColor ?? ""),
        accentColor: parsed.wardrobe?.accentColor ?? DEFAULT_WARDROBE.accentColor,
        neonGlow:
          typeof parsed.wardrobe?.neonGlow === "number" &&
          Number.isFinite(parsed.wardrobe.neonGlow)
            ? Math.min(1, Math.max(0, parsed.wardrobe.neonGlow))
            : DEFAULT_WARDROBE.neonGlow,
        handbag: Boolean(parsed.wardrobe?.handbag),
        hairBow: Boolean(parsed.wardrobe?.hairBow),
        glasses: Boolean(parsed.wardrobe?.glasses),
        choker: Boolean(parsed.wardrobe?.choker),
        backpack: Boolean(parsed.wardrobe?.backpack),
        catHeadset: Boolean(parsed.wardrobe?.catHeadset),
        cyberVisor: Boolean(parsed.wardrobe?.cyberVisor),
        holoWings: Boolean(parsed.wardrobe?.holoWings),
        holoCubes: parsed.wardrobe?.holoCubes ?? DEFAULT_WARDROBE.holoCubes,
        capsuleFrame: parsed.wardrobe?.capsuleFrame ?? DEFAULT_WARDROBE.capsuleFrame,
        hiddenMeshes: Array.isArray(parsed.wardrobe?.hiddenMeshes)
          ? parsed.wardrobe.hiddenMeshes.filter((m): m is string => typeof m === "string")
          : [],
      },
      idleLife: {
        ...DEFAULT_IDLE_LIFE,
        ...(parsed.idleLife ?? {}),
        napAfterSec:
          typeof parsed.idleLife?.napAfterSec === "number" &&
          Number.isFinite(parsed.idleLife.napAfterSec)
            ? Math.min(300, Math.max(0, parsed.idleLife.napAfterSec))
            : DEFAULT_IDLE_LIFE.napAfterSec,
        sleepAfterSec: needsMigration
          ? DEFAULT_IDLE_LIFE.sleepAfterSec
          : typeof parsed.idleLife?.sleepAfterSec === "number" &&
              Number.isFinite(parsed.idleLife.sleepAfterSec)
            ? Math.min(600, Math.max(0, parsed.idleLife.sleepAfterSec))
            : DEFAULT_IDLE_LIFE.sleepAfterSec,
        trackingStrength:
          typeof parsed.idleLife?.trackingStrength === "number" &&
          Number.isFinite(parsed.idleLife.trackingStrength)
            ? Math.min(1.5, Math.max(0.2, parsed.idleLife.trackingStrength))
            : DEFAULT_IDLE_LIFE.trackingStrength,
      },
      integrations: {
        ...DEFAULT_INTEGRATIONS,
        ...(parsed.integrations ?? {}),
      },
      sync: {
        ...DEFAULT_SETTINGS.sync,
        ...(parsed.sync ?? {}),
        deviceId: parsed.sync?.deviceId || crypto.randomUUID(),
        deviceType: parsed.sync?.deviceType || deviceType,
        deviceLabel: parsed.sync?.deviceLabel || defaultDeviceLabel,
      },
    };
    if (needsSaveUpgrade) {
      saveSettings(migrated);
    }
    return migrated;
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

export async function listMessages(limit = 80): Promise<ChatMessage[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("messages", "by-created");
  return all.slice(-limit);
}

export async function saveMessage(msg: ChatMessage): Promise<void> {
  const db = await getDb();
  await db.put("messages", msg);
}

function hasValidId(item: unknown): item is { id: string } {
  return (
    typeof item === "object" &&
    item !== null &&
    typeof (item as { id?: unknown }).id === "string" &&
    (item as { id: string }).id.length > 0
  );
}

export async function mergeMessages(incoming: ChatMessage[]): Promise<ChatMessage[]> {
  if (!Array.isArray(incoming)) return listMessages(80);
  const db = await getDb();
  const tx = db.transaction("messages", "readwrite");
  for (const msg of incoming) {
    if (!hasValidId(msg) || typeof msg.content !== "string") continue;
    const existing = await tx.store.get(msg.id);
    if (!existing) await tx.store.put(msg);
  }
  await tx.done;
  return listMessages(80);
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

export async function mergeMemories(incoming: MemoryFact[]): Promise<MemoryFact[]> {
  if (!Array.isArray(incoming)) return listMemories();
  const db = await getDb();
  const tx = db.transaction("memories", "readwrite");
  for (const mem of incoming) {
    if (!hasValidId(mem) || typeof mem.fact !== "string") continue;
    const existing = await tx.store.get(mem.id);
    if (!existing || (typeof mem.updatedAt === "number" && mem.updatedAt > existing.updatedAt)) {
      await tx.store.put(mem);
    }
  }
  await tx.done;
  return listMemories();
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

export async function mergeNotes(incoming: CompanionNote[]): Promise<CompanionNote[]> {
  if (!Array.isArray(incoming)) return listNotes();
  const db = await getDb();
  const tx = db.transaction("notes", "readwrite");
  for (const note of incoming) {
    if (!hasValidId(note) || typeof note.text !== "string") continue;
    const existing = await tx.store.get(note.id);
    if (!existing) await tx.store.put(note);
  }
  await tx.done;
  return listNotes();
}

export async function deleteNote(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("notes", id);
}

export async function listTasks(): Promise<CompanionTask[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("tasks", "by-created");
  return all.reverse();
}

export async function addTask(input: {
  title: string;
  priority?: CompanionTask["priority"];
  category?: CompanionTask["category"];
  dueTime?: string;
}): Promise<CompanionTask> {
  const db = await getDb();
  const now = Date.now();
  const task: CompanionTask = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    priority: input.priority ?? "medium",
    category: input.category ?? "personal",
    dueTime: input.dueTime?.trim() || undefined,
    done: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.put("tasks", task);
  return task;
}

export async function toggleTask(id: string): Promise<CompanionTask | null> {
  const db = await getDb();
  const existing = await db.get("tasks", id);
  if (!existing) return null;
  const updated: CompanionTask = {
    ...existing,
    done: !existing.done,
    updatedAt: Date.now(),
  };
  await db.put("tasks", updated);
  return updated;
}

export async function mergeTasks(incoming: CompanionTask[]): Promise<CompanionTask[]> {
  if (!Array.isArray(incoming)) return listTasks();
  const db = await getDb();
  const tx = db.transaction("tasks", "readwrite");
  for (const task of incoming) {
    if (!hasValidId(task) || typeof task.title !== "string") continue;
    const existing = await tx.store.get(task.id);
    if (!existing || (typeof task.updatedAt === "number" && task.updatedAt > existing.updatedAt)) {
      await tx.store.put(task);
    }
  }
  await tx.done;
  return listTasks();
}

export async function deleteTask(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("tasks", id);
}

export async function listAgendaEvents(): Promise<AgendaEvent[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("agendaEvents", "by-date");
  return all.sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
}

export async function addAgendaEvent(input: {
  title: string;
  date?: string;
  time?: string;
  notes?: string;
}): Promise<AgendaEvent> {
  const db = await getDb();
  const now = Date.now();
  const event: AgendaEvent = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    date: input.date?.trim() || getTodayIsoDate(),
    time: input.time?.trim() || "09:00",
    notes: input.notes?.trim() || undefined,
    reminded: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.put("agendaEvents", event);
  return event;
}

export async function markAgendaReminded(id: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get("agendaEvents", id);
  if (!existing) return;
  await db.put("agendaEvents", { ...existing, reminded: true, updatedAt: Date.now() });
}

export async function mergeAgendaEvents(incoming: AgendaEvent[]): Promise<AgendaEvent[]> {
  if (!Array.isArray(incoming)) return listAgendaEvents();
  const db = await getDb();
  const tx = db.transaction("agendaEvents", "readwrite");
  for (const ev of incoming) {
    if (
      !hasValidId(ev) ||
      typeof ev.title !== "string" ||
      typeof ev.date !== "string" ||
      typeof ev.time !== "string"
    ) {
      continue;
    }
    const existing = await tx.store.get(ev.id);
    if (!existing || (typeof ev.updatedAt === "number" && ev.updatedAt > existing.updatedAt)) {
      await tx.store.put(ev);
    }
  }
  await tx.done;
  return listAgendaEvents();
}

export async function deleteAgendaEvent(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("agendaEvents", id);
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function exportAgendaToIcs(events: AgendaEvent[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//KORA Open Bot//Agenda 1.0//PT",
  ];
  for (const ev of events) {
    const safeId = String(ev.id).replace(/[^a-zA-Z0-9._-]/g, "");
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(ev.date)
      ? ev.date.replace(/-/g, "")
      : getTodayIsoDate().replace(/-/g, "");
    const safeTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(ev.time)
      ? ev.time.replace(":", "")
      : "0900";
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${safeId || "event"}@kora.local`);
    lines.push(`DTSTART:${safeDate}T${safeTime}00`);
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.notes) lines.push(`DESCRIPTION:${escapeIcsText(ev.notes)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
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

export async function mergeTimers(incoming: CompanionTimer[]): Promise<CompanionTimer[]> {
  if (!Array.isArray(incoming)) return listTimers();
  const db = await getDb();
  const tx = db.transaction("timers", "readwrite");
  for (const tm of incoming) {
    if (!hasValidId(tm) || typeof tm.label !== "string") continue;
    const existing = await tx.store.get(tm.id);
    if (!existing) await tx.store.put(tm);
  }
  await tx.done;
  return listTimers();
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
    gender: "female",
    subtitle: {
      "pt-BR": "Avatar customizado local (.vrm)",
      "en-US": "Local custom avatar (.vrm)",
    },
    url: objectUrl,
    license: "User Uploaded",
    vrmVersion: "custom",
    sizeLabel: `${sizeMb} MB`,
    defaultVoicePt: "pt-BR-FranciscaNeural",
    defaultVoiceEn: "en-US-AvaMultilingualNeural",
    accentHint: "#38BDF8",
    voiceProfile: DEFAULT_CUSTOM_VOICE_PROFILE,
    isCustom: true,
  };
}

export async function saveRemoteAvatarUrl(name: string, remoteUrl: string): Promise<AvatarEntry> {
  const parsed = new URL(remoteUrl.trim());
  const isAllowed =
    parsed.protocol === "https:" ||
    (parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1"));
  if (!isAllowed) {
    throw new Error("Only https:// or local localhost VRM URLs are allowed.");
  }

  const db = await getDb();
  const id = `custom-url-${crypto.randomUUID()}`;
  const cleanName = name.trim().slice(0, 28) || "Remote VRM";
  const record: StoredCustomAvatar = {
    id,
    name: cleanName,
    sizeLabel: "URL",
    vrmVersion: "custom",
    remoteUrl: parsed.toString(),
    createdAt: Date.now(),
  };
  await db.put("customAvatars", record);
  return {
    id,
    name: cleanName,
    gender: "female",
    subtitle: {
      "pt-BR": "Avatar remoto via URL (.vrm)",
      "en-US": "Remote VRM via URL",
    },
    url: parsed.toString(),
    license: "External URL",
    vrmVersion: "custom",
    sizeLabel: "URL",
    defaultVoicePt: "pt-BR-ThalitaMultilingualNeural",
    defaultVoiceEn: "en-US-AvaMultilingualNeural",
    accentHint: "#A855F7",
    voiceProfile: DEFAULT_CUSTOM_VOICE_PROFILE,
    isCustom: true,
    isRemoteUrl: true,
  };
}

export async function listCustomAvatars(): Promise<AvatarEntry[]> {
  const db = await getDb();
  const items = await db.getAllFromIndex("customAvatars", "by-created");
  const entries: AvatarEntry[] = [];
  for (const item of items) {
    if (item.remoteUrl) {
      entries.push({
        id: item.id,
        name: item.name,
        gender: "female",
        subtitle: {
          "pt-BR": "Avatar remoto via URL (.vrm)",
          "en-US": "Remote VRM via URL",
        },
        url: item.remoteUrl,
        license: "External URL",
        vrmVersion: item.vrmVersion,
        sizeLabel: item.sizeLabel,
        defaultVoicePt: "pt-BR-ThalitaMultilingualNeural",
        defaultVoiceEn: "en-US-AvaMultilingualNeural",
        accentHint: "#A855F7",
        voiceProfile: DEFAULT_CUSTOM_VOICE_PROFILE,
        isCustom: true,
        isRemoteUrl: true,
      });
    } else if (item.blob) {
      entries.push({
        id: item.id,
        name: item.name,
        gender: "female",
        subtitle: {
          "pt-BR": "Avatar customizado local (.vrm)",
          "en-US": "Local custom avatar (.vrm)",
        },
        url: URL.createObjectURL(item.blob),
        license: "User Uploaded",
        vrmVersion: item.vrmVersion,
        sizeLabel: item.sizeLabel,
        defaultVoicePt: "pt-BR-FranciscaNeural",
        defaultVoiceEn: "en-US-AvaMultilingualNeural",
        accentHint: "#38BDF8",
        voiceProfile: DEFAULT_CUSTOM_VOICE_PROFILE,
        isCustom: true,
      });
    }
  }
  return entries;
}

export async function deleteCustomAvatar(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("customAvatars", id);
}
