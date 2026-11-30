import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as syncGet, POST as syncPost } from "@/app/api/sync/route";
import { BUILTIN_AVATARS } from "@/lib/avatars";
import { decideDemoResponse } from "@/lib/demo-brain";
import { convertUnit, evaluateSafeMath } from "@/lib/math-eval";
import { decryptSyncPayload, encryptSyncPayload } from "@/lib/sync-crypto";

describe("Safe Math & Unit Conversions", () => {
  it("evaluates arithmetic expressions with precedence and parentheses", () => {
    expect(evaluateSafeMath("(25 * 4) + 10 / 2")).toBe(105);
    expect(evaluateSafeMath("2 ^ 8")).toBe(256);
    expect(evaluateSafeMath("-15 + 30")).toBe(15);
  });

  it("rejects unsafe or invalid expressions", () => {
    expect(() => evaluateSafeMath("process.exit(1)")).toThrow();
    expect(() => evaluateSafeMath("10 / 0")).toThrow();
  });

  it("converts temperature, distance, and mass units", () => {
    expect(convertUnit(0, "c", "f")).toEqual({ ok: true, result: 32, unit: "°F" });
    expect(convertUnit(10, "km", "m")).toEqual({ ok: true, result: 10000, unit: "m" });
    expect(convertUnit(1, "kg", "g")).toEqual({ ok: true, result: 1000, unit: "g" });
  });
});

describe("Open Bot Demo Commands & Voice Controls", () => {
  it("routes full-body, medium, and settings commands to control_companion", () => {
    const fullBody = decideDemoResponse("Coloca em modo full body", "openbot", "pt-BR");
    expect(fullBody.toolCall?.name).toBe("control_companion");
    expect(fullBody.toolCall?.arguments.cameraFraming).toBe("full-body");

    const medium = decideDemoResponse("Muda para plano médio", "openbot", "pt-BR");
    expect(medium.toolCall?.name).toBe("control_companion");
    expect(medium.toolCall?.arguments.cameraFraming).toBe("medium");

    const settings = decideDemoResponse("Abrir configurações", "openbot", "pt-BR");
    expect(settings.toolCall?.name).toBe("control_companion");
    expect(settings.toolCall?.arguments.openPanel).toBe("settings");

    const sync = decideDemoResponse("Sincronizar com o PC", "openbot", "pt-BR");
    expect(sync.toolCall?.name).toBe("control_companion");
    expect(sync.toolCall?.arguments.openPanel).toBe("sync");
  });

  it("routes daily tasks, briefing, and math commands", () => {
    const task = decideDemoResponse("Criar tarefa revisar deploy às 18:00", "openbot", "pt-BR");
    expect(task.toolCall?.name).toBe("manage_tasks");
    expect(task.toolCall?.arguments.action).toBe("add");
    expect(task.toolCall?.arguments.dueTime).toBe("18:00");

    const briefing = decideDemoResponse("Resumo do meu dia", "openbot", "pt-BR");
    expect(briefing.toolCall?.name).toBe("daily_briefing");

    const calc = decideDemoResponse("Calcula 24 * 7", "openbot", "pt-BR");
    expect(calc.toolCall?.name).toBe("calculate_and_convert");
    expect(calc.toolCall?.arguments.mode).toBe("math");
  });

  it("ships at least 6 built-in VRM avatars", () => {
    expect(BUILTIN_AVATARS.length).toBeGreaterThanOrEqual(6);
  });
});

describe("PC <-> Mobile E2EE Sync API & Crypto", () => {
  it("encrypts and decrypts payloads with AES-256-GCM", async () => {
    const room = "KORA-TEST-2026";
    const secret = { messages: [{ id: "m1", content: "Oi do celular" }] };
    const env = await encryptSyncPayload(room, secret);
    expect(env.ciphertext).not.toContain("Oi do celular");

    const decoded = await decryptSyncPayload<typeof secret>(room, env);
    expect(decoded).toEqual(secret);
  });

  it("pushes encrypted snapshot from Mobile and pulls it from PC", async () => {
    const room = "KORA-UNIT-9988";
    const snapshot = { messages: [{ id: "m99", role: "user", content: "Sync OK" }], updatedAt: 123 };
    const envelope = await encryptSyncPayload(room, snapshot);

    const postReq = new Request("http://localhost/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room,
        device: { deviceId: "dev-mobile-1", label: "Celular", deviceType: "mobile" },
        envelope,
      }),
    });
    const postRes = await syncPost(postReq);
    expect(postRes.status).toBe(200);
    const postData = (await postRes.json()) as { ok: boolean; version: number };
    expect(postData.ok).toBe(true);
    expect(postData.version).toBeGreaterThanOrEqual(1);

    const getReq = new NextRequest(
      `http://localhost/api/sync?room=${room}&since=0&deviceId=dev-pc-1&label=PC&deviceType=pc`,
    );
    const getRes = await syncGet(getReq);
    expect(getRes.status).toBe(200);
    const getData = (await getRes.json()) as {
      envelope: { iv: string; ciphertext: string } | null;
      devices: Array<{ deviceId: string }>;
    };
    expect(getData.envelope).not.toBeNull();
    expect(getData.devices.length).toBe(2);

    const decrypted = await decryptSyncPayload<typeof snapshot>(room, getData.envelope!);
    expect(decrypted.messages[0].content).toBe("Sync OK");
  });

  it("rejects invalid sync room codes", async () => {
    const badReq = new NextRequest("http://localhost/api/sync?room=x");
    const res = await syncGet(badReq);
    expect(res.status).toBe(400);
  });
});
