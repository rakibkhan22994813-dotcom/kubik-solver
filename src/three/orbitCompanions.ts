import * as THREE from 'three';
import {
  ActiveOrbitCompanionType,
  OrbitCompanionType,
  OrbitRadiiMap,
} from '../types/kubik';
import { getOrbitRadiusPct } from '../logic/scannedPuzzleSolver';

const _up = new THREE.Vector3(0, 1, 0);

function createSunTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 128);
    grad.addColorStop(0, '#f97316');
    grad.addColorStop(0.35, '#fbbf24');
    grad.addColorStop(0.7, '#f59e0b');
    grad.addColorStop(1, '#ea580c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    for (let i = 0; i < 160; i++) {
      const x = (i * 53) % 256;
      const y = (i * 37) % 128;
      const r = 4 + (i % 9);
      const cell = ctx.createRadialGradient(x, y, 1, x, y, r);
      cell.addColorStop(0, i % 3 === 0 ? 'rgba(254,249,195,0.65)' : 'rgba(253,186,116,0.45)');
      cell.addColorStop(1, 'rgba(234,88,12,0)');
      ctx.fillStyle = cell;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createCraterBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 42; i++) {
      const x = (i * 47 + 13) % 128;
      const y = (i * 71 + 19) % 128;
      const r = 4 + (i % 9);
      const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
      grad.addColorStop(0, '#383838');
      grad.addColorStop(0.7, '#5a5a5a');
      grad.addColorStop(0.9, '#b5b5b5');
      grad.addColorStop(1, '#808080');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRadialBandTexture(stops: Array<[number, string]>): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 128;
    const cy = 128;
    const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 126);
    for (const [pos, col] of stops) {
      grad.addColorStop(pos, col);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 52 + (i % 10) * 7, a, a + 0.9);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSolarPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0b1933';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    for (let i = 16; i < 128; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 124, 124);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlanetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#1e3a8a');
    grad.addColorStop(0.22, '#0284c7');
    grad.addColorStop(0.42, '#67e8f9');
    grad.addColorStop(0.55, '#bae6fd');
    grad.addColorStop(0.72, '#0ea5e9');
    grad.addColorStop(0.88, '#1d4ed8');
    grad.addColorStop(1, '#172554');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);

    const bands = [
      { y: 26, h: 7, c: 'rgba(224,242,254,0.35)' },
      { y: 44, h: 10, c: 'rgba(56,189,248,0.42)' },
      { y: 68, h: 8, c: 'rgba(240,249,255,0.36)' },
      { y: 92, h: 9, c: 'rgba(14,165,233,0.4)' },
    ];
    for (const b of bands) {
      ctx.fillStyle = b.c;
      ctx.fillRect(0, b.y, 256, b.h);
    }

    ctx.fillStyle = 'rgba(253,224,71,0.52)';
    ctx.beginPath();
    ctx.ellipse(152, 74, 18, 9, 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export class OrbitCompanionSystem {
  public readonly group: THREE.Group;

  private readonly trackSun: THREE.Group;
  private readonly trackPlanet: THREE.Group;
  private readonly trackGalaxy: THREE.Group;
  private readonly trackBlackHole: THREE.Group;
  private readonly trackComet: THREE.Group;
  private readonly trackBinaryStar: THREE.Group;
  private readonly trackPulsar: THREE.Group;
  private readonly trackSatellite: THREE.Group;
  private readonly trackAsteroidBelt: THREE.Group;

  private readonly ringMats: THREE.MeshBasicMaterial[] = [];
  private solvePulseDirty = false;

  private readonly sunOrbitRoot: THREE.Group;
  private sunGroup: THREE.Group;
  private sunCoreMesh: THREE.Mesh | null = null;
  private sunCoronaShell: THREE.Mesh | null = null;
  private sunFlaresGroup: THREE.Group | null = null;

  private readonly planetOrbitRoot: THREE.Group;
  private planetGroup: THREE.Group;
  private planetBodyMesh: THREE.Mesh | null = null;
  private planetRingMesh: THREE.Mesh | null = null;
  private planetMoon1: THREE.Mesh | null = null;
  private planetMoon2: THREE.Mesh | null = null;

  private readonly galaxyOrbitRoot: THREE.Group;
  private galaxyGroup: THREE.Group;
  private galaxySpinPivot: THREE.Group | null = null;
  private galaxyHaloMat: THREE.MeshBasicMaterial | null = null;

  private readonly blackHoleOrbitRoot: THREE.Group;
  private blackHoleGroup: THREE.Group;
  private blackHoleDiskMesh: THREE.Mesh | null = null;

  private readonly cometOrbitRoot: THREE.Group;
  private cometGroup: THREE.Group;

  private readonly binaryStarOrbitRoot: THREE.Group;
  private binaryStarGroup: THREE.Group;
  private binaryStarPivot: THREE.Group | null = null;

  private readonly pulsarOrbitRoot: THREE.Group;
  private pulsarGroup: THREE.Group;
  private pulsarSpinner: THREE.Group | null = null;

  private readonly satelliteOrbitRoot: THREE.Group;
  private satelliteGroup: THREE.Group;
  private satelliteBeaconMat: THREE.MeshBasicMaterial | null = null;

  private readonly asteroidBeltOrbitRoot: THREE.Group;
  private asteroidBeltPivot: THREE.Group;

  private activeTypes: Set<OrbitCompanionType> = new Set();
  private orbitRadius = 4.5;
  private companionRadiusScale: Record<ActiveOrbitCompanionType, number> = {
    sun: 1,
    planet: 1,
    galaxy: 1,
    'black-hole': 1,
    comet: 1,
    'binary-star': 1,
    pulsar: 1,
    satellite: 1,
    'asteroid-belt': 1,
  };
  private solvePulseTimer = 0;

  private angleSun = 0.2;
  private anglePlanet = 2.35;
  private angleGalaxy = 4.35;
  private angleBlackHole = 1.1;
  private angleComet = 3.45;
  private angleBinary = 5.15;
  private anglePulsar = 0.85;
  private angleSatellite = 2.9;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];

  constructor(accentHex: number) {
    this.group = new THREE.Group();
    this.group.position.set(0, 0, 0);

    this.sunOrbitRoot = new THREE.Group();
    this.sunOrbitRoot.rotation.set(0.28, 0.15, -0.14);

    this.planetOrbitRoot = new THREE.Group();
    this.planetOrbitRoot.rotation.set(-0.22, -0.35, 0.24);

    this.galaxyOrbitRoot = new THREE.Group();
    this.galaxyOrbitRoot.rotation.set(0.16, 0.42, 0.22);

    this.blackHoleOrbitRoot = new THREE.Group();
    this.blackHoleOrbitRoot.rotation.set(-0.34, 0.28, -0.18);

    this.cometOrbitRoot = new THREE.Group();
    this.cometOrbitRoot.rotation.set(0.42, -0.26, 0.31);

    this.binaryStarOrbitRoot = new THREE.Group();
    this.binaryStarOrbitRoot.rotation.set(-0.18, 0.55, -0.26);

    this.pulsarOrbitRoot = new THREE.Group();
    this.pulsarOrbitRoot.rotation.set(0.35, -0.48, -0.2);

    this.satelliteOrbitRoot = new THREE.Group();
    this.satelliteOrbitRoot.rotation.set(-0.4, 0.14, 0.36);

    this.asteroidBeltOrbitRoot = new THREE.Group();
    this.asteroidBeltOrbitRoot.rotation.set(0.14, 0.08, -0.19);

    this.trackSun = this.buildRingPair(0xfbbf24, 0xf97316);
    this.trackPlanet = this.buildRingPair(0x38bdf8, 0x34d399);
    this.trackGalaxy = this.buildRingPair(0xe879f9, 0x38bdf8);
    this.trackBlackHole = this.buildRingPair(0xf97316, 0xef4444);
    this.trackComet = this.buildRingPair(0x67e8f9, 0xbae6fd);
    this.trackBinaryStar = this.buildRingPair(0xfde047, 0x60a5fa);
    this.trackPulsar = this.buildRingPair(0x22d3ee, 0xc084fc);
    this.trackSatellite = this.buildRingPair(0x34d399, 0x38bdf8);
    this.trackAsteroidBelt = this.buildRingPair(0x94a3b8, 0x64748b);

    this.sunOrbitRoot.add(this.trackSun);
    this.planetOrbitRoot.add(this.trackPlanet);
    this.galaxyOrbitRoot.add(this.trackGalaxy);
    this.blackHoleOrbitRoot.add(this.trackBlackHole);
    this.cometOrbitRoot.add(this.trackComet);
    this.binaryStarOrbitRoot.add(this.trackBinaryStar);
    this.pulsarOrbitRoot.add(this.trackPulsar);
    this.satelliteOrbitRoot.add(this.trackSatellite);
    this.asteroidBeltOrbitRoot.add(this.trackAsteroidBelt);

    this.sunGroup = new THREE.Group();
    this.planetGroup = new THREE.Group();
    this.galaxyGroup = new THREE.Group();
    this.blackHoleGroup = new THREE.Group();
    this.cometGroup = new THREE.Group();
    this.binaryStarGroup = new THREE.Group();
    this.pulsarGroup = new THREE.Group();
    this.satelliteGroup = new THREE.Group();
    this.asteroidBeltPivot = new THREE.Group();

    this.buildSun();
    this.buildPlanet();
    this.buildGalaxy();
    this.buildBlackHole();
    this.buildComet();
    this.buildBinaryStar();
    this.buildPulsar();
    this.buildSatellite();
    this.buildAsteroidBelt();

    this.sunOrbitRoot.add(this.sunGroup);
    this.planetOrbitRoot.add(this.planetGroup);
    this.galaxyOrbitRoot.add(this.galaxyGroup);
    this.blackHoleOrbitRoot.add(this.blackHoleGroup);
    this.cometOrbitRoot.add(this.cometGroup);
    this.binaryStarOrbitRoot.add(this.binaryStarGroup);
    this.pulsarOrbitRoot.add(this.pulsarGroup);
    this.satelliteOrbitRoot.add(this.satelliteGroup);
    this.asteroidBeltOrbitRoot.add(this.asteroidBeltPivot);

    this.group.add(
      this.sunOrbitRoot,
      this.planetOrbitRoot,
      this.galaxyOrbitRoot,
      this.blackHoleOrbitRoot,
      this.cometOrbitRoot,
      this.binaryStarOrbitRoot,
      this.pulsarOrbitRoot,
      this.satelliteOrbitRoot,
      this.asteroidBeltOrbitRoot
    );

    this.setTypes([], accentHex);
    this.setOrbitRadius(4.5);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private buildRingPair(colorA: number, colorB: number): THREE.Group {
    const g = new THREE.Group();
    const r1 = this.trackGeo(new THREE.TorusGeometry(1, 0.0044, 10, 128));
    const r2 = this.trackGeo(new THREE.TorusGeometry(1.032, 0.0022, 8, 128));
    const m1 = this.trackMat(
      new THREE.MeshBasicMaterial({ color: colorA, transparent: true, opacity: 0.45 })
    );
    const m2 = this.trackMat(
      new THREE.MeshBasicMaterial({ color: colorB, transparent: true, opacity: 0.18 })
    );
    this.ringMats.push(m1, m2);
    const mesh1 = new THREE.Mesh(r1, m1);
    mesh1.rotation.x = Math.PI / 2;
    const mesh2 = new THREE.Mesh(r2, m2);
    mesh2.rotation.x = Math.PI / 2;
    g.add(mesh1, mesh2);
    return g;
  }

  private buildSun(): void {
    const sunTex = createSunTexture();
    const glowTex = createRadialBandTexture([
      [0, 'rgba(255,251,235,0.95)'],
      [0.32, 'rgba(253,186,116,0.55)'],
      [0.68, 'rgba(249,115,22,0.18)'],
      [1, 'rgba(234,88,12,0)'],
    ]);
    this.textures.push(sunTex, glowTex);

    const photosphereMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: sunTex,
        color: 0xffedd5,
        emissive: 0xf97316,
        emissiveIntensity: 1.65,
        roughness: 0.25,
        metalness: 0.05,
      })
    );
    const coronaMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.34,
        side: THREE.BackSide,
      })
    );
    const flareMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.62,
      })
    );

    const core = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.5, 28, 24)),
      photosphereMat
    );
    this.sunCoreMesh = core;

    const corona = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.66, 22, 18)),
      coronaMat
    );
    this.sunCoronaShell = corona;

    const haloSpriteMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xfdba74,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(haloSpriteMat);
    const haloSprite = new THREE.Sprite(haloSpriteMat);
    haloSprite.scale.set(2.15, 2.15, 1);

    const flares = new THREE.Group();
    const flareGeo = this.trackGeo(new THREE.TorusGeometry(0.56, 0.02, 8, 40));
    for (let i = 0; i < 3; i++) {
      const loop = new THREE.Mesh(flareGeo, flareMat);
      loop.rotation.set(i * 1.05, i * 0.85, i * 0.65);
      flares.add(loop);
    }
    this.sunFlaresGroup = flares;

    this.sunGroup.add(core, corona, haloSprite, flares);
  }

  private buildPlanet(): void {
    const planetTex = createPlanetTexture();
    const bumpTex = createCraterBumpTexture();
    const ringTex = createRadialBandTexture([
      [0, 'rgba(56,189,248,0)'],
      [0.2, 'rgba(186,230,253,0.78)'],
      [0.45, 'rgba(125,211,252,0.46)'],
      [0.54, 'rgba(15,23,42,0.08)'],
      [0.72, 'rgba(253,230,138,0.68)'],
      [1, 'rgba(253,230,138,0)'],
    ]);
    this.textures.push(planetTex, bumpTex, ringTex);

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: planetTex,
        bumpMap: bumpTex,
        bumpScale: 0.014,
        color: 0xffffff,
        emissive: 0x0369a1,
        emissiveIntensity: 0.24,
        roughness: 0.42,
        metalness: 0.08,
      })
    );
    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: ringTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const moonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        bumpMap: bumpTex,
        bumpScale: 0.025,
        color: 0xe2e8f0,
        emissive: 0x475569,
        emissiveIntensity: 0.16,
        roughness: 0.82,
        metalness: 0.05,
      })
    );

    const body = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.41, 32, 24)),
      bodyMat
    );
    body.rotation.z = 0.24;
    this.planetBodyMesh = body;

    const atmoMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        side: THREE.BackSide,
      })
    );
    const atmo = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.455, 24, 18)),
      atmoMat
    );

    const ringInner = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.52, 0.96, 56)),
      ringMat
    );
    ringInner.rotation.x = Math.PI / 2 - 0.36;
    ringInner.rotation.y = 0.24;
    this.planetRingMesh = ringInner;

    const moonGeo = this.trackGeo(new THREE.SphereGeometry(0.074, 14, 12));
    const moon1 = new THREE.Mesh(moonGeo, moonMat);
    const moon2 = new THREE.Mesh(moonGeo, moonMat);
    moon2.scale.setScalar(0.74);
    this.planetMoon1 = moon1;
    this.planetMoon2 = moon2;

    this.planetGroup.add(body, atmo, ringInner, moon1, moon2);
  }

  private buildGalaxy(): void {
    this.galaxyGroup.scale.setScalar(1.72);
    const spinPivot = new THREE.Group();
    spinPivot.rotation.x = 0.48;
    spinPivot.rotation.z = 0.24;
    this.galaxySpinPivot = spinPivot;
    this.galaxyGroup.add(spinPivot);

    const coreMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const core = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.21, 18, 18)),
      coreMat
    );
    spinPivot.add(core);

    const innerGlowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf472b6,
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
      })
    );
    const innerHalo = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.2, 0.46, 36)),
      innerGlowMat
    );
    innerHalo.rotation.x = Math.PI / 2;
    spinPivot.add(innerHalo);

    this.galaxyHaloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
      })
    );
    const halo = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.24, 0.84, 44)),
      this.galaxyHaloMat
    );
    halo.rotation.x = Math.PI / 2;
    spinPivot.add(halo);

    const starCount = 260;
    const starGeo = this.trackGeo(new THREE.SphereGeometry(0.022, 6, 6));
    const starMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    for (let i = 0; i < starCount; i++) {
      const arm = i % 2;
      const t = i / starCount;
      const radius = 0.16 + t * 0.78;
      const angle = arm * Math.PI + t * Math.PI * 3.1 + Math.sin(i * 1.7) * 0.28;
      const yJitter = Math.cos(i * 3.1) * 0.055 * (1 - t * 0.55);

      dummy.position.set(Math.cos(angle) * radius, yJitter, Math.sin(angle) * radius);
      dummy.scale.setScalar(0.6 + ((i * 7) % 10) * 0.12);
      dummy.updateMatrix();
      stars.setMatrixAt(i, dummy.matrix);

      if (t < 0.25) color.setHex(0xfef08a);
      else if (arm === 0) color.setHex(0x67e8f9);
      else color.setHex(0xe879f9);
      stars.setColorAt(i, color);
    }
    stars.instanceMatrix.needsUpdate = true;
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
    spinPivot.add(stars);
  }

  private buildBlackHole(): void {
    const diskTex = createRadialBandTexture([
      [0, 'rgba(255,247,237,0)'],
      [0.16, 'rgba(254,240,138,0.95)'],
      [0.42, 'rgba(249,115,22,0.86)'],
      [0.72, 'rgba(220,38,38,0.52)'],
      [1, 'rgba(124,45,18,0)'],
    ]);
    this.textures.push(diskTex);

    const horizonMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x01030a })
    );
    const horizon = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.32, 26, 22)),
      horizonMat
    );
    const photonRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.85,
        side: THREE.BackSide,
      })
    );
    const photonRing = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.375, 24, 20)),
      photonRingMat
    );
    const diskMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: diskTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const disk = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.38, 1.04, 56)),
      diskMat
    );
    disk.rotation.x = Math.PI / 2 - 0.26;
    this.blackHoleDiskMesh = disk;

    const haloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfb923c,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
      })
    );
    const verticalLens = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.51, 0.025, 10, 52)),
      haloMat
    );
    const outerLens = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.62, 0.015, 8, 52)),
      haloMat
    );
    outerLens.rotation.y = 0.45;
    const jetMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.38,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const jetGeo = this.trackGeo(new THREE.ConeGeometry(0.088, 0.92, 14, 1, true));
    const jetTop = new THREE.Mesh(jetGeo, jetMat);
    jetTop.position.y = 0.65;
    jetTop.rotation.z = Math.PI;
    const jetBot = new THREE.Mesh(jetGeo, jetMat);
    jetBot.position.y = -0.65;

    this.blackHoleGroup.add(horizon, photonRing, disk, verticalLens, outerLens, jetTop, jetBot);
  }

  private buildComet(): void {
    const coreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.9,
        roughness: 0.28,
      })
    );
    const comaMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        transparent: true,
        opacity: 0.34,
      })
    );
    const tailMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );

    const core = new THREE.Mesh(
      this.trackGeo(new THREE.DodecahedronGeometry(0.22, 0)),
      coreMat
    );
    const coma = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.35, 16, 14)),
      comaMat
    );
    const tailGeo = this.trackGeo(new THREE.ConeGeometry(0.24, 1.45, 14, 1, true));
    const tail = new THREE.Mesh(tailGeo, tailMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.78;

    const dustTailMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    const dustTail = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.16, 1.15, 12, 1, true)),
      dustTailMat
    );
    dustTail.rotation.x = -Math.PI / 2;
    dustTail.rotation.y = 0.22;
    dustTail.position.set(0.12, 0.05, -0.64);

    this.cometGroup.add(core, coma, tail, dustTail);
  }

  private buildBinaryStar(): void {
    const pivot = new THREE.Group();
    this.binaryStarPivot = pivot;

    const blueStarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        emissive: 0x3b82f6,
        emissiveIntensity: 1.5,
        roughness: 0.2,
      })
    );
    const amberStarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.4,
        roughness: 0.22,
      })
    );
    const tetherMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.35,
      })
    );

    const starA = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.27, 18, 16)),
      blueStarMat
    );
    starA.position.x = 0.44;
    const starB = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.21, 18, 16)),
      amberStarMat
    );
    starB.position.x = -0.44;

    const bridge = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.86, 8)),
      tetherMat
    );
    bridge.rotation.z = Math.PI / 2;

    pivot.add(starA, starB, bridge);
    this.binaryStarGroup.add(pivot);
  }

  private buildPulsar(): void {
    const spinner = new THREE.Group();
    this.pulsarSpinner = spinner;
    spinner.rotation.z = 0.45;

    const coreMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf0fdff,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.8,
        roughness: 0.15,
      })
    );
    const core = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.2, 16, 14)),
      coreMat
    );
    const jetMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xc084fc,
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
      })
    );
    const jetGeo = this.trackGeo(new THREE.ConeGeometry(0.18, 1.15, 14, 1, true));
    const jetTop = new THREE.Mesh(jetGeo, jetMat);
    jetTop.position.y = 0.66;
    jetTop.rotation.z = Math.PI;
    const jetBot = new THREE.Mesh(jetGeo, jetMat);
    jetBot.position.y = -0.66;

    const magRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
      })
    );
    const magRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.36, 0.015, 8, 32)),
      magRingMat
    );
    magRing.rotation.x = Math.PI / 2;

    spinner.add(core, jetTop, jetBot, magRing);
    this.pulsarGroup.add(spinner);
  }

  private buildSatellite(): void {
    const solarTex = createSolarPanelTexture();
    this.textures.push(solarTex);

    const bodyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        metalness: 0.65,
        roughness: 0.24,
      })
    );
    const goldFoilMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.72,
        roughness: 0.32,
      })
    );
    const solarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: solarTex,
        color: 0xffffff,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.26,
        metalness: 0.35,
        roughness: 0.16,
      })
    );
    const dishMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        metalness: 0.35,
        roughness: 0.3,
        side: THREE.DoubleSide,
      })
    );
    this.satelliteBeaconMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0x34d399 })
    );

    const chassis = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.28, 8)),
      goldFoilMat
    );
    const collar = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.165, 0.165, 0.06, 8)),
      bodyMat
    );
    collar.position.y = 0.08;
    const strut = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 1.38, 8)),
      bodyMat
    );
    strut.rotation.z = Math.PI / 2;

    const wingGeo = this.trackGeo(new THREE.BoxGeometry(0.56, 0.016, 0.25));
    const wingL = new THREE.Mesh(wingGeo, solarMat);
    wingL.position.x = -0.46;
    const wingR = new THREE.Mesh(wingGeo, solarMat);
    wingR.position.x = 0.46;

    const dish = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.16, 0.1, 16, 1, true)),
      dishMat
    );
    dish.position.set(0, 0.22, 0);
    dish.rotation.x = Math.PI;

    const feedHorn = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.012, 0.02, 0.14, 8)),
      bodyMat
    );
    feedHorn.position.set(0, 0.28, 0);

    const beacon = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.048, 10, 10)),
      this.satelliteBeaconMat
    );
    beacon.position.set(0, -0.2, 0);

    this.satelliteGroup.add(chassis, collar, strut, wingL, wingR, dish, feedHorn, beacon);
  }

  private buildAsteroidBelt(): void {
    const count = 64;
    const rockBump = createCraterBumpTexture();
    this.textures.push(rockBump);
    const rockGeo = this.trackGeo(new THREE.IcosahedronGeometry(0.075, 1));
    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        bumpMap: rockBump,
        bumpScale: 0.032,
        color: 0xcbd5e1,
        roughness: 0.85,
        metalness: 0.14,
      })
    );
    const mesh = new THREE.InstancedMesh(rockGeo, rockMat, count);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const radialJitter = 0.94 + ((i * 17) % 13) * 0.012;
      const yOff = Math.sin(i * 2.7) * 0.08;
      dummy.position.set(Math.cos(a) * radialJitter, yOff, Math.sin(a) * radialJitter);
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      dummy.scale.set(
        0.55 + ((i * 5) % 8) * 0.14,
        0.48 + ((i * 3) % 7) * 0.12,
        0.58 + ((i * 9) % 6) * 0.15
      );
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      col.setHex(i % 7 === 0 ? 0x67e8f9 : i % 3 === 0 ? 0x94a3b8 : 0x64748b);
      mesh.setColorAt(i, col);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.asteroidBeltPivot.add(mesh);
  }

  public triggerSolvePulse(): void {
    if (this.activeTypes.size === 0) return;
    this.solvePulseTimer = 1.6;
    this.solvePulseDirty = true;
  }

  public setType(type: OrbitCompanionType, accentHex: number): void {
    this.setTypes(type === 'none' ? [] : [type], accentHex);
  }

  public setTypes(types: OrbitCompanionType[], accentHex: number): void {
    const clean = new Set<OrbitCompanionType>();
    for (const t of types) {
      if (t && t !== 'none') {
        clean.add(t);
      }
    }
    this.activeTypes = clean;

    const hasAny = clean.size > 0;
    this.group.visible = hasAny;

    this.sunOrbitRoot.visible = clean.has('sun');
    this.planetOrbitRoot.visible = clean.has('planet');
    this.galaxyOrbitRoot.visible = clean.has('galaxy');
    this.blackHoleOrbitRoot.visible = clean.has('black-hole');
    this.cometOrbitRoot.visible = clean.has('comet');
    this.binaryStarOrbitRoot.visible = clean.has('binary-star');
    this.pulsarOrbitRoot.visible = clean.has('pulsar');
    this.satelliteOrbitRoot.visible = clean.has('satellite');
    this.asteroidBeltOrbitRoot.visible = clean.has('asteroid-belt');

    if (this.galaxyHaloMat) this.galaxyHaloMat.color.setHex(accentHex);
    if (this.satelliteBeaconMat) this.satelliteBeaconMat.color.setHex(accentHex);
  }

  public setOrbitRadius(radius: number): void {
    this.setCompanionRadii(radius, undefined, 100);
  }

  public setCompanionRadii(
    baseRadius: number,
    orbitRadii?: OrbitRadiiMap,
    fallbackScalePct: number = 100
  ): void {
    this.orbitRadius = Math.max(2.0, Math.min(22.0, baseRadius));
    const scaleFor = (id: ActiveOrbitCompanionType) =>
      getOrbitRadiusPct(orbitRadii, id, fallbackScalePct) / 100;

    this.companionRadiusScale = {
      sun: scaleFor('sun'),
      planet: scaleFor('planet'),
      galaxy: scaleFor('galaxy'),
      'black-hole': scaleFor('black-hole'),
      comet: scaleFor('comet'),
      'binary-star': scaleFor('binary-star'),
      pulsar: scaleFor('pulsar'),
      satellite: scaleFor('satellite'),
      'asteroid-belt': scaleFor('asteroid-belt'),
    };

    this.trackSun.scale.setScalar(this.orbitRadius * 0.96 * this.companionRadiusScale.sun);
    this.trackPlanet.scale.setScalar(this.orbitRadius * 1.06 * this.companionRadiusScale.planet);
    this.trackGalaxy.scale.setScalar(this.orbitRadius * 1.18 * this.companionRadiusScale.galaxy);
    this.trackBlackHole.scale.setScalar(
      this.orbitRadius * 1.02 * this.companionRadiusScale['black-hole']
    );
    this.trackComet.scale.setScalar(this.orbitRadius * 1.12 * this.companionRadiusScale.comet);
    this.trackBinaryStar.scale.setScalar(
      this.orbitRadius * 0.92 * this.companionRadiusScale['binary-star']
    );
    this.trackPulsar.scale.setScalar(this.orbitRadius * 1.14 * this.companionRadiusScale.pulsar);
    this.trackSatellite.scale.setScalar(
      this.orbitRadius * 0.88 * this.companionRadiusScale.satellite
    );
    const beltScale = this.orbitRadius * 1.24 * this.companionRadiusScale['asteroid-belt'];
    this.trackAsteroidBelt.scale.setScalar(beltScale);
    this.asteroidBeltPivot.scale.setScalar(beltScale);
  }

  public update(dt: number, elapsedSec: number): void {
    if (this.activeTypes.size === 0) return;

    let speedBoost = 1;
    if (this.solvePulseTimer > 0) {
      this.solvePulseTimer = Math.max(0, this.solvePulseTimer - dt);
      const pulse = this.solvePulseTimer / 1.6;
      speedBoost = 1 + pulse * 1.4;
      for (let i = 0; i < this.ringMats.length; i++) {
        this.ringMats[i].opacity = (i % 2 === 0 ? 0.45 : 0.18) + pulse * 0.35;
      }
      this.solvePulseDirty = true;
    } else if (this.solvePulseDirty) {
      this.solvePulseDirty = false;
      for (let i = 0; i < this.ringMats.length; i++) {
        this.ringMats[i].opacity = i % 2 === 0 ? 0.45 : 0.18;
      }
    }

    if (this.activeTypes.has('sun')) {
      this.angleSun = (this.angleSun + dt * 0.56 * speedBoost) % (Math.PI * 2);
      const r = this.orbitRadius * 0.96 * this.companionRadiusScale.sun;
      const a = this.angleSun;
      const bob = Math.sin(elapsedSec * 2.2) * 0.14;
      this.sunGroup.position.set(Math.cos(a) * r, bob, Math.sin(a) * r);
      if (this.sunCoreMesh) this.sunCoreMesh.rotation.y += dt * 0.65;
      if (this.sunCoronaShell) {
        this.sunCoronaShell.scale.setScalar(1 + Math.sin(elapsedSec * 4.2) * 0.08);
      }
      if (this.sunFlaresGroup) {
        this.sunFlaresGroup.rotation.y += dt * 0.85;
        this.sunFlaresGroup.rotation.z += dt * 0.45;
      }
    }

    if (this.activeTypes.has('planet')) {
      this.anglePlanet = (this.anglePlanet + dt * 0.48 * speedBoost) % (Math.PI * 2);
      const r = this.orbitRadius * 1.06 * this.companionRadiusScale.planet;
      const a = this.anglePlanet;
      const bob = Math.cos(elapsedSec * 1.8) * 0.16;
      this.planetGroup.position.set(Math.cos(a) * r, bob, Math.sin(a) * r);
      if (this.planetBodyMesh) this.planetBodyMesh.rotation.y += dt * 0.72;
      if (this.planetRingMesh) this.planetRingMesh.rotation.z += dt * 0.25;
      if (this.planetMoon1) {
        const m1 = elapsedSec * 2.1;
        this.planetMoon1.position.set(Math.cos(m1) * 0.76, Math.sin(m1) * 0.14, Math.sin(m1) * 0.76);
      }
      if (this.planetMoon2) {
        const m2 = -elapsedSec * 2.8 + 1.4;
        this.planetMoon2.position.set(Math.cos(m2) * 0.96, Math.cos(m2) * 0.22, Math.sin(m2) * 0.96);
      }
    }

    if (this.activeTypes.has('galaxy') && this.galaxySpinPivot) {
      this.angleGalaxy = (this.angleGalaxy + dt * 0.4 * speedBoost) % (Math.PI * 2);
      const r = this.orbitRadius * 1.18 * this.companionRadiusScale.galaxy;
      const a = this.angleGalaxy;
      const bob = Math.sin(elapsedSec * 1.9) * 0.18;
      this.galaxyGroup.position.set(Math.cos(a) * r, bob, Math.sin(a) * r);
      this.galaxySpinPivot.rotation.y += dt * 1.45;
    }

    if (this.activeTypes.has('black-hole')) {
      this.angleBlackHole = (this.angleBlackHole + dt * 0.36 * speedBoost) % (Math.PI * 2);
      const r = this.orbitRadius * 1.02 * this.companionRadiusScale['black-hole'];
      const a = this.angleBlackHole;
      this.blackHoleGroup.position.set(Math.cos(a) * r, Math.sin(elapsedSec * 1.5) * 0.1, Math.sin(a) * r);
      this.blackHoleGroup.rotation.y += dt * 0.5;
      if (this.blackHoleDiskMesh) {
        this.blackHoleDiskMesh.rotation.z += dt * 2.4;
      }
    }

    if (this.activeTypes.has('comet')) {
      this.angleComet = (this.angleComet + dt * 0.82 * speedBoost) % (Math.PI * 2);
      const r = this.orbitRadius * 1.12 * this.companionRadiusScale.comet;
      const a = this.angleComet;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      this.cometGroup.position.set(x, Math.sin(elapsedSec * 2.4) * 0.15, z);
      // Point comet head along velocity tangent (-sin a, 0, cos a)
      this.cometGroup.rotation.set(0, Math.atan2(-Math.sin(a), Math.cos(a)), 0);
    }

    if (this.activeTypes.has('binary-star')) {
      this.angleBinary = (this.angleBinary + dt * 0.46 * speedBoost) % (Math.PI * 2);
      const r = this.orbitRadius * 0.92 * this.companionRadiusScale['binary-star'];
      const a = this.angleBinary;
      this.binaryStarGroup.position.set(Math.cos(a) * r, Math.cos(elapsedSec * 1.9) * 0.12, Math.sin(a) * r);
      if (this.binaryStarPivot) {
        this.binaryStarPivot.rotation.y += dt * 3.1;
        this.binaryStarPivot.rotation.z = Math.sin(elapsedSec * 1.2) * 0.25;
      }
    }

    if (this.activeTypes.has('pulsar')) {
      this.anglePulsar = (this.anglePulsar + dt * 0.52 * speedBoost) % (Math.PI * 2);
      const r = this.orbitRadius * 1.14 * this.companionRadiusScale.pulsar;
      const a = this.anglePulsar;
      this.pulsarGroup.position.set(Math.cos(a) * r, Math.sin(elapsedSec * 2.1) * 0.16, Math.sin(a) * r);
      if (this.pulsarSpinner) {
        this.pulsarSpinner.rotation.y += dt * 5.2;
      }
    }

    if (this.activeTypes.has('satellite')) {
      this.angleSatellite = (this.angleSatellite + dt * 0.64 * speedBoost) % (Math.PI * 2);
      const r = this.orbitRadius * 0.88 * this.companionRadiusScale.satellite;
      const a = this.angleSatellite;
      this.satelliteGroup.position.set(Math.cos(a) * r, Math.sin(elapsedSec * 2.6) * 0.12, Math.sin(a) * r);
      this.satelliteGroup.lookAt(0, 0, 0);
    }

    if (this.activeTypes.has('asteroid-belt')) {
      this.asteroidBeltPivot.rotation.y += dt * 0.24 * speedBoost;
    }

    void _up;
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}
