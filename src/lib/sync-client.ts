import type {
  SyncConfig,
  SyncDevicePresence,
  SyncRemoteCommand,
  SyncSnapshotPayload,
} from "@/types/companion";
import {
  decryptSyncPayload,
  encryptSyncPayload,
  type EncryptedEnvelope,
} from "./sync-crypto";

export interface SyncStatusState {
  connected: boolean;
  lastSyncedAt: number;
  devices: SyncDevicePresence[];
  error: string | null;
}

export interface SyncClientCallbacks {
  getLocalSnapshot: () => Promise<SyncSnapshotPayload>;
  onRemoteSnapshot: (snapshot: SyncSnapshotPayload) => Promise<void>;
  onRemoteCommand: (command: SyncRemoteCommand) => void;
  onStatusChange: (status: SyncStatusState) => void;
}

interface SyncApiGetResponse {
  room: string;
  version: number;
  updatedAt: number;
  lastSenderDeviceId: string;
  envelope: EncryptedEnvelope | null;
  devices: SyncDevicePresence[];
  commands: Array<{
    id: string;
    fromDeviceId: string;
    envelope: EncryptedEnvelope;
    createdAt: number;
  }>;
}

export class CompanionSyncClient {
  private config: SyncConfig | null = null;
  private callbacks: SyncClientCallbacks;
  private pollTimer: number | null = null;
  private pollIntervalMs = 3000;
  private broadcast: BroadcastChannel | null = null;
  private lastKnownVersion = 0;
  private processedCommandIds = new Set<string>();
  private pushing = false;
  private pendingPush = false;
  private status: SyncStatusState = {
    connected: false,
    lastSyncedAt: 0,
    devices: [],
    error: null,
  };

  constructor(callbacks: SyncClientCallbacks) {
    this.callbacks = callbacks;
  }

  private getEndpoint(): string {
    const custom = this.config?.customSyncUrl?.trim();
    if (custom) {
      return custom.replace(/\/$/, "");
    }
    return "/api/sync";
  }

  public configure(next: SyncConfig): void {
    const prevRoom = this.config?.roomCode;
    const prevEnabled = this.config?.enabled;
    this.config = next;

    if (!next.enabled || !next.roomCode.trim()) {
      this.stop();
      return;
    }

    if (prevRoom !== next.roomCode || !prevEnabled) {
      this.lastKnownVersion = 0;
      this.processedCommandIds.clear();
      this.start();
    }
  }

  public setPollInterval(ms: number): void {
    const clamped = Math.max(2500, Math.min(30000, Math.round(ms)));
    if (this.pollIntervalMs === clamped) return;
    this.pollIntervalMs = clamped;
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = window.setInterval(() => {
        if (document.visibilityState !== "hidden") {
          void this.pullNow();
        }
      }, this.pollIntervalMs);
    }
  }

  private start(): void {
    this.stop();
    if (!this.config?.enabled || !this.config.roomCode.trim()) return;

    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.broadcast = new BroadcastChannel(`kora-sync-${this.config.roomCode}`);
        this.broadcast.onmessage = (ev) => {
          const data = ev.data as {
            type?: string;
            senderId?: string;
            snapshot?: SyncSnapshotPayload;
            command?: SyncRemoteCommand;
          };
          if (!data || data.senderId === this.config?.deviceId) return;
          if (data.type === "snapshot" && data.snapshot) {
            void this.callbacks.onRemoteSnapshot(data.snapshot);
          } else if (data.type === "command" && data.command) {
            if (!this.processedCommandIds.has(data.command.id)) {
              this.processedCommandIds.add(data.command.id);
              this.callbacks.onRemoteCommand(data.command);
            }
          }
        };
      } catch {
        this.broadcast = null;
      }
    }

    void this.pullNow().then(() => this.pushNow());
    this.pollTimer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") {
        void this.pullNow();
      }
    }, this.pollIntervalMs);
  }

  public stop(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.broadcast) {
      this.broadcast.close();
      this.broadcast = null;
    }
    this.updateStatus({ connected: false, devices: [], error: null });
  }

  private updateStatus(patch: Partial<SyncStatusState>): void {
    this.status = { ...this.status, ...patch };
    this.callbacks.onStatusChange(this.status);
  }

  public async pushNow(): Promise<void> {
    if (!this.config?.enabled || !this.config.roomCode.trim()) return;
    if (this.pushing) {
      this.pendingPush = true;
      return;
    }
    this.pushing = true;
    try {
      const snapshot = await this.callbacks.getLocalSnapshot();
      this.broadcast?.postMessage({
        type: "snapshot",
        senderId: this.config.deviceId,
        snapshot,
      });

      const envelope = await encryptSyncPayload(this.config.roomCode, snapshot);
      const res = await fetch(this.getEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room: this.config.roomCode,
          device: {
            deviceId: this.config.deviceId,
            label: this.config.deviceLabel || "Device",
            deviceType: this.config.deviceType,
          },
          envelope,
        }),
      });
      if (!res.ok) {
        throw new Error(`Sync push HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        version: number;
        updatedAt: number;
        devices: SyncDevicePresence[];
      };
      this.lastKnownVersion = Math.max(this.lastKnownVersion, data.version);
      this.updateStatus({
        connected: true,
        lastSyncedAt: data.updatedAt || Date.now(),
        devices: data.devices ?? [],
        error: null,
      });
    } catch (err) {
      this.updateStatus({
        connected: false,
        error: err instanceof Error ? err.message : "Sync push failed",
      });
    } finally {
      this.pushing = false;
      if (this.pendingPush) {
        this.pendingPush = false;
        void this.pushNow();
      }
    }
  }

  public async sendRemoteCommand(
    kind: SyncRemoteCommand["kind"],
    payload: string,
  ): Promise<boolean> {
    if (!this.config?.enabled || !this.config.roomCode.trim()) return false;
    const command: SyncRemoteCommand = {
      id: crypto.randomUUID(),
      fromDeviceId: this.config.deviceId,
      fromLabel: this.config.deviceLabel || "Device",
      kind,
      payload,
      createdAt: Date.now(),
    };

    this.broadcast?.postMessage({
      type: "command",
      senderId: this.config.deviceId,
      command,
    });

    try {
      const commandEnvelope = await encryptSyncPayload(this.config.roomCode, command);
      const res = await fetch(this.getEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room: this.config.roomCode,
          device: {
            deviceId: this.config.deviceId,
            label: this.config.deviceLabel || "Device",
            deviceType: this.config.deviceType,
          },
          commandEnvelope,
          commandId: command.id,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  public async pullNow(): Promise<void> {
    if (!this.config?.enabled || !this.config.roomCode.trim()) return;
    try {
      const url = new URL(this.getEndpoint(), window.location.origin);
      url.searchParams.set("room", this.config.roomCode);
      url.searchParams.set("since", String(this.lastKnownVersion));
      url.searchParams.set("deviceId", this.config.deviceId);
      url.searchParams.set("label", this.config.deviceLabel || "Device");
      url.searchParams.set("deviceType", this.config.deviceType);

      const res = await fetch(url.toString(), { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Sync pull HTTP ${res.status}`);
      }
      const data = (await res.json()) as SyncApiGetResponse;

      if (
        data.envelope &&
        data.version > this.lastKnownVersion &&
        data.lastSenderDeviceId !== this.config.deviceId
      ) {
        const remote = await decryptSyncPayload<SyncSnapshotPayload>(
          this.config.roomCode,
          data.envelope,
        );
        await this.callbacks.onRemoteSnapshot(remote);
      }

      this.lastKnownVersion = Math.max(this.lastKnownVersion, data.version);

      for (const cmdItem of data.commands ?? []) {
        if (this.processedCommandIds.has(cmdItem.id)) continue;
        this.processedCommandIds.add(cmdItem.id);
        // Ignore stale commands older than 2 minutes on initial join
        if (Date.now() - cmdItem.createdAt > 120_000) continue;
        try {
          const decoded = await decryptSyncPayload<SyncRemoteCommand>(
            this.config.roomCode,
            cmdItem.envelope,
          );
          this.callbacks.onRemoteCommand(decoded);
        } catch {
          // ignore undecryptable command
        }
      }

      this.updateStatus({
        connected: true,
        lastSyncedAt: data.updatedAt || Date.now(),
        devices: data.devices ?? [],
        error: null,
      });
    } catch (err) {
      this.updateStatus({
        connected: false,
        error: err instanceof Error ? err.message : "Sync pull failed",
      });
    }
  }
}
