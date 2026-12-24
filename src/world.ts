import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { GraphicsQuality, HatId, LevelAtmosphere, PlayerState, ReplayFrame } from './types';
import { WinterWorld2D, type IWinterWorld } from './worldFallback2d';
import {
  createArcticEnvironmentMap,
  createCrackRibbonTexture,
  createFrostBurstSpriteTexture,
  createIceCausticGlowTexture,
  createIceMicroNormalTexture,
  createIceSpecularRoughnessTexture,
  createSnowPbrMaps,
  createSnowflakeSpriteTexture,
  createWaterNormalTexture,
} from './proceduralTextures';

export type { IWinterWorld };

export function replaceCanvasElement(oldCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const next = document.createElement('canvas');
  next.id = oldCanvas.id;
  next.className = oldCanvas.className;
  if (oldCanvas.style.cssText) {
    next.style.cssText = oldCanvas.style.cssText;
  }
  if (oldCanvas.parentNode) {
    oldCanvas.parentNode.replaceChild(next, oldCanvas);
  }
  return next;
}

interface AcquiredRenderer {
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
}

function acquireWebGLRenderer(initialCanvas: HTMLCanvasElement): {
  acquired: AcquiredRenderer | null;
  canvas: HTMLCanvasElement;
} {
  const attempts: Array<{
    antialias: boolean;
    powerPreference: WebGLPowerPreference;
  }> = [
    { antialias: true, powerPreference: 'high-performance' },
    { antialias: true, powerPreference: 'default' },
    { antialias: false, powerPreference: 'default' },
    { antialias: false, powerPreference: 'low-power' },
  ];

  let activeCanvas = initialCanvas;
  let canvasTouched = false;

  for (const cfg of attempts) {
    if (canvasTouched) {
      activeCanvas = replaceCanvasElement(activeCanvas);
      canvasTouched = false;
    }

    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = activeCanvas.getContext('webgl2', {
        antialias: cfg.antialias,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: cfg.powerPreference,
        failIfMajorPerformanceCaveat: false,
      });
    } catch {
      gl = null;
    }

    if (!gl) {
      continue;
    }

    canvasTouched = true;
    try {
      const renderer = new THREE.WebGLRenderer({
        canvas: activeCanvas,
        context: gl,
        antialias: cfg.antialias,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: cfg.powerPreference,
        failIfMajorPerformanceCaveat: false,
      });
      return {
        acquired: { renderer, canvas: activeCanvas },
        canvas: activeCanvas,
      };
    } catch {
      // Try next relaxed configuration on a fresh canvas
    }
  }

  if (canvasTouched) {
    activeCanvas = replaceCanvasElement(activeCanvas);
  }
  return { acquired: null, canvas: activeCanvas };
}

export function createWinterWorld(initialCanvas: HTMLCanvasElement): IWinterWorld {
  const { acquired, canvas } = acquireWebGLRenderer(initialCanvas);
  if (!acquired) {
    return new WinterWorld2D(canvas);
  }

  try {
    return new WinterWorld(acquired.canvas, acquired.renderer);
  } catch {
    try {
      acquired.renderer.dispose();
    } catch {
      // Ignore disposal errors
    }
    const freshCanvas = replaceCanvasElement(acquired.canvas);
    return new WinterWorld2D(freshCanvas);
  }
}

interface IceShard {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface WaterSplashDrop {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  baseScale: number;
  life: number;
  maxLife: number;
}

interface SwirlSnowMeta {
  angle: number;
  radius: number;
  radialSpeed: number;
  angularSpeed: number;
  y: number;
  vy: number;
  originX: number;
  originZ: number;
}

interface PenguinSpectator {
  root: THREE.Group;
  body: THREE.Object3D;
  leftFlipper: THREE.Object3D | null;
  rightFlipper: THREE.Object3D | null;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseRotY: number;
  phase: number;
  excitement: number;
  tumbleDir: -1 | 1;
  tumbleProgress: number;
}

interface PenguinRaiderRig {
  root: THREE.Group;
  body: THREE.Object3D;
  leftFlipper: THREE.Object3D | null;
  rightFlipper: THREE.Object3D | null;
  fishProp: THREE.Group;
}

interface FrostBurstParticle {
  mesh: THREE.Sprite;
  vel: THREE.Vector3;
  baseScale: number;
  life: number;
  maxLife: number;
}

interface FloeDustMeta {
  angle: number;
  radius: number;
  speed: number;
  height: number;
  phase: number;
}

interface AtmospherePreset {
  zenith: THREE.Color;
  midSky: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  auroraStrength: number;
  auroraTint: THREE.Color;
  sunIntensity: number;
  sunColor: THREE.Color;
  hemiIntensity: number;
  hemiSky: THREE.Color;
  rimColor: THREE.Color;
  rimIntensity: number;
  godRayBase: number;
}

const ATMOSPHERE_PRESETS: Record<LevelAtmosphere, AtmospherePreset> = {
  sunny: {
    zenith: new THREE.Color(0x1368c2),
    midSky: new THREE.Color(0x69ceff),
    horizon: new THREE.Color(0xe0f7ff),
    ground: new THREE.Color(0x1a68a0),
    fogColor: new THREE.Color(0xd6f4ff),
    fogDensity: 0.0072,
    auroraStrength: 0.12,
    auroraTint: new THREE.Color(0x2dd4bf),
    sunIntensity: 2.25,
    sunColor: new THREE.Color(0xfff7e6),
    hemiIntensity: 0.98,
    hemiSky: new THREE.Color(0xdaf3ff),
    rimColor: new THREE.Color(0x38bdf8),
    rimIntensity: 0.68,
    godRayBase: 1.15,
  },
  crisp: {
    zenith: new THREE.Color(0x0f4c9a),
    midSky: new THREE.Color(0x47b5eb),
    horizon: new THREE.Color(0xc8ecff),
    ground: new THREE.Color(0x134e7e),
    fogColor: new THREE.Color(0xc3e8fa),
    fogDensity: 0.0086,
    auroraStrength: 0.28,
    auroraTint: new THREE.Color(0x34d399),
    sunIntensity: 2.05,
    sunColor: new THREE.Color(0xeff8ff),
    hemiIntensity: 0.94,
    hemiSky: new THREE.Color(0xc7ebff),
    rimColor: new THREE.Color(0x22d3ee),
    rimIntensity: 0.78,
    godRayBase: 0.95,
  },
  twilight: {
    zenith: new THREE.Color(0x0b2454),
    midSky: new THREE.Color(0x2563a3),
    horizon: new THREE.Color(0x9bd6f0),
    ground: new THREE.Color(0x0b3054),
    fogColor: new THREE.Color(0x8bc9e8),
    fogDensity: 0.0102,
    auroraStrength: 0.65,
    auroraTint: new THREE.Color(0x2dd4bf),
    sunIntensity: 1.75,
    sunColor: new THREE.Color(0xffe7c7),
    hemiIntensity: 0.92,
    hemiSky: new THREE.Color(0x9bd4ff),
    rimColor: new THREE.Color(0x2dd4bf),
    rimIntensity: 0.92,
    godRayBase: 0.72,
  },
  aurora: {
    zenith: new THREE.Color(0x071738),
    midSky: new THREE.Color(0x15446d),
    horizon: new THREE.Color(0x6bb8d8),
    ground: new THREE.Color(0x082542),
    fogColor: new THREE.Color(0x63b2d4),
    fogDensity: 0.0112,
    auroraStrength: 1.25,
    auroraTint: new THREE.Color(0x34f5c5),
    sunIntensity: 1.55,
    sunColor: new THREE.Color(0xd2f5ff),
    hemiIntensity: 0.96,
    hemiSky: new THREE.Color(0x7be8d8),
    rimColor: new THREE.Color(0x34f5c5),
    rimIntensity: 1.08,
    godRayBase: 0.55,
  },
  blizzard: {
    zenith: new THREE.Color(0x1b3352),
    midSky: new THREE.Color(0x4c7291),
    horizon: new THREE.Color(0xb9d8e8),
    ground: new THREE.Color(0x1a3f5c),
    fogColor: new THREE.Color(0xa6cbe0),
    fogDensity: 0.0145,
    auroraStrength: 0.45,
    auroraTint: new THREE.Color(0x67e8f9),
    sunIntensity: 1.48,
    sunColor: new THREE.Color(0xdbeafe),
    hemiIntensity: 1.05,
    hemiSky: new THREE.Color(0xbce0f5),
    rimColor: new THREE.Color(0x7dd3fc),
    rimIntensity: 0.95,
    godRayBase: 0.32,
  },
  vortex: {
    zenith: new THREE.Color(0x120e36),
    midSky: new THREE.Color(0x27346b),
    horizon: new THREE.Color(0x6ca4cc),
    ground: new THREE.Color(0x0c1e38),
    fogColor: new THREE.Color(0x5e95bf),
    fogDensity: 0.0158,
    auroraStrength: 1.45,
    auroraTint: new THREE.Color(0xa855f7),
    sunIntensity: 1.45,
    sunColor: new THREE.Color(0xe0e7ff),
    hemiIntensity: 0.98,
    hemiSky: new THREE.Color(0x93c5fd),
    rimColor: new THREE.Color(0xc084fc),
    rimIntensity: 1.15,
    godRayBase: 0.42,
  },
};

export class WinterWorld implements IWinterWorld {
  public readonly canvas: HTMLCanvasElement;
  public readonly mode = 'webgl' as const;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;

  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private quality: GraphicsQuality = 'ultra8k';
  private viewportWidth = 800;
  private viewportHeight = 600;

  private floeGroup = new THREE.Group();
  private floeMesh: THREE.Object3D | null = null;
  private glacialShelfMesh: THREE.Mesh;
  private crackGroup = new THREE.Group();
  private waterMesh: THREE.Mesh;

  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private snowSpeeds: Float32Array;

  private diamondDustPoints: THREE.Points;
  private diamondDustPositions: Float32Array;
  private diamondDustPhases: Float32Array;

  private floeEdgeDustPoints: THREE.Points;
  private floeEdgeDustPositions: Float32Array;
  private floeEdgeDustMeta: FloeDustMeta[] = [];
  private floeEdgeDustMat: THREE.PointsMaterial;

  private swirlSnowPoints: THREE.Points;
  private swirlSnowPositions: Float32Array;
  private swirlSnowMeta: SwirlSnowMeta[] = [];
  private swirlSnowMat: THREE.PointsMaterial;
  private swirlSnowTimer = 0;

  private auroraTrailPoints: THREE.Points;
  private auroraTotalCount = 0;
  private auroraBurstTimer = 0;
  private auroraOpacity = 0;
  private auroraUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uSwirlBoost: { value: 0 },
    uWindDir: { value: 0 },
    uPixelRatio: { value: 1 },
    uQualityScale: { value: 1.0 },
  };

  private slipperyPatchMesh: THREE.Mesh;
  private slipperyUniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0 },
    uTilt: { value: 0 },
  };

  private frostBursts: FrostBurstParticle[] = [];

  private windStreakMesh: THREE.InstancedMesh;
  private windStreakSeeds: Array<{ x: number; y: number; z: number; len: number; speed: number; thickness: number }>;
  private windStreakMat: THREE.MeshBasicMaterial;
  private windDummy = new THREE.Object3D();

  private leftMitten: THREE.Group;
  private rightMitten: THREE.Group;
  private bootsGroup: THREE.Group;
  private leftBoot: THREE.Group | null = null;
  private rightBoot: THREE.Group | null = null;

  // Third-person comical explorer avatar (visible only during Slow-Motion Instant Replay!)
  private replayExplorerGroup: THREE.Group;
  private replayBodyPivot: THREE.Group;
  private replayLeftArm: THREE.Group;
  private replayRightArm: THREE.Group;
  private replayHatMount: THREE.Group;
  private replayHats: Record<HatId, THREE.Group>;
  private replayPropellerBlades: THREE.Group | null = null;
  private replayActive = false;
  private replayFrame: ReplayFrame | null = null;
  private replayProgress = 0;
  private replayTipSide: -1 | 1 = 1;
  private replayPrevShattered = false;
  private replayLookTarget = new THREE.Vector3(0, 0.7, -0.2);

  private penguins: PenguinSpectator[] = [];
  private raiderRigs: PenguinRaiderRig[] = [];
  private penguinCheerTimer = 0;
  private clouds: THREE.Group[] = [];
  private shards: IceShard[] = [];
  private splashDrops: WaterSplashDrop[] = [];
  private crackMeshes: THREE.Object3D[] = [];

  private elapsed = 0;
  private cameraJolt = 0;
  private joltDir = 1;
  private baseFov = 64;
  private currentFov = 64;
  private swoopImpulse = 0;
  private swoopDir = 1;
  private swoopX = 0;
  private swoopY = 0;
  private swoopZ = 0;
  private swoopRoll = 0;
  private swoopPitch = 0;
  private fovImpulse = 0;
  private smoothFloeScale = 1.0;
  private ripplePulse = 0;
  private smoothTilt = 0;
  private fallProgress = 0;
  private shattered = false;
  private splashRing: THREE.Mesh;
  private splashRingOuter: THREE.Mesh;

  private iceColorTex: THREE.Texture;
  private iceNormalTex: THREE.Texture;
  private iceRoughTex: THREE.Texture;
  private iceMicroNormalTex: THREE.DataTexture;
  private iceSpecRoughTex: THREE.DataTexture;
  private iceCausticTex: THREE.CanvasTexture;
  private snowTex: THREE.Texture;
  private snowNormalTex: THREE.DataTexture;
  private snowRoughTex: THREE.DataTexture;
  private waterNormalTex: THREE.DataTexture;
  private snowflakeTex: THREE.CanvasTexture;
  private frostBurstTex: THREE.CanvasTexture;
  private crackRibbonTex: THREE.CanvasTexture;
  private crackRibbonMat: THREE.MeshBasicMaterial;
  private crackGlowMat: THREE.MeshBasicMaterial;
  private contactShadowMat: THREE.ShaderMaterial;
  private shardLightMat!: THREE.MeshPhysicalMaterial;
  private shardCyanMat!: THREE.MeshPhysicalMaterial;
  private splashWaterMat!: THREE.MeshPhysicalMaterial;
  private splashFoamMat!: THREE.MeshStandardMaterial;
  private splashDropGeo!: THREE.IcosahedronGeometry;
  private envMap: THREE.Texture | null = null;
  private maxAnisotropy = 8;
  private isCoarsePointer = false;
  private smoothMittenDanger = 0;
  private smoothHatWobble = 0;
  private hatWobbleVel = 0;

  private skyUniforms = {
    uTime: { value: 0 },
    uStorm: { value: 0 },
    uAuroraStrength: { value: 0.12 },
    uAuroraTint: { value: new THREE.Color(0x2dd4bf) },
    uSunDir: { value: new THREE.Vector3(0.46, 0.52, -0.72).normalize() },
    uZenith: { value: new THREE.Color(0x1368c2) },
    uMidSky: { value: new THREE.Color(0x69ceff) },
    uHorizon: { value: new THREE.Color(0xe0f7ff) },
    uGround: { value: new THREE.Color(0x1a68a0) },
  };
  private godRayUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1.0 },
  };
  private waterUniforms = {
    uTime: { value: 0 },
    uWind: { value: 0 },
    uFloePos: { value: new THREE.Vector2(0, -0.2) },
    uShattered: { value: 0 },
    uRipplePulse: { value: 0 },
    uAuroraTint: { value: new THREE.Color(0x38bdf8) },
    uSunDir: { value: new THREE.Vector3(0.46, 0.52, -0.72).normalize() },
    uSkyHorizon: { value: new THREE.Color(0xe0f7ff) },
  };
  private iceUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.46, 0.52, -0.72).normalize() },
    uIntegrity: { value: 1.0 },
    uAuroraTint: { value: new THREE.Color(0x38bdf8) },
    uSlippery: { value: 0.0 },
  };
  private baseFogDensity = 0.0072;

  constructor(canvas: HTMLCanvasElement, existingRenderer?: THREE.WebGLRenderer) {
    this.canvas = canvas;
    this.isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88dbff);
    this.scene.fog = new THREE.FogExp2(0xd6f4ff, this.baseFogDensity);

    const width = Math.max(1, canvas.parentElement?.clientWidth || window.innerWidth || 800);
    const height = Math.max(1, canvas.parentElement?.clientHeight || window.innerHeight || 600);
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.1, 260);
    this.camera.position.set(0, 2.35, 1.35);

    this.renderer =
      existingRenderer ??
      new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
    this.renderer.setPixelRatio(this.computeTargetPixelRatio());
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.maxAnisotropy = Math.min(16, this.renderer.capabilities.getMaxAnisotropy() || 1);

    // Unified EffectComposer pipeline with disciplined selective bloom (threshold > 1.15 keeps snow & ice razor-crisp)
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.computeTargetPixelRatio());
    this.composer.setSize(width, height);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
      0.16, // crisp selective bloom strength
      0.28, // tight highlight radius
      1.18, // HDR-only threshold: only sun disc, specular glints & glowing fissures bloom
    );
    const outputPass = new OutputPass();
    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);

    // Bake high-res procedural arctic sky/ice PMREM environment for crisp specular sheen
    try {
      this.envMap = createArcticEnvironmentMap(this.renderer);
      this.scene.environment = this.envMap;
      this.scene.environmentIntensity = 0.48;
    } catch {
      this.envMap = null;
    }

    // Load generated 1024x1024 tileable PBR textures with max anisotropic filtering
    const texLoader = new THREE.TextureLoader();
    this.iceColorTex = this.setupTileTex(texLoader.load('assets/textures/ice_surface.png'), true, 2, 2);
    this.iceNormalTex = this.setupTileTex(texLoader.load('assets/textures/ice_surface_normal.png'), false, 2, 2);
    this.iceRoughTex = this.setupTileTex(texLoader.load('assets/textures/ice_surface_roughness.png'), false, 2, 2);
    this.snowTex = this.setupTileTex(texLoader.load('assets/textures/snow_ground.png'), true, 4, 4);

    // High-res 512/1024 procedural PBR normal/roughness maps, caustic glow, snowflake sprites & sharp crack ribbon
    this.iceMicroNormalTex = createIceMicroNormalTexture(this.maxAnisotropy);
    this.iceSpecRoughTex = createIceSpecularRoughnessTexture(this.maxAnisotropy);
    this.iceCausticTex = createIceCausticGlowTexture();
    const snowPbr = createSnowPbrMaps(this.maxAnisotropy);
    this.snowNormalTex = snowPbr.normalMap;
    this.snowRoughTex = snowPbr.roughnessMap;
    this.waterNormalTex = createWaterNormalTexture(this.maxAnisotropy);
    this.snowflakeTex = createSnowflakeSpriteTexture();
    this.frostBurstTex = createFrostBurstSpriteTexture();
    this.crackRibbonTex = createCrackRibbonTexture();

    this.crackRibbonMat = new THREE.MeshBasicMaterial({
      map: this.crackRibbonTex,
      transparent: true,
      alphaTest: 0.03,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.crackGlowMat = new THREE.MeshBasicMaterial({
      map: this.crackRibbonTex,
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    this.contactShadowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      uniforms: { uOpacity: { value: 0.42 } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - 0.5) * 2.0;
          float alpha = (1.0 - smoothstep(0.15, 1.0, d)) * uOpacity;
          gl_FragColor = vec4(0.03, 0.09, 0.18, alpha);
        }
      `,
    });

    // Reusable 8K PBR materials for flying ice shards & water splash droplets (no per-event allocations)
    this.shardLightMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf9ff,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.24,
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      iridescence: 0.32,
      iridescenceIOR: 1.33,
      envMapIntensity: 1.35,
      flatShading: true,
    });
    this.shardCyanMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.06,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      iridescence: 0.25,
      envMapIntensity: 1.25,
      flatShading: true,
    });
    this.splashWaterMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.4,
    });
    this.splashFoamMat = new THREE.MeshStandardMaterial({
      color: 0xf8fdff,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.26,
      roughness: 0.42,
    });
    this.splashDropGeo = new THREE.IcosahedronGeometry(0.18, 1);

    this.setupLighting();
    this.setupSkyDome();
    this.waterMesh = this.createWater();
    this.scene.add(this.waterMesh);

    // Floating hero ice floe container
    this.floeGroup.position.set(0, -0.18, -0.2);
    this.scene.add(this.floeGroup);
    this.floeGroup.add(this.crackGroup);

    // Glossy translucent-blue/cyan slippery ice patch hazard overlay on top of the hero floe
    this.slipperyPatchMesh = this.createSlipperyIcePatch();
    this.floeGroup.add(this.slipperyPatchMesh);

    // Translucent submerged turquoise glacial shelf radiating softly beneath the ice floe
    const shelfGeo = new THREE.PlaneGeometry(8.6, 8.6);
    shelfGeo.rotateX(-Math.PI / 2);
    const shelfMat = new THREE.MeshBasicMaterial({
      map: this.iceCausticTex,
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.glacialShelfMesh = new THREE.Mesh(shelfGeo, shelfMat);
    this.glacialShelfMesh.position.set(0, 0.04, 0);
    this.floeGroup.add(this.glacialShelfMesh);

    // Dual expanding splash rings on water for game over
    const ringGeo = new THREE.RingGeometry(0.45, 1.15, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.splashRing = new THREE.Mesh(ringGeo, ringMat);
    this.splashRing.rotation.x = -Math.PI / 2;
    this.splashRing.position.set(0, 0.08, -0.2);
    this.scene.add(this.splashRing);

    const outerRingGeo = new THREE.RingGeometry(0.9, 1.45, 40);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.splashRingOuter = new THREE.Mesh(outerRingGeo, outerRingMat);
    this.splashRingOuter.rotation.x = -Math.PI / 2;
    this.splashRingOuter.position.set(0, 0.06, -0.2);
    this.scene.add(this.splashRingOuter);

    // First-person boots on the floe + flailing mittens attached to camera
    this.bootsGroup = this.createBoots();
    this.floeGroup.add(this.bootsGroup);

    // Third-person comical explorer avatar (only shown during Slow-Motion Instant Replay!)
    const replayRig = this.createReplayExplorer();
    this.replayExplorerGroup = replayRig.root;
    this.replayBodyPivot = replayRig.bodyPivot;
    this.replayLeftArm = replayRig.leftArm;
    this.replayRightArm = replayRig.rightArm;
    this.replayHatMount = replayRig.hatMount;
    this.replayHats = replayRig.hats;
    this.replayExplorerGroup.visible = false;
    this.scene.add(this.replayExplorerGroup);

    this.leftMitten = this.createMitten(-1);
    this.rightMitten = this.createMitten(1);
    this.camera.add(this.leftMitten);
    this.camera.add(this.rightMitten);

    // Camera-space blowing wind gust streak ribbons
    const windStreaks = this.createWindStreaks();
    this.windStreakMesh = windStreaks.mesh;
    this.windStreakSeeds = windStreaks.seeds;
    this.windStreakMat = windStreaks.material;
    this.camera.add(this.windStreakMesh);

    this.scene.add(this.camera);

    // Falling snow particles
    const snow = this.createSnowParticles();
    this.snowPoints = snow.points;
    this.snowPositions = snow.positions;
    this.snowSpeeds = snow.speeds;
    this.scene.add(this.snowPoints);

    // Shimmering sunlit diamond-dust ice crystal sparkles in the arctic air
    const dust = this.createDiamondDustParticles();
    this.diamondDustPoints = dust.points;
    this.diamondDustPositions = dust.positions;
    this.diamondDustPhases = dust.phases;
    this.scene.add(this.diamondDustPoints);

    // Blowing spindrift / ice dust whipping off the hero ice floe edges
    const edgeDust = this.createFloeEdgeDustParticles();
    this.floeEdgeDustPoints = edgeDust.points;
    this.floeEdgeDustPositions = edgeDust.positions;
    this.floeEdgeDustMeta = edgeDust.meta;
    this.floeEdgeDustMat = edgeDust.material;
    this.scene.add(this.floeEdgeDustPoints);

    // Swirling impact snowflake burst particles (triggered on floe tip-over/shatter)
    const swirl = this.createSwirlSnowParticles();
    this.swirlSnowPoints = swirl.points;
    this.swirlSnowPositions = swirl.positions;
    this.swirlSnowMat = swirl.material;
    this.scene.add(this.swirlSnowPoints);

    // Swirling magical aurora borealis particle trails in the sky (level transitions & extreme windstorms)
    this.auroraTrailPoints = this.createAuroraParticleTrails();
    this.scene.add(this.auroraTrailPoints);

    // Build surrounding low-poly winter wonderland islands, clouds & GLB hero props
    this.buildClouds();
    this.buildSurroundingIslands();
    this.loadGlbAssets();
  }

  private computeTargetPixelRatio(): number {
    const nativeDpr = window.devicePixelRatio || 1;
    if (this.quality === 'ultra8k') {
      // Ultra 8K: up to 3x crispness on HiDPI/4K/8K desktop displays, capped at 2x on phones
      return Math.min(nativeDpr, this.isCoarsePointer ? 2.0 : 3.0);
    }
    // High: balanced crispness & smooth frame rate on any device
    return Math.min(nativeDpr, this.isCoarsePointer ? 1.25 : 1.5);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;

    const dpr = this.computeTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);
    this.renderer.setSize(this.viewportWidth, this.viewportHeight, false);
    this.composer.setSize(this.viewportWidth, this.viewportHeight);

    const bloomScale = quality === 'ultra8k' ? 0.5 : 0.35;
    this.bloomPass.setSize(
      Math.max(1, Math.floor(this.viewportWidth * bloomScale)),
      Math.max(1, Math.floor(this.viewportHeight * bloomScale)),
    );
    this.bloomPass.strength = quality === 'ultra8k' ? 0.16 : 0.06;
    this.diamondDustPoints.visible = quality === 'ultra8k';

    // Scale aurora particle trail count & point glow cleanly for ULTRA 8K vs HIGH mode
    const activeAuroraCount =
      quality === 'ultra8k' ? this.auroraTotalCount : Math.floor(this.auroraTotalCount * 0.52);
    this.auroraTrailPoints.geometry.setDrawRange(0, activeAuroraCount);
    this.auroraUniforms.uPixelRatio.value = dpr;
    this.auroraUniforms.uQualityScale.value = quality === 'ultra8k' ? 1.0 : 0.88;

    if (this.sunLight) {
      const targetShadow =
        quality === 'ultra8k' ? (this.isCoarsePointer ? 1024 : 2048) : 1024;
      if (this.sunLight.shadow.mapSize.x !== targetShadow) {
        this.sunLight.shadow.mapSize.set(targetShadow, targetShadow);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  private createContactShadow(radius: number): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.contactShadowMat);
    mesh.renderOrder = 1;
    return mesh;
  }

  private createDiamondDustParticles(): {
    points: THREE.Points;
    positions: Float32Array;
    phases: Float32Array;
  } {
    const count = this.isCoarsePointer ? 70 : 140;
    const positions = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 1] = 0.6 + Math.random() * 7.5;
      positions[i * 3 + 2] = -1.5 - Math.random() * 18;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xdff8ff,
      map: this.snowflakeTex,
      size: 0.14,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.visible = this.quality === 'ultra8k';
    return { points, positions, phases };
  }

  private createFloeEdgeDustParticles(): {
    points: THREE.Points;
    positions: Float32Array;
    meta: FloeDustMeta[];
    material: THREE.PointsMaterial;
  } {
    const count = this.isCoarsePointer ? 64 : 110;
    const positions = new Float32Array(count * 3);
    const meta: FloeDustMeta[] = [];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 2.8 + Math.random() * 1.1;
      const height = 0.55 + Math.random() * 0.7;
      meta.push({
        angle,
        radius,
        speed: 0.7 + Math.random() * 1.3,
        height,
        phase: Math.random() * Math.PI * 2,
      });
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = height;
      positions[i * 3 + 2] = Math.sin(angle) * radius - 0.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xe6f9ff,
      map: this.snowflakeTex,
      size: 0.16,
      transparent: true,
      alphaTest: 0.02,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    return { points, positions, meta, material };
  }

  private createSwirlSnowParticles(): {
    points: THREE.Points;
    positions: Float32Array;
    material: THREE.PointsMaterial;
  } {
    const count = 120;
    const positions = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0xffffff,
      map: this.snowflakeTex,
      size: 0.42,
      transparent: true,
      alphaTest: 0.04,
      opacity: 0,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, material);
    points.visible = false;
    points.frustumCulled = false;
    return { points, positions, material };
  }

  /**
   * Glossy, translucent-blue/cyan slippery ice patch on top of the hero ice floe
   * with animated wet-ice specular sheen, subtle frost ring, and crystalline glints.
   */
  private createSlipperyIcePatch(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(5.4, 5.4);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      uniforms: this.slipperyUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uStrength;
        uniform float uTilt;
        varying vec2 vUv;

        void main() {
          if (uStrength <= 0.002) discard;

          vec2 p = (vUv - 0.5) * 2.0;
          float ang = atan(p.y, p.x);
          // Organic wobbly ice-glaze puddle boundary
          float wobble = 0.08 * sin(ang * 3.0 + 0.7) + 0.055 * cos(ang * 5.0 - 1.2) + 0.03 * sin(ang * 7.0 + uTime * 0.6);
          float r = length(p * vec2(0.96, 1.04)) + wobble;

          // Crystallize smoothly outward as uStrength ramps up
          float spreadRadius = mix(0.28, 0.92, smoothstep(0.0, 0.75, uStrength));
          float edgeMask = 1.0 - smoothstep(spreadRadius - 0.10, spreadRadius, r);
          if (edgeMask <= 0.001) discard;

          // Crisp frosty outer rim ring around the slippery glaze
          float frostRing = smoothstep(spreadRadius - 0.16, spreadRadius - 0.06, r) * (1.0 - smoothstep(spreadRadius - 0.04, spreadRadius, r));
          float ringSparkle = 0.72 + 0.28 * sin(ang * 14.0 + uTime * 3.2);

          // Sweeping wet-ice specular sheen bands gliding across the surface
          float diag = p.x * 0.72 + p.y * 0.68 - uTilt * 0.35;
          float sheen1 = exp(-pow(sin(diag * 3.2 - uTime * 1.65) * 3.0, 2.0));
          float sheen2 = exp(-pow(sin((p.x * 0.55 - p.y * 0.82) * 4.4 + uTime * 1.15) * 3.8, 2.0)) * 0.65;
          float wetSheen = clamp(sheen1 + sheen2, 0.0, 1.0);

          // Fine circular diamond sparkle glints across the glossy wet ice
          vec2 glintUv = (vUv + vec2(uTime * 0.008, 0.0)) * 28.0;
          vec2 cell = floor(glintUv);
          vec2 cellLocal = fract(glintUv) - 0.5;
          float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
          float dotMask = smoothstep(0.28, 0.03, length(cellLocal));
          float glint = smoothstep(0.93, 1.0, h) * dotMask * (0.45 + 0.55 * sin(uTime * 5.0 + h * 40.0));

          // Translucent glacier-cyan wet-ice core + crisp white-cyan specular + frost ring
          vec3 wetBase = mix(vec3(0.06, 0.56, 0.88), vec3(0.22, 0.86, 0.98), clamp(0.4 + 0.4 * (1.0 - r), 0.0, 1.0));
          vec3 col = wetBase;
          col += vec3(0.75, 0.97, 1.0) * wetSheen * 0.78;
          col += vec3(0.86, 0.98, 1.0) * frostRing * ringSparkle * 0.88;
          col += vec3(1.0, 1.0, 1.0) * glint * 1.1;

          float baseAlpha = edgeMask * (0.46 + wetSheen * 0.28 + frostRing * 0.36);
          float alpha = clamp(baseAlpha * uStrength, 0.0, 0.86);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.854, -0.35);
    mesh.renderOrder = 2;
    mesh.visible = false;
    return mesh;
  }

  /**
   * Swirling magical aurora borealis particle trails arching across the northern sky
   * during level transitions and extreme windstorms. Uses GPU vertex motion + drawRange
   * scaling for smooth performance in both ULTRA 8K and HIGH modes.
   */
  private createAuroraParticleTrails(): THREE.Points {
    const totalCount = this.isCoarsePointer ? 520 : 960;
    this.auroraTotalCount = totalCount;

    const positions = new Float32Array(totalCount * 3);
    const streams = new Float32Array(totalCount);
    const tVals = new Float32Array(totalCount);
    const seeds = new Float32Array(totalCount);
    const colorMix = new Float32Array(totalCount);

    const streamCount = 4;
    for (let i = 0; i < totalCount; i++) {
      // Interleave streams so halving drawRange in HIGH mode keeps all 4 ribbons balanced!
      const streamIdx = i % streamCount;
      const t = (Math.floor(i / streamCount) / Math.ceil(totalCount / streamCount) + Math.random() * 0.015) % 1;
      positions[i * 3] = 0;
      positions[i * 3 + 1] = 12;
      positions[i * 3 + 2] = -52;
      streams[i] = streamIdx;
      tVals[i] = t;
      seeds[i] = Math.random();
      colorMix[i] = (t + streamIdx * 0.24 + Math.random() * 0.16) % 1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aStream', new THREE.BufferAttribute(streams, 1));
    geo.setAttribute('aT', new THREE.BufferAttribute(tVals, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aColorMix', new THREE.BufferAttribute(colorMix, 1));

    const dpr = this.computeTargetPixelRatio();
    this.auroraUniforms.uPixelRatio.value = dpr;
    this.auroraUniforms.uQualityScale.value = this.quality === 'ultra8k' ? 1.0 : 0.88;
    const initialActive =
      this.quality === 'ultra8k' ? totalCount : Math.floor(totalCount * 0.52);
    geo.setDrawRange(0, initialActive);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.auroraUniforms,
      vertexShader: `
        attribute float aStream;
        attribute float aT;
        attribute float aSeed;
        attribute float aColorMix;

        uniform float uTime;
        uniform float uOpacity;
        uniform float uSwirlBoost;
        uniform float uWindDir;
        uniform float uPixelRatio;
        uniform float uQualityScale;

        varying float vColorMix;
        varying float vAlpha;

        void main() {
          float flowDir = abs(uWindDir) > 0.1 ? sign(uWindDir) : 1.0;
          float speed = (0.052 + aStream * 0.013) * (1.0 + uSwirlBoost * 0.85);
          float t = fract(aT + uTime * speed * flowDir);

          // Wide sweeping sky ribbons framed cleanly across the visible upper sky strip
          float spanX = mix(-44.0, 44.0, t);
          float archY = 8.2 + sin(t * 3.14159265) * (4.6 + aStream * 0.95);
          float baseZ = -36.0 - aStream * 3.8 + cos(t * 3.14159265 * 2.0 + aStream * 1.4) * 4.5;

          // Swirling helical ribbon undulation + vertical aurora curtain shimmer
          float swirlPhase = t * 14.0 - uTime * (1.8 + uSwirlBoost * 1.5) + aStream * 1.7 + aSeed * 6.2831;
          float swirlRadius = (0.95 + aSeed * 1.85) * (1.0 + uSwirlBoost * 0.55);
          float curtainWave = sin(t * 8.5 + uTime * 1.35 + aStream * 2.1) * 1.45;

          vec3 pos;
          pos.x = spanX + cos(swirlPhase) * swirlRadius * 0.9;
          pos.y = archY + sin(swirlPhase) * swirlRadius * 0.7 + curtainWave + (aSeed - 0.5) * 1.7;
          pos.z = baseZ + sin(swirlPhase * 0.75 + aStream) * (swirlRadius * 1.1);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPos;

          float edgeFade = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.88, t);
          float twinkle = 0.68 + 0.32 * sin(uTime * (3.2 + aSeed * 3.6) + aSeed * 31.4);
          vAlpha = edgeFade * twinkle * uOpacity;
          vColorMix = fract(aColorMix + uTime * 0.06 + sin(t * 6.28 + aStream) * 0.09);

          float baseSize = (220.0 + aSeed * 210.0) * uQualityScale * (1.0 + uSwirlBoost * 0.22);
          gl_PointSize = clamp((baseSize * uPixelRatio) / max(10.0, -mvPos.z), 5.0, 32.0);
        }
      `,
      fragmentShader: `
        varying float vColorMix;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv) * 2.0;
          if (d > 1.0) discard;

          // Luminous star-mote core with soft magical aura
          float core = exp(-d * d * 6.5);
          float halo = pow(max(0.0, 1.0 - d), 1.9) * 0.65;
          float glow = core + halo;

          // Emerald -> Cyan -> Violet magical aurora borealis spectrum
          vec3 emerald = vec3(0.05, 1.00, 0.56);
          vec3 cyan = vec3(0.08, 0.90, 1.00);
          vec3 violet = vec3(0.76, 0.32, 1.00);

          vec3 col;
          if (vColorMix < 0.42) {
            col = mix(emerald, cyan, vColorMix / 0.42);
          } else if (vColorMix < 0.80) {
            col = mix(cyan, violet, (vColorMix - 0.42) / 0.38);
          } else {
            col = mix(violet, emerald, (vColorMix - 0.80) / 0.20);
          }
          // Brighten inner core slightly for crisp bloom sparkle
          col = mix(col, vec3(0.94, 1.0, 0.98), core * 0.38);

          gl_FragColor = vec4(col * 1.42, glow * vAlpha * 0.92);
        }
      `,
    });

    const points = new THREE.Points(geo, mat);
    points.visible = false;
    points.frustumCulled = false;
    return points;
  }

  private setupTileTex(tex: THREE.Texture, isColor: boolean, rx: number, ry: number): THREE.Texture {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = this.maxAnisotropy;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  }

  private setupLighting(): void {
    // Exposure-safe 3-point arctic rig with rich shadow contrast & dynamic atmosphere lighting
    const hemi = new THREE.HemisphereLight(0xdaf3ff, 0x1e6091, 0.98);
    this.hemiLight = hemi;
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff7e6, 2.25);
    sun.position.set(18, 28, 12);
    sun.castShadow = true;
    const shadowRes = this.isCoarsePointer ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowRes, shadowRes);
    sun.shadow.radius = 2.0;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 72;
    const d = 14;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.022;
    this.sunLight = sun;
    this.scene.add(sun);

    // Crisp glacial cyan/aurora subsurface-style rim light from the far horizon
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.68);
    rim.position.set(-16, 8, -22);
    this.rimLight = rim;
    this.scene.add(rim);
  }

  private setupSkyDome(): void {
    // High-precision linear HDR GLSL sky dome (tone-mapped once by EffectComposer OutputPass)
    const skyGeo = new THREE.SphereGeometry(200, 36, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uStorm;
        uniform float uAuroraStrength;
        uniform vec3 uAuroraTint;
        uniform vec3 uSunDir;
        uniform vec3 uZenith;
        uniform vec3 uMidSky;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, -1.0, 1.0);
          vec3 zenith = mix(uZenith, vec3(0.05, 0.12, 0.28), uStorm * 0.62);
          vec3 mid = mix(uMidSky, vec3(0.18, 0.34, 0.56), uStorm * 0.55);
          vec3 horizon = mix(uHorizon, vec3(0.46, 0.66, 0.84), uStorm * 0.45);
          vec3 col;
          if (h >= 0.0) {
            float t1 = smoothstep(0.0, 0.24, h);
            float t2 = smoothstep(0.18, 0.84, h);
            col = mix(horizon, mid, t1);
            col = mix(col, zenith, t2);
          } else {
            col = mix(horizon, uGround, pow(max(-h, 1e-4), 0.5));
          }

          // Crisp winter sun disc + radiant atmospheric aureole + 22-degree ice-crystal halo ring
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 12.0) * 0.26 * (1.0 - uStorm * 0.45);
          float corona = pow(sunDot, 160.0) * 0.85 * (1.0 - uStorm * 0.35);
          float disc = smoothstep(0.9968, 0.9989, sunDot) * 1.45;
          float iceHaloRing = exp(-pow((sunDot - 0.925) * 26.0, 2.0)) * 0.06 * (1.0 - uStorm * 0.7);
          col += vec3(1.0, 0.95, 0.82) * (halo + corona + disc) + vec3(0.65, 0.90, 1.0) * iceHaloRing;

          // Swirling alpine aurora borealis curtain ribbon in upper sky
          float wave1 = sin(dir.x * 7.2 + uTime * 0.42 + sin(dir.z * 5.4 - uTime * 0.26));
          float wave2 = cos(dir.x * 11.5 - uTime * 0.55 + dir.z * 3.8);
          float auroraBand = smoothstep(0.18, 0.56, h) * smoothstep(0.90, 0.44, h);
          vec3 auroraCol = mix(vec3(0.08, 0.92, 0.62), vec3(0.55, 0.28, 0.98), wave2 * 0.5 + 0.5);
          auroraCol = mix(auroraCol, uAuroraTint, 0.35);
          col += auroraCol * auroraBand * (0.055 + 0.045 * (wave1 * 0.5 + 0.5)) * (0.45 + uAuroraStrength * 2.1);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Volumetric-style additive sunlight god-ray shafts slanting from the winter sun
    const godRayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: this.godRayUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float horiz = sin(vUv.x * 3.14159265);
          horiz = pow(max(horiz, 0.0), 2.4);
          float vert = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
          float pulse = 0.78 + 0.22 * sin(uTime * 0.9 + vUv.x * 5.0);
          float alpha = horiz * vert * pulse * 0.11 * uIntensity;
          vec3 col = mix(vec3(0.84, 0.96, 1.0), vec3(1.0, 0.97, 0.86), vUv.y);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const raySpecs: Array<[number, number, number, number, number, number]> = [
      [26, 26, -74, 14, 68, -0.38],
      [38, 28, -76, 18, 74, -0.44],
      [14, 24, -72, 12, 62, -0.32],
      [50, 27, -70, 15, 70, -0.48],
      [2, 22, -78, 11, 58, -0.26],
    ];
    for (const [x, y, z, rw, rh, rz] of raySpecs) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), godRayMat);
      ray.position.set(x, y, z);
      ray.rotation.z = rz;
      ray.rotation.y = -0.18;
      this.scene.add(ray);
    }
  }

  private createWater(): THREE.Mesh {
    // GPU-animated arctic ocean swells, turquoise floe subsurface glow, lapping foam ring & Fresnel reflections
    const segs = this.isCoarsePointer ? 56 : 84;
    const geo = new THREE.PlaneGeometry(240, 240, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshPhysicalMaterial({
      color: 0x0b7ec4,
      emissive: 0x042d4f,
      emissiveIntensity: 0.3,
      normalMap: this.waterNormalTex,
      normalScale: new THREE.Vector2(0.68, 0.68),
      roughness: 0.11,
      metalness: 0.16,
      clearcoat: 0.94,
      clearcoatRoughness: 0.06,
      reflectivity: 0.96,
      envMapIntensity: 1.48,
    });

    mat.customProgramCacheKey = () => 'arctic-water-8k-v3';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = this.waterUniforms.uTime;
      shader.uniforms.uWaterWind = this.waterUniforms.uWind;
      shader.uniforms.uFloePos = this.waterUniforms.uFloePos;
      shader.uniforms.uShattered = this.waterUniforms.uShattered;
      shader.uniforms.uRipplePulse = this.waterUniforms.uRipplePulse;
      shader.uniforms.uAuroraTint = this.waterUniforms.uAuroraTint;
      shader.uniforms.uWaterSunDir = this.waterUniforms.uSunDir;
      shader.uniforms.uSkyHorizon = this.waterUniforms.uSkyHorizon;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWaterTime;
          uniform float uWaterWind;
          varying vec3 vPfWorldPos;
          varying float vWaveCrest;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float wSpeed = 1.0 + abs(uWaterWind) * 0.48;
          float w1 = sin(transformed.x * 0.19 + uWaterTime * 1.95 * wSpeed) * 0.16;
          float w2 = cos(transformed.z * 0.17 + uWaterTime * 1.50 * wSpeed) * 0.14;
          float w3 = sin((transformed.x * 0.34 - transformed.z * 0.28) + uWaterTime * 2.4) * 0.055;
          float w4 = cos((transformed.x * 0.58 + transformed.z * 0.49) - uWaterTime * 3.1) * 0.025;
          transformed.y += w1 + w2 + w3 + w4;
          vWaveCrest = clamp((w1 + w2 + w3 + w4 + 0.34) * 1.5, 0.0, 1.0);`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vPfWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWaterTime;
          uniform vec2 uFloePos;
          uniform float uShattered;
          uniform float uRipplePulse;
          uniform vec3 uAuroraTint;
          uniform vec3 uWaterSunDir;
          uniform vec3 uSkyHorizon;
          varying vec3 vPfWorldPos;
          varying float vWaveCrest;`,
        )
        .replace(
          '#include <tonemapping_fragment>',
          `
          // Radial distance from floating ice floe for turquoise subsurface shelf & animated lapping foam collar
          float floeDist = length(vPfWorldPos.xz - uFloePos);
          float shallowGlow = (1.0 - smoothstep(3.1, 11.4, floeDist)) * (1.0 - uShattered * 0.58);
          float shallowCaustic = 0.72 + 0.28 * sin(vPfWorldPos.x * 2.6 + uWaterTime * 2.1) * cos(vPfWorldPos.z * 2.4 - uWaterTime * 1.8);
          gl_FragColor.rgb += vec3(0.05, 0.36, 0.48) * shallowGlow * shallowCaustic * 0.76;

          float foamWave = sin(floeDist * 4.6 - uWaterTime * 2.9 + sin(vPfWorldPos.x * 1.8 + vPfWorldPos.z * 1.4));
          float foamCollar = smoothstep(3.25, 4.1, floeDist) * (1.0 - smoothstep(4.2, 5.45, floeDist));
          float foamMask = foamCollar * smoothstep(-0.18, 0.62, foamWave) * (1.0 - uShattered);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.92, 0.98, 1.0), foamMask * 0.68);

          // Multi-ring dynamic lake ripples radiating outward when floe rocks, cracks, or splashes
          float rippleRing1 = sin(floeDist * 3.6 - uWaterTime * 5.4) * 0.5 + 0.5;
          float rippleRing2 = sin(floeDist * 6.2 - uWaterTime * 7.1 + 1.1) * 0.5 + 0.5;
          float rippleBand = smoothstep(3.5, 4.9, floeDist) * (1.0 - smoothstep(8.5, 18.0, floeDist));
          float rippleGlow = (pow(rippleRing1, 4.0) * 0.75 + pow(rippleRing2, 5.0) * 0.45) * rippleBand * (0.16 + uRipplePulse * 0.48);
          gl_FragColor.rgb += vec3(0.60, 0.90, 1.0) * rippleGlow;

          // Crisp Fresnel sky-horizon & aurora reflection on the freezing water
          vec3 pfV = normalize(vViewPosition);
          vec3 pfN = normalize(normal);
          float fresnel = pow(clamp(1.0 - max(dot(pfN, pfV), 0.0), 0.0, 1.0), 3.1);
          vec3 reflCol = mix(uSkyHorizon * 0.68, uAuroraTint * 0.92, 0.28);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, reflCol, fresnel * 0.46);

          // Sparkling sunlit specular wavelet path across the arctic lake
          vec3 worldViewDir = normalize(cameraPosition - vPfWorldPos);
          vec3 halfVec = normalize(normalize(uWaterSunDir) + worldViewDir);
          float microWave = sin(vPfWorldPos.x * 3.9 + uWaterTime * 2.8) * cos(vPfWorldPos.z * 3.4 - uWaterTime * 2.3);
          vec3 pertN = normalize(vec3(microWave * 0.14, 1.0, microWave * 0.12));
          float sunSpec = pow(max(dot(pertN, halfVec), 0.0), 110.0);
          gl_FragColor.rgb += vec3(1.0, 0.96, 0.86) * sunSpec * (0.58 + 0.42 * vWaveCrest);

          gl_FragColor.rgb += vec3(0.20, 0.40, 0.52) * pow(vWaveCrest, 3.0) * 0.20;

          #include <tonemapping_fragment>`,
        );
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = -0.15;
    mesh.receiveShadow = true;
    return mesh;
  }

  private createBoots(): THREE.Group {
    const group = new THREE.Group();
    const bootMat = new THREE.MeshPhysicalMaterial({
      color: 0xe11d48,
      roughness: 0.34,
      metalness: 0.06,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });
    const furMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.85,
      sheen: 0.75,
      sheenColor: new THREE.Color(0xe0f2fe),
    });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.68 });

    for (const side of [-1, 1]) {
      const boot = new THREE.Group();
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.62), bootMat);
      foot.position.set(0, 0.14, -0.12);
      foot.castShadow = true;
      boot.add(foot);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.66), soleMat);
      sole.position.set(0, 0.04, -0.12);
      boot.add(sole);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.16, 14), furMat);
      cuff.position.set(0, 0.30, 0.04);
      boot.add(cuff);

      // Grounded contact shadow beneath each boot on the ice floe
      const shadow = this.createContactShadow(0.34);
      shadow.position.set(0, 0.015, -0.12);
      boot.add(shadow);

      boot.position.set(side * 0.42, 0.83, 0.52);
      boot.rotation.y = -side * 0.12;
      group.add(boot);
      if (side < 0) this.leftBoot = boot;
      else this.rightBoot = boot;
    }
    return group;
  }

  private createMitten(side: -1 | 1): THREE.Group {
    const group = new THREE.Group();
    const mittenMat = new THREE.MeshPhysicalMaterial({
      color: 0xfb7185,
      roughness: 0.62,
      sheen: 0.72,
      sheenColor: new THREE.Color(0xffe4e6),
    });
    const cuffMat = new THREE.MeshPhysicalMaterial({
      color: 0xfef08a,
      roughness: 0.78,
      sheen: 0.6,
      sheenColor: new THREE.Color(0xffffff),
    });
    const sleeveMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f766e,
      roughness: 0.58,
      clearcoat: 0.2,
      clearcoatRoughness: 0.4,
    });

    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), mittenMat);
    palm.scale.set(1.0, 1.25, 0.65);
    group.add(palm);

    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), mittenMat);
    thumb.position.set(-side * 0.12, -0.02, 0.03);
    thumb.scale.set(1.2, 0.85, 0.85);
    group.add(thumb);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.12, 14), cuffMat);
    cuff.position.set(0, -0.18, 0);
    group.add(cuff);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.42, 14), sleeveMat);
    sleeve.position.set(0, -0.42, 0.04);
    group.add(sleeve);

    group.position.set(side * 0.92, -0.78, -1.05);
    return group;
  }

  private createSnowParticles(): {
    points: THREE.Points;
    positions: Float32Array;
    speeds: Float32Array;
  } {
    const count = this.isCoarsePointer ? 650 : 900;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = Math.random() * 24;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 44 - 8;
      speeds[i] = 1.6 + Math.random() * 2.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: this.snowflakeTex,
      size: 0.34,
      transparent: true,
      alphaTest: 0.04,
      opacity: 0.94,
      depthWrite: false,
    });
    return { points: new THREE.Points(geo, mat), positions, speeds };
  }

  private createWindStreaks(): {
    mesh: THREE.InstancedMesh;
    seeds: Array<{ x: number; y: number; z: number; len: number; speed: number; thickness: number }>;
    material: THREE.MeshBasicMaterial;
  } {
    const count = 42;
    const seeds: Array<{ x: number; y: number; z: number; len: number; speed: number; thickness: number }> = [];
    for (let i = 0; i < count; i++) {
      seeds.push({
        x: (Math.random() - 0.5) * 6.4,
        y: (Math.random() - 0.5) * 3.0,
        z: -1.7 - Math.random() * 3.6,
        len: 0.55 + Math.random() * 0.9,
        speed: 4.8 + Math.random() * 5.6,
        thickness: 0.015 + Math.random() * 0.018,
      });
    }
    const geo = new THREE.PlaneGeometry(1, 1);
    const material = new THREE.MeshBasicMaterial({
      color: 0xe8fbff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.InstancedMesh(geo, material, count);
    mesh.frustumCulled = false;
    mesh.visible = false;
    return { mesh, seeds, material };
  }

  private buildClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      flatShading: true,
    });
    const specs = [
      [-28, 22, -46, 1.3],
      [6, 26, -58, 1.6],
      [34, 21, -44, 1.2],
      [-45, 24, -22, 1.1],
      [48, 25, -26, 1.4],
    ];
    for (const [x, y, z, s] of specs) {
      const g = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 + (i % 2) * 0.9, 1), cloudMat);
        puff.position.set((i - 1.5) * 2.1, (i % 2) * 0.7, (i % 3 - 1) * 0.6);
        puff.scale.set(1.2, 0.72, 0.95);
        g.add(puff);
      }
      g.position.set(x, y, z);
      g.scale.setScalar(s);
      this.scene.add(g);
      this.clouds.push(g);
    }
  }

  private buildSurroundingIslands(): void {
    const snowIslandMat = new THREE.MeshStandardMaterial({
      map: this.snowTex,
      normalMap: this.snowNormalTex,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: this.snowRoughTex,
      color: 0xd6ecff,
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.55,
      flatShading: true,
    });
    const iceRimMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      normalMap: this.iceMicroNormalTex,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.2,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      sheen: 0.3,
      sheenColor: new THREE.Color(0xbae6fd),
      envMapIntensity: 0.85,
      flatShading: true,
    });

    const islandSpecs = [
      { x: -16, z: -20, r: 9.5, h: 2.2 },
      { x: 18, z: -22, r: 10.5, h: 2.6 },
      { x: -2, z: -38, r: 16.0, h: 3.4 },
      { x: -32, z: -6, r: 9.0, h: 2.0 },
      { x: 32, z: -8, r: 9.5, h: 2.1 },
    ];

    for (const isl of islandSpecs) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(isl.r * 0.86, isl.r, isl.h, 12), snowIslandMat);
      base.position.set(isl.x, isl.h * 0.35 - 0.3, isl.z);
      base.receiveShadow = true;
      this.scene.add(base);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(isl.r * 1.04, isl.r * 0.92, 0.65, 12), iceRimMat);
      rim.position.set(isl.x, 0.0, isl.z);
      this.scene.add(rim);
    }

    // Snowy shoreline spectator banks framing the freezing lake (left & right!)
    const bankSpecs = [
      { x: -7.4, z: -8.6, rx: 3.4, rz: 2.8, h: 1.05 },
      { x: 7.4, z: -8.8, rx: 3.5, rz: 2.8, h: 1.05 },
      { x: -10.8, z: -15.2, rx: 3.6, rz: 3.0, h: 1.15 },
      { x: 10.6, z: -15.6, rx: 3.6, rz: 3.0, h: 1.15 },
    ];
    for (const b of bankSpecs) {
      const bank = new THREE.Mesh(new THREE.CylinderGeometry(b.rx * 0.88, b.rx, b.h, 12), snowIslandMat);
      bank.scale.set(1, 1, b.rz / b.rx);
      bank.position.set(b.x, b.h * 0.32 - 0.14, b.z);
      bank.receiveShadow = true;
      this.scene.add(bank);

      const bankRim = new THREE.Mesh(new THREE.CylinderGeometry(b.rx * 1.04, b.rx * 0.94, 0.42, 12), iceRimMat);
      bankRim.scale.set(1, 1, b.rz / b.rx);
      bankRim.position.set(b.x, -0.02, b.z);
      this.scene.add(bankRim);
    }
  }

  private loadGlbAssets(): void {
    const loader = new GLTFLoader();

    // 1. Hero Ice Floe — 8K-style physical glacial ice with SSS translucency, Fresnel rim, iridescence & micro-glints
    loader.load('assets/models/ice_floe.glb', (gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          const iceMat = new THREE.MeshPhysicalMaterial({
            color: 0xc2ecff,
            map: this.iceColorTex,
            normalMap: this.iceNormalTex,
            normalScale: new THREE.Vector2(1.25, 1.25),
            roughnessMap: this.iceRoughTex,
            roughness: 0.18,
            metalness: 0.04,
            clearcoat: 1.0,
            clearcoatRoughness: 0.07,
            clearcoatRoughnessMap: this.iceSpecRoughTex,
            clearcoatNormalMap: this.iceMicroNormalTex,
            clearcoatNormalScale: new THREE.Vector2(0.68, 0.68),
            ior: 1.31,
            reflectivity: 0.98,
            iridescence: 0.34,
            iridescenceIOR: 1.33,
            iridescenceThicknessRange: [180, 480],
            sheen: 0.52,
            sheenColor: new THREE.Color(0x9be7ff),
            sheenRoughness: 0.22,
            envMapIntensity: 1.12,
            vertexColors: true,
            flatShading: false,
          });

          iceMat.customProgramCacheKey = () => 'glacial-ice-sss-8k-v4';
          iceMat.onBeforeCompile = (shader) => {
            shader.uniforms.uIceTime = this.iceUniforms.uTime;
            shader.uniforms.uIceSunDir = this.iceUniforms.uSunDir;
            shader.uniforms.uIceIntegrity = this.iceUniforms.uIntegrity;
            shader.uniforms.uIceAuroraTint = this.iceUniforms.uAuroraTint;
            shader.uniforms.uIceSlippery = this.iceUniforms.uSlippery;

            shader.vertexShader = shader.vertexShader
              .replace(
                '#include <common>',
                `#include <common>
                varying vec3 vIceWorldPos;
                varying vec3 vIceLocalPos;`,
              )
              .replace(
                '#include <project_vertex>',
                `#include <project_vertex>
                vIceLocalPos = transformed;
                vIceWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
              );

            shader.fragmentShader = shader.fragmentShader
              .replace(
                '#include <common>',
                `#include <common>
                uniform float uIceTime;
                uniform vec3 uIceSunDir;
                uniform float uIceIntegrity;
                uniform vec3 uIceAuroraTint;
                uniform float uIceSlippery;
                varying vec3 vIceWorldPos;
                varying vec3 vIceLocalPos;`,
              )
              .replace(
                '#include <tonemapping_fragment>',
                `
                vec3 pfV = normalize(vViewPosition);
                vec3 pfN = normalize(normal);

                // Crisp grazing-angle Fresnel crystalline rim highlight tinted by chapter atmosphere/aurora
                float fresnel = pow(clamp(1.0 - max(dot(pfN, pfV), 0.0), 0.0, 1.0), 3.0);
                vec3 rimTint = mix(vec3(0.24, 0.72, 0.98), uIceAuroraTint, 0.34);
                gl_FragColor.rgb += rimTint * fresnel * (0.38 + uIceSlippery * 0.24);

                // Deep glacial subsurface scattering (SSS) + backlit sun wrap glow through thin ice edges
                float edgeFactor = smoothstep(1.2, 3.55, length(vIceLocalPos.xz));
                float sideDepth = 1.0 - smoothstep(0.12, 0.84, vIceLocalPos.y);
                float backLight = pow(clamp(dot(pfV, -normalize(uIceSunDir)), 0.0, 1.0), 2.0);
                float sssMask = clamp(edgeFactor * 0.62 + sideDepth * 0.78, 0.0, 1.0);
                gl_FragColor.rgb += vec3(0.03, 0.44, 0.68) * sssMask * (0.34 + backLight * 0.44);

                // Subtle internal glacial caustic shimmer + dynamic stress frost veins as integrity drops
                float caustic = sin(vIceWorldPos.x * 3.8 + uIceTime * 1.4) * cos(vIceWorldPos.z * 3.5 - uIceTime * 1.1);
                gl_FragColor.rgb += vec3(0.08, 0.46, 0.64) * max(0.0, caustic) * edgeFactor * 0.18;

                float stress = clamp(1.0 - uIceIntegrity, 0.0, 1.0);
                if (stress > 0.05) {
                  float vein = abs(sin(vIceLocalPos.x * 6.5 + sin(vIceLocalPos.z * 5.2) * 1.4));
                  float stressLine = smoothstep(0.12, 0.0, vein) * stress * 0.34;
                  gl_FragColor.rgb += vec3(0.32, 0.84, 1.0) * stressLine;
                }

                // Dual-layer diamond-crystal specular micro-glints on sunlit glacial facets
                float glintHash = sin(dot(floor(vIceWorldPos.xz * 26.0), vec2(127.1, 311.7))) * 43758.5453;
                float glint = fract(glintHash);
                float sparkle = smoothstep(0.962, 1.0, glint) * pow(max(dot(pfN, pfV), 0.0), 1.4);
                gl_FragColor.rgb += vec3(0.84, 0.98, 1.0) * sparkle * (0.45 + 0.38 * sin(uIceTime * 3.8 + glint * 34.0));

                #include <tonemapping_fragment>`,
              );
          };

          m.material = iceMat;
        }
      });
      this.floeMesh = root;
      this.floeGroup.add(root);
    });

    // 2. Snowy Pine Trees on surrounding islands
    loader.load('assets/models/pine_tree.glb', (gltf) => {
      const treePlacements = [
        [-14, 1.4, -18, 1.15],
        [-19, 1.4, -22, 1.45],
        [-11, 1.4, -24, 0.95],
        [15, 1.7, -19, 1.25],
        [21, 1.7, -23, 1.5],
        [13, 1.7, -26, 1.0],
        [-7, 2.2, -34, 1.5],
        [4, 2.2, -36, 1.7],
        [10, 2.2, -33, 1.3],
        [-29, 1.2, -6, 1.35],
        [29, 1.3, -8, 1.3],
      ];
      for (const [x, y, z, s] of treePlacements) {
        const clone = gltf.scene.clone(true);
        clone.position.set(x, y, z);
        clone.scale.setScalar(s);
        clone.rotation.y = Math.random() * Math.PI * 2;
        clone.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        this.scene.add(clone);
      }
    });

    // 3. Distant Alpine Ice Mountains ringing the horizon (mid ring + far snow-capped silhouette range!)
    loader.load('assets/models/ice_mountain.glb', (gltf) => {
      gltf.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          const mesh = o as THREE.Mesh;
          const origMat = mesh.material as THREE.MeshStandardMaterial;
          if (origMat && origMat.isMeshStandardMaterial) {
            origMat.normalMap = this.iceMicroNormalTex;
            origMat.normalScale = new THREE.Vector2(0.52, 0.52);
            origMat.roughness = Math.min(origMat.roughness ?? 0.5, 0.34);
            origMat.envMapIntensity = 1.25;
            origMat.emissive = new THREE.Color(0x0c4a6e);
            origMat.emissiveIntensity = 0.16;
          }
        }
      });

      const mtnPlacements = [
        // Mid-horizon alpine peaks
        [-42, -0.5, -58, 2.4, 0.4],
        [-12, -0.5, -68, 2.9, 1.1],
        [20, -0.5, -64, 2.6, -0.5],
        [48, -0.5, -52, 2.2, 2.0],
        [-62, -0.5, -24, 2.0, 0.9],
        [62, -0.5, -24, 2.1, -1.2],
        // Far snow-capped mountain range silhouettes for deep 3-layer atmospheric parallax
        [-84, -1.2, -108, 4.6, 0.8],
        [-32, -1.2, -118, 5.2, 2.1],
        [18, -1.2, -122, 5.5, -0.9],
        [72, -1.2, -106, 4.8, 1.5],
      ];
      for (const [x, y, z, s, ry] of mtnPlacements) {
        const clone = gltf.scene.clone(true);
        clone.position.set(x, y, z);
        clone.scale.setScalar(s);
        clone.rotation.y = ry;
        this.scene.add(clone);
      }
    });

    // 4. Cute Waddling Spectator Penguins on the snowy banks around the lake!
    loader.load('assets/models/penguin.glb', (gltf) => {
      const pengPlacements: Array<[number, number, number, number, number, -1 | 1]> = [
        // Front-left snowy bank (pair of spectators)
        [-6.3, 0.72, -7.8, 0.82, 0.68, -1],
        [-8.4, 0.72, -9.2, 0.74, 0.56, 1],
        // Front-right snowy bank (pair of spectators)
        [6.3, 0.72, -8.0, 0.84, -0.68, 1],
        [8.5, 0.72, -9.4, 0.76, -0.54, -1],
        // Mid-distance snowy banks
        [-10.4, 0.8, -14.8, 0.88, 0.42, -1],
        [10.2, 0.8, -15.2, 0.88, -0.45, 1],
      ];
      for (let i = 0; i < pengPlacements.length; i++) {
        const [x, y, z, s, ry, tumbleDir] = pengPlacements[i];
        const wrapper = new THREE.Group();
        const clone = gltf.scene.clone(true);
        clone.scale.setScalar(s);
        clone.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        const leftFlipper = clone.getObjectByName('LeftFlipper') ?? null;
        const rightFlipper = clone.getObjectByName('RightFlipper') ?? null;

        wrapper.add(clone);
        const pengShadow = this.createContactShadow(0.55 * s);
        pengShadow.position.set(0, 0.02, 0);
        wrapper.add(pengShadow);

        wrapper.position.set(x, y, z);
        wrapper.rotation.y = ry;
        this.scene.add(wrapper);
        this.penguins.push({
          root: wrapper,
          body: clone,
          leftFlipper,
          rightFlipper,
          baseX: x,
          baseY: y,
          baseZ: z,
          baseRotY: ry,
          phase: i * 1.35,
          excitement: 0,
          tumbleDir,
          tumbleProgress: 0,
        });
      }

      // Build 3 pooled 3D Chaotic Penguin Raiders attached to the hero ice floe
      const fishBodyMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.25,
        roughness: 0.18,
        metalness: 0.55,
        clearcoat: 0.9,
      });
      const fishTailMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.35,
      });
      for (let r = 0; r < 3; r++) {
        const raiderRoot = new THREE.Group();
        raiderRoot.visible = false;
        const clone = gltf.scene.clone(true);
        clone.scale.setScalar(0.62);
        clone.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        const leftFlipper = clone.getObjectByName('LeftFlipper') ?? null;
        const rightFlipper = clone.getObjectByName('RightFlipper') ?? null;
        raiderRoot.add(clone);

        const shadow = this.createContactShadow(0.46);
        shadow.position.set(0, 0.02, 0);
        raiderRoot.add(shadow);

        // Cute shiny snatched arctic fish held in the raider's beak when it steals an item!
        const fishProp = new THREE.Group();
        const fBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), fishBodyMat);
        fBody.scale.set(1.65, 0.72, 0.55);
        fishProp.add(fBody);
        const fTail = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.14, 5), fishTailMat);
        fTail.rotation.z = Math.PI * 0.5;
        fTail.position.set(-0.18, 0, 0);
        fishProp.add(fTail);
        fishProp.position.set(0, 0.62, 0.34);
        fishProp.visible = false;
        raiderRoot.add(fishProp);

        this.floeGroup.add(raiderRoot);
        this.raiderRigs.push({
          root: raiderRoot,
          body: clone,
          leftFlipper,
          rightFlipper,
          fishProp,
        });
      }
    });
  }

  public addSuddenCrack(side: -1 | 1): void {
    this.cameraJolt = 1.0;
    this.joltDir = side;

    // Excite spectator penguins!
    for (const p of this.penguins) {
      p.excitement = 1.0;
    }

    // Build a sharp high-contrast crystalline spiderweb crack network right on top of the 0.84m ice floe
    const crackNet = new THREE.Group();
    // Aim cracks across the forward visible half of the ice floe (z in [-3.4, 0.2])
    const baseAngle =
      side > 0
        ? -Math.PI * 0.22 + (Math.random() - 0.5) * 0.48
        : -Math.PI * 0.78 + (Math.random() - 0.5) * 0.48;

    const addJaggedBranch = (startX: number, startZ: number, angle: number, length: number, width: number, depth: number) => {
      const segments = 5;
      let cx = startX;
      let cz = startZ;
      let curAngle = angle;

      for (let s = 0; s < segments; s++) {
        const segLen = (length / segments) * (0.85 + Math.random() * 0.35);
        curAngle += (Math.random() - 0.5) * 0.42;
        const nx = cx + Math.cos(curAngle) * segLen;
        const nz = cz + Math.sin(curAngle) * segLen;

        // Clamp inside floe radius (~3.6)
        if (Math.hypot(nx, nz) > 3.65) break;

        const mx = (cx + nx) * 0.5;
        const mz = (cz + nz) * 0.5;
        const segW = width * (1 - (s / segments) * 0.36);
        const rotY = -Math.atan2(nz - cz, nx - cx);

        // Sharp procedural 1024x256 jagged fracture ribbon (cyan glow + frosted bevel + dark chasm + micro-splinters)
        const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(segLen * 1.14, segW * 2.35), this.crackRibbonMat);
        ribbon.rotation.x = -Math.PI / 2;
        ribbon.rotation.z = rotY;
        ribbon.position.set(mx, 0.862, mz);
        crackNet.add(ribbon);

        // Glowing subsurface cyan fissure halo on primary branches for dramatic glacial depth
        if (depth > 0) {
          const glow = new THREE.Mesh(new THREE.PlaneGeometry(segLen * 1.18, segW * 3.1), this.crackGlowMat);
          glow.rotation.x = -Math.PI / 2;
          glow.rotation.z = rotY;
          glow.position.set(mx, 0.858, mz);
          crackNet.add(glow);
        }

        // Sub-branches for dramatic spiderweb look
        if (depth > 0 && s >= 1 && s <= 3) {
          const branchSide = s % 2 === 0 ? 1 : -1;
          addJaggedBranch(nx, nz, curAngle + branchSide * (0.55 + Math.random() * 0.4), length * 0.58, segW * 0.72, depth - 1);
        }

        cx = nx;
        cz = nz;
      }
    };

    // Start crack from outer forward edge toward the player's feet!
    const startR = 3.35;
    const sx = Math.cos(baseAngle) * startR;
    const sz = Math.sin(baseAngle) * startR;
    addJaggedBranch(sx, sz, baseAngle + Math.PI + (Math.random() - 0.5) * 0.25, 3.9, 0.2, 1);

    this.crackGroup.add(crackNet);
    this.crackMeshes.push(crackNet);

    // Pulse water ripples + spawn flying ice shards & glowing 3D frost-burst crystal particles!
    this.ripplePulse = 1.0;
    this.spawnShards(6, sx, 0.85, sz, 3.4);
    this.spawnFrostBurst(14, sx * 0.65, 0.88, sz * 0.65, 2.4, 0x7df9ff);
  }

  private spawnFrostBurst(
    count: number,
    ox: number,
    oy: number,
    oz: number,
    spread: number,
    colorHex: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.frostBurstTex,
        color: colorHex,
        transparent: true,
        alphaTest: 0.02,
        opacity: 0.84,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const baseScale = 0.18 + Math.random() * 0.26;
      sprite.position.set(
        ox + (Math.random() - 0.5) * 1.4,
        oy + Math.random() * 0.25,
        oz + (Math.random() - 0.5) * 1.4,
      );
      sprite.scale.setScalar(baseScale);
      this.scene.add(sprite);
      const maxLife = 0.65 + Math.random() * 0.65;
      this.frostBursts.push({
        mesh: sprite,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * spread,
          1.4 + Math.random() * 2.6,
          (Math.random() - 0.5) * spread,
        ),
        baseScale,
        life: maxLife,
        maxLife,
      });
    }
  }

  public triggerPenguinCheer(): void {
    this.penguinCheerTimer = 2.4;
    for (const p of this.penguins) {
      p.excitement = 1.0;
    }
  }

  public triggerRaiderSplash(floeX: number, floeZ: number): void {
    const worldX = floeX * this.smoothFloeScale;
    const worldZ = -0.2 + floeZ * this.smoothFloeScale;
    this.ripplePulse = Math.max(this.ripplePulse, 0.72);
    this.spawnWaterSplash(16, worldX, 0.12, worldZ, floeX >= 0 ? 1 : -1);
    this.spawnFrostBurst(6, worldX, 0.25, worldZ, 2.2, 0xe0f7ff);
  }

  public triggerSlipperyBurst(): void {
    // Shimmering wet-ice frost crystals rising around the slippery patch on the hero floe
    this.spawnFrostBurst(12, 0, 0.88, -0.55, 2.2, 0x67e8f9);
  }

  public triggerAuroraBurst(duration = 4.2): void {
    this.auroraBurstTimer = Math.max(this.auroraBurstTimer, duration);
    // Celebratory 3D aurora frost-sparkle fountain rising around the floe!
    if (duration >= 4.0) {
      this.spawnFrostBurst(14, 0, 0.9, -1.6, 4.4, 0x34f5c5);
    }
  }

  public triggerShatter(tipSide: number): void {
    if (this.shattered) return;
    this.shattered = true;
    this.fallProgress = 0;
    this.ripplePulse = 1.0;
    this.waterUniforms.uShattered.value = 1;

    if (this.floeMesh) {
      this.floeMesh.visible = false;
    }
    this.glacialShelfMesh.visible = false;
    this.slipperyPatchMesh.visible = false;
    this.crackGroup.visible = false;
    this.bootsGroup.visible = false;
    for (const r of this.raiderRigs) {
      r.root.visible = false;
    }

    const ox = tipSide * 0.45;
    const oz = -2.0;

    // 1. Dramatic burst of 36 sharp faceted glossy PBR ice shards!
    this.spawnShards(36, ox, 0.65, oz, 8.8);

    // 2. High-impact water droplets & white foam spray erupting upward and outward
    this.spawnWaterSplash(56, ox, 0.25, oz, tipSide);

    // 3. Rising glacial mist & frost burst cloud
    this.spawnFrostBurst(22, ox, 0.45, oz, 5.2, 0xdff8ff);

    // 4. Swirling snowflake vortex erupting around the impact zone
    this.triggerSwirlSnow(ox, oz);

    // Move splash rings to impact point
    this.splashRing.position.set(ox, 0.1, oz);
    this.splashRingOuter.position.set(ox, 0.08, oz);

    // 5. Reset penguin tumble progress so they comically topple over on the snowy banks!
    for (const p of this.penguins) {
      p.tumbleProgress = 0;
    }
  }

  private spawnWaterSplash(count: number, ox: number, oy: number, oz: number, tipSide: number): void {
    for (let i = 0; i < count; i++) {
      const isFoam = i % 2 === 0;
      const mesh = new THREE.Mesh(
        this.splashDropGeo,
        isFoam ? this.splashFoamMat : this.splashWaterMat,
      );
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const radial = 0.5 + Math.random() * 1.4;
      const outSpeed = 2.0 + Math.random() * 5.2;
      const upSpeed = 3.8 + Math.random() * 5.8;
      const baseScale = isFoam ? 0.8 + Math.random() * 1.15 : 0.6 + Math.random() * 0.85;

      mesh.position.set(
        ox + Math.cos(ang) * radial,
        oy + Math.random() * 0.3,
        oz + Math.sin(ang) * radial,
      );
      mesh.scale.setScalar(baseScale);
      this.scene.add(mesh);

      const maxLife = 1.1 + Math.random() * 0.95;
      this.splashDrops.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(ang) * outSpeed + tipSide * 0.8,
          upSpeed,
          Math.sin(ang) * outSpeed - 0.6,
        ),
        baseScale,
        life: maxLife,
        maxLife,
      });
    }
  }

  private triggerSwirlSnow(ox: number, oz: number): void {
    this.swirlSnowMeta = [];
    const count = this.swirlSnowPositions.length / 3;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const radius = 0.6 + Math.random() * 1.8;
      const y = 0.25 + Math.random() * 1.2;
      this.swirlSnowMeta.push({
        angle,
        radius,
        radialSpeed: 1.4 + Math.random() * 2.8,
        angularSpeed: (i % 2 === 0 ? 1 : -1) * (2.6 + Math.random() * 3.2),
        y,
        vy: 1.1 + Math.random() * 2.3,
        originX: ox,
        originZ: oz,
      });
      this.swirlSnowPositions[i * 3] = ox + Math.cos(angle) * radius;
      this.swirlSnowPositions[i * 3 + 1] = y;
      this.swirlSnowPositions[i * 3 + 2] = oz + Math.sin(angle) * radius;
    }
    this.swirlSnowPoints.geometry.attributes.position.needsUpdate = true;
    this.swirlSnowTimer = 2.6;
    this.swirlSnowMat.opacity = 0.95;
    this.swirlSnowPoints.visible = true;
  }

  private spawnShards(count: number, ox: number, oy: number, oz: number, spread: number): void {
    for (let i = 0; i < count; i++) {
      const radius = 0.24 + Math.random() * 0.48;
      const geo =
        i % 3 === 0
          ? new THREE.TetrahedronGeometry(radius * 1.15, 0)
          : new THREE.OctahedronGeometry(radius, 0);
      geo.scale(1.1 + Math.random() * 0.55, 0.34 + Math.random() * 0.26, 0.9 + Math.random() * 0.5);
      const mesh = new THREE.Mesh(geo, i % 2 === 0 ? this.shardLightMat : this.shardCyanMat);
      mesh.position.set(
        ox + (Math.random() - 0.5) * 2.4,
        oy + Math.random() * 0.35,
        oz + (Math.random() - 0.5) * 2.4,
      );
      this.scene.add(mesh);
      const maxLife = 2.4 + Math.random() * 0.9;
      this.shards.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * spread,
          2.6 + Math.random() * 4.8,
          (Math.random() - 0.5) * spread - 1.1,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
          (Math.random() - 0.5) * 10,
        ),
        life: maxLife,
        maxLife,
      });
    }
  }

  private createReplayExplorer(): {
    root: THREE.Group;
    bodyPivot: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    hatMount: THREE.Group;
    hats: Record<HatId, THREE.Group>;
  } {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const parkaMat = new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.65,
      flatShading: true,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.78,
      flatShading: true,
    });
    const scarfMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.68,
      flatShading: true,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xffdbba,
      roughness: 0.55,
    });
    const mittenMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      roughness: 0.6,
      flatShading: true,
    });
    const bootMat = new THREE.MeshStandardMaterial({
      color: 0x7c2d12,
      roughness: 0.72,
      flatShading: true,
    });
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    // Chunky boots
    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.4), bootMat);
      boot.position.set(side * 0.2, 0.12, 0.04);
      boot.castShadow = true;
      bodyPivot.add(boot);
    }

    // Puffy parka torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.86, 8), parkaMat);
    torso.position.set(0, 0.66, 0);
    torso.castShadow = true;
    bodyPivot.add(torso);

    // Fur collar + red scarf wrap
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.085, 6, 10), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.07, 0);
    bodyPivot.add(collar);

    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 6, 10), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 1.13, 0);
    bodyPivot.add(scarf);

    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.44, 0.06), scarfMat);
    scarfTail.position.set(0.22, 0.96, 0.24);
    scarfTail.rotation.set(0.35, 0.2, -0.35);
    bodyPivot.add(scarfTail);

    // Expressive cartoon head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.31, 10, 8), skinMat);
    head.position.set(0, 1.42, 0);
    head.castShadow = true;
    bodyPivot.add(head);

    // Wide terrified cartoon eyes (facing +Z toward the cinematic replay camera)
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 6), eyeWhiteMat);
      eye.position.set(side * 0.11, 1.46, 0.25);
      bodyPivot.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), pupilMat);
      pupil.position.set(side * 0.11, 1.46, 0.318);
      bodyPivot.add(pupil);
    }

    // Open panicked "O" scream mouth
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({ color: 0x7f1d1d }));
    mouth.scale.set(0.95, 1.25, 0.5);
    mouth.position.set(0, 1.30, 0.27);
    bodyPivot.add(mouth);

    // Articulated flailing arms + mittens
    const buildArm = (side: -1 | 1): THREE.Group => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.34, 0.98, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.56, 7), parkaMat);
      sleeve.position.set(side * 0.22, 0, 0);
      sleeve.rotation.z = side * Math.PI * 0.5;
      arm.add(sleeve);
      const mit = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6), mittenMat);
      mit.position.set(side * 0.52, 0, 0);
      arm.add(mit);
      return arm;
    };
    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    bodyPivot.add(leftArm);
    bodyPivot.add(rightArm);

    // Wobbling Hat Mount with all 3 unlockable comical hats
    const hatMount = new THREE.Group();
    hatMount.position.set(0, 1.66, 0);
    bodyPivot.add(hatMount);

    // 1. Frozen Icicle Crown (glossy glacial clearcoat + iridescence)
    const icicleCrown = new THREE.Group();
    const crownBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.31, 0.12, 16),
      new THREE.MeshPhysicalMaterial({ color: 0xfde047, roughness: 0.22, metalness: 0.55, clearcoat: 0.8 }),
    );
    icicleCrown.add(crownBand);
    const spikeMat = new THREE.MeshPhysicalMaterial({
      color: 0x99e9ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.28,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 0.45,
      envMapIntensity: 1.4,
    });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.34, 6), spikeMat);
      spike.position.set(Math.cos(a) * 0.22, 0.20, Math.sin(a) * 0.22);
      icicleCrown.add(spike);
    }
    hatMount.add(icicleCrown);

    // 2. Warm Wool Beanie (velvety fabric sheen)
    const woolBeanie = new THREE.Group();
    const beanieDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshPhysicalMaterial({ color: 0xf97316, roughness: 0.85, sheen: 0.85, sheenColor: new THREE.Color(0xffedd5) }),
    );
    beanieDome.position.y = -0.02;
    woolBeanie.add(beanieDome);
    const beanieCuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.30, 0.075, 10, 18),
      new THREE.MeshPhysicalMaterial({ color: 0xfef08a, roughness: 0.82, sheen: 0.7, sheenColor: new THREE.Color(0xffffff) }),
    );
    beanieCuff.rotation.x = Math.PI / 2;
    woolBeanie.add(beanieCuff);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), trimMat);
    pom.position.y = 0.34;
    woolBeanie.add(pom);
    hatMount.add(woolBeanie);

    // 3. Viking Helmet (brushed steel + burnished gold rim)
    const vikingHelmet = new THREE.Group();
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, roughness: 0.24, metalness: 0.78, clearcoat: 0.5 }),
    );
    vikingHelmet.add(helmDome);
    const helmRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.31, 0.06, 10, 18),
      new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, roughness: 0.26, metalness: 0.72, clearcoat: 0.4 }),
    );
    helmRim.rotation.x = Math.PI / 2;
    vikingHelmet.add(helmRim);
    const hornMat = new THREE.MeshPhysicalMaterial({ color: 0xfef9c3, roughness: 0.42, clearcoat: 0.35 });
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.42, 10), hornMat);
      horn.position.set(side * 0.38, 0.20, 0);
      horn.rotation.z = -side * 0.65;
      vikingHelmet.add(horn);
    }
    hatMount.add(vikingHelmet);

    // 4. Fancy Top Hat (glossy black silk cylinder, curved brim, crimson satin ribbon & gold buckle)
    const topHat = new THREE.Group();
    const silkMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      roughness: 0.25,
      metalness: 0.12,
      clearcoat: 0.65,
    });
    const topBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.05, 20), silkMat);
    topBrim.position.y = 0.02;
    topHat.add(topBrim);
    const topCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.27, 0.52, 20), silkMat);
    topCrown.position.y = 0.28;
    topHat.add(topCrown);
    const topRibbon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.285, 0.28, 0.11, 20),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
    );
    topRibbon.position.y = 0.10;
    topHat.add(topRibbon);
    const topBuckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.11, 0.05),
      new THREE.MeshPhysicalMaterial({ color: 0xfde047, roughness: 0.22, metalness: 0.7 }),
    );
    topBuckle.position.set(0, 0.10, 0.28);
    topHat.add(topBuckle);
    hatMount.add(topHat);

    // 5. Propeller Cap (colorful beanie dome + visor + animated spinning 3D propeller blades!)
    const propellerCap = new THREE.Group();
    const capDomeColors = [0xef4444, 0xfacc15, 0x38bdf8, 0x22c55e];
    for (let i = 0; i < 4; i++) {
      const panel = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 10, (i * Math.PI) / 2, Math.PI / 2, 0, Math.PI * 0.54),
        new THREE.MeshStandardMaterial({ color: capDomeColors[i], roughness: 0.68 }),
      );
      propellerCap.add(panel);
    }
    const capVisor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.30, 0.34, 0.04, 16, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 }),
    );
    capVisor.position.set(0, 0.01, 0.14);
    capVisor.rotation.x = 0.15;
    propellerCap.add(capVisor);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.032, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.35, metalness: 0.35 }),
    );
    stem.position.y = 0.36;
    propellerCap.add(stem);

    const bladesGroup = new THREE.Group();
    bladesGroup.position.y = 0.43;
    const blade1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.022, 0.09),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.38 }),
    );
    const blade2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.022, 0.54),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.38 }),
    );
    const hub = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.3 }),
    );
    bladesGroup.add(blade1, blade2, hub);
    propellerCap.add(bladesGroup);
    this.replayPropellerBlades = bladesGroup;
    hatMount.add(propellerCap);

    return {
      root,
      bodyPivot,
      leftArm,
      rightArm,
      hatMount,
      hats: {
        icicle_crown: icicleCrown,
        wool_beanie: woolBeanie,
        viking_helmet: vikingHelmet,
        top_hat: topHat,
        propeller_cap: propellerCap,
      },
    };
  }

  public setReplayMode(
    active: boolean,
    frame: ReplayFrame | null,
    progress: number,
    tipSide: -1 | 1,
    hatId: HatId,
  ): void {
    this.replayActive = active;
    this.replayFrame = frame;
    this.replayProgress = progress;
    this.replayTipSide = tipSide;

    if (!active || !frame) {
      this.replayPrevShattered = false;
      this.replayExplorerGroup.visible = false;
      this.leftMitten.visible = true;
      this.rightMitten.visible = true;
      return;
    }

    // Show 3rd-person explorer & hide 1st-person mittens during cinematic instant replay
    this.replayExplorerGroup.visible = true;
    this.leftMitten.visible = false;
    this.rightMitten.visible = false;
    for (const [id, group] of Object.entries(this.replayHats) as [HatId, THREE.Group][]) {
      group.visible = id === hatId;
    }

    // Sync floe shatter / restore when the replay starts or loops across the shatter frame!
    if (frame.shattered && !this.replayPrevShattered) {
      this.shattered = false;
      this.triggerShatter(tipSide);
    } else if (!frame.shattered && (this.replayPrevShattered || this.shattered)) {
      this.shattered = false;
      this.fallProgress = 0;
      this.waterUniforms.uShattered.value = 0;
      if (this.floeMesh) this.floeMesh.visible = true;
      this.glacialShelfMesh.visible = true;
      this.crackGroup.visible = true;
      this.bootsGroup.visible = false;
      for (const sh of this.shards) this.scene.remove(sh.mesh);
      this.shards = [];
      for (const drop of this.splashDrops) this.scene.remove(drop.mesh);
      this.splashDrops = [];
      for (const p of this.penguins) p.tumbleProgress = 0;
      (this.splashRing.material as THREE.MeshBasicMaterial).opacity = 0;
      (this.splashRingOuter.material as THREE.MeshBasicMaterial).opacity = 0;
    }
    this.replayPrevShattered = frame.shattered;
    this.shattered = frame.shattered;
    this.fallProgress = frame.fallProgress;
    this.bootsGroup.visible = false;
  }

  public triggerCameraSwoop(dir: -1 | 1 = 1, intensity = 1.0): void {
    this.swoopDir = dir;
    this.swoopImpulse = Math.min(1.6, Math.max(this.swoopImpulse, intensity));
    this.fovImpulse = Math.min(10, Math.max(this.fovImpulse, 4.8 * intensity));
    this.cameraJolt = Math.min(1.35, Math.max(this.cameraJolt, 0.72 * intensity));
    this.joltDir = dir;
  }

  public reset(): void {
    this.replayActive = false;
    this.replayFrame = null;
    this.replayPrevShattered = false;
    this.replayExplorerGroup.visible = false;
    this.leftMitten.visible = true;
    this.rightMitten.visible = true;
    this.shattered = false;
    this.fallProgress = 0;
    this.cameraJolt = 0;
    this.swoopImpulse = 0;
    this.swoopX = 0;
    this.swoopY = 0;
    this.swoopZ = 0;
    this.swoopRoll = 0;
    this.swoopPitch = 0;
    this.fovImpulse = 0;
    this.smoothFloeScale = 1.0;
    this.floeGroup.scale.set(1, 1, 1);
    this.bootsGroup.scale.set(1, 1, 1);
    if (Math.abs(this.camera.fov - this.baseFov) > 0.05) {
      this.camera.fov = this.baseFov;
      this.currentFov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }
    this.penguinCheerTimer = 0;
    this.swirlSnowTimer = 0;
    this.swirlSnowPoints.visible = false;
    this.swirlSnowMat.opacity = 0;
    this.waterUniforms.uShattered.value = 0;

    if (this.floeMesh) {
      this.floeMesh.visible = true;
    }
    this.glacialShelfMesh.visible = true;
    this.slipperyPatchMesh.visible = false;
    this.slipperyUniforms.uStrength.value = 0;
    this.crackGroup.visible = true;
    this.bootsGroup.visible = true;

    for (const cm of this.crackMeshes) {
      this.crackGroup.remove(cm);
    }
    this.crackMeshes = [];

    for (const sh of this.shards) {
      this.scene.remove(sh.mesh);
    }
    this.shards = [];

    for (const drop of this.splashDrops) {
      this.scene.remove(drop.mesh);
    }
    this.splashDrops = [];

    for (const fb of this.frostBursts) {
      this.scene.remove(fb.mesh);
    }
    this.frostBursts = [];

    for (const p of this.penguins) {
      p.excitement = 0;
      p.tumbleProgress = 0;
      p.root.position.set(p.baseX, p.baseY, p.baseZ);
      p.root.rotation.set(0, p.baseRotY, 0);
      if (p.leftFlipper) p.leftFlipper.rotation.set(0, 0, 0);
      if (p.rightFlipper) p.rightFlipper.rotation.set(0, 0, 0);
    }
    for (const r of this.raiderRigs) {
      r.root.visible = false;
      r.fishProp.visible = false;
    }

    const ringMat = this.splashRing.material as THREE.MeshBasicMaterial;
    ringMat.opacity = 0;
    this.splashRing.scale.setScalar(1);

    const outerMat = this.splashRingOuter.material as THREE.MeshBasicMaterial;
    outerMat.opacity = 0;
    this.splashRingOuter.scale.setScalar(1);
  }

  public update(dt: number, player: PlayerState, isGameOver: boolean): void {
    this.elapsed += dt;
    this.cameraJolt = Math.max(0, this.cameraJolt - dt * 3.8);
    this.swoopImpulse = Math.max(0, this.swoopImpulse - dt * 1.9);
    this.fovImpulse = Math.max(0, this.fovImpulse - dt * 8.5);
    this.penguinCheerTimer = Math.max(0, this.penguinCheerTimer - dt);
    this.auroraBurstTimer = Math.max(0, this.auroraBurstTimer - dt);
    this.ripplePulse = Math.max(0, this.ripplePulse - dt * 1.4);
    this.waterUniforms.uRipplePulse.value = this.ripplePulse;

    // 0. Smoothly blend atmospheric sky dome, lighting, volumetric god-rays & aurora borealis trails
    const preset = ATMOSPHERE_PRESETS[player.atmosphere] ?? ATMOSPHERE_PRESETS.sunny;
    const atmoLerp = Math.min(1, dt * 1.8);
    this.skyUniforms.uZenith.value.lerp(preset.zenith, atmoLerp);
    this.skyUniforms.uMidSky.value.lerp(preset.midSky, atmoLerp);
    this.skyUniforms.uHorizon.value.lerp(preset.horizon, atmoLerp);
    this.skyUniforms.uGround.value.lerp(preset.ground, atmoLerp);
    this.skyUniforms.uAuroraTint.value.lerp(preset.auroraTint, atmoLerp);
    this.waterUniforms.uAuroraTint.value.lerp(preset.auroraTint, atmoLerp);
    this.waterUniforms.uSkyHorizon.value.lerp(preset.horizon, atmoLerp);
    this.iceUniforms.uAuroraTint.value.lerp(preset.auroraTint, atmoLerp);
    this.iceUniforms.uIntegrity.value = Math.max(0, Math.min(1, player.iceIntegrity / 100));
    this.iceUniforms.uSlippery.value = player.slipperyIntensity;
    this.hemiLight.intensity += (preset.hemiIntensity - this.hemiLight.intensity) * atmoLerp;
    this.hemiLight.color.lerp(preset.hemiSky, atmoLerp);
    this.sunLight.intensity += (preset.sunIntensity - this.sunLight.intensity) * atmoLerp;
    this.sunLight.color.lerp(preset.sunColor, atmoLerp);
    this.rimLight.intensity += (preset.rimIntensity - this.rimLight.intensity) * atmoLerp;
    this.rimLight.color.lerp(preset.rimColor, atmoLerp);

    const isExtremeStormActive =
      player.isExtremeWindstorm &&
      (player.windPhase === 'telegraph' || player.windPhase === 'gust' || player.windPhase === 'subsiding');
    const isAuroraTransition = this.auroraBurstTimer > 0;
    const stormTarget = isExtremeStormActive
      ? 1.0
      : Math.min(0.45, Math.abs(player.windForce) * 0.45);
    this.skyUniforms.uTime.value = this.elapsed;
    this.skyUniforms.uStorm.value += (stormTarget - this.skyUniforms.uStorm.value) * Math.min(1, dt * 2.5);

    // Swirling Aurora Borealis particle trails: vivid during level transitions & extreme windstorms,
    // softly ambient in aurora/vortex night skies, fading in and out smoothly!
    const auroraTarget = isAuroraTransition
      ? 1.0
      : isExtremeStormActive
        ? 0.96
        : player.atmosphere === 'vortex'
          ? 0.48
          : player.atmosphere === 'aurora'
            ? 0.42
            : 0.0;
    const auroraRate = auroraTarget > this.auroraOpacity ? 1.85 : 1.05;
    this.auroraOpacity += (auroraTarget - this.auroraOpacity) * (1 - Math.exp(-auroraRate * dt));
    if (this.auroraOpacity < 0.004 && auroraTarget === 0) this.auroraOpacity = 0;

    const skyAuroraTarget = Math.max(
      preset.auroraStrength,
      isAuroraTransition || isExtremeStormActive ? 1.45 : 0,
    );
    this.skyUniforms.uAuroraStrength.value +=
      (skyAuroraTarget - this.skyUniforms.uAuroraStrength.value) * Math.min(1, dt * 2.0);

    this.auroraUniforms.uTime.value = this.elapsed;
    this.auroraUniforms.uOpacity.value = this.auroraOpacity;
    const targetSwirl = isExtremeStormActive ? 1.0 : isAuroraTransition ? 0.65 : 0.15;
    this.auroraUniforms.uSwirlBoost.value +=
      (targetSwirl - this.auroraUniforms.uSwirlBoost.value) * Math.min(1, dt * 2.5);
    this.auroraUniforms.uWindDir.value =
      isExtremeStormActive && player.windDir !== 0 ? player.windDir : 1.0;
    this.auroraTrailPoints.visible = this.auroraOpacity > 0.006;

    this.godRayUniforms.uTime.value = this.elapsed;
    this.godRayUniforms.uIntensity.value =
      preset.godRayBase * (1.0 - this.skyUniforms.uStorm.value * 0.52);
    this.iceUniforms.uTime.value = this.elapsed;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerp(preset.fogColor, atmoLerp);
      const targetDensity = preset.fogDensity + this.skyUniforms.uStorm.value * 0.0065;
      this.scene.fog.density += (targetDensity - this.scene.fog.density) * Math.min(1, dt * 2.2);
    }

    // 1. Update GPU arctic ocean wave uniforms + scrolling wavelet normals for crisp sun glints
    this.waterUniforms.uTime.value = this.elapsed;
    this.waterUniforms.uWind.value = player.windForce;
    this.waterNormalTex.offset.x = (this.waterNormalTex.offset.x + dt * (0.045 + player.windForce * 0.08)) % 1;
    this.waterNormalTex.offset.y = (this.waterNormalTex.offset.y + dt * 0.032) % 1;

    // 2. Float, tilt, and progressively shrink the hero ice floe (in Endless Blizzard) while keeping boots proportional
    const targetFloeScale = Math.max(0.42, Math.min(1.0, player.floeScale || 1.0));
    this.smoothFloeScale += (targetFloeScale - this.smoothFloeScale) * Math.min(1, dt * 4.5);
    this.floeGroup.scale.set(this.smoothFloeScale, 1, this.smoothFloeScale);
    const invBootScale = 1 / Math.max(0.58, this.smoothFloeScale);
    this.bootsGroup.scale.set(invBootScale, 1, invBootScale);

    const buoyY = Math.sin(this.elapsed * 2.1) * 0.06;
    const floeRoll = -player.tilt * 0.28;
    const floePitch = Math.sin(this.elapsed * 1.4) * 0.035;
    this.floeGroup.position.y = -0.18 + buoyY;
    this.floeGroup.rotation.set(floePitch, 0, floeRoll);
    const shelfMat = this.glacialShelfMesh.material as THREE.MeshBasicMaterial;
    shelfMat.opacity = 0.26 + 0.06 * Math.sin(this.elapsed * 1.8);

    // Expressive first-person boot animations: weight shift, unweighted heel lift & slippery-ice shiver
    if (this.leftBoot && this.rightBoot && !this.shattered) {
      const slipShiver =
        (player.slipperyIntensity * 0.024 + Math.max(0, Math.abs(player.tilt) - 0.55) * 0.03) *
        Math.sin(this.elapsed * 34);
      const leftLift = Math.max(0, player.tilt) * 0.14;
      const rightLift = Math.max(0, -player.tilt) * 0.14;
      this.leftBoot.position.set(-0.42 + slipShiver, 0.83 + leftLift, 0.52 - leftLift * 0.25);
      this.leftBoot.rotation.set(leftLift * 1.35, 0.12 + slipShiver * 2.5, -leftLift * 0.9);
      this.rightBoot.position.set(0.42 - slipShiver, 0.83 + rightLift, 0.52 - rightLift * 0.25);
      this.rightBoot.rotation.set(rightLift * 1.35, -0.12 - slipShiver * 2.5, rightLift * 0.9);
    }

    // Slippery ice patch hazard overlay on top of the hero floe
    this.slipperyUniforms.uTime.value = this.elapsed;
    this.slipperyUniforms.uStrength.value = this.shattered ? 0 : player.slipperyIntensity;
    this.slipperyUniforms.uTilt.value = player.tilt;
    this.slipperyPatchMesh.visible = !this.shattered && player.slipperyIntensity > 0.008;

    // 3. Dynamic Cinematic First-Person Camera OR 3rd-Person Slow-Motion Instant Replay Camera
    const joltRoll = Math.sin(this.cameraJolt * 26) * this.cameraJolt * 0.08 * this.joltDir;
    const joltY = Math.sin(this.cameraJolt * 32) * this.cameraJolt * 0.08;
    const gustMag = Math.min(1, Math.abs(player.windForce));
    const normDanger = Math.min(1, Math.abs(player.tilt) / Math.max(0.65, player.safeBalanceLimit || 1));
    const closeFall = Math.max(0, (normDanger - 0.58) / 0.42);
    const stormDrive = isExtremeStormActive ? Math.max(0.35, gustMag) : 0;

    // Cinematic swoop targets during extreme windstorms, close falls, and crack/groan impulses
    const windSign = player.windDir !== 0 ? player.windDir : Math.sign(player.windForce);
    const tiltSign = player.tilt >= 0 ? 1 : -1;
    const impulseWave = Math.sin(this.swoopImpulse * Math.PI * 1.15) * this.swoopImpulse;

    const targetSwoopX =
      windSign * stormDrive * 0.36 +
      tiltSign * closeFall * closeFall * 0.28 +
      this.swoopDir * impulseWave * 0.22;
    const targetSwoopY =
      -closeFall * 0.22 -
      stormDrive * 0.09 -
      Math.abs(impulseWave) * 0.14;
    const targetSwoopZ =
      stormDrive * 0.24 -
      closeFall * 0.18 +
      impulseWave * 0.12;
    const targetSwoopRoll =
      -windSign * stormDrive * 0.13 -
      tiltSign * closeFall * 0.12 +
      this.swoopDir * impulseWave * 0.095;
    const targetSwoopPitch =
      -closeFall * 0.11 -
      stormDrive * 0.045 -
      Math.abs(impulseWave) * 0.065;

    const swoopLerp = 1 - Math.exp(-7.5 * dt);
    this.swoopX += (targetSwoopX - this.swoopX) * swoopLerp;
    this.swoopY += (targetSwoopY - this.swoopY) * swoopLerp;
    this.swoopZ += (targetSwoopZ - this.swoopZ) * swoopLerp;
    this.swoopRoll += (targetSwoopRoll - this.swoopRoll) * swoopLerp;
    this.swoopPitch += (targetSwoopPitch - this.swoopPitch) * swoopLerp;

    // Layered high-frequency micro-shakes for extreme storms, close falls, and frost shake-off
    const microAmp =
      (stormDrive * 0.022 + closeFall * 0.018 + this.cameraJolt * 0.02 + (player.frostShake?.shakeImpulse ?? 0) * 0.032);
    const microX = microAmp > 0.001 ? Math.sin(this.elapsed * 43.7) * microAmp : 0;
    const microY = microAmp > 0.001 ? Math.cos(this.elapsed * 51.3) * microAmp * 0.8 : 0;
    const microRoll = microAmp > 0.001 ? Math.sin(this.elapsed * 37.9) * microAmp * 0.75 : 0;

    // Dynamic FOV / zoom pulse
    const targetFov = this.replayActive
      ? 52 + this.replayProgress * 6
      : isGameOver
        ? this.baseFov + 8.5 * this.fallProgress
        : this.baseFov + stormDrive * 6.8 + closeFall * 5.2 + this.fovImpulse;
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 7.0);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.03) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    const extremeBoost = player.isExtremeWindstorm ? 1.45 : 1.0;
    const gustBuffet =
      gustMag > 0.15
        ? Math.sin(this.elapsed * 24) * gustMag * 0.013 * extremeBoost
        : 0;

    if (this.replayActive && this.replayFrame) {
      const rf = this.replayFrame;
      const fp = rf.fallProgress;
      const easeFall = fp * fp;
      const tipDir = this.replayTipSide;

      // Animate comical 3rd-person explorer standing on the floe, then tumbling into the icy water!
      const baseExplorerY = 0.44 + buoyY;
      this.replayExplorerGroup.position.set(
        rf.tilt * 0.75 + (rf.shattered ? tipDir * easeFall * 1.45 : 0),
        rf.shattered ? baseExplorerY - easeFall * 2.15 : baseExplorerY,
        -0.2 + (rf.shattered ? easeFall * 0.45 : 0),
      );
      this.replayBodyPivot.rotation.set(
        rf.shattered ? easeFall * 1.35 : Math.sin(this.elapsed * 3) * 0.06,
        rf.shattered ? tipDir * easeFall * 1.4 : 0,
        -rf.tilt * 0.72 - (rf.shattered ? tipDir * easeFall * 1.65 : 0),
      );

      // Wildly flailing mitten arms & spring-damped wobbling hat in slow motion!
      const flailWave = Math.sin(this.elapsed * 18) * (0.45 + Math.abs(rf.tilt) * 0.85);
      this.replayLeftArm.rotation.z = 0.55 + flailWave + (rf.shattered ? 0.65 : 0);
      this.replayRightArm.rotation.z = -0.55 - flailWave - (rf.shattered ? 0.65 : 0);
      const hatTarget = -rf.tilt * 0.62 + (rf.shattered ? tipDir * easeFall * 1.9 : 0);
      this.hatWobbleVel += (hatTarget - this.smoothHatWobble) * 52 * dt;
      this.hatWobbleVel *= Math.exp(-5.5 * dt);
      this.smoothHatWobble += this.hatWobbleVel * dt;
      this.replayHatMount.position.y = 1.66 + (rf.shattered ? easeFall * 0.88 : Math.abs(rf.tilt) * 0.12);
      this.replayHatMount.rotation.z = this.smoothHatWobble + Math.sin(this.elapsed * 14) * 0.14;
      if (this.replayPropellerBlades) {
        this.replayPropellerBlades.rotation.y += dt * (14 + Math.abs(rf.windForce) * 26 + Math.abs(rf.tiltVel) * 10);
      }

      // Dramatic broadcast side-orbit camera sweeping around the ice floe in slow motion
      const orbitAngle = tipDir * (0.52 + this.replayProgress * 1.05);
      const radius = 5.4 - this.replayProgress * 0.75;
      const camX = Math.sin(orbitAngle) * radius;
      const camZ = -0.2 + Math.cos(orbitAngle) * radius;
      const camY = 2.55 - this.replayProgress * 0.48;
      this.camera.position.set(camX, camY, camZ);
      this.replayLookTarget.set(
        this.replayExplorerGroup.position.x * 0.5,
        Math.max(0.25, this.replayExplorerGroup.position.y + 0.55),
        -0.2,
      );
      this.camera.lookAt(this.replayLookTarget);

      // Splash rings synchronized to replay fall progress
      const ringMat = this.splashRing.material as THREE.MeshBasicMaterial;
      const outerMat = this.splashRingOuter.material as THREE.MeshBasicMaterial;
      if (rf.shattered) {
        ringMat.opacity = Math.max(0, 0.9 * (1 - fp * 0.84));
        this.splashRing.scale.setScalar(1 + fp * 5.8);
        outerMat.opacity = Math.max(0, 0.72 * (1 - fp * 0.78));
        this.splashRingOuter.scale.setScalar(1.2 + fp * 7.6);
      } else {
        ringMat.opacity = 0;
        outerMat.opacity = 0;
      }
    } else if (isGameOver) {
      this.fallProgress = Math.min(1, this.fallProgress + dt * 1.55);
      const ease = this.fallProgress * this.fallProgress;
      const tipDir = player.tilt >= 0 ? 1 : -1;
      this.camera.position.set(
        player.tilt * 0.95 + tipDir * ease * 1.4,
        2.35 - ease * 2.25,
        1.35 - ease * 0.4,
      );
      this.camera.rotation.set(
        -0.32 - ease * 0.45,
        0,
        -player.tilt * 0.55 - tipDir * ease * 0.55,
      );

      // Dual expanding splash rings on water
      const ringMat = this.splashRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = Math.max(0, 0.9 * (1 - this.fallProgress * 0.84));
      this.splashRing.scale.setScalar(1 + this.fallProgress * 5.8);

      const outerMat = this.splashRingOuter.material as THREE.MeshBasicMaterial;
      outerMat.opacity = Math.max(0, 0.72 * (1 - this.fallProgress * 0.78));
      this.splashRingOuter.scale.setScalar(1.2 + this.fallProgress * 7.6);
    } else {
      this.camera.position.set(
        player.tilt * 0.72 + this.swoopX + microX,
        2.35 + buoyY + joltY + this.swoopY + microY,
        1.35 + this.swoopZ,
      );
      // Look slightly downward so the ice floe, cracks, boots, and horizon wonderland are all framed cleanly
      this.camera.rotation.set(
        -0.31 + floePitch * 0.4 + this.swoopPitch,
        -player.tilt * 0.06 - this.swoopX * 0.12,
        -player.tilt * 0.44 + joltRoll + gustBuffet + this.swoopRoll + microRoll,
      );
    }

    // 4. Smoothly damped expressive first-person mittens reacting to balance danger, steering & wind gusts
    const rawDanger = Math.min(1, Math.abs(player.tilt));
    this.smoothMittenDanger += (rawDanger - this.smoothMittenDanger) * (1 - Math.exp(-10 * dt));
    const danger = this.smoothMittenDanger;
    const flail =
      Math.sin(this.elapsed * (6.2 + danger * 15 + gustMag * 6)) *
      (0.035 + danger * 0.22 + gustMag * 0.055);
    const lift = danger * 0.36 + this.cameraJolt * 0.16 + gustMag * 0.07;
    const braceZ = -1.05 - gustMag * 0.08 + this.cameraJolt * 0.06;
    this.leftMitten.position.set(
      -0.88 - danger * 0.09 - player.steerInput * 0.05,
      -0.78 + lift + (player.tilt < 0 ? 0.12 : -0.04) + flail,
      braceZ,
    );
    this.leftMitten.rotation.set(
      -0.12 - danger * 0.25 + flail * 0.6,
      0.14 + player.windForce * 0.18,
      0.25 + danger * 0.65 + flail * 1.45,
    );

    this.rightMitten.position.set(
      0.88 + danger * 0.09 - player.steerInput * 0.05,
      -0.78 + lift + (player.tilt > 0 ? 0.12 : -0.04) - flail,
      braceZ,
    );
    this.rightMitten.rotation.set(
      -0.12 - danger * 0.25 - flail * 0.6,
      -0.14 + player.windForce * 0.18,
      -0.25 - danger * 0.65 - flail * 1.45,
    );

    // 5. Falling snow + dramatic diagonal wind gust slant (including telegraph breeze & extreme storms)
    const isTelegraph = player.windPhase === 'telegraph';
    const telegraphVis = isTelegraph ? player.windWarning * (player.isExtremeWindstorm ? 0.62 : 0.42) : 0;
    const effectiveWindDir = player.windDir !== 0 ? player.windDir : Math.sign(player.windForce);
    const visualWindMag = Math.max(gustMag, telegraphVis);
    const effectiveWindForce =
      Math.abs(player.windForce) >= telegraphVis
        ? player.windForce
        : effectiveWindDir * telegraphVis;

    const windX = effectiveWindForce * (player.isExtremeWindstorm ? 38.0 : 30.0);
    const count = this.snowSpeeds.length;
    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      this.snowPositions[ix] += (windX + Math.sin(this.elapsed + i) * 0.5) * dt;
      this.snowPositions[ix + 1] -= (this.snowSpeeds[i] + visualWindMag * 2.8) * dt;
      if (this.snowPositions[ix + 1] < 0) {
        this.snowPositions[ix + 1] = 22;
        this.snowPositions[ix] = (Math.random() - 0.5) * 44;
      }
      if (this.snowPositions[ix] > 24) this.snowPositions[ix] -= 48;
      if (this.snowPositions[ix] < -24) this.snowPositions[ix] += 48;
    }
    this.snowPoints.geometry.attributes.position.needsUpdate = true;

    // 5a. Sunlit diamond-dust ice crystals drifting softly in Ultra 8K mode
    if (this.diamondDustPoints.visible) {
      const dustCount = this.diamondDustPhases.length;
      for (let i = 0; i < dustCount; i++) {
        const ix = i * 3;
        const ph = this.diamondDustPhases[i];
        this.diamondDustPositions[ix] += (Math.sin(this.elapsed * 0.8 + ph) * 0.25 + effectiveWindForce * 4.5) * dt;
        this.diamondDustPositions[ix + 1] += Math.cos(this.elapsed * 1.1 + ph) * 0.14 * dt;
        if (this.diamondDustPositions[ix] > 11) this.diamondDustPositions[ix] -= 22;
        if (this.diamondDustPositions[ix] < -11) this.diamondDustPositions[ix] += 22;
      }
      this.diamondDustPoints.geometry.attributes.position.needsUpdate = true;
    }

    // 5a-2. Blowing spindrift / glacial ice dust whipping off the hero floe rim
    const spindriftIntensity = Math.min(1, 0.22 + visualWindMag * 0.85 + player.blizzardIntensity * 0.45);
    this.floeEdgeDustMat.opacity = this.shattered ? 0 : spindriftIntensity * 0.54;
    if (!this.shattered) {
      const floeRScale = this.smoothFloeScale;
      for (let i = 0; i < this.floeEdgeDustMeta.length; i++) {
        const m = this.floeEdgeDustMeta[i];
        m.angle += (0.28 + visualWindMag * 1.4) * m.speed * dt;
        const r = m.radius * floeRScale;
        const driftX = effectiveWindForce * (1.2 + Math.sin(this.elapsed * 2.1 + m.phase) * 0.45);
        this.floeEdgeDustPositions[i * 3] = Math.cos(m.angle) * r + driftX;
        this.floeEdgeDustPositions[i * 3 + 1] =
          m.height + buoyY + Math.sin(this.elapsed * 2.6 + m.phase) * 0.22 + visualWindMag * 0.3;
        this.floeEdgeDustPositions[i * 3 + 2] = Math.sin(m.angle) * r - 0.2;
      }
      this.floeEdgeDustPoints.geometry.attributes.position.needsUpdate = true;
    }

    // 5b. Swirling impact snowflakes vortex
    if (this.swirlSnowTimer > 0) {
      this.swirlSnowTimer = Math.max(0, this.swirlSnowTimer - dt);
      const fade = Math.min(1, this.swirlSnowTimer / 1.1);
      this.swirlSnowMat.opacity = fade * 0.95;
      for (let i = 0; i < this.swirlSnowMeta.length; i++) {
        const m = this.swirlSnowMeta[i];
        m.angle += m.angularSpeed * dt;
        m.radius += m.radialSpeed * dt;
        m.vy -= 1.8 * dt;
        m.y = Math.max(0.05, m.y + m.vy * dt);
        this.swirlSnowPositions[i * 3] = m.originX + Math.cos(m.angle) * m.radius;
        this.swirlSnowPositions[i * 3 + 1] = m.y;
        this.swirlSnowPositions[i * 3 + 2] = m.originZ + Math.sin(m.angle) * m.radius;
      }
      this.swirlSnowPoints.geometry.attributes.position.needsUpdate = true;
      if (this.swirlSnowTimer <= 0) {
        this.swirlSnowPoints.visible = false;
      }
    }

    // 5c. Camera-space blowing wind streak ribbons (wispy during telegraph, bold during gust/extreme storm)
    if (visualWindMag > 0.08 && !isGameOver && effectiveWindDir !== 0) {
      const dir = effectiveWindDir;
      this.windStreakMesh.visible = true;
      this.windStreakMat.opacity = isTelegraph
        ? Math.min(0.52, 0.16 + player.windWarning * (player.isExtremeWindstorm ? 0.36 : 0.28))
        : Math.min(0.88, (gustMag - 0.08) * (player.isExtremeWindstorm ? 1.12 : 0.92));
      for (let i = 0; i < this.windStreakSeeds.length; i++) {
        const s = this.windStreakSeeds[i];
        s.x += dir * s.speed * (0.65 + visualWindMag * (player.isExtremeWindstorm ? 2.15 : 1.75)) * dt;
        if (s.x > 4.0) {
          s.x = -4.0;
          s.y = (Math.random() - 0.5) * 3.0;
        } else if (s.x < -4.0) {
          s.x = 4.0;
          s.y = (Math.random() - 0.5) * 3.0;
        }
        const streakLen = s.len * (0.55 + visualWindMag * (player.isExtremeWindstorm ? 1.65 : 1.35));
        this.windDummy.position.set(s.x, s.y, s.z);
        this.windDummy.rotation.set(0, 0, dir * -0.055);
        this.windDummy.scale.set(streakLen, s.thickness * (0.75 + visualWindMag * 0.72), 1);
        this.windDummy.updateMatrix();
        this.windStreakMesh.setMatrixAt(i, this.windDummy.matrix);
      }
      this.windStreakMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.windStreakMesh.visible = false;
      this.windStreakMat.opacity = 0;
    }

    // 6. Animate drifting clouds & smoothly blended 4-state articulated spectator penguins
    const cloudWind = player.windForce * 3.4;
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += (0.45 + (i % 2) * 0.25 + cloudWind) * dt;
      if (this.clouds[i].position.x > 65) this.clouds[i].position.x = -65;
      if (this.clouds[i].position.x < -65) this.clouds[i].position.x = 65;
    }

    const isTumble = isGameOver || this.shattered;
    const isCheer = !isTumble && this.penguinCheerTimer > 0;
    const isGasp = !isTumble && !isCheer && (Math.abs(player.tilt) > 0.52 || this.cameraJolt > 0.25);
    const pengLerp = 1 - Math.exp(-11 * dt);

    for (const p of this.penguins) {
      p.excitement = Math.max(0, p.excitement - dt * 0.9);
      let tx = p.baseX;
      let ty = p.baseY;
      let tz = p.baseZ;
      let rx = 0;
      let ry = p.baseRotY;
      let rz = 0;
      let lf = -0.22;
      let rf = 0.22;

      if (isTumble) {
        // Comical slapstick tumble onto the snowy bank with flippers waving in the air!
        p.tumbleProgress = Math.min(1, p.tumbleProgress + dt * 2.2);
        const t = p.tumbleProgress;
        const bounce = Math.abs(Math.sin(t * Math.PI * 2)) * (1 - t) * 0.55;
        tx = p.baseX + p.tumbleDir * t * 0.55;
        ty = p.baseY + bounce + 0.12 * t;
        tz = p.baseZ + t * 0.22;
        rx = -t * 0.72;
        ry = p.baseRotY + p.tumbleDir * t * 0.6;
        rz = p.tumbleDir * t * 1.48;
        const flailPeng = Math.sin(this.elapsed * 22 + p.phase) * 0.65;
        lf = -1.6 + flailPeng;
        rf = 1.6 - flailPeng;
      } else if (isCheer) {
        // Joyful cheering jumps + rapid flipper flapping!
        const hop = Math.abs(Math.sin(this.elapsed * 10.5 + p.phase)) * 0.68;
        ty = p.baseY + hop;
        rx = 0.06;
        ry = p.baseRotY + Math.sin(this.elapsed * 7 + p.phase) * 0.24;
        rz = Math.sin(this.elapsed * 9 + p.phase) * 0.16;
        const flap = Math.sin(this.elapsed * 22 + p.phase) * 0.95;
        lf = -1.35 - flap;
        rf = 1.35 + flap;
      } else if (isGasp) {
        // Startled gasp: wings straight up, lean backward & mirror player suspense!
        const tremble = Math.sin(this.elapsed * 32 + p.phase) * 0.08;
        const hop = Math.abs(Math.sin(this.elapsed * 12 + p.phase)) * 0.16;
        ty = p.baseY + hop;
        rx = -0.32 + tremble * 0.5;
        ry = p.baseRotY - player.tilt * 0.22;
        rz = -player.tilt * 0.24 + tremble;
        lf = -2.25 + tremble;
        rf = 2.25 - tremble;
      } else {
        // Cute idle waddling on snowy banks, subtly watching the player's balance!
        const waddle = Math.sin(this.elapsed * 3.1 + p.phase);
        const stroll = Math.sin(this.elapsed * 0.95 + p.phase) * 0.32;
        const stepBob = Math.abs(waddle) * 0.12;
        tx = p.baseX + Math.cos(p.baseRotY) * stroll;
        ty = p.baseY + stepBob;
        tz = p.baseZ - Math.sin(p.baseRotY) * stroll * 0.4;
        ry = p.baseRotY + Math.sin(this.elapsed * 1.1 + p.phase) * 0.16 - player.tilt * 0.18;
        rz = waddle * 0.18 - player.tilt * 0.1;
        lf = -0.22 + waddle * 0.26;
        rf = 0.22 + waddle * 0.26;
      }

      p.root.position.x += (tx - p.root.position.x) * pengLerp;
      p.root.position.y += (ty - p.root.position.y) * pengLerp;
      p.root.position.z += (tz - p.root.position.z) * pengLerp;
      p.root.rotation.x += (rx - p.root.rotation.x) * pengLerp;
      p.root.rotation.y += (ry - p.root.rotation.y) * pengLerp;
      p.root.rotation.z += (rz - p.root.rotation.z) * pengLerp;
      if (p.leftFlipper) p.leftFlipper.rotation.z += (lf - p.leftFlipper.rotation.z) * pengLerp;
      if (p.rightFlipper) p.rightFlipper.rotation.z += (rf - p.rightFlipper.rotation.z) * pengLerp;
    }

    // 6b. Animate Chaotic 3D Penguin Raiders waddling, bumping & belly-sliding on the hero ice floe!
    const raiders = !this.shattered && player.penguinRaid?.active ? player.penguinRaid.raiders : [];
    const invRaiderScale = 1 / Math.max(0.58, this.smoothFloeScale);
    for (let i = 0; i < this.raiderRigs.length; i++) {
      const rig = this.raiderRigs[i];
      const data = raiders[i];
      if (!data) {
        rig.root.visible = false;
        continue;
      }
      rig.root.visible = true;
      rig.root.scale.set(invRaiderScale, 1, invRaiderScale);
      rig.fishProp.visible = data.snatchedItem;

      // Map normalized floe X (-1..1) to floe-local meters (-2.85..2.85)
      const localX = data.x * 2.85;
      const localZ = data.z;
      let localY = 0.84;
      let rx = 0;
      let ry = data.side > 0 ? -Math.PI * 0.45 : Math.PI * 0.45;
      let rz = 0;
      let lf = -0.35;
      let rf = 0.35;
      const ph = data.id * 1.9;

      if (data.phase === 'approaching') {
        // Hopping clumsily up onto the floe edge from the icy lake!
        const hopT = Math.min(1, data.timer / Math.max(0.1, data.duration));
        localY = 0.42 + Math.sin(hopT * Math.PI) * 0.72 + hopT * 0.42;
        rx = -0.22 * (1 - hopT);
        ry = data.side > 0 ? -Math.PI * 0.42 : Math.PI * 0.42;
        rz = Math.sin(this.elapsed * 16 + ph) * 0.28;
        lf = -1.65;
        rf = 1.65;
      } else if (data.phase === 'waddling') {
        // Energetic side-to-side clumsy waddle toward the player!
        const waddle = Math.sin(this.elapsed * 13.5 + ph);
        localY = 0.84 + Math.abs(waddle) * 0.14;
        ry = (data.targetX >= data.x ? 1 : -1) * Math.PI * 0.35 + Math.sin(this.elapsed * 6 + ph) * 0.25;
        rz = waddle * 0.32;
        lf = -0.45 + waddle * 0.65;
        rf = 0.45 + waddle * 0.65;
      } else if (data.phase === 'bumping') {
        // Cheeky forward lunge / bump / snatch hop!
        const lunge = Math.sin(this.elapsed * 20 + ph);
        localY = 0.86 + Math.abs(lunge) * 0.26;
        rx = 0.22;
        ry = Math.sin(this.elapsed * 12 + ph) * 0.55;
        rz = lunge * 0.34;
        lf = -1.8 + lunge * 0.5;
        rf = 1.8 - lunge * 0.5;
      } else {
        // Belly-sliding off the steep edge and plunging into the freezing water!
        const outEdge = Math.max(0, Math.abs(data.x) - 1.05);
        localY = 0.92 - outEdge * outEdge * 1.9;
        rx = 1.28; // belly slide!
        ry = data.x >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        rz = Math.sin(this.elapsed * 18 + ph) * 0.22;
        lf = -1.4;
        rf = 1.4;
      }

      rig.root.position.set(localX, localY, localZ);
      rig.root.rotation.set(rx, ry, rz);
      if (rig.leftFlipper) rig.leftFlipper.rotation.z = lf;
      if (rig.rightFlipper) rig.rightFlipper.rotation.z = rf;
    }

    // 7a. Update water splash droplets & foam spray
    for (let i = this.splashDrops.length - 1; i >= 0; i--) {
      const d = this.splashDrops[i];
      d.life -= dt;
      d.vel.y -= 15.5 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      const lifeRatio = Math.max(0.05, d.life / d.maxLife);
      d.mesh.scale.setScalar(d.baseScale * (0.35 + lifeRatio * 0.75));
      if (d.life <= 0 || d.mesh.position.y < -0.6) {
        this.scene.remove(d.mesh);
        this.splashDrops.splice(i, 1);
      }
    }

    // 7b. Update flying ice shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const sh = this.shards[i];
      sh.life -= dt;
      sh.vel.y -= 13.5 * dt;
      sh.mesh.position.addScaledVector(sh.vel, dt);
      sh.mesh.rotation.x += sh.rotVel.x * dt;
      sh.mesh.rotation.y += sh.rotVel.y * dt;
      sh.mesh.rotation.z += sh.rotVel.z * dt;
      if (sh.life <= 0 || sh.mesh.position.y < -3) {
        this.scene.remove(sh.mesh);
        this.shards.splice(i, 1);
      }
    }

    // 7c. Update shimmering frost-burst crystal sprites (cracks & slippery ice spawn)
    for (let i = this.frostBursts.length - 1; i >= 0; i--) {
      const fb = this.frostBursts[i];
      fb.life -= dt;
      fb.vel.y -= 2.4 * dt;
      fb.mesh.position.addScaledVector(fb.vel, dt);
      const ratio = Math.max(0, fb.life / fb.maxLife);
      fb.mesh.scale.setScalar(fb.baseScale * (0.5 + (1 - ratio) * 0.9));
      (fb.mesh.material as THREE.SpriteMaterial).opacity = ratio * 0.85;
      if (fb.life <= 0) {
        this.scene.remove(fb.mesh);
        (fb.mesh.material as THREE.SpriteMaterial).dispose();
        this.frostBursts.splice(i, 1);
      }
    }
  }

  public render(): void {
    this.composer.render();
  }

  public resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.viewportWidth = w;
    this.viewportHeight = h;
    this.camera.aspect = w / h;
    // Slightly widen vertical FOV on narrow portrait viewports so the ice floe stays well-framed
    this.baseFov = w < h ? 76 : 64;
    this.currentFov = this.baseFov;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    const dpr = this.computeTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.auroraUniforms.uPixelRatio.value = dpr;
    const bloomScale = this.quality === 'ultra8k' ? 0.5 : 0.35;
    this.bloomPass.setSize(Math.max(1, Math.floor(w * bloomScale)), Math.max(1, Math.floor(h * bloomScale)));
  }

  public dispose(): void {
    try {
      this.composer.dispose();
      this.renderer.dispose();
    } catch {
      // Ignore disposal errors
    }
  }
}
