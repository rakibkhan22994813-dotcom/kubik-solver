import React from 'react';
import { PuzzleFamily } from '../types/kubik';
import {
  buildPuzzleFaceGeometry,
  FaceCellGeometry,
  pointsToSvgString,
} from '../logic/puzzleFaceGeometry';

interface PuzzleFaceGridSvgProps {
  family: PuzzleFamily;
  size: number;
  /** Mode controls visual style: reticle overlay vs interactive solid sticker grid */
  variant: 'reticle' | 'interactive';
  /** Map from FaceCellGeometry.id (or `${row}-${col}`) to hex fill color (null/undefined = unpainted) */
  cellColors?: Record<string, string | null | undefined>;
  /** Optional click callback when a cell polygon is tapped */
  onCellClick?: (cell: FaceCellGeometry, index: number) => void;
  /** Highlights reticle outline when 100% locked onto a puzzle face */
  locked?: boolean;
  /** Optional CSS className for the SVG wrapper */
  className?: string;
  testId?: string;
}

function buildVertexBrackets(poly: Array<[number, number]>, armLen: number = 9.5): string {
  const n = poly.length;
  if (n < 3) return '';
  const cmds: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const curr = poly[i];
    const next = poly[(i + 1) % n];
    const d1x = prev[0] - curr[0];
    const d1y = prev[1] - curr[1];
    const l1 = Math.hypot(d1x, d1y) || 1;
    const d2x = next[0] - curr[0];
    const d2y = next[1] - curr[1];
    const l2 = Math.hypot(d2x, d2y) || 1;
    const p1x = curr[0] + (d1x / l1) * armLen;
    const p1y = curr[1] + (d1y / l1) * armLen;
    const p2x = curr[0] + (d2x / l2) * armLen;
    const p2y = curr[1] + (d2y / l2) * armLen;
    cmds.push(
      `M ${p1x.toFixed(2)} ${p1y.toFixed(2)} L ${curr[0].toFixed(2)} ${curr[1].toFixed(
        2
      )} L ${p2x.toFixed(2)} ${p2y.toFixed(2)}`
    );
  }
  return cmds.join(' ');
}

export const PuzzleFaceGridSvg: React.FC<PuzzleFaceGridSvgProps> = ({
  family,
  size,
  variant,
  cellColors,
  onCellClick,
  locked = false,
  className = '',
  testId,
}) => {
  const geom = buildPuzzleFaceGeometry(family, size);

  if (variant === 'reticle') {
    const accentStroke = locked ? 'rgba(52, 211, 153, 0.98)' : 'rgba(34, 211, 238, 0.94)';
    const accentSoft = locked ? 'rgba(110, 231, 183, 0.72)' : 'rgba(103, 232, 249, 0.65)';
    const accentFill = locked ? 'rgba(16, 185, 129, 0.08)' : 'rgba(6, 182, 212, 0.04)';
    const bracketsPath = buildVertexBrackets(geom.outlinePolygon, family === 'megaminx' ? 8.5 : 9.5);
    const centerCell = geom.cells.find((c) => c.role === 'center');

    const isDenseGrid = geom.cells.length > 36;
    const isMediumGrid = geom.cells.length > 16;
    const cellStrokeW = isDenseGrid ? 0.65 : isMediumGrid ? 0.8 : 0.95;
    const cellHaloW = isDenseGrid ? 1.25 : isMediumGrid ? 1.55 : 1.85;
    const dotRadius = isDenseGrid ? 0.85 : isMediumGrid ? 1.05 : 1.35;
    const dotHaloRadius = dotRadius + 0.65;

    return (
      <svg
        viewBox="0 0 100 100"
        data-testid={testId}
        data-puzzle-shape={family}
        data-locked={locked ? 'true' : 'false'}
        className={`w-full h-full overflow-visible ${className}`}
        aria-hidden="true"
      >
        {/* High-contrast dark shadow halo under outline so reticle stays legible on bright white stickers */}
        <polygon
          points={pointsToSvgString(geom.outlinePolygon)}
          fill={accentFill}
          stroke="rgba(2, 6, 23, 0.76)"
          strokeWidth="3.8"
          strokeLinejoin="round"
        />
        <polygon
          points={pointsToSvgString(geom.outlinePolygon)}
          fill="none"
          stroke={accentStroke}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />

        {geom.cells.map((cell) => (
          <g key={cell.id}>
            <polygon
              points={pointsToSvgString(cell.points)}
              fill="none"
              stroke="rgba(2, 6, 23, 0.55)"
              strokeWidth={cellHaloW}
              strokeLinejoin="round"
            />
            <polygon
              points={pointsToSvgString(cell.points)}
              fill="none"
              stroke={accentSoft}
              strokeWidth={cellStrokeW}
              strokeLinejoin="round"
            />
            <circle
              cx={cell.cx}
              cy={cell.cy}
              r={dotHaloRadius}
              fill="rgba(2, 6, 23, 0.75)"
            />
            <circle
              cx={cell.cx}
              cy={cell.cy}
              r={dotRadius}
              fill={accentStroke}
            />
          </g>
        ))}

        {/* Center alignment reticle ring */}
        {centerCell && (
          <circle
            cx={centerCell.cx}
            cy={centerCell.cy}
            r={4.2}
            fill="none"
            stroke={accentStroke}
            strokeWidth="0.9"
            strokeDasharray="2 1.5"
          />
        )}

        {/* Shape-matched corner / vertex calibration brackets */}
        {bracketsPath && (
          <>
            <path
              d={bracketsPath}
              fill="none"
              stroke="rgba(2, 6, 23, 0.85)"
              strokeWidth="4.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={bracketsPath}
              fill="none"
              stroke={locked ? '#6ee7b7' : '#67e8f9'}
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 100 100"
      data-testid={testId}
      data-puzzle-shape={family}
      className={`w-full h-full select-none ${className}`}
      role="img"
      aria-label={`${size}x${size} ${family} ${geom.shapeLabel}`}
    >
      <polygon
        points={pointsToSvgString(geom.outlinePolygon)}
        fill="#091122"
        stroke="rgba(56, 189, 248, 0.45)"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {geom.cells.map((cell, idx) => {
        const fillHex =
          cellColors?.[cell.id] ??
          cellColors?.[`${cell.row}-${cell.col}`] ??
          '#1e293b';
        const isPainted = Boolean(
          cellColors?.[cell.id] ?? cellColors?.[`${cell.row}-${cell.col}`]
        );
        return (
          <g
            key={cell.id}
            onClick={onCellClick ? () => onCellClick(cell, idx) : undefined}
            className={onCellClick ? 'cursor-pointer hover:opacity-90' : undefined}
          >
            <polygon
              points={pointsToSvgString(cell.points)}
              fill={fillHex}
              stroke={isPainted ? '#020617' : '#334155'}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {onCellClick && (
              <title>
                {cell.role} ({cell.row + 1},{cell.col + 1}) — tap to paint/adjust
              </title>
            )}
          </g>
        );
      })}
    </svg>
  );
};
