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

// ============================================================================
// SHARED MODULE-SCOPE MATERIALS (ZERO PointLights, Low Draw Overhead)
// ============================================================================
const MAT = {
  concrete: new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.15,
    roughness: 0.85,
    flatShading: true
  }),
  darkSteel: new THREE.MeshStandardMaterial({
    color: 0x263244,
    metalness: 0.75,
    roughness: 0.35
  }),
  steel: new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.72,
    roughness: 0.28
  }),
  // SAM Air Defense
  samCyan: new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.65,
    metalness: 0.55,
    roughness: 0.25,
    flatShading: true
  }),
  samJammed: new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.8,
    metalness: 0.4,
    roughness: 0.35,
    flatShading: true
  }),
  samGlow: new THREE.MeshBasicMaterial({
    color: 0x7dd3fc
  }),
  samMissileTip: new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.45,
    roughness: 0.35
  }),
  samPulse: new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false
  }),
  // Military Base
  baseArmor: new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0x9a3412,
    emissiveIntensity: 0.42,
    metalness: 0.48,
    roughness: 0.38,
    flatShading: true
  }),
  baseAccent: new THREE.MeshBasicMaterial({
    color: 0xfdba74
  }),
  tarmac: new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.1,
    roughness: 0.92
  }),
  helipadRing: new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false
  }),
  // Industry & Missile Silo
  indBlock: new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0x78350f,
    emissiveIntensity: 0.35,
    metalness: 0.45,
    roughness: 0.42
  }),
  siloCollar: new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.82,
    roughness: 0.25
  }),
  siloCore: new THREE.MeshBasicMaterial({
    color: 0xfbbf24
  }),
  siloCoreHot: new THREE.MeshBasicMaterial({
    color: 0xfef08a
  }),
  // Command Capital Citadel (HQ)
  hqPlinth: new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.35,
    roughness: 0.55,
    flatShading: true
  }),
  hqTower: new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.28,
    metalness: 0.42,
    roughness: 0.28,
    flatShading: true
  }),
  hqSpire: new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.75,
    metalness: 0.5,
    roughness: 0.2,
    flatShading: true
  }),
  hqCrown: new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.72
  }),
  breachRing: new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.96
  }),
  // Common Target Lock & Scorched Ruin
  lockRing: new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
    depthWrite: false
  }),
  scorchCrater: new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.96,
    metalness: 0.05
  }),
  rubble: new THREE.MeshStandardMaterial({
    color: 0x374151,
    roughness: 0.92,
    metalness: 0.12,
    flatShading: true
  }),
  ember: new THREE.MeshBasicMaterial({
    color: 0xea580c
  })
};

// ============================================================================
// SHARED MODULE-SCOPE BUFFER GEOMETRIES
// ============================================================================
const GEO = {
  // SAM Battery
  samPad: new THREE.CylinderGeometry(0.0118, 0.0132, 0.0022, 8),
  samCollar: new THREE.CylinderGeometry(0.0076, 0.0086, 0.0024, 8),
  samRadome: new THREE.SphereGeometry(0.0072, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
  samMast: new THREE.CylinderGeometry(0.0010, 0.0014, 0.0052, 6),
  samBoom: new THREE.BoxGeometry(0.0086, 0.0011, 0.0012),
  samDish: new THREE.ConeGeometry(0.0040, 0.0028, 8, 1, true),
  samBar: new THREE.BoxGeometry(0.0022, 0.0012, 0.0012),
  samPodMount: new THREE.BoxGeometry(0.0036, 0.0026, 0.0038),
  samTube: new THREE.CylinderGeometry(0.0013, 0.0014, 0.0092, 6),
  samTip: new THREE.ConeGeometry(0.0013, 0.0024, 6),
  samPulse: new THREE.RingGeometry(0.0112, 0.0144, 24),

  // Military Base
  baseFoundation: new THREE.CylinderGeometry(0.0124, 0.0136, 0.0018, 6),
  baseBastion: new THREE.CylinderGeometry(0.0082, 0.0114, 0.0068, 6),
  baseParapet: new THREE.CylinderGeometry(0.0070, 0.0084, 0.0018, 6),
  watchColumn: new THREE.CylinderGeometry(0.0017, 0.0022, 0.0088, 6),
  watchCupola: new THREE.CylinderGeometry(0.0026, 0.0020, 0.0024, 6),
  watchBand: new THREE.CylinderGeometry(0.0027, 0.0027, 0.0008, 6),
  turretHead: new THREE.BoxGeometry(0.0052, 0.0030, 0.0064),
  turretBarrel: new THREE.CylinderGeometry(0.00075, 0.00085, 0.0078, 6),
  turretSensor: new THREE.BoxGeometry(0.0024, 0.0010, 0.0010),
  helipadPad: new THREE.CylinderGeometry(0.0062, 0.0068, 0.0014, 8),
  helipadRing: new THREE.RingGeometry(0.0040, 0.0052, 18),
  helipadBar: new THREE.BoxGeometry(0.0034, 0.0004, 0.0008),

  // Industry & Missile Silo
  indBase: new THREE.BoxGeometry(0.0215, 0.0018, 0.0165),
  indBlock: new THREE.BoxGeometry(0.0092, 0.0072, 0.0096),
  indRoof: new THREE.BoxGeometry(0.0076, 0.0022, 0.0078),
  indStrip: new THREE.BoxGeometry(0.0095, 0.0010, 0.0014),
  stack: new THREE.CylinderGeometry(0.0014, 0.0022, 0.0145, 7),
  stackCap: new THREE.CylinderGeometry(0.0018, 0.0016, 0.0012, 7),
  siloOuter: new THREE.CylinderGeometry(0.0066, 0.0078, 0.0044, 12),
  siloLip: new THREE.TorusGeometry(0.0062, 0.0014, 6, 16),
  siloRib: new THREE.BoxGeometry(0.0012, 0.0018, 0.0032),
  siloCoreDisc: new THREE.CylinderGeometry(0.0044, 0.0044, 0.0018, 12),
  siloWarhead: new THREE.ConeGeometry(0.0024, 0.0048, 8),

  // Command Capital Citadel (HQ)
  hqPlinth: new THREE.CylinderGeometry(0.0112, 0.0136, 0.0046, 8),
  hqTrim: new THREE.TorusGeometry(0.0108, 0.0008, 5, 16),
  hqMid: new THREE.CylinderGeometry(0.0072, 0.0096, 0.0102, 6),
  hqBand: new THREE.CylinderGeometry(0.0080, 0.0084, 0.0014, 6),
  hqUpper: new THREE.CylinderGeometry(0.0044, 0.0064, 0.0084, 6),
  hqSpire: new THREE.ConeGeometry(0.0038, 0.0155, 6),
  hqFinial: new THREE.OctahedronGeometry(0.0020, 0),
  crownTorus: new THREE.TorusGeometry(0.0096, 0.0012, 6, 20),
  crownNode: new THREE.OctahedronGeometry(0.0019, 0),

  // Common Lock Reticle & Ruin
  lockRing: new THREE.RingGeometry(0.0155, 0.0185, 24),
  lockTick: new THREE.BoxGeometry(0.0048, 0.0006, 0.0014),
  ruinCrater: new THREE.CylinderGeometry(0.0112, 0.0124, 0.0012, 8),
  ruinSlabA: new THREE.BoxGeometry(0.0062, 0.0028, 0.0042),
  ruinSlabB: new THREE.BoxGeometry(0.0048, 0.0036, 0.0032),
  ruinEmber: new THREE.OctahedronGeometry(0.0026, 0)
};

// ============================================================================
// STRUCTURE NODE BUILDERS
// ============================================================================

function buildLockReticle() {
  const grp = new THREE.Group();
  grp.name = 'lockRing';
  grp.position.y = 0.0028;
  grp.visible = false;

  const ring = new THREE.Mesh(GEO.lockRing, MAT.lockRing);
  ring.rotation.x = -Math.PI * 0.5;
  grp.add(ring);

  // 4 inward military HUD reticle tick marks
  const tickDist = 0.015;
  const dirs = [
    [tickDist, 0, 0],
    [-tickDist, 0, 0],
    [0, tickDist, Math.PI * 0.5],
    [0, -tickDist, Math.PI * 0.5]
  ];
  for (const [x, z, rotY] of dirs) {
    const t = new THREE.Mesh(GEO.lockTick, MAT.lockRing);
    t.position.set(x, 0.0002, z);
    t.rotation.y = rotY;
    grp.add(t);
  }
  return grp;
}

function buildScorchedRuin() {
  const grp = new THREE.Group();
  grp.name = 'ruin';
  grp.visible = false;

  const crater = new THREE.Mesh(GEO.ruinCrater, MAT.scorchCrater);
  crater.position.y = 0.0006;
  grp.add(crater);

  const slab1 = new THREE.Mesh(GEO.ruinSlabA, MAT.rubble);
  slab1.position.set(-0.0036, 0.0022, 0.0022);
  slab1.rotation.set(0.28, 0.55, -0.32);
  grp.add(slab1);

  const slab2 = new THREE.Mesh(GEO.ruinSlabB, MAT.rubble);
  slab2.position.set(0.0038, 0.0024, -0.0024);
  slab2.rotation.set(-0.35, -0.65, 0.25);
  grp.add(slab2);

  const slab3 = new THREE.Mesh(GEO.ruinSlabB, MAT.darkSteel);
  slab3.position.set(0.0008, 0.0018, 0.0040);
  slab3.rotation.set(0.45, 1.1, 0.18);
  grp.add(slab3);

  const ember = new THREE.Mesh(GEO.ruinEmber, MAT.ember);
  ember.position.set(0, 0.0018, 0);
  ember.scale.set(1.2, 0.6, 1.2);
  grp.add(ember);

  return grp;
}

function buildSamNode(node) {
  const intact = new THREE.Group();
  intact.name = 'intact';

  // Concrete octagonal pad + armored collar
  const pad = new THREE.Mesh(GEO.samPad, MAT.concrete);
  pad.position.y = 0.0011;
  intact.add(pad);

  const collar = new THREE.Mesh(GEO.samCollar, MAT.darkSteel);
  collar.position.set(-0.0018, 0.0032, 0);
  intact.add(collar);

  // Metallic geodesic radome
  const radome = new THREE.Mesh(GEO.samRadome, MAT.samCyan);
  radome.position.set(-0.0018, 0.0038, 0);
  radome.name = 'body';
  intact.add(radome);

  // Rotating dual-dish radar array
  const spinner = new THREE.Group();
  spinner.name = 'spinner';
  spinner.position.set(-0.0018, 0.0110, 0);

  const mast = new THREE.Mesh(GEO.samMast, MAT.darkSteel);
  mast.position.y = 0.0018;
  spinner.add(mast);

  const boom = new THREE.Mesh(GEO.samBoom, MAT.steel);
  boom.position.y = 0.0044;
  spinner.add(boom);

  const dishL = new THREE.Mesh(GEO.samDish, MAT.steel);
  dishL.position.set(-0.0045, 0.0048, 0);
  dishL.rotation.z = -Math.PI * 0.42;
  spinner.add(dishL);

  const dishR = new THREE.Mesh(GEO.samDish, MAT.steel);
  dishR.position.set(0.0045, 0.0048, 0);
  dishR.rotation.z = Math.PI * 0.42;
  spinner.add(dishR);

  const radarGlow = new THREE.Mesh(GEO.samBar, MAT.samGlow);
  radarGlow.position.y = 0.0056;
  spinner.add(radarGlow);

  intact.add(spinner);

  // Angled twin missile launch pod on right flank of octagonal pad
  const podMount = new THREE.Mesh(GEO.samPodMount, MAT.darkSteel);
  podMount.position.set(0.0066, 0.0034, 0.0015);
  intact.add(podMount);

  const podRack = new THREE.Group();
  podRack.position.set(0.0068, 0.0056, 0.0015);
  podRack.rotation.z = -0.66;

  for (const dz of [-0.0017, 0.0017]) {
    const tube = new THREE.Mesh(GEO.samTube, MAT.steel);
    tube.position.set(0, 0.0032, dz);
    podRack.add(tube);

    const tip = new THREE.Mesh(GEO.samTip, MAT.samMissileTip);
    tip.position.set(0, 0.0086, dz);
    podRack.add(tip);
  }
  intact.add(podRack);

  // Animated cyan shield ring
  const pulse = new THREE.Mesh(GEO.samPulse, MAT.samPulse);
  pulse.name = 'pulse';
  pulse.rotation.x = -Math.PI * 0.5;
  pulse.position.y = 0.0024;
  intact.add(pulse);

  node.add(intact);
  node.userData.intact = intact;
  node.userData.body = radome;
  node.userData.spinner = spinner;
  node.userData.pulse = pulse;
}

function buildBaseNode(node) {
  const intact = new THREE.Group();
  intact.name = 'intact';

  // Concrete foundation + fortified armored hexagonal command bastion
  const found = new THREE.Mesh(GEO.baseFoundation, MAT.concrete);
  found.position.y = 0.0009;
  intact.add(found);

  const bastion = new THREE.Mesh(GEO.baseBastion, MAT.baseArmor);
  bastion.position.y = 0.0052;
  bastion.name = 'body';
  intact.add(bastion);

  const parapet = new THREE.Mesh(GEO.baseParapet, MAT.darkSteel);
  parapet.position.y = 0.0094;
  intact.add(parapet);

  // 2 raised corner watchtowers
  const towerCoords = [
    [0.0078, 0.0046],
    [-0.0078, -0.0046]
  ];
  for (const [tx, tz] of towerCoords) {
    const col = new THREE.Mesh(GEO.watchColumn, MAT.concrete);
    col.position.set(tx, 0.0054, tz);
    intact.add(col);

    const cup = new THREE.Mesh(GEO.watchCupola, MAT.darkSteel);
    cup.position.set(tx, 0.0106, tz);
    intact.add(cup);

    const band = new THREE.Mesh(GEO.watchBand, MAT.baseAccent);
    band.position.set(tx, 0.0109, tz);
    intact.add(band);
  }

  // Rotating dual-barrel turret atop bastion
  const turret = new THREE.Group();
  turret.name = 'turret';
  turret.position.y = 0.0114;

  const head = new THREE.Mesh(GEO.turretHead, MAT.steel);
  turret.add(head);

  const sensor = new THREE.Mesh(GEO.turretSensor, MAT.baseAccent);
  sensor.position.set(0, 0.0018, 0.0022);
  turret.add(sensor);

  for (const dx of [-0.0013, 0.0013]) {
    const barrel = new THREE.Mesh(GEO.turretBarrel, MAT.darkSteel);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(dx, 0.0003, 0.0062);
    turret.add(barrel);
  }
  intact.add(turret);

  // Subtle glowing tactical helipad ring beside bastion
  const heliPad = new THREE.Mesh(GEO.helipadPad, MAT.tarmac);
  heliPad.position.set(-0.0086, 0.0008, 0.0074);
  intact.add(heliPad);

  const helipadRing = new THREE.Mesh(GEO.helipadRing, MAT.helipadRing);
  helipadRing.name = 'helipad';
  helipadRing.rotation.x = -Math.PI * 0.5;
  helipadRing.position.set(-0.0086, 0.0018, 0.0074);
  intact.add(helipadRing);

  const hBar = new THREE.Mesh(GEO.helipadBar, MAT.baseAccent);
  hBar.position.set(-0.0086, 0.0017, 0.0074);
  intact.add(hBar);

  node.add(intact);
  node.userData.intact = intact;
  node.userData.body = bastion;
  node.userData.turret = turret;
  node.userData.helipad = helipadRing;
}

function buildIndNode(node) {
  const intact = new THREE.Group();
  intact.name = 'intact';

  // Concrete industrial foundation slab
  const slab = new THREE.Mesh(GEO.indBase, MAT.concrete);
  slab.position.y = 0.0009;
  intact.add(slab);

  // Industrial power block
  const block = new THREE.Mesh(GEO.indBlock, MAT.indBlock);
  block.position.set(-0.0050, 0.0052, 0.0016);
  block.name = 'body';
  intact.add(block);

  const roof = new THREE.Mesh(GEO.indRoof, MAT.darkSteel);
  roof.position.set(-0.0050, 0.0098, 0.0016);
  intact.add(roof);

  const strip = new THREE.Mesh(GEO.indStrip, MAT.siloCore);
  strip.position.set(-0.0050, 0.0062, 0.0060);
  intact.add(strip);

  // Twin vertical exhaust/cooling stacks
  const stackPositions = [
    [-0.0078, -0.0044],
    [-0.0040, -0.0056]
  ];
  for (const [sx, sz] of stackPositions) {
    const stack = new THREE.Mesh(GEO.stack, MAT.steel);
    stack.position.set(sx, 0.0088, sz);
    intact.add(stack);

    const cap = new THREE.Mesh(GEO.stackCap, MAT.darkSteel);
    cap.position.set(sx, 0.0162, sz);
    intact.add(cap);
  }

  // Circular heavy steel missile silo blast collar
  const siloX = 0.0048;
  const siloZ = 0.0012;

  const siloOuter = new THREE.Mesh(GEO.siloOuter, MAT.darkSteel);
  siloOuter.position.set(siloX, 0.0038, siloZ);
  intact.add(siloOuter);

  const siloLip = new THREE.Mesh(GEO.siloLip, MAT.siloCollar);
  siloLip.rotation.x = Math.PI * 0.5;
  siloLip.position.set(siloX, 0.0060, siloZ);
  intact.add(siloLip);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) * 0.5;
    const rib = new THREE.Mesh(GEO.siloRib, MAT.steel);
    rib.position.set(siloX + Math.sin(a) * 0.0062, 0.0062, siloZ + Math.cos(a) * 0.0062);
    rib.rotation.y = a;
    intact.add(rib);
  }

  // Glowing subterranean amber launch core
  const core = new THREE.Group();
  core.name = 'core';
  core.position.set(siloX, 0.0048, siloZ);

  const coreDisc = new THREE.Mesh(GEO.siloCoreDisc, MAT.siloCore);
  core.add(coreDisc);

  const warhead = new THREE.Mesh(GEO.siloWarhead, MAT.siloCoreHot);
  warhead.position.y = 0.0022;
  core.add(warhead);

  intact.add(core);

  node.add(intact);
  node.userData.intact = intact;
  node.userData.body = block;
  node.userData.core = core;
}

function buildHqNode(node) {
  const intact = new THREE.Group();
  intact.name = 'intact';

  // Multi-tiered architectural citadel tower: base plinth -> mid tower -> upper tower -> glowing spire
  const plinth = new THREE.Mesh(GEO.hqPlinth, MAT.hqPlinth);
  plinth.position.y = 0.0023;
  intact.add(plinth);

  const trim = new THREE.Mesh(GEO.hqTrim, MAT.darkSteel);
  trim.rotation.x = Math.PI * 0.5;
  trim.position.y = 0.0046;
  intact.add(trim);

  const mid = new THREE.Mesh(GEO.hqMid, MAT.hqTower);
  mid.position.y = 0.0095;
  mid.name = 'body';
  intact.add(mid);

  const band = new THREE.Mesh(GEO.hqBand, MAT.samGlow);
  band.position.y = 0.0124;
  intact.add(band);

  const upper = new THREE.Mesh(GEO.hqUpper, MAT.steel);
  upper.position.y = 0.0184;
  intact.add(upper);

  const spire = new THREE.Group();
  spire.name = 'spire';
  spire.position.y = 0.0226;

  const spireCone = new THREE.Mesh(GEO.hqSpire, MAT.hqSpire);
  spireCone.position.y = 0.0076;
  spire.add(spireCone);

  const finial = new THREE.Mesh(GEO.hqFinial, MAT.samGlow);
  finial.position.y = 0.0168;
  spire.add(finial);

  intact.add(spire);
  node.add(intact);

  // Floating rotating crown beacon ring (kept directly under node so BREACHED beacon remains visible even if damaged!)
  const breachRing = new THREE.Group();
  breachRing.name = 'breachRing';
  breachRing.position.y = 0.022;

  const crownTorus = new THREE.Mesh(GEO.crownTorus, MAT.hqCrown);
  crownTorus.rotation.x = Math.PI * 0.5;
  breachRing.add(crownTorus);

  const crownNodes = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const cn = new THREE.Mesh(GEO.crownNode, MAT.hqCrown);
    cn.position.set(Math.cos(a) * 0.0096, 0, Math.sin(a) * 0.0096);
    breachRing.add(cn);
    crownNodes.push(cn);
  }
  node.add(breachRing);

  node.userData.intact = intact;
  node.userData.body = mid;
  node.userData.spire = spire;
  node.userData.breachRing = breachRing;
  node.userData.breachMeshes = [crownTorus, ...crownNodes];
  node.userData.isBreachMat = false;
}

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * Create a reusable THREE.Group containing all 4 detailed 3D structures
 * (`sam`, `base`, `ind`, `hq`) positioned on `country.structures[key].pos`.
 */
export function createCountryStructGroup(country) {
  const grp = new THREE.Group();
  const baseSeed = Number(country.id) || country.index || 1;
  const keys = ['sam', 'base', 'ind', 'hq'];

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const st = country.structures[key];
    if (!st || !st.pos) continue;

    const node = new THREE.Group();
    orientToNormal(node, st.pos, 1.003);
    node.userData.key = key;
    node.userData.phase = ((baseSeed * 1.618 + i * 2.13) % (Math.PI * 2));

    if (key === 'sam') buildSamNode(node);
    else if (key === 'base') buildBaseNode(node);
    else if (key === 'ind') buildIndNode(node);
    else buildHqNode(node);

    const lockRing = buildLockReticle();
    node.add(lockRing);
    node.userData.lockRing = lockRing;

    const ruin = buildScorchedRuin();
    node.add(ruin);
    node.userData.ruin = ruin;

    grp.add(node);
  }

  return grp;
}

/**
 * Animate radar dishes, turrets, pulsing SAM shields, silo cores, breach beacons,
 * lock rings, and intact/jammed/ruined states with ZERO allocations per frame.
 */
export function updateCountryStructGroup(grp, country, gameState, clockTime = 0) {
  const isSel = gameState.selectedId === country.id;
  const jammed = gameState.simTime < country.samJammedUntil;
  const breached = typeof gameState.isBreached === 'function' ? gameState.isBreached(country) : false;
  const isEnemyBreached = breached && country.owner !== gameState.playerId;
  const manualStruct = gameState.manualStruct;
  const children = grp.children;

  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    const ud = node.userData;
    const k = ud.key;
    const st = country.structures[k];
    if (!st) continue;

    const alive = st.hp > 5;
    const phase = ud.phase || 0;

    // Intact tower collapses/hides when HP <= 5 while scorched ruin appears
    if (ud.intact) ud.intact.visible = alive;
    if (ud.ruin) ud.ruin.visible = !alive;

    if (k === 'sam') {
      if (alive) {
        if (ud.body) ud.body.material = jammed ? MAT.samJammed : MAT.samCyan;
        if (ud.spinner) {
          ud.spinner.visible = true;
          if (!jammed) {
            ud.spinner.rotation.y = clockTime * 2.6 + phase;
            ud.spinner.rotation.z = 0;
          } else {
            // Stalled & drooping radar array while cyber-jammed
            ud.spinner.rotation.z = 0.28;
          }
        }
        if (ud.pulse) {
          ud.pulse.visible = !jammed;
          if (!jammed) {
            const p = (clockTime * 0.85 + phase * 0.16) % 1;
            ud.pulse.scale.setScalar(0.82 + p * 1.85);
          }
        }
      }
    } else if (k === 'base') {
      if (alive) {
        if (ud.turret) {
          ud.turret.rotation.y = Math.sin(clockTime * 0.85 + phase) * 1.35 + phase;
        }
        if (ud.helipad) {
          ud.helipad.scale.setScalar(1.0 + Math.sin(clockTime * 3.2 + phase) * 0.06);
        }
      }
    } else if (k === 'ind') {
      if (alive && ud.core) {
        const s = 0.90 + Math.sin(clockTime * 4.2 + phase) * 0.14;
        ud.core.scale.set(s, 0.92 + Math.sin(clockTime * 4.2 + phase) * 0.12, s);
      }
    } else if (k === 'hq') {
      if (ud.spire) ud.spire.visible = alive;
      if (ud.breachRing) {
        const showCrown = isEnemyBreached || alive;
        ud.breachRing.visible = showCrown;
        if (showCrown) {
          // Swap shared material only when breached state changes
          if (ud.isBreachMat !== isEnemyBreached) {
            ud.isBreachMat = isEnemyBreached;
            const targetMat = isEnemyBreached ? MAT.breachRing : MAT.hqCrown;
            const meshes = ud.breachMeshes;
            for (let m = 0; m < meshes.length; m++) {
              meshes[m].material = targetMat;
            }
          }
          if (isEnemyBreached) {
            ud.breachRing.rotation.y = clockTime * 3.6 + phase;
            ud.breachRing.position.y = 0.020 + Math.sin(clockTime * 6.5) * 0.0028;
            ud.breachRing.scale.setScalar(1.36 + Math.sin(clockTime * 7.4) * 0.24);
          } else {
            ud.breachRing.rotation.y = clockTime * 1.05 + phase;
            ud.breachRing.position.y = 0.022 + Math.sin(clockTime * 2.2 + phase) * 0.0012;
            ud.breachRing.scale.setScalar(1.0);
          }
        }
      }
    }

    // Target-lock reticle ring on every structure
    if (ud.lockRing) {
      const locked = isSel && manualStruct === k;
      ud.lockRing.visible = locked;
      if (locked) {
        ud.lockRing.rotation.y = clockTime * 2.3;
        ud.lockRing.scale.setScalar(1.0 + Math.sin(clockTime * 5.8) * 0.08);
      }
    }
  }
}
