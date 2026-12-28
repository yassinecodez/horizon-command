import * as THREE from 'three';

// Module-scoped scratch vectors so orientation helpers allocate zero objects
const _yAxis = new THREE.Vector3(0, 1, 0);
const _up = new THREE.Vector3();

/**
 * Build a tangent frame { east, north, up } at any point on the unit sphere.
 */
export function getSurfaceBasis(unitPos) {
  const up = unitPos.clone().normalize();
  const ref = Math.abs(up.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const east = new THREE.Vector3().crossVectors(ref, up).normalize();
  const north = new THREE.Vector3().crossVectors(up, east).normalize();
  return { east, north, up };
}

/**
 * Position an Object3D at `radius` along `unitPos` and align its local +Y axis to the surface normal.
 */
export function orientToNormal(obj, unitPos, radius = 1.003) {
  _up.copy(unitPos).normalize();
  obj.position.copy(_up).multiplyScalar(radius);
  obj.quaternion.setFromUnitVectors(_yAxis, _up);
}

/**
 * Compute subtle physical fortress scale from nation tier + fortification level
 * (`0.92` for small LVL 1 nations up to `1.22` for LVL 5 fortified superpowers).
 */
function getFortressLevelScale(country) {
  const tier = Number(country && country.tier) || 1;
  const fortified = Number(country && country.fortified) || 0;
  const lvl = Math.min(5, Math.max(1, tier + fortified));
  return 0.92 + (lvl - 1) * 0.075;
}

// ============================================================================
// PROCEDURAL MICRO-TEXTURES (128x128 canvases, created once, headless-safe)
// ============================================================================
function createDeterministicRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvasTexture(size, paintFn, repeatX = 1, repeatY = 1) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return null;

  paintFn(ctx, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// Weathered military concrete slabs + expansion seams + aggregate grain
const concreteTex = makeCanvasTexture(128, (ctx, S) => {
  const rand = createDeterministicRng(0x4a7c91e3);
  ctx.fillStyle = '#d4d8dd';
  ctx.fillRect(0, 0, S, S);

  // Subtle weathered tonal blotches
  for (let i = 0; i < 42; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 8 + rand() * 22;
    const dark = rand() > 0.45;
    ctx.fillStyle = dark ? 'rgba(80, 88, 98, 0.11)' : 'rgba(244, 247, 250, 0.10)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine aggregate concrete speckle
  for (let i = 0; i < 950; i++) {
    const x = (rand() * S) | 0;
    const y = (rand() * S) | 0;
    const v = 150 + ((rand() * 88) | 0);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.34)`;
    ctx.fillRect(x, y, 1 + (rand() > 0.8 ? 1 : 0), 1);
  }

  // Concrete slab expansion seams (2x2 grid with subtle bevel)
  const step = S / 2;
  ctx.fillStyle = 'rgba(54, 61, 70, 0.68)';
  for (let p = 0; p < S; p += step) {
    ctx.fillRect(p, 0, 2, S);
    ctx.fillRect(0, p, S, 2);
  }
  ctx.fillStyle = 'rgba(245, 248, 252, 0.34)';
  for (let p = 0; p < S; p += step) {
    ctx.fillRect((p + 2) % S, 0, 1, S);
    ctx.fillRect(0, (p + 2) % S, S, 1);
  }
}, 2, 2);

// Brushed military armor steel panels + seam lines + micro-rivets
const armorTex = makeCanvasTexture(128, (ctx, S) => {
  const rand = createDeterministicRng(0x82f1b40d);
  ctx.fillStyle = '#d8dce2';
  ctx.fillRect(0, 0, S, S);

  // Subtle brushed metal grain
  for (let y = 0; y < S; y++) {
    const delta = ((rand() - 0.5) * 18) | 0;
    const base = 212 + delta;
    ctx.fillStyle = `rgba(${base},${base + 2},${base + 5},0.28)`;
    ctx.fillRect(0, y, S, 1);
  }

  // Welded / bolted steel panel grid
  const step = S / 2;
  ctx.fillStyle = 'rgba(32, 38, 48, 0.74)';
  for (let p = 0; p < S; p += step) {
    ctx.fillRect(p, 0, 2, S);
    ctx.fillRect(0, p, S, 2);
  }
  ctx.fillStyle = 'rgba(248, 250, 252, 0.32)';
  for (let p = 0; p < S; p += step) {
    ctx.fillRect((p + 2) % S, 0, 1, S);
    ctx.fillRect(0, (p + 2) % S, S, 1);
  }

  // Micro-rivets lining panel edges
  for (let py = 0; py < S; py += step) {
    for (let px = 0; px < S; px += step) {
      for (let r = 8; r < step; r += 14) {
        const pts = [
          [px + r, py + 6],
          [px + r, py + step - 7],
          [px + 6, py + r],
          [px + step - 7, py + r]
        ];
        for (let k = 0; k < pts.length; k++) {
          const [rx, ry] = pts[k];
          ctx.fillStyle = 'rgba(28, 34, 42, 0.62)';
          ctx.fillRect(rx, ry, 2, 2);
          ctx.fillStyle = 'rgba(248, 251, 255, 0.42)';
          ctx.fillRect(rx + 1, ry + 1, 1, 1);
        }
      }
    }
  }
}, 2, 2);

// Weathered industrial yellow-black hazard striping for ICBM silo blast door edges
const hazardTex = makeCanvasTexture(64, (ctx, S) => {
  ctx.fillStyle = '#1f242c';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#b98b24';
  for (let i = -S; i < S * 2; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 8, 0);
    ctx.lineTo(i + 8 - S, S);
    ctx.lineTo(i - S, S);
    ctx.closePath();
    ctx.fill();
  }
  // Grime overlay so stripes read as weathered steel, not bright plastic
  ctx.fillStyle = 'rgba(24, 29, 36, 0.24)';
  ctx.fillRect(0, 0, S, S);
}, 1, 2);

// Dark asphalt airbase tarmac with crisp painted white runway & taxiway markings
const tarmacRunwayTex = makeCanvasTexture(128, (ctx, S) => {
  const rand = createDeterministicRng(0x31a9c5e7);
  ctx.fillStyle = '#1c222b';
  ctx.fillRect(0, 0, S, S);

  // Subtle asphalt grain & tire rubber wear
  for (let i = 0; i < 650; i++) {
    const x = (rand() * S) | 0;
    const y = (rand() * S) | 0;
    const v = 22 + ((rand() * 26) | 0);
    ctx.fillStyle = `rgba(${v},${v + 4},${v + 9},0.45)`;
    ctx.fillRect(x, y, 2, 1);
  }

  // Runway shoulder border lines along front third
  ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.fillRect(4, 92, S - 8, 2);
  ctx.fillRect(4, 118, S - 8, 2);

  // Crisp dashed runway centerline
  ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
  for (let x = 22; x < S - 22; x += 22) {
    ctx.fillRect(x, 104, 12, 3);
  }

  // Runway piano-key threshold bars at left & right ends
  for (let ty = 96; ty <= 113; ty += 5) {
    ctx.fillRect(6, ty, 10, 2);
    ctx.fillRect(S - 16, ty, 10, 2);
  }

  // Twin hangar taxiway lead-out lines connecting rear hangars to runway
  ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
  ctx.fillRect(36, 56, 2, 38);
  ctx.fillRect(79, 56, 2, 38);
}, 1, 1);

// ============================================================================
// SHARED MODULE-SCOPE MILITARY MATERIALS (ZERO PointLights, Low Draw Overhead)
// ============================================================================
const MAT = {
  // Core Realistic Military Palette
  concrete: new THREE.MeshStandardMaterial({
    color: 0x525c68,
    map: concreteTex,
    metalness: 0.08,
    roughness: 0.90
  }),
  concreteLight: new THREE.MeshStandardMaterial({
    color: 0x677280,
    map: concreteTex,
    metalness: 0.10,
    roughness: 0.86
  }),
  gunmetal: new THREE.MeshStandardMaterial({
    color: 0x2b3440,
    map: armorTex,
    metalness: 0.56,
    roughness: 0.48
  }),
  oliveArmor: new THREE.MeshStandardMaterial({
    color: 0x3f4a3c,
    map: armorTex,
    metalness: 0.26,
    roughness: 0.64
  }),
  carbon: new THREE.MeshStandardMaterial({
    color: 0x1c222b,
    map: armorTex,
    metalness: 0.42,
    roughness: 0.44
  }),
  titanium: new THREE.MeshStandardMaterial({
    color: 0x8b96a6,
    map: armorTex,
    metalness: 0.62,
    roughness: 0.34
  }),
  tarmac: new THREE.MeshStandardMaterial({
    color: 0x1c222b,
    map: concreteTex,
    metalness: 0.08,
    roughness: 0.94
  }),
  tarmacRunway: new THREE.MeshStandardMaterial({
    color: tarmacRunwayTex ? 0xffffff : 0x1c222b,
    map: tarmacRunwayTex,
    metalness: 0.08,
    roughness: 0.92
  }),
  runwayPaint: new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.02,
    roughness: 0.88
  }),
  darkGlass: new THREE.MeshStandardMaterial({
    color: 0x152230,
    emissive: 0x0b253a,
    emissiveIntensity: 0.35,
    metalness: 0.72,
    roughness: 0.18
  }),
  hazardTrim: new THREE.MeshStandardMaterial({
    color: hazardTex ? 0xffffff : 0x997321,
    map: hazardTex,
    metalness: 0.32,
    roughness: 0.62
  }),

  // Restrained Tactical Emissive Accents (small functional elements ONLY)
  radarFace: new THREE.MeshStandardMaterial({
    color: 0x164e63,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.78,
    metalness: 0.45,
    roughness: 0.26
  }),
  radarFaceJammed: new THREE.MeshStandardMaterial({
    color: 0x78350f,
    emissive: 0xd97706,
    emissiveIntensity: 0.92,
    metalness: 0.40,
    roughness: 0.34
  }),
  samPulse: new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false
  }),
  strobeRed: new THREE.MeshBasicMaterial({
    color: 0xf87171
  }),
  siloCore: new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xb45309,
    emissiveIntensity: 0.95,
    metalness: 0.25,
    roughness: 0.40
  }),
  siloCoreGlow: new THREE.MeshBasicMaterial({
    color: 0xf59e0b
  }),
  hqBeacon: new THREE.MeshBasicMaterial({
    color: 0x93c5fd
  }),
  breachRing: new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.92,
    depthWrite: false
  }),

  // Target Lock Reticle & Scorched Ruin
  lockRing: new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.90,
    side: THREE.DoubleSide,
    depthWrite: false
  }),
  scorchCrater: new THREE.MeshStandardMaterial({
    color: 0x12151a,
    roughness: 0.98,
    metalness: 0.04
  }),
  rubble: new THREE.MeshStandardMaterial({
    color: 0x272a30,
    map: concreteTex,
    roughness: 0.95,
    metalness: 0.08,
    flatShading: true
  }),
  ember: new THREE.MeshBasicMaterial({
    color: 0xd9480f
  })
};

// ============================================================================
// SHARED MODULE-SCOPE BUFFER GEOMETRIES
// ============================================================================
// Pre-bake vaulted half-cylinder orientation for hardened aircraft bunkers
// (arch height along +Y, span along X, bunker length along Z, resting flush at y=0)
const _hangarArch = new THREE.CylinderGeometry(0.0036, 0.0036, 0.0086, 12, 1, false, 0, Math.PI);
_hangarArch.rotateZ(Math.PI * 0.5);
_hangarArch.rotateY(Math.PI * 0.5);

const _hangarRib = new THREE.CylinderGeometry(0.00385, 0.00385, 0.0010, 12, 1, false, 0, Math.PI);
_hangarRib.rotateZ(Math.PI * 0.5);
_hangarRib.rotateY(Math.PI * 0.5);

const _hangarDoor = new THREE.CylinderGeometry(0.0029, 0.0029, 0.0005, 10, 1, false, 0, Math.PI);
_hangarDoor.rotateZ(Math.PI * 0.5);
_hangarDoor.rotateY(Math.PI * 0.5);

const GEO = {
  // --- SAM (Patriot / S-400 Air Defense Battery) ---
  samPad: new THREE.CylinderGeometry(0.0124, 0.0138, 0.0018, 8),
  samApron: new THREE.CylinderGeometry(0.0102, 0.0106, 0.0004, 8),
  samBerm: new THREE.BoxGeometry(0.0076, 0.0016, 0.0018),
  telarChassis: new THREE.BoxGeometry(0.0072, 0.0020, 0.0110),
  telarCab: new THREE.BoxGeometry(0.0064, 0.0026, 0.0032),
  telarWindshield: new THREE.BoxGeometry(0.0052, 0.0010, 0.0004),
  telarBogie: new THREE.BoxGeometry(0.0012, 0.0012, 0.0092),
  telarCradle: new THREE.BoxGeometry(0.0056, 0.0016, 0.0046),
  samRackSpine: new THREE.BoxGeometry(0.0052, 0.0032, 0.0052),
  samRackClamp: new THREE.BoxGeometry(0.0056, 0.0012, 0.0056),
  samCanister: new THREE.CylinderGeometry(0.00112, 0.00112, 0.0108, 8),
  samCanisterCap: new THREE.CylinderGeometry(0.00114, 0.00114, 0.0006, 8),
  samShelter: new THREE.BoxGeometry(0.0044, 0.0028, 0.0048),
  samMast: new THREE.CylinderGeometry(0.00080, 0.00120, 0.0084, 6),
  samArrayFrame: new THREE.BoxGeometry(0.0072, 0.0046, 0.0014),
  samArrayBack: new THREE.BoxGeometry(0.0050, 0.0032, 0.0014),
  samArrayFace: new THREE.BoxGeometry(0.0062, 0.0036, 0.0004),
  samIffBar: new THREE.BoxGeometry(0.0054, 0.0005, 0.0005),
  samPulse: new THREE.RingGeometry(0.0120, 0.0132, 32),

  // --- BASE (Hardened Military Airbase & Armor Compound) ---
  baseApron: new THREE.BoxGeometry(0.0280, 0.0009, 0.0216),
  baseTarmac: new THREE.BoxGeometry(0.0258, 0.0014, 0.0192),
  baseBermLong: new THREE.BoxGeometry(0.0230, 0.0016, 0.0016),
  baseBermSide: new THREE.BoxGeometry(0.0016, 0.0016, 0.0135),
  runwayDash: new THREE.BoxGeometry(0.0042, 0.0002, 0.00055),
  hangarArch: _hangarArch,
  hangarRib: _hangarRib,
  hangarDoor: _hangarDoor,
  towerShaft: new THREE.BoxGeometry(0.0026, 0.0086, 0.0026),
  towerCab: new THREE.CylinderGeometry(0.0026, 0.0021, 0.0023, 8),
  towerRoof: new THREE.CylinderGeometry(0.0030, 0.0028, 0.0007, 8),
  towerAntenna: new THREE.CylinderGeometry(0.00018, 0.00024, 0.0034, 5),
  towerStrobe: new THREE.OctahedronGeometry(0.00068, 0),
  turretBarbette: new THREE.CylinderGeometry(0.0034, 0.0040, 0.0026, 8),
  turretRim: new THREE.CylinderGeometry(0.0032, 0.0035, 0.0007, 8),
  turretHead: new THREE.BoxGeometry(0.0040, 0.0021, 0.0048),
  turretOptics: new THREE.BoxGeometry(0.0014, 0.0008, 0.0012),
  turretBarrel: new THREE.CylinderGeometry(0.00046, 0.00056, 0.0068, 6),
  turretMuzzle: new THREE.CylinderGeometry(0.00062, 0.00058, 0.0009, 6),

  // --- IND (Hardened Underground ICBM Silo & Power Complex) ---
  indFoundation: new THREE.BoxGeometry(0.0242, 0.0014, 0.0170),
  siloApron: new THREE.CylinderGeometry(0.0084, 0.0094, 0.0022, 8),
  siloCollar: new THREE.CylinderGeometry(0.0068, 0.0076, 0.0015, 8),
  siloPit: new THREE.CylinderGeometry(0.0052, 0.0052, 0.0006, 12),
  siloDoorSlab: new THREE.BoxGeometry(0.0042, 0.0013, 0.0086),
  siloDoorHazard: new THREE.BoxGeometry(0.00085, 0.00136, 0.0086),
  siloRail: new THREE.BoxGeometry(0.0114, 0.00055, 0.00095),
  siloActuator: new THREE.CylinderGeometry(0.00038, 0.00044, 0.0030, 6),
  siloCoreDisc: new THREE.CylinderGeometry(0.0026, 0.0030, 0.0009, 12),
  siloCoreRing: new THREE.TorusGeometry(0.0024, 0.00042, 6, 16),
  siloWarhead: new THREE.ConeGeometry(0.0014, 0.0038, 8),
  genHall: new THREE.BoxGeometry(0.0086, 0.0052, 0.0080),
  genRoofUnit: new THREE.BoxGeometry(0.0066, 0.0013, 0.0058),
  genButtress: new THREE.BoxGeometry(0.0009, 0.0050, 0.0086),
  genSubstation: new THREE.BoxGeometry(0.0034, 0.0028, 0.0046),
  genVentGlow: new THREE.BoxGeometry(0.0044, 0.0006, 0.0004),
  chimney: new THREE.CylinderGeometry(0.00095, 0.00145, 0.0138, 8),
  chimneyBand: new THREE.CylinderGeometry(0.00118, 0.00124, 0.0010, 8),
  chimneyCap: new THREE.CylinderGeometry(0.00120, 0.00102, 0.0008, 8),

  // --- HQ (Strategic Command Citadel — Pentagon / Bunker Style) ---
  hqDeck: new THREE.CylinderGeometry(0.0138, 0.0154, 0.0024, 8),
  hqRamp: new THREE.BoxGeometry(0.0038, 0.0018, 0.0040),
  hqRingOuter: new THREE.CylinderGeometry(0.0112, 0.0126, 0.0052, 8),
  hqWindowBand: new THREE.CylinderGeometry(0.01165, 0.01195, 0.0013, 8),
  hqParapet: new THREE.TorusGeometry(0.0108, 0.00072, 6, 8),
  hqMidDeck: new THREE.CylinderGeometry(0.0080, 0.0092, 0.0038, 8),
  hqMidGlass: new THREE.CylinderGeometry(0.00835, 0.00865, 0.0010, 8),
  hqPenthouse: new THREE.CylinderGeometry(0.0052, 0.0062, 0.0036, 8),
  hqRoofSlab: new THREE.CylinderGeometry(0.0062, 0.0056, 0.0011, 8),
  satMast: new THREE.CylinderGeometry(0.00042, 0.00062, 0.0028, 6),
  satDish: new THREE.ConeGeometry(0.0025, 0.0013, 10, 1, true),
  satFeed: new THREE.CylinderGeometry(0.00018, 0.00024, 0.0018, 5),
  hqMastBase: new THREE.CylinderGeometry(0.0018, 0.0024, 0.0020, 8),
  hqMastPole: new THREE.CylinderGeometry(0.00040, 0.00105, 0.0136, 6),
  hqCrossArmLg: new THREE.BoxGeometry(0.0044, 0.00042, 0.00042),
  hqCrossArmSm: new THREE.BoxGeometry(0.0030, 0.00038, 0.00038),
  hqBeaconTip: new THREE.OctahedronGeometry(0.00088, 0),
  breachTorus: new THREE.TorusGeometry(0.0118, 0.00062, 6, 32),
  breachNode: new THREE.OctahedronGeometry(0.00105, 0),

  // --- Common Target Lock Reticle & Destroyed Ruin ---
  lockRing: new THREE.RingGeometry(0.0158, 0.0174, 32),
  lockTick: new THREE.BoxGeometry(0.0044, 0.0005, 0.0011),
  ruinCrater: new THREE.CylinderGeometry(0.0114, 0.0132, 0.0011, 12),
  ruinRim: new THREE.TorusGeometry(0.0106, 0.00095, 5, 12),
  ruinSlabA: new THREE.BoxGeometry(0.0064, 0.0024, 0.0042),
  ruinSlabB: new THREE.BoxGeometry(0.0050, 0.0032, 0.0030),
  ruinSlabC: new THREE.BoxGeometry(0.0044, 0.0022, 0.0036),
  ruinBeam: new THREE.BoxGeometry(0.0007, 0.0052, 0.0007),
  ruinEmber: new THREE.OctahedronGeometry(0.0020, 0)
};

// ============================================================================
// STRUCTURE NODE BUILDERS
// ============================================================================

function buildLockReticle() {
  const grp = new THREE.Group();
  grp.name = 'lockRing';
  grp.position.y = 0.0026;
  grp.visible = false;

  const ring = new THREE.Mesh(GEO.lockRing, MAT.lockRing);
  ring.rotation.x = -Math.PI * 0.5;
  grp.add(ring);

  // 4 crisp inward tactical HUD reticle ticks
  const tickDist = 0.0152;
  const dirs = [
    [tickDist, 0, 0],
    [-tickDist, 0, 0],
    [0, tickDist, Math.PI * 0.5],
    [0, -tickDist, Math.PI * 0.5]
  ];
  for (let i = 0; i < dirs.length; i++) {
    const [x, z, rotY] = dirs[i];
    const t = new THREE.Mesh(GEO.lockTick, MAT.lockRing);
    t.position.set(x, 0.0002, z);
    t.rotation.y = rotY;
    grp.add(t);
  }
  return grp;
}

function buildScorchedRuin(node) {
  const grp = new THREE.Group();
  grp.name = 'ruin';
  grp.visible = false;

  // Blackened blast crater + jagged earthen/concrete rim
  const crater = new THREE.Mesh(GEO.ruinCrater, MAT.scorchCrater);
  crater.position.y = 0.00055;
  grp.add(crater);

  const rim = new THREE.Mesh(GEO.ruinRim, MAT.rubble);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.0009;
  rim.scale.set(1, 1, 0.55);
  grp.add(rim);

  // 3 jagged tilted concrete & scorched-steel rubble slabs
  const slab1 = new THREE.Mesh(GEO.ruinSlabA, MAT.rubble);
  slab1.position.set(-0.0040, 0.0020, 0.0024);
  slab1.rotation.set(0.32, 0.58, -0.38);
  grp.add(slab1);

  const slab2 = new THREE.Mesh(GEO.ruinSlabB, MAT.rubble);
  slab2.position.set(0.0042, 0.0022, -0.0026);
  slab2.rotation.set(-0.38, -0.62, 0.28);
  grp.add(slab2);

  const slab3 = new THREE.Mesh(GEO.ruinSlabC, MAT.gunmetal);
  slab3.position.set(0.0010, 0.0017, 0.0044);
  slab3.rotation.set(0.46, 1.15, 0.22);
  grp.add(slab3);

  // Twisted steel structural rebar / beam protruding from debris
  const beam1 = new THREE.Mesh(GEO.ruinBeam, MAT.carbon);
  beam1.position.set(-0.0024, 0.0028, -0.0022);
  beam1.rotation.set(0.42, 0.3, -0.52);
  grp.add(beam1);

  const beam2 = new THREE.Mesh(GEO.ruinBeam, MAT.carbon);
  beam2.position.set(0.0026, 0.0024, 0.0018);
  beam2.rotation.set(-0.55, 0.8, 0.36);
  grp.add(beam2);

  // Subtle recessed smoldering ember core
  const ember = new THREE.Mesh(GEO.ruinEmber, MAT.ember);
  ember.name = 'ember';
  ember.position.set(0, 0.0013, 0);
  ember.scale.set(1.15, 0.45, 1.15);
  grp.add(ember);

  node.userData.ember = ember;
  return grp;
}

/**
 * SAM — Patriot / S-400 Air Defense Battery
 * Octagonal concrete revetment + blast apron, olive-gunmetal TELAR chassis with
 * 4 angled cylindrical missile canister tubes, separate phased-array radar mast,
 * and thin translucent ground radar sweep ring.
 */
function buildSamNode(node) {
  const intact = new THREE.Group();
  intact.name = 'intact';

  // Recessed octagonal concrete revetment pad + dark blast apron
  const pad = new THREE.Mesh(GEO.samPad, MAT.concrete);
  pad.position.y = 0.0009;
  intact.add(pad);

  const apron = new THREE.Mesh(GEO.samApron, MAT.tarmac);
  apron.position.y = 0.00185;
  intact.add(apron);

  // Perimeter low concrete blast revetment berms
  const bermAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  for (let i = 0; i < bermAngles.length; i++) {
    const a = bermAngles[i];
    const berm = new THREE.Mesh(GEO.samBerm, MAT.concreteLight);
    berm.position.set(Math.sin(a) * 0.0108, 0.0023, Math.cos(a) * 0.0108);
    berm.rotation.y = a;
    intact.add(berm);
  }

  // Armored olive-gunmetal TELAR launcher chassis (right half of pad)
  const telar = new THREE.Group();
  telar.position.set(0.0032, 0.0020, 0.0008);

  const chassis = new THREE.Mesh(GEO.telarChassis, MAT.oliveArmor);
  chassis.position.set(0, 0.0016, 0);
  telar.add(chassis);

  // Armored wheel bogie / outrigger skirts on both flanks
  for (const dx of [-0.0034, 0.0034]) {
    const bogie = new THREE.Mesh(GEO.telarBogie, MAT.carbon);
    bogie.position.set(dx, 0.0006, 0);
    telar.add(bogie);
  }

  // Forward armored TELAR driver cab + narrow tinted glass slit
  const cab = new THREE.Mesh(GEO.telarCab, MAT.gunmetal);
  cab.position.set(0, 0.0028, 0.0038);
  telar.add(cab);

  const windshield = new THREE.Mesh(GEO.telarWindshield, MAT.darkGlass);
  windshield.position.set(0, 0.0032, 0.00545);
  telar.add(windshield);

  // Turntable elevation cradle on rear deck
  const cradle = new THREE.Mesh(GEO.telarCradle, MAT.gunmetal);
  cradle.position.set(0, 0.0032, -0.0016);
  telar.add(cradle);

  // Quad angled cylindrical missile canister rack (4 realistic tubes in 2x2 pack)
  const rack = new THREE.Group();
  rack.position.set(0, 0.0046, -0.0022);
  rack.rotation.x = 0.68; // Elevated upward ~39 deg toward front/sky

  const spine = new THREE.Mesh(GEO.samRackSpine, MAT.gunmetal);
  spine.position.set(0, 0.0010, 0);
  rack.add(spine);

  const clampHi = new THREE.Mesh(GEO.samRackClamp, MAT.gunmetal);
  clampHi.position.set(0, 0.0064, 0);
  rack.add(clampHi);

  const offsets = [
    [-0.00145, -0.00140],
    [0.00145, -0.00140],
    [-0.00145, 0.00140],
    [0.00145, 0.00140]
  ];
  for (let i = 0; i < offsets.length; i++) {
    const [ox, oz] = offsets[i];

    const tube = new THREE.Mesh(GEO.samCanister, MAT.oliveArmor);
    tube.position.set(ox, 0.0034, oz);
    rack.add(tube);

    const muzzleCap = new THREE.Mesh(GEO.samCanisterCap, MAT.titanium);
    muzzleCap.position.set(ox, 0.0089, oz);
    rack.add(muzzleCap);
  }
  telar.add(rack);
  intact.add(telar);

  // Separate radar control shelter + steel radar mast (left-rear of pad)
  const radarX = -0.0056;
  const radarZ = -0.0024;

  const shelter = new THREE.Mesh(GEO.samShelter, MAT.gunmetal);
  shelter.position.set(radarX, 0.0033, radarZ);
  intact.add(shelter);

  const mast = new THREE.Mesh(GEO.samMast, MAT.gunmetal);
  mast.position.set(radarX, 0.0086, radarZ);
  intact.add(mast);

  // Rotating flat angled phased-array radar panel
  const spinner = new THREE.Group();
  spinner.name = 'spinner';
  spinner.position.set(radarX, 0.0132, radarZ);

  const panelPivot = new THREE.Group();
  panelPivot.rotation.x = -0.24; // Angled slightly skyward like AN/MPQ-65 / 92N6E

  const frame = new THREE.Mesh(GEO.samArrayFrame, MAT.gunmetal);
  panelPivot.add(frame);

  const backPack = new THREE.Mesh(GEO.samArrayBack, MAT.carbon);
  backPack.position.set(0, 0, -0.0012);
  panelPivot.add(backPack);

  const radarFace = new THREE.Mesh(GEO.samArrayFace, MAT.radarFace);
  radarFace.name = 'body';
  radarFace.position.set(0, 0, 0.00072);
  panelPivot.add(radarFace);

  const iffBar = new THREE.Mesh(GEO.samIffBar, MAT.titanium);
  iffBar.position.set(0, 0.0027, 0.0002);
  panelPivot.add(iffBar);

  spinner.add(panelPivot);
  intact.add(spinner);

  // Crisp thin translucent radar sweep ring on the ground
  const pulse = new THREE.Mesh(GEO.samPulse, MAT.samPulse);
  pulse.name = 'pulse';
  pulse.rotation.x = -Math.PI * 0.5;
  pulse.position.y = 0.0022;
  intact.add(pulse);

  node.add(intact);
  node.userData.intact = intact;
  node.userData.body = radarFace;
  node.userData.radarFace = radarFace;
  node.userData.spinner = spinner;
  node.userData.pulse = pulse;
}

/**
 * BASE — Hardened Military Airbase & Armor Compound
 * Rectangular dark asphalt tarmac + white runway markings + perimeter blast berms,
 * 2 curved hardened aircraft blast bunkers/hangars, steel ATC tower with red strobe,
 * and an armored twin-barrel rotary turret emplacement.
 */
function buildBaseNode(node) {
  const intact = new THREE.Group();
  intact.name = 'intact';

  // Concrete perimeter apron + dark asphalt tarmac slab with painted runway markings
  const apron = new THREE.Mesh(GEO.baseApron, MAT.concrete);
  apron.position.y = 0.00045;
  intact.add(apron);

  const tarmac = new THREE.Mesh(GEO.baseTarmac, MAT.tarmacRunway);
  tarmac.position.y = 0.0007;
  tarmac.name = 'body';
  intact.add(tarmac);

  // Perimeter blast berms along rear and outer flanks
  const bermBack = new THREE.Mesh(GEO.baseBermLong, MAT.concreteLight);
  bermBack.position.set(0, 0.0021, -0.0094);
  intact.add(bermBack);

  const bermLeft = new THREE.Mesh(GEO.baseBermSide, MAT.concreteLight);
  bermLeft.position.set(-0.0128, 0.0021, -0.0022);
  intact.add(bermLeft);

  const bermRight = new THREE.Mesh(GEO.baseBermSide, MAT.concreteLight);
  bermRight.position.set(0.0128, 0.0021, -0.0022);
  intact.add(bermRight);

  // Crisp raised white runway centerline markings (visible even at grazing angles & headless)
  const markY = 0.00148;
  const runwayZ = 0.0062;
  for (const dx of [-0.0068, 0, 0.0068]) {
    const dash = new THREE.Mesh(GEO.runwayDash, MAT.runwayPaint);
    dash.position.set(dx, markY, runwayZ);
    intact.add(dash);
  }

  // 2 Curved Hardened Steel Aircraft Blast Bunkers / Hangars (HAS)
  const hangarXs = [-0.0056, 0.0030];
  const hangarZ = -0.0032;
  for (let i = 0; i < hangarXs.length; i++) {
    const hx = hangarXs[i];

    const arch = new THREE.Mesh(GEO.hangarArch, MAT.concrete);
    arch.position.set(hx, 0.0014, hangarZ);
    intact.add(arch);

    // Front & rear steel blast-arch reinforcement ribs
    for (const rz of [-0.0030, 0.0030]) {
      const rib = new THREE.Mesh(GEO.hangarRib, MAT.gunmetal);
      rib.position.set(hx, 0.0014, hangarZ + rz);
      intact.add(rib);
    }

    // Recessed armored steel hangar blast door facing the runway
    const door = new THREE.Mesh(GEO.hangarDoor, MAT.carbon);
    door.position.set(hx, 0.0014, hangarZ + 0.0042);
    intact.add(door);
  }

  // Steel Communications / Air Traffic Control Tower (rear-right flank)
  const tx = 0.0098;
  const tz = -0.0044;

  const towerShaft = new THREE.Mesh(GEO.towerShaft, MAT.concreteLight);
  towerShaft.position.set(tx, 0.0057, tz);
  intact.add(towerShaft);

  const towerCab = new THREE.Mesh(GEO.towerCab, MAT.darkGlass);
  towerCab.position.set(tx, 0.0110, tz);
  intact.add(towerCab);

  const towerRoof = new THREE.Mesh(GEO.towerRoof, MAT.gunmetal);
  towerRoof.position.set(tx, 0.0124, tz);
  intact.add(towerRoof);

  const ant1 = new THREE.Mesh(GEO.towerAntenna, MAT.titanium);
  ant1.position.set(tx - 0.0008, 0.0144, tz - 0.0005);
  intact.add(ant1);

  const ant2 = new THREE.Mesh(GEO.towerAntenna, MAT.titanium);
  ant2.position.set(tx + 0.0009, 0.0140, tz + 0.0005);
  ant2.scale.y = 0.8;
  intact.add(ant2);

  // Subtle red aviation warning strobe at tower peak
  const strobe = new THREE.Mesh(GEO.towerStrobe, MAT.strobeRed);
  strobe.name = 'strobe';
  strobe.position.set(tx - 0.0008, 0.0163, tz - 0.0005);
  intact.add(strobe);

  // Armored Rotary Turret Emplacement with twin barrels (front-left bastion)
  const bx = -0.0092;
  const bz = 0.0022;

  const barbette = new THREE.Mesh(GEO.turretBarbette, MAT.concreteLight);
  barbette.position.set(bx, 0.0027, bz);
  intact.add(barbette);

  const rim = new THREE.Mesh(GEO.turretRim, MAT.gunmetal);
  rim.position.set(bx, 0.0042, bz);
  intact.add(rim);

  const turret = new THREE.Group();
  turret.name = 'turret';
  turret.position.set(bx, 0.0054, bz);

  const head = new THREE.Mesh(GEO.turretHead, MAT.oliveArmor);
  turret.add(head);

  const optics = new THREE.Mesh(GEO.turretOptics, MAT.darkGlass);
  optics.position.set(0.0010, 0.0013, 0.0010);
  turret.add(optics);

  for (const dx of [-0.00095, 0.00095]) {
    const barrel = new THREE.Mesh(GEO.turretBarrel, MAT.gunmetal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(dx, 0.0002, 0.0050);
    turret.add(barrel);

    const muzzle = new THREE.Mesh(GEO.turretMuzzle, MAT.titanium);
    muzzle.rotation.x = Math.PI * 0.5;
    muzzle.position.set(dx, 0.0002, 0.0085);
    turret.add(muzzle);
  }
  intact.add(turret);

  node.add(intact);
  node.userData.intact = intact;
  node.userData.body = tarmac;
  node.userData.turret = turret;
  node.userData.strobe = strobe;
}

/**
 * IND — Hardened Underground ICBM Silo & Power Complex
 * Heavy octagonal concrete silo apron, recessed dark launch pit framed by split
 * sliding armored blast doors with subtle yellow-black hazard edge trim, warm
 * subterranean launch shaft core, adjacent power generator hall + twin chimneys.
 */
function buildIndNode(node) {
  const intact = new THREE.Group();
  intact.name = 'intact';

  // Concrete complex foundation slab
  const foundation = new THREE.Mesh(GEO.indFoundation, MAT.concrete);
  foundation.position.y = 0.0007;
  intact.add(foundation);

  // Heavy octagonal concrete silo apron (right side)
  const siloX = 0.0048;
  const siloZ = 0.0006;

  const siloApron = new THREE.Mesh(GEO.siloApron, MAT.concrete);
  siloApron.position.set(siloX, 0.0015, siloZ);
  intact.add(siloApron);

  const siloCollar = new THREE.Mesh(GEO.siloCollar, MAT.concreteLight);
  siloCollar.position.set(siloX, 0.0032, siloZ);
  intact.add(siloCollar);

  // Recessed dark launch pit interior
  const pit = new THREE.Mesh(GEO.siloPit, MAT.scorchCrater);
  pit.position.set(siloX, 0.0038, siloZ);
  intact.add(pit);

  // Heavy titanium guide rails for the sliding blast doors
  for (const rz of [-0.0046, 0.0046]) {
    const rail = new THREE.Mesh(GEO.siloRail, MAT.titanium);
    rail.position.set(siloX, 0.0042, siloZ + rz);
    intact.add(rail);
  }

  // Split sliding armored blast doors (retracted slightly apart over the launch pit)
  const doorSides = [-1, 1];
  for (let i = 0; i < doorSides.length; i++) {
    const dir = doorSides[i];
    const doorX = siloX + dir * 0.0043;

    const slab = new THREE.Mesh(GEO.siloDoorSlab, MAT.gunmetal);
    slab.position.set(doorX, 0.0048, siloZ);
    intact.add(slab);

    // Subtle yellow-black industrial hazard edge trim along inner blast door lip
    const trim = new THREE.Mesh(GEO.siloDoorHazard, MAT.hazardTrim);
    trim.position.set(doorX - dir * 0.00175, 0.00485, siloZ);
    intact.add(trim);

    // Hydraulic blast-door actuator cylinder
    const actuator = new THREE.Mesh(GEO.siloActuator, MAT.titanium);
    actuator.rotation.z = Math.PI * 0.5;
    actuator.position.set(siloX + dir * 0.0074, 0.0046, siloZ);
    intact.add(actuator);
  }

  // Subtle warm glowing subterranean launch shaft core deep inside the pit
  const core = new THREE.Group();
  core.name = 'core';
  core.position.set(siloX, 0.0041, siloZ);

  const coreDisc = new THREE.Mesh(GEO.siloCoreDisc, MAT.siloCore);
  core.add(coreDisc);

  const coreRing = new THREE.Mesh(GEO.siloCoreRing, MAT.siloCoreGlow);
  coreRing.rotation.x = Math.PI * 0.5;
  coreRing.position.y = 0.0005;
  core.add(coreRing);

  // Matte dark-carbon ICBM nosecone poised inside the recessed launch shaft
  const warhead = new THREE.Mesh(GEO.siloWarhead, MAT.carbon);
  warhead.position.y = 0.0018;
  core.add(warhead);

  intact.add(core);

  // Adjacent industrial power generator hall (left side)
  const gx = -0.0064;
  const gz = 0.0016;

  const genHall = new THREE.Mesh(GEO.genHall, MAT.concreteLight);
  genHall.position.set(gx, 0.0040, gz);
  genHall.name = 'body';
  intact.add(genHall);

  const roofUnit = new THREE.Mesh(GEO.genRoofUnit, MAT.gunmetal);
  roofUnit.position.set(gx, 0.0072, gz);
  intact.add(roofUnit);

  for (const bx of [-0.0028, 0.0028]) {
    const buttress = new THREE.Mesh(GEO.genButtress, MAT.gunmetal);
    buttress.position.set(gx + bx, 0.0039, gz);
    intact.add(buttress);
  }

  const substation = new THREE.Mesh(GEO.genSubstation, MAT.oliveArmor);
  substation.position.set(gx - 0.0046, 0.0028, gz + 0.0010);
  intact.add(substation);

  // Subtle recessed turbine status vent strip
  const ventGlow = new THREE.Mesh(GEO.genVentGlow, MAT.siloCore);
  ventGlow.position.set(gx, 0.0048, gz + 0.0041);
  intact.add(ventGlow);

  // Twin slim dark-steel cooling / exhaust chimneys
  const chimneyCoords = [
    [-0.0086, -0.0046],
    [-0.0048, -0.0052]
  ];
  for (let i = 0; i < chimneyCoords.length; i++) {
    const [cx, cz] = chimneyCoords[i];

    const stack = new THREE.Mesh(GEO.chimney, MAT.gunmetal);
    stack.position.set(cx, 0.0083, cz);
    intact.add(stack);

    const band = new THREE.Mesh(GEO.chimneyBand, MAT.titanium);
    band.position.set(cx, 0.0124, cz);
    intact.add(band);

    const cap = new THREE.Mesh(GEO.chimneyCap, MAT.carbon);
    cap.position.set(cx, 0.0154, cz);
    intact.add(cap);
  }

  node.add(intact);
  node.userData.intact = intact;
  node.userData.body = genHall;
  node.userData.core = core;
}

/**
 * HQ — Strategic Command Citadel (Pentagon / Bunker Style)
 * Multi-tiered brutalist concrete-and-dark-glass octagonal fortress headquarters,
 * twin slim matte-titanium satellite uplink dishes, tall thin tactical radio mast
 * with aviation beacon tip, and hovering thin emerald breach ring (hidden normally).
 */
function buildHqNode(node) {
  const intact = new THREE.Group();
  intact.name = 'intact';

  // Wide armored octagonal foundation deck + 4 radial ramp buttresses
  const deck = new THREE.Mesh(GEO.hqDeck, MAT.concrete);
  deck.position.y = 0.0012;
  intact.add(deck);

  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5;
    const ramp = new THREE.Mesh(GEO.hqRamp, MAT.concreteLight);
    ramp.position.set(Math.sin(a) * 0.0132, 0.0014, Math.cos(a) * 0.0132);
    ramp.rotation.y = a;
    intact.add(ramp);
  }

  // Tier 1: Brutalist octagonal concrete fortress ring + dark armored glass ribbon
  const ringOuter = new THREE.Mesh(GEO.hqRingOuter, MAT.concreteLight);
  ringOuter.position.y = 0.0050;
  ringOuter.name = 'body';
  intact.add(ringOuter);

  const windowBand = new THREE.Mesh(GEO.hqWindowBand, MAT.darkGlass);
  windowBand.position.y = 0.0054;
  intact.add(windowBand);

  const parapet = new THREE.Mesh(GEO.hqParapet, MAT.gunmetal);
  parapet.rotation.x = Math.PI * 0.5;
  parapet.position.y = 0.0077;
  intact.add(parapet);

  // Tier 2: Recessed armored command ring
  const midDeck = new THREE.Mesh(GEO.hqMidDeck, MAT.gunmetal);
  midDeck.position.y = 0.0094;
  intact.add(midDeck);

  const midGlass = new THREE.Mesh(GEO.hqMidGlass, MAT.darkGlass);
  midGlass.position.y = 0.0098;
  intact.add(midGlass);

  // Tier 3: Dark reflective command penthouse + cantilevered concrete roof slab
  const penthouse = new THREE.Mesh(GEO.hqPenthouse, MAT.darkGlass);
  penthouse.position.y = 0.0130;
  intact.add(penthouse);

  const roofSlab = new THREE.Mesh(GEO.hqRoofSlab, MAT.concreteLight);
  roofSlab.position.y = 0.0153;
  intact.add(roofSlab);

  // Twin slim matte-titanium satellite uplink dishes on Tier 1 command terrace
  const satConfigs = [
    [-0.0072, 0.0080, 0.0046, 0.65, -0.72],
    [0.0070, 0.0080, -0.0048, -0.60, 0.78]
  ];
  for (let i = 0; i < satConfigs.length; i++) {
    const [sx, sy, sz, rotY, tiltX] = satConfigs[i];
    const sat = new THREE.Group();
    sat.position.set(sx, sy, sz);
    sat.rotation.y = rotY;

    const satMast = new THREE.Mesh(GEO.satMast, MAT.gunmetal);
    satMast.position.y = 0.0012;
    sat.add(satMast);

    const dishPivot = new THREE.Group();
    dishPivot.position.y = 0.0026;
    dishPivot.rotation.x = tiltX;

    const dish = new THREE.Mesh(GEO.satDish, MAT.titanium);
    dish.rotation.x = Math.PI; // Open parabolic cup facing skyward
    dishPivot.add(dish);

    const feed = new THREE.Mesh(GEO.satFeed, MAT.carbon);
    feed.position.y = 0.0010;
    dishPivot.add(feed);

    sat.add(dishPivot);
    intact.add(sat);
  }

  // Tall thin tactical radio mast with crisp aviation beacon tip
  const spire = new THREE.Group();
  spire.name = 'spire';
  spire.position.y = 0.0158;

  const mastBase = new THREE.Mesh(GEO.hqMastBase, MAT.gunmetal);
  mastBase.position.y = 0.0010;
  spire.add(mastBase);

  const mastPole = new THREE.Mesh(GEO.hqMastPole, MAT.titanium);
  mastPole.position.y = 0.0078;
  spire.add(mastPole);

  const crossLg = new THREE.Mesh(GEO.hqCrossArmLg, MAT.titanium);
  crossLg.position.y = 0.0082;
  spire.add(crossLg);

  const crossSm = new THREE.Mesh(GEO.hqCrossArmSm, MAT.titanium);
  crossSm.position.y = 0.0116;
  crossSm.rotation.y = Math.PI * 0.5;
  spire.add(crossSm);

  const beacon = new THREE.Mesh(GEO.hqBeaconTip, MAT.hqBeacon);
  beacon.name = 'beacon';
  beacon.position.y = 0.0150;
  spire.add(beacon);

  intact.add(spire);
  node.add(intact);

  // Hovering thin tactical breach ring (hidden normally; pulses urgent emerald when BREACHED)
  const breachRing = new THREE.Group();
  breachRing.name = 'breachRing';
  breachRing.position.y = 0.020;
  breachRing.visible = false;

  const torus = new THREE.Mesh(GEO.breachTorus, MAT.breachRing);
  torus.rotation.x = Math.PI * 0.5;
  breachRing.add(torus);

  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5;
    const nodeMarker = new THREE.Mesh(GEO.breachNode, MAT.breachRing);
    nodeMarker.position.set(Math.cos(a) * 0.0118, 0, Math.sin(a) * 0.0118);
    breachRing.add(nodeMarker);
  }
  node.add(breachRing);

  node.userData.intact = intact;
  node.userData.body = ringOuter;
  node.userData.spire = spire;
  node.userData.beacon = beacon;
  node.userData.breachRing = breachRing;
}

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * Create a reusable THREE.Group containing all 4 realistic military 3D structures
 * (`sam`, `base`, `ind`, `hq`) positioned on `country.structures[key].pos`.
 */
export function createCountryStructGroup(country) {
  const grp = new THREE.Group();
  const baseSeed = Number(country.id) || country.index || 1;
  const lvlScale = getFortressLevelScale(country);
  const keys = ['sam', 'base', 'ind', 'hq'];

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const st = country.structures[key];
    if (!st || !st.pos) continue;

    const node = new THREE.Group();
    orientToNormal(node, st.pos, 1.003);
    node.scale.setScalar(lvlScale);
    node.userData.key = key;
    node.userData.phase = ((baseSeed * 1.618 + i * 2.13) % (Math.PI * 2));
    node.userData.lastLevelScale = lvlScale;

    if (key === 'sam') buildSamNode(node);
    else if (key === 'base') buildBaseNode(node);
    else if (key === 'ind') buildIndNode(node);
    else buildHqNode(node);

    const lockRing = buildLockReticle();
    node.add(lockRing);
    node.userData.lockRing = lockRing;

    const ruin = buildScorchedRuin(node);
    node.add(ruin);
    node.userData.ruin = ruin;

    grp.add(node);
  }

  return grp;
}

/**
 * Animate phased-array radars, airbase turrets/strobes, subterranean silo cores,
 * HQ beacons/breach rings, level visual scaling, lock reticles, and intact/jammed/ruined
 * states with ZERO allocations per frame.
 */
export function updateCountryStructGroup(grp, country, gameState, clockTime = 0) {
  const isSel = gameState.selectedId === country.id;
  const jammed = gameState.simTime < country.samJammedUntil;
  const breached = typeof gameState.isBreached === 'function' ? gameState.isBreached(country) : false;
  const isEnemyBreached = breached && (gameState.playerId == null || country.owner !== gameState.playerId);
  const manualStruct = gameState.manualStruct;
  const lvlScale = getFortressLevelScale(country);
  const children = grp.children;

  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    const ud = node.userData;
    const k = ud.key;
    const st = country.structures[k];
    if (!st) continue;

    // Level awareness: scale fortress nodes smoothly by tier + fortification (0.92 .. 1.22)
    if (ud.lastLevelScale !== lvlScale) {
      ud.lastLevelScale = lvlScale;
      node.scale.setScalar(lvlScale);
    }

    const alive = st.hp > 5;
    const phase = ud.phase || 0;

    // Intact military installation collapses to blackened blast crater & rubble when HP <= 5
    if (ud.intact) ud.intact.visible = alive;
    if (ud.ruin) ud.ruin.visible = !alive;
    if (!alive && ud.ember) {
      const e = 0.92 + Math.sin(clockTime * 3.1 + phase) * 0.14;
      ud.ember.scale.set(1.15 * e, 0.45 * e, 1.15 * e);
    }

    if (k === 'sam') {
      if (alive) {
        if (ud.radarFace) {
          ud.radarFace.material = jammed ? MAT.radarFaceJammed : MAT.radarFace;
        }
        if (ud.spinner) {
          ud.spinner.visible = true;
          if (!jammed) {
            ud.spinner.rotation.y = clockTime * 2.0 + phase;
            ud.spinner.rotation.z = 0;
          } else {
            // Stalled & canted phased-array radar while cyber-jammed
            ud.spinner.rotation.z = 0.24;
          }
        }
        if (ud.pulse) {
          ud.pulse.visible = !jammed;
          if (!jammed) {
            const p = (clockTime * 0.72 + phase * 0.16) % 1;
            ud.pulse.scale.setScalar(0.86 + p * 1.50);
          }
        }
      }
    } else if (k === 'base') {
      if (alive) {
        if (ud.turret) {
          ud.turret.rotation.y = Math.sin(clockTime * 0.72 + phase) * 1.25 + phase;
        }
        if (ud.strobe) {
          ud.strobe.visible = ((clockTime * 1.35 + phase) % 1.0) < 0.22;
        }
      }
    } else if (k === 'ind') {
      if (alive && ud.core) {
        const s = 0.93 + Math.sin(clockTime * 3.4 + phase) * 0.09;
        ud.core.scale.set(s, 0.94 + Math.sin(clockTime * 3.4 + phase) * 0.07, s);
      }
    } else if (k === 'hq') {
      if (ud.spire) ud.spire.visible = alive;
      if (alive && ud.beacon) {
        const b = 0.85 + Math.sin(clockTime * 2.8 + phase) * 0.22;
        ud.beacon.scale.setScalar(b);
      }
      if (ud.breachRing) {
        // Hidden normally; pulses urgent emerald ONLY when enemy nation is BREACHED
        ud.breachRing.visible = isEnemyBreached;
        if (isEnemyBreached) {
          ud.breachRing.rotation.y = clockTime * 3.4 + phase;
          ud.breachRing.position.y = 0.019 + Math.sin(clockTime * 6.2) * 0.0024;
          ud.breachRing.scale.setScalar(1.22 + Math.sin(clockTime * 7.2) * 0.18);
        }
      }
    }

    // Target-lock HUD reticle ring on selected structure
    if (ud.lockRing) {
      const locked = isSel && manualStruct === k;
      ud.lockRing.visible = locked;
      if (locked) {
        ud.lockRing.rotation.y = clockTime * 2.1;
        ud.lockRing.scale.setScalar(1.0 + Math.sin(clockTime * 5.2) * 0.07);
      }
    }
  }
}
