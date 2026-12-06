import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import * as THREE from 'three';
import { TrackballControls } from 'three/addons/controls/TrackballControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BackgroundPreset,
  CustomBackgroundConfig,
  GlassOccupantType,
  MoveToken,
  OrbitCompanionType,
  OrbitRadiiMap,
  PuzzleFamily,
  PuzzleStyle,
  SmartCubeStyle,
  ThemeId,
} from '../types/kubik';
import {
  buildPuzzlePieces,
  PuzzlePieceData,
  selectSlicePieceIndices,
} from './polyhedronSlicer';
import {
  createCarbonBumpTexture,
  createCircuitBoardTileTexture,
  createCrystalGlassTileTexture,
  createSkyDomeTexture,
  createSmartCubeTileTexture,
  createSoftGlowTileTexture,
  createStandardTileTexture,
} from './proceduralTextures';
import { OrbitCompanionSystem } from './orbitCompanions';
import { GlassInteriorSystem } from './glassInteriorOccupants';
import { TwoHandRig } from './handRig';
import { soundEngine } from './soundEngine';
import { buildMoveToken, getAxesForFamily, getMaxSliceDepth } from '../logic/puzzleNotation';
import { resolveViewerFaceMapping, ViewerFaceMapping } from '../logic/cameraOrientation';
import { buildPuzzleFaceGeometry, FaceCellGeometry } from '../logic/puzzleFaceGeometry';
import {
  CubePieceStickerSpec,
  normalizeOrbitCompanions,
  reconstructCubeStateFromStickers,
} from '../logic/scannedPuzzleSolver';
import {
  normalizePuzzleStyles,
  shouldTriggerCrystalGlassBreak,
} from '../logic/glassOccupants';
import {
  beginHandTurnAnchor,
  clearHandAnchorLock,
  createInitialHandAnchorState,
  markHandRoundIdle,
  stepHandAnchorFrame,
} from '../logic/handAnchor';

export interface PieceSnapshot {
  solvedCenter: [number, number, number];
  center: [number, number, number];
  quat: [number, number, number, number];
}

export interface ScannedPreviewFace {
  normal: [number, number, number];
  hexGrid: string[][];
  cellColors?: Record<string, string>;
}

export interface ExactStickerStateResult {
  reconstructed: boolean;
  alreadySolved: boolean;
  piecesSnapshot: PieceSnapshot[];
}

export interface KubikSceneProps {
  family: PuzzleFamily;
  size: number;
  puzzleStyle?: PuzzleStyle;
  puzzleStyles?: PuzzleStyle[];
  smartCubeMode: boolean;
  smartCubeStyle?: SmartCubeStyle;
  orbitCompanion?: OrbitCompanionType;
  orbitCompanions?: OrbitCompanionType[];
  orbitScale?: number;
  orbitRadii?: OrbitRadiiMap;
  glassOccupant?: GlassOccupantType;
  theme: ThemeId;
  background: BackgroundPreset;
  customBackground?: CustomBackgroundConfig;
  solverSpeed: number;
  vrMode: boolean;
  colorModeActive: boolean;
  inspectionMode?: boolean;
  isPuzzleScrambled?: boolean;
  selectedPaintColor: string;
  guidedFaceNormal?: [number, number, number] | null;
  showHandsOnManual?: boolean;
  touchOrbitMode?: boolean;
  isTitleMode: boolean;
  onMoveExecuted?: (move: MoveToken, source: 'manual' | 'scramble' | 'auto' | 'demo') => void;
  onPuzzleSolved?: () => void;
  onQueueStateChange?: (queueLength: number, activeSource: 'idle' | 'scramble' | 'auto' | 'demo') => void;
  onTilePainted?: (tileMap: Record<string, string | null>) => void;
  onViewerOrientationChange?: (mapping: ViewerFaceMapping) => void;
  onWebXrStateChange?: (supported: boolean, active: boolean) => void;
  onUserCubeInteract?: () => void;
}

export interface KubikSceneHandle {
  enqueueMoves: (
    moves: MoveToken[],
    source: 'manual' | 'scramble' | 'auto' | 'demo',
    options?: { animate?: boolean; showHands?: boolean; speedMultiplier?: number }
  ) => void;
  applyScrambleFast: (moves: MoveToken[]) => void;
  resetSolved: () => void;
  enterColorModeBlank: () => void;
  previewInspectionFaces: (faces: ScannedPreviewFace[]) => void;
  exitInspectionWithMoves: (moves: MoveToken[]) => void;
  applyColorMap: (colorMap: Record<string, string>) => void;
  applyExactStickerState: (input: {
    colorMap?: Record<string, string>;
    scannedFaces?: ScannedPreviewFace[];
  }) => ExactStickerStateResult;
  paintFaceByNormal: (
    normal: [number, number, number],
    hexGrid: string[][],
    cellColors?: Record<string, string>,
    options?: { silent?: boolean }
  ) => void;
  paintCellByFaceNormal: (
    normal: [number, number, number],
    cellId: string,
    hex: string
  ) => void;
  getFaceCellColors: (normal: [number, number, number]) => Record<string, string | null>;
  getTileColorMap: () => Record<string, string | null>;
  clearQueue: () => void;
  flushScrambleInstant: () => void;
  flushPendingForNewScramble: () => void;
  setCameraPreset: (preset: 'iso' | 'front' | 'top') => void;
  applyHandViewRotation: (yawDegrees: number, pitchDegrees: number) => void;
  applyHandZoom: (scale: number) => void;
  focusFaceNormal: (normal: [number, number, number]) => void;
  enterWebXrVr: () => Promise<boolean>;
  exitWebXrVr: () => Promise<void>;
  getPieceStatesSnapshot: () => PieceSnapshot[];
  getViewerFaceMapping: () => ViewerFaceMapping;
  captureSnapshotDataUrl: () => string | null;
}

const THEME_ACCENTS: Record<ThemeId, number> = {
  'obsidian-cyan': 0x06b6d4,
  'solar-amber': 0xf59e0b,
  'emerald-core': 0x10b981,
  'crimson-pulse': 0xf43f5e,
};

const THEME_ACCENT_HEX: Record<ThemeId, string> = {
  'obsidian-cyan': '#06b6d4',
  'solar-amber': '#f59e0b',
  'emerald-core': '#10b981',
  'crimson-pulse': '#f43f5e',
};

const BACKGROUND_SETTINGS: Record<
  BackgroundPreset,
  {
    bgHex: number;
    fogHex: number;
    fogDensity: number;
    starColor: number;
    starsVisible: boolean;
    gridVisible: boolean;
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    keyColor: number;
    keyIntensity: number;
    rimColor: number;
    rimIntensity: number;
    envIntensity: number;
    ringOpacity: number;
  }
> = {
  'sci-fi-galaxy': {
    bgHex: 0x030512,
    fogHex: 0x030512,
    fogDensity: 0.013,
    starColor: 0x67e8f9,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x1e1b4b,
    hemiIntensity: 0.92,
    keyColor: 0xf8fafc,
    keyIntensity: 1.15,
    rimColor: 0x38bdf8,
    rimIntensity: 0.62,
    envIntensity: 0.28,
    ringOpacity: 0.36,
  },
  'colliding-galaxies': {
    bgHex: 0x040413,
    fogHex: 0x040413,
    fogDensity: 0.008,
    starColor: 0xe879f9,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x2e1065,
    hemiIntensity: 0.94,
    keyColor: 0xfef9c3,
    keyIntensity: 1.16,
    rimColor: 0xec4899,
    rimIntensity: 0.66,
    envIntensity: 0.3,
    ringOpacity: 0.36,
  },
  'galaxy-cluster': {
    bgHex: 0x030614,
    fogHex: 0x030614,
    fogDensity: 0.014,
    starColor: 0x93c5fd,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xe0e7ff,
    hemiGround: 0x1e1b4b,
    hemiIntensity: 0.9,
    keyColor: 0xf8fafc,
    keyIntensity: 1.14,
    rimColor: 0x818cf8,
    rimIntensity: 0.6,
    envIntensity: 0.28,
    ringOpacity: 0.34,
  },
  'black-hole-singularity': {
    bgHex: 0x050202,
    fogHex: 0x050202,
    fogDensity: 0.016,
    starColor: 0xfdba74,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xffedd5,
    hemiGround: 0x2a0f08,
    hemiIntensity: 0.88,
    keyColor: 0xfff7ed,
    keyIntensity: 1.16,
    rimColor: 0xf97316,
    rimIntensity: 0.68,
    envIntensity: 0.28,
    ringOpacity: 0.4,
  },
  'abnormal-ring-galaxy': {
    bgHex: 0x040717,
    fogHex: 0x040717,
    fogDensity: 0.015,
    starColor: 0x5eead4,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xccfbf1,
    hemiGround: 0x2e1065,
    hemiIntensity: 0.9,
    keyColor: 0xf8fafc,
    keyIntensity: 1.14,
    rimColor: 0x14b8a6,
    rimIntensity: 0.62,
    envIntensity: 0.29,
    ringOpacity: 0.38,
  },
  'sci-fi-wormhole': {
    bgHex: 0x020816,
    fogHex: 0x020816,
    fogDensity: 0.015,
    starColor: 0x22d3ee,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xcffafe,
    hemiGround: 0x1e1b4b,
    hemiIntensity: 0.92,
    keyColor: 0xf0f9ff,
    keyIntensity: 1.16,
    rimColor: 0x06b6d4,
    rimIntensity: 0.66,
    envIntensity: 0.3,
    ringOpacity: 0.4,
  },
  'deep-space': {
    bgHex: 0x060913,
    fogHex: 0x060913,
    fogDensity: 0.022,
    starColor: 0x94a3b8,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xcbd5e1,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.86,
    keyColor: 0xfff7ed,
    keyIntensity: 1.12,
    rimColor: 0x7dd3fc,
    rimIntensity: 0.45,
    envIntensity: 0.26,
    ringOpacity: 0.25,
  },
  'nebula-aurora': {
    bgHex: 0x0d0b24,
    fogHex: 0x0d0b24,
    fogDensity: 0.02,
    starColor: 0xc4b5fd,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xe0e7ff,
    hemiGround: 0x2e1065,
    hemiIntensity: 0.9,
    keyColor: 0xfef3c7,
    keyIntensity: 1.12,
    rimColor: 0x38bdf8,
    rimIntensity: 0.56,
    envIntensity: 0.28,
    ringOpacity: 0.34,
  },
  cosmic: {
    bgHex: 0x16052c,
    fogHex: 0x1a0633,
    fogDensity: 0.017,
    starColor: 0xf5d0fe,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xf5d0fe,
    hemiGround: 0x4c1d95,
    hemiIntensity: 0.92,
    keyColor: 0xfff1f2,
    keyIntensity: 1.14,
    rimColor: 0xe879f9,
    rimIntensity: 0.64,
    envIntensity: 0.3,
    ringOpacity: 0.38,
  },
  universe: {
    bgHex: 0x02040a,
    fogHex: 0x02040a,
    fogDensity: 0.014,
    starColor: 0xe2e8f0,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x091124,
    hemiIntensity: 0.88,
    keyColor: 0xfefce8,
    keyIntensity: 1.16,
    rimColor: 0x38bdf8,
    rimIntensity: 0.54,
    envIntensity: 0.26,
    ringOpacity: 0.28,
  },
  'cyber-grid': {
    bgHex: 0x050a18,
    fogHex: 0x050a18,
    fogDensity: 0.024,
    starColor: 0x38bdf8,
    starsVisible: true,
    gridVisible: true,
    hemiSky: 0xbae6fd,
    hemiGround: 0x0f172a,
    hemiIntensity: 0.86,
    keyColor: 0xf8fafc,
    keyIntensity: 1.1,
    rimColor: 0x22d3ee,
    rimIntensity: 0.58,
    envIntensity: 0.28,
    ringOpacity: 0.36,
  },
  'studio-daylight': {
    bgHex: 0xdbe3ee,
    fogHex: 0xdbe3ee,
    fogDensity: 0.012,
    starColor: 0x94a3b8,
    starsVisible: false,
    gridVisible: false,
    hemiSky: 0xffffff,
    hemiGround: 0x94a3b8,
    hemiIntensity: 1.08,
    keyColor: 0xfffbeb,
    keyIntensity: 1.15,
    rimColor: 0x60a5fa,
    rimIntensity: 0.36,
    envIntensity: 0.32,
    ringOpacity: 0.16,
  },
  'midnight-dojo': {
    bgHex: 0x160c0a,
    fogHex: 0x160c0a,
    fogDensity: 0.022,
    starColor: 0xfcd34d,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xfef3c7,
    hemiGround: 0x291714,
    hemiIntensity: 0.84,
    keyColor: 0xffedd5,
    keyIntensity: 1.14,
    rimColor: 0xf59e0b,
    rimIntensity: 0.48,
    envIntensity: 0.26,
    ringOpacity: 0.28,
  },
  'emerald-horizon': {
    bgHex: 0x041410,
    fogHex: 0x041410,
    fogDensity: 0.02,
    starColor: 0x6ee7b7,
    starsVisible: true,
    gridVisible: false,
    hemiSky: 0xd1fae5,
    hemiGround: 0x064e3b,
    hemiIntensity: 0.88,
    keyColor: 0xfefce8,
    keyIntensity: 1.1,
    rimColor: 0x34d399,
    rimIntensity: 0.52,
    envIntensity: 0.28,
    ringOpacity: 0.3,
  },
};

interface QueuedTurn {
  move: MoveToken;
  source: 'manual' | 'scramble' | 'auto' | 'demo';
  showHands: boolean;
  speedMultiplier: number;
}

interface PieceRuntime {
  group: THREE.Group;
  center: THREE.Vector3;
  solvedCenter: THREE.Vector3;
  stickers: Array<{
    mesh: THREE.Mesh;
    tileId: string;
    faceIndex: number;
    solvedColorHex: string;
    paintedColorHex: string | null;
    localNormal: THREE.Vector3;
  }>;

}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _quatB = new THREE.Quaternion();
const _quatC = new THREE.Quaternion();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _upTarget = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();

export const KubikScene = forwardRef<KubikSceneHandle, KubikSceneProps>(
  function KubikScene(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const propsRef = useRef(props);
    propsRef.current = props;

    const sceneApiRef = useRef<{
      rebuildPuzzle: (family: PuzzleFamily, size: number) => void;
      setOrbitScale: (scalePercent: number, orbitRadii?: OrbitRadiiMap) => void;
      updateAppearance: (
        puzzleStyles: PuzzleStyle[],
        smart: boolean,
        smartStyle: SmartCubeStyle,
        orbitCompanions: OrbitCompanionType[],
        glassOccupant: GlassOccupantType,
        theme: ThemeId,
        colorMode: boolean,
        background: BackgroundPreset,
        customBackground?: CustomBackgroundConfig
      ) => void;
      enqueueMoves: KubikSceneHandle['enqueueMoves'];
      applyScrambleFast: KubikSceneHandle['applyScrambleFast'];
      resetSolved: KubikSceneHandle['resetSolved'];
      enterColorModeBlank: KubikSceneHandle['enterColorModeBlank'];
      previewInspectionFaces: KubikSceneHandle['previewInspectionFaces'];
      exitInspectionWithMoves: KubikSceneHandle['exitInspectionWithMoves'];
      applyColorMap: KubikSceneHandle['applyColorMap'];
      applyExactStickerState: KubikSceneHandle['applyExactStickerState'];
      paintFaceByNormal: KubikSceneHandle['paintFaceByNormal'];
      paintCellByFaceNormal: KubikSceneHandle['paintCellByFaceNormal'];
      getFaceCellColors: KubikSceneHandle['getFaceCellColors'];
      getTileColorMap: KubikSceneHandle['getTileColorMap'];
      updateFaceGuide: (colorMode: boolean, guidedNormal: [number, number, number] | null | undefined, theme: ThemeId) => void;
      clearQueue: KubikSceneHandle['clearQueue'];
      flushScrambleInstant: KubikSceneHandle['flushScrambleInstant'];
      flushPendingForNewScramble: KubikSceneHandle['flushPendingForNewScramble'];
      setCameraPreset: KubikSceneHandle['setCameraPreset'];
      applyHandViewRotation: KubikSceneHandle['applyHandViewRotation'];
      applyHandZoom: KubikSceneHandle['applyHandZoom'];
      focusFaceNormal: KubikSceneHandle['focusFaceNormal'];
      enterWebXrVr: KubikSceneHandle['enterWebXrVr'];
      exitWebXrVr: KubikSceneHandle['exitWebXrVr'];
      setVrMode: (enabled: boolean) => void;
      getPieceStatesSnapshot: KubikSceneHandle['getPieceStatesSnapshot'];
      getViewerFaceMapping: KubikSceneHandle['getViewerFaceMapping'];
      captureSnapshotDataUrl: KubikSceneHandle['captureSnapshotDataUrl'];
    } | null>(null);

    useImperativeHandle(ref, () => ({
      enqueueMoves: (moves, source, options) =>
        sceneApiRef.current?.enqueueMoves(moves, source, options),
      applyScrambleFast: (moves) =>
        sceneApiRef.current?.applyScrambleFast(moves),
      resetSolved: () => sceneApiRef.current?.resetSolved(),
      enterColorModeBlank: () => sceneApiRef.current?.enterColorModeBlank(),
      previewInspectionFaces: (faces) =>
        sceneApiRef.current?.previewInspectionFaces(faces),
      exitInspectionWithMoves: (moves) =>
        sceneApiRef.current?.exitInspectionWithMoves(moves),
      applyColorMap: (m) => sceneApiRef.current?.applyColorMap(m),
      applyExactStickerState: (input) =>
        sceneApiRef.current?.applyExactStickerState(input) ?? {
          reconstructed: false,
          alreadySolved: false,
          piecesSnapshot: [],
        },
      paintFaceByNormal: (n, grid, cellColors) =>
        sceneApiRef.current?.paintFaceByNormal(n, grid, cellColors),
      paintCellByFaceNormal: (n, cellId, hex) =>
        sceneApiRef.current?.paintCellByFaceNormal(n, cellId, hex),
      getFaceCellColors: (n) => sceneApiRef.current?.getFaceCellColors(n) ?? {},
      getTileColorMap: () => sceneApiRef.current?.getTileColorMap() ?? {},
      clearQueue: () => sceneApiRef.current?.clearQueue(),
      flushScrambleInstant: () => sceneApiRef.current?.flushScrambleInstant(),
      flushPendingForNewScramble: () => sceneApiRef.current?.flushPendingForNewScramble(),
      setCameraPreset: (p) => sceneApiRef.current?.setCameraPreset(p),
      applyHandViewRotation: (yaw, pitch) => sceneApiRef.current?.applyHandViewRotation(yaw, pitch),
      applyHandZoom: (scale) => sceneApiRef.current?.applyHandZoom(scale),
      focusFaceNormal: (n) => sceneApiRef.current?.focusFaceNormal(n),
      enterWebXrVr: async () => (await sceneApiRef.current?.enterWebXrVr()) ?? false,
      exitWebXrVr: async () => {
        await sceneApiRef.current?.exitWebXrVr();
      },
      getPieceStatesSnapshot: () => sceneApiRef.current?.getPieceStatesSnapshot() ?? [],
      getViewerFaceMapping: () =>
        sceneApiRef.current?.getViewerFaceMapping() ??
        resolveViewerFaceMapping(propsRef.current.family, [4.35, 3.45, 5.1], [0, 1, 0], [0, 0, 0]),
      captureSnapshotDataUrl: () => sceneApiRef.current?.captureSnapshotDataUrl() ?? null,
    }));

    // Mount WebGLRenderer + Scene ONCE
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = (() => {
        try {
          const probe = document.createElement('canvas');
          const gl = probe.getContext('webgl2');
          if (!gl) return true;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
          const gpu = String(gl.getParameter(param));
          gl.getExtension('WEBGL_lose_context')?.loseContext();
          return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        } catch {
          return true;
        }
      })();

      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: isSoftwareGl,
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, propsRef.current.size >= 6 ? 1.25 : 1.5)
      );
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.96;
      renderer.shadowMap.enabled = false;
      renderer.xr.enabled = true;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);

      const initBg = BACKGROUND_SETTINGS[propsRef.current.background] ?? BACKGROUND_SETTINGS['deep-space'];
      const scene = new THREE.Scene();
      const baseSceneBgColor = new THREE.Color(initBg.bgHex);
      const baseSceneFog = new THREE.FogExp2(initBg.fogHex, initBg.fogDensity);
      scene.background = baseSceneBgColor;
      scene.fog = baseSceneFog;

      let currentSkyPreset: BackgroundPreset = propsRef.current.background;
      let skyTex = createSkyDomeTexture(currentSkyPreset);
      const skyMat = new THREE.MeshBasicMaterial({
        map: skyTex,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      });
      const skyDome = new THREE.Mesh(new THREE.SphereGeometry(54, 32, 20), skyMat);
      scene.add(skyDome);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      // Keep studio IBL subtle so RoomEnvironment light panels do not cast glaring reflections onto cube faces
      scene.environmentIntensity = initBg.envIntensity;
      pmremGenerator.dispose();

      let activeXrSession: XRSession | null = null;
      let isVrMode = propsRef.current.vrMode;

      const initialAspect = width / height;
      const isPortrait = initialAspect < 0.85;
      let wasPortrait = isPortrait;
      const camera = new THREE.PerspectiveCamera(
        isPortrait ? 48 : 42,
        initialAspect,
        0.1,
        120
      );
      const applyCameraFraming = (w: number, h: number) => {
        const aspect = w / h;
        const portrait = aspect < 0.85;
        camera.aspect = aspect;
        camera.fov = portrait ? 48 : 42;
        if (activeXrSession || isVrMode) {
          camera.clearViewOffset();
        } else {
          // Shift rendered projection upward slightly via camera viewOffset so the cube stays centered around world (0,0,0) above the bottom dock
          const yOffsetPx = portrait ? Math.round(h * 0.085) : Math.round(h * 0.045);
          camera.setViewOffset(w, h, 0, yOffsetPx, w, h);
        }
        camera.updateProjectionMatrix();
      };
      applyCameraFraming(width, height);

      const initialMult = isPortrait ? 1.42 : 1.0;
      camera.position.set(
        6.2 * initialMult,
        4.8 * initialMult,
        7.1 * initialMult
      );

      const controls = new TrackballControls(camera, renderer.domElement);
      controls.target.set(0, 0, 0);
      controls.noPan = true;
      controls.noZoom = false;
      controls.rotateSpeed = 2.6;
      controls.zoomSpeed = 1.2;
      controls.staticMoving = isSoftwareGl;
      controls.dynamicDampingFactor = 0.14;
      controls.minDistance = 2.2;
      controls.maxDistance = 24;
      controls.update();

      // Balanced diffused 3-point lighting + subtle camera-mounted fill light for 360-degree viewing
      const hemiLight = new THREE.HemisphereLight(initBg.hemiSky, initBg.hemiGround, initBg.hemiIntensity);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(initBg.keyColor, initBg.keyIntensity);
      keyLight.position.set(5, 9, 6);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(initBg.rimColor, initBg.rimIntensity);
      rimLight.position.set(-6, -3, -5);
      scene.add(rimLight);

      const camFillLight = new THREE.DirectionalLight(0xffffff, 0.44);
      camFillLight.position.set(1.2, 2.0, 3.2);
      camera.add(camFillLight);
      scene.add(camera);

      // Distant sci-fi orbital starfield (InstancedMesh > 20 items, far behind puzzle)
      const starCount = 160;
      const starGeo = new THREE.OctahedronGeometry(0.045, 0);
      const starMat = new THREE.MeshBasicMaterial({ color: initBg.starColor });
      const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < starCount; i++) {
        const theta = (i * 2.39996) % (Math.PI * 2);
        const phi = Math.acos(1 - (2 * (i + 0.5)) / starCount);
        const r = 16 + (i % 7) * 2.5;
        dummy.position.set(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi),
          r * Math.sin(phi) * Math.sin(theta)
        );
        dummy.scale.setScalar(0.5 + (i % 5) * 0.25);
        dummy.updateMatrix();
        stars.setMatrixAt(i, dummy.matrix);
      }
      stars.instanceMatrix.needsUpdate = true;
      stars.computeBoundingSphere();
      stars.visible = initBg.starsVisible;
      scene.add(stars);

      // Distinct 3D Outer-Space Atmosphere Layers for Cosmic vs Universe backgrounds
      const cosmicDustCount = 96;
      const cosmicDustGeo = new THREE.OctahedronGeometry(0.16, 0);
      const cosmicDustMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.34,
      });
      const cosmicDust = new THREE.InstancedMesh(cosmicDustGeo, cosmicDustMat, cosmicDustCount);
      const spaceColor = new THREE.Color();
      for (let i = 0; i < cosmicDustCount; i++) {
        const angle = (i / cosmicDustCount) * Math.PI * 2 + (i % 3) * 0.22;
        const r = 13.5 + (i % 6) * 2.1;
        const y = Math.sin(i * 1.9) * 4.8;
        dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        dummy.scale.setScalar(0.65 + (i % 4) * 0.38);
        dummy.updateMatrix();
        cosmicDust.setMatrixAt(i, dummy.matrix);
        spaceColor.setHex(i % 3 === 0 ? 0xe879f9 : i % 3 === 1 ? 0xf43f5e : 0x38bdf8);
        cosmicDust.setColorAt(i, spaceColor);
      }
      cosmicDust.instanceMatrix.needsUpdate = true;
      if (cosmicDust.instanceColor) cosmicDust.instanceColor.needsUpdate = true;
      cosmicDust.visible = propsRef.current.background === 'cosmic';
      scene.add(cosmicDust);

      const universeBandCount = 150;
      const universeBandGeo = new THREE.OctahedronGeometry(0.055, 0);
      const universeBandMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const universeBand = new THREE.InstancedMesh(universeBandGeo, universeBandMat, universeBandCount);
      for (let i = 0; i < universeBandCount; i++) {
        const t = (i / universeBandCount) * Math.PI * 2;
        const r = 17 + (i % 5) * 1.9;
        const spread = Math.sin(i * 3.7) * 1.7;
        const x = Math.cos(t) * r;
        const y = Math.sin(t) * r * 0.56 + spread;
        const z = Math.sin(t) * r * 0.82;
        dummy.position.set(x, y, z);
        dummy.scale.setScalar(0.55 + (i % 5) * 0.24);
        dummy.updateMatrix();
        universeBand.setMatrixAt(i, dummy.matrix);
        spaceColor.setHex(i % 4 === 0 ? 0xbae6fd : i % 5 === 0 ? 0xfef08a : 0xf8fafc);
        universeBand.setColorAt(i, spaceColor);
      }
      universeBand.instanceMatrix.needsUpdate = true;
      if (universeBand.instanceColor) universeBand.instanceColor.needsUpdate = true;
      universeBand.visible = propsRef.current.background === 'universe';
      scene.add(universeBand);

      // Soft radial glow sprite texture for smooth circular sci-fi galaxy stars (avoids hard square pixels)
      const starGlowCanvas = document.createElement('canvas');
      starGlowCanvas.width = 64;
      starGlowCanvas.height = 64;
      const sgCtx = starGlowCanvas.getContext('2d');
      if (sgCtx) {
        const grad = sgCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.28, 'rgba(224,242,254,0.92)');
        grad.addColorStop(0.6, 'rgba(56,189,248,0.34)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        sgCtx.fillStyle = grad;
        sgCtx.fillRect(0, 0, 64, 64);
      }
      const galaxyStarTex = new THREE.CanvasTexture(starGlowCanvas);
      galaxyStarTex.colorSpace = THREE.SRGBColorSpace;

      const hash = (seed: number): number => {
        const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
        return s - Math.floor(s);
      };

      // Futuristic Continuously Rotating 3D Sci-Fi Spiral Galaxy Backdrop (framed cleanly behind puzzle)
      const sciFiGalaxyGroup = new THREE.Group();
      sciFiGalaxyGroup.position.set(-10.5, -1.0, -12.5);
      sciFiGalaxyGroup.rotation.set(0.68, 0.36, -0.18);

      const galaxyStarCount = 1650;
      const galaxyPositions = new Float32Array(galaxyStarCount * 3);
      const galaxyColors = new Float32Array(galaxyStarCount * 3);
      const gCoreColor = new THREE.Color(0xfef08a);
      const gInnerColor = new THREE.Color(0x22d3ee);
      const gOuterColor = new THREE.Color(0xc084fc);
      const gPinkColor = new THREE.Color(0xf472b6);
      const gTmpColor = new THREE.Color();
      const spiralArms = 4;

      for (let i = 0; i < galaxyStarCount; i++) {
        const rRand = hash(i * 3 + 1);
        const radiusRatio = Math.pow(rRand, 0.78);
        const radius = 0.45 + radiusRatio * 14.5;
        const armAngle = ((i % spiralArms) / spiralArms) * Math.PI * 2;
        const spinAngle = radius * 0.48;
        const scatterAngle = (hash(i * 3 + 2) - 0.5) * (0.58 - radiusRatio * 0.22);
        const angle = armAngle + spinAngle + scatterAngle;
        const yJitter = (hash(i * 3 + 3) - 0.5) * (0.95 * (1 - radiusRatio * 0.7));

        galaxyPositions[i * 3] = Math.cos(angle) * radius;
        galaxyPositions[i * 3 + 1] = yJitter;
        galaxyPositions[i * 3 + 2] = Math.sin(angle) * radius;

        if (radiusRatio < 0.16) {
          gTmpColor.copy(gCoreColor).lerp(gInnerColor, radiusRatio / 0.16);
        } else if (radiusRatio < 0.62) {
          gTmpColor.copy(gInnerColor).lerp(gOuterColor, (radiusRatio - 0.16) / 0.46);
        } else {
          gTmpColor.copy(gOuterColor).lerp(gPinkColor, (radiusRatio - 0.62) / 0.38);
        }
        galaxyColors[i * 3] = gTmpColor.r;
        galaxyColors[i * 3 + 1] = gTmpColor.g;
        galaxyColors[i * 3 + 2] = gTmpColor.b;
      }

      const galaxyGeo = new THREE.BufferGeometry();
      galaxyGeo.setAttribute('position', new THREE.BufferAttribute(galaxyPositions, 3));
      galaxyGeo.setAttribute('color', new THREE.BufferAttribute(galaxyColors, 3));
      const galaxyPointsMat = new THREE.PointsMaterial({
        size: 0.46,
        map: galaxyStarTex,
        alphaTest: 0.008,
        vertexColors: true,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const galaxySpiralPoints = new THREE.Points(galaxyGeo, galaxyPointsMat);
      sciFiGalaxyGroup.add(galaxySpiralPoints);

      const galaxyCoreMat = new THREE.MeshBasicMaterial({
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const galaxyCoreGeo = new THREE.SphereGeometry(0.32, 16, 12);
      const galaxyCoreMesh = new THREE.Mesh(galaxyCoreGeo, galaxyCoreMat);
      sciFiGalaxyGroup.add(galaxyCoreMesh);

      const galaxyInnerCoreSpriteMat = new THREE.SpriteMaterial({
        map: galaxyStarTex,
        color: 0xfef9c3,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const galaxyInnerCoreSprite = new THREE.Sprite(galaxyInnerCoreSpriteMat);
      galaxyInnerCoreSprite.scale.set(2.8, 2.8, 1);
      sciFiGalaxyGroup.add(galaxyInnerCoreSprite);

      const galaxyCoreSpriteMat = new THREE.SpriteMaterial({
        map: galaxyStarTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const galaxyCoreSprite = new THREE.Sprite(galaxyCoreSpriteMat);
      galaxyCoreSprite.scale.set(7.8, 7.8, 1);
      sciFiGalaxyGroup.add(galaxyCoreSprite);

      const galaxyInnerRingGeo = new THREE.TorusGeometry(4.4, 0.032, 8, 64);
      const galaxyInnerRingMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const galaxyInnerRing = new THREE.Mesh(galaxyInnerRingGeo, galaxyInnerRingMat);
      galaxyInnerRing.rotation.x = Math.PI * 0.5;
      sciFiGalaxyGroup.add(galaxyInnerRing);

      const galaxyOuterRingGeo = new THREE.TorusGeometry(9.2, 0.038, 8, 72);
      const galaxyOuterRingMat = new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const galaxyOuterRing = new THREE.Mesh(galaxyOuterRingGeo, galaxyOuterRingMat);
      galaxyOuterRing.rotation.x = Math.PI * 0.47;
      galaxyOuterRing.rotation.y = 0.18;
      sciFiGalaxyGroup.add(galaxyOuterRing);

      // Ambient 360-degree galactic star-halo so orbiting anywhere shows smooth rotating galaxy stars
      const galaxyAmbientCount = 520;
      const galaxyAmbientPos = new Float32Array(galaxyAmbientCount * 3);
      const galaxyAmbientColors = new Float32Array(galaxyAmbientCount * 3);
      for (let i = 0; i < galaxyAmbientCount; i++) {
        const a = hash(i * 5 + 11) * Math.PI * 2;
        const r = 15 + hash(i * 5 + 12) * 18;
        const y = (hash(i * 5 + 13) - 0.5) * 18;
        galaxyAmbientPos[i * 3] = Math.cos(a) * r;
        galaxyAmbientPos[i * 3 + 1] = y;
        galaxyAmbientPos[i * 3 + 2] = Math.sin(a) * r;
        const cRoll = hash(i * 5 + 14);
        gTmpColor.setHex(cRoll < 0.38 ? 0x38bdf8 : cRoll < 0.72 ? 0xc084fc : 0xf472b6);
        galaxyAmbientColors[i * 3] = gTmpColor.r;
        galaxyAmbientColors[i * 3 + 1] = gTmpColor.g;
        galaxyAmbientColors[i * 3 + 2] = gTmpColor.b;
      }
      const galaxyAmbientGeo = new THREE.BufferGeometry();
      galaxyAmbientGeo.setAttribute('position', new THREE.BufferAttribute(galaxyAmbientPos, 3));
      galaxyAmbientGeo.setAttribute('color', new THREE.BufferAttribute(galaxyAmbientColors, 3));
      const galaxyAmbientMat = new THREE.PointsMaterial({
        size: 0.36,
        map: galaxyStarTex,
        alphaTest: 0.008,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const galaxyAmbientPoints = new THREE.Points(galaxyAmbientGeo, galaxyAmbientMat);
      galaxyAmbientPoints.visible = propsRef.current.background === 'sci-fi-galaxy';
      scene.add(galaxyAmbientPoints);

      sciFiGalaxyGroup.visible = propsRef.current.background === 'sci-fi-galaxy';
      scene.add(sciFiGalaxyGroup);

      // 5 Additional Animated 3D Cosmic Environments (disposed cleanly on unmount)
      const extraCosmicDisposables: Array<{ dispose: () => void }> = [];

      // 1) Multi-Galaxy 360° Cosmic Collision (6 interacting spiral galaxies + tidal star bridges all around the puzzle)
      const collidingGalaxiesGroup = new THREE.Group();
      collidingGalaxiesGroup.position.set(0, 0, 0);

      interface CollidingGalaxyNode {
        pivot: THREE.Group;
        points: THREE.Points;
        coreSprite: THREE.Sprite;
        centerBase: THREE.Vector3;
        partnerOffset: THREE.Vector3;
        phase: number;
        spinSpeed: number;
        baseCoreScale: number;
      }

      const cgGalaxySpecs: Array<{
        center: [number, number, number];
        partnerVec: [number, number, number];
        tiltOffset: [number, number, number];
        coreHex: number;
        armHex: number;
        outerHex: number;
        scale: number;
        spinSpeed: number;
        phase: number;
      }> = (() => {
        // 6 colliding galaxy pairs (12 spiral galaxies) distributed around a 360-degree sphere (R ~ 16.5)
        // so 4+ colliding spiral galaxies are visible around the puzzle from every orbit angle
        const palettes: Array<[number, number, number]> = [
          [0xfef08a, 0x38bdf8, 0x818cf8],
          [0xfda4af, 0xec4899, 0xc084fc],
          [0xfde68a, 0xa855f7, 0x38bdf8],
          [0xa5f3fc, 0x10b981, 0x0ea5e9],
          [0xfecdd3, 0xf97316, 0xe879f9],
          [0xe0e7ff, 0x6366f1, 0x22d3ee],
        ];
        // Pair directions spread uniformly across all 6 octant directions around the puzzle
        const pairCenters: Array<[number, number, number]> = [
          [-12.2, -5.4, -9.2],  // Directly left-behind iso view
          [-4.2, -9.8, -12.4],  // Directly right-bottom-behind iso view
          [-10.4, 2.2, -12.2],  // Upper-behind iso view
          [11.8, 6.2, 9.4],     // Front-right-upper hemisphere (visible on orbit)
          [12.4, -7.8, -4.6],   // Right-lower flank (visible on orbit)
          [-6.4, 8.6, 12.6],    // Front-left-upper hemisphere (visible on orbit)
        ];
        const pairSeparations: Array<[number, number, number]> = [
          [2.3, -2.1, 1.8],
          [-2.0, 2.4, -1.7],
          [2.5, 1.2, -2.0],
          [-2.4, -1.6, 2.1],
          [-1.5, 2.6, 1.9],
          [2.2, -2.0, -1.8],
        ];

        const specs: Array<{
          center: [number, number, number];
          partnerVec: [number, number, number];
          tiltOffset: [number, number, number];
          coreHex: number;
          armHex: number;
          outerHex: number;
          scale: number;
          spinSpeed: number;
          phase: number;
        }> = [];

        for (let p = 0; p < pairCenters.length; p++) {
          const pc = pairCenters[p];
          const sep = pairSeparations[p];
          const palA = palettes[p % palettes.length];
          const palB = palettes[(p + 1) % palettes.length];
          // Galaxy A of colliding pair
          specs.push({
            center: [pc[0] - sep[0], pc[1] - sep[1], pc[2] - sep[2]],
            partnerVec: [sep[0] * 1.35, sep[1] * 1.35, sep[2] * 1.35],
            tiltOffset: [0.28 + (p % 2) * 0.14, (p % 3) * 0.18 - 0.18, 0.15],
            coreHex: palA[0],
            armHex: palA[1],
            outerHex: palA[2],
            scale: 0.92 + (p % 2) * 0.08,
            spinSpeed: 0.34,
            phase: p * 1.05,
          });
          // Galaxy B of colliding pair
          specs.push({
            center: [pc[0] + sep[0], pc[1] + sep[1], pc[2] + sep[2]],
            partnerVec: [-sep[0] * 1.35, -sep[1] * 1.35, -sep[2] * 1.35],
            tiltOffset: [-0.32 - (p % 2) * 0.12, -((p % 3) * 0.16 - 0.14), -0.2],
            coreHex: palB[0],
            armHex: palB[1],
            outerHex: palB[2],
            scale: 0.86 + ((p + 1) % 2) * 0.08,
            spinSpeed: -0.36,
            phase: p * 1.05 + 0.32,
          });
        }
        return specs;
      })();

      const collidingGalaxyNodes: CollidingGalaxyNode[] = [];
      const cgStarsPerGalaxy = 220;
      const cgArmColorA = new THREE.Color();
      const cgArmColorB = new THREE.Color();

      for (let gi = 0; gi < cgGalaxySpecs.length; gi++) {
        const spec = cgGalaxySpecs[gi];
        const gPivot = new THREE.Group();
        gPivot.position.set(...spec.center);
        // Face each spiral disk toward the origin at a dramatic 3/4 tilt so spiral arms show clearly from all angles
        gPivot.lookAt(0, 0, 0);
        gPivot.rotateX(Math.PI * 0.34 + spec.tiltOffset[0]);
        gPivot.rotateY(spec.tiltOffset[1]);
        gPivot.rotateZ(spec.tiltOffset[2]);

        const posArr = new Float32Array(cgStarsPerGalaxy * 3);
        const colArr = new Float32Array(cgStarsPerGalaxy * 3);
        cgArmColorA.setHex(spec.armHex);
        cgArmColorB.setHex(spec.outerHex);

        for (let i = 0; i < cgStarsPerGalaxy; i++) {
          const seed = gi * 1300 + i * 7;
          const rNorm = Math.pow(hash(seed + 1), 0.72);
          const r = (0.24 + rNorm * 4.4) * spec.scale;
          const armIdx = i % 3;
          const armAngle =
            (armIdx * Math.PI * 2) / 3 +
            r * 0.88 +
            (hash(seed + 2) - 0.5) * (0.36 + rNorm * 0.4);
          posArr[i * 3] = Math.cos(armAngle) * r;
          posArr[i * 3 + 1] = (hash(seed + 3) - 0.5) * (0.34 + rNorm * 0.48);
          posArr[i * 3 + 2] = Math.sin(armAngle) * r;

          if (rNorm < 0.25) {
            gTmpColor.setHex(spec.coreHex);
          } else {
            gTmpColor.copy(cgArmColorA).lerp(cgArmColorB, Math.min(1, (rNorm - 0.25) / 0.75));
          }
          colArr[i * 3] = gTmpColor.r;
          colArr[i * 3 + 1] = gTmpColor.g;
          colArr[i * 3 + 2] = gTmpColor.b;
        }

        const gGeo = new THREE.BufferGeometry();
        gGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        gGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
        const gMat = new THREE.PointsMaterial({
          size: 0.66,
          map: galaxyStarTex,
          alphaTest: 0.008,
          vertexColors: true,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        });
        const gPts = new THREE.Points(gGeo, gMat);
        gPivot.add(gPts);

        const coreSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: galaxyStarTex,
            color: spec.coreHex,
            transparent: true,
            opacity: 0.86,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false,
          })
        );
        const baseCoreScale = 4.0 * spec.scale;
        coreSprite.scale.set(baseCoreScale, baseCoreScale, 1);
        gPivot.add(coreSprite);

        collidingGalaxiesGroup.add(gPivot);
        extraCosmicDisposables.push(gGeo, gMat, coreSprite.material);
        collidingGalaxyNodes.push({
          pivot: gPivot,
          points: gPts,
          coreSprite,
          centerBase: new THREE.Vector3(...spec.center),
          partnerOffset: new THREE.Vector3(...spec.partnerVec),
          phase: spec.phase,
          spinSpeed: spec.spinSpeed,
          baseCoreScale,
        });
      }

      // Luminous tidal collision bridges & shockwave star streams connecting colliding galaxy pairs all around
      const cgStreamCount = 580;
      const cgStreamPos = new Float32Array(cgStreamCount * 3);
      const cgStreamCol = new Float32Array(cgStreamCount * 3);
      const streamPairs: Array<[number, number, number]> = [
        [0, 1, 0xc084fc],
        [2, 3, 0x38bdf8],
        [4, 5, 0xf472b6],
        [6, 7, 0xfef08a],
        [8, 9, 0xe879f9],
        [10, 11, 0x22d3ee],
        [0, 4, 0xfb7185],
        [1, 2, 0xa855f7],
        [3, 8, 0x38bdf8],
        [5, 10, 0xfef08a],
        [6, 8, 0xc084fc],
        [7, 11, 0x22d3ee],
      ];
      for (let i = 0; i < cgStreamCount; i++) {
        const [aIdx, bIdx, streamHex] = streamPairs[i % streamPairs.length];
        const a = cgGalaxySpecs[aIdx].center;
        const b = cgGalaxySpecs[bIdx].center;
        const t = hash(i * 11 + 3);
        const arcLift = Math.sin(t * Math.PI) * 1.8;
        const jitter = (hash(i * 11 + 5) - 0.5) * 1.9;
        const px = THREE.MathUtils.lerp(a[0], b[0], t) + jitter;
        const py = THREE.MathUtils.lerp(a[1], b[1], t) + arcLift * 0.45 + (hash(i * 11 + 7) - 0.5) * 1.6;
        const pz = THREE.MathUtils.lerp(a[2], b[2], t) + (hash(i * 11 + 9) - 0.5) * 1.9;
        // Keep a clean protective void radius (>= 11.2) around the puzzle at origin
        const len = Math.hypot(px, py, pz) || 1;
        const safeScale = len < 11.2 ? 11.2 / len : 1.0;
        cgStreamPos[i * 3] = px * safeScale;
        cgStreamPos[i * 3 + 1] = py * safeScale;
        cgStreamPos[i * 3 + 2] = pz * safeScale;
        gTmpColor.setHex(streamHex);
        cgStreamCol[i * 3] = gTmpColor.r;
        cgStreamCol[i * 3 + 1] = gTmpColor.g;
        cgStreamCol[i * 3 + 2] = gTmpColor.b;
      }
      const cgStreamsGeo = new THREE.BufferGeometry();
      cgStreamsGeo.setAttribute('position', new THREE.BufferAttribute(cgStreamPos, 3));
      cgStreamsGeo.setAttribute('color', new THREE.BufferAttribute(cgStreamCol, 3));
      const cgStreamsMat = new THREE.PointsMaterial({
        size: 0.48,
        map: galaxyStarTex,
        alphaTest: 0.008,
        vertexColors: true,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const cgStreamsPoints = new THREE.Points(cgStreamsGeo, cgStreamsMat);
      collidingGalaxiesGroup.add(cgStreamsPoints);
      collidingGalaxiesGroup.visible = propsRef.current.background === 'colliding-galaxies';
      scene.add(collidingGalaxiesGroup);
      extraCosmicDisposables.push(cgStreamsGeo, cgStreamsMat);

      // 2) Deep-Space Galaxy Cluster (5 multi-hued elliptical & spiral member galaxies)
      const galaxyClusterGroup = new THREE.Group();
      galaxyClusterGroup.position.set(0, 0, -17);
      const clusterCenters: Array<[number, number, number, number]> = [
        [-9.5, 4.5, -2, 0x93c5fd],
        [8.5, 3.8, -4, 0xc084fc],
        [-5.5, -5.2, -1, 0xfef08a],
        [6.8, -4.5, -3, 0x38bdf8],
        [0.4, 0.8, -6, 0xf472b6],
      ];
      const gcCount = 1100;
      const gcPos = new Float32Array(gcCount * 3);
      const gcCol = new Float32Array(gcCount * 3);
      for (let i = 0; i < gcCount; i++) {
        const c = clusterCenters[i % clusterCenters.length];
        const r = Math.pow(hash(i * 5 + 1), 0.85) * 4.4;
        const a = hash(i * 5 + 2) * Math.PI * 2;
        const tilt = (hash(i * 5 + 3) - 0.5) * 1.4;
        gcPos[i * 3] = c[0] + Math.cos(a) * r;
        gcPos[i * 3 + 1] = c[1] + Math.sin(a) * r * 0.52 + tilt;
        gcPos[i * 3 + 2] = c[2] + Math.sin(a) * r * 0.72;
        gTmpColor.setHex(c[3]);
        gcCol[i * 3] = gTmpColor.r;
        gcCol[i * 3 + 1] = gTmpColor.g;
        gcCol[i * 3 + 2] = gTmpColor.b;
      }
      const gcGeo = new THREE.BufferGeometry();
      gcGeo.setAttribute('position', new THREE.BufferAttribute(gcPos, 3));
      gcGeo.setAttribute('color', new THREE.BufferAttribute(gcCol, 3));
      const gcMat = new THREE.PointsMaterial({
        size: 0.4,
        map: galaxyStarTex,
        alphaTest: 0.008,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      galaxyClusterGroup.add(new THREE.Points(gcGeo, gcMat));
      extraCosmicDisposables.push(gcGeo, gcMat);
      for (const c of clusterCenters) {
        const spMat = new THREE.SpriteMaterial({
          map: galaxyStarTex,
          color: c[3],
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(spMat);
        sp.position.set(c[0], c[1], c[2]);
        sp.scale.set(4.5, 4.5, 1);
        galaxyClusterGroup.add(sp);
        extraCosmicDisposables.push(spMat);
      }
      galaxyClusterGroup.visible = propsRef.current.background === 'galaxy-cluster';
      scene.add(galaxyClusterGroup);

      // 3) Black Hole Singularity Backdrop (Event horizon + relativistic lensing & accretion disk)
      const blackHoleSingularityGroup = new THREE.Group();
      blackHoleSingularityGroup.position.set(-7.5, 1.2, -13.5);
      blackHoleSingularityGroup.rotation.set(0.32, 0.25, -0.14);
      const bhVoidGeo = new THREE.SphereGeometry(2.05, 24, 18);
      const bhVoidMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
      blackHoleSingularityGroup.add(new THREE.Mesh(bhVoidGeo, bhVoidMat));
      const bhPhotonGeo = new THREE.TorusGeometry(2.26, 0.08, 10, 72);
      const bhPhotonMat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      });
      blackHoleSingularityGroup.add(new THREE.Mesh(bhPhotonGeo, bhPhotonMat));
      const bhLensGeo = new THREE.TorusGeometry(2.75, 0.06, 10, 72);
      const bhLensMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
      });
      const bhLensMesh = new THREE.Mesh(bhLensGeo, bhLensMat);
      bhLensMesh.rotation.y = Math.PI * 0.5;
      blackHoleSingularityGroup.add(bhLensMesh);
      const bhCount = 1400;
      const bhPos = new Float32Array(bhCount * 3);
      const bhCol = new Float32Array(bhCount * 3);
      for (let i = 0; i < bhCount; i++) {
        const rr = hash(i * 4 + 1);
        const r = 2.4 + Math.pow(rr, 0.72) * 9.5;
        const a = hash(i * 4 + 2) * Math.PI * 2 + r * 0.45;
        bhPos[i * 3] = Math.cos(a) * r;
        bhPos[i * 3 + 1] = (hash(i * 4 + 3) - 0.5) * 0.45;
        bhPos[i * 3 + 2] = Math.sin(a) * r;
        gTmpColor.setHex(rr < 0.25 ? 0xfef08a : rr < 0.65 ? 0xf97316 : 0xef4444);
        bhCol[i * 3] = gTmpColor.r;
        bhCol[i * 3 + 1] = gTmpColor.g;
        bhCol[i * 3 + 2] = gTmpColor.b;
      }
      const bhDiskGeo = new THREE.BufferGeometry();
      bhDiskGeo.setAttribute('position', new THREE.BufferAttribute(bhPos, 3));
      bhDiskGeo.setAttribute('color', new THREE.BufferAttribute(bhCol, 3));
      const bhDiskMat = new THREE.PointsMaterial({
        size: 0.42,
        map: galaxyStarTex,
        alphaTest: 0.008,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const blackHoleDiskPoints = new THREE.Points(bhDiskGeo, bhDiskMat);
      blackHoleDiskPoints.rotation.x = 0.28;
      blackHoleSingularityGroup.add(blackHoleDiskPoints);
      blackHoleSingularityGroup.visible =
        propsRef.current.background === 'black-hole-singularity';
      scene.add(blackHoleSingularityGroup);
      extraCosmicDisposables.push(
        bhVoidGeo,
        bhVoidMat,
        bhPhotonGeo,
        bhPhotonMat,
        bhLensGeo,
        bhLensMat,
        bhDiskGeo,
        bhDiskMat
      );

      // 4) Abnormal Ring Galaxy (Hoag-style luminous starburst ring + amber galactic core)
      const abnormalRingGalaxyGroup = new THREE.Group();
      abnormalRingGalaxyGroup.position.set(-7.5, -0.4, -14.0);
      abnormalRingGalaxyGroup.rotation.set(0.62, 0.28, -0.2);
      const argCoreMat = new THREE.SpriteMaterial({
        map: galaxyStarTex,
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const argCore = new THREE.Sprite(argCoreMat);
      argCore.scale.set(5.2, 5.2, 1);
      abnormalRingGalaxyGroup.add(argCore);
      const argRingGeo = new THREE.TorusGeometry(6.8, 0.12, 10, 72);
      const argRingMat = new THREE.MeshBasicMaterial({
        color: 0x14b8a6,
        transparent: true,
        opacity: 0.44,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const argRingMesh = new THREE.Mesh(argRingGeo, argRingMat);
      argRingMesh.rotation.x = Math.PI * 0.5;
      abnormalRingGalaxyGroup.add(argRingMesh);
      const argCount = 1200;
      const argPos = new Float32Array(argCount * 3);
      const argCol = new Float32Array(argCount * 3);
      for (let i = 0; i < argCount; i++) {
        const isCore = i < 240;
        const r = isCore
          ? Math.pow(hash(i * 4 + 1), 0.7) * 2.2
          : 5.5 + hash(i * 4 + 1) * 3.4;
        const a = hash(i * 4 + 2) * Math.PI * 2;
        argPos[i * 3] = Math.cos(a) * r;
        argPos[i * 3 + 1] = (hash(i * 4 + 3) - 0.5) * (isCore ? 1.1 : 0.7);
        argPos[i * 3 + 2] = Math.sin(a) * r;
        gTmpColor.setHex(
          isCore ? 0xfef08a : i % 3 === 0 ? 0xf43f5e : i % 2 === 0 ? 0x2dd4bf : 0xa855f7
        );
        argCol[i * 3] = gTmpColor.r;
        argCol[i * 3 + 1] = gTmpColor.g;
        argCol[i * 3 + 2] = gTmpColor.b;
      }
      const argGeo = new THREE.BufferGeometry();
      argGeo.setAttribute('position', new THREE.BufferAttribute(argPos, 3));
      argGeo.setAttribute('color', new THREE.BufferAttribute(argCol, 3));
      const argMat = new THREE.PointsMaterial({
        size: 0.42,
        map: galaxyStarTex,
        alphaTest: 0.008,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const abnormalRingPoints = new THREE.Points(argGeo, argMat);
      abnormalRingGalaxyGroup.add(abnormalRingPoints);
      abnormalRingGalaxyGroup.visible =
        propsRef.current.background === 'abnormal-ring-galaxy';
      scene.add(abnormalRingGalaxyGroup);
      extraCosmicDisposables.push(argCoreMat, argRingGeo, argRingMat, argGeo, argMat);

      // 5) Sci-Fi Wormhole (Deep-space Einstein-Rosen portal rings + quantum particle vortex)
      const sciFiWormholeGroup = new THREE.Group();
      sciFiWormholeGroup.position.set(0, 0.2, -13);
      const whRingMeshes: THREE.Mesh[] = [];
      for (let ri = 0; ri < 7; ri++) {
        const radius = 10.5 - ri * 1.1;
        const rGeo = new THREE.TorusGeometry(radius, 0.055, 10, 64);
        const rMat = new THREE.MeshBasicMaterial({
          color: ri % 2 === 0 ? 0x22d3ee : 0x818cf8,
          transparent: true,
          opacity: 0.36 - ri * 0.03,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const rMesh = new THREE.Mesh(rGeo, rMat);
        rMesh.position.z = -ri * 2.2;
        sciFiWormholeGroup.add(rMesh);
        whRingMeshes.push(rMesh);
        extraCosmicDisposables.push(rGeo, rMat);
      }
      const whCount = 1100;
      const whPos = new Float32Array(whCount * 3);
      const whCol = new Float32Array(whCount * 3);
      for (let i = 0; i < whCount; i++) {
        const zFrac = hash(i * 4 + 1);
        const a = hash(i * 4 + 2) * Math.PI * 2 + zFrac * 4.5;
        const r = 3.2 + (1 - zFrac) * 8.5 + (hash(i * 4 + 3) - 0.5) * 1.2;
        whPos[i * 3] = Math.cos(a) * r;
        whPos[i * 3 + 1] = Math.sin(a) * r;
        whPos[i * 3 + 2] = -zFrac * 15;
        gTmpColor.setHex(i % 3 === 0 ? 0x34d399 : i % 2 === 0 ? 0x22d3ee : 0xa855f7);
        whCol[i * 3] = gTmpColor.r;
        whCol[i * 3 + 1] = gTmpColor.g;
        whCol[i * 3 + 2] = gTmpColor.b;
      }
      const whGeo = new THREE.BufferGeometry();
      whGeo.setAttribute('position', new THREE.BufferAttribute(whPos, 3));
      whGeo.setAttribute('color', new THREE.BufferAttribute(whCol, 3));
      const whMat = new THREE.PointsMaterial({
        size: 0.38,
        map: galaxyStarTex,
        alphaTest: 0.008,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const wormholePoints = new THREE.Points(whGeo, whMat);
      sciFiWormholeGroup.add(wormholePoints);
      sciFiWormholeGroup.visible = propsRef.current.background === 'sci-fi-wormhole';
      scene.add(sciFiWormholeGroup);
      extraCosmicDisposables.push(whGeo, whMat);

      // Distant Cyber-Grid horizon (only visible in cyber-grid / scifi-grid mode)
      let cyberGrid = new THREE.GridHelper(36, 36, 0x06b6d4, 0x1e293b);
      cyberGrid.position.y = -5.4;
      cyberGrid.visible = initBg.gridVisible;
      scene.add(cyberGrid);
      let currentGridColorHex = '#06b6d4';

      // Centered 3D Orbital Tracks & Selectable Multi-Companions (Sun / Planet / Galaxy / Celestial Fleet)
      const orbitSystem = new OrbitCompanionSystem(THEME_ACCENTS[propsRef.current.theme]);
      scene.add(orbitSystem.group);

      // Puzzle root & active slice pivot (free floating at origin)
      const puzzleRoot = new THREE.Group();
      scene.add(puzzleRoot);

      // Transparent Crystal-Glass interior occupant & shatter system + soft interior fill light
      const glassInterior = new GlassInteriorSystem();
      glassInterior.setVisible(false);
      puzzleRoot.add(glassInterior.group);

      const interiorLight = new THREE.PointLight(0xbae6fd, 1.35, 3.4, 2);
      interiorLight.position.set(0.28, 0.38, 0.28);
      interiorLight.visible = false;
      puzzleRoot.add(interiorLight);

      const slicePivot = new THREE.Group();
      puzzleRoot.add(slicePivot);
      const faceGuideGroup = new THREE.Group();
      faceGuideGroup.visible = false;
      puzzleRoot.add(faceGuideGroup);

      // Core internal hub sphere (visible through gaps during turns, hidden in crystal glass)
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: THEME_ACCENTS[propsRef.current.theme],
        emissiveIntensity: 0.15,
        roughness: 0.3,
        metalness: 0.8,
      });
      const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 20), coreMat);
      puzzleRoot.add(coreSphere);

      // Procedural textures
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const carbonBump = createCarbonBumpTexture(maxAniso);
      const standardTileTex = createStandardTileTexture(maxAniso);
      const softGlowTileTex = createSoftGlowTileTexture(maxAniso);
      const crystalGlassTileTex = createCrystalGlassTileTexture(maxAniso);
      let currentPuzzleStyles: PuzzleStyle[] = normalizePuzzleStyles(
        propsRef.current.puzzleStyle,
        propsRef.current.puzzleStyles,
        propsRef.current.smartCubeMode
      );
      let currentPuzzleStyle: PuzzleStyle = currentPuzzleStyles[0] ?? 'classic';
      let currentSmartStyle: SmartCubeStyle = propsRef.current.smartCubeStyle ?? 'all-fusion';
      let currentOrbitCompanions: OrbitCompanionType[] = normalizeOrbitCompanions(
        propsRef.current.orbitCompanion,
        propsRef.current.orbitCompanions
      );
      let currentGlassOccupant: GlassOccupantType = propsRef.current.glassOccupant ?? 'alien';
      let smartCircuitTex = createSmartCubeTileTexture(
        currentSmartStyle,
        THEME_ACCENT_HEX[propsRef.current.theme],
        maxAniso
      );
      let circuitBoardTex = createCircuitBoardTileTexture(
        THEME_ACCENT_HEX[propsRef.current.theme],
        maxAniso
      );
      const wireEdgeMat = new THREE.LineBasicMaterial({
        color: THEME_ACCENTS[propsRef.current.theme],
        transparent: true,
        opacity: 0.45,
      });

      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x0b1120,
        roughness: 0.42,
        metalness: 0.24,
        bumpMap: carbonBump,
        bumpScale: 0.014,
      });


      // Two-Handed Articulated Rig anchored steadily to the starting viewpoint of each round
      const handAnchor = new THREE.Group();
      scene.add(handAnchor);
      const handRig = new TwoHandRig(THEME_ACCENTS[propsRef.current.theme]);
      handAnchor.add(handRig.group);
      let handAnchorState = createInitialHandAnchorState();

      // Mutable runtime state
      let pieces: PieceRuntime[] = [];
      let interactiveMeshesList: THREE.Mesh[] = [];
      let currentFamily: PuzzleFamily = propsRef.current.family;
      let currentSize: number = propsRef.current.size;
      let isSmartMode = propsRef.current.smartCubeMode || currentPuzzleStyle === 'smart-tech';
      let isColorMode = propsRef.current.colorModeActive;
      let isInspectionPreview = Boolean(propsRef.current.inspectionMode);
      let hasCustomStickerColors = false;
      const stereoCamera = new THREE.StereoCamera();
      stereoCamera.eyeSep = 0.064;

      const stickerMatCache = new Map<
        string,
        THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial
      >();
      const glowStickerMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = [];

      const getStickerMaterial = (
        hex: string,
        smart: boolean,
        mirrorMetallic: boolean = false
      ): THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial => {
        const normHex = hex.toLowerCase();
        const isBlankDark = normHex === '#334155' || normHex === '#1e293b';
        const stylesSig = currentPuzzleStyles.join('+');
        const key = `${hex}:${stylesSig}:${smart ? currentSmartStyle : '0'}:${mirrorMetallic ? 'm' : 's'}`;
        const existing = stickerMatCache.get(key);
        if (existing) return existing;

        const isGlow = currentPuzzleStyles.includes('soft-glow') && !isBlankDark;
        const isCrystal = currentPuzzleStyles.includes('crystal-glass') && !isBlankDark;
        const isCircuit = currentPuzzleStyles.includes('circuit') && !isBlankDark;
        const isClassic = currentPuzzleStyles.includes('classic');
        const isNeonOrFusion =
          smart && (currentSmartStyle === 'neon-wireframe' || currentSmartStyle === 'all-fusion');
        const isTitaniumOrFusion =
          smart && (currentSmartStyle === 'titanium-led' || currentSmartStyle === 'all-fusion');

        const baseColor = new THREE.Color(hex);
        const tileMap = isCircuit
          ? circuitBoardTex
          : smart
          ? smartCircuitTex
          : isCrystal
          ? crystalGlassTileTex
          : isGlow
          ? softGlowTileTex
          : standardTileTex;

        const roughnessVal = isBlankDark
          ? 0.72
          : isCrystal
          ? 0.2
          : isCircuit
          ? isClassic
            ? 0.3
            : 0.26
          : isGlow
          ? 0.26
          : mirrorMetallic
          ? smart
            ? 0.24
            : 0.32
          : isTitaniumOrFusion
          ? 0.32
          : smart
          ? 0.4
          : 0.42;

        const metalnessVal = isBlankDark
          ? 0.12
          : isCrystal
          ? 0.0
          : isCircuit
          ? isClassic
            ? 0.28
            : 0.38
          : isGlow
          ? 0.04
          : mirrorMetallic
          ? 0.68
          : isTitaniumOrFusion
          ? 0.32
          : 0.03;

        const emissiveColor = isGlow || isCrystal || isCircuit || smart
          ? baseColor
          : new THREE.Color(0x000000);
        const emissiveIntensityVal = isGlow
          ? 0.26
          : isCrystal
          ? 0.22
          : isCircuit
          ? 0.09
          : smart
          ? isNeonOrFusion
            ? 0.085
            : 0.045
          : 0;
        const envMapIntensityVal = isCrystal
          ? 0.16
          : isCircuit
          ? 0.48
          : mirrorMetallic
          ? 0.42
          : smart
          ? 0.3
          : 0.18;

        const mat = isCrystal
          ? new THREE.MeshPhysicalMaterial({
              color: baseColor,
              map: tileMap,
              roughness: roughnessVal,
              metalness: metalnessVal,
              clearcoat: 0.14,
              clearcoatRoughness: 0.34,
              ior: 1.45,
              reflectivity: 0.18,
              transparent: true,
              depthWrite: false,
              opacity: isSoftwareGl ? 0.52 : 0.56,
              envMapIntensity: envMapIntensityVal,
              emissive: emissiveColor,
              emissiveIntensity: emissiveIntensityVal,
            })
          : isBlankDark
          ? new THREE.MeshStandardMaterial({
              color: baseColor,
              map: tileMap,
              roughness: roughnessVal,
              metalness: metalnessVal,
              envMapIntensity: envMapIntensityVal,
              emissive: emissiveColor,
              emissiveIntensity: emissiveIntensityVal,
            })
          : new THREE.MeshPhysicalMaterial({
              color: baseColor,
              map: tileMap,
              roughness: roughnessVal,
              metalness: metalnessVal,
              clearcoat: isGlow ? 0.16 : isCircuit || smart ? 0.28 : 0.24,
              clearcoatRoughness: mirrorMetallic ? 0.18 : 0.28,
              reflectivity: 0.35,
              envMapIntensity: envMapIntensityVal,
              emissive: emissiveColor,
              emissiveIntensity: emissiveIntensityVal,
            });
        stickerMatCache.set(key, mat);
        if (isGlow) glowStickerMats.push(mat);
        return mat;
      };

      const wireOverlays: THREE.LineSegments[] = [];

      const getSurfaceRadius = (f: PuzzleFamily): number => {
        if (f === 'megaminx') return 1.5;
        if (f === 'pyraminx') return 1.28;
        if (f === 'mirror') return 1.24;
        if (f === 'skewb' || f === 'axis') return 1.2;
        return 1.14;
      };

      const setOrbitScale = (scalePercent: number, orbitRadii?: OrbitRadiiMap): void => {
        const safeScale = Math.max(45, Math.min(220, Number(scalePercent) || 100));
        const baseRadius =
          getSurfaceRadius(currentFamily) * 3.85 + Math.max(0, currentSize - 3) * 0.26;
        orbitSystem.setCompanionRadii(baseRadius, orbitRadii, safeScale);
      };

      const rebuildPuzzle = (family: PuzzleFamily, size: number) => {
        // Clean previous pieces and immediately cancel/hide active turns and hands
        turnQueue.length = 0;
        activeTurn = null;
        crystalShattering = false;
        crystalShatterElapsed = 0;
        hasScrambledRound = false;
        isInspectionPreview = false;
        hasCustomStickerColors = false;
        glassInterior.resetContained();
        glassInterior.setVisible(currentPuzzleStyles.includes('crystal-glass'));
        coreSphere.visible = !currentPuzzleStyles.includes('crystal-glass');
        slicePivot.rotation.set(0, 0, 0);
        slicePivot.quaternion.identity();
        handRig.releaseToRest();
        handRig.setVisible(false);
        handAnchorState = clearHandAnchorLock(handAnchorState);

        const disposedBodyGeos = new Set<THREE.BufferGeometry>();
        for (const p of pieces) {
          puzzleRoot.remove(p.group);
          slicePivot.remove(p.group);
          p.group.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh && mesh.geometry && !disposedBodyGeos.has(mesh.geometry)) {
              disposedBodyGeos.add(mesh.geometry);
              mesh.geometry.dispose();
            }
            const lines = obj as THREE.LineSegments;
            if (lines.isLineSegments && lines.geometry) {
              lines.geometry.dispose();
            }
          });
        }
        pieces = [];
        interactiveMeshesList = [];
        wireOverlays.length = 0;

        const normalizedSize = size;
        currentFamily = family;
        currentSize = normalizedSize;
        if (!isSoftwareGl) {
          renderer.setPixelRatio(
            Math.min(window.devicePixelRatio || 1, normalizedSize >= 5 ? 1.15 : 1.35)
          );
        }

        const dataList: PuzzlePieceData[] = buildPuzzlePieces(family, normalizedSize);
        const isMirror = family === 'mirror';
        const isCrystal = currentPuzzleStyles.includes('crystal-glass');
        const isGlow = currentPuzzleStyles.includes('soft-glow');
        const isCircuit = currentPuzzleStyles.includes('circuit');
        const showWire =
          isCrystal ||
          isGlow ||
          isCircuit ||
          (isSmartMode &&
            (currentSmartStyle === 'neon-wireframe' || currentSmartStyle === 'all-fusion'));

        for (const pd of dataList) {
          const pieceIdx = pieces.length;
          const pGroup = new THREE.Group();
          pGroup.position.copy(pd.center);

          const bodyMesh = new THREE.Mesh(
            pd.bodyGeometry,
            bodyMat
          );
          bodyMesh.renderOrder = isCrystal ? 2 : 0;
          bodyMesh.userData = {
            pieceIndex: pieceIdx,
            bodyMesh: true,
          };
          pGroup.add(bodyMesh);
          interactiveMeshesList.push(bodyMesh);

          // Wireframe / crystal-facet edge overlay
          if (size <= 6) {
            const edgeGeo = new THREE.EdgesGeometry(pd.bodyGeometry, 28);
            const edgeLines = new THREE.LineSegments(edgeGeo, wireEdgeMat);
            edgeLines.scale.setScalar(1.006);
            edgeLines.visible = showWire;
            edgeLines.renderOrder = isCrystal ? 2 : 0;
            pGroup.add(edgeLines);
            wireOverlays.push(edgeLines);
          }

          const pieceStickers: PieceRuntime['stickers'] = [];
          for (const sm of pd.stickerMeshes) {
            const colorHex = isColorMode ? '#334155' : sm.solvedColorHex;
            const mat = getStickerMaterial(colorHex, isSmartMode, isMirror);
            const sMesh = new THREE.Mesh(sm.geometry, mat);
            sMesh.renderOrder = isCrystal ? 2 : 0;
            sMesh.userData = {
              tileId: sm.tileId,
              pieceIndex: pieceIdx,
              faceIndex: sm.faceIndex,
              solvedColorHex: sm.solvedColorHex,
              localNormal: sm.localNormal.clone(),
            };
            pGroup.add(sMesh);
            interactiveMeshesList.push(sMesh);
            pieceStickers.push({
              mesh: sMesh,
              tileId: sm.tileId,
              faceIndex: sm.faceIndex,
              solvedColorHex: sm.solvedColorHex,
              paintedColorHex: isColorMode ? null : sm.solvedColorHex,
              localNormal: sm.localNormal.clone(),
            });
          }

          puzzleRoot.add(pGroup);
          pieces.push({
            group: pGroup,
            center: pd.center.clone(),
            solvedCenter: pd.solvedCenter.clone(),
            stickers: pieceStickers,
          });
        }

        coreSphere.scale.setScalar(family === 'pyraminx' ? 0.52 : family === 'megaminx' ? 0.95 : 0.65);
        setOrbitScale(propsRef.current.orbitScale ?? 100, propsRef.current.orbitRadii);
        lastViewerSig = '';
        updateFaceGuide(
          propsRef.current.colorModeActive,
          propsRef.current.guidedFaceNormal,
          propsRef.current.theme
        );
        if (isColorMode) {
          propsRef.current.onTilePainted?.(getTileColorMap());
        }
        propsRef.current.onQueueStateChange?.(0, 'idle');
      };

      const clearFaceGuideChildren = () => {
        while (faceGuideGroup.children.length > 0) {
          const ch = faceGuideGroup.children[0];
          faceGuideGroup.remove(ch);
          const meshOrLine = ch as THREE.Mesh | THREE.Line;
          if (meshOrLine.geometry) meshOrLine.geometry.dispose();
          if (meshOrLine.material) {
            if (Array.isArray(meshOrLine.material)) {
              meshOrLine.material.forEach((m) => m.dispose());
            } else {
              meshOrLine.material.dispose();
            }
          }
        }
      };

      const updateFaceGuide = (
        colorMode: boolean,
        guidedNormal: [number, number, number] | null | undefined,
        theme: ThemeId
      ) => {
        clearFaceGuideChildren();
        if (!colorMode || !guidedNormal || pieces.length === 0) {
          faceGuideGroup.visible = false;
          return;
        }
        const targetN = new THREE.Vector3(...guidedNormal).normalize();
        const worldUp =
          Math.abs(targetN.y) > 0.9
            ? new THREE.Vector3(0, 0, targetN.y > 0 ? -1 : 1)
            : new THREE.Vector3(0, 1, 0);
        const faceRight = new THREE.Vector3().crossVectors(worldUp, targetN).normalize();
        const faceUp = new THREE.Vector3().crossVectors(targetN, faceRight).normalize();

        const pts2d: Array<{ x: number; y: number; pt: THREE.Vector3 }> = [];
        for (const p of pieces) {
          for (const s of p.stickers) {
            _vecA.copy(s.localNormal).applyQuaternion(p.group.quaternion).normalize();
            if (_vecA.dot(targetN) > 0.85) {
              const posAttr = s.mesh.geometry.getAttribute('position');
              if (!posAttr) continue;
              for (let i = 0; i < posAttr.count; i++) {
                _vecB
                  .fromBufferAttribute(posAttr, i)
                  .applyQuaternion(p.group.quaternion)
                  .add(p.group.position);
                pts2d.push({
                  x: _vecB.dot(faceRight),
                  y: _vecB.dot(faceUp),
                  pt: _vecB.clone(),
                });
              }
            }
          }
        }

        if (pts2d.length < 3) {
          faceGuideGroup.visible = false;
          return;
        }

        // Compute 2D convex hull (Monotone chain) in face plane so outline fits cube/triangle/pentagon/oblique shards cleanly
        const sorted = [...pts2d].sort((a, b) =>
          Math.abs(a.x - b.x) > 1e-4 ? a.x - b.x : a.y - b.y
        );
        const cross2 = (
          o: { x: number; y: number },
          a: { x: number; y: number },
          b: { x: number; y: number }
        ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

        const lower: typeof sorted = [];
        for (const pt of sorted) {
          while (lower.length >= 2 && cross2(lower[lower.length - 2], lower[lower.length - 1], pt) <= 0) {
            lower.pop();
          }
          lower.push(pt);
        }
        const upper: typeof sorted = [];
        for (let i = sorted.length - 1; i >= 0; i--) {
          const pt = sorted[i];
          while (upper.length >= 2 && cross2(upper[upper.length - 2], upper[upper.length - 1], pt) <= 0) {
            upper.pop();
          }
          upper.push(pt);
        }
        const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
        if (hull.length < 3) {
          faceGuideGroup.visible = false;
          return;
        }

        const centroid = new THREE.Vector3();
        for (const h of hull) centroid.add(h.pt);
        centroid.divideScalar(hull.length);

        const loopPoints = hull.map((h) => {
          const dirOut = h.pt.clone().sub(centroid);
          return centroid
            .clone()
            .addScaledVector(dirOut, 1.085)
            .addScaledVector(targetN, 0.036);
        });

        const loopGeo = new THREE.BufferGeometry().setFromPoints(loopPoints);
        const loopMat = new THREE.LineBasicMaterial({
          color: THEME_ACCENTS[theme],
          transparent: true,
          opacity: 0.92,
        });
        const loopLine = new THREE.LineLoop(loopGeo, loopMat);
        faceGuideGroup.add(loopLine);
        faceGuideGroup.visible = true;
      };

      let lastAppearanceSig = '';
      let lastTexKey = `${isSmartMode}|${currentSmartStyle}|${currentPuzzleStyles.includes('circuit')}|${THEME_ACCENT_HEX[propsRef.current.theme]}`;

      const updateAppearance = (
        puzzleStyles: PuzzleStyle[],
        smart: boolean,
        smartStyle: SmartCubeStyle,
        orbitCompanions: OrbitCompanionType[],
        glassOccupant: GlassOccupantType,
        theme: ThemeId,
        colorMode: boolean,
        background: BackgroundPreset,
        customBackground?: CustomBackgroundConfig
      ) => {
        const normStyles = normalizePuzzleStyles(puzzleStyles[0], puzzleStyles, smart);
        const bgCustomKey = customBackground
          ? `${customBackground.mode}|${customBackground.solidColor}|${customBackground.gradientFrom}|${customBackground.gradientTo}|${customBackground.gradientAngle}|${customBackground.gridColor}|${Boolean(customBackground.photoDataUrl)}|${Boolean(customBackground.videoUrl)}`
          : 'none';
        const appearanceSig = `${normStyles.join(',')}|${smart}|${smartStyle}|${orbitCompanions.join(',')}|${glassOccupant}|${theme}|${colorMode}|${background}|${bgCustomKey}`;
        if (appearanceSig === lastAppearanceSig) {
          return;
        }
        lastAppearanceSig = appearanceSig;

        const prevStylesKey = currentPuzzleStyles.join(',');
        const prevOccupant = currentGlassOccupant;
        currentPuzzleStyles = normStyles;
        currentPuzzleStyle = currentPuzzleStyles[0] ?? 'classic';
        isSmartMode = smart || currentPuzzleStyles.includes('smart-tech');
        currentSmartStyle = smartStyle;
        currentOrbitCompanions = orbitCompanions;
        currentGlassOccupant = glassOccupant;
        isColorMode = colorMode;

        if (
          glassInterior.getDebugState().escaped &&
          (prevStylesKey !== currentPuzzleStyles.join(',') || prevOccupant !== currentGlassOccupant)
        ) {
          glassInterior.resetContained();
        }

        const customMode = customBackground?.mode ?? 'preset';
        const isTransparentCanvasBg =
          customMode === 'solid' ||
          customMode === 'gradient' ||
          customMode === 'photo' ||
          customMode === 'video';
        const isCustomGrid = customMode === 'scifi-grid';
        const effectivePreset: BackgroundPreset = isCustomGrid ? 'cyber-grid' : background;
        const bgCfg = BACKGROUND_SETTINGS[effectivePreset] ?? BACKGROUND_SETTINGS['deep-space'];

        if (isTransparentCanvasBg) {
          renderer.setClearColor(0x000000, 0);
          scene.background = null;
          scene.fog = null;
          skyDome.visible = false;
          stars.visible = false;
          cosmicDust.visible = false;
          universeBand.visible = false;
          sciFiGalaxyGroup.visible = false;
          galaxyAmbientPoints.visible = false;
          collidingGalaxiesGroup.visible = false;
          galaxyClusterGroup.visible = false;
          blackHoleSingularityGroup.visible = false;
          abnormalRingGalaxyGroup.visible = false;
          sciFiWormholeGroup.visible = false;
          cyberGrid.visible = false;
        } else {
          renderer.setClearColor(bgCfg.bgHex, 1);
          if (currentSkyPreset !== effectivePreset) {
            currentSkyPreset = effectivePreset;
            const nextSkyTex = createSkyDomeTexture(effectivePreset);
            skyMat.map = nextSkyTex;
            skyMat.needsUpdate = true;
            skyTex.dispose();
            skyTex = nextSkyTex;
          }
          baseSceneBgColor.setHex(bgCfg.bgHex);
          baseSceneFog.color.setHex(bgCfg.fogHex);
          baseSceneFog.density = bgCfg.fogDensity;
          scene.background = baseSceneBgColor;
          scene.fog = baseSceneFog;
          skyDome.visible = true;
          stars.visible = bgCfg.starsVisible;
          cosmicDust.visible = effectivePreset === 'cosmic';
          universeBand.visible = effectivePreset === 'universe';
          sciFiGalaxyGroup.visible = effectivePreset === 'sci-fi-galaxy';
          galaxyAmbientPoints.visible =
            effectivePreset === 'sci-fi-galaxy' ||
            effectivePreset === 'colliding-galaxies' ||
            effectivePreset === 'galaxy-cluster' ||
            effectivePreset === 'black-hole-singularity' ||
            effectivePreset === 'abnormal-ring-galaxy' ||
            effectivePreset === 'sci-fi-wormhole';
          collidingGalaxiesGroup.visible = effectivePreset === 'colliding-galaxies';
          galaxyClusterGroup.visible = effectivePreset === 'galaxy-cluster';
          blackHoleSingularityGroup.visible = effectivePreset === 'black-hole-singularity';
          abnormalRingGalaxyGroup.visible = effectivePreset === 'abnormal-ring-galaxy';
          sciFiWormholeGroup.visible = effectivePreset === 'sci-fi-wormhole';
          cyberGrid.visible = bgCfg.gridVisible || isCustomGrid;

          if (isCustomGrid && customBackground?.gridColor && customBackground.gridColor !== currentGridColorHex) {
            currentGridColorHex = customBackground.gridColor;
            scene.remove(cyberGrid);
            cyberGrid.dispose();
            cyberGrid = new THREE.GridHelper(
              36,
              36,
              new THREE.Color(currentGridColorHex),
              0x1e293b
            );
            cyberGrid.position.y = -5.4;
            cyberGrid.visible = true;
            scene.add(cyberGrid);
          }
        }

        const isCrystalStyle = currentPuzzleStyles.includes('crystal-glass');
        const isGlowStyle = currentPuzzleStyles.includes('soft-glow');
        const isCircuitStyle = currentPuzzleStyles.includes('circuit');
        scene.environmentIntensity = isCrystalStyle
          ? Math.min(bgCfg.envIntensity, 0.16)
          : isCircuitStyle
          ? Math.max(bgCfg.envIntensity, 0.42)
          : bgCfg.envIntensity;
        hemiLight.color.setHex(bgCfg.hemiSky);
        hemiLight.groundColor.setHex(bgCfg.hemiGround);
        hemiLight.intensity = isCrystalStyle ? bgCfg.hemiIntensity * 0.92 : bgCfg.hemiIntensity;
        keyLight.color.setHex(bgCfg.keyColor);
        keyLight.intensity = isCrystalStyle ? bgCfg.keyIntensity * 0.82 : bgCfg.keyIntensity;
        rimLight.color.setHex(isCustomGrid && customBackground?.gridColor ? new THREE.Color(customBackground.gridColor).getHex() : bgCfg.rimColor);
        rimLight.intensity = isCrystalStyle ? bgCfg.rimIntensity * 0.85 : bgCfg.rimIntensity;
        // Keep active scene light count <= 4 cleanly by swapping camFillLight for interiorLight in crystal glass
        interiorLight.visible = isCrystalStyle || crystalShattering;
        camFillLight.visible = !isCrystalStyle;
        starMat.color.setHex(bgCfg.starColor);

        const accentHex = THEME_ACCENTS[theme];
        const accentCss = THEME_ACCENT_HEX[theme];
        orbitSystem.setTypes(currentOrbitCompanions, accentHex);
        glassInterior.setOccupant(currentGlassOccupant);
        glassInterior.setVisible(
          isCrystalStyle || glassInterior.getDebugState().escaped || crystalShattering
        );

        coreSphere.visible = !isCrystalStyle && !crystalShattering;
        coreMat.emissive.setHex(accentHex);
        coreMat.emissiveIntensity = isSmartMode
          ? 0.95
          : isCircuitStyle
          ? 0.85
          : isGlowStyle
          ? 0.65
          : 0.18;

        const prevBodyTransparent = bodyMat.transparent;
        if (isCrystalStyle) {
          bodyMat.color.setHex(0x7dd3fc);
          bodyMat.roughness = 0.26;
          bodyMat.metalness = 0.0;
          bodyMat.envMapIntensity = 0.12;
          bodyMat.transparent = true;
          bodyMat.opacity = isSoftwareGl ? 0.05 : 0.06;
          bodyMat.depthWrite = false;
          bodyMat.bumpScale = 0.001;
          if (!prevBodyTransparent) bodyMat.needsUpdate = true;
          wireEdgeMat.color.setHex(0x38bdf8);
          wireEdgeMat.opacity = 0.24;
        } else {
          bodyMat.transparent = false;
          bodyMat.opacity = 1.0;
          bodyMat.depthWrite = true;
          bodyMat.bumpScale = 0.014;
          bodyMat.metalness = isCircuitStyle
            ? 0.68
            : isSmartMode
            ? smartStyle === 'titanium-led' || smartStyle === 'all-fusion'
              ? 0.72
              : 0.58
            : 0.24;
          bodyMat.roughness = isCircuitStyle ? 0.26 : isSmartMode ? 0.25 : 0.42;
          bodyMat.color.setHex(
            isCircuitStyle
              ? 0x07131d
              : isSmartMode
              ? smartStyle === 'titanium-led'
                ? 0x1e293b
                : 0x090f1d
              : 0x0b1120
          );
          if (prevBodyTransparent) bodyMat.needsUpdate = true;
          wireEdgeMat.color.setHex(isCircuitStyle ? 0xf59e0b : accentHex);
          wireEdgeMat.opacity = isCircuitStyle ? 0.34 : isGlowStyle ? 0.28 : 0.48;
        }
        handRig.setAccentColor(accentHex);

        const showWire =
          isCrystalStyle ||
          isGlowStyle ||
          isCircuitStyle ||
          (isSmartMode && (smartStyle === 'neon-wireframe' || smartStyle === 'all-fusion'));
        for (const wl of wireOverlays) {
          wl.visible = showWire;
        }

        const nextTexKey = `${isSmartMode}|${smartStyle}|${isCircuitStyle}|${accentCss}`;
        if (nextTexKey !== lastTexKey) {
          lastTexKey = nextTexKey;
          smartCircuitTex.dispose();
          smartCircuitTex = createSmartCubeTileTexture(smartStyle, accentCss, maxAniso);
          circuitBoardTex.dispose();
          circuitBoardTex = createCircuitBoardTileTexture(accentCss, maxAniso);
          stickerMatCache.forEach((m) => m.dispose());
          stickerMatCache.clear();
          glowStickerMats.length = 0;
        }

        const isMirror = currentFamily === 'mirror';
        for (const p of pieces) {
          p.group.traverse((obj) => {
            if ((obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) && obj !== coreSphere) {
              obj.renderOrder = isCrystalStyle ? 2 : 0;
            }
          });
          for (const s of p.stickers) {
            const keepPainted =
              isInspectionPreview ||
              hasCustomStickerColors ||
              Boolean(propsRef.current.inspectionMode);
            const hex = isColorMode
              ? s.paintedColorHex ?? '#334155'
              : keepPainted
              ? s.paintedColorHex ?? s.solvedColorHex
              : s.solvedColorHex;
            s.mesh.material = getStickerMaterial(
              hex,
              isSmartMode,
              isMirror && !isColorMode,
            );
          }
        }
        if (!isVrMode) {
          renderer.setViewport(0, 0, renderer.domElement.clientWidth, renderer.domElement.clientHeight);
          renderer.render(scene, camera);
        }
      };

      // Turn Animation Queue
      const turnQueue: QueuedTurn[] = [];
      let activeTurn: {
        move: MoveToken;
        source: 'manual' | 'scramble' | 'auto' | 'demo';
        showHands: boolean;
        pieceIndices: number[];
        axisVec: THREE.Vector3;
        progress: number;
        duration: number;
      } | null = null;
      let moveDirtySolvedCheck = false;
      let hasBeenScrambledOrMoved = false;
      let hasScrambledRound = false;
      let lastViewerSig = '';
      let lastViewerCamSig = '';
      let lastViewerMapCached = resolveViewerFaceMapping(
        currentFamily,
        [camera.position.x, camera.position.y, camera.position.z],
        [camera.up.x, camera.up.y, camera.up.z],
        [controls.target.x, controls.target.y, controls.target.z]
      );
      let lastDatasetSig = '';
      let crystalShattering = false;
      let crystalShatterElapsed = 0;
      let lastCamPx = Number.NaN;
      let lastCamPy = Number.NaN;
      let lastCamPz = Number.NaN;
      let lastCamUx = Number.NaN;
      let lastCamUy = Number.NaN;
      let lastCamUz = Number.NaN;
      let cachedCamPosStr = '';
      let cachedCamUpStr = '';

      const resetCrystalShatterPieces = () => {
        const isCrystal = currentPuzzleStyles.includes('crystal-glass');
        coreSphere.visible = !isCrystal;
        interiorLight.visible = isCrystal;
        glassInterior.setVisible(isCrystal);
        if (!crystalShattering) return;
        crystalShattering = false;
        crystalShatterElapsed = 0;
        for (const p of pieces) {
          p.group.position.copy(p.center);
          p.group.scale.setScalar(1);
        }
      };

      const snapPieceTransform = (p: PieceRuntime) => {
        p.center.copy(p.group.position);
      };

      const applyInstantTurn = (move: MoveToken) => {
        const axisVec = new THREE.Vector3(...move.normal).normalize();
        const centers = pieces.map((p) => p.center);


        const indices = selectSlicePieceIndices(
          centers,
          currentFamily,
          currentSize,
          axisVec,
          move.depth
        );
        const rotQuat = new THREE.Quaternion().setFromAxisAngle(axisVec, move.angle);
        for (const idx of indices) {
          const p = pieces[idx];
          p.group.position.applyQuaternion(rotQuat);
          p.group.quaternion.premultiply(rotQuat);
          p.group.quaternion.normalize();
          snapPieceTransform(p);
        }
      };

      const isAllWorldFacesUniformColor = (): boolean => {
        if (pieces.length === 0) return false;
        const clusters: Array<{ normal: THREE.Vector3; hex: string }> = [];
        for (const p of pieces) {
          for (const s of p.stickers) {
            _vecA.copy(s.localNormal).applyQuaternion(p.group.quaternion).normalize();
            const hex = (s.paintedColorHex ?? s.solvedColorHex).trim().toLowerCase();
            const match = clusters.find((c) => c.normal.dot(_vecA) > 0.94);
            if (!match) {
              clusters.push({ normal: _vecA.clone(), hex });
            } else if (match.hex !== hex) {
              return false;
            }
          }
        }
        return clusters.length > 0;
      };

      const checkIfSolved = (): boolean => {
        if (pieces.length === 0 || !hasBeenScrambledOrMoved) return false;
        if (hasCustomStickerColors) {
          return isAllWorldFacesUniformColor();
        }
        // Group exterior stickers by faceIndex; if every sticker sharing a faceIndex
        // has its world normal aligned (> 0.94 dot product), the face colors match.
        const faceRefs = new Map<number, THREE.Vector3>();
        for (const p of pieces) {
          for (const s of p.stickers) {
            _vecA.copy(s.localNormal).applyQuaternion(p.group.quaternion).normalize();
            const refN = faceRefs.get(s.faceIndex);
            if (!refN) {
              faceRefs.set(s.faceIndex, _vecA.clone());
            } else if (refN.dot(_vecA) < 0.94) {
              return false;
            }
          }
        }
        return true;
      };

      const startNextTurn = () => {
        if (activeTurn || turnQueue.length === 0) {
          if (!activeTurn && turnQueue.length === 0) {
            handAnchorState = markHandRoundIdle(handAnchorState);
            handRig.beginSlowVanish(getSurfaceRadius(currentFamily));
            propsRef.current.onQueueStateChange?.(0, 'idle');
            if (moveDirtySolvedCheck) {
              moveDirtySolvedCheck = false;
              if (checkIfSolved()) {
                const wasScrambledRound =
                  hasScrambledRound || Boolean(propsRef.current.isPuzzleScrambled);
                hasBeenScrambledOrMoved = false;
                hasScrambledRound = false;
                if (
                  shouldTriggerCrystalGlassBreak(
                    currentPuzzleStyles.includes('crystal-glass'),
                    wasScrambledRound
                  )
                ) {
                  glassInterior.setOccupant(currentGlassOccupant);
                  glassInterior.setVisible(true);
                  glassInterior.triggerSolveEscape();
                  coreSphere.visible = false;
                  interiorLight.visible = true;
                  crystalShattering = true;
                  crystalShatterElapsed = 0;
                }
                if (wasScrambledRound) {
                  if (currentOrbitCompanions.length > 0) {
                    orbitSystem.triggerSolvePulse();
                  }
                  soundEngine.playSolveFanfare();
                }
                propsRef.current.onPuzzleSolved?.();
              }
            }
          }
          return;
        }

        const next = turnQueue.shift()!;
        const axisVec = new THREE.Vector3(...next.move.normal).normalize();
        const centers = pieces.map((p) => p.center);

        const pieceIndices = selectSlicePieceIndices(
          centers,
          currentFamily,
          currentSize,
          axisVec,
          next.move.depth
        );
        slicePivot.rotation.set(0, 0, 0);
        slicePivot.quaternion.identity();
        for (const idx of pieceIndices) {
          slicePivot.attach(pieces[idx].group);
        }

        const speed =
          Math.max(0.25, propsRef.current.solverSpeed || 1) *
          Math.max(0.25, next.speedMultiplier || 1);
        const remainingCount = turnQueue.length + 1;
        const largeAutoScale =
          next.source === 'auto' && remainingCount > 32
            ? Math.max(0.42, 32 / remainingCount)
            : 1;
        const largeScrambleScale =
          next.source === 'scramble' && remainingCount > 28
            ? Math.max(0.45, 28 / remainingCount)
            : 1;
        const baseSec =
          next.source === 'scramble'
            ? 0.21 * largeScrambleScale
            : next.source === 'auto'
            ? 0.25 * largeAutoScale
            : next.source === 'demo'
            ? 0.34
            : 0.18;
        const minDur =
          next.source === 'scramble' ? 0.095 : next.source === 'auto' ? 0.1 : 0.05;
        const duration = Math.max(minDur, baseSec / speed);

        if (next.showHands) {
          handAnchorState = beginHandTurnAnchor(
            handAnchorState,
            [
              camera.quaternion.x,
              camera.quaternion.y,
              camera.quaternion.z,
              camera.quaternion.w,
            ],
            true
          );
          _quatB.set(...handAnchorState.lockedQuat);
          handAnchor.quaternion.copy(_quatB);
          const camInv = _quatB.invert();
          const axisCam = _vecC.copy(axisVec).applyQuaternion(camInv).normalize();
          handRig.setVisible(true);
          handRig.triggerMovePose(
            next.move.hand,
            axisCam,
            next.move.angle,
            getSurfaceRadius(currentFamily),
            duration
          );
        } else {
          handAnchorState = clearHandAnchorLock(handAnchorState);
          handRig.setVisible(false);
        }

        soundEngine.playTurnClick(next.move.isInnerSlice);

        activeTurn = {
          move: next.move,
          source: next.source,
          showHands: next.showHands,
          pieceIndices,
          axisVec,
          progress: 0,
          duration,
        };
        propsRef.current.onQueueStateChange?.(
          turnQueue.length + 1,
          next.source === 'manual' ? 'idle' : next.source
        );
      };

      const finalizeActiveTurn = (startNext: boolean = true) => {
        if (!activeTurn) return;
        const { move, source, pieceIndices, axisVec } = activeTurn;

        slicePivot.quaternion.setFromAxisAngle(axisVec, move.angle);
        slicePivot.updateMatrixWorld(true);
        for (const idx of pieceIndices) {
          const p = pieces[idx];
          puzzleRoot.attach(p.group);
          snapPieceTransform(p);
        }
        slicePivot.quaternion.identity();

        if (source === 'scramble') {
          hasBeenScrambledOrMoved = true;
          hasScrambledRound = true;
        } else if (source === 'manual' || source === 'demo') {
          hasBeenScrambledOrMoved = true;
        }
        moveDirtySolvedCheck = source === 'manual' || source === 'auto';
        propsRef.current.onMoveExecuted?.(move, source);

        activeTurn = null;
        if (startNext) {
          startNextTurn();
        }
      };

      const enqueueMoves: KubikSceneHandle['enqueueMoves'] = (moves, source, options) => {
        if (propsRef.current.inspectionMode) return;
        if (source === 'scramble') {
          resetCrystalShatterPieces();
          if (glassInterior.getDebugState().escaped) {
            glassInterior.resetContained();
          }
          if (moves.length > 0) {
            hasScrambledRound = true;
          }
        }
        const animate = options?.animate ?? true;
        const defaultManualHands = propsRef.current.showHandsOnManual ?? false;
        const showHands =
          options?.showHands ??
          (source === 'manual'
            ? defaultManualHands
            : source === 'auto' || source === 'demo' || source === 'scramble');
        const speedMultiplier = options?.speedMultiplier ?? 1;
        if (!animate) {
          for (const m of moves) {
            applyInstantTurn(m);
            hasBeenScrambledOrMoved = true;
            if (source === 'scramble') hasScrambledRound = true;
            propsRef.current.onMoveExecuted?.(m, source);
          }
          return;
        }
        for (const m of moves) {
          turnQueue.push({ move: m, source, showHands, speedMultiplier });
        }
        startNextTurn();
      };

      const flushPendingForNewScramble = () => {
        if (activeTurn) {
          finalizeActiveTurn(false);
        }
        for (const q of turnQueue) {
          if (q.source === 'scramble') {
            applyInstantTurn(q.move);
            hasBeenScrambledOrMoved = true;
            hasScrambledRound = true;
          }
        }
        turnQueue.length = 0;
        slicePivot.quaternion.identity();
        handRig.releaseToRest(getSurfaceRadius(currentFamily));
        handRig.setVisible(false);
        handAnchorState = clearHandAnchorLock(handAnchorState);
        propsRef.current.onQueueStateChange?.(0, 'idle');
      };

      const applyScrambleFast: KubikSceneHandle['applyScrambleFast'] = (moves) => {
        flushPendingForNewScramble();
        resetCrystalShatterPieces();
        if (glassInterior.getDebugState().escaped) {
          glassInterior.resetContained();
        }
        for (const m of moves) {
          applyInstantTurn(m);
        }
        const hadMoves = moves.length > 0;
        hasBeenScrambledOrMoved = hasBeenScrambledOrMoved || hadMoves;
        hasScrambledRound = hasScrambledRound || hadMoves;
        soundEngine.playTurnClick(true);
        propsRef.current.onQueueStateChange?.(0, 'idle');
      };

      const resetSolved = () => {
        resetCrystalShatterPieces();
        if (glassInterior.getDebugState().escaped) {
          glassInterior.resetContained();
        }
        hasBeenScrambledOrMoved = false;
        hasScrambledRound = false;
        rebuildPuzzle(currentFamily, currentSize);
      };

      const enterColorModeBlank = () => {
        // Snap any in-progress turn and hide hands before entering manual Colorless 3D Scan/Paint Mode
        clearQueue();
        hasBeenScrambledOrMoved = false;
        hasScrambledRound = false;
        hasCustomStickerColors = false;
        rebuildPuzzle(currentFamily, currentSize);
        isInspectionPreview = false;
        isColorMode = true;
        for (const p of pieces) {
          for (const s of p.stickers) {
            s.paintedColorHex = null;
            s.mesh.material = getStickerMaterial('#334155', isSmartMode, currentFamily === 'mirror');
          }
        }
        propsRef.current.onTilePainted?.(getTileColorMap());
      };

      const previewInspectionFaces: KubikSceneHandle['previewInspectionFaces'] = (faces) => {
        clearQueue();
        hasBeenScrambledOrMoved = false;
        hasScrambledRound = false;
        isColorMode = false;
        rebuildPuzzle(currentFamily, currentSize);
        isInspectionPreview = true;
        for (const face of faces) {
          paintFaceByNormal(face.normal, face.hexGrid, face.cellColors, { silent: true });
        }
        setCameraPreset('iso');
        soundEngine.playPaintTap();
        propsRef.current.onTilePainted?.(getTileColorMap());
      };

      const exitInspectionWithMoves: KubikSceneHandle['exitInspectionWithMoves'] = (moves) => {
        clearQueue();
        isColorMode = false;
        isInspectionPreview = false;
        rebuildPuzzle(currentFamily, currentSize);
        for (const m of moves) {
          applyInstantTurn(m);
        }
        hasBeenScrambledOrMoved = moves.length > 0;
        hasScrambledRound = moves.length > 0;
        soundEngine.playTurnClick(true);
        propsRef.current.onQueueStateChange?.(0, 'idle');
      };

      const applyColorMap = (colorMap: Record<string, string>) => {
        isColorMode = false;
        isInspectionPreview = false;
        hasCustomStickerColors = true;
        for (const p of pieces) {
          for (const s of p.stickers) {
            const c = colorMap[s.tileId] ?? s.solvedColorHex;
            s.paintedColorHex = c;
            s.mesh.material = getStickerMaterial(c, isSmartMode, currentFamily === 'mirror');
          }
        }
        const solvedNow = isAllWorldFacesUniformColor();
        hasBeenScrambledOrMoved = !solvedNow;
        hasScrambledRound = !solvedNow;
      };

      const getCurrentPieceSnapshots = (): PieceSnapshot[] =>
        pieces.map((p) => ({
          solvedCenter: [p.solvedCenter.x, p.solvedCenter.y, p.solvedCenter.z],
          center: [p.center.x, p.center.y, p.center.z],
          quat: [
            p.group.quaternion.x,
            p.group.quaternion.y,
            p.group.quaternion.z,
            p.group.quaternion.w,
          ],

        }));

      const applyExactStickerState: KubikSceneHandle['applyExactStickerState'] = (input) => {
        clearQueue();
        resetCrystalShatterPieces();
        if (glassInterior.getDebugState().escaped) {
          glassInterior.resetContained();
        }
        isColorMode = false;
        isInspectionPreview = false;
        rebuildPuzzle(currentFamily, currentSize);

        if (input.colorMap) {
          for (const p of pieces) {
            for (const s of p.stickers) {
              const c = input.colorMap[s.tileId];
              s.paintedColorHex = c ?? s.solvedColorHex;
            }
          }
        }

        if (input.scannedFaces && input.scannedFaces.length > 0) {
          for (const face of input.scannedFaces) {
            paintFaceByNormal(face.normal, face.hexGrid, face.cellColors, { silent: true });
          }
          for (const p of pieces) {
            for (const s of p.stickers) {
              if (!s.paintedColorHex) {
                s.paintedColorHex = s.solvedColorHex;
              }
            }
          }
        }

        const isMirror = currentFamily === 'mirror';

        if (currentFamily === 'cube' && (currentSize === 2 || currentSize === 3)) {
          const specs: CubePieceStickerSpec[] = pieces.map((p) => ({
            solvedCenter: [p.solvedCenter.x, p.solvedCenter.y, p.solvedCenter.z],
            stickers: p.stickers.map((s) => ({
              faceIndex: s.faceIndex,
              normal: [s.localNormal.x, s.localNormal.y, s.localNormal.z],
              colorHex: s.paintedColorHex ?? s.solvedColorHex,
            })),
          }));

          const recon = reconstructCubeStateFromStickers(currentSize, specs);
          if (recon.valid && recon.assignments.length === pieces.length) {
            for (const assign of recon.assignments) {
              const p = pieces[assign.homeIdx];
              const snap = recon.piecesSnapshot[assign.homeIdx];
              p.center.set(snap.center[0], snap.center[1], snap.center[2]);
              p.group.position.copy(p.center);
              p.group.quaternion
                .set(assign.quat[0], assign.quat[1], assign.quat[2], assign.quat[3])
                .normalize();
              for (const s of p.stickers) {
                const targetHex = recon.faceTargetHex[s.faceIndex] ?? s.solvedColorHex;
                s.paintedColorHex = targetHex;
                s.mesh.material = getStickerMaterial(targetHex, isSmartMode, false);
              }
            }
            hasCustomStickerColors = true;
            hasBeenScrambledOrMoved = !recon.alreadySolved;
            hasScrambledRound = !recon.alreadySolved;
            setCameraPreset('iso');
            soundEngine.playTurnClick(true);
            propsRef.current.onQueueStateChange?.(0, 'idle');
            return {
              reconstructed: true,
              alreadySolved: recon.alreadySolved,
              piecesSnapshot: getCurrentPieceSnapshots(),
            };
          }
        }

        // Preserve exact painted/scanned sticker colors without synthetic random scrambling
        for (const p of pieces) {
          for (const s of p.stickers) {
            const hex = s.paintedColorHex ?? s.solvedColorHex;
            s.paintedColorHex = hex;
            s.mesh.material = getStickerMaterial(hex, isSmartMode, isMirror);
          }
        }
        hasCustomStickerColors = true;
        const alreadySolved = isAllWorldFacesUniformColor();
        hasBeenScrambledOrMoved = !alreadySolved;
        hasScrambledRound = !alreadySolved;
        setCameraPreset('iso');
        soundEngine.playTurnClick(true);
        propsRef.current.onQueueStateChange?.(0, 'idle');
        return {
          reconstructed: false,
          alreadySolved,
          piecesSnapshot: getCurrentPieceSnapshots(),
        };
      };

      const matchFaceStickersToCells = (normal: [number, number, number]) => {
        const targetN = new THREE.Vector3(...normal).normalize();
        const worldUp =
          Math.abs(targetN.y) > 0.9
            ? new THREE.Vector3(0, 0, targetN.y > 0 ? -1 : 1)
            : new THREE.Vector3(0, 1, 0);
        const faceRight = new THREE.Vector3().crossVectors(worldUp, targetN).normalize();
        const faceUp = new THREE.Vector3().crossVectors(targetN, faceRight).normalize();

        const faceStickers: Array<{
          sticker: PieceRuntime['stickers'][number];
          u: number;
          v: number;
        }> = [];

        for (const p of pieces) {
          for (const s of p.stickers) {
            _vecA.copy(s.localNormal).applyQuaternion(p.group.quaternion).normalize();
            if (_vecA.dot(targetN) > 0.85) {
              if (!s.mesh.geometry.boundingBox) {
                s.mesh.geometry.computeBoundingBox();
              }
              const box = s.mesh.geometry.boundingBox;
              if (box) {
                box.getCenter(_vecB).applyQuaternion(p.group.quaternion).add(p.group.position);
              } else {
                _vecB.copy(p.center);
              }
              faceStickers.push({
                sticker: s,
                u: _vecB.dot(faceRight),
                v: _vecB.dot(faceUp),
              });
            }
          }
        }

        const geom = buildPuzzleFaceGeometry(currentFamily, currentSize);
        if (faceStickers.length === 0 || geom.cells.length === 0) {
          return { pairs: [] as Array<{ sticker: PieceRuntime['stickers'][number]; cell: FaceCellGeometry }>, geom };
        }

        const minU = Math.min(...faceStickers.map((f) => f.u));
        const maxU = Math.max(...faceStickers.map((f) => f.u));
        const minV = Math.min(...faceStickers.map((f) => f.v));
        const maxV = Math.max(...faceStickers.map((f) => f.v));
        const spanU = Math.max(0.001, maxU - minU);
        const spanV = Math.max(0.001, maxV - minV);

        const mappedStickers = faceStickers.map((f, idx) => ({
          idx,
          sticker: f.sticker,
          sx: faceStickers.length === 1 ? 50 : 6 + ((f.u - minU) / spanU) * 88,
          sy: faceStickers.length === 1 ? 50 : 6 + ((maxV - f.v) / spanV) * 88,
        }));

        const candidates: Array<{ sIdx: number; cIdx: number; dist: number }> = [];
        for (let si = 0; si < mappedStickers.length; si++) {
          const ms = mappedStickers[si];
          for (let ci = 0; ci < geom.cells.length; ci++) {
            const cell = geom.cells[ci];
            const dx = ms.sx - cell.cx;
            const dy = ms.sy - cell.cy;
            candidates.push({ sIdx: si, cIdx: ci, dist: dx * dx + dy * dy });
          }
        }
        candidates.sort((a, b) => a.dist - b.dist);

        const usedStickers = new Set<number>();
        const usedCells = new Set<number>();
        const pairs: Array<{ sticker: PieceRuntime['stickers'][number]; cell: FaceCellGeometry }> = [];

        for (const cand of candidates) {
          if (usedStickers.has(cand.sIdx) || usedCells.has(cand.cIdx)) continue;
          usedStickers.add(cand.sIdx);
          usedCells.add(cand.cIdx);
          pairs.push({
            sticker: mappedStickers[cand.sIdx].sticker,
            cell: geom.cells[cand.cIdx],
          });
        }

        // Fallback for higher-order polyhedra where multiple sub-stickers map to one diagram cell
        for (let si = 0; si < mappedStickers.length; si++) {
          if (usedStickers.has(si)) continue;
          const ms = mappedStickers[si];
          let bestCell = geom.cells[0];
          let bestDist = Infinity;
          for (const cell of geom.cells) {
            const d = (ms.sx - cell.cx) ** 2 + (ms.sy - cell.cy) ** 2;
            if (d < bestDist) {
              bestDist = d;
              bestCell = cell;
            }
          }
          pairs.push({ sticker: ms.sticker, cell: bestCell });
        }

        return { pairs, geom };
      };

      const paintFaceByNormal: KubikSceneHandle['paintFaceByNormal'] = (
        normal,
        hexGrid,
        cellColors,
        options
      ) => {
        const { pairs } = matchFaceStickersToCells(normal);
        if (pairs.length === 0) return;

        for (const { sticker, cell } of pairs) {
          const hex =
            cellColors?.[cell.id] ??
            cellColors?.[`${cell.row}-${cell.col}`] ??
            hexGrid[Math.min(hexGrid.length - 1, Math.max(0, cell.row))]?.[
              Math.min((hexGrid[0]?.length ?? 1) - 1, Math.max(0, cell.col))
            ];
          if (hex) {
            sticker.paintedColorHex = hex;
            sticker.mesh.material = getStickerMaterial(hex, isSmartMode, currentFamily === 'mirror');
          }
        }
        if (!options?.silent) {
          soundEngine.playPaintTap();
          propsRef.current.onTilePainted?.(getTileColorMap());
        }
      };

      const paintCellByFaceNormal: KubikSceneHandle['paintCellByFaceNormal'] = (
        normal,
        cellId,
        hex
      ) => {
        const { pairs } = matchFaceStickersToCells(normal);
        let paintedAny = false;
        for (const { sticker, cell } of pairs) {
          if (cell.id === cellId) {
            sticker.paintedColorHex = hex;
            sticker.mesh.material = getStickerMaterial(hex, isSmartMode, currentFamily === 'mirror');
            paintedAny = true;
          }
        }
        if (paintedAny) {
          soundEngine.playPaintTap();
          propsRef.current.onTilePainted?.(getTileColorMap());
        }
      };

      const getFaceCellColors: KubikSceneHandle['getFaceCellColors'] = (normal) => {
        const { pairs } = matchFaceStickersToCells(normal);
        const out: Record<string, string | null> = {};
        for (const { sticker, cell } of pairs) {
          out[cell.id] = sticker.paintedColorHex;
        }
        return out;
      };

      const getTileColorMap = (): Record<string, string | null> => {
        const out: Record<string, string | null> = {};
        for (const p of pieces) {
          for (const s of p.stickers) {
            out[s.tileId] = s.paintedColorHex;
          }
        }
        return out;
      };

      const clearQueue = () => {
        turnQueue.length = 0;
        if (activeTurn) {
          finalizeActiveTurn(false);
        }
        handRig.releaseToRest(getSurfaceRadius(currentFamily));
        handRig.setVisible(false);
        handAnchorState = clearHandAnchorLock(handAnchorState);
        propsRef.current.onQueueStateChange?.(0, 'idle');
      };

      const flushScrambleInstant = () => {
        if (activeTurn && (activeTurn.source === 'scramble' || activeTurn.source === 'demo')) {
          finalizeActiveTurn(false);
        }
        const remaining: QueuedTurn[] = [];
        for (const q of turnQueue) {
          if (q.source === 'scramble' || q.source === 'demo') {
            applyInstantTurn(q.move);
            hasBeenScrambledOrMoved = true;
            if (q.source === 'scramble') {
              hasScrambledRound = true;
            }
            propsRef.current.onMoveExecuted?.(q.move, q.source);
          } else {
            remaining.push(q);
          }
        }
        turnQueue.length = 0;
        for (const r of remaining) turnQueue.push(r);
        if (remaining.length === 0) {
          handAnchorState = markHandRoundIdle(handAnchorState);
        }
      };

      // Smooth camera transition target
      let camTargetPos: THREE.Vector3 | null = null;
      let camTargetUp: THREE.Vector3 | null = null;
      const setCameraPreset = (preset: 'iso' | 'front' | 'top') => {
        const portrait = camera.aspect < 0.85;
        const mult = portrait ? 1.42 : 1.0;
        if (preset === 'iso') {
          camTargetPos = new THREE.Vector3(6.2 * mult, 4.8 * mult, 7.1 * mult);
          camTargetUp = new THREE.Vector3(0, 1, 0);
        } else if (preset === 'front') {
          camTargetPos = new THREE.Vector3(0, 0.25, 8.2 * mult);
          camTargetUp = new THREE.Vector3(0, 1, 0);
        } else {
          camTargetPos = new THREE.Vector3(0.1, 8.2 * mult, 1.65 * mult);
          camTargetUp = new THREE.Vector3(0, 0, -1);
        }
      };
      const applyHandViewRotation = (yawDegrees: number, pitchDegrees: number) => {
        if (!Number.isFinite(yawDegrees) || !Number.isFinite(pitchDegrees)) return;
        camTargetPos = null;
        camTargetUp = null;

        const pivot = controls.target.clone();
        const offset = camera.position.clone().sub(pivot);
        const yaw = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(yawDegrees, -18, 18));
        const pitch = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(pitchDegrees, -12, 12));
        offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        camera.position.copy(pivot).add(offset);

        const cameraRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
        const pitchedOffset = camera.position.clone().sub(pivot).applyAxisAngle(cameraRight, pitch);
        camera.position.copy(pivot).add(pitchedOffset);
        camera.lookAt(pivot);
        camera.updateMatrixWorld();
        controls.update();
      };

      const applyHandZoom = (scale: number) => {
        if (!Number.isFinite(scale) || scale <= 0) return;
        camTargetPos = null;
        camTargetUp = null;
        const pivot = controls.target.clone();
        const offset = camera.position.clone().sub(pivot);
        const nextDistance = THREE.MathUtils.clamp(
          offset.length() / THREE.MathUtils.clamp(scale, 0.72, 1.38),
          controls.minDistance,
          controls.maxDistance
        );
        if (offset.lengthSq() > 0) {
          offset.setLength(nextDistance);
          camera.position.copy(pivot).add(offset);
          camera.lookAt(pivot);
          camera.updateMatrixWorld();
          controls.update();
        }
      };

      const focusFaceNormal = (normal: [number, number, number]) => {
        const portrait = camera.aspect < 0.85;
        const dist = portrait ? 9.2 : 6.1;
        const dir = new THREE.Vector3(...normal).normalize();
        // Slight ergonomic tilt so adjacent painted edge stickers stay faintly visible as spatial cues
        const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(0, 0, dir.y > 0 ? -1 : 1) : new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(up, dir).normalize();
        const tilted = dir.clone().addScaledVector(up, 0.18).addScaledVector(right, 0.14).normalize();
        camTargetPos = tilted.multiplyScalar(dist);
        camTargetUp = up;
      };
      controls.addEventListener('start', () => {
        camTargetPos = null;
        camTargetUp = null;
      });

      // Pointer Raycasting & Dedicated Mobile Multi-Touch Controller (Zoom + 360° Orbit + Direct Twist)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      let dragState: {
        pointerId: number;
        pieceIndex: number;
        faceNormalWorld: THREE.Vector3;
        hitPointWorld: THREE.Vector3;
        startX: number;
        startY: number;
        tileId: string;
        turned: boolean;
      } | null = null;

      // Dedicated touch tracking isolated from TrackballControls to prevent _pointers corruption
      const touchPointers = new Map<number, { x: number; y: number }>();
      let touchGestureMode: 'none' | 'orbit' | 'twist' | 'pinch' = 'none';
      let touchOrbitLast: { x: number; y: number } | null = null;
      let prevPinchDist = 0;
      let prevPinchMid: { x: number; y: number } | null = null;
      let touchOrbitVel = { vx: 0, vy: 0, active: false, lastMoveMs: 0 };

      const applyTouchOrbitDelta = (dx: number, dy: number, speed = 1.0) => {
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
        camTargetPos = null;
        camTargetUp = null;
        const rect = renderer.domElement.getBoundingClientRect();
        const minDim = Math.max(120, Math.min(rect.width, rect.height));
        const eye = camera.position.clone().sub(controls.target);
        const eyeLen = eye.length();
        if (eyeLen < 0.001) return;
        const eyeDir = eye.clone().divideScalar(eyeLen);
        const upDir = camera.up.clone().normalize();
        const rightDir = new THREE.Vector3().crossVectors(upDir, eyeDir);
        if (rightDir.lengthSq() < 1e-5) {
          rightDir.set(1, 0, 0).applyQuaternion(camera.quaternion);
        }
        rightDir.normalize();
        const camUpOrtho = new THREE.Vector3().crossVectors(eyeDir, rightDir).normalize();
        const moveVec = rightDir.clone().multiplyScalar(-dx).addScaledVector(camUpOrtho, dy);
        const moveLen = moveVec.length();
        if (moveLen < 1e-4) return;
        const rotAxis = new THREE.Vector3().crossVectors(eyeDir, moveVec).normalize();
        const angle = (moveLen / minDim) * Math.PI * 1.45 * speed;
        const q = new THREE.Quaternion().setFromAxisAngle(rotAxis, angle);
        eye.applyQuaternion(q);
        camera.up.applyQuaternion(q).normalize();
        camera.position.copy(controls.target).add(eye);
        camera.lookAt(controls.target);
        camera.updateMatrixWorld();
      };

      const applyTouchPinchZoom = (distRatio: number) => {
        if (!Number.isFinite(distRatio) || distRatio <= 0) return;
        camTargetPos = null;
        camTargetUp = null;
        const clampedRatio = THREE.MathUtils.clamp(distRatio, 0.65, 1.5);
        const eye = camera.position.clone().sub(controls.target);
        const currLen = eye.length();
        if (currLen < 0.001) return;
        const nextLen = THREE.MathUtils.clamp(
          currLen * clampedRatio,
          controls.minDistance,
          controls.maxDistance
        );
        eye.setLength(nextLen);
        camera.position.copy(controls.target).add(eye);
        camera.lookAt(controls.target);
        camera.updateMatrixWorld();
      };

      const getTwoTouchPair = () => {
        const vals = Array.from(touchPointers.values());
        return vals.length >= 2 ? ([vals[0], vals[1]] as const) : null;
      };

      const updateNdc = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const buildDragHit = (ev: PointerEvent): typeof dragState => {
        updateNdc(ev.clientX, ev.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(interactiveMeshesList, false);
        if (hits.length === 0) return null;

        const hit = hits[0];
        const ud = hit.object.userData;
        const pIdx = ud.pieceIndex as number;
        const piece = pieces[pIdx];
        if (!piece) return null;

        let worldNormal: THREE.Vector3;
        if (ud.localNormal) {
          worldNormal = (ud.localNormal as THREE.Vector3)
            .clone()
            .applyQuaternion(piece.group.quaternion)
            .normalize();
        } else if (piece.stickers.length > 0) {
          const rawN = hit.face
            ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
            : hit.point.clone().sub(piece.center).normalize();
          let bestN = piece.stickers[0].localNormal
            .clone()
            .applyQuaternion(piece.group.quaternion)
            .normalize();
          let bestDot = bestN.dot(rawN);
          for (let si = 1; si < piece.stickers.length; si++) {
            const candN = piece.stickers[si].localNormal
              .clone()
              .applyQuaternion(piece.group.quaternion)
              .normalize();
            const d = candN.dot(rawN);
            if (d > bestDot) {
              bestDot = d;
              bestN = candN;
            }
          }
          worldNormal = bestN;
        } else {
          worldNormal = hit.face
            ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
            : piece.center.clone().normalize();
        }

        return {
          pointerId: ev.pointerId,
          pieceIndex: pIdx,
          faceNormalWorld: worldNormal,
          hitPointWorld: hit.point.clone(),
          startX: ev.clientX,
          startY: ev.clientY,
          tileId: (ud.tileId as string | undefined) ?? '',
          turned: false,
        };
      };

      const executeSliceDrag = (dx: number, dy: number, state: NonNullable<typeof dragState>) => {
        _vecA.set(1, 0, 0).applyQuaternion(camera.quaternion);
        _vecB.set(0, -1, 0).applyQuaternion(camera.quaternion);
        _vecC.set(0, 0, 0).addScaledVector(_vecA, dx).addScaledVector(_vecB, dy);
        const tangentDrag = _vecC
          .clone()
          .addScaledVector(state.faceNormalWorld, -_vecC.dot(state.faceNormalWorld));
        if (tangentDrag.lengthSq() < 0.04) {
          tangentDrag.copy(_vecC);
        }
        if (tangentDrag.lengthSq() < 1e-6) {
          state.turned = true;
          return;
        }
        tangentDrag.normalize();

        const twistAxis = new THREE.Vector3().crossVectors(
          state.faceNormalWorld,
          tangentDrag
        );
        if (twistAxis.lengthSq() < 1e-4) {
          state.turned = true;
          return;
        }
        twistAxis.normalize();

        const axes = getAxesForFamily(currentFamily, currentSize);
        const maxDepth = getMaxSliceDepth(currentFamily, currentSize);
        const centers = pieces.map((p) => p.center);

        let bestCandidate: {
          axis: (typeof axes)[number];
          axVec: THREE.Vector3;
          depth: number;
          score: number;
        } | null = null;

        const minDragDepth = 1;
        const maxDragDepth = maxDepth;
        const grabbedCenter = centers[state.pieceIndex];

        for (const ax of axes) {
          const axVec = new THREE.Vector3(...ax.normal).normalize();
          const alignment = Math.abs(axVec.dot(twistAxis));
          if (alignment < 0.25) continue;

          for (let d = minDragDepth; d <= maxDragDepth; d++) {
            const sliceIndices = selectSlicePieceIndices(
              centers,
              currentFamily,
              currentSize,
              axVec,
              d
            );
            if (!sliceIndices.includes(state.pieceIndex)) continue;

            const hitProj = state.hitPointWorld.dot(axVec);
            const centerDistBias = grabbedCenter
              ? 0.004 / (1 + Math.abs(grabbedCenter.dot(axVec) - hitProj))
              : 0;
            const score = alignment + (hitProj >= 0 ? 0.002 : 0) + centerDistBias;
            if (!bestCandidate || score > bestCandidate.score) {
              bestCandidate = { axis: ax, axVec, depth: d, score };
            }
          }
        }

        if (!bestCandidate) {
          let fbAxis = axes[0];
          let fbAlign = 0;
          for (const ax of axes) {
            const axVec = new THREE.Vector3(...ax.normal).normalize();
            const al = Math.abs(axVec.dot(twistAxis));
            if (al > fbAlign) {
              fbAlign = al;
              fbAxis = ax;
            }
          }
          if (fbAlign > 0.25) {
            const fbVec = new THREE.Vector3(...fbAxis.normal).normalize();
            const hitSide = state.hitPointWorld.dot(fbVec);
            if (hitSide < 0) {
              const opp = axes.find((a) => new THREE.Vector3(...a.normal).dot(fbVec) < -0.9);
              if (opp) fbAxis = opp;
            }
            const resolvedVec = new THREE.Vector3(...fbAxis.normal).normalize();
            let resolvedDepth = 1;
            for (let d = minDragDepth; d <= maxDragDepth; d++) {
              const idxList = selectSlicePieceIndices(
                centers,
                currentFamily,
                currentSize,
                resolvedVec,
                d
              );
              if (idxList.includes(state.pieceIndex)) {
                resolvedDepth = d;
                break;
              }
            }
            bestCandidate = {
              axis: fbAxis,
              axVec: resolvedVec,
              depth: resolvedDepth,
              score: fbAlign,
            };
          }
        }

        if (bestCandidate) {
          const { axis, axVec, depth } = bestCandidate;
          const tangentialVel = new THREE.Vector3().crossVectors(axVec, state.hitPointWorld);
          const motionDot = tangentialVel.dot(tangentDrag);
          const turns: 1 | -1 =
            Math.abs(motionDot) > 1e-4
              ? Math.sign(motionDot * axis.stepAngle) >= 0
                ? 1
                : -1
              : Math.sign(axVec.dot(twistAxis) * axis.stepAngle) >= 0
              ? 1
              : -1;

          const token = buildMoveToken(currentFamily, currentSize, axis.code, depth, turns);
          enqueueMoves([token], 'manual', {
            animate: true,
            showHands: propsRef.current.showHandsOnManual ?? false,
          });
        }

        state.turned = true;
      };

      const onPointerDown = (ev: PointerEvent) => {
        if (!ev.isTrusted) {
          // Synthetic PointerEvents use a virtual pointerId, so TrackballControls must never see them.
          ev.stopImmediatePropagation();
        }

        // Dedicated mobile touch path: isolate 100% from TrackballControls so _pointers never corrupts
        if (ev.pointerType === 'touch') {
          ev.stopImmediatePropagation();
          ev.preventDefault();
          touchOrbitVel.active = false;
          touchOrbitVel.vx = 0;
          touchOrbitVel.vy = 0;
          camTargetPos = null;
          camTargetUp = null;
          touchPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

          if (ev.isTrusted) {
            try {
              renderer.domElement.setPointerCapture(ev.pointerId);
            } catch {
              // Ignore synthetic/unsupported capture
            }
          }

          if (touchPointers.size >= 2) {
            // Switch cleanly into 2-finger pinch-zoom + 2-finger orbit anywhere on screen
            dragState = null;
            touchGestureMode = 'pinch';
            touchOrbitLast = null;
            const pair = getTwoTouchPair();
            if (pair) {
              prevPinchDist = Math.max(10, Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y));
              prevPinchMid = {
                x: (pair[0].x + pair[1].x) * 0.5,
                y: (pair[0].y + pair[1].y) * 0.5,
              };
            }
            return;
          }

          // Single touch finger
          touchOrbitLast = { x: ev.clientX, y: ev.clientY };
          if (propsRef.current.isTitleMode) {
            touchGestureMode = 'orbit';
            return;
          }

          const allowRotateAndTapOnly = Boolean(
            propsRef.current.colorModeActive || propsRef.current.inspectionMode
          );
          if (propsRef.current.touchOrbitMode) {
            touchGestureMode = 'orbit';
            dragState = null;
            return;
          }

          if (!allowRotateAndTapOnly) {
            propsRef.current.onUserCubeInteract?.();
          }

          const hitDrag = buildDragHit(ev);
          if (allowRotateAndTapOnly) {
            dragState = hitDrag;
            touchGestureMode = 'orbit';
          } else if (hitDrag) {
            dragState = hitDrag;
            touchGestureMode = 'twist';
          } else {
            dragState = null;
            touchGestureMode = 'orbit';
          }
          return;
        }

        // Desktop Mouse / Pen path (uses TrackballControls for background/orbit drag)
        if (propsRef.current.isTitleMode) return;
        const allowRotateAndTapOnly = Boolean(
          propsRef.current.colorModeActive || propsRef.current.inspectionMode
        );
        if (!allowRotateAndTapOnly) {
          propsRef.current.onUserCubeInteract?.();
        }
        const hitDrag = buildDragHit(ev);
        if (!hitDrag) return;
        dragState = hitDrag;

        if (!allowRotateAndTapOnly) {
          ev.stopImmediatePropagation();
          ev.preventDefault();
          controls.enabled = false;
          if (ev.isTrusted) {
            try {
              renderer.domElement.setPointerCapture(ev.pointerId);
            } catch {
              // Ignore synthetic/unsupported pointer capture
            }
          }
        }
      };

      const onPointerMove = (ev: PointerEvent) => {
        if (ev.pointerType === 'touch') {
          if (!touchPointers.has(ev.pointerId)) return;
          touchPointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

          if (touchGestureMode === 'pinch' && touchPointers.size >= 2) {
            const pair = getTwoTouchPair();
            if (pair) {
              const currDist = Math.max(10, Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y));
              const currMid = {
                x: (pair[0].x + pair[1].x) * 0.5,
                y: (pair[0].y + pair[1].y) * 0.5,
              };
              if (prevPinchDist > 0) {
                applyTouchPinchZoom(prevPinchDist / currDist);
              }
              if (prevPinchMid) {
                applyTouchOrbitDelta(currMid.x - prevPinchMid.x, currMid.y - prevPinchMid.y, 0.9);
              }
              prevPinchDist = currDist;
              prevPinchMid = currMid;
            }
            return;
          }

          if (touchGestureMode === 'orbit' && touchPointers.size === 1) {
            if (touchOrbitLast) {
              const dx = ev.clientX - touchOrbitLast.x;
              const dy = ev.clientY - touchOrbitLast.y;
              if (Math.hypot(dx, dy) > 0.25) {
                applyTouchOrbitDelta(dx, dy, 1.0);
                touchOrbitVel = {
                  vx: touchOrbitVel.vx * 0.45 + dx * 0.55,
                  vy: touchOrbitVel.vy * 0.45 + dy * 0.55,
                  active: false,
                  lastMoveMs: performance.now(),
                };
              }
            }
            touchOrbitLast = { x: ev.clientX, y: ev.clientY };
            return;
          }

          if (
            touchGestureMode === 'twist' &&
            dragState &&
            !dragState.turned &&
            ev.pointerId === dragState.pointerId
          ) {
            const dx = ev.clientX - dragState.startX;
            const dy = ev.clientY - dragState.startY;
            if (Math.hypot(dx, dy) >= 10) {
              if (propsRef.current.colorModeActive || propsRef.current.inspectionMode) {
                dragState = null;
                touchGestureMode = 'orbit';
              } else {
                executeSliceDrag(dx, dy, dragState);
              }
            }
          }
          return;
        }

        if (!dragState || dragState.turned) return;
        if (ev.pointerId !== dragState.pointerId) return;
        const dx = ev.clientX - dragState.startX;
        const dy = ev.clientY - dragState.startY;
        const dist = Math.hypot(dx, dy);
        if (dist < 12) return;

        // In Color Mode or Inspection Mode, dragging rotates camera instead of moving any piece
        if (propsRef.current.colorModeActive || propsRef.current.inspectionMode) {
          dragState = null;
          return;
        }

        executeSliceDrag(dx, dy, dragState);
      };

      const finishTouchPointer = (ev: PointerEvent, cancelled: boolean) => {
        touchPointers.delete(ev.pointerId);
        if (ev.isTrusted) {
          try {
            if (renderer.domElement.hasPointerCapture(ev.pointerId)) {
              renderer.domElement.releasePointerCapture(ev.pointerId);
            }
          } catch {
            // ignore
          }
        }

        if (
          !cancelled &&
          dragState &&
          dragState.pointerId === ev.pointerId &&
          propsRef.current.colorModeActive &&
          dragState.tileId &&
          touchPointers.size === 0
        ) {
          const dist = Math.hypot(ev.clientX - dragState.startX, ev.clientY - dragState.startY);
          if (dist < 14) {
            const piece = pieces[dragState.pieceIndex];
            const sticker = piece?.stickers.find((s) => s.tileId === dragState!.tileId);
            if (sticker) {
              const paintHex = propsRef.current.selectedPaintColor;
              sticker.paintedColorHex = paintHex;
              sticker.mesh.material = getStickerMaterial(
                paintHex,
                isSmartMode,
                currentFamily === 'mirror' && !propsRef.current.colorModeActive,
              );
              soundEngine.playPaintTap();
              propsRef.current.onTilePainted?.(getTileColorMap());
            }
          }
        }

        if (touchPointers.size >= 2) {
          const pair = getTwoTouchPair();
          if (pair) {
            prevPinchDist = Math.max(10, Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y));
            prevPinchMid = {
              x: (pair[0].x + pair[1].x) * 0.5,
              y: (pair[0].y + pair[1].y) * 0.5,
            };
          }
          touchGestureMode = 'pinch';
        } else if (touchPointers.size === 1) {
          // One finger remains after pinch/multi-touch: transition cleanly into orbit without accidental slice twists
          const remaining = Array.from(touchPointers.values())[0];
          touchOrbitLast = { x: remaining.x, y: remaining.y };
          prevPinchDist = 0;
          prevPinchMid = null;
          dragState = null;
          touchGestureMode = 'orbit';
        } else {
          if (
            !cancelled &&
            !isSoftwareGl &&
            touchGestureMode === 'orbit' &&
            performance.now() - touchOrbitVel.lastMoveMs < 65 &&
            Math.hypot(touchOrbitVel.vx, touchOrbitVel.vy) > 1.5
          ) {
            touchOrbitVel.active = true;
          } else {
            touchOrbitVel.active = false;
          }
          touchOrbitLast = null;
          prevPinchDist = 0;
          prevPinchMid = null;
          dragState = null;
          touchGestureMode = 'none';
        }
        controls.enabled = true;
      };

      const onPointerUp = (ev: PointerEvent) => {
        if (ev.pointerType === 'touch') {
          finishTouchPointer(ev, false);
          return;
        }
        if (dragState && ev.isTrusted) {
          try {
            if (renderer.domElement.hasPointerCapture(dragState.pointerId)) {
              renderer.domElement.releasePointerCapture(dragState.pointerId);
            }
          } catch {
            // ignore
          }
        }
        if (
          dragState &&
          propsRef.current.colorModeActive &&
          dragState.tileId
        ) {
          const dist = Math.hypot(ev.clientX - dragState.startX, ev.clientY - dragState.startY);
          if (dist < 14) {
            // Paint this tile!
            const piece = pieces[dragState.pieceIndex];
            const sticker = piece?.stickers.find((s) => s.tileId === dragState!.tileId);
            if (sticker) {
              const paintHex = propsRef.current.selectedPaintColor;
              sticker.paintedColorHex = paintHex;
              sticker.mesh.material = getStickerMaterial(
                paintHex,
                isSmartMode,
                currentFamily === 'mirror' && !propsRef.current.colorModeActive,
              );
              soundEngine.playPaintTap();
              propsRef.current.onTilePainted?.(getTileColorMap());
            }
          }
        }
        dragState = null;
        controls.enabled = true;
      };

      const onPointerCancel = (ev: PointerEvent) => {
        if (ev.pointerType === 'touch') {
          finishTouchPointer(ev, true);
          return;
        }
        if (ev.isTrusted) {
          try {
            if (renderer.domElement.hasPointerCapture(ev.pointerId)) {
              renderer.domElement.releasePointerCapture(ev.pointerId);
            }
          } catch {
            // ignore
          }
        }
        dragState = null;
        controls.enabled = true;
      };

      const onCanvasTouchMovePrevent = (ev: TouchEvent) => {
        if (ev.cancelable) ev.preventDefault();
      };
      const onCanvasGesturePrevent = (ev: Event) => {
        if (ev.cancelable) ev.preventDefault();
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown, { capture: true });
      renderer.domElement.addEventListener('touchmove', onCanvasTouchMovePrevent, { passive: false });
      renderer.domElement.addEventListener('gesturestart', onCanvasGesturePrevent, { passive: false });
      renderer.domElement.addEventListener('gesturechange', onCanvasGesturePrevent, { passive: false });
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerCancel);

      // Resize observer with portrait mobile FOV adaptation + core-centered framing + TrackballControls resize sync
      const resizeObserver = new ResizeObserver(() => {
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        const aspect = w / h;
        const portrait = aspect < 0.85;
        controls.target.set(0, 0, 0);
        if (portrait !== wasPortrait) {
          wasPortrait = portrait;
          const mult = portrait ? 1.42 : 1.0;
          camera.position.set(6.2 * mult, 4.8 * mult, 7.1 * mult);
          camera.up.set(0, 1, 0);
        }
        applyCameraFraming(w, h);
        renderer.setSize(w, h);
        controls.handleResize();
        controls.update();
        if (!isVrMode) {
          renderer.setViewport(0, 0, w, h);
          renderer.render(scene, camera);
        }
      });
      resizeObserver.observe(container);

      // WebXR session support for standalone VR headsets
      const checkXrSupport = async () => {
        try {
          if (typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr) {
            const ok = await navigator.xr.isSessionSupported('immersive-vr');
            propsRef.current.onWebXrStateChange?.(ok, Boolean(activeXrSession));
          }
        } catch {
          propsRef.current.onWebXrStateChange?.(false, false);
        }
      };
      checkXrSupport();

      const enterWebXrVr = async (): Promise<boolean> => {
        try {
          if (typeof navigator === 'undefined' || !('xr' in navigator) || !navigator.xr) return false;
          const supported = await navigator.xr.isSessionSupported('immersive-vr');
          if (!supported) return false;
          const session = await navigator.xr.requestSession('immersive-vr', {
            optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
          });
          activeXrSession = session;
          applyCameraFraming(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
          session.addEventListener('end', () => {
            activeXrSession = null;
            applyCameraFraming(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
            renderer.setAnimationLoop(null);
            propsRef.current.onWebXrStateChange?.(true, false);
            tick();
          });
          await renderer.xr.setSession(session);
          propsRef.current.onWebXrStateChange?.(true, true);
          cancelAnimationFrame(frameId);
          clearTimeout(frameId);
          renderer.setAnimationLoop(() => {
            stepSimulation(0.016);
            renderer.render(scene, camera);
          });
          return true;
        } catch {
          return false;
        }
      };

      const exitWebXrVr = async (): Promise<void> => {
        try {
          if (activeXrSession) {
            await activeXrSession.end();
          }
        } catch {
          // ignore
        }
      };

      sceneApiRef.current = {
        rebuildPuzzle,
        setOrbitScale,
        updateAppearance,
        enqueueMoves,
        applyScrambleFast,
        resetSolved,
        enterColorModeBlank,
        previewInspectionFaces,
        exitInspectionWithMoves,
        applyColorMap,
        applyExactStickerState,
        paintFaceByNormal,
        paintCellByFaceNormal,
        getFaceCellColors,
        getTileColorMap,
        updateFaceGuide,
        clearQueue,
        flushScrambleInstant,
        flushPendingForNewScramble,
        setCameraPreset,
        applyHandViewRotation,
        applyHandZoom,
        focusFaceNormal,
        enterWebXrVr,
        exitWebXrVr,
        setVrMode: (enabled: boolean) => {
          isVrMode = enabled;
          applyCameraFraming(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));
        },
        getPieceStatesSnapshot: () =>
          pieces.map((p) => ({
            solvedCenter: [p.solvedCenter.x, p.solvedCenter.y, p.solvedCenter.z],
            center: [p.center.x, p.center.y, p.center.z],
            quat: [
              p.group.quaternion.x,
              p.group.quaternion.y,
              p.group.quaternion.z,
              p.group.quaternion.w,
            ],

          })),
        getViewerFaceMapping: () =>
          resolveViewerFaceMapping(
            currentFamily,
            [camera.position.x, camera.position.y, camera.position.z],
            [camera.up.x, camera.up.y, camera.up.z],
            [controls.target.x, controls.target.y, controls.target.z]
          ),
        captureSnapshotDataUrl: () => {
          try {
            if (!isVrMode) {
              renderer.setViewport(
                0,
                0,
                renderer.domElement.clientWidth,
                renderer.domElement.clientHeight
              );
              renderer.render(scene, camera);
            }
            return renderer.domElement.toDataURL('image/jpeg', 0.82);
          } catch {
            return null;
          }
        },
      };

      rebuildPuzzle(propsRef.current.family, propsRef.current.size);
      updateAppearance(
        normalizePuzzleStyles(
          propsRef.current.puzzleStyle,
          propsRef.current.puzzleStyles,
          propsRef.current.smartCubeMode
        ),
        propsRef.current.smartCubeMode,
        propsRef.current.smartCubeStyle ?? 'all-fusion',
        normalizeOrbitCompanions(
          propsRef.current.orbitCompanion,
          propsRef.current.orbitCompanions
        ),
        propsRef.current.glassOccupant ?? 'alien',
        propsRef.current.theme,
        propsRef.current.colorModeActive,
        propsRef.current.background,
        propsRef.current.customBackground
      );
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Animation Loop with Software-WebGL afterDraw pacing
      let frameId = 0;
      let disposed = false;
      let lastTime = performance.now();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function stepSimulation(dt: number) {
        const now = performance.now();
        // Gentle floating sci-fi motion on title screen, or subtle hand-held tilt during scramble/auto-solve
        if (propsRef.current.isTitleMode) {
          puzzleRoot.rotation.y += dt * 0.32;
          puzzleRoot.position.set(0, Math.sin(now * 0.0014) * 0.14, 0);
        } else {
          handRig.getCubeReaction(_vecA, _quatA);
          const dampAlpha = 1 - Math.exp(-12 * dt);
          puzzleRoot.position.set(0, 0, 0);
          _quatB.copy(camera.quaternion).multiply(_quatA).multiply(_quatC.copy(camera.quaternion).invert());
          puzzleRoot.quaternion.slerp(_quatB, dampAlpha);
        }

        const elapsedSec = now * 0.001;
        orbitSystem.update(dt, elapsedSec);
        if (cosmicDust.visible) {
          cosmicDust.rotation.y += dt * 0.045;
        }
        if (universeBand.visible) {
          universeBand.rotation.y += dt * 0.018;
        }
        if (sciFiGalaxyGroup.visible) {
          galaxySpiralPoints.rotation.y += dt * 0.19;
          galaxyCoreMesh.rotation.y -= dt * 0.35;
          galaxyInnerRing.rotation.z -= dt * 0.32;
          galaxyOuterRing.rotation.z += dt * 0.16;
          galaxyAmbientPoints.rotation.y += dt * 0.05;
          if (skyDome.visible) {
            skyDome.rotation.y += dt * 0.014;
          }
        }
        if (collidingGalaxiesGroup.visible) {
          collidingGalaxiesGroup.rotation.y += dt * 0.055;
          collidingGalaxiesGroup.rotation.z += dt * 0.025;
          cgStreamsPoints.rotation.y -= dt * 0.045;
          for (const gNode of collidingGalaxyNodes) {
            gNode.points.rotation.y += dt * gNode.spinSpeed;
            const collisionPulse = 0.5 + 0.5 * Math.sin(elapsedSec * 0.55 + gNode.phase);
            gNode.pivot.position
              .copy(gNode.centerBase)
              .addScaledVector(gNode.partnerOffset, collisionPulse * 0.72);
            const coreScale = gNode.baseCoreScale * (0.9 + 0.25 * collisionPulse);
            gNode.coreSprite.scale.set(coreScale, coreScale, 1);
          }
          galaxyAmbientPoints.rotation.y += dt * 0.05;
        }
        if (galaxyClusterGroup.visible) {
          galaxyClusterGroup.rotation.y += dt * 0.065;
          galaxyAmbientPoints.rotation.y += dt * 0.035;
        }
        if (blackHoleSingularityGroup.visible) {
          blackHoleDiskPoints.rotation.y += dt * 0.36;
          bhLensMesh.rotation.z += dt * 0.18;
          galaxyAmbientPoints.rotation.y += dt * 0.05;
        }
        if (abnormalRingGalaxyGroup.visible) {
          abnormalRingPoints.rotation.y += dt * 0.22;
          argRingMesh.rotation.z -= dt * 0.18;
          galaxyAmbientPoints.rotation.y += dt * 0.045;
        }
        if (sciFiWormholeGroup.visible) {
          wormholePoints.rotation.z -= dt * 0.42;
          for (let wi = 0; wi < whRingMeshes.length; wi++) {
            whRingMeshes[wi].rotation.z += dt * (0.18 + wi * 0.04);
          }
          galaxyAmbientPoints.rotation.y += dt * 0.04;
        }

        const isScrambledVisual =
          hasBeenScrambledOrMoved || Boolean(propsRef.current.isPuzzleScrambled);
        glassInterior.update(dt, elapsedSec, isScrambledVisual);
        if (
          !currentPuzzleStyles.includes('crystal-glass') &&
          glassInterior.getDebugState().escaped &&
          glassInterior.getDebugState().fadeOpacity <= 0.005
        ) {
          glassInterior.setVisible(false);
        }

        if (crystalShattering) {
          crystalShatterElapsed += dt;
          const burst = Math.min(1, crystalShatterElapsed / 0.9);
          const easeOut = 1 - Math.pow(1 - burst, 3);
          for (let i = 0; i < pieces.length; i++) {
            const p = pieces[i];
            const dir = _vecB.copy(p.center);
            const len = dir.length();
            if (len > 0.001) {
              dir.divideScalar(len);
              p.group.position.copy(p.center).addScaledVector(dir, easeOut * 0.95);
            }
            const shrink = Math.max(0.02, 1 - easeOut * 0.98);
            p.group.scale.setScalar(shrink);
          }
        }

        // Low-to-medium frequency light pulse when Soft Glow style is active (combinable with other styles)
        if (currentPuzzleStyles.includes('soft-glow') && glowStickerMats.length > 0) {
          const pulse = 0.16 + 0.24 * (0.5 + 0.5 * Math.sin(elapsedSec * Math.PI * 2 * 0.55));
          for (let i = 0; i < glowStickerMats.length; i++) {
            glowStickerMats[i].emissiveIntensity = pulse;
          }
          coreMat.emissiveIntensity = 0.35 + pulse * 1.4;
        }

        // Smooth camera preset / guided face focus damping + touch orbit inertia
        if (touchOrbitVel.active) {
          applyTouchOrbitDelta(touchOrbitVel.vx, touchOrbitVel.vy, 1.0);
          const decay = Math.exp(-8.5 * dt);
          touchOrbitVel.vx *= decay;
          touchOrbitVel.vy *= decay;
          if (Math.hypot(touchOrbitVel.vx, touchOrbitVel.vy) < 0.12) {
            touchOrbitVel.active = false;
            touchOrbitVel.vx = 0;
            touchOrbitVel.vy = 0;
          }
        }

        if (camTargetPos) {
          const alpha = 1 - Math.exp(-7 * dt);
          camera.position.lerp(camTargetPos, alpha);
          camera.up.lerp(camTargetUp ?? _upTarget, alpha).normalize();
          camera.lookAt(controls.target);
          if (camera.position.distanceTo(camTargetPos) < 0.03) {
            camera.up.copy(camTargetUp ?? _upTarget);
            camTargetPos = null;
            camTargetUp = null;
          }
        }

        // Advance active slice turn and synchronize human hand kinematics
        if (activeTurn) {
          activeTurn.progress += dt / activeTurn.duration;
          const t = Math.min(1, activeTurn.progress);
          const eased = 1 - Math.pow(1 - t, 3);
          slicePivot.quaternion.setFromAxisAngle(
            activeTurn.axisVec,
            activeTurn.move.angle * eased
          );
          if (activeTurn.showHands) {
            handRig.updateTurnProgress(eased);
          }
          if (t >= 1) {
            finalizeActiveTurn();
          }
        }

        controls.update();
        const anchorStep = stepHandAnchorFrame(
          handAnchorState,
          [
            camera.quaternion.x,
            camera.quaternion.y,
            camera.quaternion.z,
            camera.quaternion.w,
          ],
          handRig.getFadeState()
        );
        handAnchorState = anchorStep.nextState;
        handAnchor.quaternion.set(...anchorStep.effectiveQuat);
        handRig.update(dt);

        const cpx = Math.round(camera.position.x * 100);
        const cpy = Math.round(camera.position.y * 100);
        const cpz = Math.round(camera.position.z * 100);
        const cux = Math.round(camera.up.x * 100);
        const cuy = Math.round(camera.up.y * 100);
        const cuz = Math.round(camera.up.z * 100);

        if (
          cpx !== lastCamPx ||
          cpy !== lastCamPy ||
          cpz !== lastCamPz ||
          cux !== lastCamUx ||
          cuy !== lastCamUy ||
          cuz !== lastCamUz
        ) {
          lastCamPx = cpx;
          lastCamPy = cpy;
          lastCamPz = cpz;
          lastCamUx = cux;
          lastCamUy = cuy;
          lastCamUz = cuz;
          cachedCamPosStr = `${(cpx / 100).toFixed(2)},${(cpy / 100).toFixed(2)},${(cpz / 100).toFixed(2)}`;
          cachedCamUpStr = `${(cux / 100).toFixed(2)},${(cuy / 100).toFixed(2)},${(cuz / 100).toFixed(2)}`;
          const camInputSig = `${currentFamily}|${cachedCamPosStr}|${cachedCamUpStr}`;
          if (camInputSig !== lastViewerCamSig) {
            lastViewerCamSig = camInputSig;
            lastViewerMapCached = resolveViewerFaceMapping(
              currentFamily,
              [camera.position.x, camera.position.y, camera.position.z],
              [camera.up.x, camera.up.y, camera.up.z],
              [controls.target.x, controls.target.y, controls.target.z]
            );
            const viewerSig = `${currentFamily}:${lastViewerMapCached.F}:${lastViewerMapCached.U}:${lastViewerMapCached.R}`;
            if (viewerSig !== lastViewerSig) {
              lastViewerSig = viewerSig;
              propsRef.current.onViewerOrientationChange?.(lastViewerMapCached);
            }
          }
        }

        if (container) {
          const gState = glassInterior.getDebugState();
          const styleStr = isSmartMode ? 'smart-tech' : currentPuzzleStyle;
          const stylesStr = currentPuzzleStyles.join(',');
          const orbitsStr = currentOrbitCompanions.join(',') || 'none';
          const inspStr = String(Boolean(propsRef.current.inspectionMode));
          const bgRotQ = sciFiGalaxyGroup.visible
            ? Math.round(galaxySpiralPoints.rotation.y * 10) / 10
            : collidingGalaxiesGroup.visible
            ? Math.round(collidingGalaxiesGroup.rotation.z * 10) / 10
            : galaxyClusterGroup.visible
            ? Math.round(galaxyClusterGroup.rotation.y * 10) / 10
            : blackHoleSingularityGroup.visible
            ? Math.round(blackHoleDiskPoints.rotation.y * 10) / 10
            : abnormalRingGalaxyGroup.visible
            ? Math.round(abnormalRingPoints.rotation.y * 10) / 10
            : sciFiWormholeGroup.visible
            ? Math.round(wormholePoints.rotation.z * 10) / 10
            : 0;
          const handAnchorQuatStr = handAnchorState.hasLock
            ? handAnchorState.lockedQuat.map((v) => v.toFixed(3)).join(',')
            : 'unlocked';
          const occupantVisible = !gState.escaped || gState.fadeOpacity > 0.01;
          const datasetSig = `${cachedCamPosStr}|${cachedCamUpStr}|${lastViewerMapCached.frontWorldCode}|${styleStr}|${stylesStr}|${gState.occupant}|${gState.alienPhase}|${gState.escaped}|${crystalShattering}|${gState.fadeOpacity}|${occupantVisible}|${orbitsStr}|${inspStr}|${currentSkyPreset}|${bgRotQ}|${handAnchorQuatStr}`;
          if (datasetSig !== lastDatasetSig) {
            lastDatasetSig = datasetSig;
            container.dataset.camPos = cachedCamPosStr;
            container.dataset.camUp = cachedCamUpStr;
            container.dataset.frontFace = lastViewerMapCached.frontWorldCode;
            container.dataset.puzzleStyle = styleStr;
            container.dataset.puzzleStyles = stylesStr;
            container.dataset.glassOccupant = gState.occupant;
            container.dataset.glassAlienPhase = gState.alienPhase;
            container.dataset.glassEscaped = String(gState.escaped);
            container.dataset.glassBrokenOut = String(gState.glassBrokenOut || crystalShattering);
            container.dataset.glassFadeOpacity = String(gState.fadeOpacity);
            container.dataset.glassOccupantVisible = String(occupantVisible);
            container.dataset.activeOrbits = orbitsStr;
            container.dataset.inspectionMode = inspStr;
            container.dataset.backgroundPreset = currentSkyPreset;
            container.dataset.bgRotation = String(bgRotQ);
            container.dataset.handAnchorLocked = String(handAnchorState.hasLock);
            container.dataset.handAnchorQuat = handAnchorQuatStr;
          }
        }
      }

      function tick() {
        if (disposed || activeXrSession) return;
        const now = performance.now();
        const rawDt = (now - lastTime) / 1000;
        lastTime = now;

        if (typeof document !== 'undefined' && document.hidden) {
          frameId = requestAnimationFrame(tick);
          return;
        }

        const dt = Math.min(Math.max(rawDt, 0.001), isSoftwareGl ? 0.12 : 0.05);

        stepSimulation(dt);

        if (isVrMode) {
          const w = renderer.domElement.clientWidth;
          const h = renderer.domElement.clientHeight;
          renderer.setScissorTest(true);
          stereoCamera.update(camera);

          renderer.setScissor(0, 0, w / 2, h);
          renderer.setViewport(0, 0, w / 2, h);
          renderer.render(scene, stereoCamera.cameraL);

          renderer.setScissor(w / 2, 0, w / 2, h);
          renderer.setViewport(w / 2, 0, w / 2, h);
          renderer.render(scene, stereoCamera.cameraR);
          renderer.setScissorTest(false);
        } else {
          renderer.setViewport(0, 0, renderer.domElement.clientWidth, renderer.domElement.clientHeight);
          renderer.render(scene, camera);
        }

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      }

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        if (activeXrSession) {
          activeXrSession.end().catch(() => {});
        }
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown, { capture: true });
        renderer.domElement.removeEventListener('touchmove', onCanvasTouchMovePrevent);
        renderer.domElement.removeEventListener('gesturestart', onCanvasGesturePrevent);
        renderer.domElement.removeEventListener('gesturechange', onCanvasGesturePrevent);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
        controls.dispose();
        clearFaceGuideChildren();
        carbonBump.dispose();
        standardTileTex.dispose();
        softGlowTileTex.dispose();
        crystalGlassTileTex.dispose();
        skyTex.dispose();
        smartCircuitTex.dispose();
        circuitBoardTex.dispose();
        envTexture.dispose();
        orbitSystem.dispose();
        glassInterior.dispose();
        starGeo.dispose();
        starMat.dispose();
        cosmicDustGeo.dispose();
        cosmicDustMat.dispose();
        universeBandGeo.dispose();
        universeBandMat.dispose();
        galaxyStarTex.dispose();
        galaxyGeo.dispose();
        galaxyPointsMat.dispose();
        galaxyCoreGeo.dispose();
        galaxyCoreMat.dispose();
        galaxyInnerCoreSpriteMat.dispose();
        galaxyCoreSpriteMat.dispose();
        galaxyInnerRingGeo.dispose();
        galaxyInnerRingMat.dispose();
        galaxyOuterRingGeo.dispose();
        galaxyOuterRingMat.dispose();
        galaxyAmbientGeo.dispose();
        galaxyAmbientMat.dispose();
        for (const d of extraCosmicDisposables) d.dispose();
        stickerMatCache.forEach((m) => m.dispose());
        wireEdgeMat.dispose();
        bodyMat.dispose();
        coreMat.dispose();
        skyMat.dispose();
        renderer.dispose();
        if (container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    // Sync family/size changes without tearing down WebGL context
    useEffect(() => {
      sceneApiRef.current?.rebuildPuzzle(props.family, props.size);
    }, [props.family, props.size]);

    useEffect(() => {
      sceneApiRef.current?.setOrbitScale(props.orbitScale ?? 100, props.orbitRadii);
    }, [props.orbitScale, props.orbitRadii]);

    // Sync Style, Smart Cube, Multi-Orbit Companions, Glass Occupant, Theme, Color Mode, Background, and VR changes
    useEffect(() => {
      const normalizedStyles = normalizePuzzleStyles(
        props.puzzleStyle,
        props.puzzleStyles,
        props.smartCubeMode
      );
      const effectiveStyle: PuzzleStyle =
        normalizedStyles[0] ?? (props.smartCubeMode ? 'smart-tech' : 'classic');
      const normalizedOrbits = normalizeOrbitCompanions(props.orbitCompanion, props.orbitCompanions);
      const occupant = props.glassOccupant ?? 'alien';
      sceneApiRef.current?.updateAppearance(
        normalizedStyles,
        props.smartCubeMode,
        props.smartCubeStyle ?? 'all-fusion',
        normalizedOrbits,
        occupant,
        props.theme,
        props.colorModeActive,
        props.background,
        props.customBackground
      );
      sceneApiRef.current?.setVrMode(props.vrMode);
      sceneApiRef.current?.updateFaceGuide(
        props.colorModeActive,
        props.guidedFaceNormal,
        props.theme
      );
      if (mountRef.current) {
        mountRef.current.dataset.puzzleStyle = effectiveStyle;
        mountRef.current.dataset.puzzleStyles = normalizedStyles.join(',');
        mountRef.current.dataset.activeOrbits = normalizedOrbits.join(',') || 'none';
        mountRef.current.dataset.glassOccupant = occupant;
        mountRef.current.dataset.inspectionMode = String(Boolean(props.inspectionMode));
      }
    }, [
      props.puzzleStyle,
      props.puzzleStyles,
      props.smartCubeMode,
      props.smartCubeStyle,
      props.orbitCompanion,
      props.orbitCompanions,
      props.glassOccupant,
      props.theme,
      props.colorModeActive,
      props.guidedFaceNormal,
      props.background,
      props.customBackground,
      props.vrMode,
      props.inspectionMode,
    ]);

    const customBg = props.customBackground;
    let backdropStyle: React.CSSProperties | undefined;
    if (customBg?.mode === 'solid') {
      backdropStyle = { backgroundColor: customBg.solidColor || '#060913' };
    } else if (customBg?.mode === 'gradient') {
      backdropStyle = {
        backgroundImage: `linear-gradient(${customBg.gradientAngle ?? 135}deg, ${customBg.gradientFrom || '#081229'}, ${customBg.gradientTo || '#160d2e'})`,
      };
    } else if (customBg?.mode === 'photo' && customBg.photoDataUrl) {
      backdropStyle = {
        backgroundImage: `linear-gradient(rgba(5, 9, 20, 0.32), rgba(5, 9, 20, 0.42)), url(${customBg.photoDataUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    const hasVideoBg = customBg?.mode === 'video' && Boolean(customBg.videoUrl);

    return (
      <div className="fixed inset-0 w-full h-full overflow-hidden">
        {backdropStyle && (
          <div
            data-testid="kubik-custom-backdrop"
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={backdropStyle}
          />
        )}
        {hasVideoBg && (
          <div
            data-testid="kubik-custom-video-backdrop"
            className="absolute inset-0 w-full h-full pointer-events-none overflow-hidden"
          >
            <video
              key={customBg!.videoUrl!}
              src={customBg!.videoUrl!}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-slate-950/35" />
          </div>
        )}
        <div
          ref={mountRef}
          data-testid="kubik-3d-viewport"
          className="relative w-full h-full overflow-hidden touch-none"
          aria-label="Interactive 3D Twisty Puzzle Viewport"
        />
      </div>
    );
  }
);
