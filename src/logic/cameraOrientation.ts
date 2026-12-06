import * as THREE from 'three';
import { PuzzleFamily } from '../types/kubik';
import { getAxesForFamily } from './puzzleNotation';

export interface ViewerFaceMapping {
  F: string;
  B: string;
  R: string;
  L: string;
  U: string;
  D: string;
  /** World puzzle face code currently facing toward the camera */
  frontWorldCode: string;
  /** Friendly color/face label for HUD display */
  frontLabel: string;
  /** Additional Megaminx/polyhedron relative mappings */
  extra?: Record<string, string>;
}

const WORLD_FACE_COLOR_LABEL: Record<string, string> = {
  F: 'Green (F)',
  B: 'Blue (B)',
  R: 'Red (R)',
  L: 'Orange (L)',
  U: 'White (U)',
  D: 'Yellow (D)',
};

function toVec3(v: readonly [number, number, number]): THREE.Vector3 {
  return new THREE.Vector3(v[0], v[1], v[2]);
}

/**
 * Resolves which puzzle face is currently facing the user (Front = F),
 * and derives B, R, L, U, D dynamically relative to the user's current camera orientation.
 */
export function resolveViewerFaceMapping(
  family: PuzzleFamily,
  camPos: readonly [number, number, number],
  camUp: readonly [number, number, number],
  target: readonly [number, number, number] = [0, 0, 0]
): ViewerFaceMapping {
  const axes = getAxesForFamily(family, 3);
  const viewDir = new THREE.Vector3(
    camPos[0] - target[0],
    camPos[1] - target[1],
    camPos[2] - target[2]
  );
  if (viewDir.lengthSq() < 1e-6) {
    viewDir.set(0, 0, 1);
  } else {
    viewDir.normalize();
  }

  const upDir = toVec3(camUp);
  if (upDir.lengthSq() < 1e-6) {
    upDir.set(0, 1, 0);
  } else {
    upDir.normalize();
  }

  // Orthogonal screen right vector = upDir x viewDir (when looking from +Z with +Y up -> +X)
  const screenRight = new THREE.Vector3().crossVectors(upDir, viewDir);
  if (screenRight.lengthSq() < 1e-6) {
    screenRight.set(1, 0, 0);
  } else {
    screenRight.normalize();
  }

  if (family === 'pyraminx' || family === 'skewb') {
    const remaining = [...axes];
    // Back is the vertex/axis furthest away from the viewer
    let bIdx = 0;
    let minFrontDot = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = toVec3(remaining[i].normal).dot(viewDir);
      if (d < minFrontDot) {
        minFrontDot = d;
        bIdx = i;
      }
    }
    const B = remaining.splice(bIdx, 1)[0].code;

    // Up is the highest remaining axis aligned with camera up
    let uIdx = 0;
    let maxUpDot = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = toVec3(remaining[i].normal).dot(upDir);
      if (d > maxUpDot) {
        maxUpDot = d;
        uIdx = i;
      }
    }
    const U = remaining.splice(uIdx, 1)[0].code;

    // Right vs Left among remaining two
    const d0 = toVec3(remaining[0].normal).dot(screenRight);
    const d1 = toVec3(remaining[1].normal).dot(screenRight);
    const R = d0 >= d1 ? remaining[0].code : remaining[1].code;
    const L = d0 >= d1 ? remaining[1].code : remaining[0].code;

    // Front-most axis overall for display
    let frontCode = axes[0].code;
    let bestFront = -Infinity;
    for (const ax of axes) {
      const d = toVec3(ax.normal).dot(viewDir);
      if (d > bestFront) {
        bestFront = d;
        frontCode = ax.code;
      }
    }

    return {
      F: frontCode,
      B,
      R,
      L,
      U,
      D: B,
      frontWorldCode: frontCode,
      frontLabel: `Face ${frontCode}`,
    };
  }

  if (family === 'megaminx') {
    const pickBest = (
      pool: typeof axes,
      dir: THREE.Vector3
    ): (typeof axes)[number] => {
      let best = pool[0];
      let bestDot = -Infinity;
      for (const a of pool) {
        const d = toVec3(a.normal).dot(dir);
        if (d > bestDot) {
          bestDot = d;
          best = a;
        }
      }
      return best;
    };

    const used = new Set<string>();
    const takeBest = (dir: THREE.Vector3): (typeof axes)[number] => {
      const pool = axes.filter((a) => !used.has(a.code));
      const chosen = pickBest(pool, dir);
      used.add(chosen.code);
      return chosen;
    };

    const frontAx = takeBest(viewDir);
    const backAx = takeBest(viewDir.clone().negate());
    const frontNorm = toVec3(frontAx.normal).normalize();

    // True orthogonal up relative to snapped front face
    const orthoUp = upDir
      .clone()
      .addScaledVector(frontNorm, -upDir.dot(frontNorm));
    if (orthoUp.lengthSq() < 1e-4) orthoUp.set(0, 1, 0);
    else orthoUp.normalize();

    const upAx = takeBest(orthoUp);
    const downAx = takeBest(orthoUp.clone().negate());

    const orthoRight = new THREE.Vector3()
      .crossVectors(toVec3(upAx.normal), frontNorm)
      .normalize();
    const rightAx = takeBest(orthoRight);
    const leftAx = takeBest(orthoRight.clone().negate());

    // Map remaining 6 diagonal faces bijectively by camera-relative octant
    const frAx = takeBest(
      frontNorm.clone().add(orthoRight).addScaledVector(orthoUp, -0.7).normalize()
    );
    const flAx = takeBest(
      frontNorm.clone().sub(orthoRight).addScaledVector(orthoUp, -0.7).normalize()
    );
    const drAx = takeBest(
      orthoRight.clone().sub(orthoUp).addScaledVector(frontNorm, -0.4).normalize()
    );
    const dlAx = takeBest(
      orthoRight.clone().negate().sub(orthoUp).addScaledVector(frontNorm, -0.4).normalize()
    );
    const brAx = takeBest(
      frontNorm.clone().negate().add(orthoRight).addScaledVector(orthoUp, 0.4).normalize()
    );
    const blAx = takeBest(
      frontNorm.clone().negate().sub(orthoRight).addScaledVector(orthoUp, 0.4).normalize()
    );

    return {
      F: frontAx.code,
      B: backAx.code,
      U: upAx.code,
      D: downAx.code,
      R: rightAx.code,
      L: leftAx.code,
      frontWorldCode: frontAx.code,
      frontLabel: `Face ${frontAx.code}`,
      extra: {
        FR: frAx.code,
        FL: flAx.code,
        DR: drAx.code,
        DL: dlAx.code,
        BR: brAx.code,
        BL: blAx.code,
      },
    };
  }

  // Orthogonal 6-axis families: cube, mirror, axis
  let frontAx = axes[4]; // F
  let maxF = -Infinity;
  for (const ax of axes) {
    const d = toVec3(ax.normal).dot(viewDir);
    if (d > maxF) {
      maxF = d;
      frontAx = ax;
    }
  }
  const fNorm = toVec3(frontAx.normal).normalize();
  const backAx =
    axes.find((a) => toVec3(a.normal).dot(fNorm) < -0.9) ?? axes[5];

  const orthoPool = axes.filter(
    (a) => Math.abs(toVec3(a.normal).dot(fNorm)) < 0.5
  );
  let upAx = orthoPool[0] ?? axes[2];
  let maxU = -Infinity;
  for (const ax of orthoPool) {
    const d = toVec3(ax.normal).dot(upDir);
    if (d > maxU) {
      maxU = d;
      upAx = ax;
    }
  }
  const uNorm = toVec3(upAx.normal).normalize();
  const downAx =
    orthoPool.find((a) => toVec3(a.normal).dot(uNorm) < -0.9) ?? axes[3];

  const rightVec = new THREE.Vector3().crossVectors(uNorm, fNorm).normalize();
  let rightAx = orthoPool[0] ?? axes[0];
  let maxR = -Infinity;
  for (const ax of orthoPool) {
    const d = toVec3(ax.normal).dot(rightVec);
    if (d > maxR) {
      maxR = d;
      rightAx = ax;
    }
  }
  const rNorm = toVec3(rightAx.normal).normalize();
  const leftAx =
    orthoPool.find((a) => toVec3(a.normal).dot(rNorm) < -0.9) ?? axes[1];

  const frontLabel =
    family === 'mirror' || family === 'axis'
      ? `Face ${frontAx.code}`
      : WORLD_FACE_COLOR_LABEL[frontAx.code] ?? `Face ${frontAx.code}`;

  return {
    F: frontAx.code,
    B: backAx.code,
    R: rightAx.code,
    L: leftAx.code,
    U: upAx.code,
    D: downAx.code,
    frontWorldCode: frontAx.code,
    frontLabel,
  };
}

/**
 * Translates a viewer-relative move notation (e.g. "F", "2R'", "U2") into the
 * underlying puzzle world notation using the resolved ViewerFaceMapping.
 */
export function translateViewerNotation(
  notation: string,
  mapping: ViewerFaceMapping
): string {
  const trimmed = notation.trim();
  const match = /^(\d+)?([A-Za-z]+)('|2)?$/.exec(trimmed);
  if (!match) return notation;

  const prefix = match[1] ?? '';
  const code = match[2].toUpperCase();
  const mod = match[3] ?? '';

  const directMap: Record<string, string> = {
    F: mapping.F,
    B: mapping.B,
    R: mapping.R,
    L: mapping.L,
    U: mapping.U,
    D: mapping.D,
    ...(mapping.extra ?? {}),
  };

  const mappedCode = directMap[code] ?? code;
  return `${prefix}${mappedCode}${mod}`;
}

export function translateViewerSequence(
  formula: string,
  mapping: ViewerFaceMapping
): string {
  return formula
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => translateViewerNotation(part, mapping))
    .join(' ');
}

/**
 * Translates a solver's fixed world notation (e.g. "R", "2F'", "U2") into
 * viewer-relative notation based on which face currently faces the player.
 */
export function worldToViewerNotation(
  worldNotation: string,
  mapping: ViewerFaceMapping
): string {
  const trimmed = worldNotation.trim();
  const match = /^(\d+)?([A-Za-z]+)('|2)?$/.exec(trimmed);
  if (!match) return worldNotation;

  const prefix = match[1] ?? '';
  const worldCode = match[2].toUpperCase();
  const mod = match[3] ?? '';

  const inverseMap: Record<string, string> = {};
  inverseMap[mapping.F] = 'F';
  inverseMap[mapping.B] = 'B';
  inverseMap[mapping.R] = 'R';
  inverseMap[mapping.L] = 'L';
  inverseMap[mapping.U] = 'U';
  inverseMap[mapping.D] = 'D';
  if (mapping.extra) {
    for (const [viewerKey, wCode] of Object.entries(mapping.extra)) {
      if (!inverseMap[wCode]) inverseMap[wCode] = viewerKey;
    }
  }

  const viewerCode = inverseMap[worldCode] ?? worldCode;
  return `${prefix}${viewerCode}${mod}`;
}

