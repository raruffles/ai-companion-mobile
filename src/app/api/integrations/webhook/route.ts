import { NextResponse } from "next/server";
import { assertPublicHttpsUrl } from "@/lib/ssrf-guard";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      url?: unknown;
      provider?: unknown;
      token?: unknown;
      event?: unknown;
      payload?: unknown;
    };

    const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
    if (!rawUrl || rawUrl.length > 2048) {
      return NextResponse.json(
        { error: "Informe uma URL de Webhook/CRM HTTPS válida." },
        { status: 400 },
      );
    }

    const safeUrl = await assertPublicHttpsUrl(rawUrl);
    const provider = typeof body.provider === "string" ? body.provider.slice(0, 32) : "webhook";
    const eventName = typeof body.event === "string" ? body.event.slice(0, 64) : "aine.ping";
    const token = typeof body.token === "string" ? body.token.trim().slice(0, 512) : "";

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "AINE-Assistant-Webhook/1.0",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let upstream: Response;
    try {
      upstream = await fetch(safeUrl.toString(), {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers,
        body: JSON.stringify({
          source: "AINE",
          provider,
          event: eventName,
          timestamp: new Date().toISOString(),
          payload: body.payload ?? {},
        }),
      });
    } finally {
      clearTimeout(timer);
    }

    return NextResponse.json(
      {
        ok: upstream.ok,
        status: upstream.status,
      },
      { status: upstream.ok ? 200 : 502 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao enviar webhook.";
    const status = /URL|HTTPS|privado|bloqueado|Host/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
