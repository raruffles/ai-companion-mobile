/**
 * Wake-word extraction for optional hands-free command activation
 * (e.g., "Ei AINE, que horas são?", "Oi AINE", "AINE vai dormir").
 *
 * Strips accents & punctuation for reliable Brazilian Portuguese & English matching.
 */

function normalizeSpeech(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function escapeRegex(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface WakeWordMatchResult {
  matched: boolean;
  /** Remaining command text after stripping the wake phrase (empty if user just called her name). */
  command: string;
}

export function extractWakeWordCommand(
  transcript: string,
  assistantName = "AINE",
): WakeWordMatchResult {
  const trimmed = transcript.trim();
  if (!trimmed) return { matched: false, command: "" };

  const cleanName = normalizeSpeech(assistantName || "AINE");
  const aliases = new Set<string>([cleanName, "aine", "aini", "ayne", "ene", "hikari", "assistente"]);
  const aliasPattern = Array.from(aliases)
    .filter((a) => a.length >= 2)
    .map(escapeRegex)
    .join("|");

  // Match optional greeting prefix ("ei", "oi", "ok", "hey", "ola", "fala") + assistant name
  const norm = normalizeSpeech(trimmed);
  const re = new RegExp(
    `^(?:(?:ei|oi|ok|hey|ola|fala|al[oô]|eh)\\s+)?(?:${aliasPattern})(?:\\b|[,:!?.\\s])(.*)$`,
    "i",
  );
  const match = norm.match(re);
  if (!match) {
    return { matched: false, command: "" };
  }

  // Strip the same leading prefix length from the original (accented) string for clean UX
  const remainderNorm = (match[1] ?? "").replace(/^[\s,:!?.–-]+/, "").trim();
  if (!remainderNorm) {
    return { matched: true, command: "" };
  }

  const origRe = new RegExp(
    `^(?:(?:ei|oi|ok|hey|ol[áa]|fala|al[ôo]|eh)\\s+)?\\S+(?:[\\s,:!?.–-]+)(.+)$`,
    "i",
  );
  const origMatch = trimmed.match(origRe);
  return {
    matched: true,
    command: (origMatch?.[1] ?? remainderNorm).trim(),
  };
}
