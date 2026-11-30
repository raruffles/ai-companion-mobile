import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { GET as syncGet, POST as syncPost } from "@/app/api/sync/route";
import { BUILTIN_AVATARS, resolveEffectiveVoiceFx } from "@/lib/avatars";
import { applyCompanionControlCommand } from "@/lib/companion-controls";
import { decideDemoResponse } from "@/lib/demo-brain";
import { parseIcsEvents } from "@/lib/ics-parser";
import { convertUnit, evaluateSafeMath } from "@/lib/math-eval";
import { validateLocalServiceUrl } from "@/lib/safe-url";
import { assertPublicHttpsUrl } from "@/lib/ssrf-guard";
import { DEFAULT_SETTINGS, exportAgendaToIcs } from "@/lib/storage";
import { decryptSyncPayload, encryptSyncPayload } from "@/lib/sync-crypto";
import {
  applyOutfitStyle,
  applyWardrobePreset,
  classifyVrmMaterial,
  DEFAULT_WARDROBE,
  setWardrobePiece,
} from "@/lib/wardrobe";
import { extractWakeWordCommand } from "@/lib/wake-word";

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

  it("ships Hikari as default + 3 new CC0 anime heroines + ORBX orb character (robot removed)", () => {
    expect(BUILTIN_AVATARS.length).toBeGreaterThanOrEqual(9);
    expect(BUILTIN_AVATARS[0].id).toBe("hikari");
    expect(DEFAULT_SETTINGS.avatarId).toBe("hikari");
    expect(DEFAULT_SETTINGS.companionName).toBe("AINE");
    expect(BUILTIN_AVATARS.find((a) => a.id === "botbunny")).toBeUndefined();

    const hikari = BUILTIN_AVATARS.find((a) => a.id === "hikari");
    const vivi = BUILTIN_AVATARS.find((a) => a.id === "vivi-doll");
    const vita = BUILTIN_AVATARS.find((a) => a.id === "vita");
    const victoria = BUILTIN_AVATARS.find((a) => a.id === "victoria");
    const shino = BUILTIN_AVATARS.find((a) => a.id === "shino");
    const orbx = BUILTIN_AVATARS.find((a) => a.id === "orbx");
    const orion = BUILTIN_AVATARS.find((a) => a.id === "orion");

    expect(vivi).toBeDefined();
    expect(vivi?.url).toBe("procedural://fashion-doll");
    expect(vivi?.isFashionDoll).toBe(true);
    expect(vivi?.sizeLabel).toBe("0 MB");
    expect(vita).toBeDefined();
    expect(victoria).toBeDefined();
    expect(shino).toBeDefined();
    expect(orbx?.url).toBe("procedural://orb");
    expect(orbx?.isOrb).toBe(true);
    expect(resolveEffectiveVoiceFx("auto", hikari)).toBe("none");
    expect(resolveEffectiveVoiceFx("auto", orion)).toBe("none");
    expect(resolveEffectiveVoiceFx("robot", hikari)).toBe("robot");
    expect(hikari?.defaultVoicePt).not.toBe(orion?.defaultVoicePt);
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

    const ecoOn = decideDemoResponse("Ativar modo economia de bateria", "openbot", "pt-BR");
    expect(ecoOn.toolCall?.name).toBe("control_companion");
    expect(ecoOn.toolCall?.arguments.batterySaverMode).toBe(true);

    const ecoLow = decideDemoResponse("Modo baixo consumo", "openbot", "pt-BR");
    expect(ecoLow.toolCall?.name).toBe("control_companion");
    expect(ecoLow.toolCall?.arguments.batterySaverMode).toBe(true);

    const ecoOff = decideDemoResponse("Desativar economia de bateria", "openbot", "pt-BR");
    expect(ecoOff.toolCall?.name).toBe("control_companion");
    expect(ecoOff.toolCall?.arguments.batterySaverMode).toBe(false);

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

    const eco = applyCompanionControlCommand(base, { batterySaverMode: true }, BUILTIN_AVATARS);
    expect(eco.nextSettings.batterySaverMode).toBe(true);
    expect(eco.nextSettings.idleLife.trackingMode).toBe("off");
    expect(eco.nextSettings.appearance.studioTheme).toBe("void");
    expect(base.batterySaverMode).toBe(false);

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

  it("classifies VRM wardrobe materials protecting skin/face/eyes, applies hairstyles & 3D furniture actions, and parses .ICS", async () => {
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

    // Color themes apply immutably without mutating defaults
    const sakura = applyWardrobePreset(DEFAULT_WARDROBE, "sakura-dream");
    expect(sakura.preset).toBe("sakura-dream");
    expect(sakura.hairBow).toBe(true);
    expect(DEFAULT_WARDROBE.hairBow).toBe(false);

    // Demo voice commands for Chair sit, Gaming PC, Sign, Glass Tap, Pout, quick nap, 3D bed sleep, wake, walk, outfits, wake-word
    expect(decideDemoResponse("Sentar na cadeira", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("sit");
    expect(decideDemoResponse("Puxar PC gamer", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("gaming_pc");
    expect(decideDemoResponse("Segura plaquinha fale comigo", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("sign");
    expect(decideDemoResponse("Dá um toquinho na tela", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("tap_glass");
    expect(decideDemoResponse("Ficar brava", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("pout");
    expect(decideDemoResponse("Modo ocioso", "openbot", "pt-BR").toolCall?.arguments.idlePersonality).toBe("chill");
    expect(decideDemoResponse("Pedir para conversar", "openbot", "pt-BR").toolCall?.arguments.idlePersonality).toBe("proactive");
    expect(decideDemoResponse("Ativar comando de ativação", "openbot", "pt-BR").toolCall?.arguments.wakeWordEnabled).toBe(true);
    expect(decideDemoResponse("Vestido sakura", "openbot", "pt-BR").toolCall?.arguments.outfitStyle).toBe("sakura-dress");
    expect(decideDemoResponse("Roupa jeans", "openbot", "pt-BR").toolCall?.arguments.outfitStyle).toBe("denim-casual");
    expect(decideDemoResponse("Tirar um cochilo", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("nap");

    // Boutique outfit swap must preserve hairStyle & glasses cleanly without cross-slot mutation
    const customHairWardrobe = { ...DEFAULT_WARDROBE, hairStyle: "ponytail" as const, glasses: true };
    const sakuraDress = applyOutfitStyle(customHairWardrobe, "sakura-dress");
    expect(sakuraDress.outfitStyle).toBe("sakura-dress");
    expect(sakuraDress.fabricPattern).toBe("floral");
    expect(sakuraDress.hairStyle).toBe("ponytail");
    expect(sakuraDress.glasses).toBe(true);

    // Phase 15 Layered Dress-Up: piece-by-piece independence + zero cross-slot mutation + PC-only isolation
    const jeansAndTee = setWardrobePiece(
      setWardrobePiece(DEFAULT_WARDROBE, { bottomPiece: "jeans" }),
      { topPiece: "tshirt" },
    );
    expect(jeansAndTee.topPiece).toBe("tshirt");
    expect(jeansAndTee.bottomPiece).toBe("jeans");
    expect(jeansAndTee.dressPiece).toBe("none");

    // Removing Top MUST keep Bottom completely unchanged!
    const noTopKeepsJeans = setWardrobePiece(jeansAndTee, { topPiece: "none" });
    expect(noTopKeepsJeans.topPiece).toBe("none");
    expect(noTopKeepsJeans.bottomPiece).toBe("jeans");

    // Picking a Dress cleanly clears separate Top & Bottom (zero overlap!)
    const schoolDress = setWardrobePiece(jeansAndTee, { dressPiece: "school-plaid" });
    expect(schoolDress.dressPiece).toBe("school-plaid");
    expect(schoolDress.topPiece).toBe("none");
    expect(schoolDress.bottomPiece).toBe("none");

    // Clicking "Sem Camiseta (Base)" while wearing a Dress clears the dress cleanly to base layer
    const dressToBase = setWardrobePiece(schoolDress, { topPiece: "none" });
    expect(dressToBase.dressPiece).toBe("none");
    expect(dressToBase.topPiece).toBe("none");

    // PC-only bare-structure preview mode MUST NOT exist in synced CompanionSettings or DEFAULT_WARDROBE!
    expect("pcLayerPreviewMode" in DEFAULT_SETTINGS).toBe(false);
    expect("pcLayerPreviewMode" in DEFAULT_WARDROBE).toBe(false);

    // Phase 15 Voice commands for Vivi Doll 3D & independent garment pieces
    expect(decideDemoResponse("Trocar para Vivi Doll", "openbot", "pt-BR").toolCall?.arguments.avatarId).toBe("vivi-doll");
    expect(decideDemoResponse("Colocar camiseta", "openbot", "pt-BR").toolCall?.arguments.topPiece).toBe("tshirt");
    expect(decideDemoResponse("Tirar camiseta", "openbot", "pt-BR").toolCall?.arguments.topPiece).toBe("none");
    expect(decideDemoResponse("Colocar calça jeans", "openbot", "pt-BR").toolCall?.arguments.bottomPiece).toBe("jeans");
    expect(decideDemoResponse("Colocar vestido xadrez", "openbot", "pt-BR").toolCall?.arguments.dressPiece).toBe("school-plaid");
    expect(decideDemoResponse("Colocar meia 3/4", "openbot", "pt-BR").toolCall?.arguments.socksPiece).toBe("knee-high");
    expect(decideDemoResponse("Colocar bolsa", "openbot", "pt-BR").toolCall?.arguments.handbag).toBe(true);

    // Wake-word parser matches assistant name & ignores unrelated ambient speech
    expect(extractWakeWordCommand("Ei AINE, que horas são?", "AINE")).toEqual({
      matched: true,
      command: "que horas são?",
    });
    expect(extractWakeWordCommand("Oi AINE", "AINE")).toEqual({
      matched: true,
      command: "",
    });
    expect(extractWakeWordCommand("Ei SCRW aumenta o som", "SCRW")).toEqual({
      matched: true,
      command: "aumenta o som",
    });
    expect(extractWakeWordCommand("Conversa aleatória na TV", "AINE")).toEqual({
      matched: false,
      command: "",
    });
    expect(decideDemoResponse("Puxar cama e dormir", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("sleep");
    expect(decideDemoResponse("Acorda!", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("wake");
    expect(decideDemoResponse("Anda aí", "openbot", "pt-BR").toolCall?.arguments.idleAction).toBe("roam");
    expect(decideDemoResponse("Colocar rabo de cavalo", "openbot", "pt-BR").toolCall?.arguments.hairStyle).toBe("ponytail");
    expect(decideDemoResponse("Colocar fone de gato", "openbot", "pt-BR").toolCall?.arguments.catHeadset).toBe(true);
    expect(decideDemoResponse("Ativar modo orbe", "openbot", "pt-BR").toolCall?.arguments.avatarId).toBe("orbx");
    expect(decideDemoResponse("Ativar rastreamento de rosto", "openbot", "pt-BR").toolCall?.arguments.trackingMode).toBe("camera");

    // Control reducer handles wardrobePreset, hairStyle, trackingMode, and idleAction immutably
    const applied = applyCompanionControlCommand(
      DEFAULT_SETTINGS,
      { wardrobePreset: "emerald-pulse", wardrobePatch: { hairStyle: "twintails" }, trackingMode: "camera", idleAction: "sit" },
      BUILTIN_AVATARS,
    );
    expect(applied.nextSettings.wardrobe.catHeadset).toBe(true);
    expect(applied.nextSettings.wardrobe.hairStyle).toBe("twintails");
    expect(applied.nextSettings.idleLife.trackingMode).toBe("camera");
    expect(applied.idleAction).toBe("sit");

    // RFC 5545 .ics parser + SSRF guard
    const parsedIcs = parseIcsEvents(
      "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:abc@cal\r\nDTSTART:20261201T143000Z\r\nSUMMARY:Reuni\\,ão AINE\r\nEND:VEVENT\r\nEND:VCALENDAR",
    );
    expect(parsedIcs).toHaveLength(1);
    expect(parsedIcs[0]).toMatchObject({ title: "Reuni,ão AINE", date: "2026-12-01", time: "14:30" });
    await expect(assertPublicHttpsUrl("http://example.com/a.ics")).rejects.toThrow();
    await expect(assertPublicHttpsUrl("https://127.0.0.1/secret.ics")).rejects.toThrow();
    await expect(assertPublicHttpsUrl("https://169.254.169.254/latest")).rejects.toThrow();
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
