import { FormulaEntry, PuzzleFamily } from '../types/kubik';

export const PUZZLE_FORMULAS: FormulaEntry[] = [
  // ============================================================================
  // CUBE (2x2 through 10x10)
  // ============================================================================
  {
    id: 'cube-sexy-move',
    family: 'cube',
    category: 'Beginner & F2L Triggers',
    name: 'Right Trigger (Sexy Move)',
    notation: "R U R' U'",
    description: 'Fundamental 4-move commutator trigger used in F2L corner insertion and OLL setups.',
    movesSavedEstimate: 4,
    minSize: 2,
  },
  {
    id: 'cube-left-trigger',
    family: 'cube',
    category: 'Beginner & F2L Triggers',
    name: 'Left Trigger',
    notation: "L' U' L U",
    description: 'Left-hand mirror of the Sexy Move for symmetric F2L slot insertions.',
    movesSavedEstimate: 4,
    minSize: 2,
  },
  {
    id: 'cube-sledgehammer',
    family: 'cube',
    category: 'Beginner & F2L Triggers',
    name: 'Sledgehammer',
    notation: "R' F R F'",
    description: 'Edge orientation trigger that inserts F2L pairs while flipping top-layer edges.',
    movesSavedEstimate: 3,
    minSize: 2,
  },
  {
    id: 'cube-hedgeslammer',
    family: 'cube',
    category: 'Beginner & F2L Triggers',
    name: 'Hedgeslammer',
    notation: "F R' F' R",
    description: 'Inverse of Sledgehammer used to insert pairs cleanly while preserving oriented edges.',
    movesSavedEstimate: 3,
    minSize: 2,
  },
  {
    id: 'cube-middle-right',
    family: 'cube',
    category: 'Beginner & F2L Triggers',
    name: 'Middle Layer Right Edge Insert',
    notation: "U R U' R' U' F' U F",
    description: 'Inserts a top-layer edge into the front-right middle slot without disturbing the cross.',
    movesSavedEstimate: 4,
    minSize: 3,
  },
  {
    id: 'cube-middle-left',
    family: 'cube',
    category: 'Beginner & F2L Triggers',
    name: 'Middle Layer Left Edge Insert',
    notation: "U' L' U L U F U' F'",
    description: 'Inserts a top-layer edge into the front-left middle slot symmetrically.',
    movesSavedEstimate: 4,
    minSize: 3,
  },
  {
    id: 'cube-ortega-pbl-adj',
    family: 'cube',
    category: '2x2 Ortega & CLL',
    name: 'Ortega Adjacent-Adjacent PBL',
    notation: "R2 U' B2 U2 R2 U' R2",
    description: 'Permutes both top and bottom adjacent corner bars simultaneously on a 2x2.',
    movesSavedEstimate: 7,
    minSize: 2,
  },
  {
    id: 'cube-ortega-pbl-diag',
    family: 'cube',
    category: '2x2 Ortega & CLL',
    name: 'Ortega Diagonal-Diagonal PBL',
    notation: 'R2 F2 R2',
    description: 'Ultra-fast 3-move swap of diagonal corner pairs on both top and bottom layers.',
    movesSavedEstimate: 8,
    minSize: 2,
  },
  {
    id: 'cube-ortega-pbl-one-bar',
    family: 'cube',
    category: '2x2 Ortega & CLL',
    name: 'Ortega Top-Adj Bottom-Solved PBL',
    notation: "R U' R F2 R' U R'",
    description: 'Solves diagonal-to-bar permutation on 2x2 when the bottom layer is diagonal.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'cube-sune',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'Sune (OLL 27)',
    notation: "R U R' U R U2 R'",
    description: 'Orients three top corners clockwise in a fast 7-move right-hand flow.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'cube-antisune',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'Anti-Sune (OLL 26)',
    notation: "R U2 R' U' R U' R'",
    description: 'Orients three top corners counter-clockwise without regripping.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'cube-headlights',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'Headlights / U-Case (OLL 23)',
    notation: "R2 D R' U2 R D' R' U2 R'",
    description: 'Orients two front-facing corners directly when the top cross is already solved.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'cube-chameleon',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'Chameleon / T-Corners (OLL 24)',
    notation: "F R' F' L F R F' L'",
    description: 'Commutator rotating two opposite front/back corners in place.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'cube-pi',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'Pi / Bruno (OLL 22)',
    notation: "R U2 R2 U' R2 U' R2 U2 R",
    description: '2-gen speed algorithm for the Pi four-corner orientation case.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'cube-double-sune',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'H / Double Sune (OLL 21)',
    notation: "R U R' U R U' R' U R U2 R'",
    description: 'Solves the symmetric H corner headlights case with pure R/U triggers.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'cube-fruruf',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'OLL 45 (Line to Cross)',
    notation: "F R U R' U' F'",
    description: 'Direct 6-move top cross orientation from a horizontal edge bar.',
    movesSavedEstimate: 4,
    minSize: 3,
  },
  {
    id: 'cube-l-shape',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'OLL 44 (L-Bar to Cross)',
    notation: "F U R U' R' F'",
    description: 'Orients a front-left L edge pattern directly into the top cross.',
    movesSavedEstimate: 4,
    minSize: 3,
  },
  {
    id: 'cube-t-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'T-Perm',
    notation: "R U R' U' R' F R2 U' R' U' R U R' F'",
    description: 'Swaps two adjacent corners and two opposite edges cleanly on the last layer.',
    movesSavedEstimate: 8,
    minSize: 2,
  },
  {
    id: 'cube-y-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Y-Perm',
    notation: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
    description: 'Swaps two diagonal corners and two adjacent edges on the last layer.',
    movesSavedEstimate: 8,
    minSize: 2,
  },
  {
    id: 'cube-jb-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Jb-Perm',
    notation: "R U R' F' R U R' U' R' F R2 U' R' U'",
    description: 'Fast adjacent corner + edge swap with a solved left bar.',
    movesSavedEstimate: 7,
    minSize: 2,
  },
  {
    id: 'cube-u-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Ua-Perm (3-Edge Cycle)',
    notation: "R U' R U R U R U' R' U' R2",
    description: 'Fast 2-gen edge cycle rotating three top-layer edges counter-clockwise.',
    movesSavedEstimate: 6,
    minSize: 3,
  },
  {
    id: 'cube-ub-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Ub-Perm (3-Edge Reverse)',
    notation: "R2 U R U R' U' R' U' R' U R'",
    description: 'Fast 2-gen edge cycle rotating three top-layer edges clockwise.',
    movesSavedEstimate: 6,
    minSize: 3,
  },
  {
    id: 'cube-aa-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Aa-Perm (3-Corner Cycle)',
    notation: "R' F R' B2 R F' R' B2 R2",
    description: 'Cycles three last-layer corners clockwise around one solved corner.',
    movesSavedEstimate: 7,
    minSize: 2,
  },
  {
    id: 'cube-f-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'F-Perm',
    notation: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R",
    description: 'Permutes an adjacent bar + edge pair cleanly using modified T-Perm flow.',
    movesSavedEstimate: 8,
    minSize: 3,
  },
  {
    id: 'cube-ja-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Ja-Perm (Left Bar Block Swap)',
    notation: "L' U' L F L' U' L U L F' L2 U L U",
    description: 'Left-hand mirror of Jb-Perm swapping an adjacent corner-edge pair cleanly.',
    movesSavedEstimate: 7,
    minSize: 2,
  },
  {
    id: 'cube-h-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'H-Perm (Opposite Edge Swap)',
    notation: "R2 U2 R2 U2 R2 U R2 U2 R2 U2 R2 U'",
    description: 'Swaps opposite front-back and left-right top edges cleanly across 3x3 to 10x10 cubes.',
    movesSavedEstimate: 7,
    minSize: 3,
  },
  {
    id: 'cube-z-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Z-Perm (Adjacent Edge Pair Swap)',
    notation: "R' U' R U' R U R U' R' U R U R2 U' R' U",
    description: '2-gen speed algorithm swapping two diagonal pairs of adjacent last-layer edges.',
    movesSavedEstimate: 7,
    minSize: 3,
  },
  {
    id: 'cube-ab-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Ab-Perm (CCW 3-Corner Cycle)',
    notation: "R2 B2 R F R' B2 R F' R",
    description: 'Cycles three last-layer corners counter-clockwise around one solved corner.',
    movesSavedEstimate: 7,
    minSize: 2,
  },
  {
    id: 'cube-ra-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'Ra-Perm (Adjacent Corner + Edge)',
    notation: "R U' R' U' R U R D R' U' R D' R' U2 R'",
    description: 'Swaps two adjacent corners and a side edge pair cleanly.',
    movesSavedEstimate: 8,
    minSize: 3,
  },
  {
    id: 'cube-oll-bowtie',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'Bowtie / L-Corners (OLL 25)',
    notation: "F' R U R' U' R' F R",
    description: 'Orients two diagonally opposite last-layer corners cleanly.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'cube-oll-dot-cross',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'Dot Case to Cross (OLL 1/2)',
    notation: "F R U R' U' F' U2 F U R U' R' F'",
    description: 'Converts a 0-edge top dot into a complete top cross in one continuous flow.',
    movesSavedEstimate: 6,
    minSize: 3,
  },
  {
    id: 'cube-f2l-corner-in-slot',
    family: 'cube',
    category: 'Beginner & F2L Triggers',
    name: 'F2L Split Pair Insert (U R U\' R\')',
    notation: "U R U' R' U R U' R'",
    description: 'Pairs and drops a top-layer corner and edge together into the front-right slot.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'cube-big-slice-comm',
    family: 'cube',
    category: 'Big Cubes (4x4–10x10)',
    name: 'Inner Slice Center Commutator',
    notation: "2R U 2L' U' 2R' U 2L U'",
    description: 'Cycles three inner center pieces on 4x4 through 10x10 cubes without disturbing outer layers.',
    movesSavedEstimate: 7,
    minSize: 4,
  },
  {
    id: 'cube-big-edge-flip',
    family: 'cube',
    category: 'Big Cubes (4x4–10x10)',
    name: 'OLL Edge Flip Parity',
    notation: "2R U2 2R' F2 2R F2 2L' U2 2L",
    description: 'Flips paired inner-slice wing edges on even-layered and big cubes.',
    movesSavedEstimate: 6,
    minSize: 4,
  },
  {
    id: 'cube-pll-parity',
    family: 'cube',
    category: 'Big Cubes (4x4–10x10)',
    name: 'PLL Opposite Edge Parity',
    notation: '2R2 U2 2R2 U2 2R2 U2',
    description: 'Fixes single-edge-pair swap parity across 4x4, 6x6, 8x8, and 10x10 cubes.',
    movesSavedEstimate: 8,
    minSize: 4,
  },
  {
    id: 'cube-wing-swap',
    family: 'cube',
    category: 'Big Cubes (4x4–10x10)',
    name: 'Last-2-Edges Slice Flip',
    notation: "2U' R U R' F R' F' R 2U",
    description: 'Pairs the last two edge groups by slicing, flipping, and slicing back.',
    movesSavedEstimate: 6,
    minSize: 4,
  },
  {
    id: 'cube-oblique-comm',
    family: 'cube',
    category: 'Big Cubes (4x4–10x10)',
    name: 'Deep Oblique Center Commutator (6x6–10x10)',
    notation: "3R U 2R' U' 3R' U 2R U'",
    description: 'Targeted multi-slice commutator for solving inner oblique center orbits on 6x6–10x10.',
    movesSavedEstimate: 8,
    minSize: 6,
  },
  {
    id: 'cube-oll-t-shape',
    family: 'cube',
    category: 'OLL (Orientation)',
    name: 'OLL 33 (T-Shape Keyhole)',
    notation: "R U R' U' R' F R F'",
    description: 'Pairs Sexy Move + Sledgehammer to orient a compact T-bar in 8 fluid moves.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'cube-v-perm',
    family: 'cube',
    category: 'PLL (Permutation)',
    name: 'V-Perm (Diagonal Corner + Edge Swap)',
    notation: "R' U R' U' R D' R' D R' U D' R2 U' R2 D R2",
    description: 'Clean diagonal 2x2 block + opposite edge-corner swap without cube rotations.',
    movesSavedEstimate: 8,
    minSize: 3,
  },

  // ============================================================================
  // PYRAMINX (2x2 through 10x10)
  // ============================================================================
  {
    id: 'pyra-2x2-tip-cw',
    family: 'pyraminx',
    category: '2x2 Tip Alignment',
    name: '2x2 Triple Tip Align (CW)',
    notation: 'R U L',
    description: 'Aligns clockwise corner tips across the top and front faces on a 2x2 Pyraminx.',
    movesSavedEstimate: 3,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'pyra-2x2-tip-ccw',
    family: 'pyraminx',
    category: '2x2 Tip Alignment',
    name: '2x2 Triple Tip Align (CCW)',
    notation: "R' U' L'",
    description: 'Counter-clockwise 3-tip alignment finish for 2x2 Pyraminx.',
    movesSavedEstimate: 3,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'pyra-sledge',
    family: 'pyraminx',
    category: 'Core Triggers',
    name: 'Pyraminx Sledgehammer',
    notation: "2R' 2L 2R 2L'",
    description: 'Core 4-move tetrahedral edge-layer trigger for flipping front-upper edges.',
    movesSavedEstimate: 4,
    minSize: 3,
  },
  {
    id: 'pyra-hedge',
    family: 'pyraminx',
    category: 'Core Triggers',
    name: 'Pyraminx Hedgeslammer',
    notation: "2L 2R' 2L' 2R",
    description: 'Reverse 4-move edge-layer trigger used in L3E setups and V-slot edge flips.',
    movesSavedEstimate: 4,
    minSize: 3,
  },
  {
    id: 'pyra-cw-cycle',
    family: 'pyraminx',
    category: 'Last Layer (L3E)',
    name: 'Clockwise 3-Edge Cycle',
    notation: "2R 2U 2R' 2U 2R 2U 2R'",
    description: 'Cycles the three upper layer edges clockwise cleanly without disturbing tips.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'pyra-ccw-cycle',
    family: 'pyraminx',
    category: 'Last Layer (L3E)',
    name: 'Counter-Clockwise 3-Edge Cycle',
    notation: "2R 2U' 2R' 2U' 2R 2U' 2R'",
    description: 'Cycles the three upper layer edges counter-clockwise cleanly.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'pyra-2flip',
    family: 'pyraminx',
    category: 'Last Layer (L3E)',
    name: 'Pure 2-Edge Flip',
    notation: "2R' 2L 2R 2L' 2U 2L' 2U' 2L",
    description: 'Flips the two front upper edges cleanly in place without permuting the rest.',
    movesSavedEstimate: 6,
    minSize: 3,
  },
  {
    id: 'pyra-left-cycle',
    family: 'pyraminx',
    category: 'Last Layer (L3E)',
    name: 'Left-Hand 3-Edge Cycle',
    notation: "2L' 2U' 2L 2U' 2L' 2U' 2L",
    description: 'Left-hand mirror cycle for fast L3E finishes.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'pyra-keyhole',
    family: 'pyraminx',
    category: 'V-First & Keyhole',
    name: 'Keyhole V-Edge Insertion (Right)',
    notation: "2R 2U' 2R' 2L' 2U 2L",
    description: 'Slides a front-right edge into the base V without breaking solved blocks.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'pyra-keyhole-left',
    family: 'pyraminx',
    category: 'V-First & Keyhole',
    name: 'Keyhole V-Edge Insertion (Left)',
    notation: "2L' 2U 2L 2R 2U' 2R'",
    description: 'Left-side mirror insertion into the base V without disturbing existing edges.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'pyra-l3e-right-flip',
    family: 'pyraminx',
    category: 'Last Layer (L3E)',
    name: 'Flipped 3-Edge Cycle (Right)',
    notation: "2L 2R' 2L' 2R 2U' 2R 2U 2R'",
    description: 'Solves L3E when two edges are flipped and require a U-layer insert.',
    movesSavedEstimate: 6,
    minSize: 3,
  },
  {
    id: 'pyra-l3e-left-flip',
    family: 'pyraminx',
    category: 'Last Layer (L3E)',
    name: 'Flipped 3-Edge Cycle (Left)',
    notation: "2R' 2L 2R 2L' 2U' 2L' 2U 2L",
    description: 'Flips two front edges and finishes with a left-side insert.',
    movesSavedEstimate: 6,
    minSize: 3,
  },
  {
    id: 'pyra-oka-swap',
    family: 'pyraminx',
    category: 'L4E / Oka / Nutella',
    name: 'Oka Top-Edge Direct Solve',
    notation: "2R 2U' 2R' 2U' 2R 2U 2R'",
    description: 'Direct Oka-method top-edge completion from an aligned back anchor.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'pyra-nutella-case',
    family: 'pyraminx',
    category: 'L4E / Oka / Nutella',
    name: 'Nutella 2-Edge + Front Flip',
    notation: "2L' 2U 2L 2U' 2R 2U' 2R'",
    description: 'Fast Nutella transition solving two upper-back edges while seating front-right.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'pyra-wo-bell',
    family: 'pyraminx',
    category: 'L4E / Oka / Nutella',
    name: 'WO / Bell L4E Back-Edge Insert',
    notation: "2U 2R 2U' 2R' 2L 2R' 2L' 2R",
    description: 'Resolves the 4th-edge back slot and upper-layer flip simultaneously.',
    movesSavedEstimate: 6,
    minSize: 3,
  },
  {
    id: 'pyra-top-4x4-parity',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: '4x4 Master Pyraminx Edge Parity',
    notation: "2R 3U 2R' 3U 2R 3U 2R'",
    description: 'Cycles three middle-band edges cleanly on 4x4 Master Pyraminx.',
    movesSavedEstimate: 6,
    minSize: 4,
    targetSize: 4,
  },
  {
    id: 'pyra-inner-layer',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: 'Inner Layer Center Commutator',
    notation: "3R 2U 3R' 2U' 2L' 2U 2L 2U'",
    description: 'Manipulates inner tetrahedral center triangles on 4x4–10x10 Pyraminx grids.',
    movesSavedEstimate: 6,
    minSize: 4,
  },
  {
    id: 'pyra-wing-flip',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: 'Master Wing Edge Flip',
    notation: "2R' L 2R L' U 2R U'",
    description: 'Swaps and flips inner edge wings across 4x4–10x10 Master Pyraminx puzzles.',
    movesSavedEstimate: 6,
    minSize: 4,
  },
  {
    id: 'pyra-giga-slice',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: 'Giga Deep-Slice Center Orbit (6x6–10x10)',
    notation: "3R 4U 3R' 4U' 2R 4U 2R' 4U'",
    description: 'Cycles deep inner triangle centers on 6x6 through 10x10 Pyraminx variants.',
    movesSavedEstimate: 7,
    minSize: 6,
  },

  // ============================================================================
  // MEGAMINX (2x2 through 10x10)
  // ============================================================================
  {
    id: 'mega-sledge',
    family: 'megaminx',
    category: 'Last Layer EO (Star)',
    name: 'Dodecahedron Star Edge Flip (FRUF)',
    notation: "F R U R' U' F'",
    description: 'Orients edges on the upper pentagonal star without breaking lower F2L blocks.',
    movesSavedEstimate: 4,
    minSize: 2,
  },
  {
    id: 'mega-eo-l',
    family: 'megaminx',
    category: 'Last Layer EO (Star)',
    name: 'Pentagonal L-Bar Edge Flip',
    notation: "F U R U' R' F'",
    description: 'Solves adjacent-edge last-layer star orientation in one 6-move trigger.',
    movesSavedEstimate: 4,
    minSize: 2,
  },
  {
    id: 'mega-sune',
    family: 'megaminx',
    category: 'Last Layer CO (Corners)',
    name: 'Megaminx Sune (Pentagonal)',
    notation: "R U R' U R U' U' R'",
    description: 'Twists three upper pentagonal corners cleanly while keeping all F2L/S2L blocks intact.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'mega-antisune',
    family: 'megaminx',
    category: 'Last Layer CO (Corners)',
    name: 'Megaminx Anti-Sune (Pentagonal)',
    notation: "R U2 R' U' R U' R'",
    description: 'Counter-clockwise pentagonal corner orientation twist preserving all lower layers.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'mega-double-sune',
    family: 'megaminx',
    category: 'Last Layer CO (Corners)',
    name: 'Pentagonal Double Sune',
    notation: "R U R' U R U' R' U R U' U' R'",
    description: 'Orients pairs of U-star corners in one continuous R/U trigger without breaking S2L.',
    movesSavedEstimate: 7,
    minSize: 2,
  },
  {
    id: 'mega-ep',
    family: 'megaminx',
    category: 'Last Layer Permutation',
    name: 'Star Edge & Corner Perm (U-Layer)',
    notation: "R U R' U R' U' R2 U' R' U R' U R",
    description: 'Permutes last-layer pentagonal star edges cleanly without disturbing lower layers.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'mega-niklas',
    family: 'megaminx',
    category: 'Last Layer Permutation',
    name: 'Megaminx Niklas (Pure 3-Corner Cycle)',
    notation: "L' U2 R U' U' L U2 R' U' U'",
    description: 'True pentagonal commutator cycling exactly three U-layer corners while preserving edges and S2L.',
    movesSavedEstimate: 7,
    minSize: 2,
  },
  {
    id: 'mega-t-perm',
    family: 'megaminx',
    category: 'Last Layer Permutation',
    name: 'Megaminx T-Perm (U-Star PLL)',
    notation: "R U R' U' R' F R2 U' R' U' R U R' F'",
    description: 'Swaps adjacent U-pentagon corners and star edges without disturbing lower F2L/S2L.',
    movesSavedEstimate: 8,
    minSize: 3,
  },
  {
    id: 'mega-jb-perm',
    family: 'megaminx',
    category: 'Last Layer Permutation',
    name: 'Megaminx Jb-Perm (U-Star PLL)',
    notation: "R U R' F' R U R' U' R' F R2 U' R' U'",
    description: 'Fast adjacent bar permutation on the upper pentagonal face.',
    movesSavedEstimate: 8,
    minSize: 3,
  },
  {
    id: 'mega-fr-pair',
    family: 'megaminx',
    category: 'F2L & S2L Pairs',
    name: 'FR-Face S2L Pair Insert',
    notation: "FR U FR' U' R' U R",
    description: 'Inserts second-layer (S2L) pentagonal corner-edge pairs using the FR face.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'mega-big-slice',
    family: 'megaminx',
    category: 'Kilominx / Gigaminx (4x4–10x10)',
    name: 'Deep Layer Pentagonal Shift',
    notation: "2U R 2U' R' 2U R' U'",
    description: 'Aligns inner ring edges on 4x4–10x10 Megaminx puzzles.',
    movesSavedEstimate: 6,
    minSize: 4,
  },
  {
    id: 'mega-teraminx-comm',
    family: 'megaminx',
    category: 'Kilominx / Gigaminx (4x4–10x10)',
    name: 'Multi-Ring Center Commutator (6x6–10x10)',
    notation: "3U R 2U' R' 3U' R 2U R'",
    description: 'Cycles inner star center orbits across Gigaminx through Teraminx (6x6–10x10).',
    movesSavedEstimate: 8,
    minSize: 6,
  },

  // ============================================================================
  // SKEWB (2x2 through 10x10)
  // ============================================================================
  {
    id: 'skewb-sledge',
    family: 'skewb',
    category: '2x2 Classic Skewb Core',
    name: 'Skewb Sledgehammer',
    notation: "R' L R L'",
    description: 'Standard 4-move classic Skewb algorithm swapping centers and twisting corners.',
    movesSavedEstimate: 4,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'skewb-hedge',
    family: 'skewb',
    category: '2x2 Classic Skewb Core',
    name: 'Hedgeslammer',
    notation: "L R' L' R",
    description: 'Inverse of Sledgehammer used to orient corners in opposite polarity.',
    movesSavedEstimate: 4,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'skewb-triple-sledge',
    family: 'skewb',
    category: '2x2 Classic Skewb Core',
    name: 'Opposite Center Swap (Double Sledge)',
    notation: "R' L R L' U R' L R L'",
    description: 'Swaps opposite centers cleanly with back-to-back corner Sledgehammers.',
    movesSavedEstimate: 5,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'skewb-u-perm',
    family: 'skewb',
    category: '2x2 Classic Skewb Core',
    name: 'Skewb U-Perm (3-Center Cycle)',
    notation: "R' L R L' B L' R' L R",
    description: 'Cycles three face centers in a U-pattern while keeping corners solved.',
    movesSavedEstimate: 6,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'skewb-z-perm',
    family: 'skewb',
    category: '2x2 Classic Skewb Core',
    name: 'Skewb Z-Perm (Adjacent Center Swap)',
    notation: "R' L R L' U' L R' L' R U",
    description: 'Swaps two pairs of adjacent centers simultaneously using conjugated triggers.',
    movesSavedEstimate: 7,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'skewb-pi-sledge',
    family: 'skewb',
    category: '2x2 Classic Skewb Core',
    name: 'Pi + Sledgehammer Finish',
    notation: "R' L R L' R' L R L'",
    description: 'Orients the Pi corner configuration in a pure 8-move double sledge.',
    movesSavedEstimate: 5,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'skewb-peanut',
    family: 'skewb',
    category: '2x2 Classic Skewb Core',
    name: 'Peanut Corner Twist',
    notation: "L R' L' R B R' L R L'",
    description: 'Solves diagonal Peanut corner orientation cleanly across the B axis.',
    movesSavedEstimate: 5,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'skewb-swirl',
    family: 'skewb',
    category: '2x2 Classic Skewb Core',
    name: 'Swirl Center-Corner Orbit',
    notation: "R B' R' B R' L R L'",
    description: 'Combines back-right setup with Sledgehammer to align swirled centers.',
    movesSavedEstimate: 5,
    minSize: 2,
    targetSize: 2,
  },
  {
    id: 'skewb-3x3-sledge',
    family: 'skewb',
    category: 'Master Skewb (3x3–10x10)',
    name: '3x3 Skewb Deep Sledgehammer',
    notation: "2R' 2L 2R 2L'",
    description: 'Intersecting inner-diagonal Sledgehammer for 3x3 through 10x10 Skewb puzzles.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'skewb-3x3-hedge',
    family: 'skewb',
    category: 'Master Skewb (3x3–10x10)',
    name: '3x3 Skewb Deep Hedgeslammer',
    notation: "2L 2R' 2L' 2R",
    description: 'Inverse deep-diagonal trigger for 3x3+ Skewb corner-center restoration.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'skewb-master-slice',
    family: 'skewb',
    category: 'Master Skewb (4x4–10x10)',
    name: 'Master Skewb Inner Slice Cycle',
    notation: "2R' L 2R L' U 2L R' 2L' R",
    description: 'Cycles inner diagonal diamond centers on 4x4–10x10 Skewb grids.',
    movesSavedEstimate: 7,
    minSize: 4,
  },
  {
    id: 'skewb-elite-parity',
    family: 'skewb',
    category: 'Master Skewb (4x4–10x10)',
    name: 'Deep Skewb Center Orbit (6x6–10x10)',
    notation: "3R' 2L 3R 2L' U 3R' 2L 3R 2L'",
    description: 'Resolves deep multi-layer diagonal center orbits on 6x6–10x10 Skewb.',
    movesSavedEstimate: 8,
    minSize: 6,
  },

  // ============================================================================
  // AXIS CUBE (2x2 through 10x10)
  // ============================================================================
  {
    id: 'axis-trigger',
    family: 'axis',
    category: 'Shape Triggers',
    name: 'Axis Right Trigger',
    notation: "R U R' U'",
    description: 'Core 4-move shape-shifting trigger adapted to diagonally cut Axis layers.',
    movesSavedEstimate: 4,
    minSize: 2,
  },
  {
    id: 'axis-sledge',
    family: 'axis',
    category: 'Shape Triggers',
    name: 'Axis Sledgehammer',
    notation: "R' F R F'",
    description: 'Reorients bi-color center wedges and triangular edges across diagonal cuts.',
    movesSavedEstimate: 3,
    minSize: 2,
  },
  {
    id: 'axis-orient-center',
    family: 'axis',
    category: 'Center Orientation',
    name: 'Axis Center 90° Twist',
    notation: "R U R' U R U R' U R U R' U",
    description: 'Rotates the U-face bi-color center piece without displacing edges.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'axis-orient-center-180',
    family: 'axis',
    category: 'Center Orientation',
    name: 'Axis Center 180° Spin',
    notation: "R U R' U R U R' U R U R' U R U R' U R U R' U",
    description: 'Flips a 180-degree rotated two-color Axis center wedge back into alignment.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'axis-middle-insert',
    family: 'axis',
    category: 'Middle Layer',
    name: 'Middle Triangle Wedge Insert',
    notation: "U R U' R' U' F' U F",
    description: 'Slots a single-color triangular wing into the asymmetric middle equatorial ring.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'axis-cross-eo',
    family: 'axis',
    category: 'Last Layer Shape',
    name: 'Axis Last-Layer Shape Cross',
    notation: "F R U R' U' F'",
    description: 'Restores the flat cubic silhouette of the last-layer cross from a jagged bar.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'axis-sune',
    family: 'axis',
    category: 'Last Layer Shape',
    name: 'Asymmetric Sune Shape Align',
    notation: "R U R' U R U2 R'",
    description: 'Twists three asymmetric Axis corners until their flat cube faces lock flush.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'axis-shape-align',
    family: 'axis',
    category: 'Last Layer Shape',
    name: 'Axis Trapezoid Corner Cycle (Niklas)',
    notation: "U R U' L' U R' U' L",
    description: 'Niklas commutator adapted to cycle asymmetric Axis Cube corners.',
    movesSavedEstimate: 6,
    minSize: 2,
  },
  {
    id: 'axis-slice-pair',
    family: 'axis',
    category: 'Big Axis (4x4–10x10)',
    name: 'Rotated Inner Slice Sync',
    notation: "2R U 2R' U' 2L' U 2L",
    description: 'Pairs asymmetric inner trapezoidal edges on large Axis Cube grids.',
    movesSavedEstimate: 6,
    minSize: 4,
  },
  {
    id: 'axis-deep-parity',
    family: 'axis',
    category: 'Big Axis (4x4–10x10)',
    name: 'Deep Axis Wing Parity (6x6–10x10)',
    notation: "3R U2 3R' F2 3R F2 3L' U2 3L",
    description: 'Resolves single-wing orientation parity on 6x6 through 10x10 Axis Cubes.',
    movesSavedEstimate: 7,
    minSize: 6,
  },

  // ============================================================================
  // MIRROR CUBE (2x2 through 10x10)
  // ============================================================================
  {
    id: 'mirror-height-trigger',
    family: 'mirror',
    category: 'Shape Triggers',
    name: 'Mirror Right Trigger (Height Swap)',
    notation: "R U R' U'",
    description: 'Standard 4-move commutator adapted for aligning asymmetric Mirror Cube corners by height.',
    movesSavedEstimate: 4,
    minSize: 2,
  },
  {
    id: 'mirror-sledgehammer',
    family: 'mirror',
    category: 'Shape Triggers',
    name: 'Mirror Sledgehammer',
    notation: "R' F R F'",
    description: 'Inserts F2L height pairs while flattening two top-layer edge slabs.',
    movesSavedEstimate: 3,
    minSize: 2,
  },
  {
    id: 'mirror-middle-right',
    family: 'mirror',
    category: 'Middle Slab Pairing',
    name: 'Middle Right Slab Insert',
    notation: "U R U' R' U' F' U F",
    description: 'Slots an equatorial edge block into the right middle layer matching adjacent slab thickness.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'mirror-middle-left',
    family: 'mirror',
    category: 'Middle Slab Pairing',
    name: 'Middle Left Slab Insert',
    notation: "U' L' U L U F U' F'",
    description: 'Slots an equatorial edge block into the left middle layer by width recognition.',
    movesSavedEstimate: 5,
    minSize: 3,
  },
  {
    id: 'mirror-flush-cross',
    family: 'mirror',
    category: 'Last Layer Height (OLL)',
    name: 'Flatten Top Cross (FRUF)',
    notation: "F R U R' U' F'",
    description: 'Levels raised edge bars flush with the top center slab height.',
    movesSavedEstimate: 4,
    minSize: 3,
  },
  {
    id: 'mirror-sune',
    family: 'mirror',
    category: 'Last Layer Height (OLL)',
    name: 'Mirror Sune (3-Corner Level)',
    notation: "R U R' U R U2 R'",
    description: 'Rotates three uneven top corners until their flat tops lock level with the U slab.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'mirror-antisune',
    family: 'mirror',
    category: 'Last Layer Height (OLL)',
    name: 'Mirror Anti-Sune',
    notation: "R U2 R' U' R U' R'",
    description: 'Counter-clockwise 3-corner height leveling trigger.',
    movesSavedEstimate: 5,
    minSize: 2,
  },
  {
    id: 'mirror-t-perm',
    family: 'mirror',
    category: 'Last Layer Shape (PLL)',
    name: 'Mirror T-Perm (Adjacent Block Swap)',
    notation: "R U R' U' R' F R2 U' R' U' R U R' F'",
    description: 'Swaps two protruding corners and opposite overhang edges back to flush rectangular bounds.',
    movesSavedEstimate: 8,
    minSize: 2,
  },
  {
    id: 'mirror-ua-perm',
    family: 'mirror',
    category: 'Last Layer Shape (PLL)',
    name: 'Mirror Ua-Perm (3-Edge Overhang Cycle)',
    notation: "R U' R U R U R U' R' U' R2",
    description: 'Cycles three mismatched thickness edges into flush face alignment.',
    movesSavedEstimate: 6,
    minSize: 3,
  },
  {
    id: 'mirror-big-slice-comm',
    family: 'mirror',
    category: 'Big Mirror (4x4–10x10)',
    name: 'Inner Slab Center Commutator',
    notation: "2R U 2L' U' 2R' U 2L U'",
    description: 'Levels inner center tiles across thin and thick 4x4–10x10 Mirror Cube slabs.',
    movesSavedEstimate: 7,
    minSize: 4,
  },
  {
    id: 'mirror-deep-parity',
    family: 'mirror',
    category: 'Big Mirror (4x4–10x10)',
    name: 'Deep Mirror Wing Parity (6x6–10x10)',
    notation: "3R U2 3R' F2 3R F2 3L' U2 3L",
    description: 'Resolves protruding single-wing height parity on 6x6 through 10x10 Mirror Cubes.',
    movesSavedEstimate: 8,
    minSize: 6,
  },

  // ============================================================================
  // EXPLICIT SIZE-INDEXED ALGORITHMS (5x5 through 10x10 across all 6 families)
  // ============================================================================
  // --- CUBE 5x5 .. 10x10 ---
  {
    id: 'cube-5x5-edge-parity',
    family: 'cube',
    category: '5x5–10x10 Big Cube Reduction',
    name: '5x5 Edge Flip Parity (Tredge)',
    notation: "2R U2 2R U2 F2 2R F2 2L' U2 2L U2 2R2",
    description: 'Flips the central wing pair of a 5x5 tredge without disturbing outer centers.',
    movesSavedEstimate: 9,
    minSize: 5,
    targetSize: 5,
  },
  {
    id: 'cube-6x6-oblique',
    family: 'cube',
    category: '5x5–10x10 Big Cube Reduction',
    name: '6x6 Outer-Oblique Center Cycle',
    notation: "3R U 2L' U' 3R' U 2L U'",
    description: 'Swaps 6x6 inner center tiles cleanly between adjacent faces.',
    movesSavedEstimate: 8,
    minSize: 6,
    targetSize: 6,
  },
  {
    id: 'cube-7x7-l2c',
    family: 'cube',
    category: '5x5–10x10 Big Cube Reduction',
    name: '7x7 Last-Two-Centers Commutator',
    notation: "3R U 2R' U' 3R' U 2R U' 3L' U' 2L U 3L U' 2L' U",
    description: 'Solves trapped oblique center pairs on the final two 7x7 faces.',
    movesSavedEstimate: 10,
    minSize: 7,
    targetSize: 7,
  },
  {
    id: 'cube-8x8-parity',
    family: 'cube',
    category: '5x5–10x10 Big Cube Reduction',
    name: '8x8 Deep Wing OLL Parity',
    notation: "4R U2 4R' F2 4R F2 4L' U2 4L",
    description: 'Resolves deep 4th-slice wing orientation parity on 8x8–10x10 cubes.',
    movesSavedEstimate: 9,
    minSize: 8,
    targetSize: 8,
  },
  {
    id: 'cube-9x9-center-orbit',
    family: 'cube',
    category: '5x5–10x10 Big Cube Reduction',
    name: '9x9 Multi-Ring Center Orbit',
    notation: "4R U 3R' U' 4R' U 3R U' 2R U 2L' U' 2R' U 2L U'",
    description: 'Aligns nested 4th and 3rd center orbits simultaneously on 9x9–10x10 cubes.',
    movesSavedEstimate: 10,
    minSize: 9,
    targetSize: 9,
  },
  {
    id: 'cube-10x10-core-comm',
    family: 'cube',
    category: '5x5–10x10 Big Cube Reduction',
    name: '10x10 Innermost 5th-Slice Commutator',
    notation: "5R U 4R' U' 5R' U 4R U'",
    description: 'Precision commutator targeting the innermost 5th slice of a 10x10 cube.',
    movesSavedEstimate: 11,
    minSize: 10,
    targetSize: 10,
  },

  // --- MEGAMINX 3x3, 5x5, 7x7, 8x8, 9x9, 10x10 ---
  {
    id: 'mega-3x3-pll-cw',
    family: 'megaminx',
    category: '3x3 Megaminx PLL',
    name: 'Megaminx Corner 3-Cycle (Commutator)',
    notation: "F R' F' L F R F' L'",
    description: 'Cycles three upper pentagonal corners cleanly on 3x3 Megaminx without disturbing S2L.',
    movesSavedEstimate: 7,
    minSize: 3,
    targetSize: 3,
  },
  {
    id: 'mega-5x5-gigaminx-wing',
    family: 'megaminx',
    category: 'Kilominx / Gigaminx (4x4–10x10)',
    name: '5x5 Gigaminx Wing Edge Pair',
    notation: "2R U 2R' U' FR U' FR'",
    description: 'Pairs outer-to-inner wing edges on a 5x5 Gigaminx without breaking centers.',
    movesSavedEstimate: 7,
    minSize: 5,
    targetSize: 5,
  },
  {
    id: 'mega-7x7-teraminx-star',
    family: 'megaminx',
    category: 'Kilominx / Gigaminx (4x4–10x10)',
    name: '7x7 Teraminx Star Center Cycle',
    notation: "3R U 3R' U' 2R U 2R' U'",
    description: 'Cycles 3rd-ring star center points across 7x7 Teraminx pentagons.',
    movesSavedEstimate: 9,
    minSize: 7,
    targetSize: 7,
  },
  {
    id: 'mega-8x8-petaminx-wing',
    family: 'megaminx',
    category: 'Kilominx / Gigaminx (4x4–10x10)',
    name: '8x8 Inner Pentagon Ring Flip',
    notation: "4U R 4U' R' 4U R' U'",
    description: 'Adjusts 4th-ring pentagonal edges cleanly on 8x8–10x10 Megaminx.',
    movesSavedEstimate: 9,
    minSize: 8,
    targetSize: 8,
  },
  {
    id: 'mega-9x9-petaminx-comm',
    family: 'megaminx',
    category: 'Kilominx / Gigaminx (4x4–10x10)',
    name: '9x9 Petaminx Oblique Commutator',
    notation: "4R U 3R' U' 4R' U 3R U'",
    description: 'Solves nested oblique pentagonal center points on 9x9 Petaminx.',
    movesSavedEstimate: 10,
    minSize: 9,
    targetSize: 9,
  },
  {
    id: 'mega-10x10-examinx',
    family: 'megaminx',
    category: 'Kilominx / Gigaminx (4x4–10x10)',
    name: '10x10 Deepest Core Pentagram Sync',
    notation: "5U R 4U' R' 5U' R 4U R'",
    description: 'Balances the deepest 5th-ring pentagram centers on 10x10 Megaminx.',
    movesSavedEstimate: 11,
    minSize: 10,
    targetSize: 10,
  },

  // --- MIRROR CUBE 4x4, 5x5, 7x7, 8x8, 9x9, 10x10 ---
  {
    id: 'mirror-4x4-parity',
    family: 'mirror',
    category: 'Big Mirror (4x4–10x10)',
    name: '4x4 Mirror Slab OLL Parity',
    notation: "2R U2 2R' F2 2R F2 2L' U2 2L",
    description: 'Flips protruding paired edge slabs flush on 4x4+ Mirror Cubes.',
    movesSavedEstimate: 8,
    minSize: 4,
    targetSize: 4,
  },
  {
    id: 'mirror-5x5-edge-parity',
    family: 'mirror',
    category: 'Big Mirror (4x4–10x10)',
    name: '5x5 Mirror Tredge Level Parity',
    notation: "2R U2 2R U2 F2 2R F2 2L' U2 2L U2 2R2",
    description: 'Flips middle-slab wing steps so 5x5 Mirror edges sit completely flat.',
    movesSavedEstimate: 9,
    minSize: 5,
    targetSize: 5,
  },
  {
    id: 'mirror-7x7-slab-comm',
    family: 'mirror',
    category: 'Big Mirror (4x4–10x10)',
    name: '7x7 Stepped Slab Center Commutator',
    notation: "3R U 2R' U' 3R' U 2R U'",
    description: 'Levels oblique stepped center tiles across 7x7–10x10 Mirror Cubes.',
    movesSavedEstimate: 9,
    minSize: 7,
    targetSize: 7,
  },
  {
    id: 'mirror-8x8-wing-align',
    family: 'mirror',
    category: 'Big Mirror (4x4–10x10)',
    name: '8x8 Deep Wing Thickness Swap',
    notation: "4R U2 4R' F2 4R F2 4L' U2 4L",
    description: 'Re-aligns 4th-slice Mirror wing slabs back into cuboid silhouette.',
    movesSavedEstimate: 10,
    minSize: 8,
    targetSize: 8,
  },
  {
    id: 'mirror-9x9-multi-slab',
    family: 'mirror',
    category: 'Big Mirror (4x4–10x10)',
    name: '9x9 Multi-Thickness Slab Orbit',
    notation: "4R U 3R' U' 4R' U 3R U'",
    description: 'Swaps thin and thick inner center blocks cleanly on 9x9 Mirror Cube.',
    movesSavedEstimate: 10,
    minSize: 9,
    targetSize: 9,
  },
  {
    id: 'mirror-10x10-monolith',
    family: 'mirror',
    category: 'Big Mirror (4x4–10x10)',
    name: '10x10 Core Slab Leveler',
    notation: "5R U 4R' U' 5R' U 4R U'",
    description: 'Precision 5th-slice leveling commutator for the 10x10 Mirror Monolith.',
    movesSavedEstimate: 11,
    minSize: 10,
    targetSize: 10,
  },

  // --- PYRAMINX 3x3, 5x5, 7x7, 8x8, 9x9, 10x10 ---
  {
    id: 'pyra-3x3-l3e-v',
    family: 'pyraminx',
    category: 'Last Layer (L3E)',
    name: '3x3 Pyraminx 2-Flip + U Align',
    notation: "2R' 2L 2R 2L' 2U 2L' 2U' 2L 2U'",
    description: 'Fast 3x3 Pyraminx last-3-edge orientation and upper cap finish.',
    movesSavedEstimate: 6,
    minSize: 3,
    targetSize: 3,
  },
  {
    id: 'pyra-5x5-professor',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: '5x5 Professor Pyraminx Slice Comm',
    notation: "3R 4U 3R' 4U' 2R 4U 2R' 4U'",
    description: 'Swaps inner center triangles cleanly on 5x5 Professor Pyraminx.',
    movesSavedEstimate: 7,
    minSize: 5,
    targetSize: 5,
  },
  {
    id: 'pyra-7x7-royal-orbit',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: '7x7 Royal Pyraminx Edge Orbit',
    notation: "4R 5U 4R' 5U' 3L' 5U 3L 5U'",
    description: 'Cycles 4th and 3rd tetrahedral center rings on 7x7 Pyraminx.',
    movesSavedEstimate: 8,
    minSize: 7,
    targetSize: 7,
  },
  {
    id: 'pyra-8x8-deep-wing',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: '8x8 Deep Wing Commutator',
    notation: "5R' 4L 5R 4L' 4U 5R 4U'",
    description: 'Flips inner 5th-ring wing triangles on 8x8–10x10 Pyraminx.',
    movesSavedEstimate: 9,
    minSize: 8,
    targetSize: 8,
  },
  {
    id: 'pyra-9x9-multi-band',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: '9x9 Multi-Ring Triangle Cycle',
    notation: "6R 5U 6R' 5U' 4R 5U 4R' 5U'",
    description: 'Orbits nested triangle centers across 9x9 Pyraminx faces.',
    movesSavedEstimate: 9,
    minSize: 9,
    targetSize: 9,
  },
  {
    id: 'pyra-10x10-apex-core',
    family: 'pyraminx',
    category: 'Master / Big Pyraminx (4x4–10x10)',
    name: '10x10 Apex-to-Base Core Cycle',
    notation: "7R 6U 7R' 6U' 5L' 6U 5L 6U'",
    description: 'Full-depth inner triangle commutator for 10x10 Pyraminx.',
    movesSavedEstimate: 10,
    minSize: 10,
    targetSize: 10,
  },

  // --- SKEWB 3x3, 5x5, 7x7, 8x8, 9x9, 10x10 ---
  {
    id: 'skewb-3x3-center-cycle',
    family: 'skewb',
    category: 'Master Skewb (3x3–10x10)',
    name: '3x3 Skewb Triple-Sledge Finish',
    notation: "2R' 2L 2R 2L' 2U 2R' 2L 2R 2L' 2U'",
    description: 'Re-seats 3x3 Skewb inner centers while locking opposite corners.',
    movesSavedEstimate: 6,
    minSize: 3,
    targetSize: 3,
  },
  {
    id: 'skewb-5x5-diamond',
    family: 'skewb',
    category: 'Master Skewb (4x4–10x10)',
    name: '5x5 Master Skewb Inner Orbit',
    notation: "3R' 2L 3R 2L' U 3R' 2L 3R 2L'",
    description: 'Swaps diagonal 5x5 diamond sub-centers cleanly.',
    movesSavedEstimate: 8,
    minSize: 5,
    targetSize: 5,
  },
  {
    id: 'skewb-7x7-diagonal',
    family: 'skewb',
    category: 'Master Skewb (4x4–10x10)',
    name: '7x7 Elite Skewb Corner-Center Sync',
    notation: "4R' 3L 4R 3L' U 4R' 3L 4R 3L'",
    description: 'Cycles 4th and 3rd diagonal layers on 7x7 Skewb.',
    movesSavedEstimate: 9,
    minSize: 7,
    targetSize: 7,
  },
  {
    id: 'skewb-8x8-wing',
    family: 'skewb',
    category: 'Master Skewb (4x4–10x10)',
    name: '8x8 Deep Skewb Wing Commutator',
    notation: "5R' 4L 5R 4L' B 5L' 4R' 5L 4R",
    description: 'Permutes deep inner Skewb wings across 8x8–10x10 faces.',
    movesSavedEstimate: 9,
    minSize: 8,
    targetSize: 8,
  },
  {
    id: 'skewb-9x9-diamond-ring',
    family: 'skewb',
    category: 'Master Skewb (4x4–10x10)',
    name: '9x9 Multi-Band Diamond Orbit',
    notation: "6R' 5L 6R 5L' U 6R' 5L 6R 5L'",
    description: 'Cycles nested diagonal center bands on 9x9 Skewb.',
    movesSavedEstimate: 10,
    minSize: 9,
    targetSize: 9,
  },
  {
    id: 'skewb-10x10-core',
    family: 'skewb',
    category: 'Master Skewb (4x4–10x10)',
    name: '10x10 Deepest Skewb Layer Cycle',
    notation: "7R' 6L 7R 6L' U 7R' 6L 7R 6L'",
    description: 'Aligns deep 7th & 6th diagonal slices on 10x10 Skewb.',
    movesSavedEstimate: 11,
    minSize: 10,
    targetSize: 10,
  },

  // --- AXIS CUBE 5x5, 7x7, 8x8, 9x9, 10x10 ---
  {
    id: 'axis-5x5-wing-pair',
    family: 'axis',
    category: 'Big Axis (4x4–10x10)',
    name: '5x5 Axis Tredge Shape Parity',
    notation: "2R U2 2R U2 F2 2R F2 2L' U2 2L U2 2R2",
    description: 'Flips asymmetric 5x5 Axis middle-wing wedges back into cube shape.',
    movesSavedEstimate: 9,
    minSize: 5,
    targetSize: 5,
  },
  {
    id: 'axis-7x7-wedge-comm',
    family: 'axis',
    category: 'Big Axis (4x4–10x10)',
    name: '7x7 Axis Asymmetric Center Cycle',
    notation: "3R 3U 2R' 3U' 3R' 3U 2R 3U'",
    description: 'Cycles diagonal inner center triangles on 7x7 Axis Cube.',
    movesSavedEstimate: 9,
    minSize: 7,
    targetSize: 7,
  },
  {
    id: 'axis-8x8-deep-parity',
    family: 'axis',
    category: 'Big Axis (4x4–10x10)',
    name: '8x8 Axis Deep Wing Parity',
    notation: "4R U2 4R' F2 4R F2 4L' U2 4L",
    description: 'Restores 4th-slice oblique wing orientation on 8x8–10x10 Axis Cube.',
    movesSavedEstimate: 10,
    minSize: 8,
    targetSize: 8,
  },
  {
    id: 'axis-9x9-multi-slice',
    family: 'axis',
    category: 'Big Axis (4x4–10x10)',
    name: '9x9 Axis Multi-Ring Wedge Orbit',
    notation: "4R 3U 3R' 3U' 4R' 3U 3R 3U'",
    description: 'Aligns oblique center slices across 9x9 Axis Cube.',
    movesSavedEstimate: 10,
    minSize: 9,
    targetSize: 9,
  },
  {
    id: 'axis-10x10-core-lock',
    family: 'axis',
    category: 'Big Axis (4x4–10x10)',
    name: '10x10 Axis Innermost Cube Lock',
    notation: "5R U 4R' U' 5R' U 4R U'",
    description: 'Completes innermost 5th-layer diagonal shape restoration on 10x10 Axis Cube.',
    movesSavedEstimate: 11,
    minSize: 10,
    targetSize: 10,
  },
];

export function getFormulaSize(f: FormulaEntry): number {
  return f.targetSize ?? f.minSize;
}

export type FormulaSortKey = 'rank' | 'size' | 'popularity' | 'speed' | 'moves' | 'ease';

export interface FormulaRankingMetrics {
  moveCount: number;
  popularity: number; // 0..100
  speedEfficiency: number; // 0..100
  easeOfLearning: number; // 0..100
  rankScore: number; // 0..100
}

export interface RankedFormulaEntry {
  formula: FormulaEntry;
  rank: number;
  metrics: FormulaRankingMetrics;
}

function clampMetric(v: number, min = 1, max = 99): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

export function computeFormulaMetrics(f: FormulaEntry): FormulaRankingMetrics {
  const rawTokens = f.notation
    .replace(/[()[\]]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const moveCount = Math.max(1, rawTokens.length);

  // Count how many 2-gen / fast fingertrick turns (R, U, L, F, M, r, u) exist vs wide/deep rotations
  let fastTurns = 0;
  let wideOrDeep = 0;
  let doubleTurns = 0;
  for (const tok of rawTokens) {
    if (/^[RUFLMrul]['2]?$/i.test(tok) && !/^[2-5]/.test(tok)) {
      fastTurns += 1;
    }
    if (/^[2-5][A-Za-z]/.test(tok) || /^[rufldb]/.test(tok)) {
      wideOrDeep += 1;
    }
    if (tok.includes('2')) {
      doubleTurns += 1;
    }
  }
  const fastRatio = fastTurns / moveCount;

  // Detect staple triggers / famous algorithms for popularity weighting
  const catLower = f.category.toLowerCase();
  const idLower = f.id.toLowerCase();
  const nameLower = f.name.toLowerCase();
  let popularityBoost = 0;
  if (catLower.includes('beginner') || catLower.includes('trigger')) popularityBoost += 22;
  if (catLower.includes('pll') || catLower.includes('oll') || catLower.includes('l3e')) popularityBoost += 18;
  if (catLower.includes('f2l') || catLower.includes('2x2') || catLower.includes('last layer')) popularityBoost += 14;
  if (
    /sexy|sune|t-perm|j-perm|jb-perm|ja-perm|h-perm|z-perm|ua-perm|sledge|hedgeslammer|y-perm|parity|oka|keyhole/.test(
      `${idLower} ${nameLower}`
    )
  ) {
    popularityBoost += 18;
  }
  const sizeNum = getFormulaSize(f);
  const sizePopularityAdjust = sizeNum <= 3 ? 16 : sizeNum === 4 ? 8 : Math.max(-14, 6 - (sizeNum - 4) * 3);
  const popularity = clampMetric(54 + popularityBoost + sizePopularityAdjust - Math.max(0, moveCount - 14) * 1.1);

  // Speed efficiency balances fast fingertrick flow, moves saved per turn, and compact execution
  const saveRatio = Math.min(1.6, f.movesSavedEstimate / Math.max(3, moveCount * 0.55));
  const speedEfficiency = clampMetric(
    46 + fastRatio * 28 + saveRatio * 18 - wideOrDeep * 2.4 - doubleTurns * 1.1 - Math.max(0, moveCount - 15) * 1.2
  );

  // Ease of learning favors short sequences, low slice complexity, and intuitive triggers
  const symmetryBonus =
    f.notation.includes("R U R' U'") ||
    f.notation.includes("L' U' L U") ||
    f.notation.includes("R' F R F'")
      ? 14
      : 0;
  const easeOfLearning = clampMetric(
    94 - moveCount * 2.5 - wideOrDeep * 4.5 + symmetryBonus + (sizeNum <= 3 ? 6 : 0)
  );

  const moveCompactness = clampMetric(100 - (moveCount - 3) * 4.2);
  const rankScore = Number(
    (
      popularity * 0.3 +
      speedEfficiency * 0.3 +
      easeOfLearning * 0.25 +
      moveCompactness * 0.15
    ).toFixed(1)
  );

  return {
    moveCount,
    popularity,
    speedEfficiency,
    easeOfLearning,
    rankScore,
  };
}

export function rankFormulas(
  list: FormulaEntry[],
  sortBy: FormulaSortKey = 'rank'
): RankedFormulaEntry[] {
  const withMetrics = list.map((formula) => ({
    formula,
    metrics: computeFormulaMetrics(formula),
  }));

  // Compute global #1..N rank purely from composite rankScore (popularity, speed, move count, ease)
  const byComposite = [...withMetrics].sort(
    (a, b) =>
      b.metrics.rankScore - a.metrics.rankScore ||
      a.metrics.moveCount - b.metrics.moveCount ||
      a.formula.name.localeCompare(b.formula.name)
  );
  const rankById = new Map<string, number>();
  byComposite.forEach((item, idx) => {
    rankById.set(item.formula.id, idx + 1);
  });

  const ranked: RankedFormulaEntry[] = withMetrics.map((item) => ({
    formula: item.formula,
    rank: rankById.get(item.formula.id) ?? 1,
    metrics: item.metrics,
  }));

  ranked.sort((a, b) => {
    if (sortBy === 'rank') {
      return a.rank - b.rank;
    }
    if (sortBy === 'popularity') {
      return b.metrics.popularity - a.metrics.popularity || a.rank - b.rank;
    }
    if (sortBy === 'speed') {
      return b.metrics.speedEfficiency - a.metrics.speedEfficiency || a.rank - b.rank;
    }
    if (sortBy === 'moves') {
      return a.metrics.moveCount - b.metrics.moveCount || a.rank - b.rank;
    }
    if (sortBy === 'ease') {
      return b.metrics.easeOfLearning - a.metrics.easeOfLearning || a.rank - b.rank;
    }
    // sortBy === 'size'
    const sa = getFormulaSize(a.formula);
    const sb = getFormulaSize(b.formula);
    if (sa !== sb) return sa - sb;
    if (a.formula.minSize !== b.formula.minSize) return a.formula.minSize - b.formula.minSize;
    return a.rank - b.rank;
  });

  return ranked;
}

export function sortFormulasBySize(list: FormulaEntry[]): FormulaEntry[] {
  return [...list].sort((a, b) => {
    const sa = getFormulaSize(a);
    const sb = getFormulaSize(b);
    if (sa !== sb) return sa - sb;
    if (a.minSize !== b.minSize) return a.minSize - b.minSize;
    return a.name.localeCompare(b.name);
  });
}

export function getFormulasForPuzzle(family: PuzzleFamily, size: number): FormulaEntry[] {
  return sortFormulasBySize(
    PUZZLE_FORMULAS.filter((f) => f.family === family && size >= f.minSize)
  );
}


