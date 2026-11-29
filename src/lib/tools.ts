import type { LanguageCode } from "@/types/companion";
import {
  addNote,
  addTimer,
  deleteNote,
  deleteTimer,
  listNotes,
  listTimers,
  toggleNote,
  upsertMemory,
} from "./storage";

export const COMPANION_TOOL_SCHEMAS = [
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
      name: "manage_notes",
      description: "Saves, lists, toggles completion, or deletes local notes and reminders.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["add", "list", "toggle", "delete"],
          },
          text: {
            type: "string",
            description: "Note or reminder content when adding.",
          },
          noteId: {
            type: "string",
            description: "Note ID when toggling or deleting.",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "manage_timer",
      description: "Starts, lists, or cancels a local countdown timer / alarm.",
      parameters: {
        type: "object",
        properties: {
          action: {
            type: "string",
            enum: ["start", "list", "cancel"],
          },
          seconds: {
            type: "number",
            description: "Countdown duration in seconds (for action='start').",
          },
          label: {
            type: "string",
            description: "Short label for the timer or alarm.",
          },
          timerId: {
            type: "string",
            description: "Timer ID when cancelling.",
          },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "save_memory",
      description:
        "Saves an important persistent fact about the user (name, preferences, goals, context) to long-term IndexedDB memory.",
      parameters: {
        type: "object",
        properties: {
          fact: {
            type: "string",
            description: "Concise fact about the user.",
          },
          category: {
            type: "string",
            enum: ["preference", "profile", "goal", "context"],
          },
        },
        required: ["fact"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "web_search",
      description: "Looks up quick factual summaries on the web via free DuckDuckGo/Wikipedia APIs.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Search query.",
          },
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
  if (!geoRes.ok) {
    throw new Error(`Geocoding HTTP ${geoRes.status}`);
  }
  const geo = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };
  const place = geo.results?.[0];
  if (!place) {
    return JSON.stringify({ found: false, city: cleanCity });
  }

  const weatherRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`,
  );
  if (!weatherRes.ok) {
    throw new Error(`Open-Meteo HTTP ${weatherRes.status}`);
  }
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
  if (!cur) {
    return JSON.stringify({ found: false, city: cleanCity });
  }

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
    formattedDate: new Intl.DateTimeFormat(locale, {
      dateStyle: "full",
    }).format(now),
    formattedTime: new Intl.DateTimeFormat(locale, {
      timeStyle: "medium",
    }).format(now),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

async function executeWebSearch(query: string, lang: LanguageCode): Promise<string> {
  const res = await fetch(
    `/api/tools/search?q=${encodeURIComponent(query)}&lang=${encodeURIComponent(lang)}`,
  );
  if (!res.ok) {
    return JSON.stringify({ ok: false, status: res.status });
  }
  return res.text();
}

export interface ToolExecutionCallbacks {
  onDataChanged?: () => void;
}

export async function executeCompanionTool(
  name: string,
  args: Record<string, unknown>,
  lang: LanguageCode,
  callbacks?: ToolExecutionCallbacks,
): Promise<string> {
  try {
    switch (name) {
      case "get_weather": {
        const city = typeof args.city === "string" ? args.city : "São Paulo";
        return await executeWeather(city, lang);
      }
      case "get_datetime": {
        return executeDateTime(lang);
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
      case "save_memory": {
        const fact = typeof args.fact === "string" ? args.fact : "";
        const category =
          args.category === "preference" ||
          args.category === "profile" ||
          args.category === "goal" ||
          args.category === "context"
            ? args.category
            : "context";
        if (!fact.trim()) {
          return JSON.stringify({ ok: false, error: "Empty fact" });
        }
        const saved = await upsertMemory(fact, category);
        callbacks?.onDataChanged?.();
        return JSON.stringify({ ok: true, memory: saved });
      }
      case "web_search": {
        const query = typeof args.query === "string" ? args.query : "";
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
