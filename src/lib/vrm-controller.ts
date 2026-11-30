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
  VrmaClipId,
} from "@/types/companion";
import type { AudioLipSyncAnalyzer, VisemeVowel } from "./lip-sync";
import { DEFAULT_APPEARANCE, STUDIO_THEMES, VRMA_CLIPS } from "./avatars";

const EMOTION_TARGETS: Record<EmotionTag, Partial<Record<string, number>>> = {
  neutral: {},
  happy: { happy: 0.72 },
  sarcastic: { happy: 0.32, blinkLeft: 0.25 },
  thinking: { relaxed: 0.35 },
  surprised: { surprised: 0.78 },
  sad: { sad: 0.72 },
  angry: { angry: 0.68 },
  relaxed: { relaxed: 0.68 },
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

export interface VrmEngineCallbacks {
  onLoaded?: (meta: { title: string; vrmVersion: string; expressions: string[] }) => void;
  onError?: (message: string) => void;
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
  private hologramEnabled = false;
  private currentExprValues = new Map<string, number>();
  private musicReactive = false;
  private userMicEnergy = 0;
  private beatPulse = 0;
  private paused = false;
  private disposed = false;
  private loadToken = 0;

  // Measured VRM bounds for responsive full-body / medium / closeup framing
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

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: !lowPowerGraphics,
      powerPreference: lowPowerGraphics ? "low-power" : "high-performance",
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, lowPowerGraphics ? 1.25 : 2),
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
    });

    this.fillLight = new THREE.HemisphereLight(0xdbeafe, 0x0b0f19, 1.05);
    this.scene.add(this.fillLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    this.keyLight.position.set(1.2, 2.1, 2.3);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x22d3ee, 1.25);
    this.rimLight.position.set(-1.6, 1.8, -1.5);
    this.scene.add(this.rimLight);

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
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 2),
    );
  }

  public setState(nextState: CompanionState): void {
    if (this.state === nextState) return;
    this.state = nextState;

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
      Math.min(1.4, Math.max(0.65, next.avatarScale || 1)),
    );
    this.vrmRootGroup.position.y = Math.min(0.45, Math.max(-0.45, next.verticalOffset || 0));
    this.vrmRootGroup.rotation.y = THREE.MathUtils.degToRad(
      Math.min(60, Math.max(-60, next.rotationYDeg || 0)),
    );

    this.applyLightingAndBackdrop();

    if (this.vrm && (framingChanged || scaleChanged)) {
      this.applyFraming(next.cameraFraming, false);
    }
  }

  private applyLightingAndBackdrop(): void {
    const theme = STUDIO_THEMES[this.appearance.studioTheme] ?? STUDIO_THEMES.obsidian;
    const mult = Math.min(1.6, Math.max(0.55, this.appearance.lightIntensity || 1));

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
  }

  public applyFraming(framing: CameraFraming, instant = false): void {
    const scale = Math.min(1.4, Math.max(0.65, this.appearance.avatarScale || 1));
    const offsetY = Math.min(0.45, Math.max(-0.45, this.appearance.verticalOffset || 0));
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
      // Fit full head-to-toe model height with generous top/bottom margin
      const desiredSpanY = height * 1.18 * portraitBoost;
      distance = Math.max(2.3, desiredSpanY / (2 * Math.tan(vFovRad / 2)));
      targetY = minY + height * 0.5;
      cameraY = minY + height * 0.54;
    } else if (framing === "medium") {
      // Classic waist-up companion framing
      const upperSpan = Math.max(0.62, maxY - hipsY * 0.86);
      const desiredSpanY = upperSpan * 1.24 * portraitBoost;
      distance = Math.max(1.42, desiredSpanY / (2 * Math.tan(vFovRad / 2)));
      targetY = hipsY + (headY - hipsY) * 0.62;
      cameraY = targetY + 0.07;
    } else {
      // Intimate closeup on head & shoulders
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

    if (instant) {
      this.cameraAnimating = false;
      this.camera.position.copy(this.baseCameraPos);
      this.controls.target.copy(this.baseTargetPos);
      this.controls.update();
    } else {
      this.cameraAnimating = true;
    }

    this.smoothLookPos.set(0, headY, distance);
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

      // Temporarily reset root transform to measure canonical bounds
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

      this.measureVrmBounds(nextVrm);
      this.applyAppearance(this.appearance);
      this.applyFraming(this.appearance.cameraFraming, true);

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
      window.setTimeout(() => {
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

  private updateBlink(delta: number): void {
    const mgr = this.vrm?.expressionManager;
    if (!mgr) return;

    const suppress =
      this.emotion === "happy" ||
      this.emotion === "surprised" ||
      this.emotion === "angry";

    this.blinkTimer += delta;
    if (!this.isBlinking && this.blinkTimer >= this.nextBlinkAt) {
      this.isBlinking = true;
      this.blinkProgress = 0;
      this.blinkSuppressed = suppress;
      this.blinkTimer = 0;
      this.nextBlinkAt = 1.8 + Math.random() * 3.8;
    }

    if (this.isBlinking) {
      this.blinkProgress += delta / 0.17;
      if (suppress) this.blinkSuppressed = true;
      const weight = this.blinkSuppressed
        ? 0
        : Math.sin(Math.PI * Math.min(1, this.blinkProgress));
      mgr.setValue("blink", weight);
      if (this.blinkProgress >= 1) {
        this.isBlinking = false;
        this.blinkProgress = 0;
        mgr.setValue("blink", 0);
      }
    }
  }

  private updateLookAt(delta: number, elapsed: number): void {
    if (!this.vrm?.lookAt) return;

    this.saccadeTimer += delta;
    if (this.saccadeTimer >= this.nextSaccadeAt) {
      this.saccadeTimer = 0;
      this.nextSaccadeAt = 0.8 + Math.random() * 2.4;
      if (this.state === "listening") {
        this.saccadeOffset.set(0, 0, 0);
      } else if (this.state === "thinking") {
        this.saccadeOffset.set(
          (Math.random() > 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.25),
          0.4 + Math.random() * 0.2,
          0,
        );
      } else {
        const glanceAway = Math.random() < 0.35;
        this.saccadeOffset.set(
          glanceAway ? (Math.random() - 0.5) * 0.45 : (Math.random() - 0.5) * 0.08,
          glanceAway ? (Math.random() - 0.3) * 0.22 : (Math.random() - 0.5) * 0.06,
          0,
        );
      }
    }

    const headWorldY =
      this.modelBounds.headY * (this.appearance.avatarScale || 1) +
      (this.appearance.verticalOffset || 0);
    const desired = new THREE.Vector3(
      this.camera.position.x + this.saccadeOffset.x,
      headWorldY + this.saccadeOffset.y + Math.sin(elapsed * 0.9) * 0.015,
      Math.max(1.2, this.camera.position.z),
    );
    const k = 1 - Math.exp(-6.5 * delta);
    this.smoothLookPos.lerp(desired, k);
    this.lookAtTarget.position.copy(this.smoothLookPos);
  }

  private updateProceduralMotion(delta: number, elapsed: number): void {
    if (!this.vrm?.humanoid) return;

    const spine = this.vrm.humanoid.getNormalizedBoneNode("spine");
    const chest = this.vrm.humanoid.getNormalizedBoneNode("chest");
    const head = this.vrm.humanoid.getNormalizedBoneNode("head");
    const neck = this.vrm.humanoid.getNormalizedBoneNode("neck");

    let beatEnergy = 0;
    if (this.musicReactive) {
      const beat = this.analyzer.sampleBeatEnergy();
      beatEnergy = beat.energy;
      if (beat.isBeat) {
        this.beatPulse = Math.min(1, this.beatPulse + 0.7);
      }
      this.beatPulse *= Math.exp(-7 * delta);
    } else {
      this.beatPulse = 0;
    }

    const breath = Math.sin(elapsed * 1.75) * 0.022;
    const sway = Math.sin(elapsed * 0.65) * 0.018;

    if (chest) {
      chest.rotation.x += breath + this.beatPulse * 0.06;
    }
    if (spine) {
      spine.rotation.z += sway;
      spine.rotation.y += Math.sin(elapsed * 0.42) * 0.015;
    }

    if (head) {
      if (this.state === "listening") {
        const nod =
          this.userMicEnergy > 0.12
            ? Math.sin(elapsed * 6.5) * 0.045 * this.userMicEnergy
            : 0;
        head.rotation.z += 0.065;
        head.rotation.x += nod;
      } else if (this.state === "thinking") {
        head.rotation.x -= 0.08;
        head.rotation.y += 0.11;
        head.rotation.z -= 0.05;
      } else if (this.state === "talking") {
        head.rotation.x += Math.sin(elapsed * 3.4) * 0.025;
        head.rotation.y += Math.sin(elapsed * 1.6) * 0.03;
      }

      if (this.musicReactive) {
        head.rotation.x += Math.sin(elapsed * 7.2) * (0.04 + beatEnergy * 0.09);
        head.rotation.z += Math.cos(elapsed * 3.6) * (0.03 + this.beatPulse * 0.06);
      }
    }

    if (neck && this.state === "idle") {
      neck.rotation.y += Math.sin(elapsed * 0.85) * 0.015;
    }
  }

  private updateExpressionsAndLipSync(delta: number): void {
    const mgr = this.vrm?.expressionManager;
    if (!mgr) return;

    const targetMap = EMOTION_TARGETS[this.emotion] ?? {};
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
    const damp = this.emotion === "neutral" ? 1 : 0.72;
    for (const v of VISEME_KEYS) {
      mgr.setValue(v, visemes[v] * damp);
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    if (this.paused) return;

    const delta = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.updateCameraTransition(delta);
    this.mixer?.update(delta);
    this.updateProceduralMotion(delta, elapsed);
    this.updateBlink(delta);
    this.updateLookAt(delta, elapsed);
    this.updateExpressionsAndLipSync(delta);

    this.vrm?.update(delta);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private disposeCurrentVrm(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    this.actions.clear();
    this.activeClipId = null;
    this.currentExprValues.clear();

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
    this.controls.dispose();
    this.renderer.dispose();
  }
}
