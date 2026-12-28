import * as THREE from 'three';

// ============================================================================
// PROCEDURAL GLOW & FLASH TEXTURES (Created once at module load, ZERO PointLights)
// ============================================================================
function createRadialTexture(stops, withCrossFlare = false) {
  if (typeof document === 'undefined') {
    const size = 16;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5) / size * 2 - 1;
        const dy = (y + 0.5) / size * 2 - 1;
        const d = Math.min(1, Math.hypot(dx, dy));
        const a = Math.pow(1 - d, 2.2);
        const idx = (y * size + x) * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = Math.round(a * 255);
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.needsUpdate = true;
    return tex;
  }

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size * 0.5;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (withCrossFlare) {
    ctx.save();
    ctx.translate(half, half);
    for (let i = 0; i < 2; i++) {
      ctx.rotate(i * Math.PI * 0.5);
      const streak = ctx.createLinearGradient(-half, 0, half, 0);
      streak.addColorStop(0.0, 'rgba(255,255,255,0)');
      streak.addColorStop(0.38, 'rgba(255,255,255,0.18)');
      streak.addColorStop(0.5, 'rgba(255,255,255,0.85)');
      streak.addColorStop(0.62, 'rgba(255,255,255,0.18)');
      streak.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = streak;
      ctx.fillRect(-half, -3, size, 6);
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const GLOW_TEX = createRadialTexture([
  [0.0, 'rgba(255,255,255,1.0)'],
  [0.16, 'rgba(255,255,255,0.92)'],
  [0.40, 'rgba(255,255,255,0.38)'],
  [0.72, 'rgba(255,255,255,0.08)'],
  [1.0, 'rgba(255,255,255,0.0)']
], false);

const FLASH_TEX = createRadialTexture([
  [0.0, 'rgba(255,255,255,1.0)'],
  [0.14, 'rgba(255,255,255,0.96)'],
  [0.34, 'rgba(255,255,255,0.48)'],
  [0.65, 'rgba(255,255,255,0.11)'],
  [1.0, 'rgba(255,255,255,0.0)']
], true);

// ============================================================================
// CUSTOM SCULPTED GEOMETRY BUILDERS (Shared at module scope)
// ============================================================================

// Builds a non-indexed faceted BufferGeometry with guaranteed outward normals
function buildFacetedHull(verts, tris) {
  const pos = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const norm = new THREE.Vector3();
  const center = new THREE.Vector3();

  for (const [i0, i1, i2] of tris) {
    a.set(...verts[i0]);
    b.set(...verts[i1]);
    c.set(...verts[i2]);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    norm.crossVectors(ab, ac);
    center.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    if (norm.dot(center) < 0) {
      pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
    } else {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

// Swept delta stabilizer fin for ICBM (extruded in X, spans +Y outward and -Z/+Z along hull)
function createDeltaFinGeo(rootLen = 0.0085, span = 0.0068, sweep = 0.0055, thick = 0.00075) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(rootLen, 0);
  shape.lineTo(rootLen - sweep, span);
  shape.lineTo(rootLen - sweep - rootLen * 0.28, span);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  // Map shape X -> -Z (tailward), shape Y -> +Y (outward), extrude Z -> X centered
  geo.translate(-rootLen * 0.5, 0, -thick * 0.5);
  geo.rotateY(Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Hypersonic Glide Vehicle (HGV) angular waverider wedge hull (+Z nose)
function createHypersonicHullGeo() {
  const verts = [
    [0, 0.0003, 0.0205],          // 0: razor nose tip
    [0, 0.0038, -0.0045],         // 1: dorsal spine peak
    [0, -0.0020, -0.0035],        // 2: ventral keel
    [-0.0112, -0.0011, -0.0138],  // 3: left swept chine wingtip
    [0.0112, -0.0011, -0.0138],   // 4: right swept chine wingtip
    [-0.0048, 0.0024, -0.0155],   // 5: left aft upper corner
    [0.0048, 0.0024, -0.0155],    // 6: right aft upper corner
    [-0.0052, -0.0018, -0.0155],  // 7: left aft lower corner
    [0.0052, -0.0018, -0.0155],   // 8: right aft lower corner
    [0, 0.0026, -0.0155],         // 9: aft dorsal center
    [0, -0.0018, -0.0155]         // 10: aft ventral center
  ];

  const tris = [
    // Upper forward chine surfaces
    [0, 3, 1], [0, 1, 4],
    // Upper mid-aft deck
    [1, 3, 5], [1, 5, 9],
    [1, 9, 6], [1, 6, 4],
    // Wingtip trailing bevels
    [3, 7, 5], [4, 6, 8],
    // Lower waverider belly
    [0, 2, 3], [0, 4, 2],
    [2, 7, 3], [2, 10, 7],
    [2, 8, 10], [2, 4, 8],
    // Aft transom bulkhead
    [5, 7, 10], [5, 10, 9],
    [9, 10, 8], [9, 8, 6]
  ];
  return buildFacetedHull(verts, tris);
}

// Stealth Fighter swept diamond-delta main wings (lying in XZ plane, nose +Z)
function createStealthWingGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.0045);
  shape.lineTo(0.0135, -0.0042);
  shape.lineTo(0.0128, -0.0072);
  shape.lineTo(0.0032, -0.0060);
  shape.lineTo(0, -0.0076);
  shape.lineTo(-0.0032, -0.0060);
  shape.lineTo(-0.0128, -0.0072);
  shape.lineTo(-0.0135, -0.0042);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.00075, bevelEnabled: false });
  geo.translate(0, 0, -0.000375);
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Stealth Fighter aft horizontal tailplanes (XZ plane)
function createStealthStabilatorGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.0012);
  shape.lineTo(0.0066, -0.0022);
  shape.lineTo(0.0058, -0.0038);
  shape.lineTo(0, -0.0026);
  shape.lineTo(-0.0058, -0.0038);
  shape.lineTo(-0.0066, -0.0022);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.0006, bevelEnabled: false });
  geo.translate(0, 0, -0.0003);
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Main Battle Tank sloped armored hull (extruded across X width)
function createTankHullGeo() {
  // Side profile in (z, y): +z is front glacis, -z is rear engine deck
  const shape = new THREE.Shape();
  shape.moveTo(-0.0068, 0.0004);
  shape.lineTo(0.0054, 0.0004);
  shape.lineTo(0.0072, 0.0020);
  shape.lineTo(0.0042, 0.0034);
  shape.lineTo(-0.0058, 0.0034);
  shape.lineTo(-0.0072, 0.0022);
  shape.closePath();

  const width = 0.0064;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width * 0.5);
  // Rotate so shape X becomes +Z and extrude Z becomes X
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Main Battle Tank angular arrowhead turret (XZ planform extruded along +Y)
function createTankTurretGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.0040);
  shape.lineTo(0.0026, 0.0016);
  shape.lineTo(0.0024, -0.0032);
  shape.lineTo(-0.0024, -0.0032);
  shape.lineTo(-0.0026, 0.0016);
  shape.closePath();

  const height = 0.0022;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.00035,
    bevelSize: 0.0003,
    bevelSegments: 1
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Micro-delta stealth loitering drone flying-wing silhouette
function createMicroDroneGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.0044);
  shape.lineTo(0.0042, -0.0026);
  shape.lineTo(0.0032, -0.0034);
  shape.lineTo(0, -0.0016);
  shape.lineTo(-0.0032, -0.0034);
  shape.lineTo(-0.0042, -0.0026);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.0006, bevelEnabled: false });
  geo.translate(0, 0, -0.0003);
  geo.rotateX(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Covert stealth diamond probe faceted hull (+Z forward)
function createCovertDiamondGeo() {
  const verts = [
    [0, 0, 0.017],          // 0: forward needle nose
    [0, 0, -0.013],         // 1: aft tail tip
    [0, 0.0044, 0.001],     // 2: top ridge
    [0, -0.0032, 0.001],    // 3: bottom keel
    [-0.0076, 0, -0.0015],  // 4: left wing chine
    [0.0076, 0, -0.0015]    // 5: right wing chine
  ];
  const tris = [
    [0, 4, 2], [0, 2, 5], [0, 5, 3], [0, 3, 4],
    [1, 2, 4], [1, 5, 2], [1, 3, 5], [1, 4, 3]
  ];
  return buildFacetedHull(verts, tris);
}

// ============================================================================
// SHARED GEOMETRIES (Module scope — allocated once)
// ============================================================================
const GEO = {
  // ICBM Rocket
  icbmStage1: new THREE.CylinderGeometry(0.0036, 0.0042, 0.0155, 10),
  icbmCollar: new THREE.CylinderGeometry(0.0039, 0.0039, 0.0026, 10),
  icbmStage2: new THREE.CylinderGeometry(0.0031, 0.0035, 0.0115, 10),
  icbmNose: new THREE.ConeGeometry(0.0031, 0.0115, 10),
  icbmNoseTip: new THREE.ConeGeometry(0.0011, 0.0032, 8),
  icbmNozzle: new THREE.CylinderGeometry(0.0026, 0.0038, 0.0035, 10, 1, true),
  icbmFin: createDeltaFinGeo(0.0085, 0.0068, 0.0054, 0.00075),
  flameOuter: new THREE.ConeGeometry(0.0042, 0.022, 10, 1, true),
  flameInner: new THREE.ConeGeometry(0.0023, 0.0135, 8, 1, true),

  // Hypersonic Glide Vehicle
  hgvHull: createHypersonicHullGeo(),
  hgvFin: createDeltaFinGeo(0.0055, 0.0042, 0.0036, 0.00055),
  hgvPlasmaOuter: new THREE.ConeGeometry(0.0125, 0.032, 14, 1, true),
  hgvPlasmaInner: new THREE.ConeGeometry(0.0072, 0.022, 12, 1, true),
  hgvFlameOuter: new THREE.ConeGeometry(0.0048, 0.026, 10, 1, true),
  hgvFlameInner: new THREE.ConeGeometry(0.0025, 0.016, 8, 1, true),

  // Stealth Strike Fighter
  jetNose: new THREE.ConeGeometry(0.0023, 0.0095, 6),
  jetBody: new THREE.CylinderGeometry(0.0023, 0.0026, 0.0125, 6),
  jetWing: createStealthWingGeo(),
  jetStab: createStealthStabilatorGeo(),
  jetTailFin: createDeltaFinGeo(0.0048, 0.0044, 0.0030, 0.00045),
  jetCanopy: new THREE.SphereGeometry(0.0017, 8, 6),
  jetBurnerOuter: new THREE.ConeGeometry(0.00125, 0.0095, 7, 1, true),
  jetBurnerInner: new THREE.ConeGeometry(0.0007, 0.0056, 6, 1, true),

  // Main Battle Tank
  tankHull: createTankHullGeo(),
  tankTrack: new THREE.BoxGeometry(0.0020, 0.0024, 0.0148),
  tankTurret: createTankTurretGeo(),
  tankBarrel: new THREE.CylinderGeometry(0.00052, 0.00062, 0.0105, 6),
  tankBoreEvac: new THREE.CylinderGeometry(0.00088, 0.00088, 0.0024, 6),
  tankCupola: new THREE.CylinderGeometry(0.0010, 0.0011, 0.0009, 6),

  // Loitering Micro-Drone
  droneWing: createMicroDroneGeo(),
  droneFin: createDeltaFinGeo(0.0022, 0.0016, 0.0013, 0.0003),
  droneLed: new THREE.SphereGeometry(0.00075, 5, 5),

  // Cyber EMP
  cyberBeamOuter: new THREE.CylinderGeometry(0.0045, 0.0155, 0.085, 16, 1, true),
  cyberBeamInner: new THREE.CylinderGeometry(0.0014, 0.0042, 0.085, 10, 1, true),
  cyberRing1: new THREE.TorusGeometry(0.018, 0.0011, 6, 28),
  cyberRing2: new THREE.TorusGeometry(0.0115, 0.0009, 6, 22),
  cyberTick: new THREE.BoxGeometry(0.0042, 0.0009, 0.0012),
  cyberCore: new THREE.OctahedronGeometry(0.0048, 0),
  cyberCage: new THREE.IcosahedronGeometry(0.0068, 0),

  // Covert Probe
  covertHull: createCovertDiamondGeo(),
  covertRing1: new THREE.TorusGeometry(0.0145, 0.00095, 6, 24),
  covertRing2: new THREE.TorusGeometry(0.0095, 0.0007, 6, 18),
  covertTrim: new THREE.TorusGeometry(0.0042, 0.0005, 5, 12),

  // SAM Interceptor
  samBody: new THREE.CylinderGeometry(0.0015, 0.0017, 0.015, 8),
  samNose: new THREE.ConeGeometry(0.0015, 0.0055, 8),
  samFin: createDeltaFinGeo(0.0036, 0.0028, 0.0022, 0.00035),
  samFlame: new THREE.ConeGeometry(0.0018, 0.011, 7, 1, true),

  // Explosion Shared Geometries
  expShockOuter: new THREE.TorusGeometry(0.019, 0.0024, 8, 28),
  expShockInner: new THREE.TorusGeometry(0.014, 0.0016, 6, 22),
  expEmpRing: new THREE.TorusGeometry(0.018, 0.0015, 6, 28),
  expFireball: new THREE.IcosahedronGeometry(0.015, 1),
  expCore: new THREE.SphereGeometry(0.0095, 10, 8),
  expSpark: new THREE.OctahedronGeometry(0.0022, 0),
  expBeaconOuter: new THREE.CylinderGeometry(0.0095, 0.014, 0.14, 16, 1, true),
  expBeaconInner: new THREE.CylinderGeometry(0.0032, 0.0052, 0.15, 10, 1, true)
};

// Orient flame cones so local origin is at nozzle exit and tip extends along -Z
GEO.flameOuter.rotateX(-Math.PI * 0.5);
GEO.flameOuter.translate(0, 0, -0.011);

GEO.flameInner.rotateX(-Math.PI * 0.5);
GEO.flameInner.translate(0, 0, -0.00675);

GEO.hgvFlameOuter.rotateX(-Math.PI * 0.5);
GEO.hgvFlameOuter.translate(0, 0, -0.013);

GEO.hgvFlameInner.rotateX(-Math.PI * 0.5);
GEO.hgvFlameInner.translate(0, 0, -0.008);

GEO.jetBurnerOuter.rotateX(-Math.PI * 0.5);
GEO.jetBurnerOuter.translate(0, 0, -0.00475);

GEO.jetBurnerInner.rotateX(-Math.PI * 0.5);
GEO.jetBurnerInner.translate(0, 0, -0.0028);

GEO.samFlame.rotateX(-Math.PI * 0.5);
GEO.samFlame.translate(0, 0, -0.0055);

// Orient shockwave rings flat in XZ plane & beacon cylinders extending +Y from base
GEO.expShockOuter.rotateX(Math.PI * 0.5);
GEO.expShockInner.rotateX(Math.PI * 0.5);
GEO.expEmpRing.rotateX(Math.PI * 0.5);
GEO.expBeaconOuter.translate(0, 0.07, 0);
GEO.expBeaconInner.translate(0, 0.075, 0);

// ============================================================================
// SHARED BASE MATERIALS (Module scope — zero per-frame allocations)
// ============================================================================
const MAT = {
  // ICBM
  icbmWhite: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.58, roughness: 0.28 }),
  icbmSlate: new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.32 }),
  icbmCollar: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.35 }),
  icbmFin: new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.3 }),
  icbmCrimson: new THREE.MeshStandardMaterial({
    color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.45, metalness: 0.45, roughness: 0.26
  }),
  icbmTip: new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.7, roughness: 0.2 }),
  icbmNozzle: new THREE.MeshStandardMaterial({
    color: 0x334155, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide
  }),
  flameOrange: new THREE.MeshBasicMaterial({
    color: 0xf97316, transparent: true, opacity: 0.88,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  flameYellowCore: new THREE.MeshBasicMaterial({
    color: 0xfef08a, transparent: true, opacity: 0.96,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),

  // Hypersonic Glide Vehicle
  hgvTitanium: new THREE.MeshStandardMaterial({
    color: 0x263244, emissive: 0x1e1b4b, emissiveIntensity: 0.22,
    metalness: 0.86, roughness: 0.22, flatShading: true
  }),
  hgvPlasmaOuter: new THREE.MeshBasicMaterial({
    color: 0xf43f5e, transparent: true, opacity: 0.52,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  hgvPlasmaInner: new THREE.MeshBasicMaterial({
    color: 0xfce7f3, transparent: true, opacity: 0.72,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  hgvExhaustOuter: new THREE.MeshBasicMaterial({
    color: 0xfb7185, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  hgvExhaustCore: new THREE.MeshBasicMaterial({
    color: 0xfff1f2, transparent: true, opacity: 0.98,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),

  // Stealth Fighters
  jetHull: new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.78, roughness: 0.26 }),
  jetWing: new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.74, roughness: 0.30 }),
  jetCanopy: new THREE.MeshStandardMaterial({
    color: 0x0f172a, emissive: 0x0284c7, emissiveIntensity: 0.22,
    metalness: 0.95, roughness: 0.08
  }),
  jetAccentPlayer: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  jetAccentEnemy: new THREE.MeshBasicMaterial({ color: 0xf43f5e }),
  afterburnerCyan: new THREE.MeshBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.88,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  afterburnerOrange: new THREE.MeshBasicMaterial({
    color: 0xfdba74, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),

  // Armored Tanks
  tankPlayer: new THREE.MeshStandardMaterial({
    color: 0x10b981, emissive: 0x064e3b, emissiveIntensity: 0.38, metalness: 0.42, roughness: 0.42
  }),
  tankEnemy: new THREE.MeshStandardMaterial({
    color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.38, metalness: 0.42, roughness: 0.42
  }),
  tankTrack: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.75 }),
  tankGun: new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.3 }),

  // Drones
  droneCarbon: new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.32 }),
  droneLed: new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),

  // Cyber EMP
  cyberBeamOuter: new THREE.MeshBasicMaterial({
    color: 0x06b6d4, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  cyberBeamInner: new THREE.MeshBasicMaterial({
    color: 0xa5f3fc, transparent: true, opacity: 0.68,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  cyberRing1: new THREE.MeshBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  cyberRing2: new THREE.MeshBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  cyberCore: new THREE.MeshStandardMaterial({
    color: 0xe0f2fe, emissive: 0x0ea5e9, emissiveIntensity: 1.4, metalness: 0.3, roughness: 0.15
  }),
  cyberCage: new THREE.MeshBasicMaterial({
    color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.65,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),

  // Covert Probe
  covertHull: new THREE.MeshStandardMaterial({
    color: 0x292524, emissive: 0x78350f, emissiveIntensity: 0.35,
    metalness: 0.88, roughness: 0.22, flatShading: true
  }),
  covertGold: new THREE.MeshStandardMaterial({
    color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.65,
    metalness: 0.85, roughness: 0.2
  }),
  covertRing: new THREE.MeshBasicMaterial({
    color: 0xfbbf24, transparent: true, opacity: 0.86,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),

  // SAM Interceptor
  samWhite: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.55, roughness: 0.25 }),
  samCyan: new THREE.MeshStandardMaterial({
    color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.95, metalness: 0.4, roughness: 0.2
  }),
  samFlame: new THREE.MeshBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),

  // Shared Additive Glow Sprite Materials
  spriteOrangeGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xfb923c, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteMagentaGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xf43f5e, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spritePlasmaNose: new THREE.SpriteMaterial({
    map: FLASH_TEX, color: 0xfda4af, transparent: true, opacity: 0.82,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteJetGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0x38bdf8, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteMuzzleFlash: new THREE.SpriteMaterial({
    map: FLASH_TEX, color: 0xfde047, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteDroneAmber: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xfbbf24, transparent: true, opacity: 0.88,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteCyberGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0x38bdf8, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteCovertGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xf59e0b, transparent: true, opacity: 0.78,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteSamGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0x38bdf8, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false
  })
};

// ============================================================================
// WEAPON TRAIL COLORS
// ============================================================================
const TRAIL_COLORS = {
  rocket: 0xf97316,
  hypersonic: 0xf43f5e,
  jets: 0xe2e8f0,
  soldiers: 0x10b981,
  drones: 0xfacc15,
  cyber: 0x38bdf8,
  covert: 0xfbbf24
};

export function getTrailColor(wid) {
  return TRAIL_COLORS[wid] ?? 0xf97316;
}

// ============================================================================
// WEAPON MESH BUILDERS (+Z forward, +Y surface normal up)
// ============================================================================
function buildICBM() {
  const root = new THREE.Group();
  const bodyGrp = new THREE.Group();
  root.add(bodyGrp);

  // Stage 1 metallic booster
  const stage1 = new THREE.Mesh(GEO.icbmStage1, MAT.icbmWhite);
  stage1.rotation.x = Math.PI * 0.5;
  stage1.position.z = -0.0085;
  bodyGrp.add(stage1);

  // Dark interstage collar ring
  const collar = new THREE.Mesh(GEO.icbmCollar, MAT.icbmCollar);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.z = 0.0;
  bodyGrp.add(collar);

  // Stage 2 upper slate-white fuselage
  const stage2 = new THREE.Mesh(GEO.icbmStage2, MAT.icbmSlate);
  stage2.rotation.x = Math.PI * 0.5;
  stage2.position.z = 0.0065;
  bodyGrp.add(stage2);

  // Crimson warhead nosecone + sharp metallic tip
  const nose = new THREE.Mesh(GEO.icbmNose, MAT.icbmCrimson);
  nose.rotation.x = Math.PI * 0.5;
  nose.position.z = 0.0178;
  bodyGrp.add(nose);

  const tip = new THREE.Mesh(GEO.icbmNoseTip, MAT.icbmTip);
  tip.rotation.x = Math.PI * 0.5;
  tip.position.z = 0.0238;
  bodyGrp.add(tip);

  // Flared engine nozzle
  const nozzle = new THREE.Mesh(GEO.icbmNozzle, MAT.icbmNozzle);
  nozzle.rotation.x = Math.PI * 0.5;
  nozzle.position.z = -0.0175;
  bodyGrp.add(nozzle);

  // 4 swept delta stabilizer fins around tail
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(GEO.icbmFin, MAT.icbmFin);
    const angle = i * Math.PI * 0.5 + Math.PI * 0.25;
    fin.rotation.z = angle;
    fin.position.set(
      -Math.sin(angle) * 0.0036,
      Math.cos(angle) * 0.0036,
      -0.0132
    );
    bodyGrp.add(fin);
  }

  // Dual-layer animated exhaust cone
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.z = -0.0185;
  const outerFlame = new THREE.Mesh(GEO.flameOuter, MAT.flameOrange);
  const innerFlame = new THREE.Mesh(GEO.flameInner, MAT.flameYellowCore);
  flame.add(outerFlame, innerFlame);
  root.add(flame);

  // Additive thruster glow halo sprite
  const glow = new THREE.Sprite(MAT.spriteOrangeGlow);
  glow.name = 'glow';
  glow.position.z = -0.0205;
  glow.scale.setScalar(0.030);
  root.add(glow);

  root.userData = {
    bodyGrp,
    flame,
    innerFlame,
    glow,
    seed: Math.random() * 100
  };
  return root;
}

function buildHypersonic() {
  const root = new THREE.Group();

  // Angular dark-titanium waverider wedge glider
  const hull = new THREE.Mesh(GEO.hgvHull, MAT.hgvTitanium);
  root.add(hull);

  // Twin canted dorsal stability fins
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(GEO.hgvFin, MAT.hgvTitanium);
    fin.position.set(side * 0.0044, 0.0020, -0.0122);
    fin.rotation.z = -side * 0.42;
    root.add(fin);
  }

  // Incandescent magenta-white plasma shockwave cone wrapping the nose
  const plasma = new THREE.Group();
  plasma.name = 'plasma';
  plasma.position.z = 0.007;
  const pOuter = new THREE.Mesh(GEO.hgvPlasmaOuter, MAT.hgvPlasmaOuter);
  pOuter.rotation.x = Math.PI * 0.5;
  const pInner = new THREE.Mesh(GEO.hgvPlasmaInner, MAT.hgvPlasmaInner);
  pInner.rotation.x = Math.PI * 0.5;
  pInner.position.z = 0.0045;
  plasma.add(pOuter, pInner);
  root.add(plasma);

  // Blazing rose-white scramjet exhaust
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.z = -0.0155;
  const outerFlame = new THREE.Mesh(GEO.hgvFlameOuter, MAT.hgvExhaustOuter);
  const innerFlame = new THREE.Mesh(GEO.hgvFlameInner, MAT.hgvExhaustCore);
  flame.add(outerFlame, innerFlame);
  root.add(flame);

  // Bright magenta thruster glow sprite + incandescent nose plasma flare
  const glow = new THREE.Sprite(MAT.spriteMagentaGlow);
  glow.name = 'glow';
  glow.position.z = -0.018;
  glow.scale.setScalar(0.036);
  root.add(glow);

  const noseGlow = new THREE.Sprite(MAT.spritePlasmaNose);
  noseGlow.position.z = 0.020;
  noseGlow.scale.setScalar(0.020);
  root.add(noseGlow);

  root.userData = {
    plasma,
    flame,
    innerFlame,
    glow,
    noseGlow,
    seed: Math.random() * 100
  };
  return root;
}

function buildSingleStealthJet(isPlayer) {
  const jet = new THREE.Group();

  // Pointed stealth radome nose + fuselage
  const nose = new THREE.Mesh(GEO.jetNose, MAT.jetHull);
  nose.rotation.x = Math.PI * 0.5;
  nose.position.z = 0.0102;
  jet.add(nose);

  const body = new THREE.Mesh(GEO.jetBody, MAT.jetHull);
  body.rotation.x = Math.PI * 0.5;
  body.position.z = -0.0005;
  jet.add(body);

  // Swept delta wings + horizontal tailplanes
  const wing = new THREE.Mesh(GEO.jetWing, MAT.jetWing);
  wing.position.set(0, -0.0003, 0.0005);
  jet.add(wing);

  const stab = new THREE.Mesh(GEO.jetStab, MAT.jetWing);
  stab.position.set(0, -0.0002, -0.0072);
  jet.add(stab);

  // Twin canted V-tailfins
  for (const side of [-1, 1]) {
    const tf = new THREE.Mesh(GEO.jetTailFin, MAT.jetHull);
    tf.position.set(side * 0.0024, 0.0012, -0.0068);
    tf.rotation.z = -side * 0.48;
    jet.add(tf);
  }

  // Tinted dark reflective cockpit canopy
  const canopy = new THREE.Mesh(GEO.jetCanopy, MAT.jetCanopy);
  canopy.scale.set(0.85, 0.65, 2.35);
  canopy.position.set(0, 0.0018, 0.0046);
  jet.add(canopy);

  // Subtle IFF wingtip marker
  const accentMat = isPlayer ? MAT.jetAccentPlayer : MAT.jetAccentEnemy;
  const navL = new THREE.Mesh(GEO.droneLed, accentMat);
  navL.scale.setScalar(0.55);
  navL.position.set(-0.0128, -0.0002, -0.0056);
  const navR = new THREE.Mesh(GEO.droneLed, accentMat);
  navR.scale.setScalar(0.55);
  navR.position.set(0.0128, -0.0002, -0.0056);
  jet.add(navL, navR);

  // Twin glowing cyan-orange afterburner cones
  const afterburner = new THREE.Group();
  afterburner.name = 'afterburner';
  afterburner.position.set(0, 0, -0.0072);

  for (const side of [-1, 1]) {
    const outer = new THREE.Mesh(GEO.jetBurnerOuter, MAT.afterburnerCyan);
    outer.position.x = side * 0.0014;
    const inner = new THREE.Mesh(GEO.jetBurnerInner, MAT.afterburnerOrange);
    inner.position.x = side * 0.0014;
    afterburner.add(outer, inner);
  }
  jet.add(afterburner);

  const glow = new THREE.Sprite(MAT.spriteJetGlow);
  glow.position.set(0, 0, -0.0095);
  glow.scale.setScalar(0.014);
  jet.add(glow);

  jet.userData = { afterburner, glow };
  return jet;
}

function buildJetSquadron(isPlayer) {
  const root = new THREE.Group();
  const squadGrp = new THREE.Group();
  root.add(squadGrp);

  const formation = [
    [0, 0.0012, 0.0085],
    [-0.0195, -0.0008, -0.0115],
    [0.0195, -0.0008, -0.0115]
  ];

  const jets = [];
  for (let i = 0; i < formation.length; i++) {
    const [ox, oy, oz] = formation[i];
    const jet = buildSingleStealthJet(isPlayer);
    jet.position.set(ox, oy, oz);
    jet.userData.phase = i * 2.1;
    squadGrp.add(jet);
    jets.push(jet);
  }

  root.userData = { squadGrp, jets, seed: Math.random() * 100 };
  return root;
}

function buildSingleTank(armorMat, firePhase) {
  const tank = new THREE.Group();

  // Left & right armored track pods
  for (const side of [-1, 1]) {
    const track = new THREE.Mesh(GEO.tankTrack, MAT.tankTrack);
    track.position.set(side * 0.0036, 0.0012, 0);
    tank.add(track);
  }

  // Sloped armored hull
  const hull = new THREE.Mesh(GEO.tankHull, armorMat);
  tank.add(hull);

  // Angular MBT turret + commander cupola
  const turretGrp = new THREE.Group();
  turretGrp.position.set(0, 0.0033, -0.0005);
  const turret = new THREE.Mesh(GEO.tankTurret, armorMat);
  turretGrp.add(turret);

  const cupola = new THREE.Mesh(GEO.tankCupola, MAT.tankGun);
  cupola.position.set(-0.0009, 0.0024, -0.0008);
  turretGrp.add(cupola);

  // Long main gun barrel + bore evacuator
  const barrelGrp = new THREE.Group();
  barrelGrp.position.set(0, 0.0011, 0.0034);
  const barrel = new THREE.Mesh(GEO.tankBarrel, MAT.tankGun);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.z = 0.0046;
  barrelGrp.add(barrel);

  const evac = new THREE.Mesh(GEO.tankBoreEvac, MAT.tankGun);
  evac.rotation.x = Math.PI * 0.5;
  evac.position.z = 0.0042;
  barrelGrp.add(evac);

  // Flickering muzzle-flash sprite at gun tip
  const muzzle = new THREE.Sprite(MAT.spriteMuzzleFlash);
  muzzle.name = 'muzzle';
  muzzle.position.set(0, 0, 0.0102);
  muzzle.scale.setScalar(0.012);
  muzzle.visible = false;
  barrelGrp.add(muzzle);

  turretGrp.add(barrelGrp);
  tank.add(turretGrp);

  tank.userData = { barrelGrp, muzzle, firePhase };
  return tank;
}

function buildSoldiersDivision(isPlayer) {
  const root = new THREE.Group();
  const armorMat = isPlayer ? MAT.tankPlayer : MAT.tankEnemy;

  const wedge = [
    [0, 0, 0.0105],
    [-0.0138, 0, -0.0075],
    [0.0138, 0, -0.0075]
  ];

  const tanks = [];
  for (let i = 0; i < wedge.length; i++) {
    const [ox, oy, oz] = wedge[i];
    const tank = buildSingleTank(armorMat, i * 0.33 + Math.random() * 0.12);
    tank.position.set(ox, oy, oz);
    root.add(tank);
    tanks.push(tank);
  }

  root.userData = { tanks };
  return root;
}

function buildDroneSwarm() {
  const root = new THREE.Group();
  const drones = [];
  const count = 10;

  for (let i = 0; i < count; i++) {
    const drone = new THREE.Group();

    const wing = new THREE.Mesh(GEO.droneWing, MAT.droneCarbon);
    drone.add(wing);

    const fin = new THREE.Mesh(GEO.droneFin, MAT.droneCarbon);
    fin.position.set(0, 0.0002, -0.0014);
    drone.add(fin);

    // Glowing amber nav LED core + additive amber halo
    const led = new THREE.Mesh(GEO.droneLed, MAT.droneLed);
    led.position.set(0, 0.0005, 0.0016);
    drone.add(led);

    const ledGlow = new THREE.Sprite(MAT.spriteDroneAmber);
    ledGlow.position.set(0, 0.0005, 0.0016);
    ledGlow.scale.setScalar(0.0068);
    drone.add(ledGlow);

    const phase = (i / count) * Math.PI * 2;
    const radius = 0.011 + (i % 3) * 0.0042;
    const zOff = ((i / (count - 1)) - 0.5) * 0.022;
    const yMul = 1.45 + (i % 4) * 0.22;
    drone.userData = {
      phase,
      radius,
      zOff,
      yMul,
      ledGlow
    };
    drone.position.set(
      Math.cos(phase) * radius,
      Math.sin(phase * yMul + phase) * radius * 0.52,
      Math.sin(phase) * radius + zOff
    );

    root.add(drone);
    drones.push(drone);
  }

  root.userData = { drones };
  return root;
}

function buildCyberEMP() {
  const root = new THREE.Group();

  // Translucent vertical cyan satellite beam cone (+Y normal aligned)
  const beamGrp = new THREE.Group();
  const beamOuter = new THREE.Mesh(GEO.cyberBeamOuter, MAT.cyberBeamOuter);
  beamOuter.position.y = 0.036;
  const beamInner = new THREE.Mesh(GEO.cyberBeamInner, MAT.cyberBeamInner);
  beamInner.position.y = 0.036;
  beamGrp.add(beamOuter, beamInner);
  root.add(beamGrp);

  // Outer holographic targeting ring with 4 cardinal reticle ticks
  const ring1 = new THREE.Group();
  ring1.name = 'ring1';
  const r1Torus = new THREE.Mesh(GEO.cyberRing1, MAT.cyberRing1);
  r1Torus.rotation.x = Math.PI * 0.5;
  ring1.add(r1Torus);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5;
    const tick = new THREE.Mesh(GEO.cyberTick, MAT.cyberRing1);
    tick.position.set(Math.cos(a) * 0.018, 0, Math.sin(a) * 0.018);
    tick.rotation.y = -a;
    ring1.add(tick);
  }
  root.add(ring1);

  // Inner counter-rotating holographic targeting ring
  const ring2 = new THREE.Group();
  ring2.name = 'ring2';
  const r2Torus = new THREE.Mesh(GEO.cyberRing2, MAT.cyberRing2);
  r2Torus.rotation.x = Math.PI * 0.5;
  ring2.add(r2Torus);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const node = new THREE.Mesh(GEO.droneLed, MAT.cyberRing2);
    node.position.set(Math.cos(a) * 0.0115, 0, Math.sin(a) * 0.0115);
    ring2.add(node);
  }
  root.add(ring2);

  // Glowing cyan data core + wireframe cage
  const core = new THREE.Mesh(GEO.cyberCore, MAT.cyberCore);
  const cage = new THREE.Mesh(GEO.cyberCage, MAT.cyberCage);
  root.add(core, cage);

  const glow = new THREE.Sprite(MAT.spriteCyberGlow);
  glow.name = 'glow';
  glow.scale.setScalar(0.038);
  root.add(glow);

  root.userData = { beamGrp, ring1, ring2, core, cage, glow };
  return root;
}

function buildCovertProbe() {
  const root = new THREE.Group();

  // Sleek dark-gold stealth diamond probe
  const probeGrp = new THREE.Group();
  const hull = new THREE.Mesh(GEO.covertHull, MAT.covertHull);
  probeGrp.add(hull);

  const trim = new THREE.Mesh(GEO.covertTrim, MAT.covertGold);
  trim.position.z = 0.001;
  probeGrp.add(trim);
  root.add(probeGrp);

  // Pulsing amber signal ring
  const ring1 = new THREE.Group();
  ring1.name = 'ring1';
  const r1 = new THREE.Mesh(GEO.covertRing1, MAT.covertRing);
  r1.rotation.x = Math.PI * 0.5;
  ring1.add(r1);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + Math.PI * 0.25;
    const dot = new THREE.Mesh(GEO.droneLed, MAT.droneLed);
    dot.scale.setScalar(0.85);
    dot.position.set(Math.cos(a) * 0.0145, 0, Math.sin(a) * 0.0145);
    ring1.add(dot);
  }
  root.add(ring1);

  const ring2 = new THREE.Mesh(GEO.covertRing2, MAT.covertRing);
  ring2.name = 'ring2';
  ring2.rotation.x = Math.PI * 0.5;
  root.add(ring2);

  const glow = new THREE.Sprite(MAT.spriteCovertGlow);
  glow.name = 'glow';
  glow.scale.setScalar(0.024);
  root.add(glow);

  root.userData = { probeGrp, ring1, ring2, glow };
  return root;
}

export function createWeaponMesh(wid, isPlayer = true) {
  switch (wid) {
    case 'rocket':
      return buildICBM();
    case 'hypersonic':
      return buildHypersonic();
    case 'jets':
      return buildJetSquadron(isPlayer);
    case 'soldiers':
      return buildSoldiersDivision(isPlayer);
    case 'drones':
      return buildDroneSwarm();
    case 'cyber':
      return buildCyberEMP();
    case 'covert':
      return buildCovertProbe();
    default:
      return buildICBM();
  }
}

// ============================================================================
// SAM INTERCEPTOR MISSILE
// ============================================================================
export function createInterceptorMesh() {
  const root = new THREE.Group();

  const body = new THREE.Mesh(GEO.samBody, MAT.samWhite);
  body.rotation.x = Math.PI * 0.5;
  root.add(body);

  const nose = new THREE.Mesh(GEO.samNose, MAT.samCyan);
  nose.rotation.x = Math.PI * 0.5;
  nose.position.z = 0.0102;
  root.add(nose);

  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(GEO.samFin, MAT.samCyan);
    const angle = i * Math.PI * 0.5;
    fin.rotation.z = angle;
    fin.position.set(
      -Math.sin(angle) * 0.0014,
      Math.cos(angle) * 0.0014,
      -0.0056
    );
    root.add(fin);
  }

  const flame = new THREE.Mesh(GEO.samFlame, MAT.samFlame);
  flame.name = 'flame';
  flame.position.z = -0.0076;
  root.add(flame);

  const glow = new THREE.Sprite(MAT.spriteSamGlow);
  glow.name = 'glow';
  glow.position.z = -0.0085;
  glow.scale.setScalar(0.018);
  root.add(glow);

  root.userData = { flame, glow };
  return root;
}

// ============================================================================
// ZERO-ALLOCATION PER-FRAME WEAPON ANIMATION
// ============================================================================
export function animateWeaponMesh(mesh, wid, clockTime, progressT = 0) {
  if (!mesh || !mesh.userData) return;
  const ud = mesh.userData;

  if (wid === 'rocket') {
    const s = ud.seed || 0;
    const flick = 0.85 + 0.24 * Math.sin(clockTime * 48 + s) + 0.14 * Math.sin(clockTime * 89 + s * 1.7);
    const rad = 0.92 + 0.12 * Math.sin(clockTime * 61 + s);
    if (ud.flame) {
      ud.flame.scale.set(rad, rad, flick);
    }
    if (ud.innerFlame) {
      const coreF = 0.88 + 0.22 * Math.sin(clockTime * 73 + s * 2.1);
      ud.innerFlame.scale.set(1, 1, coreF);
    }
    if (ud.glow) {
      ud.glow.scale.setScalar(0.026 + flick * 0.009);
    }
    if (ud.bodyGrp) {
      ud.bodyGrp.rotation.z = clockTime * 2.1;
    }
    return;
  }

  if (wid === 'hypersonic') {
    const s = ud.seed || 0;
    const flick = 0.90 + 0.28 * Math.sin(clockTime * 64 + s) + 0.16 * Math.sin(clockTime * 112 + s);
    if (ud.flame) {
      ud.flame.scale.set(0.95 + 0.12 * Math.sin(clockTime * 71 + s), 0.95 + 0.12 * Math.cos(clockTime * 67 + s), flick);
    }
    if (ud.plasma) {
      const heat = 0.92 + 0.16 * Math.sin(clockTime * 52 + s) + 0.12 * Math.sin(progressT * Math.PI);
      const radial = 0.94 + 0.09 * Math.cos(clockTime * 78 + s);
      ud.plasma.scale.set(radial, radial, heat);
    }
    if (ud.glow) {
      ud.glow.scale.setScalar(0.032 + flick * 0.011);
    }
    if (ud.noseGlow) {
      ud.noseGlow.scale.setScalar(0.017 + 0.006 * Math.sin(clockTime * 58 + s));
    }
    return;
  }

  if (wid === 'jets') {
    if (ud.squadGrp) {
      ud.squadGrp.rotation.z = Math.sin(progressT * Math.PI * 2) * 0.34;
    }
    const jets = ud.jets;
    if (jets) {
      for (let i = 0; i < jets.length; i++) {
        const j = jets[i];
        const ph = j.userData.phase;
        j.rotation.z = Math.sin(clockTime * 3.8 + ph) * 0.08;
        const pulse = 0.85 + 0.30 * Math.sin(clockTime * 54 + ph) + 0.12 * Math.sin(clockTime * 91 + ph);
        j.userData.afterburner.scale.set(1, 1, pulse);
        j.userData.glow.scale.setScalar(0.012 + pulse * 0.0045);
      }
    }
    return;
  }

  if (wid === 'soldiers') {
    const tanks = ud.tanks;
    if (tanks) {
      for (let i = 0; i < tanks.length; i++) {
        const t = tanks[i];
        const fp = t.userData.firePhase;
        // Subtle hull suspension rumble
        t.position.y = Math.abs(Math.sin(clockTime * 19 + fp * 12)) * 0.00045;
        // Staggered cannon fire bursts with barrel recoil
        const cycle = (clockTime * 1.9 + fp) % 1;
        const muzzle = t.userData.muzzle;
        const barrel = t.userData.barrelGrp;
        if (cycle < 0.13) {
          const intensity = 1 - cycle / 0.13;
          muzzle.visible = true;
          muzzle.scale.setScalar(0.0075 + intensity * 0.0085 + 0.002 * Math.sin(clockTime * 120));
          barrel.position.z = 0.0034 - intensity * 0.0014;
        } else {
          muzzle.visible = false;
          const recover = Math.min(1, (cycle - 0.13) / 0.25);
          barrel.position.z = 0.0034 - (1 - recover) * 0.0005;
        }
      }
    }
    return;
  }

  if (wid === 'drones') {
    const drones = ud.drones;
    if (drones) {
      const tighten = 1.0 - Math.min(1, Math.max(0, progressT)) * 0.42;
      for (let i = 0; i < drones.length; i++) {
        const d = drones[i];
        const du = d.userData;
        const a = clockTime * 8.2 + du.phase;
        const r = du.radius * tighten;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        d.position.set(
          ca * r,
          Math.sin(a * du.yMul + du.phase) * r * 0.52,
          sa * r + du.zOff * tighten
        );
        d.rotation.z = -ca * 0.55;
        d.rotation.y = sa * 0.24;
        du.ledGlow.scale.setScalar(0.0055 + 0.0028 * Math.sin(clockTime * 18 + du.phase * 3));
      }
    }
    return;
  }

  if (wid === 'cyber') {
    if (ud.ring1) {
      ud.ring1.rotation.y = clockTime * 2.5;
      const s1 = 0.96 + 0.08 * Math.sin(clockTime * 5.2);
      ud.ring1.scale.setScalar(s1);
    }
    if (ud.ring2) {
      ud.ring2.rotation.y = -clockTime * 4.1;
      ud.ring2.rotation.x = 0.42 + Math.sin(clockTime * 2.1) * 0.35;
    }
    if (ud.core) {
      ud.core.rotation.y = clockTime * 3.4;
      ud.core.rotation.x = clockTime * 2.2;
      ud.core.scale.setScalar(0.92 + 0.14 * Math.sin(clockTime * 9.0));
    }
    if (ud.cage) {
      ud.cage.rotation.y = -clockTime * 2.1;
      ud.cage.rotation.z = clockTime * 1.6;
    }
    if (ud.beamGrp) {
      const bs = 0.9 + 0.16 * Math.sin(clockTime * 14);
      ud.beamGrp.scale.set(bs, 1, bs);
    }
    if (ud.glow) {
      ud.glow.scale.setScalar(0.034 + 0.009 * Math.sin(clockTime * 10));
    }
    return;
  }

  if (wid === 'covert') {
    if (ud.probeGrp) {
      ud.probeGrp.rotation.z = clockTime * 1.45;
    }
    if (ud.ring1) {
      ud.ring1.rotation.y = clockTime * 2.6;
      const p = 0.86 + 0.26 * Math.sin(clockTime * 5.4);
      ud.ring1.scale.setScalar(p);
    }
    if (ud.ring2) {
      ud.ring2.rotation.z = -clockTime * 3.4;
      ud.ring2.rotation.x = Math.PI * 0.5 + Math.sin(clockTime * 3.0) * 0.38;
    }
    if (ud.glow) {
      ud.glow.scale.setScalar(0.020 + 0.007 * Math.sin(clockTime * 6.5));
    }
  }
}

// ============================================================================
// POOLED GPU-FRIENDLY EXPLOSION MANAGER (ZERO PointLights, ZERO Shader Recompiles)
// ============================================================================
const MAX_SPARKS = 18;
const _yAxis = new THREE.Vector3(0, 1, 0);
const _upTmp = new THREE.Vector3();

const STYLE_CONFIG = {
  small: {
    dur: 0.68,
    shock1Max: 2.5,
    shock2Max: 1.8,
    fireMax: 0.88,
    flashMax: 0.095,
    sparkCount: 10,
    sparkSpeed: 0.085,
    sparkUp: 0.065,
    gravity: 0.15,
    defaultColor: 0xf97316
  },
  medium: {
    dur: 0.95,
    shock1Max: 3.9,
    shock2Max: 2.7,
    fireMax: 1.38,
    flashMax: 0.145,
    sparkCount: 14,
    sparkSpeed: 0.115,
    sparkUp: 0.095,
    gravity: 0.16,
    defaultColor: 0xf97316
  },
  big: {
    dur: 1.32,
    shock1Max: 6.4,
    shock2Max: 4.5,
    fireMax: 2.15,
    flashMax: 0.235,
    sparkCount: 18,
    sparkSpeed: 0.165,
    sparkUp: 0.145,
    gravity: 0.17,
    defaultColor: 0xf97316
  },
  emp: {
    dur: 1.18,
    shock1Max: 5.8,
    shock2Max: 4.2,
    fireMax: 1.35,
    flashMax: 0.175,
    sparkCount: 12,
    sparkSpeed: 0.125,
    sparkUp: 0.085,
    gravity: 0.09,
    defaultColor: 0x38bdf8
  },
  capture: {
    dur: 1.55,
    shock1Max: 5.2,
    shock2Max: 3.5,
    fireMax: 1.15,
    flashMax: 0.165,
    sparkCount: 14,
    sparkSpeed: 0.075,
    sparkUp: 0.155,
    gravity: 0.07,
    defaultColor: 0x10b981
  }
};

export class ExplosionManager {
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.active = [];
    this.pool = [];
  }

  _acquireSlot() {
    if (this.pool.length > 0) {
      return this.pool.pop();
    }

    const grp = new THREE.Group();

    // Primary & secondary ground-parallel shockwave rings
    const shock1Mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const shock1 = new THREE.Mesh(GEO.expShockOuter, shock1Mat);
    grp.add(shock1);

    const shock2Mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const shock2 = new THREE.Mesh(GEO.expShockInner, shock2Mat);
    grp.add(shock2);

    // 3rd elevated ring (used for stacked EMP rings & big blast double-wave)
    const shock3Mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const shock3 = new THREE.Mesh(GEO.expEmpRing, shock3Mat);
    grp.add(shock3);

    // Expanding emissive fireball outer + hot inner core
    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.92,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const fireball = new THREE.Mesh(GEO.expFireball, fireMat);
    grp.add(fireball);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb, transparent: true, opacity: 0.96,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const core = new THREE.Mesh(GEO.expCore, coreMat);
    grp.add(core);

    // Bright additive flash billboard sprite (replaces PointLight cleanly!)
    const flashMat = new THREE.SpriteMaterial({
      map: FLASH_TEX, color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const flash = new THREE.Sprite(flashMat);
    flash.position.y = 0.012;
    grp.add(flash);

    // Capture beacon vertical light pillar (outer + bright inner beam)
    const beaconOuterMat = new THREE.MeshBasicMaterial({
      color: 0x10b981, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const beaconOuter = new THREE.Mesh(GEO.expBeaconOuter, beaconOuterMat);
    grp.add(beaconOuter);

    const beaconInnerMat = new THREE.MeshBasicMaterial({
      color: 0xd1fae5, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const beaconInner = new THREE.Mesh(GEO.expBeaconInner, beaconInnerMat);
    grp.add(beaconInner);

    // Pooled ballistic spark debris meshes (shared material per explosion slot)
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const sparks = [];
    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = new THREE.Mesh(GEO.expSpark, sparkMat);
      sp.userData.vx = 0;
      sp.userData.vy = 0;
      sp.userData.vz = 0;
      sp.userData.spin = 4 + Math.random() * 8;
      grp.add(sp);
      sparks.push(sp);
    }

    return {
      grp,
      shock1, shock1Mat,
      shock2, shock2Mat,
      shock3, shock3Mat,
      fireball, fireMat,
      core, coreMat,
      flash, flashMat,
      beaconOuter, beaconOuterMat,
      beaconInner, beaconInnerMat,
      sparks, sparkMat,
      age: 0,
      dur: 1,
      style: 'medium',
      cfg: STYLE_CONFIG.medium,
      activeSparks: 10
    };
  }

  spawn(posVec3, colorHex, style = 'medium') {
    let resolvedStyle = style;
    if (resolvedStyle === true) resolvedStyle = 'big';
    else if (resolvedStyle === false || !STYLE_CONFIG[resolvedStyle]) resolvedStyle = 'medium';

    const cfg = STYLE_CONFIG[resolvedStyle];
    const baseColor = colorHex != null ? colorHex : cfg.defaultColor;

    const slot = this._acquireSlot();
    slot.age = 0;
    slot.dur = cfg.dur;
    slot.style = resolvedStyle;
    slot.cfg = cfg;
    slot.activeSparks = cfg.sparkCount;

    // Position and align +Y to radial surface normal (zero Vector3 allocation)
    slot.grp.position.copy(posVec3);
    _upTmp.copy(posVec3).normalize();
    slot.grp.quaternion.setFromUnitVectors(_yAxis, _upTmp);
    slot.grp.visible = true;

    // Configure colors & initial visibility
    slot.shock1Mat.color.setHex(baseColor);
    slot.shock1Mat.opacity = 1;
    slot.shock1.position.y = 0.002;
    slot.shock1.scale.setScalar(0.35);
    slot.shock1.visible = true;

    slot.shock2Mat.color.setHex(resolvedStyle === 'emp' ? 0x7dd3fc : resolvedStyle === 'capture' ? 0x6ee7b7 : baseColor);
    slot.shock2Mat.opacity = 0;
    slot.shock2.position.y = 0.003;
    slot.shock2.scale.setScalar(0.25);
    slot.shock2.visible = true;

    const useRing3 = resolvedStyle === 'emp' || resolvedStyle === 'big';
    slot.shock3.visible = useRing3;
    slot.shock3Mat.color.setHex(resolvedStyle === 'emp' ? 0xe0f2fe : baseColor);
    slot.shock3Mat.opacity = 0;
    slot.shock3.position.y = 0.004;
    slot.shock3.scale.setScalar(0.2);

    slot.fireMat.color.setHex(baseColor);
    slot.fireMat.opacity = 0.92;
    slot.fireball.scale.setScalar(0.2);
    slot.fireball.position.y = 0.006;
    slot.fireball.visible = resolvedStyle !== 'capture';

    slot.coreMat.color.setHex(resolvedStyle === 'emp' ? 0xe0f2fe : resolvedStyle === 'capture' ? 0xd1fae5 : 0xfffbeb);
    slot.coreMat.opacity = 0.96;
    slot.core.scale.setScalar(0.25);
    slot.core.position.y = 0.006;
    slot.core.visible = true;

    slot.flashMat.color.setHex(baseColor);
    slot.flashMat.opacity = 1;
    slot.flash.scale.setScalar(cfg.flashMax * 0.45);
    slot.flash.visible = true;

    const isCapture = resolvedStyle === 'capture';
    slot.beaconOuter.visible = isCapture;
    slot.beaconInner.visible = isCapture;
    if (isCapture) {
      slot.beaconOuterMat.color.setHex(baseColor);
      slot.beaconOuterMat.opacity = 0.72;
      slot.beaconInnerMat.color.setHex(0xd1fae5);
      slot.beaconInnerMat.opacity = 0.92;
      slot.beaconOuter.scale.set(0.6, 0.05, 0.6);
      slot.beaconInner.scale.set(0.6, 0.05, 0.6);
    }

    // Initialize flying ballistic sparks
    slot.sparkMat.color.setHex(resolvedStyle === 'emp' ? 0x7dd3fc : resolvedStyle === 'capture' ? 0x6ee7b7 : baseColor);
    slot.sparkMat.opacity = 1;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const sp = slot.sparks[i];
      if (i < cfg.sparkCount) {
        sp.visible = true;
        sp.position.set(0, 0.004, 0);
        const angle = (i / cfg.sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
        const speed = cfg.sparkSpeed * (0.45 + Math.random() * 0.78);
        sp.userData.vx = Math.cos(angle) * speed;
        sp.userData.vy = cfg.sparkUp * (0.55 + Math.random() * 0.85);
        sp.userData.vz = Math.sin(angle) * speed;
        const sc = resolvedStyle === 'big' ? 1.15 : resolvedStyle === 'small' ? 0.72 : 0.92;
        sp.scale.setScalar(sc * (0.65 + Math.random() * 0.6));
      } else {
        sp.visible = false;
      }
    }

    this.parentGroup.add(slot.grp);
    this.active.push(slot);
  }

  update(dt) {
    if (this.active.length === 0) return;
    const safeDt = Math.min(Math.max(dt, 0), 0.1);

    for (let i = this.active.length - 1; i >= 0; i--) {
      const slot = this.active[i];
      slot.age += safeDt;
      const t = slot.age / slot.dur;

      if (t >= 1) {
        slot.grp.visible = false;
        this.parentGroup.remove(slot.grp);
        this.active.splice(i, 1);
        this.pool.push(slot);
        continue;
      }

      const cfg = slot.cfg;
      const easeOut = 1 - (1 - t) * (1 - t);
      const easeOutCube = 1 - (1 - t) * (1 - t) * (1 - t);

      // 1. Primary ground-parallel shockwave ring
      slot.shock1.scale.setScalar(0.45 + easeOut * cfg.shock1Max);
      slot.shock1Mat.opacity = Math.max(0, (1 - t) * (1 - t * 0.35));

      // 2. Staggered secondary inner shockwave ring
      const t2 = Math.max(0, (t - 0.10) / 0.90);
      if (t2 > 0) {
        const e2 = 1 - (1 - t2) * (1 - t2);
        slot.shock2.scale.setScalar(0.32 + e2 * cfg.shock2Max);
        slot.shock2Mat.opacity = Math.max(0, (1 - t2) * 0.88);
        if (slot.style === 'emp') {
          slot.shock2.position.y = 0.003 + e2 * 0.018;
        }
      } else {
        slot.shock2Mat.opacity = 0;
      }

      // 3. Stacked 3rd ring (EMP wave tier 3 / Big blast upper shock)
      if (slot.shock3.visible) {
        const t3 = Math.max(0, (t - 0.22) / 0.78);
        if (t3 > 0) {
          const e3 = 1 - (1 - t3) * (1 - t3);
          slot.shock3.scale.setScalar(0.28 + e3 * cfg.shock1Max * 0.85);
          slot.shock3Mat.opacity = Math.max(0, (1 - t3) * 0.82);
          slot.shock3.position.y = slot.style === 'emp'
            ? 0.005 + e3 * 0.036
            : 0.006 + e3 * 0.014;
        } else {
          slot.shock3Mat.opacity = 0;
        }
      }

      // 4. Fireball core & hot inner flash sphere
      if (slot.fireball.visible) {
        const fireArc = Math.sin(Math.min(1, t * 1.45) * Math.PI);
        slot.fireball.scale.setScalar(Math.max(0.01, cfg.fireMax * fireArc));
        slot.fireball.rotation.y += safeDt * 1.8;
        slot.fireMat.opacity = Math.max(0, 1 - t * 1.28);
      }

      const coreFade = Math.max(0, 1 - t * 2.1);
      slot.core.scale.setScalar(Math.max(0.01, cfg.fireMax * 0.65 * (0.4 + easeOutCube * 0.9)));
      slot.coreMat.opacity = coreFade;

      // 5. Additive flash billboard sprite (peaks swiftly then fades smoothly)
      const flashPeak = t < 0.12 ? (t / 0.12) : Math.max(0, 1 - (t - 0.12) / 0.75);
      slot.flash.scale.setScalar(cfg.flashMax * (0.45 + easeOutCube * 0.75));
      slot.flashMat.opacity = flashPeak * flashPeak * 0.98;

      // 6. Capture triumphant emerald beacon pillar
      if (slot.style === 'capture') {
        const rise = Math.min(1, t * 3.4);
        const riseEase = 1 - (1 - rise) * (1 - rise);
        const fade = t < 0.25 ? 1 : Math.max(0, 1 - (t - 0.25) / 0.75);
        const width = 0.65 + easeOut * 1.55;
        slot.beaconOuter.scale.set(width, 0.08 + riseEase * 1.25, width);
        slot.beaconOuterMat.opacity = fade * 0.62;
        slot.beaconInner.scale.set(0.55 + easeOut * 0.7, 0.10 + riseEase * 1.38, 0.55 + easeOut * 0.7);
        slot.beaconInnerMat.opacity = fade * 0.92;
      }

      // 7. Ballistic spark debris with gravity arc
      slot.sparkMat.opacity = Math.max(0, 1 - t * 1.05);
      const grav = cfg.gravity;
      for (let j = 0; j < slot.activeSparks; j++) {
        const sp = slot.sparks[j];
        sp.position.x += sp.userData.vx * safeDt;
        sp.position.y += sp.userData.vy * safeDt;
        sp.position.z += sp.userData.vz * safeDt;
        sp.userData.vy -= grav * safeDt;
        // Prevent sparks from sinking beneath the planetary crust
        if (sp.position.y < 0.0008) {
          sp.position.y = 0.0008;
          sp.userData.vy *= -0.25;
          sp.userData.vx *= 0.65;
          sp.userData.vz *= 0.65;
        }
        sp.rotation.x += sp.userData.spin * safeDt;
        sp.rotation.y += sp.userData.spin * 0.7 * safeDt;
      }
    }
  }

  dispose() {
    const all = [...this.active, ...this.pool];
    for (const slot of all) {
      this.parentGroup.remove(slot.grp);
      slot.shock1Mat.dispose();
      slot.shock2Mat.dispose();
      slot.shock3Mat.dispose();
      slot.fireMat.dispose();
      slot.coreMat.dispose();
      slot.flashMat.dispose();
      slot.beaconOuterMat.dispose();
      slot.beaconInnerMat.dispose();
      slot.sparkMat.dispose();
    }
    this.active.length = 0;
    this.pool.length = 0;
  }
}
