import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as syncGet, POST as syncPost } from "@/app/api/sync/route";
import { BUILTIN_AVATARS, resolveEffectiveVoiceFx } from "@/lib/avatars";
import { applyCompanionControlCommand } from "@/lib/companion-controls";
import { decideDemoResponse } from "@/lib/demo-brain";
import { convertUnit, evaluateSafeMath } from "@/lib/math-eval";
import { validateLocalServiceUrl } from "@/lib/safe-url";
import { DEFAULT_SETTINGS, exportAgendaToIcs } from "@/lib/storage";
import { decryptSyncPayload, encryptSyncPayload } from "@/lib/sync-crypto";
import {
  applyWardrobePreset,
  classifyVrmMaterial,
  DEFAULT_WARDROBE,
} from "@/lib/wardrobe";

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

  it("ships at least 6 built-in VRM avatars with natural female voices and optional robot FX override", () => {
    expect(BUILTIN_AVATARS.length).toBeGreaterThanOrEqual(6);
    const botbunny = BUILTIN_AVATARS.find((a) => a.id === "botbunny");
    const orion = BUILTIN_AVATARS.find((a) => a.id === "orion");
    const nova = BUILTIN_AVATARS.find((a) => a.id === "nova");
    expect(resolveEffectiveVoiceFx("auto", botbunny)).toBe("none");
    expect(resolveEffectiveVoiceFx("auto", orion)).toBe("none");
    expect(resolveEffectiveVoiceFx("auto", nova)).toBe("none");
    expect(resolveEffectiveVoiceFx("robot", nova)).toBe("robot");
    // Ensure distinct neural voices across characters
    expect(nova?.defaultVoicePt).not.toBe(botbunny?.defaultVoicePt);
    expect(nova?.defaultVoicePt).not.toBe(orion?.defaultVoicePt);
  });

  it("routes voice controls (volume, mute, brightness, robot voice, gaming mode, ambient, agenda)", () => {
    const volUp = decideDemoResponse("Aumentar o som", "openbot", "pt-BR");
    expect(volUp.toolCall?.name).toBe("control_companion");
    expect(Number(volUp.toolCall?.arguments.volumeDelta)).toBeGreaterThan(0);

    const volDown = decideDemoResponse("Abaixar volume", "openbot", "pt-BR");
    expect(volDown.toolCall?.name).toBe("control_companion");
    expect(Number(volDown.toolCall?.arguments.volumeDelta)).toBeLessThan(0);

    const volExact = decideDemoResponse("Volume em 40%", "openbot", "pt-BR");
    expect(volExact.toolCall?.name).toBe("control_companion");
    expect(volExact.toolCall?.arguments.volumeSet).toBeCloseTo(0.4, 2);

    const mute = decideDemoResponse("Fica mudo", "openbot", "pt-BR");
    expect(mute.toolCall?.name).toBe("control_companion");
    expect(mute.toolCall?.arguments.muted).toBe(true);

    const dim = decideDemoResponse("Diminuir brilho da tela", "openbot", "pt-BR");
    expect(dim.toolCall?.name).toBe("control_companion");
    expect(Number(dim.toolCall?.arguments.brightnessDelta)).toBeLessThan(0);

    const robotFx = decideDemoResponse("Coloca voz de robô", "openbot", "pt-BR");
    expect(robotFx.toolCall?.name).toBe("control_companion");
    expect(robotFx.toolCall?.arguments.voiceFx).toBe("robot");

    const gamer = decideDemoResponse("Ativar modo gamer", "openbot", "pt-BR");
    expect(gamer.toolCall?.name).toBe("control_companion");
    expect(gamer.toolCall?.arguments.gamingMode).toBe(true);

    const rain = decideDemoResponse("Tocar som de chuva", "openbot", "pt-BR");
    expect(rain.toolCall?.name).toBe("control_companion");
    expect(rain.toolCall?.arguments.ambientSound).toBe("rain");

    const schedule = decideDemoResponse("Agendar dentista amanhã às 14:30", "openbot", "pt-BR");
    expect(schedule.toolCall?.name).toBe("manage_agenda");
    expect(schedule.toolCall?.arguments.action).toBe("add");
    expect(schedule.toolCall?.arguments.title).toBe("dentista");
    expect(schedule.toolCall?.arguments.time).toBe("14:30");

    const listAgenda = decideDemoResponse("Qual minha agenda hoje?", "openbot", "pt-BR");
    expect(listAgenda.toolCall?.name).toBe("manage_agenda");
    expect(listAgenda.toolCall?.arguments.action).toBe("list");
  });

  it("applies companion control commands immutably with safe clamping", () => {
    const base = { ...DEFAULT_SETTINGS, masterVolume: 0.9, screenBrightness: 1 };
    const up = applyCompanionControlCommand(base, { volumeDelta: 0.5 }, BUILTIN_AVATARS);
    expect(up.nextSettings.masterVolume).toBe(1);
    expect(base.masterVolume).toBe(0.9);

    const muted = applyCompanionControlCommand(base, { volumeSet: 0 }, BUILTIN_AVATARS);
    expect(muted.nextSettings.muted).toBe(true);

    const dimmed = applyCompanionControlCommand(base, { brightnessSet: 0.1 }, BUILTIN_AVATARS);
    expect(dimmed.nextSettings.screenBrightness).toBe(0.35);

    const gamer = applyCompanionControlCommand(base, { gamingMode: true }, BUILTIN_AVATARS);
    expect(gamer.nextSettings.gamingMode).toBe(true);
    expect(gamer.nextSettings.personaId).toBe("gamer");
    expect(gamer.nextSettings.appearance.studioTheme).toBe("emerald");

    // Full Apply & Sync payload from /pc must preserve explicit theme/rim/voice/name without clobbering
    const fullSync = applyCompanionControlCommand(
      base,
      {
        companionName: "Luna",
        avatarId: base.avatarId,
        personaId: base.personaId,
        studioTheme: "cyber",
        rimColor: "#F43F5E",
        ttsVoice: "en-US-AvaMultilingualNeural",
        ttsProvider: "gemini",
        geminiVoice: "Leda",
        gamingMode: false,
      },
      BUILTIN_AVATARS,
    );
    expect(fullSync.avatarChanged).toBeUndefined();
    expect(fullSync.nextSettings.companionName).toBe("Luna");
    expect(fullSync.nextSettings.appearance.studioTheme).toBe("cyber");
    expect(fullSync.nextSettings.appearance.rimColor).toBe("#F43F5E");
    expect(fullSync.nextSettings.ttsVoice).toBe("en-US-AvaMultilingualNeural");
    expect(fullSync.nextSettings.ttsProvider).toBe("gemini");
    expect(fullSync.nextSettings.geminiVoice).toBe("Leda");
  });

  it("exports agenda events to valid escaped iCalendar (.ics) format and rejects SSRF URLs", () => {
    const ics = exportAgendaToIcs([
      {
        id: "ev-1\r\nINJECTED:1",
        title: "Reunião KORA, time; final",
        date: "2026-11-30",
        time: "18:00",
        createdAt: 1,
        updatedAt: 1,
        reminded: false,
      },
    ]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("UID:ev-1INJECTED1@kora.local");
    expect(ics).not.toContain("\r\nINJECTED:1");
    expect(ics).toContain("SUMMARY:Reunião KORA\\, time\\; final");
    expect(ics).toContain("DTSTART:20261130T180000");
    expect(ics).toContain("END:VCALENDAR");

    expect(validateLocalServiceUrl("http://127.0.0.1:11434/v1").ok).toBe(true);
    expect(validateLocalServiceUrl("http://localhost:8880/v1/audio/speech").ok).toBe(true);
    expect(validateLocalServiceUrl("http://127.0.0.1:22/").ok).toBe(false);
    expect(validateLocalServiceUrl("http://[::ffff:169.254.169.254]/latest/meta-data/").ok).toBe(false);
    expect(validateLocalServiceUrl("http://169.254.169.254/latest/meta-data/").ok).toBe(false);
    expect(validateLocalServiceUrl("http://evil.internal.corp/api").ok).toBe(false);

    // Guard against malformed remote hiddenMeshes
    const badPatch = applyCompanionControlCommand(
      DEFAULT_SETTINGS,
      {
        wardrobePatch: {
          hiddenMeshes: "not-an-array" as unknown as string[],
        },
      },
      BUILTIN_AVATARS,
    );
    expect(Array.isArray(badPatch.nextSettings.wardrobe.hiddenMeshes)).toBe(true);

    const nanResult = applyCompanionControlCommand(
      DEFAULT_SETTINGS,
      { volumeSet: Number.NaN, brightnessSet: Number.POSITIVE_INFINITY },
      BUILTIN_AVATARS,
    );
    expect(nanResult.nextSettings.masterVolume).toBe(DEFAULT_SETTINGS.masterVolume);
    expect(nanResult.nextSettings.screenBrightness).toBe(DEFAULT_SETTINGS.screenBrightness);
  });

  it("classifies VRM wardrobe materials protecting skin/face/eyes and applies Dress-Up outfits & modest basewear", () => {
    // Strictly protect skin, face, eyes across all bundled VRMs
    expect(classifyVrmMaterial("Face_00_SKIN")).toBe("protected");
    expect(classifyVrmMaterial("Body_00_SKIN")).toBe("protected");
    expect(classifyVrmMaterial("EyeIris_00_EYE")).toBe("protected");
    expect(classifyVrmMaterial("body_bake")).toBe("protected");
    expect(classifyVrmMaterial("robo_face")).toBe("protected");

    // Correctly map clothing & hair slots
    expect(classifyVrmMaterial("Tops_01_CLOTH")).toBe("top");
    expect(classifyVrmMaterial("M00_008_01_Bottoms_01_CLOTH")).toBe("bottom");
    expect(classifyVrmMaterial("Shoes_01_CLOTH")).toBe("shoes");
    expect(classifyVrmMaterial("Hair_00_HAIR")).toBe("hair");
    expect(classifyVrmMaterial("huku_bake")).toBe("top");
    expect(classifyVrmMaterial("backpack_metal")).toBe("accessory");

    // Dress-Up presets apply immutably (Plaid Academy & Modest Basewear)
    const plaidOutfit = applyWardrobePreset(DEFAULT_WARDROBE, "colegial-xadrez");
    expect(plaidOutfit.preset).toBe("colegial-xadrez");
    expect(plaidOutfit.bottomStyle).toBe("pleated-skirt");
    expect(plaidOutfit.socksStyle).toBe("knee");
    expect(plaidOutfit.pattern).toBe("plaid");
    expect(DEFAULT_WARDROBE.bottomStyle).toBe("original");

    const basewearOutfit = applyWardrobePreset(DEFAULT_WARDROBE, "intimo-casa");
    expect(basewearOutfit.topStyle).toBe("underwear");
    expect(basewearOutfit.bottomStyle).toBe("underwear");
    expect(basewearOutfit.underwearColor).toBeTruthy();

    // Demo voice commands for sleep Zzz, wake, walk, outfit, headset, orb, camera tracking
    expect(decideDemoResponse("Vai dormir um pouco", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("sleep");
    expect(decideDemoResponse("Acorda!", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("wake");
    expect(decideDemoResponse("Anda aí na cápsula", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("roam");
    expect(decideDemoResponse("Coloca roupa colegial xadrez", "openbot", "pt-BR").toolCall?.arguments.wardrobePreset).toBe("colegial-xadrez");
    expect(decideDemoResponse("Colocar fone de gato", "openbot", "pt-BR").toolCall?.arguments.catHeadset).toBe(true);
    expect(decideDemoResponse("Ativar modo orbe", "openbot", "pt-BR").toolCall?.arguments.orbMode).toBe(true);
    expect(decideDemoResponse("Ativar rastreamento de rosto", "openbot", "pt-BR").toolCall?.arguments.trackingMode).toBe("camera");

    // Control reducer handles wardrobePreset, trackingMode, and idleAction immutably
    const applied = applyCompanionControlCommand(
      DEFAULT_SETTINGS,
      { wardrobePreset: "cyber-neon", trackingMode: "camera", idleAction: "sleep" },
      BUILTIN_AVATARS,
    );
    expect(applied.nextSettings.wardrobe.preset).toBe("cyber-neon");
    expect(applied.nextSettings.wardrobe.catHeadset).toBe(true);
    expect(applied.nextSettings.idleLife.trackingMode).toBe("camera");
    expect(applied.idleAction).toBe("sleep");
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
