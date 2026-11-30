import type {
  AmbientSoundId,
  CameraFraming,
  CompanionControlCommand,
  CompanionPanelId,
  CompanionTask,
  DeviceActionRequest,
  HairStyleId,
  IdleActionCommand,
  LanguageCode,
  OutfitPresetId,
  PersonaId,
  PresenceTrackingMode,
  StudioThemeId,
  VoiceFxMode,
  VrmaClipId,
} from "@/types/companion";
import { convertUnit, evaluateSafeMath } from "./math-eval";
import {
  addAgendaEvent,
  addNote,
  addTask,
  addTimer,
  deleteAgendaEvent,
  deleteNote,
  deleteTask,
  deleteTimer,
  getTodayIsoDate,
  listAgendaEvents,
  listMemories,
  listNotes,
  listTasks,
  listTimers,
  toggleNote,
  toggleTask,
  upsertMemory,
} from "./storage";

export const COMPANION_TOOL_SCHEMAS = [
  {
    type: "function" as const,
    function: {
      name: "manage_agenda",
      description:
        "Creates, lists, or deletes calendar/agenda appointments with date (YYYY-MM-DD) and time (HH:mm), synced across mobile and PC.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["add", "list", "delete"],
          },
          title: {
            type: "string",
            description: "Event title when adding, e.g. 'Dentista' or 'Reunião de equipe'.",
          },
          date: {
            type: "string",
            description: "ISO date YYYY-MM-DD (defaults to today if omitted).",
          },
          time: {
            type: "string",
            description: "24h time HH:mm, e.g. '14:30'.",
          },
          notes: {
            type: "string",
            description: "Optional extra notes.",
          },
          eventId: {
            type: "string",
            description: "Event ID when deleting.",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_weather",
      description:
        "Gets live current weather and temperature for any city using Open-Meteo (free, no API key).",
      parameters: {
        type: "object",
        properties: {
          city: {
            type: "string",
            description: "City name, e.g. 'São Paulo', 'Rio de Janeiro', 'London'.",
          },
        },
        required: ["city"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_datetime",
      description: "Returns the user's exact local date, time, day of week, and timezone.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "manage_tasks",
      description:
        "Creates, lists, toggles completion, or deletes daily-life tasks and routines (synced between mobile & PC).",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["add", "list", "toggle", "delete"],
          },
          title: { type: "string" },
          priority: { type: "string", enum: ["low", "medium", "high"] },
          category: { type: "string", enum: ["work", "personal", "health", "errand"] },
          dueTime: { type: "string" },
          taskId: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "daily_briefing",
      description:
        "Compiles an instant daily Alexa/Google briefing: local date/time, today's agenda events, pending daily tasks, notes, and active timers.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "manage_notes",
      description: "Saves, lists, toggles completion, or deletes local notes and reminders.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["add", "list", "toggle", "delete"] },
          text: { type: "string" },
          noteId: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "manage_timer",
      description: "Starts, lists, or cancels a local countdown timer, alarm, or game cooldown timer.",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["start", "list", "cancel"] },
          seconds: { type: "number" },
          label: { type: "string" },
          timerId: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "calculate_and_convert",
      description:
        "Evaluates math expressions safely or converts units (km/mi, kg/lb, C/F) or live currencies (BRL, USD, EUR, GBP, JPY).",
      parameters: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["math", "unit", "currency"] },
          expression: { type: "string" },
          amount: { type: "number" },
          from: { type: "string" },
          to: { type: "string" },
        },
        required: ["mode"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "open_device_action",
      description:
        "Triggers a real mobile/PC Open Bot action: WhatsApp draft, Google Maps, YouTube, Spotify, clipboard, share sheet, or send text to paired PC.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: [
              "whatsapp",
              "maps",
              "youtube",
              "spotify",
              "email",
              "phone",
              "clipboard",
              "share",
              "send_to_pc",
            ],
          },
          query: { type: "string" },
          target: { type: "string" },
          text: { type: "string" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "control_companion",
      description:
        "Voice and studio controls: adjust master volume/mute, screen brightness, ambient sound (rain/cyber-focus/off), character voice FX (none/anime-bright/deep-tactical/cyber-ai/robot), Gamer Pro Mode, wardrobe presets & accessories, camera framing (full-body/medium/closeup), avatar/persona/theme, always-on voice, fullscreen, or open panels (settings/avatars/sync/agent/chat/hologram).",
      parameters: {
        type: "object",
        properties: {
          cameraFraming: { type: "string", enum: ["full-body", "medium", "closeup"] },
          avatarId: { type: "string" },
          personaId: { type: "string", enum: ["openbot", "gamer", "sarcastic", "jarvis", "zen"] },
          studioTheme: {
            type: "string",
            enum: ["obsidian", "void", "cyber", "sunset", "emerald", "studio"],
          },
          openPanel: {
            type: "string",
            enum: ["none", "avatars", "settings", "chat", "agent", "sync", "hologram"],
          },
          volumeSet: { type: "number", description: "Absolute master volume from 0.0 to 1.0." },
          volumeDelta: { type: "number", description: "Relative volume change, e.g. 0.2 or -0.2." },
          muted: { type: "boolean" },
          brightnessSet: { type: "number", description: "Screen brightness from 0.35 to 1.0." },
          brightnessDelta: { type: "number", description: "Relative brightness change, e.g. 0.15 or -0.15." },
          voiceFx: {
            type: "string",
            enum: ["auto", "none", "anime-bright", "cyber-ai", "robot", "deep-tactical"],
          },
          ambientSound: { type: "string", enum: ["off", "rain", "cyber-focus"] },
          gamingMode: { type: "boolean" },
          wardrobePreset: {
            type: "string",
            enum: [
              "original",
              "midnight-cyan",
              "sakura-dream",
              "violet-star",
              "emerald-pulse",
              "sunset-gold",
            ],
          },
          outfitStyle: {
            type: "string",
            enum: [
              "original",
              "sakura-dress",
              "denim-casual",
              "academy-plaid",
              "street-neon",
              "gothic-lace",
              "cyber-idol",
              "cozy-knit",
            ],
          },
          hairStyle: {
            type: "string",
            enum: ["original", "twintails", "ponytail", "odango", "crown-braid"],
          },
          topPiece: {
            type: "string",
            enum: ["none", "tshirt", "crop-top", "blouse", "jacket-crop", "sweater"],
          },
          bottomPiece: {
            type: "string",
            enum: ["none", "pleated-skirt", "mini-skirt", "shorts", "jeans", "wide-pants"],
          },
          dressPiece: {
            type: "string",
            enum: ["none", "school-plaid", "sakura-flare", "party-glam", "cyber-set"],
          },
          socksPiece: {
            type: "string",
            enum: ["none", "ankle", "knee-high", "thigh-high", "tights"],
          },
          shoesPiece: {
            type: "string",
            enum: ["none", "sneakers", "mary-janes", "heels", "boots"],
          },
          handbag: { type: "boolean" },
          catHeadset: { type: "boolean" },
          cyberVisor: { type: "boolean" },
          hairBow: { type: "boolean" },
          glasses: { type: "boolean" },
          choker: { type: "boolean" },
          backpack: { type: "boolean" },
          holoWings: { type: "boolean" },
          holoCubes: { type: "boolean" },
          capsuleFrame: { type: "boolean" },
          idleAction: {
            type: "string",
            enum: [
              "wake",
              "nap",
              "sleep",
              "sit",
              "gaming_pc",
              "sign",
              "tap_glass",
              "pout",
              "roam",
              "stretch",
              "wave",
            ],
          },
          idlePersonality: {
            type: "string",
            enum: ["proactive", "chill"],
          },
          trackingMode: {
            type: "string",
            enum: ["camera", "sensors", "off"],
          },
          alwaysOnVoice: { type: "boolean" },
          wakeWordEnabled: { type: "boolean" },
          batterySaverMode: { type: "boolean" },
          fullscreen: { type: "boolean" },
          hideOverlay: { type: "boolean" },
          triggerAction: {
            type: "string",
            enum: ["idle", "talking", "thinking", "relax", "surprised", "clapping"],
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "save_memory",
      description:
        "Saves an important persistent fact about the user to long-term IndexedDB memory.",
      parameters: {
        type: "object",
        properties: {
          fact: { type: "string" },
          category: { type: "string", enum: ["preference", "profile", "goal", "context"] },
        },
        required: ["fact"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "web_search",
      description: "Looks up quick factual summaries or gaming builds/tips on the web via free DuckDuckGo/Wikipedia APIs.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string" },
        },
        required: ["query"],
      },
    },
  },
];

const WMO_WEATHER_LABELS: Record<number, { pt: string; en: string }> = {
  0: { pt: "céu limpo", en: "clear sky" },
  1: { pt: "predominantemente limpo", en: "mainly clear" },
  2: { pt: "parcialmente nublado", en: "partly cloudy" },
  3: { pt: "nublado", en: "overcast" },
  45: { pt: "neblina", en: "foggy" },
  51: { pt: "garoa leve", en: "light drizzle" },
  61: { pt: "chuva leve", en: "light rain" },
  63: { pt: "chuva moderada", en: "moderate rain" },
  65: { pt: "chuva forte", en: "heavy rain" },
  80: { pt: "pancadas de chuva", en: "rain showers" },
  95: { pt: "trovoadas", en: "thunderstorm" },
};

async function executeWeather(city: string, lang: LanguageCode): Promise<string> {
  const cleanCity = city.trim() || "São Paulo";
  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=${lang === "pt-BR" ? "pt" : "en"}`,
  );
  if (!geoRes.ok) throw new Error(`Geocoding HTTP ${geoRes.status}`);
  const geo = (await geoRes.json()) as {
    results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
  };
  const place = geo.results?.[0];
  if (!place) return JSON.stringify({ found: false, city: cleanCity });

  const weatherRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`,
  );
  if (!weatherRes.ok) throw new Error(`Open-Meteo HTTP ${weatherRes.status}`);
  const weather = (await weatherRes.json()) as {
    current?: {
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      weather_code: number;
      wind_speed_10m: number;
    };
  };
  const cur = weather.current;
  if (!cur) return JSON.stringify({ found: false, city: cleanCity });

  const condition =
    WMO_WEATHER_LABELS[cur.weather_code]?.[lang === "pt-BR" ? "pt" : "en"] ??
    `code ${cur.weather_code}`;

  return JSON.stringify({
    found: true,
    city: place.name,
    country: place.country ?? "",
    temperatureC: cur.temperature_2m,
    feelsLikeC: cur.apparent_temperature,
    humidityPercent: cur.relative_humidity_2m,
    windKmh: cur.wind_speed_10m,
    condition,
  });
}

function executeDateTime(lang: LanguageCode): string {
  const now = new Date();
  const locale = lang === "pt-BR" ? "pt-BR" : "en-US";
  return JSON.stringify({
    iso: now.toISOString(),
    formattedDate: new Intl.DateTimeFormat(locale, { dateStyle: "full" }).format(now),
    formattedTime: new Intl.DateTimeFormat(locale, { timeStyle: "medium" }).format(now),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

async function executeWebSearch(query: string, lang: LanguageCode): Promise<string> {
  const res = await fetch(
    `/api/tools/search?q=${encodeURIComponent(query)}&lang=${encodeURIComponent(lang)}`,
  );
  if (!res.ok) return JSON.stringify({ ok: false, status: res.status });
  return res.text();
}

async function executeCalculateAndConvert(args: Record<string, unknown>): Promise<string> {
  const mode = String(args.mode ?? "math");
  if (mode === "math") {
    const expr = String(args.expression ?? "");
    const value = evaluateSafeMath(expr);
    return JSON.stringify({ ok: true, mode: "math", expression: expr, result: value });
  }

  const amount = Number(args.amount);
  const from = String(args.from ?? "").trim();
  const to = String(args.to ?? "").trim();
  if (!Number.isFinite(amount) || !from || !to) {
    return JSON.stringify({ ok: false, error: "Invalid conversion arguments" });
  }

  if (mode === "unit") {
    const converted = convertUnit(amount, from, to);
    if (!converted.ok) {
      return JSON.stringify({ ok: false, error: `Unsupported unit conversion ${from} -> ${to}` });
    }
    return JSON.stringify({
      ok: true,
      mode: "unit",
      amount,
      from,
      to: converted.unit,
      result: converted.result,
    });
  }

  const fromCur = from.toUpperCase().slice(0, 3);
  const toCur = to.toUpperCase().slice(0, 3);
  if (fromCur === toCur) {
    return JSON.stringify({ ok: true, mode: "currency", amount, from: fromCur, to: toCur, result: amount });
  }
  const res = await fetch(
    `https://api.frankfurter.app/latest?amount=${encodeURIComponent(String(amount))}&from=${encodeURIComponent(fromCur)}&to=${encodeURIComponent(toCur)}`,
  );
  if (!res.ok) return JSON.stringify({ ok: false, error: `Currency API HTTP ${res.status}` });
  const data = (await res.json()) as { rates?: Record<string, number>; date?: string };
  const converted = data.rates?.[toCur];
  if (typeof converted !== "number") {
    return JSON.stringify({ ok: false, error: `Rate not available for ${fromCur} -> ${toCur}` });
  }
  return JSON.stringify({
    ok: true,
    mode: "currency",
    amount,
    from: fromCur,
    to: toCur,
    result: Number(converted.toFixed(2)),
    date: data.date ?? "",
  });
}

export interface ToolExecutionCallbacks {
  onDataChanged?: () => void;
  onControlCommand?: (command: CompanionControlCommand) => void;
  onDeviceAction?: (req: DeviceActionRequest) => Promise<{ ok: boolean; detail: string }>;
}

export async function executeCompanionTool(
  name: string,
  args: Record<string, unknown>,
  lang: LanguageCode,
  callbacks?: ToolExecutionCallbacks,
): Promise<string> {
  try {
    switch (name) {
      case "manage_agenda": {
        const action = String(args.action ?? "list");
        if (action === "add" && typeof args.title === "string" && args.title.trim()) {
          const rawDate = typeof args.date === "string" ? args.date.trim() : "";
          const rawTime = typeof args.time === "string" ? args.time.trim() : "";
          const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayIsoDate();
          const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(rawTime) ? rawTime : "09:00";
          const event = await addAgendaEvent({
            title: args.title,
            date: validDate,
            time: validTime,
            notes: typeof args.notes === "string" ? args.notes : undefined,
          });
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: true, added: event });
        }
        if (action === "delete" && typeof args.eventId === "string") {
          await deleteAgendaEvent(args.eventId);
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: true, deletedId: args.eventId });
        }
        const events = await listAgendaEvents();
        return JSON.stringify({ ok: true, today: getTodayIsoDate(), events: events.slice(0, 20) });
      }
      case "get_weather": {
        const city = typeof args.city === "string" ? args.city : "São Paulo";
        return await executeWeather(city, lang);
      }
      case "get_datetime": {
        return executeDateTime(lang);
      }
      case "manage_tasks": {
        const action = String(args.action ?? "list");
        if (action === "add" && typeof args.title === "string" && args.title.trim()) {
          const priority: CompanionTask["priority"] =
            args.priority === "high" || args.priority === "low" ? args.priority : "medium";
          const category: CompanionTask["category"] =
            args.category === "work" || args.category === "health" || args.category === "errand"
              ? args.category
              : "personal";
          const task = await addTask({
            title: args.title,
            priority,
            category,
            dueTime: typeof args.dueTime === "string" ? args.dueTime : undefined,
          });
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: true, added: task });
        }
        if (action === "toggle" && typeof args.taskId === "string") {
          const updated = await toggleTask(args.taskId);
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: Boolean(updated), task: updated });
        }
        if (action === "delete" && typeof args.taskId === "string") {
          await deleteTask(args.taskId);
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: true, deletedId: args.taskId });
        }
        const tasks = await listTasks();
        return JSON.stringify({ ok: true, tasks: tasks.slice(0, 20) });
      }
      case "daily_briefing": {
        const nowInfo = JSON.parse(executeDateTime(lang)) as Record<string, string>;
        const today = getTodayIsoDate();
        const [agenda, tasks, notes, timers, memories] = await Promise.all([
          listAgendaEvents(),
          listTasks(),
          listNotes(),
          listTimers(),
          listMemories(),
        ]);
        const todayEvents = agenda.filter((e) => e.date === today);
        const pendingTasks = tasks.filter((t) => !t.done);
        const pendingNotes = notes.filter((n) => !n.done);
        const activeTimers = timers.filter((tm) => !tm.triggered && tm.targetAt > Date.now());
        return JSON.stringify({
          ok: true,
          date: nowInfo.formattedDate,
          time: nowInfo.formattedTime,
          todayAgendaCount: todayEvents.length,
          todayAgenda: todayEvents.slice(0, 5).map((e) => ({ title: e.title, time: e.time })),
          pendingTasksCount: pendingTasks.length,
          pendingTasks: pendingTasks.slice(0, 5).map((t) => ({
            title: t.title,
            priority: t.priority,
            dueTime: t.dueTime,
          })),
          pendingNotesCount: pendingNotes.length,
          activeTimersCount: activeTimers.length,
          memoriesCount: memories.length,
        });
      }
      case "manage_notes": {
        const action = String(args.action ?? "list");
        if (action === "add" && typeof args.text === "string" && args.text.trim()) {
          const note = await addNote(args.text);
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: true, added: note });
        }
        if (action === "toggle" && typeof args.noteId === "string") {
          const updated = await toggleNote(args.noteId);
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: Boolean(updated), note: updated });
        }
        if (action === "delete" && typeof args.noteId === "string") {
          await deleteNote(args.noteId);
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: true, deletedId: args.noteId });
        }
        const notes = await listNotes();
        return JSON.stringify({ ok: true, notes: notes.slice(0, 15) });
      }
      case "manage_timer": {
        const action = String(args.action ?? "list");
        if (action === "start") {
          const seconds = Math.max(1, Math.min(86400, Number(args.seconds) || 60));
          const label = typeof args.label === "string" ? args.label : "Timer";
          const timer = await addTimer(label, seconds);
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: true, timer });
        }
        if (action === "cancel" && typeof args.timerId === "string") {
          await deleteTimer(args.timerId);
          callbacks?.onDataChanged?.();
          return JSON.stringify({ ok: true, cancelledId: args.timerId });
        }
        const timers = await listTimers();
        return JSON.stringify({ ok: true, timers });
      }
      case "calculate_and_convert": {
        return await executeCalculateAndConvert(args);
      }
      case "open_device_action": {
        const allowedActions: DeviceActionRequest["action"][] = [
          "whatsapp",
          "maps",
          "youtube",
          "spotify",
          "email",
          "phone",
          "clipboard",
          "share",
          "send_to_pc",
        ];
        const rawAction = String(args.action ?? "") as DeviceActionRequest["action"];
        if (!allowedActions.includes(rawAction)) {
          return JSON.stringify({ ok: false, error: "Unsupported device action" });
        }
        const req: DeviceActionRequest = {
          action: rawAction,
          query: typeof args.query === "string" ? args.query : undefined,
          target: typeof args.target === "string" ? args.target : undefined,
          text: typeof args.text === "string" ? args.text : undefined,
        };
        if (callbacks?.onDeviceAction) {
          const res = await callbacks.onDeviceAction(req);
          return JSON.stringify({ ...res, action: rawAction });
        }
        return JSON.stringify({ ok: true, action: rawAction, detail: "Action queued" });
      }
      case "control_companion": {
        const command: CompanionControlCommand = {};
        if (
          args.cameraFraming === "full-body" ||
          args.cameraFraming === "medium" ||
          args.cameraFraming === "closeup"
        ) {
          command.cameraFraming = args.cameraFraming as CameraFraming;
        }
        if (typeof args.avatarId === "string" && args.avatarId.trim()) {
          command.avatarId = args.avatarId.trim().toLowerCase();
        }
        if (
          args.personaId === "openbot" ||
          args.personaId === "gamer" ||
          args.personaId === "sarcastic" ||
          args.personaId === "jarvis" ||
          args.personaId === "zen"
        ) {
          command.personaId = args.personaId as PersonaId;
        }
        if (
          args.studioTheme === "obsidian" ||
          args.studioTheme === "void" ||
          args.studioTheme === "cyber" ||
          args.studioTheme === "sunset" ||
          args.studioTheme === "emerald" ||
          args.studioTheme === "studio"
        ) {
          command.studioTheme = args.studioTheme as StudioThemeId;
        }
        if (
          args.openPanel === "none" ||
          args.openPanel === "avatars" ||
          args.openPanel === "settings" ||
          args.openPanel === "chat" ||
          args.openPanel === "agent" ||
          args.openPanel === "sync" ||
          args.openPanel === "hologram"
        ) {
          command.openPanel = args.openPanel as CompanionPanelId;
        }
        if (typeof args.volumeSet === "number" && Number.isFinite(args.volumeSet)) {
          command.volumeSet = args.volumeSet;
        }
        if (typeof args.volumeDelta === "number" && Number.isFinite(args.volumeDelta)) {
          command.volumeDelta = args.volumeDelta;
        }
        if (typeof args.muted === "boolean") command.muted = args.muted;
        if (typeof args.brightnessSet === "number" && Number.isFinite(args.brightnessSet)) {
          command.brightnessSet = args.brightnessSet;
        }
        if (typeof args.brightnessDelta === "number" && Number.isFinite(args.brightnessDelta)) {
          command.brightnessDelta = args.brightnessDelta;
        }
        if (
          args.voiceFx === "auto" ||
          args.voiceFx === "none" ||
          args.voiceFx === "anime-bright" ||
          args.voiceFx === "cyber-ai" ||
          args.voiceFx === "robot" ||
          args.voiceFx === "deep-tactical"
        ) {
          command.voiceFx = args.voiceFx as VoiceFxMode;
        }
        if (
          args.ambientSound === "off" ||
          args.ambientSound === "rain" ||
          args.ambientSound === "cyber-focus"
        ) {
          command.ambientSound = args.ambientSound as AmbientSoundId;
        }
        if (typeof args.gamingMode === "boolean") command.gamingMode = args.gamingMode;
        if (
          args.wardrobePreset === "original" ||
          args.wardrobePreset === "midnight-cyan" ||
          args.wardrobePreset === "sakura-dream" ||
          args.wardrobePreset === "violet-star" ||
          args.wardrobePreset === "emerald-pulse" ||
          args.wardrobePreset === "sunset-gold"
        ) {
          command.wardrobePreset = args.wardrobePreset as OutfitPresetId;
        }
        if (
          args.outfitStyle === "original" ||
          args.outfitStyle === "sakura-dress" ||
          args.outfitStyle === "denim-casual" ||
          args.outfitStyle === "academy-plaid" ||
          args.outfitStyle === "street-neon" ||
          args.outfitStyle === "gothic-lace" ||
          args.outfitStyle === "cyber-idol" ||
          args.outfitStyle === "cozy-knit"
        ) {
          command.outfitStyle = args.outfitStyle;
        }
        const wPatch: Partial<NonNullable<CompanionControlCommand["wardrobePatch"]>> = {};
        if (
          args.hairStyle === "original" ||
          args.hairStyle === "twintails" ||
          args.hairStyle === "ponytail" ||
          args.hairStyle === "odango" ||
          args.hairStyle === "crown-braid"
        ) {
          wPatch.hairStyle = args.hairStyle as HairStyleId;
        }
        if (
          args.topPiece === "none" ||
          args.topPiece === "tshirt" ||
          args.topPiece === "crop-top" ||
          args.topPiece === "blouse" ||
          args.topPiece === "jacket-crop" ||
          args.topPiece === "sweater"
        ) {
          wPatch.topPiece = args.topPiece;
        }
        if (
          args.bottomPiece === "none" ||
          args.bottomPiece === "pleated-skirt" ||
          args.bottomPiece === "mini-skirt" ||
          args.bottomPiece === "shorts" ||
          args.bottomPiece === "jeans" ||
          args.bottomPiece === "wide-pants"
        ) {
          wPatch.bottomPiece = args.bottomPiece;
        }
        if (
          args.dressPiece === "none" ||
          args.dressPiece === "school-plaid" ||
          args.dressPiece === "sakura-flare" ||
          args.dressPiece === "party-glam" ||
          args.dressPiece === "cyber-set"
        ) {
          wPatch.dressPiece = args.dressPiece;
        }
        if (
          args.socksPiece === "none" ||
          args.socksPiece === "ankle" ||
          args.socksPiece === "knee-high" ||
          args.socksPiece === "thigh-high" ||
          args.socksPiece === "tights"
        ) {
          wPatch.socksPiece = args.socksPiece;
        }
        if (
          args.shoesPiece === "none" ||
          args.shoesPiece === "sneakers" ||
          args.shoesPiece === "mary-janes" ||
          args.shoesPiece === "heels" ||
          args.shoesPiece === "boots"
        ) {
          wPatch.shoesPiece = args.shoesPiece;
        }
        if (typeof args.handbag === "boolean") wPatch.handbag = args.handbag;
        if (typeof args.catHeadset === "boolean") wPatch.catHeadset = args.catHeadset;
        if (typeof args.cyberVisor === "boolean") wPatch.cyberVisor = args.cyberVisor;
        if (typeof args.hairBow === "boolean") wPatch.hairBow = args.hairBow;
        if (typeof args.glasses === "boolean") wPatch.glasses = args.glasses;
        if (typeof args.choker === "boolean") wPatch.choker = args.choker;
        if (typeof args.backpack === "boolean") wPatch.backpack = args.backpack;
        if (typeof args.holoWings === "boolean") wPatch.holoWings = args.holoWings;
        if (typeof args.holoCubes === "boolean") wPatch.holoCubes = args.holoCubes;
        if (typeof args.capsuleFrame === "boolean") wPatch.capsuleFrame = args.capsuleFrame;
        if (Object.keys(wPatch).length > 0) command.wardrobePatch = wPatch;
        if (
          args.idleAction === "wake" ||
          args.idleAction === "nap" ||
          args.idleAction === "sleep" ||
          args.idleAction === "sit" ||
          args.idleAction === "gaming_pc" ||
          args.idleAction === "sign" ||
          args.idleAction === "tap_glass" ||
          args.idleAction === "pout" ||
          args.idleAction === "roam" ||
          args.idleAction === "stretch" ||
          args.idleAction === "wave"
        ) {
          command.idleAction = args.idleAction as IdleActionCommand;
        }
        if (args.idlePersonality === "proactive" || args.idlePersonality === "chill") {
          command.idlePersonality = args.idlePersonality;
        }
        if (
          args.trackingMode === "camera" ||
          args.trackingMode === "sensors" ||
          args.trackingMode === "off"
        ) {
          command.trackingMode = args.trackingMode as PresenceTrackingMode;
        }
        if (typeof args.alwaysOnVoice === "boolean") command.alwaysOnVoice = args.alwaysOnVoice;
        if (typeof args.wakeWordEnabled === "boolean") command.wakeWordEnabled = args.wakeWordEnabled;
        if (typeof args.batterySaverMode === "boolean") command.batterySaverMode = args.batterySaverMode;
        if (typeof args.fullscreen === "boolean") command.fullscreen = args.fullscreen;
        if (typeof args.hideOverlay === "boolean") command.hideOverlay = args.hideOverlay;
        if (
          args.triggerAction === "idle" ||
          args.triggerAction === "talking" ||
          args.triggerAction === "thinking" ||
          args.triggerAction === "relax" ||
          args.triggerAction === "surprised" ||
          args.triggerAction === "clapping"
        ) {
          command.triggerAction = args.triggerAction as VrmaClipId;
        }
        callbacks?.onControlCommand?.(command);
        return JSON.stringify({ ok: true, applied: command });
      }
      case "save_memory": {
        const fact = typeof args.fact === "string" ? args.fact : "";
        const category =
          args.category === "preference" ||
          args.category === "profile" ||
          args.category === "goal" ||
          args.category === "context"
            ? args.category
            : "context";
        if (!fact.trim()) return JSON.stringify({ ok: false, error: "Empty fact" });
        const saved = await upsertMemory(fact, category);
        callbacks?.onDataChanged?.();
        return JSON.stringify({ ok: true, memory: saved });
      }
      case "web_search": {
        const query = typeof args.query === "string" ? args.query : "";
        if (!query.trim()) return JSON.stringify({ ok: false, error: "Empty search query" });
        return await executeWebSearch(query, lang);
      }
      default:
        return JSON.stringify({ ok: false, error: `Unknown tool: ${name}` });
    }
  } catch (err) {
    return JSON.stringify({
      ok: false,
      error: err instanceof Error ? err.message : "Tool execution failed",
    });
  }
}
