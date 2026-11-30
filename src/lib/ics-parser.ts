export interface ParsedIcsEvent {
  uid: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  notes?: string;
}

function unescapeIcs(raw: string): string {
  return raw
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseDtStart(value: string): { date: string; time: string } | null {
  const clean = value.trim();
  // Match YYYYMMDDTHHMMSS(Z?) or YYYYMMDD
  const dtMatch = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
  if (!dtMatch) return null;
  const [, y, m, d, hh, mm] = dtMatch;
  return {
    date: `${y}-${m}-${d}`,
    time: hh && mm ? `${hh}:${mm}` : "09:00",
  };
}

/**
 * Parses standard RFC 5545 .ics (Google Calendar, Outlook, Apple Calendar) VEVENT blocks.
 */
export function parseIcsEvents(icsText: string, maxEvents = 120): ParsedIcsEvent[] {
  if (!icsText || typeof icsText !== "string") return [];
  // Unfold folded lines (CRLF + single space/tab)
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedIcsEvent[] = [];
  let inEvent = false;
  let uid = "";
  let summary = "";
  let description = "";
  let dtStart = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      uid = "";
      summary = "";
      description = "";
      dtStart = "";
      continue;
    }
    if (line === "END:VEVENT") {
      if (inEvent && summary && dtStart) {
        const parsed = parseDtStart(dtStart);
        if (parsed) {
          events.push({
            uid: uid || `${parsed.date}-${parsed.time}-${summary.slice(0, 16)}`,
            title: unescapeIcs(summary).slice(0, 140),
            date: parsed.date,
            time: parsed.time,
            notes: description ? unescapeIcs(description).slice(0, 280) : undefined,
          });
          if (events.length >= maxEvents) break;
        }
      }
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const valPart = line.slice(colonIdx + 1);
    const propName = keyPart.split(";")[0];

    if (propName === "UID") uid = valPart.trim();
    else if (propName === "SUMMARY") summary = valPart;
    else if (propName === "DESCRIPTION") description = valPart;
    else if (propName === "DTSTART") dtStart = valPart;
  }

  return events;
}
