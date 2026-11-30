const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const ALLOWED_LOCAL_PORTS = new Set([
  "11434", // Ollama
  "8880",  // OmniVoice / Kokoro
  "8000",  // Local FastAPI / Piper
  "8080",  // Local TTS/LLM proxy
  "5000",  // Local Coqui / Piper
  "5002",  // Coqui TTS default
  "5050",  // Edge/TTS bridge
  "3001",  // Local auxiliary server
  "9000",  // Local whisper/tts server
]);
const BLOCKED_METADATA_HOSTS = new Set([
  "169.254.169.254",
  "metadata.google.internal",
  "metadata.goog",
  "100.100.100.200",
  "0.0.0.0",
  "[::]",
  "::",
]);

function isPrivateOrBlockedHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, "");
  if (BLOCKED_METADATA_HOSTS.has(rawHost.toLowerCase()) || BLOCKED_METADATA_HOSTS.has(host)) {
    return true;
  }
  // Block IPv4-mapped IPv6 (e.g. ::ffff:169.254.169.254 or ::ffff:a9fe:a9fe)
  if (host.startsWith("::ffff:")) return true;
  // Block IPv6 link-local (fe80::/10) and ULA (fc00::/7)
  if (/^fe[89ab][0-9a-f]:/i.test(host) || /^f[cd][0-9a-f]{2}:/i.test(host)) return true;
  // Block IPv4 link-local, RFC1918, CGNAT, and 0.0.0.0/8
  if (
    host.startsWith("169.254.") ||
    host.startsWith("10.") ||
    host.startsWith("0.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host)
  ) {
    return true;
  }
  return false;
}

/**
 * Validates client-supplied local service URLs (Ollama / OmniVoice / Kokoro) to prevent SSRF
 * against internal networks, loopback port probing, and cloud metadata endpoints.
 */
export function validateLocalServiceUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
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
  if (isPrivateOrBlockedHost(host)) {
    return { ok: false, error: "Blocked private or metadata host" };
  }

  const isLoopback = LOOPBACK_HOSTS.has(host);
  const allowRemote = process.env.ALLOW_REMOTE_LOCAL_ENDPOINTS === "true";

  if (!allowRemote && !isLoopback) {
    return {
      ok: false,
      error: "Local service URL must point to localhost or 127.0.0.1",
    };
  }

  if (isLoopback) {
    const port = parsed.port || (parsed.protocol === "https:" ? "443" : "80");
    if (!ALLOWED_LOCAL_PORTS.has(port)) {
      return {
        ok: false,
        error: "Loopback port is not in the local AI service allowlist",
      };
    }
  }

  return { ok: true, url: parsed.toString().replace(/\/+$/, "") };
}
