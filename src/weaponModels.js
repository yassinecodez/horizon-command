import * as THREE from 'three';

// ============================================================================
// PROCEDURAL TEXTURES (Baked once at module load, safe headless fallback)
// ============================================================================
function createRadialTexture(stops, withCrossFlare = false) {
  if (typeof document === 'undefined') {
    const size = 16;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = ((x + 0.5) / size) * 2 - 1;
        const dy = ((y + 0.5) / size) * 2 - 1;
        const d = Math.min(1, Math.hypot(dx, dy));
        const a = Math.pow(1 - d, 2.4);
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
      streak.addColorStop(0.36, 'rgba(255,255,255,0.14)');
      streak.addColorStop(0.5, 'rgba(255,255,255,0.88)');
      streak.addColorStop(0.64, 'rgba(255,255,255,0.14)');
      streak.addColorStop(1.0, 'rgba(255,255,255,0)');
      ctx.fillStyle = streak;
      ctx.fillRect(-half, -2.5, size, 5);
    }
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Brushed aerospace titanium / stealth RAM panel albedo + roughness pair (128x128)
function createMilitaryPanelTextures() {
  if (typeof document === 'undefined') {
    const size = 16;
    const albedoData = new Uint8Array(size * size * 4);
    const roughData = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const seam = x === 0 || y === 0 || x === 8 || y === 8;
        const aVal = seam ? 160 : 232 + ((x * 7 + y * 13) % 16);
        const rVal = seam ? 225 : 155 + ((x * 5 + y * 11) % 24);
        const idx = (y * size + x) * 4;
        albedoData[idx] = aVal;
        albedoData[idx + 1] = aVal;
        albedoData[idx + 2] = aVal;
        albedoData[idx + 3] = 255;
        roughData[idx] = rVal;
        roughData[idx + 1] = rVal;
        roughData[idx + 2] = rVal;
        roughData[idx + 3] = 255;
      }
    }
    const map = new THREE.DataTexture(albedoData, size, size, THREE.RGBAFormat);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
    const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
    roughnessMap.wrapS = THREE.RepeatWrapping;
    roughnessMap.wrapT = THREE.RepeatWrapping;
    roughnessMap.needsUpdate = true;
    return { map, roughnessMap };
  }

  const size = 128;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const actx = aCanvas.getContext('2d');

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d');

  // Deterministic PRNG for consistent machined grain
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Base metallic surface
  actx.fillStyle = '#e5e7eb';
  actx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#a4a4a4';
  rctx.fillRect(0, 0, size, size);

  // Subtle individual aerospace skin panels with tonal & roughness variation
  const cols = [0, 42, 86, 128];
  const rows = [0, 38, 84, 128];
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < cols.length - 1; c++) {
      const x = cols[c];
      const y = rows[r];
      const w = cols[c + 1] - x;
      const h = rows[r + 1] - y;
      const shade = Math.round(218 + rand() * 28);
      actx.fillStyle = `rgb(${shade},${shade},${shade + 2})`;
      actx.fillRect(x, y, w, h);

      const rough = Math.round(140 + rand() * 45);
      rctx.fillStyle = `rgb(${rough},${rough},${rough})`;
      rctx.fillRect(x, y, w, h);
    }
  }

  // Fine brushed metal grain streaks
  for (let i = 0; i < 240; i++) {
    const y = Math.floor(rand() * size);
    const x = Math.floor(rand() * size);
    const len = 14 + rand() * 44;
    const bright = rand() > 0.5 ? 250 : 196;
    actx.fillStyle = `rgba(${bright},${bright},${bright},0.16)`;
    actx.fillRect(x, y, len, 1);

    const rVal = rand() > 0.5 ? 195 : 120;
    rctx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.18)`;
    rctx.fillRect(x, y, len, 1);
  }

  // Recessed machined panel seams + subtle edge bevel highlight
  actx.lineWidth = 1;
  rctx.lineWidth = 1.5;
  for (const x of cols) {
    if (x === size) continue;
    actx.fillStyle = 'rgba(72,78,88,0.68)';
    actx.fillRect(x, 0, 1, size);
    actx.fillStyle = 'rgba(255,255,255,0.22)';
    actx.fillRect(x + 1, 0, 1, size);
    rctx.fillStyle = 'rgba(235,235,235,0.85)';
    rctx.fillRect(x, 0, 2, size);
  }
  for (const y of rows) {
    if (y === size) continue;
    actx.fillStyle = 'rgba(72,78,88,0.68)';
    actx.fillRect(0, y, size, 1);
    actx.fillStyle = 'rgba(255,255,255,0.20)';
    actx.fillRect(0, y + 1, size, 1);
    rctx.fillStyle = 'rgba(235,235,235,0.85)';
    rctx.fillRect(0, y, size, 2);
  }

  // Micro inspection hatch + corner fasteners
  actx.strokeStyle = 'rgba(64,70,80,0.58)';
  actx.strokeRect(50.5, 46.5, 22, 16);
  actx.fillStyle = 'rgba(60,66,76,0.55)';
  for (let r = 0; r < rows.length - 1; r++) {
    for (let c = 0; c < cols.length - 1; c++) {
      const x0 = cols[c] + 3;
      const y0 = rows[r] + 3;
      const x1 = cols[c + 1] - 4;
      const y1 = rows[r + 1] - 4;
      actx.fillRect(x0, y0, 1.5, 1.5);
      actx.fillRect(x1, y0, 1.5, 1.5);
      actx.fillRect(x0, y1, 1.5, 1.5);
      actx.fillRect(x1, y1, 1.5, 1.5);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;

  return { map, roughnessMap };
}

// Photovoltaic solar cell texture for covert orbital recon satellite
function createSolarCellTexture() {
  if (typeof document === 'undefined') {
    const size = 8;
    const data = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      data[i * 4] = 32;
      data[i * 4 + 1] = 58;
      data[i * 4 + 2] = 104;
      data[i * 4 + 3] = 255;
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#142544';
  ctx.fillRect(0, 0, size, size);

  // Cell grid
  for (let y = 0; y < size; y += 16) {
    for (let x = 0; x < size; x += 32) {
      ctx.fillStyle = ((x / 32 + y / 16) % 2 === 0) ? '#1a325c' : '#162b50';
      ctx.fillRect(x + 1, y + 1, 30, 14);
    }
  }
  ctx.strokeStyle = 'rgba(148,163,184,0.45)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= size; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, size);
    ctx.stroke();
  }
  for (let y = 0; y <= size; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(size, y + 0.5);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Organic multi-lobed billowing soot/smoke cloud puff texture (128x128)
function createSmokePuffTexture() {
  if (typeof document === 'undefined') {
    const size = 16;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = ((x + 0.5) / size) * 2 - 1;
        const dy = ((y + 0.5) / size) * 2 - 1;
        const d = Math.min(1, Math.hypot(dx, dy));
        const a = Math.pow(1 - d, 1.6);
        const idx = (y * size + x) * 4;
        data[idx] = 200;
        data[idx + 1] = 200;
        data[idx + 2] = 200;
        data[idx + 3] = Math.round(a * 220);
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
  ctx.clearRect(0, 0, size, size);

  // Layered turbulent cloud lobes for authentic billowing soot
  const lobes = [
    [64, 64, 46, 0.58],
    [48, 54, 34, 0.44],
    [80, 56, 32, 0.42],
    [54, 78, 33, 0.45],
    [76, 76, 30, 0.40],
    [64, 44, 28, 0.36],
    [42, 68, 26, 0.32],
    [86, 68, 25, 0.30]
  ];
  for (const [cx, cy, r, alpha] of lobes) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0.0, `rgba(220,224,230,${alpha})`);
    g.addColorStop(0.52, `rgba(168,174,184,${alpha * 0.72})`);
    g.addColorStop(0.85, `rgba(110,116,124,${alpha * 0.24})`);
    g.addColorStop(1.0, 'rgba(90,94,100,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

const { map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX } = createMilitaryPanelTextures();
const SOLAR_CELL_TEX = createSolarCellTexture();
const SMOKE_TEX = createSmokePuffTexture();

const GLOW_TEX = createRadialTexture([
  [0.0, 'rgba(255,255,255,1.0)'],
  [0.14, 'rgba(255,255,255,0.88)'],
  [0.36, 'rgba(255,255,255,0.34)'],
  [0.68, 'rgba(255,255,255,0.07)'],
  [1.0, 'rgba(255,255,255,0.0)']
], false);

const FLASH_TEX = createRadialTexture([
  [0.0, 'rgba(255,255,255,1.0)'],
  [0.12, 'rgba(255,255,255,0.95)'],
  [0.30, 'rgba(255,255,255,0.44)'],
  [0.60, 'rgba(255,255,255,0.09)'],
  [1.0, 'rgba(255,255,255,0.0)']
], true);

// ============================================================================
// CUSTOM SCULPTED GEOMETRY BUILDERS (Shared at module scope)
// Orientation convention: +Z forward, +Y up along surface normal, +X right
// ============================================================================

// Rescale ExtrudeGeometry UVs from tiny world units into crisp panel tile space
function rescaleUVs(geo, scaleU, scaleV = scaleU) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scaleU, uv.getY(i) * scaleV);
  }
  uv.needsUpdate = true;
  return geo;
}

// Builds a non-indexed faceted BufferGeometry with outward normals & triplanar panel UVs
function buildFacetedHull(verts, tris, uvScale = 58) {
  const pos = [];
  const uvs = [];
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

    const flip = norm.dot(center) < 0;
    const p0 = a;
    const p1 = flip ? c : b;
    const p2 = flip ? b : c;

    pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);

    // Triplanar UV projection based on face dominant normal
    const ax = Math.abs(norm.x);
    const ay = Math.abs(norm.y);
    const az = Math.abs(norm.z);
    if (ay >= ax && ay >= az) {
      uvs.push(
        p0.x * uvScale, p0.z * uvScale,
        p1.x * uvScale, p1.z * uvScale,
        p2.x * uvScale, p2.z * uvScale
      );
    } else if (ax >= ay && ax >= az) {
      uvs.push(
        p0.z * uvScale, p0.y * uvScale,
        p1.z * uvScale, p1.y * uvScale,
        p2.z * uvScale, p2.y * uvScale
      );
    } else {
      uvs.push(
        p0.x * uvScale, p0.y * uvScale,
        p1.x * uvScale, p1.y * uvScale,
        p2.x * uvScale, p2.y * uvScale
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// Swept-back clipped trapezoidal / delta stabilizer fin:
// Root along Z in [-rootLen/2, +rootLen/2], extends +Y outward, sweeps BACK toward -Z
function createSweptFinGeo(rootLen = 0.0068, tipLen = 0.0026, span = 0.0044, sweepBack = 0.0042, thick = 0.00042) {
  const half = rootLen * 0.5;
  const shape = new THREE.Shape();
  // In shape space (x -> +Z after rotateY(-PI/2), y -> +Y outward)
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half - sweepBack, span);
  shape.lineTo(half - sweepBack - tipLen, span);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick * 0.5);
  // rotateY(-PI/2): x' = -z, y' = y, z' = +x
  geo.rotateY(-Math.PI * 0.5);
  rescaleUVs(geo, 80);
  geo.computeVertexNormals();
  return geo;
}

// ICBM slender curved tangent-ogive warhead shroud (extends +Z from z=0 to z=len)
function createOgiveShroudGeo(baseRadius = 0.00265, tipRadius = 0.00042, len = 0.0132, radialSegs = 14) {
  const pts = [];
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Smooth aerodynamic tangent-ogive profile
    const r = tipRadius + (baseRadius - tipRadius) * Math.pow(1 - t * t, 0.72);
    pts.push(new THREE.Vector2(r, t * len));
  }
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  // rotateX(+PI/2): y' = -z, z' = +y -> base at z=0, tip at z=+len
  geo.rotateX(Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

// Hypersonic Glide Vehicle (DARPA HTV-2 / Avangard) razor-sharp chined delta waverider (+Z nose)
function createHypersonicHullGeo() {
  const verts = [
    [0, 0.0001, 0.0235],          // 0: razor stagnation nose tip
    [0, 0.0033, -0.0025],         // 1: sleek dorsal spine crest
    [0, -0.0015, -0.0030],        // 2: shallow waverider ventral keel
    [-0.0052, 0.0002, 0.0075],    // 3: left mid-forward chine edge
    [0.0052, 0.0002, 0.0075],     // 4: right mid-forward chine edge
    [-0.0124, -0.0009, -0.0150],  // 5: left swept delta wingtip chine
    [0.0124, -0.0009, -0.0150],   // 6: right swept delta wingtip chine
    [-0.0046, 0.0021, -0.0170],   // 7: left aft upper transom
    [0.0046, 0.0021, -0.0170],    // 8: right aft upper transom
    [-0.0052, -0.0014, -0.0170],  // 9: left aft lower transom
    [0.0052, -0.0014, -0.0170],   // 10: right aft lower transom
    [0, 0.0024, -0.0170],         // 11: aft dorsal center
    [0, -0.0014, -0.0170]         // 12: aft ventral center
  ];

  const tris = [
    // Forward chined upper facets
    [0, 3, 1], [0, 1, 4],
    // Mid-aft upper delta facets
    [1, 3, 5], [1, 5, 7], [1, 7, 11],
    [1, 11, 8], [1, 8, 6], [1, 6, 4],
    // Wingtip trailing bevels
    [5, 9, 7], [6, 8, 10],
    // Lower compression waverider belly
    [0, 2, 3], [0, 4, 2],
    [2, 5, 3], [2, 9, 5], [2, 12, 9],
    [2, 10, 12], [2, 6, 10], [2, 4, 6],
    // Aft scramjet transom bulkhead
    [7, 9, 12], [7, 12, 11],
    [11, 12, 10], [11, 10, 8]
  ];
  return buildFacetedHull(verts, tris, 62);
}

// Stealth Fighter chined diamond fuselage (F-22 / F-35 style, +Z nose)
function createStealthFuselageGeo() {
  const verts = [
    [0, -0.0001, 0.0168],         // 0: needle radome nose
    [0, 0.0018, 0.0082],          // 1: forward upper spine ahead of canopy
    [0, -0.0013, 0.0080],         // 2: forward ventral keel
    [-0.0025, 0.0001, 0.0068],    // 3: left nose chine
    [0.0025, 0.0001, 0.0068],     // 4: right nose chine
    [0, 0.0021, -0.0012],         // 5: mid dorsal spine behind canopy
    [0, -0.0015, -0.0015],        // 6: mid flat belly
    [-0.0041, 0.0002, -0.0005],   // 7: left intake shoulder chine
    [0.0041, 0.0002, -0.0005],    // 8: right intake shoulder chine
    [-0.0033, 0.0013, -0.0098],   // 9: left aft upper nacelle
    [0.0033, 0.0013, -0.0098],    // 10: right aft upper nacelle
    [-0.0033, -0.0010, -0.0098],  // 11: left aft lower nacelle
    [0.0033, -0.0010, -0.0098],   // 12: right aft lower nacelle
    [0, 0.0012, -0.0102],         // 13: aft tailcone dorsal
    [0, -0.0009, -0.0102]         // 14: aft tailcone ventral
  ];

  const tris = [
    // Chined diamond nosecone
    [0, 3, 1], [0, 1, 4], [0, 2, 3], [0, 4, 2],
    // Forward fuselage blend
    [1, 3, 7], [1, 7, 5], [1, 5, 8], [1, 8, 4],
    [2, 6, 7], [2, 7, 3], [2, 4, 8], [2, 8, 6],
    // Aft twin-engine stealth body
    [5, 7, 9], [5, 9, 13], [5, 13, 10], [5, 10, 8],
    [7, 11, 9], [8, 10, 12],
    [6, 11, 7], [6, 14, 11], [6, 12, 14], [6, 8, 12],
    // Aft exhaust bulkhead
    [9, 11, 14], [9, 14, 13], [13, 14, 12], [13, 12, 10]
  ];
  return buildFacetedHull(verts, tris, 68);
}

// Stealth Fighter blended trapezoidal F-22/F-35 wings (XZ plane, +Z forward via rotateX(+PI/2))
function createStealthWingGeo() {
  const shape = new THREE.Shape();
  // Shape +Y maps to +Z (forward) after rotateX(+PI/2)
  shape.moveTo(0, 0.0054);         // front wing-root strake
  shape.lineTo(0.0040, 0.0036);    // leading-edge root extension
  shape.lineTo(0.0148, -0.0042);   // right swept leading wingtip
  shape.lineTo(0.0140, -0.0068);   // right clipped wingtip trailing corner
  shape.lineTo(0.0038, -0.0046);   // right forward-swept stealth trailing edge
  shape.lineTo(0, -0.0058);        // center trailing root
  shape.lineTo(-0.0038, -0.0046);  // left forward-swept stealth trailing edge
  shape.lineTo(-0.0140, -0.0068);  // left clipped wingtip trailing corner
  shape.lineTo(-0.0148, -0.0042);  // left swept leading wingtip
  shape.lineTo(-0.0040, 0.0036);   // left LERX
  shape.closePath();

  const thick = 0.00058;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick * 0.5);
  geo.rotateX(Math.PI * 0.5);
  rescaleUVs(geo, 64);
  geo.computeVertexNormals();
  return geo;
}

// Stealth Fighter diamond horizontal tailplanes (XZ plane, +Z forward)
function createStealthStabilatorGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.0018);
  shape.lineTo(0.0074, -0.0018);
  shape.lineTo(0.0065, -0.0034);
  shape.lineTo(0.0022, -0.0024);
  shape.lineTo(0, -0.0028);
  shape.lineTo(-0.0022, -0.0024);
  shape.lineTo(-0.0065, -0.0034);
  shape.lineTo(-0.0074, -0.0018);
  shape.closePath();

  const thick = 0.00046;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick * 0.5);
  geo.rotateX(Math.PI * 0.5);
  rescaleUVs(geo, 72);
  geo.computeVertexNormals();
  return geo;
}

// Main Battle Tank low-profile wide-stance sloped glacis hull (M1 Abrams / Leopard 2)
function createTankHullGeo() {
  // Side profile in (x -> +Z front glacis, y -> +Y height)
  const shape = new THREE.Shape();
  shape.moveTo(-0.0074, 0.0005);
  shape.lineTo(0.0058, 0.0005);
  shape.lineTo(0.0080, 0.0016);  // sharp lower glacis beak
  shape.lineTo(0.0040, 0.0028);  // long low-angle upper glacis plate
  shape.lineTo(-0.0068, 0.0028); // flat armored rear engine deck
  shape.lineTo(-0.0078, 0.0018); // rear armored transom
  shape.closePath();

  const width = 0.0074;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  geo.translate(0, 0, -width * 0.5);
  // rotateY(-PI/2): x' = -z (width), y' = y, z' = +x (+Z front)
  geo.rotateY(-Math.PI * 0.5);
  rescaleUVs(geo, 68);
  geo.computeVertexNormals();
  return geo;
}

// Main Battle Tank low-slung angular composite arrowhead turret (+Z front via rotateX(+PI/2))
function createTankTurretGeo() {
  const shape = new THREE.Shape();
  // +Y in shape -> +Z forward after rotateX(+PI/2)
  shape.moveTo(0, 0.0044);          // front composite mantlet apex
  shape.lineTo(0.0031, 0.0020);     // sharp right Leopard/Abrams cheek wedge
  shape.lineTo(0.0028, -0.0036);    // right turret bustle side
  shape.lineTo(-0.0028, -0.0036);   // rear turret wall
  shape.lineTo(-0.0031, 0.0020);    // left cheek wedge
  shape.closePath();

  const height = 0.00175;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.00028,
    bevelSize: 0.00026,
    bevelSegments: 1
  });
  // Shift z into [-height, 0] so rotateX(+PI/2) places base cleanly at y=0 extending to +height
  geo.translate(0, 0, -height);
  geo.rotateX(Math.PI * 0.5);
  rescaleUVs(geo, 74);
  geo.computeVertexNormals();
  return geo;
}

// Tactical Loitering Munition swept delta-wing airframe (Shahed-136 / Switchblade, +Z nose)
function createMicroDroneGeo() {
  const shape = new THREE.Shape();
  // +Y in shape -> +Z forward after rotateX(+PI/2)
  shape.moveTo(0, 0.0048);          // nose point
  shape.lineTo(0.0012, 0.0020);     // blended forebody strake
  shape.lineTo(0.0044, -0.0024);    // right swept delta tip
  shape.lineTo(0.0042, -0.0034);    // right cropped trailing edge
  shape.lineTo(0.0008, -0.0026);    // aft engine bay notch
  shape.lineTo(-0.0008, -0.0026);
  shape.lineTo(-0.0042, -0.0034);   // left cropped trailing edge
  shape.lineTo(-0.0044, -0.0024);   // left swept delta tip
  shape.lineTo(-0.0012, 0.0020);
  shape.closePath();

  const thick = 0.00042;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick * 0.5);
  geo.rotateX(Math.PI * 0.5);
  rescaleUVs(geo, 95);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// SHARED GEOMETRIES (Module scope — allocated once)
// ============================================================================
const GEO = {
  // Multi-stage ICBM (Minuteman / Topol-M)
  icbmStage1: new THREE.CylinderGeometry(0.00295, 0.0033, 0.0185, 14),
  icbmSkirt: new THREE.CylinderGeometry(0.0033, 0.00355, 0.0028, 14),
  icbmInterstage: new THREE.CylinderGeometry(0.0031, 0.0031, 0.0024, 14),
  icbmStage2: new THREE.CylinderGeometry(0.00265, 0.00295, 0.0115, 14),
  icbmBand: new THREE.CylinderGeometry(0.00274, 0.00274, 0.0014, 14),
  icbmOgive: createOgiveShroudGeo(0.00265, 0.00042, 0.0130, 14),
  icbmNoseTip: new THREE.ConeGeometry(0.00045, 0.0022, 10),
  icbmRaceway: new THREE.BoxGeometry(0.00062, 0.00052, 0.029),
  icbmNozzle: new THREE.CylinderGeometry(0.0018, 0.0028, 0.0034, 12, 1, true),
  icbmFin: createSweptFinGeo(0.0068, 0.0024, 0.0044, 0.0042, 0.00042),
  flameOuter: new THREE.ConeGeometry(0.0034, 0.029, 12, 1, true),
  flameInner: new THREE.ConeGeometry(0.0016, 0.0155, 10, 1, true),
  machDiamond: new THREE.OctahedronGeometry(0.00125, 0),

  // Hypersonic Glide Vehicle (DARPA HTV-2 / Avangard)
  hgvHull: createHypersonicHullGeo(),
  hgvWinglet: createSweptFinGeo(0.0046, 0.0016, 0.0030, 0.0032, 0.00036),
  hgvNozzleBox: new THREE.BoxGeometry(0.0056, 0.0017, 0.0026),
  hgvPlasmaOuter: new THREE.ConeGeometry(0.0128, 0.036, 16, 1, true),
  hgvPlasmaIon: new THREE.ConeGeometry(0.0144, 0.039, 16, 1, true),
  hgvPlasmaInner: new THREE.ConeGeometry(0.0066, 0.024, 14, 1, true),
  hgvFlameOuter: new THREE.ConeGeometry(0.0040, 0.026, 10, 1, true),
  hgvFlameInner: new THREE.ConeGeometry(0.0019, 0.016, 8, 1, true),

  // Stealth Strike Fighter (F-22 / F-35)
  jetFuselage: createStealthFuselageGeo(),
  jetWing: createStealthWingGeo(),
  jetStab: createStealthStabilatorGeo(),
  jetTailFin: createSweptFinGeo(0.0054, 0.0021, 0.0045, 0.0030, 0.00038),
  jetIntake: new THREE.BoxGeometry(0.0015, 0.0011, 0.0032),
  jetNozzle: new THREE.BoxGeometry(0.00165, 0.00105, 0.0028),
  jetCanopy: new THREE.SphereGeometry(0.00145, 10, 8),
  jetIffStripe: new THREE.BoxGeometry(0.00055, 0.00024, 0.0038),
  jetBurnerOuter: new THREE.ConeGeometry(0.00105, 0.0092, 8, 1, true),
  jetBurnerInner: new THREE.ConeGeometry(0.00056, 0.0058, 7, 1, true),

  // Main Battle Tank (M1 Abrams / Leopard 2)
  tankHull: createTankHullGeo(),
  tankTrack: new THREE.BoxGeometry(0.0018, 0.0021, 0.0156),
  tankSkirt: new THREE.BoxGeometry(0.00046, 0.00155, 0.0152),
  tankDeckGrille: new THREE.BoxGeometry(0.0052, 0.00026, 0.0040),
  tankTurret: createTankTurretGeo(),
  tankBustle: new THREE.BoxGeometry(0.0048, 0.00115, 0.0020),
  tankMantlet: new THREE.BoxGeometry(0.0018, 0.00115, 0.0015),
  tankBarrel: new THREE.CylinderGeometry(0.00036, 0.00044, 0.0128, 8),
  tankBoreEvac: new THREE.CylinderGeometry(0.00066, 0.00066, 0.0025, 8),
  tankCupola: new THREE.CylinderGeometry(0.00085, 0.00095, 0.00065, 6),
  tankSight: new THREE.BoxGeometry(0.0008, 0.00075, 0.0009),
  tankIffBar: new THREE.BoxGeometry(0.00032, 0.00042, 0.0024),

  // Tactical Loitering Munition Drone (Shahed / Switchblade)
  droneWing: createMicroDroneGeo(),
  dronePod: new THREE.CylinderGeometry(0.00052, 0.00062, 0.0068, 6),
  droneWinglet: createSweptFinGeo(0.0021, 0.0010, 0.0014, 0.0010, 0.00024),
  droneProp: new THREE.CircleGeometry(0.00125, 8),
  droneStrobe: new THREE.SphereGeometry(0.00042, 5, 5),

  // Cyber Orbital Electronic Warfare Lock
  cyberBeamOuter: new THREE.CylinderGeometry(0.0032, 0.0135, 0.088, 20, 1, true),
  cyberBeamInner: new THREE.CylinderGeometry(0.0009, 0.0024, 0.088, 10, 1, true),
  cyberRing1: new THREE.TorusGeometry(0.018, 0.00055, 6, 36),
  cyberRing2: new THREE.TorusGeometry(0.0115, 0.00048, 6, 28),
  cyberTick: new THREE.BoxGeometry(0.0036, 0.00055, 0.00085),
  cyberCore: new THREE.OctahedronGeometry(0.0038, 0),
  cyberCage: new THREE.IcosahedronGeometry(0.0062, 0),

  // Covert Stealth Recon Satellite Probe
  covertBus: new THREE.CylinderGeometry(0.0040, 0.0044, 0.0138, 6),
  covertShroud: new THREE.CylinderGeometry(0.0024, 0.0039, 0.0052, 6),
  covertLens: new THREE.CylinderGeometry(0.0019, 0.0019, 0.0006, 12),
  covertCollar: new THREE.CylinderGeometry(0.00455, 0.00455, 0.0015, 6),
  covertBoom: new THREE.BoxGeometry(0.029, 0.00042, 0.00052),
  covertSolar: new THREE.BoxGeometry(0.0112, 0.00032, 0.0044),
  covertRing1: new THREE.TorusGeometry(0.0148, 0.00048, 6, 32),
  covertRing2: new THREE.TorusGeometry(0.0094, 0.00038, 6, 24),

  // Patriot PAC-3 Interceptor Missile
  samBody: new THREE.CylinderGeometry(0.00112, 0.00122, 0.0168, 10),
  samBand: new THREE.CylinderGeometry(0.00118, 0.00118, 0.0015, 10),
  samOgive: createOgiveShroudGeo(0.00112, 0.00018, 0.0054, 10),
  samFin: createSweptFinGeo(0.0034, 0.0012, 0.0022, 0.0020, 0.00024),
  samFlameOuter: new THREE.ConeGeometry(0.00135, 0.0115, 8, 1, true),
  samFlameCore: new THREE.ConeGeometry(0.00068, 0.0068, 6, 1, true),

  // Explosion Shared Geometries
  expShockOuter: new THREE.TorusGeometry(0.019, 0.00135, 8, 32),
  expShockInner: new THREE.TorusGeometry(0.014, 0.00095, 6, 24),
  expEmpRing: new THREE.TorusGeometry(0.018, 0.00115, 6, 32),
  expSmokeRing: new THREE.TorusGeometry(0.013, 0.0044, 7, 20),
  expFireball: new THREE.IcosahedronGeometry(0.0145, 1),
  expCore: new THREE.SphereGeometry(0.009, 10, 8),
  expSpark: new THREE.OctahedronGeometry(0.0018, 0),
  expBeaconOuter: new THREE.CylinderGeometry(0.0088, 0.0135, 0.14, 16, 1, true),
  expBeaconInner: new THREE.CylinderGeometry(0.0028, 0.0048, 0.15, 10, 1, true)
};

// Orient flame cones so local origin is at nozzle exit and tip extends along -Z
GEO.flameOuter.rotateX(-Math.PI * 0.5);
GEO.flameOuter.translate(0, 0, -0.0145);

GEO.flameInner.rotateX(-Math.PI * 0.5);
GEO.flameInner.translate(0, 0, -0.00775);

GEO.machDiamond.scale(0.68, 0.68, 2.25);

GEO.hgvFlameOuter.rotateX(-Math.PI * 0.5);
GEO.hgvFlameOuter.translate(0, 0, -0.013);

GEO.hgvFlameInner.rotateX(-Math.PI * 0.5);
GEO.hgvFlameInner.translate(0, 0, -0.008);

GEO.jetBurnerOuter.rotateX(-Math.PI * 0.5);
GEO.jetBurnerOuter.translate(0, 0, -0.0046);

GEO.jetBurnerInner.rotateX(-Math.PI * 0.5);
GEO.jetBurnerInner.translate(0, 0, -0.0029);

GEO.samFlameOuter.rotateX(-Math.PI * 0.5);
GEO.samFlameOuter.translate(0, 0, -0.00575);

GEO.samFlameCore.rotateX(-Math.PI * 0.5);
GEO.samFlameCore.translate(0, 0, -0.0034);

// Stretch spark debris into sleek shrapnel slivers
GEO.expSpark.scale(0.65, 1.85, 0.65);

// Orient shockwave & smoke rings flat in XZ plane & beacon cylinders extending +Y from base
GEO.expShockOuter.rotateX(Math.PI * 0.5);
GEO.expShockInner.rotateX(Math.PI * 0.5);
GEO.expEmpRing.rotateX(Math.PI * 0.5);
GEO.expSmokeRing.rotateX(Math.PI * 0.5);
GEO.expBeaconOuter.translate(0, 0.07, 0);
GEO.expBeaconInner.translate(0, 0.075, 0);

// ============================================================================
// SHARED BASE MATERIALS (Authentic matte/metallic military palette, zero allocs)
// ============================================================================
const MAT = {
  // Multi-Stage ICBM
  icbmTitanium: new THREE.MeshStandardMaterial({
    color: 0x94a3b8, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.72, roughness: 0.44
  }),
  icbmTitaniumLight: new THREE.MeshStandardMaterial({
    color: 0xb4c0ce, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.66, roughness: 0.42
  }),
  icbmCarbon: new THREE.MeshStandardMaterial({
    color: 0x181d24, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.52, roughness: 0.58
  }),
  icbmWarhead: new THREE.MeshStandardMaterial({
    color: 0x262e38, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.48, roughness: 0.52
  }),
  icbmFin: new THREE.MeshStandardMaterial({
    color: 0x2e3744, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.62, roughness: 0.48
  }),
  icbmCrimsonBand: new THREE.MeshStandardMaterial({
    color: 0x991b1b, metalness: 0.25, roughness: 0.55
  }),
  icbmTip: new THREE.MeshStandardMaterial({
    color: 0x94a3b8, metalness: 0.85, roughness: 0.24
  }),
  icbmNozzle: new THREE.MeshStandardMaterial({
    color: 0x1e242c, metalness: 0.82, roughness: 0.42, side: THREE.DoubleSide
  }),
  flameAmberOuter: new THREE.MeshBasicMaterial({
    color: 0xf59e0b, transparent: true, opacity: 0.84,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  flameBlueWhiteCore: new THREE.MeshBasicMaterial({
    color: 0xe0f2fe, transparent: true, opacity: 0.96,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  flameMachDiamond: new THREE.MeshBasicMaterial({
    color: 0xfff7ed, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),

  // Hypersonic Glide Vehicle (DARPA HTV-2 / Avangard)
  hgvCarbon: new THREE.MeshStandardMaterial({
    color: 0x1a2029, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.58, roughness: 0.46, flatShading: true
  }),
  hgvTrim: new THREE.MeshStandardMaterial({
    color: 0x333e4c, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.72, roughness: 0.38, flatShading: true
  }),
  hgvPlasmaOuter: new THREE.MeshBasicMaterial({
    color: 0xfb923c, transparent: true, opacity: 0.46,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  hgvPlasmaIon: new THREE.MeshBasicMaterial({
    color: 0xa855f7, transparent: true, opacity: 0.28,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  hgvPlasmaInner: new THREE.MeshBasicMaterial({
    color: 0xfff7ed, transparent: true, opacity: 0.76,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  hgvExhaustOuter: new THREE.MeshBasicMaterial({
    color: 0xf97316, transparent: true, opacity: 0.86,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  hgvExhaustCore: new THREE.MeshBasicMaterial({
    color: 0xfdf4ff, transparent: true, opacity: 0.98,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),

  // Stealth Strike Fighters (F-22 / F-35 RAM Coatings)
  jetStealthDark: new THREE.MeshStandardMaterial({
    color: 0x262e38, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.54, roughness: 0.48, flatShading: true
  }),
  jetStealthMid: new THREE.MeshStandardMaterial({
    color: 0x3a4656, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.58, roughness: 0.44
  }),
  jetCarbon: new THREE.MeshStandardMaterial({
    color: 0x181d24, metalness: 0.68, roughness: 0.52
  }),
  jetCanopyGold: new THREE.MeshStandardMaterial({
    color: 0xb45309, emissive: 0x78350f, emissiveIntensity: 0.20,
    metalness: 0.94, roughness: 0.08
  }),
  jetIffPlayer: new THREE.MeshStandardMaterial({
    color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.35, metalness: 0.3, roughness: 0.5
  }),
  jetIffEnemy: new THREE.MeshStandardMaterial({
    color: 0xb91c1c, emissive: 0x7f1d1d, emissiveIntensity: 0.35, metalness: 0.3, roughness: 0.5
  }),
  afterburnerAmber: new THREE.MeshBasicMaterial({
    color: 0xf59e0b, transparent: true, opacity: 0.86,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  afterburnerBlueCore: new THREE.MeshBasicMaterial({
    color: 0xbae6fd, transparent: true, opacity: 0.96,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),

  // Main Battle Tanks (NATO Olive-Drab vs Opfor Dark Slate-Iron)
  tankPlayerHull: new THREE.MeshStandardMaterial({
    color: 0x4a5844, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.28, roughness: 0.72
  }),
  tankPlayerTurret: new THREE.MeshStandardMaterial({
    color: 0x56664f, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.30, roughness: 0.68
  }),
  tankEnemyHull: new THREE.MeshStandardMaterial({
    color: 0x363e47, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.36, roughness: 0.66
  }),
  tankEnemyTurret: new THREE.MeshStandardMaterial({
    color: 0x444e5a, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.38, roughness: 0.62
  }),
  tankTrack: new THREE.MeshStandardMaterial({
    color: 0x181d24, metalness: 0.42, roughness: 0.85
  }),
  tankGun: new THREE.MeshStandardMaterial({
    color: 0x262e38, map: METAL_PANEL_TEX, metalness: 0.68, roughness: 0.42
  }),
  tankIffPlayer: new THREE.MeshStandardMaterial({
    color: 0x10b981, emissive: 0x065f46, emissiveIntensity: 0.32, roughness: 0.55, metalness: 0.2
  }),
  tankIffEnemy: new THREE.MeshStandardMaterial({
    color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.32, roughness: 0.55, metalness: 0.2
  }),

  // Loitering Tactical Drones
  droneCharcoal: new THREE.MeshStandardMaterial({
    color: 0x242b35, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.42, roughness: 0.60
  }),
  droneCarbon: new THREE.MeshStandardMaterial({
    color: 0x181d24, metalness: 0.55, roughness: 0.50
  }),
  droneProp: new THREE.MeshBasicMaterial({
    color: 0x94a3b8, transparent: true, opacity: 0.36, depthWrite: false, side: THREE.DoubleSide
  }),
  droneStrobeRed: new THREE.MeshBasicMaterial({ color: 0xdc2626 }),
  droneStrobeAmber: new THREE.MeshBasicMaterial({ color: 0xd97706 }),

  // Cyber Orbital Electronic Warfare
  cyberBeamOuter: new THREE.MeshBasicMaterial({
    color: 0x06b6d4, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  cyberBeamInner: new THREE.MeshBasicMaterial({
    color: 0xa5f3fc, transparent: true, opacity: 0.58,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  cyberRing1: new THREE.MeshBasicMaterial({
    color: 0x38bdf8, transparent: true, opacity: 0.88,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  cyberRing2: new THREE.MeshBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0.78,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  cyberCore: new THREE.MeshStandardMaterial({
    color: 0xe0f2fe, emissive: 0x0ea5e9, emissiveIntensity: 1.25, metalness: 0.35, roughness: 0.18
  }),
  cyberCage: new THREE.MeshBasicMaterial({
    color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.58,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),

  // Covert Stealth Recon Satellite
  covertCarbon: new THREE.MeshStandardMaterial({
    color: 0x181d24, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.66, roughness: 0.38, flatShading: true
  }),
  covertCharcoal: new THREE.MeshStandardMaterial({
    color: 0x262e38, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.72, roughness: 0.34, flatShading: true
  }),
  covertGoldFoil: new THREE.MeshStandardMaterial({
    color: 0xb45309, emissive: 0x78350f, emissiveIntensity: 0.18,
    metalness: 0.90, roughness: 0.22
  }),
  covertSolar: new THREE.MeshStandardMaterial({
    color: 0x284b86, map: SOLAR_CELL_TEX, metalness: 0.76, roughness: 0.22
  }),
  covertRing: new THREE.MeshBasicMaterial({
    color: 0xd97706, transparent: true, opacity: 0.74,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),

  // Patriot PAC-3 Interceptor
  samWhite: new THREE.MeshStandardMaterial({
    color: 0xd5dde6, map: METAL_PANEL_TEX, roughnessMap: METAL_ROUGH_TEX,
    metalness: 0.45, roughness: 0.42
  }),
  samSeekerDark: new THREE.MeshStandardMaterial({
    color: 0x262e38, metalness: 0.65, roughness: 0.40
  }),
  samFin: new THREE.MeshStandardMaterial({
    color: 0x475569, metalness: 0.68, roughness: 0.38
  }),
  samFlameOuter: new THREE.MeshBasicMaterial({
    color: 0x7dd3fc, transparent: true, opacity: 0.90,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),
  samFlameCore: new THREE.MeshBasicMaterial({
    color: 0xf8fafc, transparent: true, opacity: 0.98,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
  }),

  // Shared Additive Glow Sprite Materials
  spriteWarmExhaust: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xf59e0b, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteHgvExhaust: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xf97316, transparent: true, opacity: 0.90,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spritePlasmaNose: new THREE.SpriteMaterial({
    map: FLASH_TEX, color: 0xffedd5, transparent: true, opacity: 0.86,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteJetGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0x93c5fd, transparent: true, opacity: 0.76,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteMuzzleFlash: new THREE.SpriteMaterial({
    map: FLASH_TEX, color: 0xfef08a, transparent: true, opacity: 0.96,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteDroneStrobeRed: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xef4444, transparent: true, opacity: 0.68,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteDroneStrobeAmber: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xd97706, transparent: true, opacity: 0.64,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteCyberGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0x38bdf8, transparent: true, opacity: 0.82,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteCovertGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xd97706, transparent: true, opacity: 0.64,
    blending: THREE.AdditiveBlending, depthWrite: false
  }),
  spriteSamGlow: new THREE.SpriteMaterial({
    map: GLOW_TEX, color: 0xbae6fd, transparent: true, opacity: 0.92,
    blending: THREE.AdditiveBlending, depthWrite: false
  })
};

// ============================================================================
// WEAPON TRAIL COLORS
// ============================================================================
const TRAIL_COLORS = {
  rocket: 0xf59e0b,
  hypersonic: 0xfb923c,
  jets: 0xcbd5e1,
  soldiers: 0x65a30d,
  drones: 0xd97706,
  cyber: 0x38bdf8,
  covert: 0xd97706
};

export function getTrailColor(wid) {
  return TRAIL_COLORS[wid] ?? 0xf59e0b;
}

// ============================================================================
// WEAPON MESH BUILDERS (+Z forward, +Y surface normal up)
// ============================================================================
function buildICBM() {
  const root = new THREE.Group();
  const bodyGrp = new THREE.Group();
  root.add(bodyGrp);

  // Stage 1 matte titanium-grey lower booster
  const stage1 = new THREE.Mesh(GEO.icbmStage1, MAT.icbmTitanium);
  stage1.rotation.x = Math.PI * 0.5;
  stage1.position.z = -0.0095;
  bodyGrp.add(stage1);

  // Flared dark carbon aft thrust skirt
  const skirt = new THREE.Mesh(GEO.icbmSkirt, MAT.icbmCarbon);
  skirt.rotation.x = Math.PI * 0.5;
  skirt.position.z = -0.0195;
  bodyGrp.add(skirt);

  // Dark carbon interstage separation ring
  const interstage = new THREE.Mesh(GEO.icbmInterstage, MAT.icbmCarbon);
  interstage.rotation.x = Math.PI * 0.5;
  interstage.position.z = 0.0005;
  bodyGrp.add(interstage);

  // Stage 2 upper titanium fuselage
  const stage2 = new THREE.Mesh(GEO.icbmStage2, MAT.icbmTitaniumLight);
  stage2.rotation.x = Math.PI * 0.5;
  stage2.position.z = 0.0072;
  bodyGrp.add(stage2);

  // Thin subdued crimson tactical separation band (never a toy red cone)
  const band = new THREE.Mesh(GEO.icbmBand, MAT.icbmCrimsonBand);
  band.rotation.x = Math.PI * 0.5;
  band.position.z = 0.0132;
  bodyGrp.add(band);

  // Slender ogive composite warhead shroud + machined titanium tip
  const ogive = new THREE.Mesh(GEO.icbmOgive, MAT.icbmWarhead);
  ogive.position.z = 0.0138;
  bodyGrp.add(ogive);

  const tip = new THREE.Mesh(GEO.icbmNoseTip, MAT.icbmTip);
  tip.rotation.x = Math.PI * 0.5;
  tip.position.z = 0.0276;
  bodyGrp.add(tip);

  // Dorsal avionics cable raceway spine
  const raceway = new THREE.Mesh(GEO.icbmRaceway, MAT.icbmFin);
  raceway.position.set(0, 0.00305, -0.0035);
  bodyGrp.add(raceway);

  // Recessed dark engine bell nozzle
  const nozzle = new THREE.Mesh(GEO.icbmNozzle, MAT.icbmNozzle);
  nozzle.rotation.x = Math.PI * 0.5;
  nozzle.position.z = -0.0218;
  bodyGrp.add(nozzle);

  // 4 thin low-profile clipped tail stabilizer fins
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(GEO.icbmFin, MAT.icbmFin);
    const angle = i * Math.PI * 0.5 + Math.PI * 0.25;
    fin.rotation.z = angle;
    fin.position.set(
      -Math.sin(angle) * 0.0032,
      Math.cos(angle) * 0.0032,
      -0.0172
    );
    bodyGrp.add(fin);
  }

  // Realistic Mach-diamond shock exhaust plume
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.z = -0.0230;
  const outerFlame = new THREE.Mesh(GEO.flameOuter, MAT.flameAmberOuter);
  const innerFlame = new THREE.Mesh(GEO.flameInner, MAT.flameBlueWhiteCore);
  flame.add(outerFlame, innerFlame);

  const diamonds = [];
  const dPositions = [-0.0046, -0.0108, -0.0172];
  const dScales = [1.0, 0.78, 0.55];
  for (let i = 0; i < dPositions.length; i++) {
    const dm = new THREE.Mesh(GEO.machDiamond, MAT.flameMachDiamond);
    dm.position.z = dPositions[i];
    dm.scale.setScalar(dScales[i]);
    flame.add(dm);
    diamonds.push(dm);
  }
  root.add(flame);

  // Soft warm additive exhaust glow sprite
  const glow = new THREE.Sprite(MAT.spriteWarmExhaust);
  glow.name = 'glow';
  glow.position.z = -0.0248;
  glow.scale.setScalar(0.026);
  root.add(glow);

  root.userData = {
    bodyGrp,
    flame,
    innerFlame,
    diamonds,
    glow,
    seed: Math.random() * 100
  };
  return root;
}

function buildHypersonic() {
  const root = new THREE.Group();

  // Razor-sharp matte-carbon delta waverider hull
  const hull = new THREE.Mesh(GEO.hgvHull, MAT.hgvCarbon);
  root.add(hull);

  // Recessed aft scramjet nozzle shroud
  const nozzleBox = new THREE.Mesh(GEO.hgvNozzleBox, MAT.hgvTrim);
  nozzleBox.position.set(0, 0.0002, -0.0168);
  root.add(nozzleBox);

  // Twin low-profile canted micro-stabilizer winglets
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(GEO.hgvWinglet, MAT.hgvTrim);
    fin.position.set(side * 0.0052, 0.0015, -0.0138);
    fin.rotation.z = -side * 0.52;
    root.add(fin);
  }

  // Incandescent white-hot / violet-orange plasma ionization sheath hugging sharp nose
  const plasma = new THREE.Group();
  plasma.name = 'plasma';
  plasma.position.z = 0.0072;

  const pIon = new THREE.Mesh(GEO.hgvPlasmaIon, MAT.hgvPlasmaIon);
  pIon.rotation.x = Math.PI * 0.5;
  pIon.scale.set(1.0, 0.38, 1.0);

  const pOuter = new THREE.Mesh(GEO.hgvPlasmaOuter, MAT.hgvPlasmaOuter);
  pOuter.rotation.x = Math.PI * 0.5;
  pOuter.scale.set(0.95, 0.34, 1.0);

  const pInner = new THREE.Mesh(GEO.hgvPlasmaInner, MAT.hgvPlasmaInner);
  pInner.rotation.x = Math.PI * 0.5;
  pInner.scale.set(0.92, 0.30, 1.0);
  pInner.position.z = 0.0052;

  plasma.add(pIon, pOuter, pInner);
  root.add(plasma);

  // Sleek compressed scramjet exhaust plume
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.z = -0.0176;
  const outerFlame = new THREE.Mesh(GEO.hgvFlameOuter, MAT.hgvExhaustOuter);
  outerFlame.scale.set(1.15, 0.52, 1.0);
  const innerFlame = new THREE.Mesh(GEO.hgvFlameInner, MAT.hgvExhaustCore);
  innerFlame.scale.set(1.05, 0.48, 1.0);
  const machNode = new THREE.Mesh(GEO.machDiamond, MAT.flameMachDiamond);
  machNode.position.z = -0.0055;
  machNode.scale.set(0.9, 0.5, 1.15);
  flame.add(outerFlame, innerFlame, machNode);
  root.add(flame);

  // Aft scramjet glow + sharp nose stagnation flare
  const glow = new THREE.Sprite(MAT.spriteHgvExhaust);
  glow.name = 'glow';
  glow.position.z = -0.0195;
  glow.scale.setScalar(0.030);
  root.add(glow);

  const noseGlow = new THREE.Sprite(MAT.spritePlasmaNose);
  noseGlow.position.z = 0.0232;
  noseGlow.scale.setScalar(0.017);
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

  // Chined diamond stealth fuselage
  const fuselage = new THREE.Mesh(GEO.jetFuselage, MAT.jetStealthDark);
  jet.add(fuselage);

  // Blended trapezoidal stealth wings & horizontal stabilators
  const wing = new THREE.Mesh(GEO.jetWing, MAT.jetStealthMid);
  wing.position.set(0, -0.00015, 0.0);
  jet.add(wing);

  const stab = new THREE.Mesh(GEO.jetStab, MAT.jetStealthMid);
  stab.position.set(0, -0.0001, -0.0078);
  jet.add(stab);

  // Angular side caret engine intakes
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(GEO.jetIntake, MAT.jetCarbon);
    intake.position.set(side * 0.0031, -0.00035, 0.0032);
    intake.rotation.y = side * 0.22;
    jet.add(intake);
  }

  // Twin canted outward vertical stealth tailfins
  for (const side of [-1, 1]) {
    const tf = new THREE.Mesh(GEO.jetTailFin, MAT.jetStealthDark);
    tf.position.set(side * 0.0027, 0.0010, -0.0080);
    tf.rotation.z = -side * 0.46;
    jet.add(tf);
  }

  // Recessed twin rectangular 2D thrust-vectoring exhaust nozzles
  for (const side of [-1, 1]) {
    const nozzle = new THREE.Mesh(GEO.jetNozzle, MAT.jetCarbon);
    nozzle.position.set(side * 0.00155, 0.0, -0.0106);
    jet.add(nozzle);
  }

  // Metallic amber-gold tinted stealth bubble canopy
  const canopy = new THREE.Mesh(GEO.jetCanopy, MAT.jetCanopyGold);
  canopy.scale.set(0.84, 0.56, 2.55);
  canopy.position.set(0, 0.00165, 0.0052);
  jet.add(canopy);

  // Subdued tactical IFF shoulder trim stripes
  const iffMat = isPlayer ? MAT.jetIffPlayer : MAT.jetIffEnemy;
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(GEO.jetIffStripe, iffMat);
    stripe.position.set(side * 0.0032, 0.00095, -0.0022);
    jet.add(stripe);
  }

  // Tight crisp blue-amber twin afterburner cones
  const afterburner = new THREE.Group();
  afterburner.name = 'afterburner';
  afterburner.position.set(0, 0, -0.0118);

  for (const side of [-1, 1]) {
    const outer = new THREE.Mesh(GEO.jetBurnerOuter, MAT.afterburnerAmber);
    outer.position.x = side * 0.00155;
    const inner = new THREE.Mesh(GEO.jetBurnerInner, MAT.afterburnerBlueCore);
    inner.position.x = side * 0.00155;
    afterburner.add(outer, inner);
  }
  jet.add(afterburner);

  const glow = new THREE.Sprite(MAT.spriteJetGlow);
  glow.position.set(0, 0, -0.0132);
  glow.scale.setScalar(0.0115);
  jet.add(glow);

  jet.userData = { afterburner, glow };
  return jet;
}

function buildJetSquadron(isPlayer) {
  const root = new THREE.Group();
  const squadGrp = new THREE.Group();
  root.add(squadGrp);

  const formation = [
    [0, 0.0010, 0.0095],
    [-0.0195, -0.0006, -0.0105],
    [0.0195, -0.0006, -0.0105]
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

function buildSingleTank(hullMat, turretMat, iffMat, firePhase) {
  const tank = new THREE.Group();

  // Wide-stance dark steel tracks + armored side ballistic skirts
  for (const side of [-1, 1]) {
    const track = new THREE.Mesh(GEO.tankTrack, MAT.tankTrack);
    track.position.set(side * 0.0041, 0.00105, 0);
    tank.add(track);

    const skirt = new THREE.Mesh(GEO.tankSkirt, hullMat);
    skirt.position.set(side * 0.0051, 0.00185, 0);
    tank.add(skirt);
  }

  // Low-profile sloped glacis armored hull
  const hull = new THREE.Mesh(GEO.tankHull, hullMat);
  tank.add(hull);

  // Rear engine deck louvered intake grille
  const grille = new THREE.Mesh(GEO.tankDeckGrille, MAT.tankTrack);
  grille.position.set(0, 0.00288, -0.0046);
  tank.add(grille);

  // Low-slung angular sloped composite turret + rear bustle rack
  const turretGrp = new THREE.Group();
  turretGrp.position.set(0, 0.0028, -0.0004);

  const turret = new THREE.Mesh(GEO.tankTurret, turretMat);
  turretGrp.add(turret);

  const bustle = new THREE.Mesh(GEO.tankBustle, MAT.tankGun);
  bustle.position.set(0, 0.00105, -0.0045);
  turretGrp.add(bustle);

  // Commander cupola hatch + CITV thermal sight pod
  const cupola = new THREE.Mesh(GEO.tankCupola, MAT.tankGun);
  cupola.position.set(-0.0011, 0.00215, -0.0012);
  turretGrp.add(cupola);

  const sight = new THREE.Mesh(GEO.tankSight, MAT.tankGun);
  sight.position.set(0.0012, 0.0022, 0.0002);
  turretGrp.add(sight);

  // Thin tactical IFF chevron/bars on turret sides
  for (const side of [-1, 1]) {
    const iff = new THREE.Mesh(GEO.tankIffBar, iffMat);
    iff.position.set(side * 0.00295, 0.0010, -0.0012);
    turretGrp.add(iff);
  }

  // Armored mantlet + long slim 120mm smoothbore cannon + bore evacuator
  const barrelGrp = new THREE.Group();
  barrelGrp.position.set(0, 0.00095, 0.0038);

  const mantlet = new THREE.Mesh(GEO.tankMantlet, MAT.tankGun);
  mantlet.position.z = 0.0004;
  barrelGrp.add(mantlet);

  const barrel = new THREE.Mesh(GEO.tankBarrel, MAT.tankGun);
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.z = 0.0064;
  barrelGrp.add(barrel);

  const evac = new THREE.Mesh(GEO.tankBoreEvac, MAT.tankGun);
  evac.rotation.x = Math.PI * 0.5;
  evac.position.z = 0.0056;
  barrelGrp.add(evac);

  // Sharp momentary cannon muzzle-flash burst
  const muzzle = new THREE.Sprite(MAT.spriteMuzzleFlash);
  muzzle.name = 'muzzle';
  muzzle.position.set(0, 0, 0.0132);
  muzzle.scale.setScalar(0.011);
  muzzle.visible = false;
  barrelGrp.add(muzzle);

  turretGrp.add(barrelGrp);
  tank.add(turretGrp);

  tank.userData = { barrelGrp, muzzle, firePhase };
  return tank;
}

function buildSoldiersDivision(isPlayer) {
  const root = new THREE.Group();
  const hullMat = isPlayer ? MAT.tankPlayerHull : MAT.tankEnemyHull;
  const turretMat = isPlayer ? MAT.tankPlayerTurret : MAT.tankEnemyTurret;
  const iffMat = isPlayer ? MAT.tankIffPlayer : MAT.tankIffEnemy;

  const wedge = [
    [0, 0, 0.0115],
    [-0.0148, 0, -0.0080],
    [0.0148, 0, -0.0080]
  ];

  const tanks = [];
  for (let i = 0; i < wedge.length; i++) {
    const [ox, oy, oz] = wedge[i];
    const tank = buildSingleTank(hullMat, turretMat, iffMat, i * 0.33 + Math.random() * 0.12);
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
  const count = 8;

  // Tight coordinated tactical delta-echelon formation slots
  const slots = [
    [0.0, 0.0022, 0.0115],
    [-0.0078, 0.0008, 0.0052],
    [0.0078, 0.0008, 0.0052],
    [-0.0145, -0.0008, -0.0018],
    [0.0, 0.0032, -0.0012],
    [0.0145, -0.0008, -0.0018],
    [-0.0096, -0.0020, -0.0095],
    [0.0096, -0.0020, -0.0095]
  ];

  for (let i = 0; i < count; i++) {
    const drone = new THREE.Group();

    // Matte-charcoal swept delta wing
    const wing = new THREE.Mesh(GEO.droneWing, MAT.droneCharcoal);
    drone.add(wing);

    // Slim central warhead/avionics pod
    const pod = new THREE.Mesh(GEO.dronePod, MAT.droneCarbon);
    pod.rotation.x = Math.PI * 0.5;
    pod.position.set(0, 0.00028, 0.0004);
    drone.add(pod);

    // Twin wingtip endplate winglets (Shahed / Harop silhouette)
    for (const side of [-1, 1]) {
      const wl = new THREE.Mesh(GEO.droneWinglet, MAT.droneCharcoal);
      wl.position.set(side * 0.0042, -0.0002, -0.0025);
      drone.add(wl);
    }

    // Rear pusher-propeller glint
    const prop = new THREE.Mesh(GEO.droneProp, MAT.droneProp);
    prop.position.set(0, 0.00015, -0.0033);
    drone.add(prop);

    // Tiny dim red/amber targeting strobe
    const isRed = i % 2 === 0;
    const strobeDot = new THREE.Mesh(
      GEO.droneStrobe,
      isRed ? MAT.droneStrobeRed : MAT.droneStrobeAmber
    );
    strobeDot.position.set(0, 0.00062, 0.0018);
    drone.add(strobeDot);

    const strobeGlow = new THREE.Sprite(
      isRed ? MAT.spriteDroneStrobeRed : MAT.spriteDroneStrobeAmber
    );
    strobeGlow.position.set(0, 0.00062, 0.0018);
    strobeGlow.scale.setScalar(0.0036);
    drone.add(strobeGlow);

    const [bx, by, bz] = slots[i];
    const phase = (i / count) * Math.PI * 2;
    drone.userData = {
      bx,
      by,
      bz,
      phase,
      ampX: 0.0028 + (i % 3) * 0.0011,
      ampY: 0.0016 + (i % 2) * 0.0009,
      prop,
      strobeGlow
    };
    drone.position.set(bx, by, bz);

    root.add(drone);
    drones.push(drone);
  }

  root.userData = { drones };
  return root;
}

function buildCyberEMP() {
  const root = new THREE.Group();

  // Crisp thin translucent cyan holographic targeting cone (+Y normal aligned)
  const beamGrp = new THREE.Group();
  const beamOuter = new THREE.Mesh(GEO.cyberBeamOuter, MAT.cyberBeamOuter);
  beamOuter.position.y = 0.038;
  const beamInner = new THREE.Mesh(GEO.cyberBeamInner, MAT.cyberBeamInner);
  beamInner.position.y = 0.038;
  beamGrp.add(beamOuter, beamInner);
  root.add(beamGrp);

  // Outer segmented wireframe telemetry ring
  const ring1 = new THREE.Group();
  ring1.name = 'ring1';
  const r1Torus = new THREE.Mesh(GEO.cyberRing1, MAT.cyberRing1);
  r1Torus.rotation.x = Math.PI * 0.5;
  ring1.add(r1Torus);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const tick = new THREE.Mesh(GEO.cyberTick, MAT.cyberRing1);
    const isCardinal = i % 2 === 0;
    tick.scale.set(isCardinal ? 1.0 : 0.45, 1.0, 1.0);
    tick.position.set(Math.cos(a) * 0.018, 0, Math.sin(a) * 0.018);
    tick.rotation.y = -a;
    ring1.add(tick);
  }
  root.add(ring1);

  // Inner counter-rotating telemetry gimbal ring
  const ring2 = new THREE.Group();
  ring2.name = 'ring2';
  const r2Torus = new THREE.Mesh(GEO.cyberRing2, MAT.cyberRing2);
  r2Torus.rotation.x = Math.PI * 0.5;
  ring2.add(r2Torus);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5 + Math.PI * 0.25;
    const node = new THREE.Mesh(GEO.cyberTick, MAT.cyberRing2);
    node.scale.set(0.55, 1.0, 0.75);
    node.position.set(Math.cos(a) * 0.0115, 0, Math.sin(a) * 0.0115);
    node.rotation.y = -a;
    ring2.add(node);
  }
  root.add(ring2);

  // Subtle digital pulse core + wireframe lock cage
  const core = new THREE.Mesh(GEO.cyberCore, MAT.cyberCore);
  const cage = new THREE.Mesh(GEO.cyberCage, MAT.cyberCage);
  root.add(core, cage);

  const glow = new THREE.Sprite(MAT.spriteCyberGlow);
  glow.name = 'glow';
  glow.scale.setScalar(0.030);
  root.add(glow);

  root.userData = { beamGrp, ring1, ring2, core, cage, glow };
  return root;
}

function buildCovertProbe() {
  const root = new THREE.Group();

  // Sleek dark-carbon hexagonal stealth recon satellite
  const probeGrp = new THREE.Group();

  const bus = new THREE.Mesh(GEO.covertBus, MAT.covertCarbon);
  bus.rotation.x = Math.PI * 0.5;
  probeGrp.add(bus);

  // Tapered forward optical recon aperture shroud + coated amber-gold lens
  const shroud = new THREE.Mesh(GEO.covertShroud, MAT.covertCharcoal);
  shroud.rotation.x = Math.PI * 0.5;
  shroud.position.z = 0.0092;
  probeGrp.add(shroud);

  const lens = new THREE.Mesh(GEO.covertLens, MAT.covertGoldFoil);
  lens.rotation.x = Math.PI * 0.5;
  lens.position.z = 0.0119;
  probeGrp.add(lens);

  // Subtle gold MLI thermal foil collar
  const collar = new THREE.Mesh(GEO.covertCollar, MAT.covertGoldFoil);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.z = -0.0038;
  probeGrp.add(collar);

  // Twin narrow dark-blue solar wings on slim dark titanium boom
  const boom = new THREE.Mesh(GEO.covertBoom, MAT.covertCharcoal);
  boom.position.z = -0.0012;
  probeGrp.add(boom);

  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(GEO.covertSolar, MAT.covertSolar);
    panel.position.set(side * 0.0102, 0, -0.0012);
    panel.rotation.x = 0.28;
    probeGrp.add(panel);
  }
  root.add(probeGrp);

  // Subtle amber optical scanner rings
  const ring1 = new THREE.Group();
  ring1.name = 'ring1';
  const r1 = new THREE.Mesh(GEO.covertRing1, MAT.covertRing);
  r1.rotation.x = Math.PI * 0.5;
  ring1.add(r1);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 0.5;
    const pip = new THREE.Mesh(GEO.droneStrobe, MAT.droneStrobeAmber);
    pip.scale.setScalar(0.9);
    pip.position.set(Math.cos(a) * 0.0148, 0, Math.sin(a) * 0.0148);
    ring1.add(pip);
  }
  root.add(ring1);

  const ring2 = new THREE.Mesh(GEO.covertRing2, MAT.covertRing);
  ring2.name = 'ring2';
  ring2.rotation.x = Math.PI * 0.5;
  root.add(ring2);

  const glow = new THREE.Sprite(MAT.spriteCovertGlow);
  glow.name = 'glow';
  glow.scale.setScalar(0.019);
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
// PATRIOT PAC-3 HIT-TO-KILL SAM INTERCEPTOR MISSILE
// ============================================================================
export function createInterceptorMesh() {
  const root = new THREE.Group();

  // Ultra-slim matte off-white/grey dart fuselage
  const body = new THREE.Mesh(GEO.samBody, MAT.samWhite);
  body.rotation.x = Math.PI * 0.5;
  root.add(body);

  // Dark radar seeker collar + aft thruster collar
  const seekerBand = new THREE.Mesh(GEO.samBand, MAT.samSeekerDark);
  seekerBand.rotation.x = Math.PI * 0.5;
  seekerBand.position.z = 0.0076;
  root.add(seekerBand);

  const aftBand = new THREE.Mesh(GEO.samBand, MAT.samSeekerDark);
  aftBand.rotation.x = Math.PI * 0.5;
  aftBand.position.z = -0.0072;
  root.add(aftBand);

  // Slender ogive radome nosecone
  const nose = new THREE.Mesh(GEO.samOgive, MAT.samWhite);
  nose.position.z = 0.0082;
  root.add(nose);

  // 4 razor-thin cropped tail stabilizer fins
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(GEO.samFin, MAT.samFin);
    const angle = i * Math.PI * 0.5 + Math.PI * 0.25;
    fin.rotation.z = angle;
    fin.position.set(
      -Math.sin(angle) * 0.0011,
      Math.cos(angle) * 0.0011,
      -0.0066
    );
    root.add(fin);
  }

  // Crisp hot white-cyan thruster wake
  const flame = new THREE.Group();
  flame.name = 'flame';
  flame.position.z = -0.0086;
  const fOuter = new THREE.Mesh(GEO.samFlameOuter, MAT.samFlameOuter);
  const fCore = new THREE.Mesh(GEO.samFlameCore, MAT.samFlameCore);
  flame.add(fOuter, fCore);
  root.add(flame);

  const glow = new THREE.Sprite(MAT.spriteSamGlow);
  glow.name = 'glow';
  glow.position.z = -0.0094;
  glow.scale.setScalar(0.015);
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
    const flick = 0.86 + 0.22 * Math.sin(clockTime * 52 + s) + 0.12 * Math.sin(clockTime * 93 + s * 1.7);
    const rad = 0.93 + 0.10 * Math.sin(clockTime * 65 + s);
    if (ud.flame) {
      ud.flame.scale.set(rad, rad, flick);
    }
    if (ud.innerFlame) {
      const coreF = 0.90 + 0.20 * Math.sin(clockTime * 79 + s * 2.1);
      ud.innerFlame.scale.set(1, 1, coreF);
    }
    if (ud.diamonds) {
      for (let i = 0; i < ud.diamonds.length; i++) {
        const pulse = (1.0 - i * 0.22) * (0.85 + 0.28 * Math.sin(clockTime * 84 + s + i * 1.9));
        ud.diamonds[i].scale.setScalar(pulse);
      }
    }
    if (ud.glow) {
      ud.glow.scale.setScalar(0.022 + flick * 0.008);
    }
    if (ud.bodyGrp) {
      // Heavy realistic slow roll stabilization
      ud.bodyGrp.rotation.z = clockTime * 0.65;
    }
    return;
  }

  if (wid === 'hypersonic') {
    const s = ud.seed || 0;
    const flick = 0.90 + 0.24 * Math.sin(clockTime * 68 + s) + 0.14 * Math.sin(clockTime * 116 + s);
    if (ud.flame) {
      ud.flame.scale.set(
        0.96 + 0.10 * Math.sin(clockTime * 73 + s),
        0.96 + 0.10 * Math.cos(clockTime * 69 + s),
        flick
      );
    }
    if (ud.plasma) {
      const heat = 0.92 + 0.15 * Math.sin(clockTime * 56 + s) + 0.10 * Math.sin(progressT * Math.PI);
      const radial = 0.95 + 0.08 * Math.cos(clockTime * 82 + s);
      ud.plasma.scale.set(radial, radial, heat);
    }
    if (ud.glow) {
      ud.glow.scale.setScalar(0.026 + flick * 0.009);
    }
    if (ud.noseGlow) {
      ud.noseGlow.scale.setScalar(0.014 + 0.005 * Math.sin(clockTime * 62 + s));
    }
    return;
  }

  if (wid === 'jets') {
    if (ud.squadGrp) {
      ud.squadGrp.rotation.z = Math.sin(progressT * Math.PI * 2) * 0.30;
    }
    const jets = ud.jets;
    if (jets) {
      for (let i = 0; i < jets.length; i++) {
        const j = jets[i];
        const ph = j.userData.phase;
        j.rotation.z = Math.sin(clockTime * 3.4 + ph) * 0.07;
        const pulse = 0.86 + 0.28 * Math.sin(clockTime * 58 + ph) + 0.11 * Math.sin(clockTime * 96 + ph);
        j.userData.afterburner.scale.set(1, 1, pulse);
        j.userData.glow.scale.setScalar(0.010 + pulse * 0.0038);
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
        // Heavy suspension track rumble
        t.position.y = Math.abs(Math.sin(clockTime * 18 + fp * 12)) * 0.00038;
        // Sharp staggered 120mm cannon fire bursts with snappy recoil
        const cycle = (clockTime * 1.75 + fp) % 1;
        const muzzle = t.userData.muzzle;
        const barrel = t.userData.barrelGrp;
        if (cycle < 0.09) {
          const intensity = 1 - cycle / 0.09;
          muzzle.visible = true;
          muzzle.scale.setScalar(0.0065 + intensity * 0.0085 + 0.0018 * Math.sin(clockTime * 130));
          barrel.position.z = 0.0038 - intensity * 0.0016;
        } else {
          muzzle.visible = false;
          const recover = Math.min(1, (cycle - 0.09) / 0.24);
          barrel.position.z = 0.0038 - (1 - recover) * 0.00055;
        }
      }
    }
    return;
  }

  if (wid === 'drones') {
    const drones = ud.drones;
    if (drones) {
      // Tighten coordinated tactical formation smoothly into terminal dive
      const clampedT = Math.min(1, Math.max(0, progressT));
      const tighten = 1.0 - clampedT * 0.48;
      const divePitch = clampedT * 0.18;
      for (let i = 0; i < drones.length; i++) {
        const d = drones[i];
        const du = d.userData;
        const w = clockTime * 5.8 + du.phase;
        const sw = Math.sin(w);
        const cw = Math.cos(w);

        d.position.set(
          (du.bx + cw * du.ampX) * tighten,
          (du.by + Math.sin(w * 1.6 + du.phase) * du.ampY) * tighten,
          du.bz * tighten + sw * 0.0018
        );
        d.rotation.z = -cw * 0.36;
        d.rotation.y = sw * 0.14;
        d.rotation.x = divePitch;

        // Spin rear pusher-propeller glint
        du.prop.rotation.z = clockTime * 42 + du.phase;

        // Subtle tactical strobe blink
        const strobePulse = Math.sin(clockTime * 11 + du.phase * 2.5) > 0.35 ? 1.0 : 0.25;
        du.strobeGlow.scale.setScalar(0.0022 + strobePulse * 0.0020);
      }
    }
    return;
  }

  if (wid === 'cyber') {
    if (ud.ring1) {
      ud.ring1.rotation.y = clockTime * 2.2;
      const s1 = 0.96 + 0.06 * Math.sin(clockTime * 4.8);
      ud.ring1.scale.setScalar(s1);
    }
    if (ud.ring2) {
      ud.ring2.rotation.y = -clockTime * 3.8;
      ud.ring2.rotation.x = 0.38 + Math.sin(clockTime * 1.9) * 0.32;
    }
    if (ud.core) {
      ud.core.rotation.y = clockTime * 3.2;
      ud.core.rotation.x = clockTime * 2.0;
      ud.core.scale.setScalar(0.92 + 0.12 * Math.sin(clockTime * 8.5));
    }
    if (ud.cage) {
      ud.cage.rotation.y = -clockTime * 1.9;
      ud.cage.rotation.z = clockTime * 1.4;
    }
    if (ud.beamGrp) {
      const bs = 0.92 + 0.12 * Math.sin(clockTime * 14);
      ud.beamGrp.scale.set(bs, 1, bs);
    }
    if (ud.glow) {
      ud.glow.scale.setScalar(0.026 + 0.007 * Math.sin(clockTime * 9.5));
    }
    return;
  }

  if (wid === 'covert') {
    if (ud.probeGrp) {
      // Slow orbital attitude stabilization roll
      ud.probeGrp.rotation.z = Math.sin(clockTime * 0.9) * 0.22;
    }
    if (ud.ring1) {
      ud.ring1.rotation.y = clockTime * 2.1;
      const p = 0.90 + 0.18 * Math.sin(clockTime * 4.6);
      ud.ring1.scale.setScalar(p);
    }
    if (ud.ring2) {
      ud.ring2.rotation.z = -clockTime * 2.8;
      ud.ring2.rotation.x = Math.PI * 0.5 + Math.sin(clockTime * 2.4) * 0.32;
    }
    if (ud.glow) {
      ud.glow.scale.setScalar(0.016 + 0.005 * Math.sin(clockTime * 5.8));
    }
  }
}

// ============================================================================
// POOLED CINEMATIC MILITARY EXPLOSION MANAGER (Zero Dynamic Lights, Zero Allocs)
// ============================================================================
const MAX_SPARKS = 18;
const SMOKE_PUFF_COUNT = 6;
const _yAxis = new THREE.Vector3(0, 1, 0);
const _upTmp = new THREE.Vector3();

const STYLE_CONFIG = {
  small: {
    dur: 0.78,
    shock1Max: 2.3,
    shock2Max: 1.65,
    fireMax: 0.85,
    flashMax: 0.090,
    smokeMax: 0.044,
    smokeRise: 0.026,
    smokeRingMax: 2.1,
    hasSmoke: true,
    sparkCount: 10,
    sparkSpeed: 0.088,
    sparkUp: 0.068,
    gravity: 0.16,
    defaultColor: 0xf97316
  },
  medium: {
    dur: 1.12,
    shock1Max: 3.6,
    shock2Max: 2.5,
    fireMax: 1.32,
    flashMax: 0.140,
    smokeMax: 0.068,
    smokeRise: 0.042,
    smokeRingMax: 3.1,
    hasSmoke: true,
    sparkCount: 14,
    sparkSpeed: 0.118,
    sparkUp: 0.098,
    gravity: 0.17,
    defaultColor: 0xf97316
  },
  big: {
    dur: 1.55,
    shock1Max: 5.9,
    shock2Max: 4.1,
    fireMax: 2.05,
    flashMax: 0.225,
    smokeMax: 0.105,
    smokeRise: 0.068,
    smokeRingMax: 4.8,
    hasSmoke: true,
    sparkCount: 18,
    sparkSpeed: 0.168,
    sparkUp: 0.148,
    gravity: 0.18,
    defaultColor: 0xf97316
  },
  emp: {
    dur: 1.18,
    shock1Max: 5.6,
    shock2Max: 4.0,
    fireMax: 1.28,
    flashMax: 0.165,
    smokeMax: 0,
    smokeRise: 0,
    smokeRingMax: 0,
    hasSmoke: false,
    sparkCount: 12,
    sparkSpeed: 0.125,
    sparkUp: 0.085,
    gravity: 0.09,
    defaultColor: 0x38bdf8
  },
  capture: {
    dur: 1.55,
    shock1Max: 5.0,
    shock2Max: 3.3,
    fireMax: 1.10,
    flashMax: 0.155,
    smokeMax: 0,
    smokeRise: 0,
    smokeRingMax: 0,
    hasSmoke: false,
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

    // 1. Expanding atmospheric shockwave rings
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

    const shock3Mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const shock3 = new THREE.Mesh(GEO.expEmpRing, shock3Mat);
    grp.add(shock3);

    // 2. Layered dark soot base cloud ring (normal alpha blending for gritty contrast)
    const smokeBaseMat = new THREE.MeshBasicMaterial({
      color: 0x181b21, transparent: true, opacity: 0,
      depthWrite: false
    });
    const smokeRing = new THREE.Mesh(GEO.expSmokeRing, smokeBaseMat);
    grp.add(smokeRing);

    // 3. Billowing rising dark smoke cloud puffs around & above the fireball
    const smokePuffMat = new THREE.SpriteMaterial({
      map: SMOKE_TEX, color: 0x1e222a, transparent: true, opacity: 0,
      depthWrite: false
    });
    const smokePuffs = [];
    for (let i = 0; i < SMOKE_PUFF_COUNT; i++) {
      const puff = new THREE.Sprite(smokePuffMat);
      puff.userData.dirX = 0;
      puff.userData.dirZ = 0;
      puff.userData.riseMul = 1;
      puff.userData.sizeMul = 1;
      puff.userData.isCap = i === 0;
      grp.add(puff);
      smokePuffs.push(puff);
    }

    // 4. Incandescent fiery orange core + white-hot inner plasma core
    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.92,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const fireball = new THREE.Mesh(GEO.expFireball, fireMat);
    grp.add(fireball);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb, transparent: true, opacity: 0.98,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const core = new THREE.Mesh(GEO.expCore, coreMat);
    grp.add(core);

    // 5. Blinding optical flash billboard sprite (replaces dynamic lights cleanly)
    const flashMat = new THREE.SpriteMaterial({
      map: FLASH_TEX, color: 0xfffbeb, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const flash = new THREE.Sprite(flashMat);
    flash.position.y = 0.011;
    grp.add(flash);

    // 6. Capture beacon vertical light pillar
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

    // 7. Pooled hot shrapnel / ballistic spark debris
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
      sp.userData.spin = 5 + Math.random() * 9;
      grp.add(sp);
      sparks.push(sp);
    }

    return {
      grp,
      shock1, shock1Mat,
      shock2, shock2Mat,
      shock3, shock3Mat,
      smokeRing, smokeBaseMat,
      smokePuffs, smokePuffMat,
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

    // Position and align +Y to radial surface normal (zero allocations)
    slot.grp.position.copy(posVec3);
    _upTmp.copy(posVec3).normalize();
    slot.grp.quaternion.setFromUnitVectors(_yAxis, _upTmp);
    slot.grp.visible = true;

    // Shockwaves (subtle warm overpressure ring for kinetic hits; tactical color for EMP/capture)
    const shockTint = cfg.hasSmoke ? 0xfdba74 : baseColor;
    slot.shock1Mat.color.setHex(shockTint);
    slot.shock1Mat.opacity = 0.85;
    slot.shock1.position.y = 0.002;
    slot.shock1.scale.setScalar(0.32);
    slot.shock1.visible = true;

    slot.shock2Mat.color.setHex(
      resolvedStyle === 'emp' ? 0x7dd3fc : resolvedStyle === 'capture' ? 0x6ee7b7 : baseColor
    );
    slot.shock2Mat.opacity = 0;
    slot.shock2.position.y = 0.003;
    slot.shock2.scale.setScalar(0.24);
    slot.shock2.visible = true;

    const useRing3 = resolvedStyle === 'emp' || resolvedStyle === 'big';
    slot.shock3.visible = useRing3;
    slot.shock3Mat.color.setHex(resolvedStyle === 'emp' ? 0xe0f2fe : 0xfed7aa);
    slot.shock3Mat.opacity = 0;
    slot.shock3.position.y = 0.004;
    slot.shock3.scale.setScalar(0.2);

    // Layered dark smoke cloud ring + billowing soot puffs
    slot.smokeRing.visible = cfg.hasSmoke;
    slot.smokeBaseMat.opacity = 0;
    slot.smokeRing.position.y = 0.003;
    slot.smokeRing.scale.set(0.35, 0.4, 0.35);

    slot.smokePuffMat.opacity = 0;
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < SMOKE_PUFF_COUNT; i++) {
      const puff = slot.smokePuffs[i];
      puff.visible = cfg.hasSmoke;
      if (cfg.hasSmoke) {
        if (i === 0) {
          // Central rising mushroom soot cap
          puff.userData.dirX = (Math.random() - 0.5) * 0.004;
          puff.userData.dirZ = (Math.random() - 0.5) * 0.004;
          puff.userData.riseMul = 1.25;
          puff.userData.sizeMul = 1.22;
        } else {
          // 5 surrounding lower-mid billowing soot lobes
          const a = baseAngle + ((i - 1) / (SMOKE_PUFF_COUNT - 1)) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
          const radialDist = cfg.smokeMax * (0.28 + Math.random() * 0.22);
          puff.userData.dirX = Math.cos(a) * radialDist;
          puff.userData.dirZ = Math.sin(a) * radialDist;
          puff.userData.riseMul = 0.52 + Math.random() * 0.38;
          puff.userData.sizeMul = 0.78 + Math.random() * 0.32;
        }
        puff.position.set(0, 0.005, 0);
        puff.scale.setScalar(cfg.smokeMax * 0.25);
      }
    }

    // Incandescent core fireball + white-hot inner plasma core
    slot.fireMat.color.setHex(cfg.hasSmoke ? 0xf97316 : baseColor);
    slot.fireMat.opacity = 0.92;
    slot.fireball.scale.setScalar(0.2);
    slot.fireball.position.y = 0.006;
    slot.fireball.visible = resolvedStyle !== 'capture';

    slot.coreMat.color.setHex(
      resolvedStyle === 'emp' ? 0xe0f2fe : resolvedStyle === 'capture' ? 0xd1fae5 : 0xfffbeb
    );
    slot.coreMat.opacity = 0.98;
    slot.core.scale.setScalar(0.28);
    slot.core.position.y = 0.006;
    slot.core.visible = true;

    slot.flashMat.color.setHex(cfg.hasSmoke ? 0xfff7ed : baseColor);
    slot.flashMat.opacity = 1;
    slot.flash.scale.setScalar(cfg.flashMax * 0.42);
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

    // Initialize flying hot ballistic sparks / shrapnel
    slot.sparkMat.color.setHex(
      resolvedStyle === 'emp' ? 0x7dd3fc : resolvedStyle === 'capture' ? 0x6ee7b7 : 0xfde68a
    );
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
      slot.shock1.scale.setScalar(0.42 + easeOut * cfg.shock1Max);
      slot.shock1Mat.opacity = Math.max(0, (1 - t * 1.15) * 0.82);

      // 2. Staggered secondary inner shockwave ring
      const t2 = Math.max(0, (t - 0.09) / 0.91);
      if (t2 > 0) {
        const e2 = 1 - (1 - t2) * (1 - t2);
        slot.shock2.scale.setScalar(0.30 + e2 * cfg.shock2Max);
        slot.shock2Mat.opacity = Math.max(0, (1 - t2 * 1.12) * 0.76);
        if (slot.style === 'emp') {
          slot.shock2.position.y = 0.003 + e2 * 0.018;
        }
      } else {
        slot.shock2Mat.opacity = 0;
      }

      // 3. Stacked 3rd ring (EMP wave tier 3 / Big blast upper shock)
      if (slot.shock3.visible) {
        const t3 = Math.max(0, (t - 0.20) / 0.80);
        if (t3 > 0) {
          const e3 = 1 - (1 - t3) * (1 - t3);
          slot.shock3.scale.setScalar(0.26 + e3 * cfg.shock1Max * 0.82);
          slot.shock3Mat.opacity = Math.max(0, (1 - t3 * 1.1) * 0.72);
          slot.shock3.position.y = slot.style === 'emp'
            ? 0.005 + e3 * 0.036
            : 0.006 + e3 * 0.016;
        } else {
          slot.shock3Mat.opacity = 0;
        }
      }

      // 4. Layered dark smoke cloud ring & rising billowing soot puffs
      if (cfg.hasSmoke) {
        const smokeIn = Math.min(1, Math.max(0, (t - 0.04) / 0.18));
        const smokeOut = t < 0.42 ? 1 : Math.max(0, 1 - (t - 0.42) / 0.58);
        const smokeAlpha = smokeIn * smokeOut * smokeOut;

        const rSpread = 0.42 + easeOut * cfg.smokeRingMax;
        slot.smokeRing.scale.set(rSpread, 0.5 + easeOut * 1.35, rSpread);
        slot.smokeRing.position.y = 0.003 + easeOut * cfg.smokeRise * 0.32;
        slot.smokeBaseMat.opacity = smokeAlpha * 0.62;

        slot.smokePuffMat.opacity = smokeAlpha * 0.78;
        for (let p = 0; p < SMOKE_PUFF_COUNT; p++) {
          const puff = slot.smokePuffs[p];
          const pu = puff.userData;
          const drift = easeOutCube;
          puff.position.set(
            pu.dirX * (0.35 + drift * 1.15),
            0.005 + easeOut * cfg.smokeRise * pu.riseMul,
            pu.dirZ * (0.35 + drift * 1.15)
          );
          const sc = cfg.smokeMax * pu.sizeMul * (0.36 + easeOut * 0.92);
          puff.scale.setScalar(sc);
        }
      }

      // 5. Incandescent fireball core & white-hot inner plasma core
      if (slot.fireball.visible) {
        const fireArc = Math.sin(Math.min(1, t * 1.65) * Math.PI);
        slot.fireball.scale.setScalar(Math.max(0.01, cfg.fireMax * fireArc));
        slot.fireball.position.y = 0.006 + easeOut * (cfg.hasSmoke ? cfg.smokeRise * 0.35 : 0.008);
        slot.fireball.rotation.y += safeDt * 1.9;
        slot.fireMat.opacity = Math.max(0, 1 - t * 1.55);
      }

      const coreFade = Math.max(0, 1 - t * 2.5);
      slot.core.scale.setScalar(Math.max(0.01, cfg.fireMax * 0.62 * (0.38 + easeOutCube * 0.85)));
      slot.coreMat.opacity = coreFade;

      // 6. Blinding white-hot flash billboard sprite (peaks swiftly then cools)
      const flashPeak = t < 0.09 ? (t / 0.09) : Math.max(0, 1 - (t - 0.09) / 0.56);
      slot.flash.scale.setScalar(cfg.flashMax * (0.42 + easeOutCube * 0.72));
      slot.flashMat.opacity = flashPeak * flashPeak * 0.98;

      // 7. Capture triumphant emerald beacon pillar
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

      // 8. Hot ballistic spark debris with gravity arc
      slot.sparkMat.opacity = Math.max(0, 1 - t * 1.15);
      const grav = cfg.gravity;
      for (let j = 0; j < slot.activeSparks; j++) {
        const sp = slot.sparks[j];
        sp.position.x += sp.userData.vx * safeDt;
        sp.position.y += sp.userData.vy * safeDt;
        sp.position.z += sp.userData.vz * safeDt;
        sp.userData.vy -= grav * safeDt;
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
      slot.smokeBaseMat.dispose();
      slot.smokePuffMat.dispose();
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
