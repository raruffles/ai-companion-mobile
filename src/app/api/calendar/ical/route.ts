import { NextResponse } from "next/server";
import { parseIcsEvents } from "@/lib/ics-parser";
import { assertPublicHttpsUrl } from "@/lib/ssrf-guard";

export const runtime = "nodejs";
const MAX_ICS_BYTES = 1024 * 1024; // 1 MB safety limit

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { url?: unknown };
    const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
    if (!rawUrl || rawUrl.length > 2048) {
      return NextResponse.json({ error: "Informe uma URL iCal (.ics) HTTPS válida." }, { status: 400 });
    }

    const safeUrl = await assertPublicHttpsUrl(rawUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let upstream: Response;
    try {
      upstream = await fetch(safeUrl.toString(), {
        method: "GET",
        redirect: "error",
        signal: controller.signal,
        headers: {
          Accept: "text/calendar, text/plain;q=0.9",
          "User-Agent": "AINE-CalendarSync/1.0",
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Calendário retornou HTTP ${upstream.status}` },
        { status: 502 },
      );
    }

    const contentLength = Number(upstream.headers.get("content-length") || "0");
    if (contentLength > MAX_ICS_BYTES) {
      return NextResponse.json({ error: "Arquivo iCal excede 1 MB." }, { status: 413 });
    }

    const text = await upstream.text();
    if (text.length > MAX_ICS_BYTES) {
      return NextResponse.json({ error: "Arquivo iCal excede 1 MB." }, { status: 413 });
    }

    const events = parseIcsEvents(text, 100);
    return NextResponse.json({
      ok: true,
      count: events.length,
      events,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Falha ao sincronizar calendário.";
    const status = /URL|HTTPS|privado|bloqueado|Host/i.test(message) ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
