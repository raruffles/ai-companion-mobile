import type { DeviceActionRequest } from "@/types/companion";

/**
 * Safe allowlisted Open Bot mobile & PC launcher helper.
 * Never opens arbitrary or unsafe URL schemes.
 */
export async function runSafeDeviceAction(
  req: DeviceActionRequest,
  opts: {
    sendToPc?: (text: string) => Promise<boolean>;
    openBotWebhookUrl?: string;
  },
): Promise<{ ok: boolean; detail: string }> {
  const query = (req.query || req.text || "").trim();
  const target = (req.target || "").trim();

  if (req.action === "send_to_pc") {
    const payload = query || target;
    if (!payload) return { ok: false, detail: "Empty payload" };
    let delivered = false;
    if (opts.sendToPc) {
      delivered = await opts.sendToPc(payload);
    }
    if (opts.openBotWebhookUrl?.trim()) {
      try {
        const u = new URL(opts.openBotWebhookUrl.trim());
        if (u.protocol === "https:" || u.protocol === "http:") {
          const res = await fetch(u.toString(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ source: "kora-openbot", payload, sentAt: Date.now() }),
          });
          if (res.ok) delivered = true;
        }
      } catch {
        // ignore optional webhook failure
      }
    }
    return delivered
      ? { ok: true, detail: `Enviado ao PC: "${payload.slice(0, 60)}"` }
      : { ok: false, detail: "Conecte a sala Sync PC primeiro para enviar comandos ao PC" };
  }

  if (req.action === "clipboard") {
    if (typeof navigator !== "undefined" && navigator.clipboard && query) {
      await navigator.clipboard.writeText(query);
      return { ok: true, detail: "Copiado para a área de transferência" };
    }
    return { ok: false, detail: "Clipboard indisponível" };
  }

  if (req.action === "share") {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title: "KORA Open Bot", text: query });
      return { ok: true, detail: "Compartilhamento aberto" };
    }
    return { ok: false, detail: "Web Share não suportado neste navegador" };
  }

  let safeUrl = "";
  if (req.action === "whatsapp") {
    const phoneDigits = target.replace(/\D/g, "");
    const base = phoneDigits ? `https://wa.me/${phoneDigits}` : "https://wa.me/";
    safeUrl = query ? `${base}?text=${encodeURIComponent(query)}` : base;
  } else if (req.action === "maps") {
    safeUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query || "Brasil")}`;
  } else if (req.action === "youtube") {
    safeUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query || "lofi")}`;
  } else if (req.action === "spotify") {
    safeUrl = `https://open.spotify.com/search/${encodeURIComponent(query || "focus")}`;
  } else if (req.action === "email") {
    const emailClean = target.replace(/[^a-zA-Z0-9@._+-]/g, "");
    safeUrl = `mailto:${emailClean}?body=${encodeURIComponent(query)}`;
  } else if (req.action === "phone") {
    const phoneClean = target.replace(/[^0-9+]/g, "");
    if (!phoneClean) return { ok: false, detail: "Número não informado" };
    safeUrl = `tel:${phoneClean}`;
  }

  if (!safeUrl) {
    return { ok: false, detail: "Ação inválida" };
  }

  if (typeof window !== "undefined") {
    window.open(safeUrl, "_blank", "noopener,noreferrer");
  }
  return { ok: true, detail: safeUrl };
}
