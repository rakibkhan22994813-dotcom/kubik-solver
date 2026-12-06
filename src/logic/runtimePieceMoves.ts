import * as THREE from 'three';
import { MoveToken, PuzzleFamily } from '../types/kubik';

/** Apply one ordinary slice turn to a runtime collection of puzzle pieces. */
export function applyMoveTokenToRuntimePieces(
  runtime: Array<{
    pos: THREE.Vector3;
    quat: THREE.Quaternion;
  }>,
  family: PuzzleFamily,
  size: number,
  move: MoveToken,
  selectStandardSlice: (
    centers: THREE.Vector3[],
    family: PuzzleFamily,
    size: number,
    normal: THREE.Vector3,
    depth: number
  ) => number[]
): void {
  const axis = new THREE.Vector3(...move.normal).normalize();
  const indices = selectStandardSlice(
    runtime.map((piece) => piece.pos),
    family,
    size,
    axis,
    move.depth
  );
  const rotation = new THREE.Quaternion().setFromAxisAngle(axis, move.angle);

  for (const index of indices) {
    runtime[index].pos.applyQuaternion(rotation);
    runtime[index].quat.premultiply(rotation).normalize();
  }
}
