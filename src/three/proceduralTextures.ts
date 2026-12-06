import * as THREE from 'three';
import { BackgroundPreset } from '../types/kubik';

export function createCarbonBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 128, 128);

  const cell = 8;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 128; x += cell) {
      const parity = (x / cell + y / cell) % 2 === 0;
      ctx.fillStyle = parity ? '#9c9c9c' : '#646464';
      ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSmartCubeTileTexture(
  style: 'all-fusion' | 'cyber-circuit' | 'neon-wireframe' | 'titanium-led',
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (style === 'titanium-led' || style === 'all-fusion') {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#e2e8f0');
    grad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Anisotropic brushed metal sheen lines
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.lineWidth = 2;
    for (let y = 8; y < 256; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y - 12);
      ctx.stroke();
    }
  } else if (style === 'neon-wireframe') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 256, 256);
    // Hologram grid lattice
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    for (let i = 32; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 16);
      ctx.lineTo(i, 240);
      ctx.moveTo(16, i);
      ctx.lineTo(240, i);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 256);
  }

  // High-contrast dark carbon bevel frame
  ctx.strokeStyle = '#090f1d';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 238);

  // Neon Wireframe outer hologram glow border
  if (style === 'neon-wireframe' || style === 'all-fusion') {
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 5;
    ctx.strokeRect(22, 22, 212, 212);
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(34, 34, 188, 188);
    ctx.globalAlpha = 1;
  } else {
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 24, 208, 208);
    ctx.globalAlpha = 1;
  }

  // Cyber Circuit sensor traces & central optical microchip
  if (style === 'cyber-circuit' || style === 'all-fusion') {
    ctx.strokeStyle = '#0f172a';
    ctx.globalAlpha = 0.46;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.rect(50, 50, 156, 156);
    ctx.moveTo(24, 128);
    ctx.lineTo(78, 128);
    ctx.lineTo(98, 98);
    ctx.lineTo(158, 98);
    ctx.lineTo(178, 128);
    ctx.lineTo(232, 128);
    ctx.moveTo(128, 24);
    ctx.lineTo(128, 84);
    ctx.moveTo(128, 172);
    ctx.lineTo(128, 232);
    ctx.stroke();

    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(128, 128, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(128, 128, 26, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(128, 128, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Titanium LED corner diode accents
  if (style === 'titanium-led' || style === 'all-fusion') {
    const corners: [number, number][] = [
      [38, 38],
      [218, 38],
      [38, 218],
      [218, 218],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createSmartCircuitOverlayTexture(
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  return createSmartCubeTileTexture('all-fusion', accentHex, maxAnisotropy);
}

export function createStandardTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Crisp satin speedcube tile fill with top-left studio catchlight (stays high-albedo so sticker color stays true)
  const grad = ctx.createRadialGradient(104, 88, 14, 128, 128, 176);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.7, '#f4f7fb');
  grad.addColorStop(1, '#dce4ee');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Dark molded chassis outer lip for deep sticker-seam definition
  ctx.strokeStyle = 'rgba(9, 15, 29, 0.34)';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);

  // Rounded Florian inner chamfer rim
  const pad = 18;
  const radius = 26;
  const inner = 256 - pad * 2;
  ctx.beginPath();
  ctx.roundRect(pad, pad, inner, inner, radius);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Subtle bottom-right shadow bevel inside the rounded tile
  ctx.beginPath();
  ctx.roundRect(pad + 3, pad + 3, inner - 6, inner - 6, Math.max(8, radius - 3));
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Soft-glow frosted enamel tile with calm inner luminous gradient and clean rim.
 */
export function createSoftGlowTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 165);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.58, '#f1f5f9');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.36)';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 244, 244);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 220, 220);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Faceted beveled crystal-glass jewel texture with inner pyramid facets,
 * crisp specular bevel catches, and ultra-clear optical center window so
 * interior characters & bouncing lasers remain sharply visible.
 */
export function createCrystalGlassTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Neutral anti-glare crystal tint so sticker colors stay saturated and interior occupants remain sharp
  const baseGrad = ctx.createLinearGradient(0, 0, 256, 256);
  baseGrad.addColorStop(0, '#eef2f6');
  baseGrad.addColorStop(0.5, '#dde5ee');
  baseGrad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  const pad = 26;
  const inner = 256 - pad * 2;

  // Subtle low-glare top & left facet catches (keeps reflections soft without washing out colors)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(256, 0);
  ctx.lineTo(256 - pad, pad);
  ctx.lineTo(pad, pad);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(pad, pad);
  ctx.lineTo(pad, 256 - pad);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  // Bottom & Right optical shadow edge for crisp sticker separation
  ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(pad, 256 - pad);
  ctx.lineTo(256 - pad, 256 - pad);
  ctx.lineTo(256, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 256);
  ctx.lineTo(256 - pad, 256 - pad);
  ctx.lineTo(256 - pad, pad);
  ctx.closePath();
  ctx.fill();

  // Subtle diagonal crystal corner ridges
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, 8);
  ctx.lineTo(pad, pad);
  ctx.moveTo(248, 8);
  ctx.lineTo(256 - pad, pad);
  ctx.moveTo(8, 248);
  ctx.lineTo(pad, 256 - pad);
  ctx.moveTo(248, 248);
  ctx.lineTo(256 - pad, 256 - pad);
  ctx.stroke();

  // Inner beveled square rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, inner, inner);

  // Crisp sapphire-obsidian outer frame so each sticker reads cleanly
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.lineWidth = 7;
  ctx.strokeRect(3, 3, 250, 250);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Dedicated Printed Circuit Board (PCB) tile texture for the Circuit Puzzle Style:
 * etched copper/gold bus traces, central QFP microchip die, solder vias, and accent LED nodes.
 */
export function createCircuitBoardTileTexture(
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Luminous PCB enamel substrate (preserves face sticker hue readability while looking etched)
  const bg = ctx.createLinearGradient(0, 0, 256, 256);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(0.55, '#d8e4ee');
  bg.addColorStop(1, '#b8c8d8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle silkscreen micro-grid
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.1)';
  ctx.lineWidth = 1.5;
  for (let i = 24; i < 256; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 16);
    ctx.lineTo(i, 240);
    ctx.moveTo(16, i);
    ctx.lineTo(240, i);
    ctx.stroke();
  }

  // Dark PCB solder-mask outer border
  ctx.strokeStyle = '#090f1e';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 238, 238);

  // Copper/gold guard ring
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, 212, 212);

  // Multi-branch 45-degree etched circuit traces
  const drawTrace = (pts: Array<[number, number]>, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
  };

  const traceColor = '#0f172a';
  const accentTrace = accentHex;
  const traces: Array<Array<[number, number]>> = [
    [[24, 68], [62, 68], [88, 94], [104, 94]],
    [[24, 108], [54, 108], [76, 118], [98, 118]],
    [[24, 152], [68, 152], [90, 140], [102, 140]],
    [[24, 190], [64, 190], [88, 166], [106, 166]],
    [[232, 68], [194, 68], [168, 94], [152, 94]],
    [[232, 108], [200, 108], [178, 118], [156, 118]],
    [[232, 152], [188, 152], [166, 140], [154, 140]],
    [[232, 190], [190, 190], [166, 166], [150, 166]],
    [[74, 24], [74, 58], [102, 86], [102, 102]],
    [[128, 24], [128, 96]],
    [[182, 24], [182, 58], [154, 86], [154, 102]],
    [[74, 232], [74, 198], [102, 170], [102, 154]],
    [[128, 232], [128, 160]],
    [[182, 232], [182, 198], [154, 170], [154, 154]],
  ];

  traces.forEach((pts, idx) => {
    drawTrace(pts, traceColor, 5.5);
    drawTrace(pts, idx % 3 === 0 ? accentTrace : '#fbbf24', 2.2);
  });

  // Solder vias at trace endpoints
  const vias: Array<[number, number]> = [
    [42, 68], [42, 152], [214, 108], [214, 190],
    [74, 44], [182, 44], [74, 212], [182, 212],
    [42, 42], [214, 42], [42, 214], [214, 214],
  ];
  for (const [vx, vy] of vias) {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(vx, vy, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(vx, vy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(vx, vy, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central QFP IC Microchip Package
  ctx.fillStyle = '#090f1d';
  ctx.fillRect(96, 96, 64, 64);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(99, 99, 58, 58);

  // IC pin leads
  ctx.fillStyle = '#e2e8f0';
  for (let p = 106; p <= 146; p += 10) {
    ctx.fillRect(p, 91, 4, 5);
    ctx.fillRect(p, 160, 4, 5);
    ctx.fillRect(91, p, 5, 4);
    ctx.fillRect(160, p, 5, 4);
  }

  // Glowing IC core bus emblem
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(112, 112, 32, 32);
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(128, 128, 7, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates an atmospheric gradient sky-dome texture for each user-selectable background environment.
 */
export function createSkyDomeTexture(preset: BackgroundPreset): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  switch (preset) {
    case 'sci-fi-galaxy':
      grad.addColorStop(0, '#020410');
      grad.addColorStop(0.35, '#09112b');
      grad.addColorStop(0.68, '#130b33');
      grad.addColorStop(1, '#02030c');
      break;
    case 'colliding-galaxies':
      grad.addColorStop(0, '#030312');
      grad.addColorStop(0.4, '#1b0933');
      grad.addColorStop(0.7, '#0b1e3b');
      grad.addColorStop(1, '#02040d');
      break;
    case 'galaxy-cluster':
      grad.addColorStop(0, '#02030c');
      grad.addColorStop(0.42, '#0a122e');
      grad.addColorStop(0.75, '#190f35');
      grad.addColorStop(1, '#02030a');
      break;
    case 'black-hole-singularity':
      grad.addColorStop(0, '#010206');
      grad.addColorStop(0.45, '#140806');
      grad.addColorStop(0.76, '#230d05');
      grad.addColorStop(1, '#010205');
      break;
    case 'abnormal-ring-galaxy':
      grad.addColorStop(0, '#040314');
      grad.addColorStop(0.42, '#0f2338');
      grad.addColorStop(0.74, '#290c3b');
      grad.addColorStop(1, '#02040a');
      break;
    case 'sci-fi-wormhole':
      grad.addColorStop(0, '#010714');
      grad.addColorStop(0.45, '#07223a');
      grad.addColorStop(0.76, '#140c36');
      grad.addColorStop(1, '#020510');
      break;
    case 'nebula-aurora':
      grad.addColorStop(0, '#070b1e');
      grad.addColorStop(0.45, '#19133a');
      grad.addColorStop(0.78, '#0f2d3f');
      grad.addColorStop(1, '#050814');
      break;
    case 'cosmic':
      grad.addColorStop(0, '#0f0321');
      grad.addColorStop(0.38, '#340b52');
      grad.addColorStop(0.72, '#1f1047');
      grad.addColorStop(1, '#090314');
      break;
    case 'universe':
      grad.addColorStop(0, '#010206');
      grad.addColorStop(0.48, '#030816');
      grad.addColorStop(0.78, '#040a18');
      grad.addColorStop(1, '#010205');
      break;
    case 'cyber-grid':
      grad.addColorStop(0, '#050816');
      grad.addColorStop(0.55, '#0b1830');
      grad.addColorStop(0.85, '#132a4a');
      grad.addColorStop(1, '#070c1a');
      break;
    case 'studio-daylight':
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.48, '#e2e8f0');
      grad.addColorStop(0.82, '#cbd5e1');
      grad.addColorStop(1, '#94a3b8');
      break;
    case 'midnight-dojo':
      grad.addColorStop(0, '#120a09');
      grad.addColorStop(0.5, '#261310');
      grad.addColorStop(0.85, '#1a1110');
      grad.addColorStop(1, '#0c0707');
      break;
    case 'emerald-horizon':
      grad.addColorStop(0, '#04120e');
      grad.addColorStop(0.5, '#0a2920');
      grad.addColorStop(0.85, '#09221c');
      grad.addColorStop(1, '#030b08');
      break;
    case 'deep-space':
    default:
      grad.addColorStop(0, '#040711');
      grad.addColorStop(0.5, '#091224');
      grad.addColorStop(0.85, '#070d1b');
      grad.addColorStop(1, '#03050c');
      break;
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  if (
    preset === 'sci-fi-galaxy' ||
    preset === 'colliding-galaxies' ||
    preset === 'galaxy-cluster' ||
    preset === 'abnormal-ring-galaxy' ||
    preset === 'sci-fi-wormhole' ||
    preset === 'black-hole-singularity'
  ) {
    const halos =
      preset === 'black-hole-singularity'
        ? [
            { x: 256, y: 245, r: 210, c1: 'rgba(249,115,22,0.28)', c2: 'rgba(220,38,38,0.08)' },
            { x: 180, y: 210, r: 150, c1: 'rgba(253,224,71,0.14)', c2: 'rgba(0,0,0,0)' },
          ]
        : preset === 'colliding-galaxies'
        ? [
            { x: 96, y: 150, r: 175, c1: 'rgba(56,189,248,0.26)', c2: 'rgba(59,130,246,0.08)' },
            { x: 210, y: 245, r: 190, c1: 'rgba(244,114,182,0.26)', c2: 'rgba(168,85,247,0.08)' },
            { x: 345, y: 175, r: 185, c1: 'rgba(168,85,247,0.25)', c2: 'rgba(56,189,248,0.07)' },
            { x: 430, y: 295, r: 170, c1: 'rgba(16,185,129,0.22)', c2: 'rgba(14,165,233,0.06)' },
            { x: 155, y: 365, r: 165, c1: 'rgba(249,115,22,0.22)', c2: 'rgba(236,72,153,0.07)' },
            { x: 270, y: 210, r: 135, c1: 'rgba(254,240,138,0.2)', c2: 'rgba(0,0,0,0)' },
          ]
        : preset === 'abnormal-ring-galaxy'
        ? [
            { x: 256, y: 240, r: 220, c1: 'rgba(20,184,166,0.24)', c2: 'rgba(168,85,247,0.1)' },
            { x: 310, y: 185, r: 155, c1: 'rgba(244,63,94,0.2)', c2: 'rgba(0,0,0,0)' },
          ]
        : preset === 'sci-fi-wormhole'
        ? [
            { x: 256, y: 240, r: 215, c1: 'rgba(6,182,212,0.28)', c2: 'rgba(99,102,241,0.12)' },
          ]
        : [
            { x: 170, y: 185, r: 210, c1: 'rgba(34,211,238,0.22)', c2: 'rgba(59,130,246,0.08)' },
            { x: 350, y: 295, r: 225, c1: 'rgba(168,85,247,0.26)', c2: 'rgba(236,72,153,0.08)' },
            { x: 256, y: 240, r: 150, c1: 'rgba(56,189,248,0.16)', c2: 'rgba(15,23,42,0.0)' },
          ];
    for (const h of halos) {
      const g = ctx.createRadialGradient(h.x, h.y, 8, h.x, h.y, h.r);
      g.addColorStop(0, h.c1);
      g.addColorStop(0.5, h.c2);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
  } else if (preset === 'cosmic') {
    // Rich cosmic magenta/rose/violet plasma clouds & cyan starlight wisps
    const blobs = [
      { x: 145, y: 170, r: 195, c1: 'rgba(232,121,249,0.34)', c2: 'rgba(168,85,247,0.14)' },
      { x: 365, y: 270, r: 210, c1: 'rgba(244,63,94,0.26)', c2: 'rgba(192,132,252,0.10)' },
      { x: 260, y: 340, r: 180, c1: 'rgba(56,189,248,0.22)', c2: 'rgba(99,102,241,0.08)' },
    ];
    for (const b of blobs) {
      const g = ctx.createRadialGradient(b.x, b.y, 12, b.x, b.y, b.r);
      g.addColorStop(0, b.c1);
      g.addColorStop(0.5, b.c2);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
    }
  } else if (preset === 'universe') {
    // Expansive Milky Way galactic stardust band + distant cosmic galaxies
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(-0.55);
    const band = ctx.createLinearGradient(0, -110, 0, 110);
    band.addColorStop(0, 'rgba(0,0,0,0)');
    band.addColorStop(0.28, 'rgba(56,189,248,0.10)');
    band.addColorStop(0.5, 'rgba(186,230,253,0.22)');
    band.addColorStop(0.68, 'rgba(253,224,71,0.11)');
    band.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = band;
    ctx.fillRect(-380, -115, 760, 230);
    ctx.restore();

    // Multi-spectral pinpoint stars across the universe sky dome
    for (let i = 0; i < 160; i++) {
      const x = (i * 73 + 17) % 512;
      const y = (i * 113 + 31) % 512;
      const radius = i % 11 === 0 ? 2.1 : 1.1;
      ctx.fillStyle =
        i % 4 === 0
          ? 'rgba(186,230,253,0.85)'
          : i % 7 === 0
          ? 'rgba(254,240,138,0.8)'
          : 'rgba(248,250,252,0.75)';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Subtle nebula/studio soft ambient glow halo
    const glow = ctx.createRadialGradient(256, 220, 20, 256, 220, 240);
    if (preset === 'nebula-aurora') {
      glow.addColorStop(0, 'rgba(168, 85, 247, 0.24)');
      glow.addColorStop(0.5, 'rgba(6, 182, 212, 0.12)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else if (preset === 'studio-daylight') {
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.48)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    } else if (preset === 'midnight-dojo') {
      glow.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else if (preset === 'emerald-horizon') {
      glow.addColorStop(0, 'rgba(16, 185, 129, 0.18)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 512, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
