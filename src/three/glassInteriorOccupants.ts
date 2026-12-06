import * as THREE from 'three';
import { GlassOccupantType } from '../types/kubik';

export type AlienStrugglePhase =
  | 'pull_gun'
  | 'shoot_bounce'
  | 'knocked_down'
  | 'stand_up'
  | 'hand_on_head_think';

export interface GlassInteriorDebugState {
  occupant: GlassOccupantType;
  alienPhase: AlienStrugglePhase;
  escaped: boolean;
  goodbyeActive: boolean;
  fadeOpacity: number;
  glassBrokenOut: boolean;
  shardCount: number;
}

const CHAMBER_HALF = 0.48;
const SHARD_COUNT = 48;
const GOODBYE_WAVE_HOLD_SEC = 0.04;
const GOODBYE_FADE_DURATION_SEC = 0.36;

const _segDir = new THREE.Vector3();
const _segMid = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);
const _shardDummy = new THREE.Object3D();

export class GlassInteriorSystem {
  public readonly group: THREE.Group;
  private readonly occupantPivot: THREE.Group;

  private readonly alienGroup: THREE.Group;
  private readonly humanGroup: THREE.Group;
  private readonly snakeGroup: THREE.Group;
  private readonly elephantGroup: THREE.Group;
  private readonly planetGroup: THREE.Group;

  // Shared glass wall-impact flash ring when characters hit inner cube faces
  private wallImpactRing!: THREE.Mesh;
  private wallImpactMat!: THREE.MeshBasicMaterial;

  // Alien rig
  private alienRoot!: THREE.Group;
  private alienArmR!: THREE.Group;
  private alienArmL!: THREE.Group;
  private alienHead!: THREE.Group;
  private alienPocket!: THREE.Mesh;
  private alienGun!: THREE.Group;
  private alienBeamSegs: THREE.Mesh[] = [];
  private alienBeamMat!: THREE.MeshBasicMaterial;
  private alienWallSparks: THREE.Mesh[] = [];
  private alienImpactFlash!: THREE.Mesh;

  // Human rig
  private humanArmL!: THREE.Group;
  private humanArmR!: THREE.Group;
  private humanLegL!: THREE.Group;
  private humanLegR!: THREE.Group;
  private humanHead!: THREE.Mesh;

  // Snake rig
  private snakeHeadGroup!: THREE.Group;
  private snakeBodySegs: THREE.Group[] = [];
  private snakeTailTip!: THREE.Group;

  // Elephant rig
  private elephantTrunk!: THREE.Group;
  private elephantEarL!: THREE.Mesh;
  private elephantEarR!: THREE.Mesh;
  private elephantLegs: THREE.Mesh[] = [];

  // Planet rig
  private planetSphere!: THREE.Mesh;
  private planetRing!: THREE.Mesh;
  private moon1!: THREE.Mesh;
  private moon2!: THREE.Mesh;

  // Glass shatter explosion
  private shardsMesh!: THREE.InstancedMesh;
  private shardBurstInitialized = false;
  private shardData: Array<{
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    rot: THREE.Euler;
    spin: THREE.Vector3;
    scale: number;
  }> = [];

  private activeOccupant: GlassOccupantType = 'alien';
  private alienPhase: AlienStrugglePhase = 'pull_gun';
  private escaped = false;
  private escapeElapsed = 0;
  private escapeStartMs = 0;
  private fadeOpacity = 1;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly materialBaseStates: Array<{
    mat: THREE.Material;
    opacity: number;
    transparent: boolean;
  }> = [];
  private readonly dummy = new THREE.Object3D();

  // Reusable laser path points
  private readonly beamPoints: THREE.Vector3[] = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];

  constructor() {
    this.group = new THREE.Group();
    this.occupantPivot = new THREE.Group();
    this.occupantPivot.scale.setScalar(1.16);
    this.group.add(this.occupantPivot);

    this.alienGroup = new THREE.Group();
    this.humanGroup = new THREE.Group();
    this.snakeGroup = new THREE.Group();
    this.elephantGroup = new THREE.Group();
    this.planetGroup = new THREE.Group();

    this.buildWallImpactRing();
    this.buildAlien();
    this.buildHuman();
    this.buildSnake();
    this.buildElephant();
    this.buildPlanet();
    this.buildGlassShards();

    this.occupantPivot.add(
      this.alienGroup,
      this.humanGroup,
      this.snakeGroup,
      this.elephantGroup,
      this.planetGroup
    );
    this.setOccupant('alien');
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    this.materialBaseStates.push({
      mat: m,
      opacity: m.opacity,
      transparent: m.transparent,
    });
    return m;
  }

  private createInteriorPlanetTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, '#0c4a6e');
      grad.addColorStop(0.3, '#0284c7');
      grad.addColorStop(0.5, '#bae6fd');
      grad.addColorStop(0.75, '#0ea5e9');
      grad.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = 'rgba(253,224,71,0.45)';
      ctx.beginPath();
      ctx.ellipse(76, 72, 16, 8, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.textures.push(tex);
    return tex;
  }

  private buildWallImpactRing(): void {
    this.wallImpactMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.wallImpactRing = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.05, 0.14, 24)),
      this.wallImpactMat
    );
    this.wallImpactRing.visible = false;
    this.wallImpactRing.renderOrder = 3;
    this.group.add(this.wallImpactRing);
  }

  private showWallImpact(
    nx: number,
    ny: number,
    nz: number,
    offsetU: number,
    offsetV: number,
    strength: number
  ): void {
    if (strength <= 0.05) {
      this.wallImpactRing.visible = false;
      return;
    }
    this.wallImpactRing.visible = true;
    const dist = CHAMBER_HALF + 0.01;
    this.wallImpactRing.position.set(nx * dist, ny * dist, nz * dist);
    if (Math.abs(nx) > 0.5) {
      this.wallImpactRing.position.y += offsetU;
      this.wallImpactRing.position.z += offsetV;
      this.wallImpactRing.rotation.set(0, Math.PI / 2, 0);
    } else if (Math.abs(ny) > 0.5) {
      this.wallImpactRing.position.x += offsetU;
      this.wallImpactRing.position.z += offsetV;
      this.wallImpactRing.rotation.set(Math.PI / 2, 0, 0);
    } else {
      this.wallImpactRing.position.x += offsetU;
      this.wallImpactRing.position.y += offsetV;
      this.wallImpactRing.rotation.set(0, 0, 0);
    }
    const s = 0.7 + strength * 0.85;
    this.wallImpactRing.scale.setScalar(s);
    this.wallImpactMat.opacity = Math.min(0.88, strength * 0.82);
  }

  private buildAlien(): void {
    const skinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x059669,
        emissiveIntensity: 0.42,
        roughness: 0.35,
        metalness: 0.12,
      })
    );
    const suitMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.25,
        roughness: 0.4,
        metalness: 0.65,
      })
    );
    const pocketMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.75,
      })
    );
    const eyeMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0x020617 }));
    const gunMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.88,
      })
    );

    const root = new THREE.Group();
    this.alienRoot = root;
    this.alienGroup.add(root);

    // Torso, pocket holster & legs
    const torso = new THREE.Mesh(
      this.trackGeo(new THREE.CapsuleGeometry(0.085, 0.15, 6, 12)),
      suitMat
    );
    torso.position.y = -0.02;
    root.add(torso);

    // Visible pocket / holster on right hip
    this.alienPocket = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.042, 0.085, 0.068)),
      pocketMat
    );
    this.alienPocket.position.set(0.082, -0.09, 0.02);
    root.add(this.alienPocket);

    const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.032, 0.026, 0.17, 8));
    const legL = new THREE.Mesh(legGeo, suitMat);
    legL.position.set(-0.045, -0.19, 0);
    const legR = new THREE.Mesh(legGeo, suitMat);
    legR.position.set(0.045, -0.19, 0);
    root.add(legL, legR);

    // Bulbous Alien Head
    const head = new THREE.Group();
    head.position.set(0, 0.165, 0);
    const cranium = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.118, 16, 16)),
      skinMat
    );
    cranium.scale.set(1.0, 1.15, 0.95);
    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.032, 8, 8));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.scale.set(0.85, 1.35, 0.6);
    eyeL.position.set(-0.046, 0.01, 0.095);
    eyeL.rotation.z = 0.25;
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.scale.set(0.85, 1.35, 0.6);
    eyeR.position.set(0.046, 0.01, 0.095);
    eyeR.rotation.z = -0.25;

    const antGeo = this.trackGeo(new THREE.CylinderGeometry(0.008, 0.012, 0.09, 6));
    const antL = new THREE.Mesh(antGeo, skinMat);
    antL.position.set(-0.05, 0.13, 0);
    antL.rotation.z = 0.3;
    const antR = new THREE.Mesh(antGeo, skinMat);
    antR.position.set(0.05, 0.13, 0);
    antR.rotation.z = -0.3;
    head.add(cranium, eyeL, eyeR, antL, antR);
    this.alienHead = head;
    root.add(head);

    // Left Arm + Hand
    const armGeo = this.trackGeo(new THREE.CylinderGeometry(0.026, 0.022, 0.17, 8));
    const alienHandGeo = this.trackGeo(new THREE.SphereGeometry(0.033, 8, 8));
    const armL = new THREE.Group();
    armL.position.set(-0.105, 0.055, 0);
    const armLMesh = new THREE.Mesh(armGeo, skinMat);
    armLMesh.position.y = -0.075;
    const handL = new THREE.Mesh(alienHandGeo, skinMat);
    handL.position.y = -0.165;
    armL.add(armLMesh, handL);
    this.alienArmL = armL;
    root.add(armL);

    // Right Arm + Hand + High-Tech Sci-Fi Blaster Gun
    const armR = new THREE.Group();
    armR.position.set(0.105, 0.055, 0);
    const armRMesh = new THREE.Mesh(armGeo, skinMat);
    armRMesh.position.y = -0.075;
    const handR = new THREE.Mesh(alienHandGeo, skinMat);
    handR.position.y = -0.165;
    armR.add(armRMesh, handR);

    const gun = new THREE.Group();
    gun.position.set(0.012, -0.155, 0.055);
    const barrel = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.04, 0.04, 0.15)),
      gunMat
    );
    const energyRail = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.02, 0.016, 0.125)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x00ffff, fog: false }))
    );
    energyRail.position.set(0, 0.024, 0.01);
    const grip = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.028, 0.065, 0.032)),
      suitMat
    );
    grip.position.set(0, -0.038, -0.032);
    const muzzleGlow = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.032, 8, 8)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: 0x67e8f9, fog: false }))
    );
    muzzleGlow.position.set(0, 0, 0.082);
    gun.add(barrel, energyRail, grip, muzzleGlow);
    armR.add(gun);

    this.alienGun = gun;
    this.alienArmR = armR;
    root.add(armR);

    // 4 vivid 3D Cylinder laser segments reflecting off internal glass walls
    this.alienBeamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.98,
        fog: false,
        depthWrite: false,
      })
    );
    const beamUnitGeo = this.trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 1, 8));
    this.alienBeamSegs = [];
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(beamUnitGeo, this.alienBeamMat);
      seg.visible = false;
      seg.renderOrder = 1;
      this.alienGroup.add(seg);
      this.alienBeamSegs.push(seg);
    }

    // 3 glowing glass wall reflection spark spheres
    const sparkGeo = this.trackGeo(new THREE.SphereGeometry(0.07, 10, 10));
    const sparkMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xe0f2fe, fog: false }));
    this.alienWallSparks = [];
    for (let i = 0; i < 3; i++) {
      const spark = new THREE.Mesh(sparkGeo, sparkMat);
      spark.visible = false;
      spark.renderOrder = 1;
      this.alienGroup.add(spark);
      this.alienWallSparks.push(spark);
    }

    this.alienImpactFlash = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.22, 14, 14)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x67e8f9,
          transparent: true,
          opacity: 0,
          fog: false,
          depthWrite: false,
        })
      )
    );
    this.alienImpactFlash.visible = false;
    this.alienImpactFlash.renderOrder = 1;
    this.alienGroup.add(this.alienImpactFlash);
  }

  private positionBeamSegment(segIndex: number, a: THREE.Vector3, b: THREE.Vector3): void {
    const seg = this.alienBeamSegs[segIndex];
    if (!seg) return;
    _segDir.subVectors(b, a);
    const len = _segDir.length();
    if (len < 0.005) {
      seg.visible = false;
      return;
    }
    seg.visible = true;
    _segMid.addVectors(a, b).multiplyScalar(0.5);
    seg.position.copy(_segMid);
    seg.scale.set(1, len, 1);
    seg.quaternion.setFromUnitVectors(_upY, _segDir.normalize());
  }

  private buildHuman(): void {
    const suitMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0x9a3412,
        emissiveIntensity: 0.32,
        roughness: 0.45,
      })
    );
    const skinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfdba74,
        roughness: 0.55,
      })
    );
    const pantsMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 })
    );
    const gloveMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );

    const torso = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.145, 0.19, 0.092)),
      suitMat
    );
    torso.position.y = 0.01;
    const head = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.084, 14, 14)),
      skinMat
    );
    head.position.y = 0.175;
    this.humanHead = head;
    const cap = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.088, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      pantsMat
    );
    cap.position.y = 0.01;
    head.add(cap);
    this.humanGroup.add(torso, head);

    const limbGeo = this.trackGeo(new THREE.CylinderGeometry(0.028, 0.024, 0.17, 8));
    const handGeo = this.trackGeo(new THREE.SphereGeometry(0.036, 8, 8));
    const bootGeo = this.trackGeo(new THREE.BoxGeometry(0.055, 0.042, 0.085));

    this.humanArmL = new THREE.Group();
    this.humanArmL.position.set(-0.098, 0.08, 0);
    const armLM = new THREE.Mesh(limbGeo, skinMat);
    armLM.position.y = -0.08;
    const fistL = new THREE.Mesh(handGeo, gloveMat);
    fistL.position.y = -0.17;
    this.humanArmL.add(armLM, fistL);

    this.humanArmR = new THREE.Group();
    this.humanArmR.position.set(0.098, 0.08, 0);
    const armRM = new THREE.Mesh(limbGeo, skinMat);
    armRM.position.y = -0.08;
    const fistR = new THREE.Mesh(handGeo, gloveMat);
    fistR.position.y = -0.17;
    this.humanArmR.add(armRM, fistR);

    this.humanLegL = new THREE.Group();
    this.humanLegL.position.set(-0.045, -0.09, 0);
    const legLM = new THREE.Mesh(limbGeo, pantsMat);
    legLM.position.y = -0.085;
    const bootL = new THREE.Mesh(bootGeo, gloveMat);
    bootL.position.set(0, -0.175, 0.02);
    this.humanLegL.add(legLM, bootL);

    this.humanLegR = new THREE.Group();
    this.humanLegR.position.set(0.045, -0.09, 0);
    const legRM = new THREE.Mesh(limbGeo, pantsMat);
    legRM.position.y = -0.085;
    const bootR = new THREE.Mesh(bootGeo, gloveMat);
    bootR.position.set(0, -0.175, 0.02);
    this.humanLegR.add(legRM, bootR);

    this.humanGroup.add(this.humanArmL, this.humanArmR, this.humanLegL, this.humanLegR);
  }

  private buildSnake(): void {
    const scaleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x047857,
        emissiveIntensity: 0.42,
        roughness: 0.28,
        metalness: 0.22,
      })
    );
    const bellyMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xca8a04,
        emissiveIntensity: 0.28,
        roughness: 0.4,
      })
    );
    const eyeMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const tongueMat = this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf43f5e }));

    // Coiled torso + cobra head looking forward
    this.snakeHeadGroup = new THREE.Group();
    this.snakeHeadGroup.position.set(0, 0.12, 0.14);

    const skull = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.078, 12, 10)),
      scaleMat
    );
    skull.scale.set(1.05, 0.78, 1.35);

    const hood = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.115, 12, 10)),
      bellyMat
    );
    hood.scale.set(1.25, 0.9, 0.35);
    hood.position.set(0, -0.05, -0.04);

    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.018, 8, 8));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.044, 0.025, 0.075);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.044, 0.025, 0.075);

    const tongue = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.012, 0.008, 0.08)),
      tongueMat
    );
    tongue.position.set(0, -0.01, 0.125);

    this.snakeHeadGroup.add(skull, hood, eyeL, eyeR, tongue);
    this.snakeGroup.add(this.snakeHeadGroup);

    // 8 articulated undulating serpent body & tail whip segments
    this.snakeBodySegs = [];
    let parent: THREE.Object3D = this.snakeGroup;
    for (let i = 0; i < 8; i++) {
      const segPivot = new THREE.Group();
      if (i === 0) {
        segPivot.position.set(0, -0.02, 0.06);
      } else {
        segPivot.position.set(0, -0.012, -0.082);
      }
      const radius = 0.068 * (1 - i * 0.09);
      const segMesh = new THREE.Mesh(
        this.trackGeo(new THREE.SphereGeometry(radius, 10, 10)),
        i % 2 === 0 ? scaleMat : bellyMat
      );
      segMesh.scale.set(1.0, 0.9, 1.3);
      segPivot.add(segMesh);
      parent.add(segPivot);
      this.snakeBodySegs.push(segPivot);
      parent = segPivot;
    }

    // Sharp tail whip tip
    this.snakeTailTip = new THREE.Group();
    this.snakeTailTip.position.set(0, 0, -0.07);
    const tipCone = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.026, 0.11, 8)),
      bellyMat
    );
    tipCone.rotation.x = -Math.PI / 2;
    this.snakeTailTip.add(tipCone);
    parent.add(this.snakeTailTip);
  }

  private buildElephant(): void {
    const hideMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        emissive: 0x334155,
        emissiveIntensity: 0.28,
        roughness: 0.65,
      })
    );
    const tuskMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3 })
    );

    const body = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.15, 14, 12)),
      hideMat
    );
    body.scale.set(0.95, 0.9, 1.25);
    const head = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.115, 12, 12)),
      hideMat
    );
    head.position.set(0, 0.06, 0.15);

    const earGeo = this.trackGeo(new THREE.BoxGeometry(0.12, 0.14, 0.025));
    this.elephantEarL = new THREE.Mesh(earGeo, hideMat);
    this.elephantEarL.position.set(-0.13, 0.07, 0.12);
    this.elephantEarR = new THREE.Mesh(earGeo, hideMat);
    this.elephantEarR.position.set(0.13, 0.07, 0.12);

    const tuskGeo = this.trackGeo(new THREE.ConeGeometry(0.018, 0.11, 6));
    const tuskL = new THREE.Mesh(tuskGeo, tuskMat);
    tuskL.position.set(-0.045, 0, 0.26);
    tuskL.rotation.x = Math.PI * 0.38;
    const tuskR = new THREE.Mesh(tuskGeo, tuskMat);
    tuskR.position.set(0.045, 0, 0.26);
    tuskR.rotation.x = Math.PI * 0.38;

    this.elephantTrunk = new THREE.Group();
    this.elephantTrunk.position.set(0, 0.02, 0.25);
    const trunkMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.026, 0.016, 0.18, 8)),
      hideMat
    );
    trunkMesh.position.set(0, -0.06, 0.03);
    trunkMesh.rotation.x = -0.3;
    this.elephantTrunk.add(trunkMesh);

    const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.038, 0.034, 0.14, 8));
    const legOffsets: Array<[number, number, number]> = [
      [-0.08, -0.14, 0.09],
      [0.08, -0.14, 0.09],
      [-0.08, -0.14, -0.09],
      [0.08, -0.14, -0.09],
    ];
    this.elephantLegs = legOffsets.map(([x, y, z]) => {
      const l = new THREE.Mesh(legGeo, hideMat);
      l.position.set(x, y, z);
      this.elephantGroup.add(l);
      return l;
    });

    this.elephantGroup.add(
      body,
      head,
      this.elephantEarL,
      this.elephantEarR,
      tuskL,
      tuskR,
      this.elephantTrunk
    );
  }

  private buildPlanet(): void {
    const pTex = this.createInteriorPlanetTexture();
    const planetMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: pTex,
        color: 0xffffff,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.14,
      })
    );
    this.planetSphere = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.195, 22, 20)),
      planetMat
    );
    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    this.planetRing = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.24, 0.37, 40)),
      ringMat
    );
    this.planetRing.rotation.x = Math.PI * 0.42;
    this.planetRing.rotation.y = 0.28;

    const moonMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85, metalness: 0.05 })
    );
    this.moon1 = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.044, 12, 10)),
      moonMat
    );
    this.moon2 = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.034, 12, 10)),
      moonMat
    );
    this.planetGroup.add(this.planetSphere, this.planetRing, this.moon1, this.moon2);
  }

  private buildGlassShards(): void {
    const shardGeo = this.trackGeo(new THREE.TetrahedronGeometry(0.105, 0));
    const shardMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.32,
        roughness: 0.04,
        metalness: 0.12,
        transparent: true,
        opacity: 0.82,
      })
    );
    this.shardsMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
    this.shardsMesh.visible = false;
    this.shardsMesh.frustumCulled = false;

    for (let i = 0; i < SHARD_COUNT; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / SHARD_COUNT);
      const theta = i * 2.39996;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi) + 0.35,
        Math.sin(phi) * Math.sin(theta)
      ).normalize();

      this.shardData.push({
        pos: dir.clone().multiplyScalar(0.55),
        vel: dir.clone().multiplyScalar(3.0 + (i % 5) * 0.5),
        rot: new THREE.Euler(i * 0.4, i * 0.7, 0),
        spin: new THREE.Vector3(5 + (i % 3) * 2.5, 6, -4),
        scale: 0.75 + (i % 4) * 0.25,
      });
    }
    this.group.add(this.shardsMesh);
  }

  private applyFadeOpacity(alpha: number): void {
    const clamped = Math.max(0, Math.min(1, alpha));
    if (Math.abs(clamped - this.fadeOpacity) < 0.001 && this.fadeOpacity !== 1) {
      return;
    }
    this.fadeOpacity = clamped;
    const isFading = this.fadeOpacity < 0.999;
    for (const entry of this.materialBaseStates) {
      if (entry.mat === this.wallImpactMat) continue;
      if (isFading) {
        if (!entry.mat.transparent) {
          entry.mat.transparent = true;
          entry.mat.needsUpdate = true;
        }
        entry.mat.opacity = entry.opacity * this.fadeOpacity;
      } else {
        if (entry.mat.transparent !== entry.transparent) {
          entry.mat.transparent = entry.transparent;
          entry.mat.needsUpdate = true;
        }
        entry.mat.opacity = entry.opacity;
      }
    }
    this.occupantPivot.visible = !this.escaped || this.fadeOpacity > 0.01;
  }

  public setOccupant(occupant: GlassOccupantType): void {
    this.activeOccupant = occupant;
    this.alienGroup.visible = occupant === 'alien';
    this.humanGroup.visible = occupant === 'human';
    this.snakeGroup.visible = occupant === 'snake';
    this.elephantGroup.visible = occupant === 'elephant';
    this.planetGroup.visible = occupant === 'planet';
    if (!this.escaped) {
      this.applyFadeOpacity(1);
    }
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public hasGlassBrokenOut(): boolean {
    return this.escaped;
  }

  public triggerSolveEscape(): void {
    if (this.escaped) return;
    this.escaped = true;
    this.escapeElapsed = 0;
    this.escapeStartMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.fadeOpacity = 1;
    this.shardBurstInitialized = true;
    const shardMat = this.shardsMesh.material as THREE.MeshPhysicalMaterial;
    shardMat.opacity = 0.88;
    for (let i = 0; i < this.shardData.length; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / SHARD_COUNT);
      const theta = i * 2.39996;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi) + 0.35,
        Math.sin(phi) * Math.sin(theta)
      ).normalize();
      this.shardData[i].pos.copy(dir).multiplyScalar(0.85);
      this.shardData[i].vel.copy(dir).multiplyScalar(3.4 + (i % 5) * 0.55);
      this.shardData[i].rot.set(i * 0.4, i * 0.7, 0);
    }
    this.shardsMesh.visible = true;
    this.wallImpactRing.visible = false;
    this.occupantPivot.visible = true;
    this.alienGun.visible = false;
    for (const seg of this.alienBeamSegs) seg.visible = false;
    for (const sp of this.alienWallSparks) sp.visible = false;
    this.alienImpactFlash.visible = false;
    for (const entry of this.materialBaseStates) {
      if (entry.mat === this.wallImpactMat) continue;
      if (!entry.mat.transparent) {
        entry.mat.transparent = true;
        entry.mat.needsUpdate = true;
      }
    }
  }

  public resetContained(): void {
    this.escaped = false;
    this.escapeElapsed = 0;
    this.escapeStartMs = 0;
    this.shardBurstInitialized = false;
    this.shardsMesh.visible = false;
    this.wallImpactRing.visible = false;
    this.occupantPivot.visible = true;
    this.occupantPivot.position.set(0, 0, 0);
    this.occupantPivot.rotation.set(0, 0, 0);
    this.occupantPivot.scale.setScalar(1.16);
    this.alienRoot.position.set(0, 0, 0);
    this.alienRoot.rotation.set(0, 0, 0);
    this.humanGroup.position.set(0, 0, 0);
    this.humanGroup.rotation.set(0, 0, 0);
    this.snakeGroup.position.set(0, 0, 0);
    this.snakeGroup.rotation.set(0, 0, 0);
    this.elephantGroup.position.set(0, 0, 0);
    this.elephantGroup.rotation.set(0, 0, 0);
    this.planetGroup.position.set(0, 0, 0);
    this.planetGroup.rotation.set(0, 0, 0);
    this.planetGroup.scale.setScalar(1);
    this.applyFadeOpacity(1);
  }

  public getDebugState(): GlassInteriorDebugState {
    return {
      occupant: this.activeOccupant,
      alienPhase: this.alienPhase,
      escaped: this.escaped,
      goodbyeActive: this.escaped,
      fadeOpacity: Number(this.fadeOpacity.toFixed(3)),
      glassBrokenOut: this.escaped,
      shardCount: SHARD_COUNT,
    };
  }

  public update(dt: number, elapsedSec: number, isScrambled: boolean): void {
    if (!this.group.visible) return;

    this.wallImpactRing.visible = false;

    if (this.escaped) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const wallElapsedSec = this.escapeStartMs > 0 ? (nowMs - this.escapeStartMs) / 1000 : 0;
      this.escapeElapsed = Math.max(this.escapeElapsed + dt, wallElapsedSec);
      const t = this.escapeElapsed;
      const wave = Math.sin(t * 9.5);
      const gentleFloat = Math.min(1, t / 2.2) * 0.14;
      this.occupantPivot.position.set(0, gentleFloat, 0);
      this.occupantPivot.rotation.y *= Math.max(0, 1 - dt * 5);

      if (t < 1.85) {
        this.shardsMesh.visible = true;
        const shardMat = this.shardsMesh.material as THREE.MeshPhysicalMaterial;
        shardMat.opacity = Math.max(0, 0.88 * (1 - t / 1.85));
        const drag = Math.max(0.75, 1 - dt * 0.85);
        for (let i = 0; i < this.shardData.length; i++) {
          const sd = this.shardData[i];
          sd.pos.addScaledVector(sd.vel, dt);
          sd.vel.y -= 3.6 * dt;
          sd.vel.multiplyScalar(drag);
          sd.rot.x += sd.spin.x * dt;
          sd.rot.y += sd.spin.y * dt;
          sd.rot.z += sd.spin.z * dt;
          _shardDummy.position.copy(sd.pos);
          _shardDummy.rotation.copy(sd.rot);
          _shardDummy.scale.setScalar(sd.scale);
          _shardDummy.updateMatrix();
          this.shardsMesh.setMatrixAt(i, _shardDummy.matrix);
        }
        this.shardsMesh.instanceMatrix.needsUpdate = true;
      } else {
        this.shardsMesh.visible = false;
      }

      if (this.activeOccupant === 'alien') {
        this.alienRoot.position.set(0, 0, 0);
        this.alienRoot.rotation.set(0, Math.sin(t * 1.5) * 0.1, 0);
        this.alienGun.visible = false;
        this.alienArmR.rotation.set(-2.55, 0.1, 0.36 + wave * 0.48);
        this.alienArmL.rotation.set(-0.25, 0, -0.32);
        this.alienHead.rotation.set(0.06, Math.sin(t * 3.0) * 0.12, wave * 0.08);
      } else if (this.activeOccupant === 'human') {
        this.humanGroup.position.set(0, 0, 0);
        this.humanGroup.rotation.y = Math.sin(t * 1.5) * 0.1;
        this.humanArmR.rotation.set(-2.5, 0.1, 0.38 + wave * 0.5);
        this.humanArmL.rotation.set(-0.2, 0, -0.22);
        this.humanLegL.rotation.set(0, 0, 0);
        this.humanLegR.rotation.set(0, 0, 0);
        this.humanHead.rotation.set(0.05, Math.sin(t * 3.0) * 0.12, wave * 0.08);
      } else if (this.activeOccupant === 'snake') {
        this.snakeGroup.rotation.y = wave * 0.28;
        this.snakeGroup.position.y = 0.04;
        this.snakeHeadGroup.rotation.set(-0.08, wave * 0.42, wave * 0.15);
        for (let i = 0; i < this.snakeBodySegs.length; i++) {
          this.snakeBodySegs[i].rotation.y = Math.sin(t * 4 - i * 0.45) * 0.18;
        }
      } else if (this.activeOccupant === 'elephant') {
        this.elephantGroup.position.set(0, 0, 0);
        this.elephantGroup.rotation.y = Math.sin(t * 1.6) * 0.12;
        this.elephantTrunk.rotation.set(-1.05, 0, wave * 0.45);
        this.elephantEarL.rotation.y = 0.35 + Math.sin(t * 5) * 0.24;
        this.elephantEarR.rotation.y = -0.35 - Math.sin(t * 5) * 0.24;
      } else if (this.activeOccupant === 'planet') {
        this.planetSphere.rotation.y += dt * 1.1;
        this.planetRing.rotation.z += dt * 0.6;
        this.planetGroup.rotation.z = wave * 0.08;
      }

      const fadeProgress = Math.min(
        1,
        Math.max(0, (t - GOODBYE_WAVE_HOLD_SEC) / GOODBYE_FADE_DURATION_SEC)
      );
      this.applyFadeOpacity(1 - fadeProgress);
      if (this.fadeOpacity <= 0.01) {
        this.occupantPivot.visible = false;
      }
      return;
    }

    const intensity = isScrambled ? 1 : 0.22;

    if (this.activeOccupant === 'alien') {
      for (const seg of this.alienBeamSegs) seg.visible = false;
      for (const sp of this.alienWallSparks) sp.visible = false;
      this.alienImpactFlash.visible = false;

      if (!isScrambled) {
        this.alienPhase = 'hand_on_head_think';
        this.alienRoot.position.set(0, Math.sin(elapsedSec * 2) * 0.04, 0);
        this.alienRoot.rotation.set(0, Math.sin(elapsedSec * 0.8) * 0.3, 0);
        this.alienArmR.rotation.set(-0.2, 0, 0.25);
        this.alienArmL.rotation.set(-0.2, 0, -0.25);
        this.alienHead.rotation.set(0, 0, 0);
        this.alienGun.visible = false;
      } else {
        // 6.8s loop: Draw gun from pocket -> Shoot multi-bounce laser -> Self-hit knock-down -> Stand up -> Hand on head thinking
        const t = elapsedSec % 6.8;
        this.alienGun.visible = t < 3.95;

        if (t < 1.15) {
          this.alienPhase = 'pull_gun';
          const p = t / 1.15;
          this.alienRoot.position.set(0, 0, 0);
          this.alienRoot.rotation.set(0, -0.3 + p * 0.42, 0);

          if (p < 0.45) {
            // Reach down to right hip pocket and draw out sci-fi gun
            const drawP = p / 0.45;
            this.alienArmR.rotation.set(0.2 - drawP * 0.35, 0, 0.12);
            this.alienGun.scale.setScalar(0.35 + drawP * 0.65);
            this.alienGun.position.set(0.012, -0.155, 0.01 + drawP * 0.045);
          } else {
            // Raise sci-fi blaster forward toward inner glass wall
            const aimP = (p - 0.45) / 0.55;
            this.alienArmR.rotation.set(-0.15 - aimP * 1.32, 0, 0.16);
            this.alienGun.scale.setScalar(1);
            this.alienGun.position.set(0.012, -0.155, 0.055);
          }
          this.alienArmL.rotation.set(0.15, 0, -0.32);
          this.alienHead.rotation.set(-0.08 * p, 0, 0);
        } else if (t < 2.75) {
          this.alienPhase = 'shoot_bounce';
          const bt = t - 1.15;
          const totalDur = 1.6;
          this.alienRoot.position.set(0, 0, 0);
          this.alienRoot.rotation.set(0, 0.12, 0);
          this.alienArmR.rotation.set(-1.47, 0, 0.16);
          this.alienGun.scale.setScalar(1);
          this.alienGun.position.set(0.012, -0.155, 0.055);
          this.alienBeamMat.opacity = 0.8 + 0.2 * Math.sin(bt * 38);

          // Muzzle -> Inner Glass Wall 1 (+X) -> Inner Glass Wall 2 (-X) -> Inner Glass Wall 3 (-Z/+Y) -> Alien Torso!
          const p0 = this.beamPoints[0].set(0.13, 0.05, 0.19);
          const p1 = this.beamPoints[1].set(CHAMBER_HALF, 0.22, 0.34);
          const p2 = this.beamPoints[2].set(-CHAMBER_HALF, 0.36, -0.22);
          const p3 = this.beamPoints[3].set(0.26, -CHAMBER_HALF + 0.09, -CHAMBER_HALF);
          const p4 = this.beamPoints[4].set(0, 0.03, 0.03);

          // Fast propagation so all 4 reflected beam legs glow boldly across the glass walls before impact
          const prog = Math.min(1, bt / (totalDur * 0.42));
          const segProgress = prog * 4;

          const drawSeg = (idx: number, from: THREE.Vector3, to: THREE.Vector3) => {
            const localFrac = Math.min(1, Math.max(0, segProgress - idx));
            if (localFrac <= 0.01) {
              this.alienBeamSegs[idx].visible = false;
              return;
            }
            _vecTmpEnd.lerpVectors(from, to, localFrac);
            this.positionBeamSegment(idx, from, _vecTmpEnd);
          };

          drawSeg(0, p0, p1);
          drawSeg(1, p1, p2);
          drawSeg(2, p2, p3);
          drawSeg(3, p3, p4);

          if (segProgress >= 1) {
            this.alienWallSparks[0].visible = true;
            this.alienWallSparks[0].position.copy(p1);
          }
          if (segProgress >= 2) {
            this.alienWallSparks[1].visible = true;
            this.alienWallSparks[1].position.copy(p2);
          }
          if (segProgress >= 3) {
            this.alienWallSparks[2].visible = true;
            this.alienWallSparks[2].position.copy(p3);
          }

          if (prog >= 0.94) {
            this.alienImpactFlash.visible = true;
            this.alienImpactFlash.position.copy(p4);
            (this.alienImpactFlash.material as THREE.MeshBasicMaterial).opacity =
              0.72 + 0.24 * Math.sin(bt * 35);
          }
        } else if (t < 3.95) {
          this.alienPhase = 'knocked_down';
          const fallP = Math.min(1, (t - 2.75) / 0.36);
          // Alien falls flat backward onto glass floor
          this.alienRoot.rotation.set(-fallP * Math.PI * 0.47, 0, fallP * 0.24);
          this.alienRoot.position.set(0, -fallP * 0.25, -fallP * 0.14);
          this.alienArmR.rotation.set(-0.5, 0, 1.05);
          this.alienArmL.rotation.set(-0.4, 0, -1.05);
        } else if (t < 4.95) {
          this.alienPhase = 'stand_up';
          const standP = (t - 3.95) / 1.0;
          const inv = 1 - standP;
          this.alienRoot.rotation.set(-inv * Math.PI * 0.47, 0, inv * 0.24);
          this.alienRoot.position.set(0, -inv * 0.25, -inv * 0.14);
          this.alienArmR.rotation.set(-0.3, 0, 0.4 * inv);
          this.alienArmL.rotation.set(-0.3, 0, -0.4 * inv);
        } else {
          this.alienPhase = 'hand_on_head_think';
          const thinkT = t - 4.95;
          this.alienRoot.position.set(0, 0, 0);
          this.alienRoot.rotation.set(0, Math.sin(thinkT * 2.1) * 0.24, 0);
          // Right hand pressed squarely onto forehead/head while thinking what to do!
          this.alienArmR.rotation.set(-2.68, 0.12, 0.52);
          this.alienArmL.rotation.set(0.22, 0, -0.35);
          this.alienHead.rotation.set(
            0.14,
            Math.sin(thinkT * 3.0) * 0.24,
            Math.sin(thinkT * 2.3) * 0.18
          );
        }
      }
      return;
    }

    if (this.activeOccupant === 'human') {
      if (!isScrambled) {
        this.humanGroup.rotation.y = Math.sin(elapsedSec * 0.9) * 0.35;
        this.humanGroup.position.set(0, Math.sin(elapsedSec * 2) * 0.03, 0);
        this.humanArmL.rotation.set(-0.2, 0, -0.15);
        this.humanArmR.rotation.set(-0.2, 0, 0.15);
        this.humanLegL.rotation.set(0, 0, 0);
        this.humanLegR.rotation.set(0, 0, 0);
        this.humanHead.rotation.set(0, 0, 0);
        return;
      }

      // 4.4s loop: Fist punches & foot kicks hitting glass walls + helpless shake
      const loopT = elapsedSec % 4.4;
      if (loopT < 3.4) {
        const punch = Math.sin(elapsedSec * 11.0);
        const kick = Math.cos(elapsedSec * 7.2);
        this.humanGroup.rotation.y = Math.sin(elapsedSec * 1.5) * 0.55;
        this.humanArmL.rotation.set(-1.4 + punch * 0.72, 0, -0.18);
        this.humanArmR.rotation.set(-1.4 - punch * 0.72, 0, 0.18);
        this.humanLegL.rotation.set(kick > 0.2 ? -kick * 1.2 : 0.1, 0, 0);
        this.humanLegR.rotation.set(kick < -0.2 ? kick * 1.2 : 0.1, 0, 0);
        this.humanGroup.position.z = Math.max(Math.abs(punch), Math.abs(kick)) * 0.2;
        this.humanGroup.position.y = Math.abs(Math.sin(elapsedSec * 5.5)) * 0.05;
        this.humanHead.rotation.set(0, Math.sin(elapsedSec * 4) * 0.15, 0);

        const impact = Math.max(0, Math.max(Math.abs(punch), Math.abs(kick)) - 0.72) * 3.2;
        if (impact > 0.08) {
          this.showWallImpact(0, 0, 1, Math.sin(elapsedSec * 3) * 0.14, kick > 0.5 ? -0.12 : 0.08, impact);
        }
      } else {
        // Brief helpless "why won't it break?!" arms spread & head shake
        const ht = loopT - 3.4;
        this.humanGroup.position.set(0, 0, 0);
        this.humanGroup.rotation.y = 0;
        this.humanArmL.rotation.set(-0.6, 0, -0.85);
        this.humanArmR.rotation.set(-0.6, 0, 0.85);
        this.humanLegL.rotation.set(0, 0, 0);
        this.humanLegR.rotation.set(0, 0, 0);
        this.humanHead.rotation.set(0.1, Math.sin(ht * 12) * 0.32, 0);
      }
      return;
    }

    if (this.activeOccupant === 'snake') {
      // Serpent coils & whips its tail sharply against the glass walls
      this.snakeGroup.rotation.y = Math.sin(elapsedSec * (isScrambled ? 2.2 : 0.6)) * 0.9;
      this.snakeGroup.position.y = Math.sin(elapsedSec * 3.4) * 0.05 * intensity;
      this.snakeHeadGroup.rotation.y = Math.sin(elapsedSec * 4.5) * 0.35 * intensity;
      this.snakeHeadGroup.rotation.x = Math.sin(elapsedSec * 5.5) * 0.16 * intensity;

      const whipWave = Math.sin(elapsedSec * (isScrambled ? 12.5 : 3.6));
      for (let i = 0; i < this.snakeBodySegs.length; i++) {
        const phase = elapsedSec * (isScrambled ? 11.5 : 3.6) - i * 0.55;
        this.snakeBodySegs[i].rotation.y = Math.sin(phase) * (0.34 + i * 0.04) * intensity;
        this.snakeBodySegs[i].rotation.x = Math.cos(phase * 0.8) * 0.08 * intensity;
      }
      this.snakeTailTip.rotation.y = whipWave * 0.65 * intensity;

      if (isScrambled && Math.abs(whipWave) > 0.85) {
        const hitX = whipWave > 0 ? 1 : -1;
        this.showWallImpact(hitX, 0, 0, -0.04, 0.04, (Math.abs(whipWave) - 0.85) * 5.5);
      }
      return;
    }

    if (this.activeOccupant === 'elephant') {
      const charge = Math.max(0, Math.sin(elapsedSec * 3.4));
      this.elephantGroup.rotation.y = Math.sin(elapsedSec * 1.1) * 0.65;
      this.elephantGroup.position.z = (charge * 0.2 - 0.05) * intensity;
      this.elephantGroup.position.y = Math.abs(Math.sin(elapsedSec * 6.4)) * 0.04 * intensity;
      this.elephantTrunk.rotation.x = Math.sin(elapsedSec * 7.5) * 0.55 * intensity;
      this.elephantEarL.rotation.y = 0.25 + Math.sin(elapsedSec * 6) * 0.28;
      this.elephantEarR.rotation.y = -0.25 - Math.sin(elapsedSec * 6) * 0.28;
      for (let i = 0; i < this.elephantLegs.length; i++) {
        this.elephantLegs[i].rotation.x =
          Math.sin(elapsedSec * 8 + i * Math.PI * 0.5) * 0.38 * intensity;
      }
      if (isScrambled && charge > 0.82) {
        this.showWallImpact(0, 0, 1, 0, 0.04, (charge - 0.82) * 5.0);
      }
      return;
    }

    if (this.activeOccupant === 'planet') {
      this.planetSphere.rotation.y += dt * (isScrambled ? 1.4 : 0.65);
      this.planetRing.rotation.z += dt * (isScrambled ? 1.0 : 0.45);
      const pulseScale = isScrambled ? 1 + Math.sin(elapsedSec * 5.5) * 0.07 : 1;
      this.planetGroup.scale.setScalar(pulseScale);
      this.moon1.position.set(
        Math.cos(elapsedSec * 1.9) * 0.34,
        Math.sin(elapsedSec * 1.9) * 0.09,
        Math.sin(elapsedSec * 1.9) * 0.34
      );
      this.moon2.position.set(
        Math.cos(-elapsedSec * 2.6 + 1.5) * 0.29,
        Math.cos(elapsedSec * 2.2) * 0.14,
        Math.sin(-elapsedSec * 2.6 + 1.5) * 0.29
      );
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
  }
}

const _vecTmpEnd = new THREE.Vector3();
