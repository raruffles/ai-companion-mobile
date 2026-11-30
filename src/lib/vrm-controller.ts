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
  LanguageCode,
  PcLayerPreviewMode,
  VrmaClipId,
  WardrobeConfig,
} from "@/types/companion";
import type { AudioLipSyncAnalyzer, VisemeVowel } from "./lip-sync";
import { DEFAULT_APPEARANCE, STUDIO_THEMES, VRMA_CLIPS } from "./avatars";
import { DEFAULT_IDLE_LIFE, DEFAULT_WARDROBE } from "./wardrobe";
import { VrmAccessoriesRig } from "./vrm-accessories";
import { VrmFashionDollRig } from "./vrm-fashion-doll";
import { VrmFurnitureRig } from "./vrm-furniture";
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
  | "rightUpperArm"
  | "leftLowerArm"
  | "rightLowerArm";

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
  "leftLowerArm",
  "rightLowerArm",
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

export interface ProactiveCalloutEvent {
  text: string;
  emotion: EmotionTag;
  activity: IdleActivity;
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
  onProactiveCallout?: (callout: ProactiveCalloutEvent) => void;
}

export interface VrmEngineOptions {
  transparent?: boolean;
  batterySaver?: boolean;
  compactOverlay?: boolean;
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
  private furnitureRig: VrmFurnitureRig;
  private fashionDoll: VrmFashionDollRig | null = null;
  private isOrbCharacter = false;
  private isFashionDoll = false;
  private pcLayerPreviewMode: PcLayerPreviewMode = "dressed";
  private sitBlend = 0;
  private bedBlend = 0;
  private pcBlend = 0;
  private signBlend = 0;
  private tapBlend = 0;
  private poutBlend = 0;
  private poutMood: "angry" | "sad" = "angry";
  private armOutSign = 1;
  private armForwardSign = 1;
  private elbowForwardSign = 1;
  private lastCalloutAt = 0;
  private language: LanguageCode = "pt-BR";
  private napDoneThisCycle = false;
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
  private batterySaverMode = false;
  private uiOccluded = false;
  private transparentBg = false;
  private compactOverlay = false;
  private lastRenderAt = 0;
  private userPosX = 0;
  private userPosY = 0;
  private userDetected = false;
  private userDraggingCamera = false;
  private userOrbited = false;
  private dragStartCamPos = new THREE.Vector3();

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
    options: VrmEngineOptions = {},
  ) {
    this.canvas = canvas;
    this.analyzer = analyzer;
    this.callbacks = callbacks;

    this.lowPowerMode = lowPowerGraphics;
    this.batterySaverMode = Boolean(options.batterySaver);
    this.transparentBg = Boolean(options.transparent);
    this.compactOverlay = Boolean(options.compactOverlay);

    // ALWAYS keep hardware MSAA enabled (antialias: true) — Adreno/Mali mobile GPUs do tile MSAA
    // nearly for free in on-chip memory, eliminating harsh anime hair & outline jaggies everywhere!
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: this.transparentBg,
      antialias: true,
      powerPreference:
        lowPowerGraphics || this.batterySaverMode ? "low-power" : "high-performance",
    });
    this.renderer.shadowMap.enabled = false;
    this.applyOptimalPixelRatio();
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    if (this.transparentBg) {
      this.renderer.setClearColor(0x000000, 0);
    }

    this.scene = new THREE.Scene();
    this.scene.background = this.transparentBg ? null : new THREE.Color(0x06070a);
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
      this.dragStartCamPos.copy(this.camera.position);
    });
    this.controls.addEventListener("end", () => {
      this.userDraggingCamera = false;
      // Only mark as manually orbited when user actually dragged camera (NOT on simple single tap!)
      if (this.camera.position.distanceTo(this.dragStartCamPos) > 0.04) {
        this.userOrbited = true;
      }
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
    this.furnitureRig = new VrmFurnitureRig(this.scene);

    this.loader = new GLTFLoader();
    this.loader.crossOrigin = "anonymous";
    this.loader.register((parser) => new VRMLoaderPlugin(parser));
    this.loader.register((parser) => new VRMAnimationLoaderPlugin(parser));

    this.updateViewportSize();
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(() => {
        this.updateViewportSize();
        if (this.vrm || this.isOrbCharacter || this.isFashionDoll) {
          this.applyFraming(this.appearance.cameraFraming, false);
        }
      });
      this.resizeObserver.observe(canvas.parentElement);
    }

    this.clock.start();
    this.loop();
  }

  public getHeadRotationDeg(): { x: number; y: number; z: number } {
    if (this.fashionDoll) {
      const h = this.fashionDoll.bones.head;
      return {
        x: Math.round(THREE.MathUtils.radToDeg(h.rotation.x)),
        y: Math.round(THREE.MathUtils.radToDeg(h.rotation.y)),
        z: Math.round(THREE.MathUtils.radToDeg(h.rotation.z)),
      };
    }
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
    pixelRatio: number;
    batterySaver: boolean;
  } {
    return {
      headDeg: this.getHeadRotationDeg(),
      rootX: Number(this.capsulePosX.toFixed(3)),
      rootYawDeg: Math.round(THREE.MathUtils.radToDeg(this.capsuleYawRad)),
      idleActivity: this.idleActivity,
      pixelRatio: Number(this.renderer.getPixelRatio().toFixed(2)),
      batterySaver: this.batterySaverMode,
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
    this.napDoneThisCycle = false;
    if (
      this.idleActivity === "sleeping" ||
      this.idleActivity === "napping" ||
      this.idleActivity === "roaming"
    ) {
      this.setIdleActivity("present");
    }
  }

  public setPcLayerPreviewMode(mode: PcLayerPreviewMode): void {
    this.pcLayerPreviewMode = mode;
    this.fashionDoll?.setPcLayerPreviewMode(mode);
  }

  public applyWardrobe(next: WardrobeConfig): void {
    this.wardrobe = { ...next, hiddenMeshes: [...next.hiddenMeshes] };
    if (this.vrm) {
      applyWardrobeToVrm(this.vrm, this.materialSnapshots, this.wardrobe);
    }
    if (this.fashionDoll) {
      this.fashionDoll.applyWardrobe(this.wardrobe);
    }
    this.accessoriesRig.applyConfig(
      this.batterySaverMode ? { ...this.wardrobe, holoCubes: false } : this.wardrobe,
      this.hologramEnabled,
    );
    this.furnitureRig.setAccentColor(this.wardrobe.accentColor);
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
      this.playClip("idle", 0.45);
      return;
    }
    if (action === "nap") {
      this.targetCapsulePosX = 0;
      this.activityTimer = 0;
      this.setIdleActivity("napping");
      this.playClip("idle", 0.45);
      return;
    }
    if (action === "sit") {
      this.inactivitySec = 0;
      this.targetCapsulePosX = 0;
      this.activityTimer = 0;
      this.setIdleActivity("sitting");
      this.playClip("idle", 0.4);
      return;
    }
    if (action === "gaming_pc") {
      this.inactivitySec = 0;
      this.targetCapsulePosX = 0;
      this.activityTimer = 0;
      this.setIdleActivity("gaming_pc");
      this.playClip("idle", 0.38);
      return;
    }
    if (action === "sign") {
      this.inactivitySec = 0;
      this.targetCapsulePosX = 0;
      this.activityTimer = 0;
      this.setIdleActivity("sign_talk");
      this.playClip("idle", 0.35);
      return;
    }
    if (action === "tap_glass") {
      this.inactivitySec = 0;
      this.targetCapsulePosX = 0;
      this.activityTimer = 0;
      this.setIdleActivity("tapping_glass");
      this.playClip("idle", 0.32);
      return;
    }
    if (action === "pout") {
      this.inactivitySec = 0;
      this.targetCapsulePosX = 0;
      this.activityTimer = 0;
      this.poutMood = this.poutMood === "angry" ? "sad" : "angry";
      this.setIdleActivity("pouting");
      this.playClip("idle", 0.35);
      return;
    }
    if (action === "wake") {
      this.inactivitySec = 0;
      this.napDoneThisCycle = false;
      this.activityTimer = 0;
      this.targetCapsulePosX = 0;
      this.setIdleActivity("present");
      this.playClip("surprised", 0.2, true);
      return;
    }
    if (action === "roam") {
      this.inactivitySec = 0;
      this.activityTimer = 0;
      const maxX = this.getSafeRoamLimitX();
      this.targetCapsulePosX = this.capsulePosX >= 0 ? -maxX : maxX;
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

  public setLanguage(language: LanguageCode): void {
    this.language = language;
    this.furnitureRig.setLanguage(language);
  }

  private computeSafeFitDistance(spanX: number, spanY: number, margin = 1.12): number {
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const aspect = Math.max(0.36, this.camera.aspect || 1);
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
    const distY = (spanY * margin) / (2 * Math.tan(vFovRad / 2));
    const distX = (spanX * margin) / (2 * Math.tan(hFovRad / 2));
    return Math.max(distY, distX);
  }

  private getSafeRoamLimitX(): number {
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const aspect = Math.max(0.36, this.camera.aspect || 1);
    const visibleHalfW = Math.abs(this.baseCameraPos.z) * Math.tan(vFovRad / 2) * aspect;
    // Keep full avatar silhouette + wide sleeves/hair safely inside both portrait & desktop screens
    return clamp(visibleHalfW - 0.36, 0.1, 0.42);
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

  private computeOptimalPixelRatio(): number {
    const rawDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    if (this.batterySaverMode) {
      // Smooth anti-aliased Eco resolution: saves fillrate power without blocky 1.0x jaggies
      return Math.min(Math.max(rawDpr, 1.3), 1.4);
    }
    if (this.lowPowerMode) {
      // Crisp mobile resolution (1.5x-1.65x instead of jagged 1.0x!) + hardware MSAA
      return Math.min(Math.max(rawDpr, 1.5), 1.65);
    }
    // Desktop / High quality: supersampled 1.85x-2.0x SSAA even on 1080p (1x) monitors!
    return Math.min(Math.max(rawDpr, 1.85), 2.0);
  }

  private applyOptimalPixelRatio(): void {
    this.renderer.setPixelRatio(this.computeOptimalPixelRatio());
  }

  public setLowPower(lowPower: boolean): void {
    this.lowPowerMode = lowPower;
    this.applyOptimalPixelRatio();
  }

  public setBatterySaver(enabled: boolean): void {
    if (this.batterySaverMode === enabled) return;
    this.batterySaverMode = enabled;
    this.applyOptimalPixelRatio();
    this.applyLightingAndBackdrop();
    this.accessoriesRig.applyConfig(
      enabled ? { ...this.wardrobe, holoCubes: false } : this.wardrobe,
      this.hologramEnabled,
    );
  }

  public setUiOccluded(occluded: boolean): void {
    this.uiOccluded = occluded;
  }

  public setState(nextState: CompanionState): void {
    if (this.state === nextState) return;
    this.state = nextState;
    // Only interrupt autonomous mini-life for active thinking/talking — NOT passive always-on listening!
    if (nextState === "talking" || nextState === "thinking") {
      this.inactivitySec = 0;
      this.napDoneThisCycle = false;
      if (
        this.idleActivity === "sleeping" ||
        this.idleActivity === "napping" ||
        this.idleActivity === "roaming"
      ) {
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

    if ((this.vrm || this.isOrbCharacter || this.isFashionDoll) && (framingChanged || scaleChanged)) {
      this.applyFraming(next.cameraFraming, false);
    }
  }

  private applyLightingAndBackdrop(): void {
    const theme = STUDIO_THEMES[this.appearance.studioTheme] ?? STUDIO_THEMES.obsidian;
    const mult = clamp(this.appearance.lightIntensity || 1, 0.55, 1.6);

    if (this.transparentBg) {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.intensity = 2.25 * mult;
      this.fillLight.color.setHex(0xdbeafe);
      this.fillLight.groundColor.setHex(0x111827);
      this.fillLight.intensity = 1.1 * mult;
      this.rimLight.color.set(this.appearance.rimColor || theme.defaultRim);
      this.rimLight.intensity = 1.25 * mult;
      return;
    }

    if (this.hologramEnabled || this.batterySaverMode) {
      this.scene.background = new THREE.Color(0x000000);
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.intensity = (this.hologramEnabled ? 2.65 : 2.15) * mult;
      this.rimLight.color.set(this.appearance.rimColor || theme.defaultRim);
      this.rimLight.intensity = (this.hologramEnabled ? 1.65 : 1.15) * mult;
      this.fillLight.intensity = 0.95 * mult;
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
    if (this.isOrbCharacter) {
      this.baseTargetPos.set(0, 0.86, 0);
      this.baseCameraPos.set(0, 0.90, 2.05);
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
      return;
    }

    const scale = clamp(this.appearance.avatarScale || 1, 0.65, 1.4);
    const offsetY = clamp(this.appearance.verticalOffset || 0, -0.45, 0.45);
    const minY = this.modelBounds.minY * scale + offsetY;
    const maxY = this.modelBounds.maxY * scale + offsetY;
    const height = Math.max(0.85, maxY - minY);
    const headY = this.modelBounds.headY * scale + offsetY;
    const hipsY = this.modelBounds.hipsY * scale + offsetY;

    let targetY = headY * 0.88;
    let cameraY = headY * 0.92;
    let distance = 2.0;

    if (framing === "full-body") {
      // Smart frustum-aware full-body framing: fits 100% of height AND width cleanly on any screen!
      distance = Math.max(1.78, this.computeSafeFitDistance(0.76 * scale, height, 1.11));
      targetY = minY + height * 0.485;
      cameraY = minY + height * 0.505;
    } else if (framing === "medium") {
      const upperSpan = Math.max(0.58, maxY - hipsY * 0.84);
      distance = Math.max(1.28, this.computeSafeFitDistance(0.68 * scale, upperSpan, 1.16));
      targetY = hipsY + (headY - hipsY) * 0.62;
      cameraY = targetY + 0.05;
    } else {
      const headSpan = Math.max(0.34, height * 0.27);
      distance = Math.max(0.88, this.computeSafeFitDistance(0.46 * scale, headSpan, 1.28));
      targetY = headY - 0.02;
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

    // Dedicated procedural Wireframe Energy Orb character ("ORBX", 0 MB!)
    if (url === "procedural://orb") {
      this.disposeCurrentVrm();
      this.isOrbCharacter = true;
      this.accessoriesRig.setOrbCharacterMode(true);
      this.accessoriesRig.applyConfig(this.wardrobe, this.hologramEnabled);
      this.furnitureRig.setAccentColor(this.wardrobe.accentColor);
      this.inactivitySec = 0;
      this.activityTimer = 0;
      this.capsulePosX = 0;
      this.targetCapsulePosX = 0;
      this.enterProgress = 1;
      this.sitBlend = 0;
      this.bedBlend = 0;
      this.setIdleActivity("present");
      this.applyFraming(this.appearance.cameraFraming, true);
      this.callbacks.onLoaded?.({
        title: "ORBX",
        vrmVersion: "1.0",
        expressions: [],
        detectedMeshes: [],
      });
      return;
    }

    // Dedicated Procedural 3D Layered Fashion Doll ("Vivi Doll 3D", 0 MB instant load!)
    if (url === "procedural://fashion-doll") {
      this.disposeCurrentVrm();
      this.isOrbCharacter = false;
      this.isFashionDoll = true;
      this.accessoriesRig.clearVrmAttachments();

      const doll = new VrmFashionDollRig();
      doll.setPcLayerPreviewMode(this.pcLayerPreviewMode);
      doll.applyWardrobe(this.wardrobe);
      this.fashionDoll = doll;

      this.vrmRootGroup.scale.setScalar(1);
      this.vrmRootGroup.position.set(0, 0, 0);
      this.vrmRootGroup.rotation.set(0, 0, 0);
      this.vrmRootGroup.add(doll.root);

      this.modelBounds = { minY: 0, maxY: 1.67, headY: 1.45, hipsY: 0.835 };
      this.furnitureRig.calibrateForAvatar(
        this.modelBounds.hipsY,
        this.modelBounds.maxY - this.modelBounds.minY,
      );
      this.furnitureRig.setAccentColor(this.wardrobe.accentColor);
      this.furnitureRig.setLanguage(this.language);
      this.accessoriesRig.applyConfig(
        this.batterySaverMode ? { ...this.wardrobe, holoCubes: false } : this.wardrobe,
        this.hologramEnabled,
      );

      this.applyAppearance(this.appearance);
      this.applyFraming(this.appearance.cameraFraming, true);

      this.inactivitySec = 0;
      this.napDoneThisCycle = false;
      this.activityTimer = 0;
      this.capsulePosX = 0;
      this.targetCapsulePosX = 0;
      this.sitBlend = 0;
      this.bedBlend = 0;
      this.pcBlend = 0;
      this.signBlend = 0;
      this.tapBlend = 0;
      this.poutBlend = 0;
      this.enterProgress = 1;
      this.nextActivityAt = 5.2 + Math.random() * 2.5;
      this.setIdleActivity("present");

      this.callbacks.onLoaded?.({
        title: "Vivi Doll 3D",
        vrmVersion: "procedural",
        expressions: ["neutral", "happy", "angry", "sad", "surprised", "relaxed"],
        detectedMeshes: [],
      });
      return;
    }

    try {
      const gltf = await this.loader.loadAsync(url);
      if (this.disposed || token !== this.loadToken) return;

      const nextVrm = gltf.userData.vrm as VRM | undefined;
      if (!nextVrm) {
        throw new Error("Invalid VRM file: missing VRM extension");
      }

      this.disposeCurrentVrm();
      this.isOrbCharacter = false;
      this.accessoriesRig.setOrbCharacterMode(false);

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
      this.enhanceVrmVisualQuality(nextVrm);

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
      this.calibrateBoneSigns(nextVrm);
      this.furnitureRig.calibrateForAvatar(
        this.modelBounds.hipsY,
        this.modelBounds.maxY - this.modelBounds.minY,
      );
      this.furnitureRig.setAccentColor(this.wardrobe.accentColor);
      this.furnitureRig.setLanguage(this.language);

      const snap = snapshotVrmWardrobe(nextVrm);
      this.materialSnapshots = snap.materials;
      this.accessoriesRig.attachToVrm(nextVrm, this.modelBounds.headY);
      applyWardrobeToVrm(nextVrm, this.materialSnapshots, this.wardrobe);
      this.accessoriesRig.applyConfig(
        this.batterySaverMode ? { ...this.wardrobe, holoCubes: false } : this.wardrobe,
        this.hologramEnabled,
      );

      this.applyAppearance(this.appearance);
      this.applyFraming(this.appearance.cameraFraming, true);

      // Start dead-center with subtle materialization so framing is always perfectly aligned!
      this.inactivitySec = 0;
      this.napDoneThisCycle = false;
      this.activityTimer = 0;
      this.capsulePosX = 0;
      this.targetCapsulePosX = 0;
      this.sitBlend = 0;
      this.bedBlend = 0;
      this.pcBlend = 0;
      this.signBlend = 0;
      this.tapBlend = 0;
      this.poutBlend = 0;
      this.enterProgress = this.idleLife.enabled ? 0.15 : 1;
      this.nextActivityAt = 4.6 + Math.random() * 2.4;
      this.setIdleActivity(this.idleLife.enabled ? "entering" : "present");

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

  /**
   * Eliminates anime VRM texture & cutout jaggies on both mobile and desktop:
   * - Forces trilinear mipmapping + anisotropic filtering (up to 8x) on all VRM textures
   * - Enables WebGL2 hardware alphaToCoverage on alpha-tested hair/cloth cutouts (protecting eyes/face)
   */
  private enhanceVrmVisualQuality(vrm: VRM): void {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const seenMats = new Set<THREE.Material>();
    const seenTex = new Set<THREE.Texture>();

    const upgradeTexture = (tex: unknown) => {
      if (!(tex instanceof THREE.Texture) || seenTex.has(tex)) return;
      seenTex.add(tex);
      tex.anisotropy = Math.max(tex.anisotropy || 1, maxAniso);
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
    };

    vrm.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const rawMat of mats) {
        if (!rawMat || seenMats.has(rawMat)) continue;
        seenMats.add(rawMat);
        const rec = rawMat as unknown as Record<string, unknown>;
        upgradeTexture(rec.map);
        upgradeTexture(rec.shadeMultiplyTexture);
        upgradeTexture(rec.emissiveMap);
        upgradeTexture(rec.normalMap);
        upgradeTexture(rec.matcapTexture);
        if (rawMat instanceof THREE.ShaderMaterial && rawMat.uniforms) {
          for (const uniform of Object.values(rawMat.uniforms)) {
            upgradeTexture(uniform?.value);
          }
        }

        const name = `${rawMat.name || ""} ${obj.name || ""}`.toLowerCase();
        const isSensitiveFace = /eye|iris|sclera|face|mouth|brow|lash|tooth|teeth/.test(name);
        if (isWebGL2 && !isSensitiveFace && rawMat.alphaTest > 0 && !rawMat.transparent) {
          rawMat.alphaToCoverage = true;
          rawMat.needsUpdate = true;
        }
      }
    });
  }

  /**
   * Mathematically probes the loaded VRM's normalized arm bones so outward abduction
   * and forward arm/elbow lifts are 100% accurate on EVERY VRM 0.x and VRM 1.0 model.
   */
  private calibrateBoneSigns(vrm: VRM): void {
    const isVrm0 = vrm.meta?.metaVersion === "0";
    this.armOutSign = isVrm0 ? -1 : 1;
    this.armForwardSign = isVrm0 ? 1 : -1;
    this.elbowForwardSign = isVrm0 ? 1 : -1;

    const lUpper = vrm.humanoid?.getNormalizedBoneNode("leftUpperArm");
    const lLower = vrm.humanoid?.getNormalizedBoneNode("leftLowerArm");
    const lHand = vrm.humanoid?.getNormalizedBoneNode("leftHand") ?? lLower;
    if (!lUpper || !lHand) return;

    const savedUpper = lUpper.rotation.clone();
    const savedLower = lLower ? lLower.rotation.clone() : null;
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();

    vrm.scene.updateMatrixWorld(true);
    lHand.getWorldPosition(p0);

    // Probe +Z on leftUpperArm: lifting hand UP (+Y) = outward away from torso/dress!
    lUpper.rotation.z = savedUpper.z + 0.28;
    vrm.scene.updateMatrixWorld(true);
    lHand.getWorldPosition(p1);
    if (Math.abs(p1.y - p0.y) > 0.005) {
      this.armOutSign = p1.y > p0.y ? 1 : -1;
    }

    // Probe +Y on leftUpperArm in T-pose: swings arm horizontally FORWARD (+Z world) toward camera/keyboard!
    lUpper.rotation.set(0, 0, 0);
    vrm.scene.updateMatrixWorld(true);
    lHand.getWorldPosition(p0);
    lUpper.rotation.y = 0.38;
    vrm.scene.updateMatrixWorld(true);
    lHand.getWorldPosition(p1);
    if (Math.abs(p1.z - p0.z) > 0.005) {
      this.armForwardSign = p1.z > p0.z ? 1 : -1;
    }

    // Probe +Y on leftLowerArm in T-pose: bends forearm FORWARD (+Z world) cleanly!
    if (lLower && savedLower) {
      lUpper.rotation.set(0, 0, 0);
      lLower.rotation.set(0, 0, 0);
      vrm.scene.updateMatrixWorld(true);
      lHand.getWorldPosition(p0);
      lLower.rotation.y = 0.45;
      vrm.scene.updateMatrixWorld(true);
      lHand.getWorldPosition(p1);
      if (Math.abs(p1.z - p0.z) > 0.005) {
        this.elbowForwardSign = p1.z > p0.z ? 1 : -1;
      }
      lLower.rotation.copy(savedLower);
    }

    lUpper.rotation.copy(savedUpper);
    vrm.scene.updateMatrixWorld(true);
  }

  private measureVrmBounds(vrm: VRM): void {
    // Measure visible mesh bounds cleanly and auto-center X & ground Y so avatar is NEVER off-center!
    const box = new THREE.Box3();
    vrm.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        box.expandByObject(obj);
      }
    });
    if (box.isEmpty()) {
      box.setFromObject(vrm.scene);
    }

    const hipsNode = vrm.humanoid?.getNormalizedBoneNode("hips");
    const hipsPos = new THREE.Vector3();
    let centerX = Number.isFinite(box.min.x) && Number.isFinite(box.max.x)
      ? (box.min.x + box.max.x) * 0.5
      : 0;
    if (hipsNode) {
      hipsNode.getWorldPosition(hipsPos);
      if (Number.isFinite(hipsPos.x)) {
        // Prefer hips centerline so asymmetrical hair/accessories never shift body off-center
        centerX = hipsPos.x;
      }
    }
    const groundY = Number.isFinite(box.min.y) ? box.min.y : 0;
    vrm.scene.position.x -= centerX;
    vrm.scene.position.y -= groundY;
    vrm.scene.updateMatrixWorld(true);

    // Re-measure after exact centering & grounding
    const centeredBox = new THREE.Box3();
    vrm.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.visible) {
        centeredBox.expandByObject(obj);
      }
    });
    if (centeredBox.isEmpty()) centeredBox.setFromObject(vrm.scene);

    const headNode = vrm.humanoid?.getNormalizedBoneNode("head");
    const headPos = new THREE.Vector3();
    let headY = 1.4;
    if (headNode) {
      headNode.getWorldPosition(headPos);
      if (Number.isFinite(headPos.y) && headPos.y > 0.4) {
        headY = headPos.y;
      }
    }

    let hipsY = 0.78;
    if (hipsNode) {
      hipsNode.getWorldPosition(hipsPos);
      if (Number.isFinite(hipsPos.y) && hipsPos.y > 0.2) {
        hipsY = hipsPos.y;
      }
    }

    const minY = 0;
    const rawMaxY = Number.isFinite(centeredBox.max.y) ? centeredBox.max.y : headY + 0.22;
    // Clamp outlier bounds (e.g. stray invisible colliders) so framing stays tight to head crown
    const maxY = Math.max(headY + 0.16, Math.min(rawMaxY, headY + 0.32));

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

  private emitProactiveCallout(activity: IdleActivity, emotion: EmotionTag): void {
    if (this.idleLife.idlePersonality !== "proactive") return;
    const now = Date.now();
    if (now - this.lastCalloutAt < 58_000) return;
    this.lastCalloutAt = now;

    const pt = this.language === "pt-BR";
    let text = pt ? "Oi! Estou aqui, vamos conversar?" : "Hey! I'm right here, let's chat?";
    if (activity === "tapping_glass") {
      text = pt
        ? "Toc, toc! Ei, tá aí? Fala comigo!"
        : "Knock, knock! Hey, are you there? Talk to me!";
    } else if (activity === "pouting") {
      text =
        emotion === "sad"
          ? pt
            ? "Poxa... faz tempo que você não fala comigo..."
            : "Aww... you haven't talked to me in a while..."
          : pt
            ? "Ei! Não me deixa aqui falando sozinha não!"
            : "Hey! Don't ignore me over here!";
    } else if (activity === "gaming_pc") {
      text = pt
        ? "Tô jogando um pouquinho no PC enquanto você não me chama!"
        : "Playing a quick game on my PC while waiting for you!";
    }
    this.callbacks.onProactiveCallout?.({ text, emotion, activity });
  }

  private updateIdleLifeAndTracking(delta: number, elapsed: number): void {
    const trackingActive = this.idleLife.trackingMode !== "off";
    const followX = trackingActive
      ? clamp(this.userPosX * (this.idleLife.trackingStrength || 1), -1, 1)
      : 0;
    const safeRoamX = this.getSafeRoamLimitX();
    const isProactive = (this.idleLife.idlePersonality ?? "proactive") === "proactive";

    if (this.enterProgress < 1) {
      this.enterProgress = Math.min(1, this.enterProgress + delta * 1.15);
    }

    const canRunAutonomousLife =
      this.idleLife.enabled &&
      !this.isOrbCharacter &&
      (this.state === "idle" || (this.state === "listening" && this.userMicEnergy < 0.18));

    if (canRunAutonomousLife) {
      this.activityTimer += delta;

      if (this.idleActivity === "entering") {
        this.targetCapsulePosX = clamp(followX * 0.12, -safeRoamX, safeRoamX);
        if (this.enterProgress >= 0.98) {
          this.activityTimer = 0;
          this.nextActivityAt = 4.2 + Math.random() * 2.5;
          this.setIdleActivity("present");
        }
      } else if (this.idleActivity === "sleeping") {
        // Non-infinite sleep: after ~50s on the cozy 3D bed she autonomously wakes up, stretches & moves again!
        this.targetCapsulePosX = 0;
        if (this.activityTimer > 50) {
          this.inactivitySec = 0;
          this.napDoneThisCycle = false;
          this.activityTimer = 0;
          this.setIdleActivity("stretching");
          this.playClip("relax", 0.35, true);
        }
      } else if (this.idleActivity === "napping") {
        // Quick standing/drowsy nap ("cochilo"): wakes up on her own after ~13s to move around!
        this.inactivitySec += delta;
        this.targetCapsulePosX = 0;
        if (this.activityTimer > 13) {
          this.napDoneThisCycle = true;
          this.activityTimer = 0;
          this.nextActivityAt = 4.5 + Math.random() * 2.5;
          this.setIdleActivity("stretching");
          this.playClip("relax", 0.35, true);
        }
      } else {
        this.inactivitySec += delta;
        const sleepAt = this.idleLife.sleepAfterSec;
        const napAt = this.idleLife.napAfterSec;

        if (sleepAt > 0 && this.inactivitySec >= sleepAt) {
          this.targetCapsulePosX = 0;
          this.activityTimer = 0;
          this.setIdleActivity("sleeping");
          this.playClip("idle", 0.45);
        } else if (
          napAt > 0 &&
          !this.napDoneThisCycle &&
          this.inactivitySec >= napAt &&
          (sleepAt === 0 || this.inactivitySec < sleepAt - 12)
        ) {
          this.targetCapsulePosX = 0;
          this.activityTimer = 0;
          this.setIdleActivity("napping");
          this.playClip("idle", 0.45);
        } else if (this.idleActivity === "sitting" || this.idleActivity === "gaming_pc") {
          this.targetCapsulePosX = 0;
          if (this.activityTimer > (this.idleActivity === "gaming_pc" ? 16 : 12.5)) {
            this.activityTimer = 0;
            this.nextActivityAt = 4.2 + Math.random() * 2.8;
            this.setIdleActivity("present");
          }
        } else if (
          this.idleActivity === "sign_talk" ||
          this.idleActivity === "tapping_glass" ||
          this.idleActivity === "pouting"
        ) {
          this.targetCapsulePosX = 0;
          const dur = this.idleActivity === "tapping_glass" ? 6.5 : 9.5;
          if (this.activityTimer > dur) {
            this.activityTimer = 0;
            this.nextActivityAt = 4.2 + Math.random() * 2.8;
            this.setIdleActivity("present");
          }
        } else if (this.idleActivity === "roaming") {
          if (Math.abs(this.capsulePosX - this.targetCapsulePosX) < 0.025 || this.activityTimer > 4.6) {
            this.activityTimer = 0;
            this.nextActivityAt = 3.8 + Math.random() * 2.5;
            this.setIdleActivity("curious");
          }
        } else if (this.idleActivity === "stretching") {
          if (this.activityTimer > 3.2) {
            this.activityTimer = 0;
            this.nextActivityAt = 4.2 + Math.random() * 2.8;
            this.setIdleActivity("present");
          }
        } else if (this.idleActivity === "curious") {
          this.targetCapsulePosX = clamp(followX * 0.12, -safeRoamX, safeRoamX);
          if (this.activityTimer > 3.2) {
            this.activityTimer = 0;
            this.nextActivityAt = 4.2 + Math.random() * 2.8;
            this.setIdleActivity("present");
          }
        } else {
          // "present": rich varied mini-life cycle (walk, chair, gaming PC, sign, glass tap, pout, stretch)
          this.targetCapsulePosX = clamp(followX * 0.14, -safeRoamX, safeRoamX);
          if (this.activityTimer >= this.nextActivityAt) {
            this.activityTimer = 0;
            const roll = Math.random();
            if (roll < 0.24) {
              const side = this.capsulePosX >= 0 ? -1 : 1;
              this.targetCapsulePosX = side * safeRoamX * (0.72 + Math.random() * 0.25);
              this.setIdleActivity("roaming");
            } else if (roll < 0.42) {
              this.targetCapsulePosX = 0;
              this.setIdleActivity("sitting");
              this.playClip("idle", 0.4);
            } else if (roll < 0.60) {
              this.targetCapsulePosX = 0;
              this.setIdleActivity("gaming_pc");
              this.playClip("idle", 0.4);
              if (isProactive && this.inactivitySec > 20) {
                this.emitProactiveCallout("gaming_pc", "happy");
              }
            } else if (isProactive && roll < 0.74) {
              this.targetCapsulePosX = 0;
              this.setIdleActivity("sign_talk");
              this.playClip("idle", 0.35);
              this.emitProactiveCallout("sign_talk", "happy");
            } else if (isProactive && roll < 0.85) {
              this.targetCapsulePosX = 0;
              this.setIdleActivity("tapping_glass");
              this.playClip("idle", 0.35);
              this.emitProactiveCallout("tapping_glass", "surprised");
            } else if (isProactive && roll < 0.93) {
              this.targetCapsulePosX = 0;
              this.poutMood = Math.random() < 0.55 ? "angry" : "sad";
              this.setIdleActivity("pouting");
              this.playClip("idle", 0.35);
              this.emitProactiveCallout("pouting", this.poutMood);
            } else {
              this.setIdleActivity("stretching");
              this.playClip("relax", 0.35, true);
            }
          }
        }
      }
    } else {
      this.targetCapsulePosX = clamp(followX * 0.14, -safeRoamX, safeRoamX);
      if (this.idleActivity === "entering" && this.enterProgress >= 0.98) {
        this.setIdleActivity("present");
      }
    }

    // Always clamp horizontal target inside visible frustum so she NEVER walks off-screen!
    this.targetCapsulePosX = clamp(this.targetCapsulePosX, -safeRoamX, safeRoamX);

    // Update sliding 3D Chair, Bed, Gaming PC Desk & "Fale comigo!" Sign
    const wantChair = this.idleActivity === "sitting" && !this.isOrbCharacter;
    const wantPcDesk = this.idleActivity === "gaming_pc" && !this.isOrbCharacter;
    const wantBed = this.idleActivity === "sleeping" && !this.isOrbCharacter;
    const wantSign = this.idleActivity === "sign_talk" && !this.isOrbCharacter;
    const wantTap = this.idleActivity === "tapping_glass" && !this.isOrbCharacter;
    const wantPout = this.idleActivity === "pouting" && !this.isOrbCharacter;

    const { chairSlide, bedSlide, pcSlide, signSlide } = this.furnitureRig.update(
      delta,
      elapsed,
      wantChair,
      wantBed,
      wantPcDesk,
      wantSign,
      this.hologramEnabled,
      this.modelBounds.headY,
      this.capsulePosX,
    );

    const kPose = 1 - Math.exp(-5.5 * delta);
    const sitTarget = (wantChair || wantPcDesk) && chairSlide > 0.5 ? 1 : 0;
    const pcTarget = wantPcDesk && pcSlide > 0.5 ? 1 : 0;
    const bedTarget = wantBed && bedSlide > 0.5 ? 1 : 0;
    const signTarget = wantSign && signSlide > 0.3 ? 1 : 0;
    const tapTarget = wantTap ? 1 : 0;
    const poutTarget = wantPout ? 1 : 0;

    this.sitBlend += (sitTarget - this.sitBlend) * kPose;
    this.pcBlend += (pcTarget - this.pcBlend) * kPose;
    this.bedBlend += (bedTarget - this.bedBlend) * kPose;
    this.signBlend += (signTarget - this.signBlend) * kPose;
    this.tapBlend += (tapTarget - this.tapBlend) * kPose;
    this.poutBlend += (poutTarget - this.poutBlend) * kPose;

    if (this.sitBlend < 0.005 && sitTarget === 0) this.sitBlend = 0;
    if (this.pcBlend < 0.005 && pcTarget === 0) this.pcBlend = 0;
    if (this.bedBlend < 0.005 && bedTarget === 0) this.bedBlend = 0;
    if (this.signBlend < 0.005 && signTarget === 0) this.signBlend = 0;
    if (this.tapBlend < 0.005 && tapTarget === 0) this.tapBlend = 0;
    if (this.poutBlend < 0.005 && poutTarget === 0) this.poutBlend = 0;

    // Move horizontally inside visible frustum with natural walking speed
    const dx = this.targetCapsulePosX - this.capsulePosX;
    const isWalkingMode =
      (this.idleActivity === "entering" || this.idleActivity === "roaming") &&
      this.sitBlend < 0.1 &&
      this.bedBlend < 0.1;
    const maxStep = (isWalkingMode ? 0.36 : 0.48) * delta;
    const step = clamp(dx, -maxStep, maxStep);
    this.capsulePosX = clamp(this.capsulePosX + step, -safeRoamX, safeRoamX);

    const vel = delta > 0.0001 ? Math.abs(step / delta) : 0;
    const targetWalkNorm = isWalkingMode ? clamp(vel / 0.24, 0, 1) : clamp(vel / 0.36, 0, 0.45);
    this.walkSpeedNorm += (targetWalkNorm - this.walkSpeedNorm) * (1 - Math.exp(-8 * delta));
    if (this.walkSpeedNorm > 0.02) {
      this.walkPhase += delta * (5.8 + this.walkSpeedNorm * 2.6);
    }

    let targetYaw = followX * 0.4;
    if (
      this.idleActivity === "sleeping" ||
      this.idleActivity === "napping" ||
      this.idleActivity === "sitting" ||
      this.idleActivity === "gaming_pc" ||
      this.idleActivity === "sign_talk" ||
      this.idleActivity === "tapping_glass"
    ) {
      targetYaw = this.idleActivity === "gaming_pc" ? -0.14 : 0;
    } else if (this.idleActivity === "pouting") {
      targetYaw = 0.26;
    } else if (isWalkingMode && Math.abs(dx) > 0.03) {
      targetYaw = Math.sign(dx) * 0.44;
    }
    this.capsuleYawRad += (targetYaw - this.capsuleYawRad) * (1 - Math.exp(-5.5 * delta));

    // Compose root transform: standing/roaming + chair/PC sit lowering + horizontal side-profile bed recline!
    const baseScale = clamp(this.appearance.avatarScale || 1, 0.65, 1.4);
    const enterEase = 1 - Math.pow(1 - this.enterProgress, 3);
    const baseOffsetY = clamp(this.appearance.verticalOffset || 0, -0.45, 0.45);
    const walkBob =
      Math.abs(Math.sin(this.walkPhase)) *
      0.016 *
      this.walkSpeedNorm *
      (1 - this.sitBlend) *
      (1 - this.bedBlend);
    const baseRotY = THREE.MathUtils.degToRad(clamp(this.appearance.rotationYDeg || 0, -60, 60));

    // Chair seat vertical drop (hips rest cleanly on cushion)
    const sitDropY =
      -Math.max(0.12, this.modelBounds.hipsY - this.furnitureRig.getSeatHeight() - 0.055) *
      this.sitBlend;
    const sitShiftZ = 0.03 * this.sitBlend + 0.16 * this.tapBlend;

    // Horizontal Side-Profile 3D Bed Recline:
    // rotateZ(+PI/2) puts her head cleanly on the puffy pillow (-X left) and legs tucked into duvet (+X right)!
    const bedHeight = this.modelBounds.maxY - this.modelBounds.minY;
    const bedScale = Math.max(0.82, Math.min(1.14, bedHeight / 1.44));
    const headLocalDist = this.modelBounds.headY * baseScale;
    const bedPosX = clamp(-0.54 * bedScale + headLocalDist, 0.42, 0.92);
    const bedPosY = this.furnitureRig.getBedSurfaceY() + 0.055;
    const bedPosZ = 0.01;

    const finalX = this.capsulePosX * (1 - this.bedBlend) + bedPosX * this.bedBlend;
    const finalY =
      (baseOffsetY + walkBob + sitDropY) * (1 - this.bedBlend) + bedPosY * this.bedBlend;
    const finalZ = sitShiftZ * (1 - this.bedBlend) + bedPosZ * this.bedBlend;

    this.vrmRootGroup.scale.setScalar(baseScale * (0.92 + 0.08 * enterEase));
    this.vrmRootGroup.position.set(finalX, finalY, finalZ);
    this.vrmRootGroup.rotation.set(
      -0.22 * this.bedBlend,
      (baseRotY + this.capsuleYawRad) * (1 - this.bedBlend),
      (Math.PI / 2) * this.bedBlend,
    );

    // Frustum-Aware Smart Auto-Framing: guarantees 100% of avatar + bed/PC desk/sign NEVER clip off-screen!
    if (!this.cameraAnimating && !this.userDraggingCamera && !this.userOrbited) {
      const kCam = 1 - Math.exp(-4.2 * delta);

      const bedFitDist = Math.max(
        2.25,
        this.computeSafeFitDistance(1.88 * bedScale, 1.04 * bedScale, 1.14),
      );
      const pcFitDist = Math.max(
        this.baseCameraPos.z,
        this.computeSafeFitDistance(1.26, bedHeight, 1.16),
      );
      const signFitDist = Math.max(
        this.baseCameraPos.z,
        this.computeSafeFitDistance(1.28, bedHeight, 1.15),
      );

      let desiredZ = this.baseCameraPos.z;
      let desiredY = this.baseCameraPos.y;
      let desiredTargetY = this.baseTargetPos.y;
      let desiredTargetX = this.capsulePosX * 0.22;
      let desiredCamX =
        this.baseCameraPos.x +
        (trackingActive && this.idleActivity !== "sleeping" && this.idleActivity !== "napping"
          ? followX * 0.1
          : 0);

      if (bedSlide > 0.01) {
        desiredZ = desiredZ * (1 - bedSlide) + bedFitDist * bedSlide;
        desiredY = desiredY * (1 - bedSlide) + (0.62 + bedFitDist * 0.14) * bedSlide;
        desiredTargetY = desiredTargetY * (1 - bedSlide) + 0.34 * bedSlide;
        desiredTargetX = desiredTargetX * (1 - bedSlide);
        desiredCamX = desiredCamX * (1 - bedSlide);
      } else if (pcSlide > 0.01) {
        desiredZ = desiredZ * (1 - pcSlide) + pcFitDist * pcSlide;
        desiredCamX = desiredCamX * (1 - pcSlide) + 0.14 * pcSlide;
        desiredTargetX = desiredTargetX * (1 - pcSlide) + 0.1 * pcSlide;
      } else if (signSlide > 0.01) {
        desiredZ = desiredZ * (1 - signSlide) + signFitDist * signSlide;
        desiredTargetX = desiredTargetX * (1 - signSlide) + 0.16 * signSlide;
        desiredCamX = desiredCamX * (1 - signSlide) + 0.16 * signSlide;
      }

      this.camera.position.x += (desiredCamX - this.camera.position.x) * kCam;
      this.camera.position.y += (desiredY - this.camera.position.y) * kCam;
      this.camera.position.z += (desiredZ - this.camera.position.z) * kCam;
      this.controls.target.x += (desiredTargetX - this.controls.target.x) * kCam;
      this.controls.target.y += (desiredTargetY - this.controls.target.y) * kCam;
      this.controls.target.z += (this.baseTargetPos.z - this.controls.target.z) * kCam;
    }
  }

  private updateBlink(delta: number): void {
    const mgr = this.vrm?.expressionManager;
    if (!mgr) return;

    // Guarantee eyes stay crisp & open when awake — close smoothly ONLY during napping or deep sleeping
    const isRestingEyes = this.idleActivity === "sleeping" || this.idleActivity === "napping";
    const targetSleepBlink = isRestingEyes ? 1 : 0;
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

    const resting = this.idleActivity === "sleeping" || this.idleActivity === "napping";
    const trackingActive = this.idleLife.trackingMode !== "off" && !resting;
    const followX = trackingActive ? this.userPosX * (this.idleLife.trackingStrength || 1) * 0.32 : 0;
    const followY = trackingActive ? this.userPosY * 0.12 : 0;

    const desired = new THREE.Vector3(
      clamp(this.capsulePosX + followX + this.saccadeOffset.x, -0.35, 0.35),
      clamp(
        headWorldY +
          (resting ? -0.16 : followY) +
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
    const napping = this.idleActivity === "napping";
    const resting = sleeping || napping;
    const curious = this.idleActivity === "curious";
    const isVrm0 = this.vrm.meta?.metaVersion === "0";
    const sitSign = isVrm0 ? 1 : -1;
    const trackingActive = this.idleLife.trackingMode !== "off" && !resting;
    const followX = trackingActive
      ? clamp(this.userPosX * (this.idleLife.trackingStrength || 1), -1, 1)
      : 0;
    const followY = trackingActive ? clamp(this.userPosY, -0.8, 0.8) : 0;

    const breathFreq = resting ? 0.95 : 1.75;
    const breathAmp = resting ? 0.032 : 0.02;
    const breath = Math.sin(elapsed * breathFreq) * breathAmp;
    const sway = Math.sin(elapsed * 0.65) * (resting ? 0.008 : 0.015);

    this.applyBoundedBoneOffset(
      "chest",
      {
        x: breath + this.beatPulse * 0.05 + (napping ? 0.08 : sleeping ? 0.02 : curious ? 0.045 : 0),
        y: followX * 0.05,
        z: 0,
      },
      delta,
      { x: 0.24, y: 0.22, z: 0.16 },
    );

    this.applyBoundedBoneOffset(
      "spine",
      {
        x: napping ? 0.05 : 0,
        y: Math.sin(elapsed * 0.42) * 0.014 + followX * 0.06,
        z: sway * (1 - this.bedBlend),
      },
      delta,
      { x: 0.22, y: 0.22, z: 0.16 },
    );

    const headTarget: BoneEulerOffset = { x: 0, y: 0, z: 0 };
    if (napping) {
      headTarget.x = 0.24 + Math.sin(elapsed * 1.1) * 0.035;
      headTarget.y = 0;
      headTarget.z = 0.09;
    } else if (sleeping) {
      headTarget.x = 0.04 + Math.sin(elapsed * 0.85) * 0.015;
      headTarget.y = 0;
      headTarget.z = -0.05;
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
      x: 0.34,
      y: 0.42,
      z: 0.18,
    });

    this.applyBoundedBoneOffset(
      "neck",
      {
        x: napping ? 0.09 : 0,
        y: (this.state === "idle" && !resting ? Math.sin(elapsed * 0.85) * 0.014 : 0) + followX * 0.08,
        z: 0,
      },
      delta,
      { x: 0.2, y: 0.24, z: 0.14 },
    );

    const allowClearancePose =
      this.activeClipId !== "clapping" && this.activeClipId !== "surprised";
    const armOut = this.armOutSign;
    const armFwd = this.armForwardSign;
    const elbowFwd = this.elbowForwardSign;

    // 1. Seated on 3D Chair OR playing at 3D Gaming PC Desk
    if (this.sitBlend > 0.01) {
      const thighPitch = sitSign * 1.38 * this.sitBlend;
      const kneeBase = -sitSign * 1.42 * this.sitBlend;
      const kickL = sitSign * Math.sin(elapsed * 2.1) * 0.08 * this.sitBlend * (1 - this.pcBlend * 0.6);
      const kickR = sitSign * Math.sin(elapsed * 2.1 + Math.PI) * 0.08 * this.sitBlend * (1 - this.pcBlend * 0.6);
      const typeL = Math.sin(elapsed * 11.5) * 0.08 * this.pcBlend;
      const typeR = Math.sin(elapsed * 11.5 + 1.9) * 0.08 * this.pcBlend;

      this.applyBoundedBoneOffset("leftUpperLeg", { x: thighPitch, y: 0, z: 0.06 * this.sitBlend }, delta, {
        x: 1.7,
        y: 0.4,
        z: 0.4,
      });
      this.applyBoundedBoneOffset("rightUpperLeg", { x: thighPitch, y: 0, z: -0.06 * this.sitBlend }, delta, {
        x: 1.7,
        y: 0.4,
        z: 0.4,
      });
      this.applyBoundedBoneOffset("leftLowerLeg", { x: kneeBase + kickL, y: 0, z: 0 }, delta, {
        x: 1.8,
        y: 0.3,
        z: 0.3,
      });
      this.applyBoundedBoneOffset("rightLowerLeg", { x: kneeBase + kickR, y: 0, z: 0 }, delta, {
        x: 1.8,
        y: 0.3,
        z: 0.3,
      });
      this.applyBoundedBoneOffset(
        "leftUpperArm",
        {
          x: 0,
          y: armFwd * (0.28 * this.sitBlend + 0.72 * this.pcBlend),
          z: armOut * (0.18 * this.sitBlend + 0.34 * this.pcBlend + typeL * 0.25),
        },
        delta,
        { x: 1.6, y: 1.5, z: 1.6 },
      );
      this.applyBoundedBoneOffset(
        "rightUpperArm",
        {
          x: 0,
          y: -armFwd * (0.28 * this.sitBlend + 0.72 * this.pcBlend),
          z: -armOut * (0.18 * this.sitBlend + 0.34 * this.pcBlend + typeR * 0.25),
        },
        delta,
        { x: 1.6, y: 1.5, z: 1.6 },
      );
      this.applyBoundedBoneOffset(
        "leftLowerArm",
        { x: 0, y: elbowFwd * (0.24 * this.sitBlend + 0.62 * this.pcBlend + typeL), z: 0 },
        delta,
        { x: 1.2, y: 1.5, z: 0.8 },
      );
      this.applyBoundedBoneOffset(
        "rightLowerArm",
        { x: 0, y: -elbowFwd * (0.24 * this.sitBlend + 0.62 * this.pcBlend + typeR), z: 0 },
        delta,
        { x: 1.2, y: 1.5, z: 0.8 },
      );
    } else if (this.bedBlend > 0.01) {
      // 2. Cozy horizontal sleeping pose on 3D bed (snuggled warmly under the duvet!)
      const cozyThigh = sitSign * 0.05 * this.bedBlend;
      const cozyKnee = -sitSign * 0.08 * this.bedBlend;
      this.applyBoundedBoneOffset("leftUpperLeg", { x: cozyThigh, y: 0, z: 0 }, delta, {
        x: 1.0,
        y: 0.3,
        z: 0.3,
      });
      this.applyBoundedBoneOffset("rightUpperLeg", { x: cozyThigh * 0.7, y: 0, z: 0 }, delta, {
        x: 1.0,
        y: 0.3,
        z: 0.3,
      });
      this.applyBoundedBoneOffset("leftLowerLeg", { x: cozyKnee, y: 0, z: 0 }, delta, {
        x: 1.0,
        y: 0.3,
        z: 0.3,
      });
      this.applyBoundedBoneOffset("rightLowerLeg", { x: cozyKnee * 0.7, y: 0, z: 0 }, delta, {
        x: 1.0,
        y: 0.3,
        z: 0.3,
      });
      this.applyBoundedBoneOffset(
        "leftUpperArm",
        { x: 0, y: armFwd * 0.25 * this.bedBlend, z: armOut * 0.08 * this.bedBlend },
        delta,
        { x: 1.5, y: 1.2, z: 1.5 },
      );
      this.applyBoundedBoneOffset(
        "rightUpperArm",
        { x: 0, y: -armFwd * 0.22 * this.bedBlend, z: -armOut * 0.08 * this.bedBlend },
        delta,
        { x: 1.5, y: 1.2, z: 1.5 },
      );
    } else if (allowClearancePose) {
      // 3. Standing / Walking / Sign / Glass Tap / Pouting — GUARANTEES arms NEVER clip into sleeves/dress!
      const isWalk = this.walkSpeedNorm > 0.015;
      const stride = isWalk ? Math.sin(this.walkPhase) * 0.28 * this.walkSpeedNorm : 0;
      const kneeL = isWalk ? Math.max(0, -Math.sin(this.walkPhase)) * 0.32 * this.walkSpeedNorm : 0;
      const kneeR = isWalk ? Math.max(0, Math.sin(this.walkPhase)) * 0.32 * this.walkSpeedNorm : 0;
      const armSwing = isWalk ? Math.sin(this.walkPhase) * 0.2 * this.walkSpeedNorm : 0;

      if (isWalk) {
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
      }

      // Natural outward shoulder clearance + living micro-sway so hands NEVER sink inside her clothes!
      const liveBreathArm = Math.sin(elapsed * 1.65) * 0.028;
      const liveElbowSway = Math.sin(elapsed * 1.15 + 0.7) * 0.035;
      const tapPulse = Math.max(0, Math.sin(elapsed * 7.2)) * 0.22 * this.tapBlend;
      const signWave = Math.sin(elapsed * 3.8) * 0.08 * this.signBlend;
      const poutFidget = Math.sin(elapsed * 2.8) * 0.04 * this.poutBlend;

      const leftArmZ =
        armOut * (0.28 + liveBreathArm + 0.14 * this.poutBlend);
      const rightArmZ =
        -armOut * (0.28 + liveBreathArm + 0.44 * this.signBlend + 0.56 * this.tapBlend + 0.14 * this.poutBlend);

      const leftArmY =
        armFwd * (0.1 + 0.42 * this.poutBlend + poutFidget) - armSwing * 0.5;
      const rightArmY =
        -armFwd * (0.1 + 0.55 * this.signBlend + 0.85 * this.tapBlend + 0.42 * this.poutBlend - poutFidget) + armSwing * 0.5;

      const leftElbowY =
        elbowFwd * (0.16 + liveElbowSway + 0.65 * this.poutBlend);
      const rightElbowY =
        -elbowFwd * (0.16 - liveElbowSway + 0.52 * this.signBlend + signWave + 0.35 * this.tapBlend + tapPulse + 0.65 * this.poutBlend);

      this.applyBoundedBoneOffset("leftUpperArm", { x: 0, y: leftArmY, z: leftArmZ }, delta, {
        x: 1.2,
        y: 1.5,
        z: 1.6,
      });
      this.applyBoundedBoneOffset("rightUpperArm", { x: 0, y: rightArmY, z: rightArmZ }, delta, {
        x: 1.2,
        y: 1.5,
        z: 1.6,
      });
      this.applyBoundedBoneOffset("leftLowerArm", { x: 0, y: leftElbowY, z: 0 }, delta, {
        x: 1.2,
        y: 1.5,
        z: 0.8,
      });
      this.applyBoundedBoneOffset("rightLowerArm", { x: 0, y: rightElbowY, z: 0 }, delta, {
        x: 1.2,
        y: 1.5,
        z: 0.8,
      });
    }
  }

  private updateExpressionsAndLipSync(delta: number): void {
    const visemes = this.analyzer.sampleVisemes(delta, this.state === "talking");
    const mgr = this.vrm?.expressionManager;
    if (!mgr) {
      let energy = 0;
      for (const v of VISEME_KEYS) energy = Math.max(energy, visemes[v]);
      this.lastVoiceEnergy = energy;
      return;
    }

    const effectiveEmotion: EmotionTag =
      this.idleActivity === "sleeping" || this.idleActivity === "napping"
        ? "relaxed"
        : this.idleActivity === "pouting"
          ? this.poutMood
          : this.idleActivity === "tapping_glass"
            ? "surprised"
            : this.idleActivity === "sign_talk" || this.idleActivity === "gaming_pc"
              ? "happy"
              : this.emotion;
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

    const damp = effectiveEmotion === "neutral" ? 1 : 0.72;
    let voiceEnergy = 0;
    for (const v of VISEME_KEYS) {
      const val = visemes[v] * damp;
      mgr.setValue(v, val);
      voiceEnergy = Math.max(voiceEnergy, val);
    }
    this.lastVoiceEnergy = voiceEnergy;
  }

  private getTargetFrameIntervalMs(): number {
    if (this.uiOccluded) {
      return 250; // 4 FPS while full modal covers screen (saves battery & keeps UI snappy)
    }
    const resting = this.idleActivity === "sleeping" || this.idleActivity === "napping";
    const calmIdle =
      this.idleActivity === "present" &&
      this.state === "idle" &&
      this.walkSpeedNorm < 0.02 &&
      !this.userDraggingCamera &&
      !this.cameraAnimating &&
      this.sitBlend < 0.01 &&
      this.bedBlend < 0.01;

    if (this.batterySaverMode) {
      if (resting) return 250; // 4 FPS sleeping (~92% GPU battery savings)
      if (calmIdle) return 100; // 10 FPS gentle breathing (~80% GPU savings)
      return 50; // 20 FPS talking / walking / moving (~60% GPU savings)
    }

    if (this.lowPowerMode) {
      if (resting) return 125; // 8 FPS sleeping on mobile
      return 32; // ~31 FPS active on mobile
    }

    if (this.compactOverlay && calmIdle) {
      return 33; // 30 FPS gentle desktop pet idle (low desktop GPU draw)
    }

    return 0; // Native 60 FPS desktop
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    if (this.paused) return;

    const nowMs = performance.now();
    const minInterval = this.getTargetFrameIntervalMs();
    if (minInterval > 0 && nowMs < this.lastRenderAt + minInterval) return;

    const delta = Math.min(0.08, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.updateCameraTransition(delta);
    this.updateIdleLifeAndTracking(delta, elapsed);
    this.clearPreviousProceduralOffsets();
    this.mixer?.update(delta);
    this.updateProceduralMotion(delta, elapsed);
    this.updateBlink(delta);
    this.updateLookAt(delta, elapsed);
    this.updateExpressionsAndLipSync(delta);

    if (this.fashionDoll) {
      const effectiveEmotion: EmotionTag =
        this.idleActivity === "sleeping" || this.idleActivity === "napping"
          ? "relaxed"
          : this.idleActivity === "pouting"
            ? this.poutMood
            : this.idleActivity === "tapping_glass"
              ? "surprised"
              : this.idleActivity === "sign_talk" || this.idleActivity === "gaming_pc"
                ? "happy"
                : this.emotion;
      const trackingActive =
        this.idleLife.trackingMode !== "off" &&
        this.idleActivity !== "sleeping" &&
        this.idleActivity !== "napping";
      this.fashionDoll.update({
        delta,
        elapsed,
        emotion: effectiveEmotion,
        idleActivity: this.idleActivity,
        sitBlend: this.sitBlend,
        pcBlend: this.pcBlend,
        bedBlend: this.bedBlend,
        signBlend: this.signBlend,
        tapBlend: this.tapBlend,
        poutBlend: this.poutBlend,
        walkPhase: this.walkPhase,
        walkSpeedNorm: this.walkSpeedNorm,
        mouthOpen: this.lastVoiceEnergy,
        lookX: trackingActive ? this.userPosX * (this.idleLife.trackingStrength || 1) : 0,
        lookY: trackingActive ? this.userPosY : 0,
        audioEnergy: this.lastVoiceEnergy,
      });
    }

    this.accessoriesRig.update(elapsed, this.lastVoiceEnergy, this.capsulePosX);

    this.vrm?.update(delta);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    const renderEnd = performance.now();
    const renderCost = renderEnd - nowMs;
    // Adaptive main-thread backpressure on slow GPUs / throttled mobile so touch UI never stalls
    this.lastRenderAt = renderEnd + (renderCost > 28 ? Math.min(90, renderCost * 0.5) : 0);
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

    if (this.fashionDoll) {
      this.vrmRootGroup.remove(this.fashionDoll.root);
      this.fashionDoll.dispose();
      this.fashionDoll = null;
      this.isFashionDoll = false;
    }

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
    this.furnitureRig.dispose();
    this.controls.dispose();
    this.renderer.dispose();
  }
}
