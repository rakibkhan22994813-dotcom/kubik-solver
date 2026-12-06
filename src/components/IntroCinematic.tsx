import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { UserProfile } from '../types/kubik';
import { getReligiousGreeting } from '../logic/greetings';
import { computeIntroTimelineState } from '../logic/introTimeline';
import { soundEngine } from '../three/soundEngine';

interface IntroCinematicProps {
  profile: UserProfile;
  showWelcomeIntro?: boolean;
  onFinish: () => void;
}

const INTRO_DURATION_MS = 5000;

function detectSoftwareGl(canvas: HTMLCanvasElement): boolean {
  try {
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    if (!gl) return true;
    const dbg = (gl as WebGLRenderingContext).getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const gpu = String(
      (gl as WebGLRenderingContext).getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? ''
    );
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createStickerCanvasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    // Subtle bevel highlight frame + micro corner ticks for realistic optical sticker tiles
    const grad = ctx.createLinearGradient(0, 0, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0.22)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, 118, 118);

    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 124, 124);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCalibratedFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);
    const cx = 256;
    const cy = 256;

    const radial = ctx.createRadialGradient(cx, cy, 24, cx, cy, 250);
    radial.addColorStop(0, 'rgba(34, 211, 238, 0.24)');
    radial.addColorStop(0.42, 'rgba(14, 165, 233, 0.11)');
    radial.addColorStop(0.82, 'rgba(3, 105, 161, 0.04)');
    radial.addColorStop(1, 'rgba(2, 5, 15, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 512, 512);

    const radii = [66, 118, 168, 218, 244];
    radii.forEach((r, idx) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle =
        idx % 2 === 0 ? 'rgba(34, 211, 238, 0.42)' : 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = idx === 2 ? 2 : 1.25;
      ctx.setLineDash(idx === 1 ? [8, 10] : []);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // 24 radial telemetry ticks
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const inner = i % 6 === 0 ? 74 : 156;
      const outer = 242;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      ctx.strokeStyle =
        i % 6 === 0 ? 'rgba(103, 232, 249, 0.34)' : 'rgba(34, 211, 238, 0.12)';
      ctx.lineWidth = i % 6 === 0 ? 1.5 : 1;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const IntroCinematic: React.FC<IntroCinematicProps> = ({
  profile,
  showWelcomeIntro = true,
  onFinish,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onFinishRef = useRef(onFinish);
  const finishedRef = useRef(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const finishOnce = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinishRef.current();
  }, []);

  const initialShowWelcomeRef = useRef(showWelcomeIntro);
  const effectiveShowWelcome = initialShowWelcomeRef.current;
  const totalDurationMs = effectiveShowWelcome ? INTRO_DURATION_MS : 2000;
  const [phase, setPhase] = useState<'boot' | 'greet' | 'warp'>(
    effectiveShowWelcome ? 'boot' : 'greet'
  );
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const remainingTextRef = useRef<HTMLSpanElement | null>(null);
  const greeting = getReligiousGreeting(profile.religion, profile.language, profile.name);

  useEffect(() => {
    finishedRef.current = false;
    soundEngine.playGreetingChime();

    let tGreet: number | null = null;
    let tWarp: number | null = null;
    let tFinish = 0;

    const startIntroTimers = () => {
      tGreet = effectiveShowWelcome
        ? window.setTimeout(() => setPhase('greet'), 420)
        : null;
      tWarp = effectiveShowWelcome
        ? window.setTimeout(() => setPhase('warp'), 4350)
        : null;
      tFinish = window.setTimeout(finishOnce, totalDurationMs);
    };

    const onKeyDown = () => {
      finishOnce();
    };
    window.addEventListener('keydown', onKeyDown, { once: true });

    const canvas = canvasRef.current;
    if (!canvas) {
      startIntroTimers();
      return () => {
        if (tGreet !== null) clearTimeout(tGreet);
        if (tWarp !== null) clearTimeout(tWarp);
        clearTimeout(tFinish);
        window.removeEventListener('keydown', onKeyDown);
      };
    }

    const isSoftwareGl = detectSoftwareGl(canvas);
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
        preserveDrawingBuffer: isSoftwareGl,
      });
    } catch {
      setWebglUnavailable(true);
      startIntroTimers();
      return () => {
        if (tGreet !== null) clearTimeout(tGreet);
        if (tWarp !== null) clearTimeout(tWarp);
        clearTimeout(tFinish);
        window.removeEventListener('keydown', onKeyDown);
      };
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#02050f');
    scene.fog = new THREE.FogExp2(0x02050f, 0.044);

    const camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      80
    );

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Lighting rig (identical across software and hardware WebGL for predictable visuals)
    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x090d1a, 0.6);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.2);
    keyLight.position.set(6.5, 8.5, 7);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 1.75);
    rimLight.position.set(-6.5, -1.5, -5.5);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight(0x22d3ee, 3.6, 12, 1.8);
    coreLight.position.set(0, 0, 0);
    scene.add(coreLight);

    const accentLight = new THREE.PointLight(0x10b981, 1.6, 11, 1.6);
    accentLight.position.set(2.8, -3.2, 3.2);
    scene.add(accentLight);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    const stickerTex = createStickerCanvasTexture();
    const floorTex = createCalibratedFloorTexture();
    disposableTextures.push(stickerTex, floorTex);

    // Master assembly group
    const chamberGroup = new THREE.Group();
    scene.add(chamberGroup);

    // Quantum energy core inside cube center
    const innerCoreGeo = new THREE.IcosahedronGeometry(0.42, 2);
    const innerCoreMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.0,
      roughness: 0.15,
      metalness: 0.25,
    });
    const innerCore = new THREE.Mesh(innerCoreGeo, innerCoreMat);
    chamberGroup.add(innerCore);
    disposableGeos.push(innerCoreGeo);
    disposableMats.push(innerCoreMat);

    const outerCrystalGeo = new THREE.OctahedronGeometry(0.68, 1);
    const outerCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xa5f3fc,
      emissive: 0x0891b2,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const outerCrystal = new THREE.Mesh(outerCrystalGeo, outerCrystalMat);
    chamberGroup.add(outerCrystal);
    disposableGeos.push(outerCrystalGeo);
    disposableMats.push(outerCrystalMat);

    // 3 Concentric Precision Titanium Containment Gyro Rings
    const gyroRingMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.92,
      roughness: 0.2,
      emissive: 0x082f49,
      emissiveIntensity: 0.35,
    });
    const cyanNodeMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.8,
      roughness: 0.1,
      metalness: 0.2,
    });
    const nodeGeo = new THREE.SphereGeometry(0.048, 10, 10);
    disposableMats.push(gyroRingMat, cyanNodeMat);
    disposableGeos.push(nodeGeo);

    const gyroConfigs = [
      { radius: 2.85, tube: 0.032, tiltX: 0.55, tiltZ: 0.24 },
      { radius: 3.35, tube: 0.026, tiltX: -0.68, tiltZ: 0.48 },
      { radius: 3.85, tube: 0.022, tiltX: 0.28, tiltZ: -0.78 },
    ];
    const gyroRings: THREE.Group[] = gyroConfigs.map((cfg) => {
      const g = new THREE.Group();
      const ringGeo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 14, 72);
      const ringMesh = new THREE.Mesh(ringGeo, gyroRingMat);
      g.add(ringMesh);
      disposableGeos.push(ringGeo);

      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2;
        const marker = new THREE.Mesh(nodeGeo, cyanNodeMat);
        marker.position.set(Math.cos(angle) * cfg.radius, Math.sin(angle) * cfg.radius, 0);
        g.add(marker);
      }

      g.rotation.set(cfg.tiltX, 0, cfg.tiltZ);
      chamberGroup.add(g);
      return g;
    });

    // Holographic calibrated floor disk
    const floorGeo = new THREE.CircleGeometry(5.6, 56);
    const floorMat = new THREE.MeshBasicMaterial({
      map: floorTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -2.35;
    scene.add(floorMesh);
    disposableGeos.push(floorGeo);
    disposableMats.push(floorMat);

    // 26 Composite Precision Cubies (Beveled Titanium Chassis + Optical Sticker Tiles)
    const cubieBodyGeo = new RoundedBoxGeometry(0.84, 0.84, 0.84, 2, 0.07);
    const cubieBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b1222,
      metalness: 0.84,
      roughness: 0.24,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    });
    const stickerGeo = new THREE.PlaneGeometry(0.68, 0.68);
    disposableGeos.push(cubieBodyGeo, stickerGeo);
    disposableMats.push(cubieBodyMat);

    const stickerHex = {
      px: 0xef4444, // Red (+X Right)
      nx: 0xf97316, // Orange (-X Left)
      py: 0xf8fafc, // White (+Y Up)
      ny: 0xfacc15, // Yellow (-Y Down)
      pz: 0x10b981, // Emerald Green (+Z Front)
      nz: 0x2563eb, // Cobalt Blue (-Z Back)
    } as const;

    const stickerMaterials = Object.fromEntries(
      Object.entries(stickerHex).map(([k, hex]) => {
        const mat = new THREE.MeshPhysicalMaterial({
          color: hex,
          map: stickerTex,
          roughness: 0.15,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        });
        disposableMats.push(mat);
        return [k, mat];
      })
    ) as Record<keyof typeof stickerHex, THREE.MeshPhysicalMaterial>;

    interface CubieAnimEntry {
      group: THREE.Group;
      gx: number;
      gy: number;
      gz: number;
      targetPos: THREE.Vector3;
      explodePos: THREE.Vector3;
      explodeRot: THREE.Euler;
    }

    const cubeAssemblyGroup = new THREE.Group();
    chamberGroup.add(cubeAssemblyGroup);

    const rightSlicePivot = new THREE.Group();
    const upSlicePivot = new THREE.Group();
    cubeAssemblyGroup.add(rightSlicePivot);
    cubeAssemblyGroup.add(upSlicePivot);

    const cubies: CubieAnimEntry[] = [];
    const spacing = 0.92;
    let cubieSeed = 0;

    for (let gx = -1; gx <= 1; gx++) {
      for (let gy = -1; gy <= 1; gy++) {
        for (let gz = -1; gz <= 1; gz++) {
          if (gx === 0 && gy === 0 && gz === 0) continue;
          cubieSeed += 1;
          const cubie = new THREE.Group();
          const bodyMesh = new THREE.Mesh(cubieBodyGeo, cubieBodyMat);
          cubie.add(bodyMesh);

          const offset = 0.422;
          const addSticker = (
            side: keyof typeof stickerHex,
            pos: [number, number, number],
            rot: [number, number, number]
          ) => {
            const tile = new THREE.Mesh(stickerGeo, stickerMaterials[side]);
            tile.position.set(pos[0], pos[1], pos[2]);
            tile.rotation.set(rot[0], rot[1], rot[2]);
            cubie.add(tile);
          };

          if (gx === 1) addSticker('px', [offset, 0, 0], [0, Math.PI / 2, 0]);
          if (gx === -1) addSticker('nx', [-offset, 0, 0], [0, -Math.PI / 2, 0]);
          if (gy === 1) addSticker('py', [0, offset, 0], [-Math.PI / 2, 0, 0]);
          if (gy === -1) addSticker('ny', [0, -offset, 0], [Math.PI / 2, 0, 0]);
          if (gz === 1) addSticker('pz', [0, 0, offset], [0, 0, 0]);
          if (gz === -1) addSticker('nz', [0, 0, -offset], [0, Math.PI, 0]);

          const targetPos = new THREE.Vector3(gx * spacing, gy * spacing, gz * spacing);
          const dir = targetPos.clone().normalize();
          const swirlAngle = cubieSeed * 0.48;
          const explodePos = dir
            .clone()
            .multiplyScalar(2.35 + (cubieSeed % 5) * 0.36)
            .add(
              new THREE.Vector3(
                Math.cos(swirlAngle) * 0.85,
                0.45 + Math.sin(swirlAngle * 1.3) * 0.55,
                Math.sin(swirlAngle) * 0.85
              )
            );
          const explodeRot = new THREE.Euler(
            ((cubieSeed * 37) % 100) * 0.03,
            ((cubieSeed * 53) % 100) * 0.03,
            ((cubieSeed * 19) % 100) * 0.02
          );

          cubeAssemblyGroup.add(cubie);
          cubies.push({
            group: cubie,
            gx,
            gy,
            gz,
            targetPos,
            explodePos,
            explodeRot,
          });
        }
      }
    }

    // Instanced holographic micro-particle field
    const particleCount = 140;
    const particleGeo = new THREE.OctahedronGeometry(0.038, 0);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });
    const particlesMesh = new THREE.InstancedMesh(particleGeo, particleMat, particleCount);
    scene.add(particlesMesh);
    disposableGeos.push(particleGeo);
    disposableMats.push(particleMat);

    const particleMeta = Array.from({ length: particleCount }, (_, i) => {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const radius = 3.2 + ((i * 19) % 60) * 0.14;
      const baseY = (((i * 29) % 100) / 100 - 0.5) * 7.5;
      const speed = 0.18 + ((i * 11) % 10) * 0.035;
      const scale = 0.65 + ((i * 7) % 8) * 0.15;
      return { angle, radius, baseY, speed, scale };
    });

    const tempObj = new THREE.Object3D();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      if (!renderer) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 12);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 12);
    }

    const onResize = () => {
      if (!renderer || disposed) return;
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      disposed = true;
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    const renderSceneAtProgress = (p: number, sec: number) => {
      const timeline = computeIntroTimelineState(p, effectiveShowWelcome);

      // Update cubies explosion -> assembled + mechanical pivot assignment
      const remExp = 1 - timeline.assemblyProgress;
      const rightDone = timeline.rightSliceAngle >= Math.PI / 2 - 0.002;
      const upActive = timeline.upSliceAngle < -0.001;

      rightSlicePivot.rotation.set(0, 0, 0);
      upSlicePivot.rotation.set(0, 0, 0);

      for (const item of cubies) {
        item.group.position.lerpVectors(item.explodePos, item.targetPos, timeline.assemblyProgress);
        item.group.rotation.set(
          item.explodeRot.x * remExp,
          item.explodeRot.y * remExp,
          item.explodeRot.z * remExp
        );

        // Once R turn finishes before U' starts, commit the physical 90° R placement
        if (upActive && rightDone && item.gx === 1) {
          item.group.position.set(
            item.targetPos.x,
            item.targetPos.z,
            -item.targetPos.y
          );
          item.group.rotation.set(-Math.PI / 2, 0, 0);
        }

        // Assign cubies to active mechanical turn pivot based on live layer coordinates
        if (timeline.assemblyProgress > 0.98) {
          if (!upActive && item.gx === 1) {
            if (item.group.parent !== rightSlicePivot) rightSlicePivot.add(item.group);
          } else if (upActive && item.group.position.y > 0.45) {
            if (item.group.parent !== upSlicePivot) upSlicePivot.add(item.group);
          } else if (item.group.parent !== cubeAssemblyGroup) {
            cubeAssemblyGroup.add(item.group);
          }
        } else if (item.group.parent !== cubeAssemblyGroup) {
          cubeAssemblyGroup.add(item.group);
        }
      }

      if (!upActive) {
        rightSlicePivot.rotation.x = -timeline.rightSliceAngle;
      } else {
        upSlicePivot.rotation.y = timeline.upSliceAngle;
      }

      // Core & Gyro Rings motion
      innerCore.rotation.set(sec * 0.9, sec * 1.2, 0);
      outerCrystal.rotation.set(-sec * 0.55, sec * 0.8, sec * 0.3);
      innerCoreMat.emissiveIntensity = timeline.coreIntensity;
      coreLight.intensity = 2.4 + timeline.coreIntensity * 0.9;

      gyroRings[0].rotation.z += 0.012;
      gyroRings[1].rotation.y += 0.015;
      gyroRings[2].rotation.x -= 0.01;

      // Floating holographic field
      for (let i = 0; i < particleMeta.length; i++) {
        const pm = particleMeta[i];
        const a = pm.angle + sec * pm.speed * 0.35;
        const y = ((pm.baseY + sec * pm.speed + 3.75) % 7.5) - 3.75;
        tempObj.position.set(Math.cos(a) * pm.radius, y, Math.sin(a) * pm.radius);
        tempObj.rotation.set(sec + i, sec * 0.8, 0);
        tempObj.scale.setScalar(pm.scale);
        tempObj.updateMatrix();
        particlesMesh.setMatrixAt(i, tempObj.matrix);
      }
      particlesMesh.instanceMatrix.needsUpdate = true;

      // Smooth orbital camera sweep & dolly (aim slightly below center so cube sits clearly above greeting card)
      const horizR = Math.cos(timeline.cameraElevation) * timeline.cameraDistance;
      camera.position.set(
        Math.sin(timeline.cameraAzimuth) * horizR,
        Math.sin(timeline.cameraElevation) * timeline.cameraDistance + 0.25,
        Math.cos(timeline.cameraAzimuth) * horizR
      );
      camera.lookAt(0, -0.58, 0);

      renderer?.render(scene, camera);
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const start = performance.now();
    startIntroTimers();

    if (prefersReducedMotion) {
      renderSceneAtProgress(0.62, 1.5);
    }

    const tick = () => {
      if (disposed || !renderer) return;
      const now = performance.now();
      const elapsedMs = Math.min(totalDurationMs, now - start);
      const p = Math.max(0, Math.min(1, elapsedMs / totalDurationMs));
      const sec = elapsedMs / 1000;

      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${Math.round(p * 100)}%`;
      }
      if (remainingTextRef.current) {
        const rem = Math.max(0, (totalDurationMs - elapsedMs) / 1000).toFixed(1);
        if (remainingTextRef.current.textContent !== `${rem}s`) {
          remainingTextRef.current.textContent = `${rem}s`;
        }
      }

      if (!prefersReducedMotion) {
        renderSceneAtProgress(p, sec);
      }

      if (elapsedMs >= totalDurationMs) return;

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (tGreet !== null) clearTimeout(tGreet);
      if (tWarp !== null) clearTimeout(tWarp);
      clearTimeout(tFinish);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('webglcontextlost', onContextLost);

      for (const geo of disposableGeos) geo.dispose();
      for (const mat of disposableMats) mat.dispose();
      for (const tex of disposableTextures) tex.dispose();
      envTarget.dispose();
      renderer?.dispose();
    };
  }, [effectiveShowWelcome, finishOnce, totalDurationMs]);

  return (
    <div
      data-testid="intro-cinematic"
      onPointerDown={finishOnce}
      onClick={finishOnce}
      role="presentation"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#02050f] select-none cursor-pointer p-5 sm:p-10"
    >
      {webglUnavailable ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(34,211,238,0.22) 0%, rgba(14,116,144,0.08) 38%, #02050f 75%)',
          }}
        />
      ) : (
        <canvas
          ref={canvasRef}
          data-testid="intro-3d-canvas"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      )}

      {/* Top Subtle Telemetry Strip */}
      <div className="relative z-10 w-full max-w-4xl flex items-center justify-between text-[11px] font-mono-tabular tracking-[0.2em] text-cyan-200/85 uppercase pointer-events-none">
        <span className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rotate-45 border border-cyan-300 bg-cyan-400/35" aria-hidden="true" />
          <span className="font-display font-bold tracking-[0.26em] text-slate-100">KUBIK</span>
        </span>
        <span className="text-slate-300/85">
          {profile.country} · {profile.language}
        </span>
      </div>

      {/* Center Holographic Greeting Lockup (placed low-center so upper 3D cube remains focal hero) */}
      <div
        className={`relative z-10 max-w-xl w-full mt-auto mb-5 text-center px-5 py-6 sm:px-9 sm:py-7 rounded-2xl border border-cyan-400/45 bg-[#040916]/90 shadow-[0_20px_60px_rgba(2,6,23,0.9)] kubik-sci-corners transition-all duration-500 pointer-events-none ${
          phase === 'boot'
            ? 'opacity-0 translate-y-4 scale-95'
            : phase === 'warp'
            ? 'opacity-0 scale-105'
            : 'opacity-100 translate-y-0 scale-100'
        }`}
      >
        <p className="text-[10px] font-mono-tabular tracking-[0.24em] text-cyan-300/90 uppercase mb-2.5">
          {profile.religion}
        </p>

        <h2
          data-testid="religious-greeting"
          className="text-2xl sm:text-4xl font-extrabold font-display tracking-wide text-slate-50 mb-2.5 drop-shadow-[0_0_24px_rgba(34,211,238,0.35)]"
        >
          {greeting.fullGreeting}
        </h2>

        <p
          data-testid="welcome-intro-line"
          className="text-sm sm:text-base font-medium text-cyan-100/90 tracking-wide"
        >
          {showWelcomeIntro ? greeting.welcomeLine : 'Arena Synchronized'}
        </p>
      </div>

      {/* Bottom Holographic Progress & Enter Cue */}
      <div className="relative z-10 w-full max-w-md space-y-2 pointer-events-none">
        <div className="flex items-center justify-between text-[10px] font-mono-tabular tracking-[0.18em] text-cyan-200/80 uppercase">
          <span>Tap anywhere or press any key</span>
          <span ref={remainingTextRef}>{(totalDurationMs / 1000).toFixed(1)}s</span>
        </div>
        <div className="h-1.5 w-full rounded bg-slate-900/90 border border-cyan-500/30 overflow-hidden">
          <div
            ref={progressBarRef}
            className="h-full bg-gradient-to-r from-cyan-400 via-sky-300 to-emerald-400 transition-[width] duration-75"
            style={{ width: '0%' }}
          />
        </div>
      </div>
    </div>
  );
};
