import dns from "node:dns/promises";
import net from "node:net";

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // Link-local / Cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "").toLowerCase();
  if (net.isIPv4(clean)) return isPrivateIpv4(clean);
  if (net.isIPv6(clean)) {
    if (clean === "::1" || clean === "::") return true;
    if (/^(fe[89ab]|fc|fd|ff)/.test(clean)) return true;
    if (clean.startsWith("::ffff:")) {
      const rest = clean.slice(7);
      if (net.isIPv4(rest)) return isPrivateIpv4(rest);
      const hexParts = rest.split(":");
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
          return isPrivateIpv4(`${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`);
        }
      }
      return true;
    }
    return false;
  }
  return true;
}

/**
 * Validates that a user-supplied URL is strictly HTTPS and does not resolve to
 * loopback, private RFC1918, link-local, cloud metadata, or reserved IPs (SSRF defense).
 */
export async function assertPublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("URL inválida.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Apenas URLs HTTPS públicas são permitidas.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Credenciais na URL não são permitidas.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    throw new Error("Host privado ou local bloqueado.");
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error("Endereço IP privado bloqueado.");
    }
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length) {
    throw new Error("Não foi possível resolver o domínio.");
  }
  for (const record of resolved) {
    if (isPrivateIp(record.address)) {
      throw new Error("O domínio resolveu para um IP privado/bloqueado.");
    }
  }

  return parsed;
}
