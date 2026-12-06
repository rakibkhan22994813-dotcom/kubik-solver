import * as THREE from 'three';

export interface FingerRig {
  base: THREE.Group;
  mid: THREE.Group;
  tip: THREE.Group;
  restCurl: [number, number, number]; // [MCP, PIP, DIP] flexion magnitude
  targetCurl: [number, number, number];
  restSpread: number;
  targetSpread: number;
}

export interface ArticulatedHand {
  root: THREE.Group;
  wrist: THREE.Group;
  fingers: FingerRig[]; // [thumb, index, middle, ring, pinky]
  side: 'L' | 'R';
  homePos: THREE.Vector3;
  homeQuat: THREE.Quaternion;
  currentPos: THREE.Vector3;
  currentQuat: THREE.Quaternion;
  targetPos: THREE.Vector3;
  targetQuat: THREE.Quaternion;
}

export interface ActiveHandMovePlan {
  handSide: 'L' | 'R' | 'BOTH';
  mode:
    | 'wrist-turn'
    | 'index-flick'
    | 'double-index-middle'
    | 'ring-flick'
    | 'thumb-front'
    | 'pinch-arc';
  activeSide: 'L' | 'R';
  axisVec: THREE.Vector3;
  angle: number;
  surfaceRadius: number;
  turnDuration: number;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  supportPos: THREE.Vector3;
  supportQuat: THREE.Quaternion;
}

const HAND_SCALE = 2.3;

const _qRot = new THREE.Quaternion();
const _qTwist = new THREE.Quaternion();
const _qPitch = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _qRoll = new THREE.Quaternion();
const _qTilt = new THREE.Quaternion();
const _eulerTilt = new THREE.Euler(0, 0, 0, 'YXZ');
const _xAxis = new THREE.Vector3(1, 0, 0);
const _yAxis = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _vScratch = new THREE.Vector3();
const _vRim = new THREE.Vector3();
const _vTangent = new THREE.Vector3();

/**
 * Orients the hand so palm (-Y local) cradles the puzzle side (-sign*X),
 * forearm angles downward and back toward the player's lower-left / lower-right corners,
 * and curved fingertips (-Z) wrap naturally onto the active layer edges.
 */
function makeHandQuat(
  sign: number,
  pitch: number = -0.2,
  yawOutward: number = 0.36,
  rollOffset: number = 0
): THREE.Quaternion {
  _qRoll.setFromAxisAngle(_zAxis, -sign * (Math.PI / 2) + rollOffset);
  _qYaw.setFromAxisAngle(_yAxis, sign * yawOutward);
  _qPitch.setFromAxisAngle(_xAxis, pitch);
  return new THREE.Quaternion().copy(_qPitch).multiply(_qYaw).multiply(_qRoll);
}

/**
 * Keeps palm and forearm outside the puzzle hull while letting jointed fingertips
 * hug the outer corners & slice edges closely like real speedcubing hands.
 */
function enforceHullClearance(pos: THREE.Vector3, r: number, sideSign: number) {
  const minLateral = r + 0.24;
  const minRadial = r + 0.36;

  if (pos.x * sideSign < r * 0.46) {
    pos.x = sideSign * (r * 0.46);
  }
  if (Math.abs(pos.x) < minLateral && Math.abs(pos.y) < minLateral && pos.z > 0) {
    pos.x = sideSign * minLateral;
  }
  if (pos.z > r + 0.46) {
    pos.z = r + 0.46;
  }
  if (pos.z < -0.42) {
    pos.z = -0.42;
  }

  const len = pos.length();
  if (len < minRadial && len > 0.001) {
    pos.multiplyScalar(minRadial / len);
  }
}

function computeHomePos(r: number, sign: number, out: THREE.Vector3) {
  out.set(sign * (r + 0.42), -0.22, 0.24);
  enforceHullClearance(out, r, sign);
}

/**
 * Builds an articulated 5-finger human hand rig (thumb + index + middle + ring + pinky)
 * with anatomical knuckle spheres (MCP, PIP, DIP), palm pads, wrist band, and fingernails.
 * All materials support smooth opacity fading for gradual post-scramble vanish.
 */
function buildSingleHand(
  side: 'L' | 'R',
  accentColor: number,
  fadeMats: Array<{ mat: THREE.Material; baseOpacity: number }>
): ArticulatedHand {
  const sign = side === 'R' ? 1 : -1;
  const root = new THREE.Group();
  const wrist = new THREE.Group();
  wrist.scale.setScalar(HAND_SCALE);
  root.add(wrist);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd99f7d,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.18,
    transparent: true,
    opacity: 1,
  });
  const palmCreaseMat = new THREE.MeshStandardMaterial({
    color: 0xc28362,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.15,
    transparent: true,
    opacity: 1,
  });
  const nailMat = new THREE.MeshStandardMaterial({
    color: 0xf6e2d6,
    roughness: 0.36,
    metalness: 0.04,
    envMapIntensity: 0.22,
    transparent: true,
    opacity: 1,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x162033,
    roughness: 0.84,
    metalness: 0.06,
    envMapIntensity: 0.14,
    transparent: true,
    opacity: 1,
  });
  const accentBandMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.34,
    roughness: 0.42,
    metalness: 0.2,
    transparent: true,
    opacity: 1,
  });

  fadeMats.push(
    { mat: skinMat, baseOpacity: 1 },
    { mat: palmCreaseMat, baseOpacity: 1 },
    { mat: nailMat, baseOpacity: 1 },
    { mat: sleeveMat, baseOpacity: 1 },
    { mat: accentBandMat, baseOpacity: 1 }
  );

  // 1. Forearm sleeve extending back-downward toward player
  const forearmGeo = new THREE.CylinderGeometry(0.105, 0.128, 0.38, 16);
  const forearm = new THREE.Mesh(forearmGeo, sleeveMat);
  forearm.rotation.x = Math.PI / 2;
  forearm.position.set(0, 0.005, 0.37);
  wrist.add(forearm);

  // 2. Slim wrist band
  const bandGeo = new THREE.TorusGeometry(0.108, 0.012, 10, 24);
  const band = new THREE.Mesh(bandGeo, accentBandMat);
  band.position.set(0, 0.005, 0.18);
  wrist.add(band);

  // 3. Wrist skin transition
  const wristBridgeGeo = new THREE.CapsuleGeometry(0.096, 0.088, 6, 12);
  const wristBridge = new THREE.Mesh(wristBridgeGeo, skinMat);
  wristBridge.rotation.x = Math.PI / 2;
  wristBridge.scale.set(1.16, 0.72, 1.0);
  wristBridge.position.set(0, 0, 0.1);
  wrist.add(wristBridge);

  // 4. Sculpted human palm
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.128, -0.02);
  palmShape.lineTo(0.128, -0.02);
  palmShape.lineTo(0.165, 0.24);
  palmShape.quadraticCurveTo(0, 0.275, -0.165, 0.24);
  palmShape.closePath();

  const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.016,
    bevelSegments: 3,
  });
  palmGeo.translate(0, 0, -0.03);
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.rotation.x = -Math.PI / 2;
  palm.position.set(0, 0, 0.035);
  wrist.add(palm);

  // 5. Thenar thumb muscle pad on inner palm
  const thenarGeo = new THREE.SphereGeometry(0.075, 12, 10);
  const thenar = new THREE.Mesh(thenarGeo, palmCreaseMat);
  thenar.scale.set(0.85, 0.62, 1.3);
  thenar.position.set(-sign * 0.095, -0.022, -0.062);
  wrist.add(thenar);

  // 6-10. Opposable Thumb + 4 Three-Segment Fingers matching real speedcubing home grip
  // Thumb anchors gently forward; index stays lightly poised near top-back corner;
  // middle braces upper-back; ring sits near bottom-back; pinky tucks comfortably.
  const fingers: FingerRig[] = [];
  const fingerSpecs = [
    {
      name: 'thumb',
      x: -sign * 0.138,
      y: -0.018,
      z: -0.056,
      yaw: sign * 0.42,
      roll: sign * 0.62,
      r: [0.034, 0.03, 0.027] as [number, number, number],
      len: [0.114, 0.094, 0.078] as [number, number, number],
      restCurl: [0.36, 0.42, 0.28] as [number, number, number],
    },
    {
      name: 'index',
      x: -sign * 0.12,
      y: 0.01,
      z: -0.22,
      yaw: sign * 0.07,
      roll: 0,
      r: [0.031, 0.027, 0.024] as [number, number, number],
      len: [0.15, 0.112, 0.086] as [number, number, number],
      restCurl: [0.22, 0.36, 0.28] as [number, number, number],
    },
    {
      name: 'middle',
      x: -sign * 0.04,
      y: 0.012,
      z: -0.232,
      yaw: 0,
      roll: 0,
      r: [0.032, 0.028, 0.025] as [number, number, number],
      len: [0.162, 0.12, 0.092] as [number, number, number],
      restCurl: [0.34, 0.46, 0.34] as [number, number, number],
    },
    {
      name: 'ring',
      x: sign * 0.042,
      y: 0.008,
      z: -0.224,
      yaw: -sign * 0.04,
      roll: 0,
      r: [0.03, 0.026, 0.023] as [number, number, number],
      len: [0.148, 0.11, 0.084] as [number, number, number],
      restCurl: [0.38, 0.5, 0.36] as [number, number, number],
    },
    {
      name: 'pinky',
      x: sign * 0.12,
      y: 0.0,
      z: -0.202,
      yaw: -sign * 0.09,
      roll: 0,
      r: [0.026, 0.023, 0.02] as [number, number, number],
      len: [0.118, 0.086, 0.072] as [number, number, number],
      restCurl: [0.46, 0.58, 0.42] as [number, number, number],
    },
  ];

  for (const spec of fingerSpecs) {
    const base = new THREE.Group();
    base.position.set(spec.x, spec.y, spec.z);
    base.rotation.y = spec.yaw;
    base.rotation.z = spec.roll;
    base.rotation.x = -spec.restCurl[0];

    const mcpJoint = new THREE.Mesh(new THREE.SphereGeometry(spec.r[0] * 1.06, 10, 8), skinMat);
    base.add(mcpJoint);

    const p1Geo = new THREE.CapsuleGeometry(spec.r[0], spec.len[0], 5, 10);
    const p1 = new THREE.Mesh(p1Geo, skinMat);
    p1.rotation.x = Math.PI / 2;
    p1.position.z = -spec.len[0] * 0.55;
    base.add(p1);

    const mid = new THREE.Group();
    mid.position.z = -spec.len[0] * 1.05;
    mid.rotation.x = -spec.restCurl[1];

    const pipJoint = new THREE.Mesh(new THREE.SphereGeometry(spec.r[1] * 1.05, 10, 8), palmCreaseMat);
    mid.add(pipJoint);

    const p2Geo = new THREE.CapsuleGeometry(spec.r[1], spec.len[1], 5, 10);
    const p2 = new THREE.Mesh(p2Geo, skinMat);
    p2.rotation.x = Math.PI / 2;
    p2.position.z = -spec.len[1] * 0.55;
    mid.add(p2);

    const tip = new THREE.Group();
    tip.position.z = -spec.len[1] * 1.05;
    tip.rotation.x = -spec.restCurl[2];

    const dipJoint = new THREE.Mesh(new THREE.SphereGeometry(spec.r[2] * 1.04, 10, 8), palmCreaseMat);
    tip.add(dipJoint);

    const p3Geo = new THREE.CapsuleGeometry(spec.r[2], spec.len[2], 5, 10);
    const p3 = new THREE.Mesh(p3Geo, palmCreaseMat);
    p3.rotation.x = Math.PI / 2;
    p3.position.z = -spec.len[2] * 0.52;
    tip.add(p3);

    const nailGeo = new THREE.BoxGeometry(spec.r[2] * 1.12, 0.01, spec.len[2] * 0.54);
    const nail = new THREE.Mesh(nailGeo, nailMat);
    nail.position.set(0, spec.r[2] * 0.85, -spec.len[2] * 0.64);
    tip.add(nail);

    mid.add(tip);
    base.add(mid);
    wrist.add(base);

    fingers.push({
      base,
      mid,
      tip,
      restCurl: [...spec.restCurl],
      targetCurl: [...spec.restCurl],
      restSpread: spec.yaw,
      targetSpread: spec.yaw,
    });
  }

  const homePos = new THREE.Vector3();
  computeHomePos(1.14, sign, homePos);
  const homeQuat = makeHandQuat(sign, -0.2, 0.36);

  root.position.copy(homePos);
  root.quaternion.copy(homeQuat);

  return {
    root,
    wrist,
    fingers,
    side,
    homePos,
    homeQuat,
    currentPos: homePos.clone(),
    currentQuat: homeQuat.clone(),
    targetPos: homePos.clone(),
    targetQuat: homeQuat.clone(),
  };
}

export class TwoHandRig {
  public group: THREE.Group;
  public left: ArticulatedHand;
  public right: ArticulatedHand;
  private activeMode: boolean = false;
  private accentMats: THREE.MeshStandardMaterial[] = [];
  private fadeMats: Array<{ mat: THREE.Material; baseOpacity: number }> = [];
  private activePlan: ActiveHandMovePlan | null = null;
  private fadeState: 'hidden' | 'entering' | 'visible' | 'fadingOut' = 'hidden';
  private fadeOpacity: number = 0;
  private targetCubePos = new THREE.Vector3();
  private currentCubePos = new THREE.Vector3();
  private targetCubeQuat = new THREE.Quaternion();
  private currentCubeQuat = new THREE.Quaternion();

  constructor(accentColor: number = 0x06b6d4) {
    this.group = new THREE.Group();
    this.left = buildSingleHand('L', accentColor, this.fadeMats);
    this.right = buildSingleHand('R', accentColor, this.fadeMats);
    this.group.add(this.left.root);
    this.group.add(this.right.root);

    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        if (m.emissive && m.emissive.getHex() !== 0 && !this.accentMats.includes(m)) {
          this.accentMats.push(m);
        }
      }
    });

    this.applyOpacity(0);
    this.group.visible = false;
  }

  private applyOpacity(alpha: number) {
    const clamped = THREE.MathUtils.clamp(alpha, 0, 1);
    this.fadeOpacity = clamped;
    for (const entry of this.fadeMats) {
      entry.mat.opacity = entry.baseOpacity * clamped;
      entry.mat.depthWrite = clamped > 0.65;
    }
  }

  public setAccentColor(hex: number) {
    for (const m of this.accentMats) {
      m.color.setHex(hex);
      m.emissive.setHex(hex);
    }
  }

  public getFadeState(): 'hidden' | 'entering' | 'visible' | 'fadingOut' {
    return this.fadeState;
  }

  public setVisible(visible: boolean) {
    if (visible) {
      this.activeMode = true;
      this.group.visible = true;
      if (this.fadeState === 'hidden' || this.fadeState === 'fadingOut') {
        this.fadeState = 'entering';
        if (this.fadeOpacity < 0.15) {
          this.applyOpacity(0.15);
        }
      }
    } else {
      this.activeMode = false;
      this.activePlan = null;
      this.fadeState = 'hidden';
      this.applyOpacity(0);
      this.group.visible = false;
      this.targetCubePos.set(0, 0, 0);
      this.targetCubeQuat.identity();
    }
  }

  /**
   * Smoothly lowers both hands slightly away from the cube and fades them to invisible
   * after Scramble or Auto-Solve completes so the player gets a clear view of the puzzle.
   */
  public beginSlowVanish(surfaceRadius: number = 1.14) {
    if (!this.group.visible && this.fadeState === 'hidden') return;
    this.activePlan = null;
    this.activeMode = false;
    this.fadeState = 'fadingOut';
    this.targetCubePos.set(0, 0, 0);
    this.targetCubeQuat.identity();

    const r = Math.max(1.1, surfaceRadius);
    for (const hand of [this.left, this.right]) {
      const sign = hand.side === 'R' ? 1 : -1;
      hand.targetPos.set(sign * (r + 0.72), -0.84, 0.44);
      hand.targetQuat.copy(makeHandQuat(sign, -0.34, 0.44, sign * 0.08));
      for (const f of hand.fingers) {
        f.targetCurl = [
          f.restCurl[0] + 0.08,
          f.restCurl[1] + 0.1,
          f.restCurl[2] + 0.08,
        ];
        f.targetSpread = f.restSpread;
      }
    }
  }

  private setHandHomeTarget(hand: ArticulatedHand, surfaceRadius: number) {
    const sign = hand.side === 'R' ? 1 : -1;
    const r = Math.max(1.1, surfaceRadius);
    computeHomePos(r, sign, hand.targetPos);
    hand.targetQuat.copy(makeHandQuat(sign, -0.2, 0.36));
    for (const f of hand.fingers) {
      f.targetCurl = [...f.restCurl];
      f.targetSpread = f.restSpread;
    }
  }

  /**
   * Resolves which hand executes the turn purely from the camera-space slice axis and
   * rotation direction so orbiting the camera keeps the active hand aligned with the visible layer.
   */
  private resolveCameraSpaceActiveSide(
    axisCam: THREE.Vector3,
    angle: number,
    fallbackHand: 'L' | 'R' | 'BOTH'
  ): 'L' | 'R' {
    if (axisCam.x > 0.38) return 'R';
    if (axisCam.x < -0.38) return 'L';

    if (Math.abs(axisCam.y) >= Math.abs(axisCam.z)) {
      if (axisCam.y > 0) {
        return angle <= 0 ? 'R' : 'L';
      }
      return angle >= 0 ? 'R' : 'L';
    }

    if (axisCam.z >= 0) {
      return angle <= 0 ? 'R' : 'L';
    }
    return fallbackHand === 'L' ? 'L' : 'R';
  }

  /**
   * Plans a realistic camera-aligned two-handed speedcubing grip & fingertrick motion
   * modeled after natural first-person speedcubing: opposite-hand thumb/finger brace +
   * active wrist rotation, index/middle double-flick, ring-finger D-flick, or thumb F-push.
   */
  public triggerMovePose(
    handSide: 'L' | 'R' | 'BOTH',
    faceNormalCameraSpace: THREE.Vector3,
    angle: number,
    surfaceRadius: number = 1.14,
    turnDuration: number = 0.22
  ) {
    this.setVisible(true);
    const r = Math.max(1.1, surfaceRadius);
    const axisNorm = faceNormalCameraSpace.clone().normalize();
    const activeSide = this.resolveCameraSpaceActiveSide(axisNorm, angle, handSide);

    const active = activeSide === 'L' ? this.left : this.right;
    const support = activeSide === 'L' ? this.right : this.left;
    const aSign = active.side === 'R' ? 1 : -1;
    const sSign = support.side === 'R' ? 1 : -1;
    const isDouble = Math.abs(angle) > 2.2;

    // Supporting hand firmly braces the remaining two layers with thumb on front face & 4 fingers curled behind
    const supportPos = new THREE.Vector3(sSign * (r + 0.3), -0.15, 0.14);
    enforceHullClearance(supportPos, r, sSign);
    const supportQuat = makeHandQuat(sSign, -0.18, 0.36);
    support.targetPos.copy(supportPos);
    support.targetQuat.copy(supportQuat);

    support.fingers[0].targetCurl = [0.46, 0.54, 0.36];
    support.fingers[1].targetCurl = [0.28, 0.42, 0.32];
    support.fingers[2].targetCurl = [0.48, 0.58, 0.4];
    support.fingers[3].targetCurl = [0.52, 0.62, 0.42];
    support.fingers[4].targetCurl = [0.56, 0.64, 0.44];
    for (let i = 1; i < 5; i++) {
      support.fingers[i].targetSpread = support.fingers[i].restSpread;
    }

    let mode: ActiveHandMovePlan['mode'] = 'pinch-arc';
    const basePos = new THREE.Vector3();
    const baseQuat = new THREE.Quaternion();

    if (Math.abs(axisNorm.x) > 0.65) {
      // R / R' / L / L' / R2 / L2: keep palm anchored at fixed side cradle, fingers + thumb drive the slice
      mode = 'wrist-turn';
      basePos.set(aSign * (r + 0.38), -0.06, 0.18);
      const preWind = -THREE.MathUtils.clamp(angle * 0.14, -0.18, 0.18);
      baseQuat.copy(makeHandQuat(aSign, -0.16 + preWind * aSign, 0.34));
      active.fingers[0].targetCurl = [0.42, 0.5, 0.34];
      active.fingers[1].targetCurl = [0.18, 0.28, 0.24];
      active.fingers[2].targetCurl = [0.26, 0.36, 0.28];
      active.fingers[3].targetCurl = [0.4, 0.5, 0.36];
      active.fingers[4].targetCurl = [0.48, 0.56, 0.4];
      for (let i = 1; i < 5; i++) {
        active.fingers[i].targetSpread = active.fingers[i].restSpread;
      }
    } else if (axisNorm.y > 0.65) {
      // U / U' / U2: Index finger lifts behind upper-back corner and sweeps across; U2 uses index + middle alternating flicks
      mode = isDouble ? 'double-index-middle' : 'index-flick';
      basePos.set(aSign * (r + 0.26), r * 0.34, 0.04);
      baseQuat.copy(makeHandQuat(aSign, -0.04, 0.35, -aSign * 0.14));
      active.fingers[0].targetCurl = [0.46, 0.54, 0.36];
      active.fingers[1].targetCurl = [0.04, 0.14, 0.18];
      active.fingers[1].targetSpread = active.fingers[1].restSpread - aSign * 0.22;
      active.fingers[2].targetCurl = isDouble ? [0.08, 0.22, 0.22] : [0.44, 0.54, 0.38];
      active.fingers[2].targetSpread = isDouble
        ? active.fingers[2].restSpread - aSign * 0.12
        : active.fingers[2].restSpread;
      active.fingers[3].targetCurl = [0.5, 0.58, 0.4];
      active.fingers[4].targetCurl = [0.56, 0.62, 0.42];
    } else if (axisNorm.y < -0.65) {
      // D / D' / D2: Ring finger reaches behind lower-back corner and flicks inward/outward
      mode = 'ring-flick';
      basePos.set(aSign * (r + 0.28), -r * 0.44, 0.12);
      baseQuat.copy(makeHandQuat(aSign, -0.3, 0.35, aSign * 0.12));
      active.fingers[0].targetCurl = [0.46, 0.54, 0.36];
      active.fingers[1].targetCurl = [0.32, 0.46, 0.34];
      active.fingers[2].targetCurl = [0.46, 0.56, 0.38];
      active.fingers[3].targetCurl = [0.06, 0.18, 0.2];
      active.fingers[3].targetSpread = active.fingers[3].restSpread - aSign * 0.18;
      active.fingers[4].targetCurl = isDouble ? [0.18, 0.3, 0.28] : [0.52, 0.6, 0.42];
    } else if (axisNorm.z > 0.65) {
      // F / F' / F2: Index sweeps down over top-front edge (F) or thumb flicks up from front-bottom edge (F')
      mode = 'thumb-front';
      const isThumbUpPush = angle > 0;
      basePos.set(
        aSign * (r + 0.28),
        isThumbUpPush ? -r * 0.22 : r * 0.26,
        0.24
      );
      baseQuat.copy(makeHandQuat(aSign, isThumbUpPush ? -0.26 : -0.06, 0.34));
      if (isThumbUpPush) {
        active.fingers[0].targetCurl = [0.12, 0.2, 0.18];
        active.fingers[0].targetSpread = active.fingers[0].restSpread + aSign * 0.22;
        for (let i = 1; i < 5; i++) {
          active.fingers[i].targetCurl = [0.5, 0.58, 0.4];
        }
      } else {
        active.fingers[0].targetCurl = [0.46, 0.54, 0.36];
        active.fingers[1].targetCurl = [0.06, 0.16, 0.2];
        active.fingers[1].targetSpread = active.fingers[1].restSpread - aSign * 0.18;
        active.fingers[2].targetCurl = [0.44, 0.54, 0.38];
        active.fingers[3].targetCurl = [0.5, 0.58, 0.4];
        active.fingers[4].targetCurl = [0.54, 0.62, 0.42];
      }
    } else {
      // B / Pyraminx / Megaminx / Skewb / Axis angled cuts
      mode = 'pinch-arc';
      _vRim.set(aSign * 0.88, 0.24, 0.22);
      _vRim.addScaledVector(axisNorm, -_vRim.dot(axisNorm));
      if (_vRim.lengthSq() < 0.05) {
        _vRim.set(aSign, 0.35, 0.1).normalize();
      } else {
        _vRim.normalize();
      }
      if (_vRim.x * aSign < 0.25) {
        _vRim.x = aSign * 0.62;
        _vRim.normalize();
      }
      basePos.copy(_vRim).multiplyScalar(r + 0.32);
      basePos.z = THREE.MathUtils.clamp(basePos.z, -0.18, r * 0.38);
      baseQuat.copy(makeHandQuat(aSign, -0.16 + _vRim.y * 0.14, 0.36));
      active.fingers[0].targetCurl = [0.4, 0.48, 0.32];
      active.fingers[1].targetCurl = [0.1, 0.24, 0.26];
      active.fingers[1].targetSpread = active.fingers[1].restSpread - aSign * 0.1;
      active.fingers[2].targetCurl = [0.28, 0.4, 0.32];
      active.fingers[3].targetCurl = [0.44, 0.54, 0.36];
      active.fingers[4].targetCurl = [0.5, 0.58, 0.38];
    }

    enforceHullClearance(basePos, r, aSign);

    active.targetPos.copy(basePos);
    active.targetQuat.copy(baseQuat);

    this.activePlan = {
      handSide,
      mode,
      activeSide,
      axisVec: axisNorm,
      angle,
      surfaceRadius: r,
      turnDuration,
      basePos,
      baseQuat,
      supportPos,
      supportQuat,
    };
  }

  /**
   * Drives phase-accurate fingertrick choreography across the turn:
   * 0.00..0.16 anticipation wind-up -> 0.16..0.84 crisp contact flick/twist -> 0.84..1.00 regrip settle,
   * plus subtle reactive counter-tilt on the supporting hand and held puzzle.
   */
  public updateTurnProgress(easedProgress: number) {
    if (!this.activeMode || !this.activePlan) return;
    const plan = this.activePlan;
    const active = plan.activeSide === 'L' ? this.left : this.right;
    const support = plan.activeSide === 'L' ? this.right : this.left;
    const aSign = active.side === 'R' ? 1 : -1;
    const sSign = support.side === 'R' ? 1 : -1;
    const isDouble = Math.abs(plan.angle) > 2.2;
    const turnDir = Math.sign(plan.angle || 1);

    // Subtle supporting-hand recoil & grip squeeze during active turn
    const supportPulse = Math.sin(easedProgress * Math.PI);
    support.targetPos
      .copy(plan.supportPos)
      .addScaledVector(plan.axisVec, -turnDir * supportPulse * 0.025);
    _eulerTilt.set(
      supportPulse * 0.03,
      -sSign * supportPulse * 0.025,
      sSign * turnDir * supportPulse * 0.045
    );
    _qTilt.setFromEuler(_eulerTilt);
    support.targetQuat.copy(plan.supportQuat).multiply(_qTilt);
    for (let i = 1; i < 5; i++) {
      const baseC = i === 1 ? 0.28 : 0.48 + (i - 2) * 0.04;
      support.fingers[i].targetCurl = [
        baseC + supportPulse * 0.08,
        baseC + 0.1 + supportPulse * 0.08,
        baseC - 0.06 + supportPulse * 0.06,
      ];
    }

    // Subtle physical puzzle counter-tilt inside the hands (like real speedcubing on camera)
    this.targetCubePos.set(
      aSign * supportPulse * 0.018,
      -Math.abs(supportPulse) * 0.014,
      0
    );

    if (plan.mode === 'wrist-turn') {
      const wristSpan = THREE.MathUtils.clamp(plan.angle * 0.035, -0.07, 0.07);
      const regripEase =
        easedProgress > 0.84
          ? 1 - ((easedProgress - 0.84) / 0.16) * 0.22
          : 1;
      const currentArc = wristSpan * easedProgress * regripEase;

      _qRot.setFromAxisAngle(plan.axisVec, currentArc);
      _vScratch.copy(plan.basePos).applyQuaternion(_qRot);
      enforceHullClearance(_vScratch, plan.surfaceRadius, aSign);
      active.targetPos.copy(_vScratch);
      active.targetQuat.copy(_qRot).multiply(plan.baseQuat);

      const fingerWave = Math.sin(easedProgress * Math.PI);
      const thumbThrust = (plan.angle >= 0 ? 1 : -1) * fingerWave;
      active.fingers[0].targetCurl = [
        0.42 + thumbThrust * 0.26,
        0.5 + Math.abs(fingerWave) * 0.28,
        0.34 + Math.abs(fingerWave) * 0.22,
      ];
      active.fingers[1].targetCurl = [
        0.16 + fingerWave * 0.62,
        0.26 + fingerWave * 0.58,
        0.22 + fingerWave * 0.44,
      ];
      active.fingers[1].targetSpread = active.fingers[1].restSpread - aSign * fingerWave * 0.24;
      active.fingers[2].targetCurl = [
        0.24 + fingerWave * 0.56,
        0.34 + fingerWave * 0.52,
        0.26 + fingerWave * 0.38,
      ];
      active.fingers[3].targetCurl = [
        0.38 + fingerWave * 0.38,
        0.48 + fingerWave * 0.34,
        0.34 + fingerWave * 0.26,
      ];
      active.fingers[4].targetCurl = [
        0.46 + fingerWave * 0.28,
        0.54 + fingerWave * 0.24,
        0.38 + fingerWave * 0.2,
      ];

      _eulerTilt.set(turnDir * supportPulse * 0.032, -aSign * supportPulse * 0.025, 0);
      this.targetCubeQuat.setFromEuler(_eulerTilt);
    } else if (plan.mode === 'double-index-middle') {
      const p1 = easedProgress <= 0.52 ? Math.sin((easedProgress / 0.52) * Math.PI) : 0;
      const p2 = easedProgress >= 0.45 ? Math.sin(((easedProgress - 0.45) / 0.55) * Math.PI) : 0;
      const flickDir = -turnDir * aSign;

      active.fingers[1].targetSpread = active.fingers[1].restSpread + flickDir * p1 * 0.54;
      active.fingers[1].targetCurl = [0.04 + p1 * 0.82, 0.14 + p1 * 0.74, 0.18 + p1 * 0.52];

      active.fingers[2].targetSpread = active.fingers[2].restSpread + flickDir * p2 * 0.48;
      active.fingers[2].targetCurl = [0.08 + p2 * 0.78, 0.22 + p2 * 0.68, 0.22 + p2 * 0.48];

      _qRot.setFromAxisAngle(
        plan.axisVec,
        THREE.MathUtils.clamp(plan.angle, -1.6, 1.6) * 0.04 * easedProgress
      );
      _vScratch.copy(plan.basePos).applyQuaternion(_qRot);
      enforceHullClearance(_vScratch, plan.surfaceRadius, aSign);
      active.targetPos.copy(_vScratch);
      active.targetQuat.copy(_qRot).multiply(plan.baseQuat);

      _eulerTilt.set(0.014 * (p1 + p2), -turnDir * (p1 + p2) * 0.022, -aSign * (p1 + p2) * 0.012);
      this.targetCubeQuat.setFromEuler(_eulerTilt);
    } else if (plan.mode === 'index-flick') {
      const preWind = easedProgress < 0.16 ? Math.sin((easedProgress / 0.16) * Math.PI) * 0.18 : 0;
      const flickPulse = Math.sin(Math.pow(easedProgress, 0.8) * Math.PI);
      const flickDir = -turnDir * aSign;

      active.fingers[1].targetSpread =
        active.fingers[1].restSpread - flickDir * preWind + flickDir * flickPulse * 0.66;
      active.fingers[1].targetCurl = [
        Math.max(0.02, 0.04 - preWind * 0.22 + flickPulse * 0.96),
        0.14 + flickPulse * 0.86,
        0.18 + flickPulse * 0.62,
      ];
      _qRot.setFromAxisAngle(
        plan.axisVec,
        THREE.MathUtils.clamp(plan.angle, -1.6, 1.6) * 0.04 * easedProgress
      );
      _vScratch.copy(plan.basePos).applyQuaternion(_qRot);
      enforceHullClearance(_vScratch, plan.surfaceRadius, aSign);
      active.targetPos.copy(_vScratch);
      active.targetQuat.copy(_qRot).multiply(plan.baseQuat);

      _eulerTilt.set(0.014 * flickPulse, -turnDir * flickPulse * 0.022, -aSign * flickPulse * 0.014);
      this.targetCubeQuat.setFromEuler(_eulerTilt);
    } else if (plan.mode === 'ring-flick') {
      const p1 = isDouble
        ? easedProgress <= 0.52
          ? Math.sin((easedProgress / 0.52) * Math.PI)
          : 0
        : Math.sin(easedProgress * Math.PI);
      const p2 =
        isDouble && easedProgress >= 0.45
          ? Math.sin(((easedProgress - 0.45) / 0.55) * Math.PI)
          : 0;
      const flickDir = turnDir * aSign;
      active.fingers[3].targetSpread = active.fingers[3].restSpread + flickDir * p1 * 0.58;
      active.fingers[3].targetCurl = [0.06 + p1 * 0.9, 0.18 + p1 * 0.8, 0.2 + p1 * 0.58];
      if (isDouble) {
        active.fingers[4].targetSpread = active.fingers[4].restSpread + flickDir * p2 * 0.5;
        active.fingers[4].targetCurl = [0.18 + p2 * 0.78, 0.3 + p2 * 0.7, 0.28 + p2 * 0.52];
      }
      _qRot.setFromAxisAngle(
        plan.axisVec,
        THREE.MathUtils.clamp(plan.angle, -1.6, 1.6) * 0.04 * easedProgress
      );
      _vScratch.copy(plan.basePos).applyQuaternion(_qRot);
      enforceHullClearance(_vScratch, plan.surfaceRadius, aSign);
      active.targetPos.copy(_vScratch);
      active.targetQuat.copy(_qRot).multiply(plan.baseQuat);

      _eulerTilt.set(-0.015 * (p1 + p2), turnDir * (p1 + p2) * 0.022, aSign * (p1 + p2) * 0.012);
      this.targetCubeQuat.setFromEuler(_eulerTilt);
    } else if (plan.mode === 'thumb-front') {
      const pulse = isDouble
        ? Math.abs(Math.sin(easedProgress * Math.PI * 2))
        : Math.sin(easedProgress * Math.PI);
      const isThumbUpPush = plan.angle > 0;
      const pushSpan = THREE.MathUtils.clamp(plan.angle * 0.06, -0.12, 0.12);
      _qRot.setFromAxisAngle(plan.axisVec, pushSpan * easedProgress);
      _vScratch.copy(plan.basePos).applyQuaternion(_qRot);
      enforceHullClearance(_vScratch, plan.surfaceRadius, aSign);
      active.targetPos.copy(_vScratch);
      active.targetQuat.copy(_qRot).multiply(plan.baseQuat);

      if (isThumbUpPush) {
        active.fingers[0].targetCurl = [
          0.12 + pulse * 0.82,
          0.2 + pulse * 0.72,
          0.18 + pulse * 0.58,
        ];
        active.fingers[0].targetSpread = active.fingers[0].restSpread - aSign * pulse * 0.48;
      } else {
        active.fingers[1].targetCurl = [
          0.06 + pulse * 0.9,
          0.16 + pulse * 0.8,
          0.2 + pulse * 0.58,
        ];
        active.fingers[1].targetSpread = active.fingers[1].restSpread + aSign * pulse * 0.52;
      }

      _eulerTilt.set(isThumbUpPush ? -0.018 * pulse : 0.018 * pulse, 0, -turnDir * pulse * 0.02);
      this.targetCubeQuat.setFromEuler(_eulerTilt);
    } else {
      const pushSpan = THREE.MathUtils.clamp(plan.angle * 0.07, -0.14, 0.14);
      _qRot.setFromAxisAngle(plan.axisVec, pushSpan * easedProgress);
      _vScratch.copy(plan.basePos).applyQuaternion(_qRot);

      _vTangent.crossVectors(plan.axisVec, plan.basePos).normalize();
      _vScratch.addScaledVector(
        _vTangent,
        Math.sin(easedProgress * Math.PI) * 0.025 * turnDir
      );

      enforceHullClearance(_vScratch, plan.surfaceRadius, aSign);
      active.targetPos.copy(_vScratch);
      _qTwist.setFromAxisAngle(plan.axisVec, pushSpan * easedProgress * 0.2);
      active.targetQuat.copy(_qTwist).multiply(plan.baseQuat);

      const curlPush = Math.sin(easedProgress * Math.PI) * 0.66;
      active.fingers[0].targetCurl = [0.38 + curlPush * 0.5, 0.46 + curlPush * 0.5, 0.3 + curlPush * 0.35];
      active.fingers[1].targetCurl = [0.08 + curlPush, 0.22 + curlPush * 0.92, 0.24 + curlPush * 0.75];
      active.fingers[2].targetCurl = [0.26 + curlPush * 0.8, 0.38 + curlPush * 0.78, 0.3 + curlPush * 0.6];

      _eulerTilt.set(0.014 * supportPulse, -turnDir * 0.016 * supportPulse, 0);
      this.targetCubeQuat.setFromEuler(_eulerTilt);
    }
  }

  public releaseToRest(surfaceRadius: number = 1.14) {
    this.activePlan = null;
    this.targetCubePos.set(0, 0, 0);
    this.targetCubeQuat.identity();
    this.setHandHomeTarget(this.left, surfaceRadius);
    this.setHandHomeTarget(this.right, surfaceRadius);
  }

  /**
   * Returns current subtle reactive puzzle offset & tilt produced by the active hands' grip.
   */
  public getCubeReaction(outPos: THREE.Vector3, outQuat: THREE.Quaternion) {
    outPos.copy(this.currentCubePos);
    outQuat.copy(this.currentCubeQuat);
  }

  public update(dt: number) {
    if (this.fadeState === 'hidden') return;

    if (this.fadeState === 'entering') {
      const next = Math.min(1, this.fadeOpacity + dt / 0.14);
      this.applyOpacity(next);
      if (next >= 1) {
        this.fadeState = 'visible';
      }
    } else if (this.fadeState === 'fadingOut') {
      const next = Math.max(0, this.fadeOpacity - dt / 1.35);
      this.applyOpacity(next);
      if (next <= 0.005) {
        this.fadeState = 'hidden';
        this.applyOpacity(0);
        this.group.visible = false;
        this.currentCubePos.set(0, 0, 0);
        this.currentCubeQuat.identity();
        return;
      }
    }

    const hands = [this.left, this.right];
    const stiffness =
      this.fadeState === 'fadingOut'
        ? 4.2
        : this.activePlan
        ? Math.max(24, 4.6 / Math.max(0.08, this.activePlan.turnDuration))
        : 14;
    const alpha = 1 - Math.exp(-stiffness * dt);
    const fAlpha = 1 - Math.exp(-(stiffness + 8) * dt);
    const cubeAlpha = 1 - Math.exp(-14 * dt);

    this.currentCubePos.lerp(this.targetCubePos, cubeAlpha);
    this.currentCubeQuat.slerp(this.targetCubeQuat, cubeAlpha);

    for (const h of hands) {
      h.currentPos.lerp(h.targetPos, alpha);
      h.currentQuat.slerp(h.targetQuat, alpha);
      h.root.position.copy(h.currentPos);
      h.root.quaternion.copy(h.currentQuat);

      for (const f of h.fingers) {
        f.base.rotation.x = THREE.MathUtils.lerp(f.base.rotation.x, -f.targetCurl[0], fAlpha);
        f.base.rotation.y = THREE.MathUtils.lerp(f.base.rotation.y, f.targetSpread, fAlpha);
        f.mid.rotation.x = THREE.MathUtils.lerp(f.mid.rotation.x, -f.targetCurl[1], fAlpha);
        f.tip.rotation.x = THREE.MathUtils.lerp(f.tip.rotation.x, -f.targetCurl[2], fAlpha);
      }
    }
  }
}
