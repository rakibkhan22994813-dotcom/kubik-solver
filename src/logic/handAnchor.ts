export type QuatTuple = [number, number, number, number];

export type HandFadePhase = 'hidden' | 'entering' | 'visible' | 'fadingOut';

export interface HandAnchorState {
  hasLock: boolean;
  roundActive: boolean;
  lockedQuat: QuatTuple;
}

export function createInitialHandAnchorState(): HandAnchorState {
  return {
    hasLock: false,
    roundActive: false,
    lockedQuat: [0, 0, 0, 1],
  };
}

/**
 * Locks the world-space hand anchor orientation to the camera viewpoint active when
 * a new Scramble, Auto-Solve, or Demo turn sequence starts. Subsequent turns within the
 * same sequence preserve this locked orientation even if the user orbits the camera to
 * inspect another face.
 */
export function beginHandTurnAnchor(
  state: HandAnchorState,
  currentCameraQuat: QuatTuple,
  showHands: boolean
): HandAnchorState {
  if (!showHands) {
    return clearHandAnchorLock(state);
  }
  if (state.hasLock && state.roundActive) {
    return state;
  }
  return {
    hasLock: true,
    roundActive: true,
    lockedQuat: [
      currentCameraQuat[0],
      currentCameraQuat[1],
      currentCameraQuat[2],
      currentCameraQuat[3],
    ],
  };
}

/**
 * Marks the active turn queue finished while keeping the world anchor locked so hands
 * fade out smoothly in place rather than snapping toward the orbiting camera.
 */
export function markHandRoundIdle(state: HandAnchorState): HandAnchorState {
  if (!state.roundActive) return state;
  return {
    ...state,
    roundActive: false,
  };
}

export function clearHandAnchorLock(state: HandAnchorState): HandAnchorState {
  if (!state.hasLock && !state.roundActive) return state;
  return {
    hasLock: false,
    roundActive: false,
    lockedQuat: state.lockedQuat,
  };
}

/**
 * Releases the world lock once the hand vanish fade completes, and returns the exact
 * quaternion `handAnchor` should hold for the current frame.
 */
export function stepHandAnchorFrame(
  state: HandAnchorState,
  currentCameraQuat: QuatTuple,
  fadePhase: HandFadePhase
): { nextState: HandAnchorState; effectiveQuat: QuatTuple } {
  const nextState =
    state.hasLock && !state.roundActive && fadePhase === 'hidden'
      ? clearHandAnchorLock(state)
      : state;

  return {
    nextState,
    effectiveQuat: nextState.hasLock ? nextState.lockedQuat : currentCameraQuat,
  };
}
