import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST as chatPost } from "@/app/api/chat/route";
import { POST as ttsPost } from "@/app/api/tts/route";
import { POST as sttPost } from "@/app/api/stt/route";
import { GET as searchGet } from "@/app/api/tools/search/route";

describe("API Route Handlers", () => {
  it("POST /api/chat returns 400 on invalid payload", async () => {
    const req = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [] }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(400);
  });

  it("POST /api/chat streams SSE response in demo mode", async () => {
    const req = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "demo",
        language: "pt-BR",
        personaId: "sarcastic",
        messages: [{ role: "user", content: "Oi!" }],
      }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain('"type":"delta"');
    expect(body).toContain('"type":"done"');
  });

  it("POST /api/tts returns 400 when text is empty", async () => {
    const req = new Request("http://localhost/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "" }),
    });
    const res = await ttsPost(req);
    expect(res.status).toBe(400);
  });

  it("POST /api/stt returns 400 when audio is missing", async () => {
    const form = new FormData();
    const req = new Request("http://localhost/api/stt", {
      method: "POST",
      body: form,
    });
    const res = await sttPost(req);
    expect(res.status).toBe(400);
  });

  it("GET /api/tools/search returns 400 without query", async () => {
    const req = new NextRequest("http://localhost/api/tools/search");
    const res = await searchGet(req);
    expect(res.status).toBe(400);
  });
});
