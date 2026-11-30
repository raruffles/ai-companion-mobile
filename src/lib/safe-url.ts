const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const BLOCKED_METADATA_HOSTS = new Set([
  "169.254.169.254",
  "metadata.google.internal",
  "metadata.goog",
  "100.100.100.200",
]);

/**
 * Validates client-supplied local service URLs (Ollama / Kokoro) to prevent SSRF
 * against internal networks and cloud metadata endpoints.
 */
export function validateLocalServiceUrl(raw: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Service URL is empty" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid service URL format" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Only http/https URLs are allowed" };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Credentials in URL are not allowed" };
  }

  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_METADATA_HOSTS.has(host) || host.startsWith("169.254.")) {
    return { ok: false, error: "Blocked metadata host" };
  }

  const allowRemote = process.env.ALLOW_REMOTE_LOCAL_ENDPOINTS === "true";
  if (!allowRemote && !LOOPBACK_HOSTS.has(host)) {
    return {
      ok: false,
      error: "Local service URL must point to localhost or 127.0.0.1",
    };
  }

  return { ok: true, url: parsed.toString().replace(/\/+$/, "") };
}
