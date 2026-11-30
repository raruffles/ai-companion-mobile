import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import {
  createVRMAnimationClip,
  VRMAnimation,
  VRMAnimationLoaderPlugin,
  VRMLookAtQuaternionProxy,
} from "@pixiv/three-vrm-animation";
import type {
  AvatarAppearanceConfig,
  CameraFraming,
  CompanionState,
  EmotionTag,
  HologramConfig,
  IdleActionCommand,
  IdleActivity,
  IdleLifeConfig,
  VrmaClipId,
  WardrobeConfig,
} from "@/types/companion";
import type { AudioLipSyncAnalyzer, VisemeVowel } from "./lip-sync";
import { DEFAULT_APPEARANCE, STUDIO_THEMES, VRMA_CLIPS } from "./avatars";
import { DEFAULT_IDLE_LIFE, DEFAULT_WARDROBE } from "./wardrobe";
import { VrmAccessoriesRig } from "./vrm-accessories";
import {
  applyWardrobeToVrm,
  disposeWardrobeSnapshots,
  snapshotVrmWardrobe,
  type MaterialSnapshot,
} from "./vrm-wardrobe-applier";

// Strictly calibrated so resting & happy expressions KEEP EYES 100% OPEN (never squint/close eyes!)
const EMOTION_TARGETS: Record<EmotionTag, Partial<Record<string, number>>> = {
  neutral: {},
  happy: { happy: 0.26 },
  sarcastic: { happy: 0.2 },
  thinking: { relaxed: 0.14 },
  surprised: { surprised: 0.45 },
  sad: { sad: 0.4 },
  angry: { angry: 0.45 },
  relaxed: { relaxed: 0.18 },
};

const VISEME_KEYS: VisemeVowel[] = ["aa", "ih", "ou", "ee", "oh"];
const TRACKED_EMOTION_MORPHS = [
  "happy",
  "sad",
  "angry",
  "surprised",
  "relaxed",
  "blinkLeft",
  "blinkRight",
];

type ProceduralBoneKey =
  | "spine"
  | "chest"
  | "neck"
  | "head"
  | "leftUpperLeg"
  | "rightUpperLeg"
  | "leftLowerLeg"
  | "rightLowerLeg"
  | "leftUpperArm"
  | "rightUpperArm";

const ALL_PROCEDURAL_BONES: ProceduralBoneKey[] = [
  "spine",
  "chest",
  "neck",
  "head",
  "leftUpperLeg",
  "rightUpperLeg",
  "leftLowerLeg",
  "rightLowerLeg",
  "leftUpperArm",
  "rightUpperArm",
];

interface BoneEulerOffset {
  x: number;
  y: number;
  z: number;
}

const ZERO_OFFSET: BoneEulerOffset = { x: 0, y: 0, z: 0 };

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export interface VrmEngineCallbacks {
  onLoaded?: (meta: {
    title: string;
    vrmVersion: string;
    expressions: string[];
    detectedMeshes: string[];
  }) => void;
  onError?: (message: string) => void;
  onIdleActivityChange?: (activity: IdleActivity) => void;
}

export class VrmCompanionController {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.HemisphereLight;
  private loader: GLTFLoader;

  private vrm: VRM | null = null;
  private vrmRootGroup = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<VrmaClipId, THREE.AnimationAction>();
  private vrmaCache = new Map<VrmaClipId, VRMAnimation>();
  private activeClipId: VrmaClipId | null = null;
  private onceClipTimeoutId: number | null = null;

  // Tracks exact per-frame procedural offsets so un-keyframed bones NEVER accumulate or spin
  private appliedProcedural = new Map<ProceduralBoneKey, BoneEulerOffset>();
  private smoothedProcedural = new Map<ProceduralBoneKey, BoneEulerOffset>();

  private lookAtTarget = new THREE.Object3D();
  private smoothLookPos = new THREE.Vector3(0, 1.35, 2.2);
  private saccadeOffset = new THREE.Vector3();
  private saccadeTimer = 0;
  private nextSaccadeAt = 1.4;

  private blinkTimer = 0;
  private nextBlinkAt = 2.6;
  private isBlinking = false;
  private blinkProgress = 0;
  private blinkSuppressed = false;

  private state: CompanionState = "idle";
  private emotion: EmotionTag = "neutral";
  private appearance: AvatarAppearanceConfig = { ...DEFAULT_APPEARANCE };
  private wardrobe: WardrobeConfig = { ...DEFAULT_WARDROBE };
  private idleLife: IdleLifeConfig = { ...DEFAULT_IDLE_LIFE };
  private hologramEnabled = false;
  private currentExprValues = new Map<string, number>();
  private materialSnapshots = new Map<THREE.Material, MaterialSnapshot>();
  private accessoriesRig: VrmAccessoriesRig;
  private musicReactive = false;
  private userMicEnergy = 0;
  private beatPulse = 0;
  private lastVoiceEnergy = 0;
  private paused = false;
  private disposed = false;
  private loadToken = 0;

  // Autonomous capsule life + real-time user position tracking
  private idleActivity: IdleActivity = "entering";
  private inactivitySec = 0;
  private activityTimer = 0;
  private nextActivityAt = 4.2;
  private capsulePosX = 0;
  private targetCapsulePosX = 0;
  private capsuleYawRad = 0;
  private enterProgress = 1;
  private walkPhase = 0;
  private walkSpeedNorm = 0;
  private sleepBlinkWeight = 0;
  private lowPowerMode = false;
  private lastRenderAt = 0;
  private userPosX = 0;
  private userPosY = 0;
  private userDetected = false;
  private userDraggingCamera = false;
  private userOrbited = false;

  private modelBounds = { minY: 0, maxY: 1.62, headY: 1.46, hipsY: 0.88 };
  private baseCameraPos = new THREE.Vector3(0, 1.32, 2.05);
  private baseTargetPos = new THREE.Vector3(0, 1.25, 0);
  private desiredCameraPos = new THREE.Vector3(0, 1.32, 2.05);
  private desiredTargetPos = new THREE.Vector3(0, 1.25, 0);
  private cameraAnimating = false;

  private clock = new THREE.Clock();
  private rafId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private analyzer: AudioLipSyncAnalyzer;
  private callbacks: VrmEngineCallbacks;

  constructor(
    canvas: HTMLCanvasElement,
    analyzer: AudioLipSyncAnalyzer,
    lowPowerGraphics: boolean,
    callbacks: VrmEngineCallbacks = {},
  ) {
    this.canvas = canvas;
    this.analyzer = analyzer;
    this.callbacks = callbacks;

    this.lowPowerMode = lowPowerGraphics;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: !lowPowerGraphics,
      powerPreference: lowPowerGraphics ? "low-power" : "high-performance",
    });
    this.renderer.shadowMap.enabled = false;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, lowPowerGraphics ? 1.0 : 1.75),
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06070a);
    this.scene.add(this.vrmRootGroup);
    this.scene.add(this.lookAtTarget);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
    this.camera.position.copy(this.baseCameraPos);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = true;
    this.controls.minDistance = 0.6;
    this.controls.maxDistance = 6.5;
    this.controls.maxPolarAngle = Math.PI * 0.65;
    this.controls.minPolarAngle = Math.PI * 0.18;
    this.controls.target.copy(this.baseTargetPos);
    this.controls.update();

    this.controls.addEventListener("start", () => {
      this.cameraAnimating = false;
      this.userDraggingCamera = true;
      this.userOrbited = true;
    });
    this.controls.addEventListener("end", () => {
      this.userDraggingCamera = false;
    });

    this.fillLight = new THREE.HemisphereLight(0xdbeafe, 0x0b0f19, 1.05);
    this.scene.add(this.fillLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    this.keyLight.position.set(1.2, 2.1, 2.3);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x22d3ee, 1.25);
    this.rimLight.position.set(-1.6, 1.8, -1.5);
    this.scene.add(this.rimLight);

    this.accessoriesRig = new VrmAccessoriesRig(this.scene);

    this.loader = new GLTFLoader();
    this.loader.crossOrigin = "anonymous";
    this.loader.register((parser) => new VRMLoaderPlugin(parser));
    this.loader.register((parser) => new VRMAnimationLoaderPlugin(parser));

    this.updateViewportSize();
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => {
        this.updateViewportSize();
        if (this.vrm) {
          this.applyFraming(this.appearance.cameraFraming, false);
        }
      });
      this.resizeObserver.observe(canvas.parentElement);
    }

    this.clock.start();
    this.loop();
  }

  public getHeadRotationDeg(): { x: number; y: number; z: number } {
    const head = this.vrm?.humanoid?.getNormalizedBoneNode("head");
    if (!head) return { x: 0, y: 0, z: 0 };
    return {
      x: Math.round(THREE.MathUtils.radToDeg(head.rotation.x)),
      y: Math.round(THREE.MathUtils.radToDeg(head.rotation.y)),
      z: Math.round(THREE.MathUtils.radToDeg(head.rotation.z)),
    };
  }

  public getTelemetry(): {
    headDeg: { x: number; y: number; z: number };
    rootX: number;
    rootYawDeg: number;
    idleActivity: IdleActivity;
  } {
    return {
      headDeg: this.getHeadRotationDeg(),
      rootX: Number(this.capsulePosX.toFixed(3)),
      rootYawDeg: Math.round(THREE.MathUtils.radToDeg(this.capsuleYawRad)),
      idleActivity: this.idleActivity,
    };
  }

  public setUserPosition(x: number, y: number, detected: boolean): void {
    const prevX = this.userPosX;
    this.userPosX = Number.isFinite(x) ? clamp(x, -1, 1) : 0;
    this.userPosY = Number.isFinite(y) ? clamp(y, -1, 1) : 0;
    this.userDetected = detected;
    // Noticeable movement wakes a lightly drowsy avatar (only on strong wave when sleeping)
    if (detected && Math.abs(this.userPosX - prevX) > 0.35 && this.idleActivity !== "sleeping") {
      this.inactivitySec = 0;
    }
  }

  public notifyInteraction(): void {
    this.inactivitySec = 0;
    if (this.idleActivity === "sleeping" || this.idleActivity === "roaming") {
      this.setIdleActivity("present");
    }
  }

  public applyWardrobe(next: WardrobeConfig): void {
    this.wardrobe = { ...next, hiddenMeshes: [...next.hiddenMeshes] };
    if (this.vrm) {
      applyWardrobeToVrm(this.vrm, this.materialSnapshots, this.wardrobe, this.lowPowerMode);
    }
    this.accessoriesRig.applyConfig(this.wardrobe, this.hologramEnabled);
  }

  public applyIdleLife(next: IdleLifeConfig): void {
    this.idleLife = { ...next };
    if (!next.enabled) {
      this.targetCapsulePosX = 0;
      this.setIdleActivity("present");
    }
  }

  public triggerIdleAction(action: IdleActionCommand): void {
    if (action === "sleep") {
      this.targetCapsulePosX = 0;
      this.activityTimer = 0;
      this.setIdleActivity("sleeping");
      this.playClip("idle", 0.5);
      return;
    }
    if (action === "wake") {
      this.inactivitySec = 0;
      this.activityTimer = 0;
      this.setIdleActivity("present");
      this.playClip("surprised", 0.2, true);
      return;
    }
    if (action === "roam") {
      this.inactivitySec = 0;
      this.activityTimer = 0;
      this.targetCapsulePosX = this.capsulePosX >= 0 ? -0.34 : 0.34;
      this.setIdleActivity("roaming");
      this.playClip("idle", 0.35);
      return;
    }
    if (action === "stretch") {
      this.inactivitySec = 0;
      this.activityTimer = 0;
      this.setIdleActivity("stretching");
      this.playClip("relax", 0.3, true);
      return;
    }
    if (action === "wave") {
      this.inactivitySec = 0;
      this.activityTimer = 0;
      this.setIdleActivity("curious");
      this.playClip("clapping", 0.25, true);
    }
  }

  private setIdleActivity(next: IdleActivity): void {
    if (this.idleActivity === next) return;
    this.idleActivity = next;
    this.callbacks.onIdleActivityChange?.(next);
  }

  public updateViewportSize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent?.clientWidth || window.innerWidth);
    const height = Math.max(1, parent?.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.clock.getDelta();
    }
  }

  public setLowPower(lowPower: boolean): void {
    this.lowPowerMode = lowPower;
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, lowPower ? 1.0 : 1.75),
    );
  }

  public setState(nextState: CompanionState): void {
    if (this.state === nextState) return;
    this.state = nextState;
    // Only interrupt autonomous capsule life for active thinking/talking — NOT passive always-on listening!
    if (nextState === "talking" || nextState === "thinking") {
      this.inactivitySec = 0;
      if (this.idleActivity === "sleeping" || this.idleActivity === "roaming") {
        this.setIdleActivity("present");
      }
    }

    if (nextState === "talking") {
      this.playClip("talking", 0.35);
    } else if (nextState === "thinking") {
      this.playClip("thinking", 0.4);
    } else if (nextState === "listening") {
      this.playClip("idle", 0.45);
    } else {
      this.playClip("idle", 0.5);
    }
  }

  public setEmotion(nextEmotion: EmotionTag): void {
    this.emotion = nextEmotion;
  }

  public setMusicReactive(enabled: boolean): void {
    this.musicReactive = enabled;
  }

  public setUserMicEnergy(energy: number): void {
    this.userMicEnergy = Math.min(1, Math.max(0, energy));
  }

  public triggerAction(clipId: VrmaClipId): void {
    this.playClip(clipId, 0.25, true);
  }

  public applyAppearance(next: AvatarAppearanceConfig): void {
    const framingChanged = next.cameraFraming !== this.appearance.cameraFraming;
    const scaleChanged = next.avatarScale !== this.appearance.avatarScale;
    this.appearance = { ...next };

    this.vrmRootGroup.scale.setScalar(
      clamp(next.avatarScale || 1, 0.65, 1.4),
    );
    this.vrmRootGroup.position.y = clamp(next.verticalOffset || 0, -0.45, 0.45);
    this.vrmRootGroup.rotation.y = THREE.MathUtils.degToRad(
      clamp(next.rotationYDeg || 0, -60, 60),
    );

    this.applyLightingAndBackdrop();

    if (this.vrm && (framingChanged || scaleChanged)) {
      this.applyFraming(next.cameraFraming, false);
    }
  }

  private applyLightingAndBackdrop(): void {
    const theme = STUDIO_THEMES[this.appearance.studioTheme] ?? STUDIO_THEMES.obsidian;
    const mult = clamp(this.appearance.lightIntensity || 1, 0.55, 1.6);

    if (this.hologramEnabled) {
      this.scene.background = new THREE.Color(0x000000);
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.intensity = 2.65 * mult;
      this.rimLight.color.set(this.appearance.rimColor || theme.defaultRim);
      this.rimLight.intensity = 1.65 * mult;
      this.fillLight.intensity = 0.85 * mult;
      return;
    }

    this.scene.background = new THREE.Color(theme.bgHex);
    this.keyLight.color.setHex(theme.keyColor);
    this.keyLight.intensity = 2.2 * mult;
    this.fillLight.color.setHex(theme.fillSky);
    this.fillLight.groundColor.setHex(theme.fillGround);
    this.fillLight.intensity = 1.05 * mult;
    this.rimLight.color.set(this.appearance.rimColor || theme.defaultRim);
    this.rimLight.intensity = 1.3 * mult;
  }

  public applyHologram(config: HologramConfig): void {
    this.hologramEnabled = config.enabled;
    this.applyLightingAndBackdrop();
    this.accessoriesRig.applyConfig(this.wardrobe, this.hologramEnabled);
  }

  public applyFraming(framing: CameraFraming, instant = false): void {
    const scale = clamp(this.appearance.avatarScale || 1, 0.65, 1.4);
    const offsetY = clamp(this.appearance.verticalOffset || 0, -0.45, 0.45);
    const minY = this.modelBounds.minY * scale + offsetY;
    const maxY = this.modelBounds.maxY * scale + offsetY;
    const height = Math.max(0.85, maxY - minY);
    const headY = this.modelBounds.headY * scale + offsetY;
    const hipsY = this.modelBounds.hipsY * scale + offsetY;

    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const aspect = Math.max(0.38, this.camera.aspect || 0.5);
    const portraitBoost = aspect < 0.72 ? 1.06 : 1.0;

    let targetY = headY * 0.88;
    let cameraY = headY * 0.94;
    let distance = 2.0;

    if (framing === "full-body") {
      const desiredSpanY = height * 1.18 * portraitBoost;
      distance = Math.max(2.3, desiredSpanY / (2 * Math.tan(vFovRad / 2)));
      targetY = minY + height * 0.5;
      cameraY = minY + height * 0.54;
    } else if (framing === "medium") {
      const upperSpan = Math.max(0.62, maxY - hipsY * 0.86);
      const desiredSpanY = upperSpan * 1.24 * portraitBoost;
      distance = Math.max(1.42, desiredSpanY / (2 * Math.tan(vFovRad / 2)));
      targetY = hipsY + (headY - hipsY) * 0.62;
      cameraY = targetY + 0.07;
    } else {
      const headSpan = Math.max(0.36, height * 0.28);
      const desiredSpanY = headSpan * 1.38 * portraitBoost;
      distance = Math.max(0.95, desiredSpanY / (2 * Math.tan(vFovRad / 2)));
      targetY = headY - 0.03;
      cameraY = headY + 0.02;
    }

    this.baseTargetPos.set(0, targetY, 0);
    this.baseCameraPos.set(0, cameraY, distance);
    this.desiredTargetPos.copy(this.baseTargetPos);
    this.desiredCameraPos.copy(this.baseCameraPos);
    this.userOrbited = false;

    if (instant) {
      this.cameraAnimating = false;
      this.camera.position.copy(this.baseCameraPos);
      this.controls.target.copy(this.baseTargetPos);
      this.controls.update();
    } else {
      this.cameraAnimating = true;
    }

    this.smoothLookPos.set(0, headY, Math.max(1.8, distance));
    this.lookAtTarget.position.copy(this.smoothLookPos);
  }

  public resetCamera(): void {
    this.applyFraming(this.appearance.cameraFraming, false);
  }

  public async loadAvatar(url: string): Promise<void> {
    const token = ++this.loadToken;
    try {
      const gltf = await this.loader.loadAsync(url);
      if (this.disposed || token !== this.loadToken) return;

      const nextVrm = gltf.userData.vrm as VRM | undefined;
      if (!nextVrm) {
        throw new Error("Invalid VRM file: missing VRM extension");
      }

      this.disposeCurrentVrm();

      try {
        VRMUtils.removeUnnecessaryVertices(nextVrm.scene);
        VRMUtils.combineSkeletons(nextVrm.scene);
        VRMUtils.combineMorphs(nextVrm);
      } catch {
        // Some community VRMs do not support combineSkeletons; safe to skip
      }

      VRMUtils.rotateVRM0(nextVrm);
      nextVrm.scene.traverse((obj) => {
        obj.frustumCulled = false;
      });

      if (nextVrm.lookAt) {
        const proxy = new VRMLookAtQuaternionProxy(nextVrm.lookAt);
        proxy.name = "lookAtQuaternionProxy";
        nextVrm.scene.add(proxy);
        nextVrm.lookAt.target = this.lookAtTarget;
      }

      const isVrm0 = nextVrm.meta?.metaVersion === "0";
      const armAngle = isVrm0 ? -1.25 : 1.25;
      const leftArm = nextVrm.humanoid?.getNormalizedBoneNode("leftUpperArm");
      const rightArm = nextVrm.humanoid?.getNormalizedBoneNode("rightUpperArm");
      if (leftArm) leftArm.rotation.z = -armAngle;
      if (rightArm) rightArm.rotation.z = armAngle;

      this.vrmRootGroup.scale.setScalar(1);
      this.vrmRootGroup.position.set(0, 0, 0);
      this.vrmRootGroup.rotation.set(0, 0, 0);

      this.vrmRootGroup.add(nextVrm.scene);
      nextVrm.scene.updateMatrixWorld(true);
      nextVrm.springBoneManager?.reset();

      this.vrm = nextVrm;
      this.mixer = new THREE.AnimationMixer(nextVrm.scene);
      this.actions.clear();
      this.activeClipId = null;
      this.appliedProcedural.clear();
      this.smoothedProcedural.clear();

      this.measureVrmBounds(nextVrm);
      const snap = snapshotVrmWardrobe(nextVrm);
      this.materialSnapshots = snap.materials;
      this.accessoriesRig.attachToVrm(nextVrm, this.modelBounds.headY);
      applyWardrobeToVrm(nextVrm, this.materialSnapshots, this.wardrobe, this.lowPowerMode);
      this.accessoriesRig.applyConfig(this.wardrobe, this.hologramEnabled);

      this.applyAppearance(this.appearance);
      this.applyFraming(this.appearance.cameraFraming, true);

      // Dramatic capsule entrance: materialize on the left and walk to center
      this.inactivitySec = 0;
      this.activityTimer = 0;
      if (this.idleLife.enabled) {
        this.capsulePosX = -0.46;
        this.targetCapsulePosX = 0;
        this.enterProgress = 0;
        this.setIdleActivity("entering");
      } else {
        this.capsulePosX = 0;
        this.targetCapsulePosX = 0;
        this.enterProgress = 1;
        this.setIdleActivity("present");
      }

      await this.preloadCoreAnimations(token);
      if (this.disposed || token !== this.loadToken) return;

      this.playClip(
        this.state === "thinking"
          ? "thinking"
          : this.state === "talking"
            ? "talking"
            : "idle",
        0.2,
      );

      const metaRecord = nextVrm.meta as unknown as Record<string, unknown> | undefined;
      const title = String(metaRecord?.name ?? metaRecord?.title ?? "VRM Avatar");
      const expressions = nextVrm.expressionManager
        ? Object.keys(nextVrm.expressionManager.expressionMap)
        : [];
      this.callbacks.onLoaded?.({
        title,
        vrmVersion: isVrm0 ? "0.x" : "1.0",
        expressions,
        detectedMeshes: snap.toggleableMeshes,
      });
    } catch (err) {
      if (this.disposed || token !== this.loadToken) return;
      const msg = err instanceof Error ? err.message : "Failed to load VRM avatar";
      this.callbacks.onError?.(msg);
    }
  }

  private measureVrmBounds(vrm: VRM): void {
    const box = new THREE.Box3().setFromObject(vrm.scene);
    const minY = Number.isFinite(box.min.y) ? Math.max(-0.5, box.min.y) : 0;
    const maxY = Number.isFinite(box.max.y) ? Math.max(minY + 0.9, box.max.y) : 1.62;

    const headNode = vrm.humanoid?.getNormalizedBoneNode("head");
    const hipsNode = vrm.humanoid?.getNormalizedBoneNode("hips");
    const headPos = new THREE.Vector3();
    const hipsPos = new THREE.Vector3();

    let headY = maxY * 0.89;
    if (headNode) {
      headNode.getWorldPosition(headPos);
      if (Number.isFinite(headPos.y) && headPos.y > 0.4) {
        headY = headPos.y;
      }
    }

    let hipsY = minY + (maxY - minY) * 0.54;
    if (hipsNode) {
      hipsNode.getWorldPosition(hipsPos);
      if (Number.isFinite(hipsPos.y) && hipsPos.y > 0.2) {
        hipsY = hipsPos.y;
      }
    }

    this.modelBounds = { minY, maxY, headY, hipsY };
  }

  private reAnchorClipHips(clip: THREE.AnimationClip, vrm: VRM): void {
    const hipNode = vrm.humanoid?.getNormalizedBoneNode("hips");
    if (!hipNode) return;
    const defaultPos = hipNode.position.clone();
    const hipsTrack = clip.tracks.find(
      (track) =>
        track instanceof THREE.VectorKeyframeTrack &&
        track.name === `${hipNode.name}.position`,
    );
    if (!(hipsTrack instanceof THREE.VectorKeyframeTrack) || hipsTrack.values.length < 3) {
      return;
    }
    const dx = hipsTrack.values[0] - defaultPos.x;
    const dy = hipsTrack.values[1] - defaultPos.y;
    const dz = hipsTrack.values[2] - defaultPos.z;
    for (const track of clip.tracks) {
      if (track instanceof THREE.VectorKeyframeTrack && track.name.endsWith(".position")) {
        for (let i = 0; i < track.values.length; i += 3) {
          track.values[i] -= dx;
          track.values[i + 1] -= dy;
          track.values[i + 2] -= dz;
        }
      }
    }
  }

  private async preloadCoreAnimations(token: number): Promise<void> {
    const coreClips: VrmaClipId[] = [
      "idle",
      "talking",
      "thinking",
      "relax",
      "surprised",
      "clapping",
    ];
    await Promise.allSettled(
      coreClips.map(async (clipId) => {
        if (this.disposed || token !== this.loadToken || !this.vrm || !this.mixer) return;
        const vrma = await this.loadVrma(clipId);
        if (!vrma || this.disposed || token !== this.loadToken || !this.vrm || !this.mixer) return;
        const clip = createVRMAnimationClip(vrma, this.vrm);
        this.reAnchorClipHips(clip, this.vrm);
        const action = this.mixer.clipAction(clip);
        this.actions.set(clipId, action);
      }),
    );
  }

  private async loadVrma(clipId: VrmaClipId): Promise<VRMAnimation | null> {
    const cached = this.vrmaCache.get(clipId);
    if (cached) return cached;
    try {
      const gltf = await this.loader.loadAsync(VRMA_CLIPS[clipId]);
      const anims = gltf.userData.vrmAnimations as VRMAnimation[] | undefined;
      const first = anims?.[0];
      if (!first) return null;
      this.vrmaCache.set(clipId, first);
      return first;
    } catch {
      return null;
    }
  }

  private playClip(clipId: VrmaClipId, fadeSec = 0.4, once = false): void {
    if (!this.mixer) return;
    const nextAction = this.actions.get(clipId) ?? this.actions.get("idle");
    if (!nextAction) return;

    const prevAction = this.activeClipId ? this.actions.get(this.activeClipId) : null;
    if (prevAction === nextAction && !once) return;

    if (this.onceClipTimeoutId !== null) {
      window.clearTimeout(this.onceClipTimeoutId);
      this.onceClipTimeoutId = null;
    }

    // Strip any live procedural bone offsets BEFORE Three.js play() calls saveOriginalState()
    // so unkeyframed bones (e.g. head in idle.vrma) never accumulate tilt across state switches.
    this.clearPreviousProceduralOffsets();

    nextAction.reset();
    if (once) {
      nextAction.setLoop(THREE.LoopOnce, 1);
      nextAction.clampWhenFinished = false;
    } else {
      nextAction.setLoop(THREE.LoopRepeat, Infinity);
    }
    nextAction.fadeIn(fadeSec).play();

    if (prevAction && prevAction !== nextAction) {
      prevAction.fadeOut(fadeSec);
    }

    if (once) {
      const clipDurMs = Math.max(800, nextAction.getClip().duration * 1000);
      this.onceClipTimeoutId = window.setTimeout(() => {
        this.onceClipTimeoutId = null;
        if (!this.disposed && this.activeClipId === clipId) {
          this.playClip(
            this.state === "talking"
              ? "talking"
              : this.state === "thinking"
                ? "thinking"
                : "idle",
            0.45,
          );
        }
      }, clipDurMs);
    }

    this.activeClipId = clipId;
  }

  private updateCameraTransition(delta: number): void {
    if (!this.cameraAnimating) return;
    const k = 1 - Math.exp(-7 * delta);
    this.camera.position.lerp(this.desiredCameraPos, k);
    this.controls.target.lerp(this.desiredTargetPos, k);

    if (
      this.camera.position.distanceToSquared(this.desiredCameraPos) < 0.0002 &&
      this.controls.target.distanceToSquared(this.desiredTargetPos) < 0.0002
    ) {
      this.camera.position.copy(this.desiredCameraPos);
      this.controls.target.copy(this.desiredTargetPos);
      this.cameraAnimating = false;
    }
  }

  private updateIdleLifeAndTracking(delta: number): void {
    const trackingActive = this.idleLife.trackingMode !== "off";
    const followX = trackingActive
      ? clamp(this.userPosX * (this.idleLife.trackingStrength || 1), -1, 1)
      : 0;

    // Smooth capsule entrance animation on load
    if (this.enterProgress < 1) {
      this.enterProgress = Math.min(1, this.enterProgress + delta * 0.85);
    }

    // Autonomous mini-life runs during BOTH idle AND passive always-on listening (pauses only when user speaks / thinking / talking)
    const canRunAutonomousLife =
      this.idleLife.enabled &&
      (this.state === "idle" || (this.state === "listening" && this.userMicEnergy < 0.18));

    if (canRunAutonomousLife) {
      this.activityTimer += delta;

      if (this.idleActivity === "entering") {
        this.targetCapsulePosX = followX * 0.14;
        if (Math.abs(this.capsulePosX - this.targetCapsulePosX) < 0.03 && this.enterProgress >= 0.98) {
          this.activityTimer = 0;
          this.nextActivityAt = 3.8 + Math.random() * 2.4;
          this.setIdleActivity("present");
        }
      } else if (this.idleActivity === "sleeping") {
        this.targetCapsulePosX = 0;
      } else {
        this.inactivitySec += delta;
        if (
          this.idleLife.sleepAfterSec > 0 &&
          this.inactivitySec >= this.idleLife.sleepAfterSec
        ) {
          this.targetCapsulePosX = 0;
          this.activityTimer = 0;
          this.setIdleActivity("sleeping");
        } else if (this.idleActivity === "roaming") {
          if (Math.abs(this.capsulePosX - this.targetCapsulePosX) < 0.025 || this.activityTimer > 5.0) {
            this.activityTimer = 0;
            this.nextActivityAt = 4.2 + Math.random() * 3.5;
            this.setIdleActivity("curious");
          }
        } else if (this.idleActivity === "stretching") {
          if (this.activityTimer > 3.2) {
            this.activityTimer = 0;
            this.nextActivityAt = 4.5 + Math.random() * 3.5;
            this.setIdleActivity("present");
          }
        } else if (this.idleActivity === "curious") {
          this.targetCapsulePosX = followX * 0.15;
          if (this.activityTimer > 3.4) {
            this.activityTimer = 0;
            this.nextActivityAt = 4.0 + Math.random() * 3.5;
            this.setIdleActivity("present");
          }
        } else {
          // "present": gently follows user left <-> right if tracking active, then autonomously strolls around!
          this.targetCapsulePosX = followX * 0.16;
          if (this.activityTimer >= this.nextActivityAt) {
            this.activityTimer = 0;
            const roll = Math.random();
            if (roll < 0.62) {
              const side = this.capsulePosX >= 0 ? -1 : 1;
              this.targetCapsulePosX = side * (0.28 + Math.random() * 0.14);
              this.setIdleActivity("roaming");
            } else if (roll < 0.82) {
              this.setIdleActivity("stretching");
              this.playClip("relax", 0.35, true);
            } else {
              this.setIdleActivity("curious");
              this.playClip("clapping", 0.28, true);
            }
          }
        }
      }
    } else {
      // Active conversation / thinking / talking or idleLife disabled
      this.targetCapsulePosX = followX * 0.15;
      if (this.idleActivity === "entering" && this.enterProgress >= 0.98) {
        this.setIdleActivity("present");
      }
    }

    // Move horizontally inside capsule with natural visible walking speed
    const dx = this.targetCapsulePosX - this.capsulePosX;
    const isWalkingMode = this.idleActivity === "entering" || this.idleActivity === "roaming";
    const maxStep = (isWalkingMode ? 0.36 : 0.45) * delta;
    const step = clamp(dx, -maxStep, maxStep);
    this.capsulePosX += step;

    const vel = delta > 0.0001 ? Math.abs(step / delta) : 0;
    const targetWalkNorm = isWalkingMode ? clamp(vel / 0.25, 0, 1) : clamp(vel / 0.36, 0, 0.55);
    this.walkSpeedNorm += (targetWalkNorm - this.walkSpeedNorm) * (1 - Math.exp(-8 * delta));
    if (this.walkSpeedNorm > 0.02) {
      this.walkPhase += delta * (5.8 + this.walkSpeedNorm * 2.6);
    }

    // Compute smooth yaw: turn cleanly in walk direction when roaming, or gently look left/right
    let targetYaw = followX * 0.44;
    if (this.idleActivity === "sleeping") {
      targetYaw = 0;
    } else if (isWalkingMode && Math.abs(dx) > 0.03) {
      targetYaw = Math.sign(dx) * 0.52;
    }
    this.capsuleYawRad += (targetYaw - this.capsuleYawRad) * (1 - Math.exp(-5.5 * delta));

    // Apply composed transform (user appearance sliders + capsule position/yaw + subtle walk bob)
    const baseScale = clamp(this.appearance.avatarScale || 1, 0.65, 1.4);
    const enterEase = 1 - Math.pow(1 - this.enterProgress, 3);
    const baseOffsetY = clamp(this.appearance.verticalOffset || 0, -0.45, 0.45);
    const walkBob = Math.abs(Math.sin(this.walkPhase)) * 0.018 * this.walkSpeedNorm;
    const baseRotY = THREE.MathUtils.degToRad(clamp(this.appearance.rotationYDeg || 0, -60, 60));

    this.vrmRootGroup.scale.setScalar(baseScale * (0.9 + 0.1 * enterEase));
    this.vrmRootGroup.position.set(this.capsulePosX, baseOffsetY + walkBob, 0);
    this.vrmRootGroup.rotation.y = baseRotY + this.capsuleYawRad;

    // Subtle hologram perspective shift ONLY when user has not manually orbited the camera
    if (
      !this.cameraAnimating &&
      !this.userDraggingCamera &&
      !this.userOrbited &&
      trackingActive &&
      this.idleActivity !== "sleeping"
    ) {
      const targetCamX = this.baseCameraPos.x + followX * 0.14;
      const kCam = 1 - Math.exp(-3.5 * delta);
      this.camera.position.x += (targetCamX - this.camera.position.x) * kCam;
      this.controls.target.x += (this.capsulePosX * 0.35 - this.controls.target.x) * kCam;
    }
  }

  private updateBlink(delta: number): void {
    const mgr = this.vrm?.expressionManager;
    if (!mgr) return;

    // Guarantee eyes stay crisp & open when awake — close smoothly ONLY during sleeping (Zzz)
    const targetSleepBlink = this.idleActivity === "sleeping" ? 1 : 0;
    this.sleepBlinkWeight += (targetSleepBlink - this.sleepBlinkWeight) * (1 - Math.exp(-6 * delta));
    if (this.sleepBlinkWeight > 0.03) {
      mgr.setValue("blink", this.sleepBlinkWeight);
      mgr.setValue("blinkLeft", 0);
      mgr.setValue("blinkRight", 0);
      return;
    }

    const suppress = this.emotion === "surprised" || this.emotion === "angry";

    this.blinkTimer += delta;
    if (!this.isBlinking && this.blinkTimer >= this.nextBlinkAt) {
      this.isBlinking = true;
      this.blinkProgress = 0;
      this.blinkSuppressed = suppress;
      this.blinkTimer = 0;
      this.nextBlinkAt = 2.6 + Math.random() * 4.2;
    }

    if (this.isBlinking) {
      this.blinkProgress += delta / 0.14;
      if (suppress) this.blinkSuppressed = true;
      const weight = this.blinkSuppressed
        ? 0
        : Math.sin(Math.PI * Math.min(1, this.blinkProgress));
      mgr.setValue("blink", weight);
      mgr.setValue("blinkLeft", 0);
      mgr.setValue("blinkRight", 0);
      if (this.blinkProgress >= 1) {
        this.isBlinking = false;
        this.blinkProgress = 0;
        mgr.setValue("blink", 0);
      }
    } else {
      mgr.setValue("blink", 0);
      mgr.setValue("blinkLeft", 0);
      mgr.setValue("blinkRight", 0);
    }
  }

  private updateLookAt(delta: number, elapsed: number): void {
    if (!this.vrm?.lookAt) return;

    this.saccadeTimer += delta;
    if (this.saccadeTimer >= this.nextSaccadeAt) {
      this.saccadeTimer = 0;
      this.nextSaccadeAt = 1.6 + Math.random() * 2.8;
      if (this.state === "listening" || this.userDetected) {
        this.saccadeOffset.set(0, 0, 0);
      } else if (this.state === "thinking") {
        this.saccadeOffset.set(
          (Math.random() > 0.5 ? 1 : -1) * 0.18,
          0.12,
          0,
        );
      } else {
        const glanceAway = Math.random() < 0.25;
        this.saccadeOffset.set(
          glanceAway ? (Math.random() - 0.5) * 0.22 : (Math.random() - 0.5) * 0.05,
          glanceAway ? (Math.random() - 0.4) * 0.08 : 0,
          0,
        );
      }
    }

    const headWorldY =
      this.modelBounds.headY * (this.appearance.avatarScale || 1) +
      (this.appearance.verticalOffset || 0);

    const trackingActive = this.idleLife.trackingMode !== "off" && this.idleActivity !== "sleeping";
    const followX = trackingActive ? this.userPosX * (this.idleLife.trackingStrength || 1) * 0.32 : 0;
    const followY = trackingActive ? this.userPosY * 0.12 : 0;

    // Keep gaze cleanly aligned straight ahead at eye level so irises NEVER look cross-eyed or rolled up
    const desired = new THREE.Vector3(
      clamp(this.capsulePosX + followX + this.saccadeOffset.x, -0.35, 0.35),
      clamp(
        headWorldY +
          (this.idleActivity === "sleeping" ? -0.18 : followY) +
          this.saccadeOffset.y +
          Math.sin(elapsed * 0.8) * 0.01,
        headWorldY - 0.14,
        headWorldY + 0.14,
      ),
      Math.max(2.4, Math.abs(this.camera.position.z)),
    );
    const k = 1 - Math.exp(-5.5 * delta);
    this.smoothLookPos.lerp(desired, k);
    this.lookAtTarget.position.copy(this.smoothLookPos);
  }

  /**
   * Reverses the exact procedural delta applied on the previous frame before
   * mixer.update(delta), preventing infinite rotation accumulation on bones
   * not keyframed by the active VRMA clip.
   */
  private clearPreviousProceduralOffsets(): void {
    if (!this.vrm?.humanoid) return;
    for (const key of ALL_PROCEDURAL_BONES) {
      const prev = this.appliedProcedural.get(key);
      if (!prev) continue;
      const bone = this.vrm.humanoid.getNormalizedBoneNode(key);
      if (bone) {
        bone.rotation.x -= prev.x;
        bone.rotation.y -= prev.y;
        bone.rotation.z -= prev.z;
      }
      this.appliedProcedural.set(key, { ...ZERO_OFFSET });
    }
  }

  private applyBoundedBoneOffset(
    key: ProceduralBoneKey,
    target: BoneEulerOffset,
    delta: number,
    limits: { x: number; y: number; z: number },
  ): void {
    const bone = this.vrm?.humanoid?.getNormalizedBoneNode(key);
    if (!bone) return;

    const prevSmooth = this.smoothedProcedural.get(key) ?? { ...ZERO_OFFSET };
    const k = 1 - Math.exp(-7 * delta);
    const next: BoneEulerOffset = {
      x: prevSmooth.x + (target.x - prevSmooth.x) * k,
      y: prevSmooth.y + (target.y - prevSmooth.y) * k,
      z: prevSmooth.z + (target.z - prevSmooth.z) * k,
    };
    this.smoothedProcedural.set(key, next);

    const beforeX = bone.rotation.x;
    const beforeY = bone.rotation.y;
    const beforeZ = bone.rotation.z;

    bone.rotation.x = clamp(beforeX + next.x, -limits.x, limits.x);
    bone.rotation.y = clamp(beforeY + next.y, -limits.y, limits.y);
    bone.rotation.z = clamp(beforeZ + next.z, -limits.z, limits.z);

    // Record exact delta applied so the next frame reverses it cleanly
    this.appliedProcedural.set(key, {
      x: bone.rotation.x - beforeX,
      y: bone.rotation.y - beforeY,
      z: bone.rotation.z - beforeZ,
    });
  }

  private updateProceduralMotion(delta: number, elapsed: number): void {
    if (!this.vrm?.humanoid) return;

    let beatEnergy = 0;
    if (this.musicReactive) {
      const beat = this.analyzer.sampleBeatEnergy();
      beatEnergy = beat.energy;
      if (beat.isBeat) {
        this.beatPulse = Math.min(1, this.beatPulse + 0.65);
      }
      this.beatPulse *= Math.exp(-7 * delta);
    } else {
      this.beatPulse = 0;
    }

    const sleeping = this.idleActivity === "sleeping";
    const curious = this.idleActivity === "curious";
    const trackingActive = this.idleLife.trackingMode !== "off" && !sleeping;
    const followX = trackingActive
      ? clamp(this.userPosX * (this.idleLife.trackingStrength || 1), -1, 1)
      : 0;
    const followY = trackingActive ? clamp(this.userPosY, -0.8, 0.8) : 0;

    const breathFreq = sleeping ? 0.95 : 1.75;
    const breathAmp = sleeping ? 0.032 : 0.02;
    const breath = Math.sin(elapsed * breathFreq) * breathAmp;
    const sway = Math.sin(elapsed * 0.65) * (sleeping ? 0.008 : 0.015);

    this.applyBoundedBoneOffset(
      "chest",
      {
        x: breath + this.beatPulse * 0.05 + (sleeping ? 0.06 : curious ? 0.045 : 0),
        y: followX * 0.05,
        z: 0,
      },
      delta,
      { x: 0.22, y: 0.22, z: 0.16 },
    );

    this.applyBoundedBoneOffset(
      "spine",
      {
        x: sleeping ? 0.045 : 0,
        y: Math.sin(elapsed * 0.42) * 0.014 + followX * 0.06,
        z: sway,
      },
      delta,
      { x: 0.22, y: 0.22, z: 0.16 },
    );

    const headTarget: BoneEulerOffset = { x: 0, y: 0, z: 0 };
    if (sleeping) {
      headTarget.x = 0.2 + Math.sin(elapsed * 0.95) * 0.025;
      headTarget.y = 0;
      headTarget.z = 0.075;
    } else {
      if (this.state === "listening") {
        const nod =
          this.userMicEnergy > 0.12
            ? Math.sin(elapsed * 6.2) * 0.035 * this.userMicEnergy
            : 0;
        headTarget.x = nod;
        headTarget.z = 0.042;
      } else if (this.state === "thinking") {
        headTarget.x = -0.06;
        headTarget.y = 0.09;
        headTarget.z = -0.035;
      } else if (this.state === "talking") {
        headTarget.x = Math.sin(elapsed * 3.4) * 0.024;
        headTarget.y = Math.sin(elapsed * 1.6) * 0.028;
      } else if (curious) {
        headTarget.x = -0.02;
        headTarget.z = 0.065;
      }

      headTarget.y += followX * 0.16;
      headTarget.x += -followY * 0.08;

      if (this.musicReactive) {
        headTarget.x += Math.sin(elapsed * 7.2) * (0.03 + beatEnergy * 0.06);
        headTarget.z += Math.cos(elapsed * 3.6) * (0.025 + this.beatPulse * 0.045);
      }
    }

    this.applyBoundedBoneOffset("head", headTarget, delta, {
      x: 0.32,
      y: 0.42,
      z: 0.18,
    });

    this.applyBoundedBoneOffset(
      "neck",
      {
        x: sleeping ? 0.08 : 0,
        y: (this.state === "idle" && !sleeping ? Math.sin(elapsed * 0.85) * 0.014 : 0) + followX * 0.08,
        z: 0,
      },
      delta,
      { x: 0.2, y: 0.24, z: 0.14 },
    );

    // Subtle procedural walking stride ONLY while moving so clapping/surprised VRMA arm clips play unclipped
    if (this.walkSpeedNorm > 0.015) {
      const stride = Math.sin(this.walkPhase) * 0.3 * this.walkSpeedNorm;
      const kneeL = Math.max(0, -Math.sin(this.walkPhase)) * 0.34 * this.walkSpeedNorm;
      const kneeR = Math.max(0, Math.sin(this.walkPhase)) * 0.34 * this.walkSpeedNorm;
      const armSwing = Math.sin(this.walkPhase) * 0.22 * this.walkSpeedNorm;

      this.applyBoundedBoneOffset("leftUpperLeg", { x: stride, y: 0, z: 0 }, delta, {
        x: 0.5,
        y: 0.25,
        z: 0.25,
      });
      this.applyBoundedBoneOffset("rightUpperLeg", { x: -stride, y: 0, z: 0 }, delta, {
        x: 0.5,
        y: 0.25,
        z: 0.25,
      });
      this.applyBoundedBoneOffset("leftLowerLeg", { x: -kneeL, y: 0, z: 0 }, delta, {
        x: 0.58,
        y: 0.2,
        z: 0.2,
      });
      this.applyBoundedBoneOffset("rightLowerLeg", { x: -kneeR, y: 0, z: 0 }, delta, {
        x: 0.58,
        y: 0.2,
        z: 0.2,
      });
      this.applyBoundedBoneOffset("leftUpperArm", { x: -armSwing, y: 0, z: 0 }, delta, {
        x: 1.5,
        y: 1.2,
        z: 1.6,
      });
      this.applyBoundedBoneOffset("rightUpperArm", { x: armSwing, y: 0, z: 0 }, delta, {
        x: 1.5,
        y: 1.2,
        z: 1.6,
      });
    }
  }

  private updateExpressionsAndLipSync(delta: number): void {
    const mgr = this.vrm?.expressionManager;
    if (!mgr) return;

    const effectiveEmotion: EmotionTag =
      this.idleActivity === "sleeping" ? "relaxed" : this.emotion;
    const targetMap = EMOTION_TARGETS[effectiveEmotion] ?? {};
    const exprRate = 1 - Math.exp(-8 * delta);

    for (const exprName of TRACKED_EMOTION_MORPHS) {
      const prev = this.currentExprValues.get(exprName) ?? 0;
      const target = targetMap[exprName] ?? 0;
      const next = prev + (target - prev) * exprRate;
      const clamped = next < 0.005 ? 0 : next;
      this.currentExprValues.set(exprName, clamped);
      mgr.setValue(exprName, clamped);
    }

    const visemes = this.analyzer.sampleVisemes(delta, this.state === "talking");
    const damp = effectiveEmotion === "neutral" ? 1 : 0.72;
    let voiceEnergy = 0;
    for (const v of VISEME_KEYS) {
      const val = visemes[v] * damp;
      mgr.setValue(v, val);
      voiceEnergy = Math.max(voiceEnergy, val);
    }
    this.lastVoiceEnergy = voiceEnergy;
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    if (this.paused) return;

    // Frame pacing (~32fps) on low-power mobile GPUs (e.g. Poco M3 Adreno 610) prevents thermal jank
    const nowMs = performance.now();
    if (this.lowPowerMode && nowMs - this.lastRenderAt < 30) return;
    this.lastRenderAt = nowMs;

    const delta = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.updateCameraTransition(delta);
    this.updateIdleLifeAndTracking(delta);
    this.clearPreviousProceduralOffsets();
    this.mixer?.update(delta);
    this.updateProceduralMotion(delta, elapsed);
    this.updateBlink(delta);
    this.updateLookAt(delta, elapsed);
    this.updateExpressionsAndLipSync(delta);
    this.accessoriesRig.update(elapsed, this.lastVoiceEnergy, this.capsulePosX);

    this.vrm?.update(delta);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private disposeCurrentVrm(): void {
    if (this.onceClipTimeoutId !== null) {
      window.clearTimeout(this.onceClipTimeoutId);
      this.onceClipTimeoutId = null;
    }
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    this.actions.clear();
    this.activeClipId = null;
    this.currentExprValues.clear();
    this.appliedProcedural.clear();
    this.smoothedProcedural.clear();
    disposeWardrobeSnapshots(this.materialSnapshots);
    this.materialSnapshots.clear();

    if (this.vrm) {
      this.vrmRootGroup.remove(this.vrm.scene);
      VRMUtils.deepDispose(this.vrm.scene);
      this.vrm = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.disposeCurrentVrm();
    this.accessoriesRig.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
