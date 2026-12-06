export interface IntroTimelineState {
  /** 0 = exploded orbital state, 1 = magnetically locked 3x3x3 cube */
  assemblyProgress: number;
  /** 0..1 progress of warp-in camera acceleration near intro handoff */
  warpProgress: number;
  /** Angle in radians for the right-face mechanical twist showcase */
  rightSliceAngle: number;
  /** Angle in radians for the top-face mechanical twist showcase */
  upSliceAngle: number;
  /** Core reactor emissive pulse intensity (1..2.4) */
  coreIntensity: number;
  /** Camera spherical coordinates around cube center */
  cameraDistance: number;
  cameraAzimuth: number;
  cameraElevation: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = 1 - clamp01(t);
  return 1 - x * x * x;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Pure deterministic choreographer for the 3D holographic chamber intro.
 * Drives assembly converge, precision slice twists, core pulse, and camera dolly.
 */
export function computeIntroTimelineState(
  progress01: number,
  showWelcomeIntro: boolean
): IntroTimelineState {
  const p = clamp01(progress01);

  if (!showWelcomeIntro) {
    // Quick 2s arena synchronization sequence: nearly assembled -> crisp turn -> enter
    const assemblyProgress = easeOutCubic(clamp01(p / 0.35));
    const rightSliceAngle = easeInOutCubic(clamp01((p - 0.36) / 0.38)) * (Math.PI / 2);
    const warpProgress = easeInOutCubic(clamp01((p - 0.78) / 0.22));
    return {
      assemblyProgress,
      warpProgress,
      rightSliceAngle,
      upSliceAngle: 0,
      coreIntensity: 1.3 + Math.sin(p * Math.PI) * 0.65,
      cameraDistance: 7.4 - easeOutCubic(p) * 1.1 - warpProgress * 1.8,
      cameraAzimuth: 0.45 + p * 0.75,
      cameraElevation: 0.38 - p * 0.08,
    };
  }

  // Full 5s futuristic assembly -> lock -> dual-axis calibration twists -> warp handoff
  const assemblyProgress = easeOutCubic(clamp01(p / 0.3));
  const rightSliceAngle = easeInOutCubic(clamp01((p - 0.34) / 0.22)) * (Math.PI / 2);
  const rawUp = -easeInOutCubic(clamp01((p - 0.58) / 0.22)) * (Math.PI / 2);
  const upSliceAngle = rawUp === 0 ? 0 : rawUp;
  const warpProgress = easeInOutCubic(clamp01((p - 0.84) / 0.16));

  // Lock-in surge right around assembly completion (p ~ 0.30) + warp boost
  const lockSurge = Math.exp(-Math.pow((p - 0.31) / 0.06, 2)) * 1.1;
  const twistSurge =
    Math.exp(-Math.pow((p - 0.45) / 0.08, 2)) * 0.45 +
    Math.exp(-Math.pow((p - 0.69) / 0.08, 2)) * 0.45;
  const coreIntensity = 1.25 + lockSurge + twistSurge + warpProgress * 0.9;

  const cameraDistance =
    9.6 - easeOutCubic(clamp01(p / 0.45)) * 2.8 - warpProgress * 2.3;
  const cameraAzimuth = -0.35 + p * 1.45;
  const cameraElevation = 0.46 - Math.sin(p * Math.PI) * 0.14;

  return {
    assemblyProgress,
    warpProgress,
    rightSliceAngle,
    upSliceAngle,
    coreIntensity,
    cameraDistance,
    cameraAzimuth,
    cameraElevation,
  };
}
