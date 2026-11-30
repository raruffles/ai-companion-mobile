import { getCache } from "@vercel/functions";
import { NextRequest } from "next/server";
import { z } from "zod";

const ROOM_REGEX = /^[A-Z0-9-]{6,32}$/;
const ROOM_TTL_SECONDS = 60 * 60 * 24; // 24 hours
const MAX_PAYLOAD_BYTES = 256 * 1024; // 256 KB
const MAX_COMMANDS_STORED = 24;
const DEVICE_PRUNE_MS = 1000 * 60 * 30; // 30 minutes
const HEARTBEAT_WRITE_INTERVAL_MS = 20_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 150;

const EncryptedEnvelopeSchema = z.object({
  iv: z.string().min(8).max(64),
  ciphertext: z.string().min(8).max(240_000),
});

const DeviceSchema = z.object({
  deviceId: z.string().min(4).max(64),
  label: z.string().min(1).max(40),
  deviceType: z.enum(["mobile", "pc"]),
});

const SyncPostSchema = z.object({
  room: z
    .string()
    .transform((s) => s.trim().toUpperCase())
    .refine((s) => ROOM_REGEX.test(s), "Invalid room code"),
  device: DeviceSchema,
  envelope: EncryptedEnvelopeSchema.optional(),
  commandEnvelope: EncryptedEnvelopeSchema.optional(),
  commandId: z.string().max(64).optional(),
});

interface StoredCommandEntry {
  id: string;
  fromDeviceId: string;
  envelope: { iv: string; ciphertext: string };
  createdAt: number;
}

interface StoredSyncRoom {
  room: string;
  version: number;
  updatedAt: number;
  lastSenderDeviceId: string;
  envelope: { iv: string; ciphertext: string } | null;
  devices: Record<
    string,
    { deviceId: string; label: string; deviceType: "mobile" | "pc"; lastSeenAt: number }
  >;
  commands: StoredCommandEntry[];
}

declare global {
  var __koraSyncRooms: Map<string, StoredSyncRoom> | undefined;
  var __koraSyncLocks: Map<string, Promise<unknown>> | undefined;
  var __koraSyncRate: Map<string, { count: number; resetAt: number }> | undefined;
}

function getLocalStore(): Map<string, StoredSyncRoom> {
  if (!globalThis.__koraSyncRooms) {
    globalThis.__koraSyncRooms = new Map<string, StoredSyncRoom>();
  }
  return globalThis.__koraSyncRooms;
}

function withRoomLock<T>(room: string, fn: () => Promise<T>): Promise<T> {
  if (!globalThis.__koraSyncLocks) {
    globalThis.__koraSyncLocks = new Map<string, Promise<unknown>>();
  }
  const locks = globalThis.__koraSyncLocks;
  const prev = locks.get(room) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  const cleanup = next.finally(() => {
    if (locks.get(room) === cleanup) {
      locks.delete(room);
    }
  });
  locks.set(room, cleanup);
  return next;
}

function checkRateLimit(req: Request): boolean {
  if (!globalThis.__koraSyncRate) {
    globalThis.__koraSyncRate = new Map<string, { count: number; resetAt: number }>();
  }
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.headers.get("x-real-ip") || "local";
  const now = Date.now();
  const bucket = globalThis.__koraSyncRate.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    if (globalThis.__koraSyncRate.size > 1000) globalThis.__koraSyncRate.clear();
    globalThis.__koraSyncRate.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= RATE_LIMIT_MAX_REQUESTS;
}

function cacheKey(room: string): string {
  return `room:${room}`;
}

async function readRoom(room: string): Promise<StoredSyncRoom | null> {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (upstashUrl && upstashToken) {
    try {
      const res = await fetch(
        `${upstashUrl.replace(/\/$/, "")}/get/${encodeURIComponent(cacheKey(room))}`,
        {
          headers: { Authorization: `Bearer ${upstashToken}` },
          cache: "no-store",
        },
      );
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (json.result) {
          return JSON.parse(json.result) as StoredSyncRoom;
        }
      }
    } catch {
      // Fall through to Vercel Runtime Cache / local memory
    }
  }

  if (process.env.VERCEL === "1") {
    try {
      const cache = getCache({ namespace: "kora-sync" });
      const cached = (await cache.get(cacheKey(room))) as StoredSyncRoom | null;
      if (cached) return cached;
    } catch {
      // Fall through to local memory
    }
  }

  return getLocalStore().get(room) ?? null;
}

async function writeRoom(room: string, data: StoredSyncRoom): Promise<void> {
  getLocalStore().set(room, data);

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (upstashUrl && upstashToken) {
    try {
      await fetch(
        `${upstashUrl.replace(/\/$/, "")}/set/${encodeURIComponent(cacheKey(room))}?EX=${ROOM_TTL_SECONDS}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${upstashToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(data),
        },
      );
    } catch {
      // ignore optional external store error
    }
  }

  if (process.env.VERCEL === "1") {
    try {
      const cache = getCache({ namespace: "kora-sync" });
      await cache.set(cacheKey(room), data, {
        ttl: ROOM_TTL_SECONDS,
        tags: [`sync:${room}`],
        name: "kora-sync-room",
      });
    } catch {
      // fallback already stored in local map
    }
  }
}

function pruneDevices(room: StoredSyncRoom, now: number): void {
  for (const [id, dev] of Object.entries(room.devices)) {
    if (now - dev.lastSeenAt > DEVICE_PRUNE_MS) {
      delete room.devices[id];
    }
  }
}

export async function GET(req: NextRequest): Promise<Response> {
  if (!checkRateLimit(req)) {
    return Response.json({ error: "Too many sync requests" }, { status: 429 });
  }
  const rawRoom = (req.nextUrl.searchParams.get("room") ?? "").trim().toUpperCase();
  if (!ROOM_REGEX.test(rawRoom)) {
    return Response.json({ error: "Invalid room code" }, { status: 400 });
  }

  const sinceVersion = Number(req.nextUrl.searchParams.get("since") ?? "0") || 0;
  const deviceId = (req.nextUrl.searchParams.get("deviceId") ?? "").trim();
  const deviceLabel = (req.nextUrl.searchParams.get("label") ?? "").trim().slice(0, 40);
  const deviceType = req.nextUrl.searchParams.get("deviceType") === "pc" ? "pc" : "mobile";

  const now = Date.now();
  const state = await withRoomLock(rawRoom, async () => {
    const existing = await readRoom(rawRoom);
    if (!existing) return null;

    const prevDevice = deviceId ? existing.devices[deviceId] : undefined;
    const needsPresenceWrite =
      Boolean(deviceId && deviceLabel) &&
      (!prevDevice ||
        prevDevice.label !== deviceLabel ||
        now - prevDevice.lastSeenAt > HEARTBEAT_WRITE_INTERVAL_MS);

    if (needsPresenceWrite) {
      const updated: StoredSyncRoom = {
        ...existing,
        devices: {
          ...existing.devices,
          [deviceId]: {
            deviceId,
            label: deviceLabel,
            deviceType,
            lastSeenAt: now,
          },
        },
      };
      pruneDevices(updated, now);
      await writeRoom(rawRoom, updated);
      return updated;
    }

    const cloned: StoredSyncRoom = {
      ...existing,
      devices: { ...existing.devices },
    };
    pruneDevices(cloned, now);
    return cloned;
  });

  if (!state) {
    return Response.json(
      {
        room: rawRoom,
        version: 0,
        updatedAt: 0,
        lastSenderDeviceId: "",
        envelope: null,
        devices: [],
        commands: [],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const changed = state.version > sinceVersion;
  return Response.json(
    {
      room: rawRoom,
      version: state.version,
      updatedAt: state.updatedAt,
      lastSenderDeviceId: state.lastSenderDeviceId,
      envelope: changed ? state.envelope : null,
      devices: Object.values(state.devices),
      commands: state.commands.filter((c) => c.fromDeviceId !== deviceId),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request): Promise<Response> {
  if (!checkRateLimit(req)) {
    return Response.json({ error: "Too many sync requests" }, { status: 429 });
  }
  try {
    const rawText = await req.text();
    if (rawText.length > MAX_PAYLOAD_BYTES) {
      return Response.json({ error: "Sync payload too large" }, { status: 413 });
    }

    const parsed = SyncPostSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid sync payload", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { room, device, envelope, commandEnvelope, commandId } = parsed.data;
    const now = Date.now();
    const nextRoom = await withRoomLock(room, async () => {
      const prev = await readRoom(room);

      const nextCommands = [...(prev?.commands ?? [])];
      if (commandEnvelope && commandId) {
        if (!nextCommands.some((c) => c.id === commandId)) {
          nextCommands.push({
            id: commandId,
            fromDeviceId: device.deviceId,
            envelope: commandEnvelope,
            createdAt: now,
          });
        }
      }
      const trimmedCommands = nextCommands.slice(-MAX_COMMANDS_STORED);

      const nextVersion = (prev?.version ?? 0) + (envelope ? 1 : 0);
      const updated: StoredSyncRoom = {
        room,
        version: nextVersion,
        updatedAt: now,
        lastSenderDeviceId: envelope ? device.deviceId : (prev?.lastSenderDeviceId ?? ""),
        envelope: envelope ?? prev?.envelope ?? null,
        devices: {
          ...(prev?.devices ?? {}),
          [device.deviceId]: {
            deviceId: device.deviceId,
            label: device.label,
            deviceType: device.deviceType,
            lastSeenAt: now,
          },
        },
        commands: trimmedCommands,
      };
      pruneDevices(updated, now);

      await writeRoom(room, updated);
      return updated;
    });

    return Response.json(
      {
        ok: true,
        room,
        version: nextRoom.version,
        updatedAt: nextRoom.updatedAt,
        devices: Object.values(nextRoom.devices),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Sync API error" },
      { status: 400 },
    );
  }
}
