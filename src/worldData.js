import * as THREE from 'three';
import { feature, merge } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';

export const DEG = Math.PI / 180;

// Exact Three.js SphereGeometry coordinate convention:
// u = (lon + 180) / 360, v = (lat + 90) / 180
export function latLonToVec3(lat, lon, r = 1) {
  const phi = lat * DEG;
  const lam = lon * DEG;
  const cp = Math.cos(phi);
  return new THREE.Vector3(
    r * cp * Math.cos(lam),
    r * Math.sin(phi),
    -r * cp * Math.sin(lam)
  );
}

export function vec3ToLatLon(v) {
  const n = v.clone().normalize();
  const lat = Math.asin(THREE.MathUtils.clamp(n.y, -1, 1)) / DEG;
  const lon = Math.atan2(-n.z, n.x) / DEG;
  return { lat, lon };
}

export function greatCircleDeg(v1, v2) {
  return Math.acos(THREE.MathUtils.clamp(v1.clone().normalize().dot(v2.clone().normalize()), -1, 1)) / DEG;
}

export const SUPERPOWERS = new Set(['840', '156', '643', '356']);
export const REGIONAL_POWERS = new Set([
  '504', '012', '818', '682', '792', '364', '250', '276', '826', '724', '380', '616', '804',
  '124', '484', '076', '032', '392', '410', '036', '360', '586', '566', '710', '704', '398', '752', '578'
]);

export const STARTING_BLOCS = {
  ATLANTIC: ['840', '124', '304', '826', '250', '276', '724', '380', '616', '578', '752', '246', '528', '056', '620', '300', '208', '203', '642', '352'],
  EURASIAN: ['643', '112', '398', '364', '760'],
  MAGHREB:  ['504', '012', '788', '818', '682', '784', '400'],
  PACIFIC:  ['392', '410', '036', '554', '608'],
  SOUTHERN: ['076', '032', '170', '604', '152', '858']
};

export const BLOC_LABELS = {
  ATLANTIC: 'Atlantic Pact',
  EURASIAN: 'Eurasian Accord',
  MAGHREB:  'Arab-Maghreb',
  PACIFIC:  'Pacific Shield',
  SOUTHERN: 'Southern Union',
  NONE:     'Non-Aligned'
};

const COUNTRY_TO_BLOC = {};
for (const [bloc, ids] of Object.entries(STARTING_BLOCS)) {
  for (const id of ids) COUNTRY_TO_BLOC[id] = bloc;
}

const SHORT_NAMES = {
  'United States of America': 'United States',
  'Dem. Rep. Congo': 'DR Congo',
  'Central African Rep.': 'Central Africa',
  'S. Sudan': 'South Sudan',
  'Bosnia and Herz.': 'Bosnia',
  'Dominican Rep.': 'Dominican Rep.',
  'Falkland Is.': 'Falklands',
  'Solomon Is.': 'Solomon Is.',
  'Fr. S. Antarctic Lands': 'S. Islands',
  'N. Cyprus': 'Cyprus',
  'United Arab Emirates': 'UAE'
};

const CENTROID_OVERRIDES = {
  '840': [-98, 39],
  '124': [-104, 57],
  '643': [90, 62],
  '504': [-8.2, 30.2],
  '250': [2.4, 46.6],
  '392': [138.2, 36.2],
  '360': [114.5, -1.5],
  '152': [-70.8, -34.5],
  '578': [10.0, 62.0],
  '826': [-2.2, 54.0],
  '380': [12.5, 42.5],
  '458': [102.0, 4.0],
  '156': [104.0, 35.5],
  '076': [-52.0, -11.0],
  '036': [134.0, -25.0],
  '356': [79.0, 22.0],
  '724': [-3.7, 40.3],
  '792': [35.0, 39.0],
  '682': [45.0, 24.0],
  '818': [30.5, 26.8],
  '012': [2.6, 28.0]
};

// Natural Earth satellite-inspired terrain tones based on latitude & index
function naturalTerrainColor(lat, lon, idx) {
  const absLat = Math.abs(lat);
  const v = ((idx * 37) % 19) - 9; // subtle country-to-country distinction
  if (absLat > 66) return [158 + v, 174 + v, 186 + v]; // Arctic tundra/ice
  // Sahara / Arabian / Outback deserts
  const inSahara = lat > 15 && lat < 33 && lon > -17 && lon < 60;
  const inOutback = lat < -16 && lat > -32 && lon > 114 && lon < 146;
  if (inSahara || inOutback) return [154 + v, 134 + v, 96 + v];
  // Equatorial rainforests
  if (absLat < 13) return [64 + v, 114 + v, 76 + v];
  // Temperate forests & plains
  return [82 + v, 118 + v, 86 + v];
}

function drawGeometryPath(ctx, geom, W, H) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys) {
    for (const ring of poly) {
      if (ring.length < 3) continue;
      // Split stroke/fill cleanly if a ring jumps across the +/-180 dateline
      let prevLon = ring[0][0];
      let hasWrap = false;
      for (let i = 1; i < ring.length; i++) {
        if (Math.abs(ring[i][0] - prevLon) > 180) { hasWrap = true; break; }
        prevLon = ring[i][0];
      }
      if (hasWrap) {
        // Shift negative wrap longitudes near -180 to +180 so eastern Russia draws seamlessly
        ctx.moveTo(((ring[0][0] < -150 ? 180 : ring[0][0]) + 180) / 360 * W, (90 - ring[0][1]) / 180 * H);
        for (let i = 1; i < ring.length; i++) {
          const lo = ring[i][0] < -150 ? 180 : ring[i][0];
          ctx.lineTo((lo + 180) / 360 * W, (90 - ring[i][1]) / 180 * H);
        }
        ctx.closePath();
      } else {
        ctx.moveTo((ring[0][0] + 180) / 360 * W, (90 - ring[0][1]) / 180 * H);
        for (let i = 1; i < ring.length; i++) {
          ctx.lineTo((ring[i][0] + 180) / 360 * W, (90 - ring[i][1]) / 180 * H);
        }
        ctx.closePath();
      }
    }
  }
}

function computeCentroidAndArea(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  let bestArea = -1;
  let bestLon = 0;
  let bestLat = 0;
  let totalArea = 0;

  for (const poly of polys) {
    const ring = poly[0];
    if (!ring || ring.length < 3) continue;
    let hasWrap = false;
    for (let i = 1; i < ring.length; i++) {
      if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) { hasWrap = true; break; }
    }
    let area = 0, cx = 0, cy = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const ax = hasWrap && a[0] < -150 ? 180 : a[0];
      const bx = hasWrap && b[0] < -150 ? 180 : b[0];
      const cross = ax * b[1] - bx * a[1];
      area += cross;
      cx += (ax + bx) * cross;
      cy += (a[1] + b[1]) * cross;
    }
    const absA = Math.abs(area) * 0.5;
    totalArea += absA;
    if (absA > bestArea && Math.abs(area) > 1e-6) {
      bestArea = absA;
      bestLon = cx / (3 * area);
      bestLat = cy / (3 * area);
    }
  }
  return { lon: THREE.MathUtils.clamp(bestLon, -179, 179), lat: THREE.MathUtils.clamp(bestLat, -82, 82), area: totalArea };
}

export function buildWorldData() {
  const geoms = worldAtlas.objects.countries.geometries;
  const gMar = geoms.find(g => String(g.id) === '504');
  const gWs  = geoms.find(g => String(g.id) === '732');
  const mergedMoroccoGeom = (gMar && gWs) ? merge(worldAtlas, [gMar, gWs]) : null;

  const fc = feature(worldAtlas, worldAtlas.objects.countries);
  const countries = [];
  const byId = {};

  let idx = 0;
  for (const f of fc.features) {
    const id = String(f.id ?? '');
    const rawName = f.properties?.name || id;
    if (id === '010' || id === '732' || rawName === 'Antarctica') continue;

    const geom = (id === '504' && mergedMoroccoGeom) ? mergedMoroccoGeom : f.geometry;
    if (!geom) continue;

    const name = SHORT_NAMES[rawName] || rawName;
    const { lon, lat, area } = computeCentroidAndArea(geom);
    const ov = CENTROID_OVERRIDES[id];
    const cLon = ov ? ov[0] : lon;
    const cLat = ov ? ov[1] : lat;
    const centerVec = latLonToVec3(cLat, cLon, 1.0);
    const tier = SUPERPOWERS.has(id) ? 3 : REGIONAL_POWERS.has(id) ? 2 : 1;
    const bloc = COUNTRY_TO_BLOC[id] || 'NONE';
    const baseRgb = naturalTerrainColor(cLat, cLon, idx);

    const country = {
      index: idx, // 0..N-1
      id,
      name,
      tier,
      bloc,
      geom,
      cLon,
      cLat,
      area,
      centerVec,
      baseRgb
    };
    countries.push(country);
    byId[id] = country;
    idx++;
  }

  // 1. Build 2048x1024 exact O(1) Country ID Lookup Canvas
  const ID_W = 2048, ID_H = 1024;
  const idCanvas = document.createElement('canvas');
  idCanvas.width = ID_W;
  idCanvas.height = ID_H;
  const idCtx = idCanvas.getContext('2d', { willReadFrequently: true });
  idCtx.imageSmoothingEnabled = false;
  idCtx.fillStyle = '#000000';
  idCtx.fillRect(0, 0, ID_W, ID_H);

  for (const c of countries) {
    const code = c.index + 1;
    idCtx.fillStyle = `rgb(${code & 255}, ${(code >> 8) & 255}, 0)`;
    idCtx.beginPath();
    drawGeometryPath(idCtx, c.geom, ID_W, ID_H);
    idCtx.fill();
  }
  const idPixels = idCtx.getImageData(0, 0, ID_W, ID_H).data;

  function pickCountryByUV(u, v) {
    const px = THREE.MathUtils.clamp(Math.floor(u * ID_W), 0, ID_W - 1);
    const py = THREE.MathUtils.clamp(Math.floor((1 - v) * ID_H), 0, ID_H - 1);
    const off = (py * ID_W + px) * 4;
    const code = idPixels[off] + (idPixels[off + 1] << 8);
    if (code > 0 && code <= countries.length) return countries[code - 1].id;
    // Small search radius (6px) for narrow islands/coastlines on finger tap
    for (let rad = 2; rad <= 7; rad += 2) {
      for (const [dx, dy] of [[rad,0],[-rad,0],[0,rad],[0,-rad],[rad,rad],[-rad,-rad],[rad,-rad],[-rad,rad]]) {
        const nx = (px + dx + ID_W) % ID_W;
        const ny = THREE.MathUtils.clamp(py + dy, 0, ID_H - 1);
        const o2 = (ny * ID_W + nx) * 4;
        const c2 = idPixels[o2] + (idPixels[o2 + 1] << 8);
        if (c2 > 0 && c2 <= countries.length) return countries[c2 - 1].id;
      }
    }
    return null;
  }

  // 2. Build Base Ocean + Relief Bump + Specular Roughness Maps (Real 3D lighting!)
  const TEX_W = 2048, TEX_H = 1024; // Crisp 2K (fast dynamic updates on mobile GPUs!)
  const oceanBaseCanvas = document.createElement('canvas');
  oceanBaseCanvas.width = TEX_W;
  oceanBaseCanvas.height = TEX_H;
  const oCtx = oceanBaseCanvas.getContext('2d');

  // Deep realistic ocean bathymetry gradient
  const grad = oCtx.createLinearGradient(0, 0, 0, TEX_H);
  grad.addColorStop(0.0, '#091f38');
  grad.addColorStop(0.18, '#082546');
  grad.addColorStop(0.5, '#0a335c');
  grad.addColorStop(0.82, '#082546');
  grad.addColorStop(1.0, '#071a30');
  oCtx.fillStyle = grad;
  oCtx.fillRect(0, 0, TEX_W, TEX_H);

  // Subtle tactical lat/lon grid in the ocean
  oCtx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  oCtx.lineWidth = 1;
  for (let lon = -150; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * TEX_W;
    oCtx.beginPath(); oCtx.moveTo(x, 0); oCtx.lineTo(x, TEX_H); oCtx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * TEX_H;
    oCtx.beginPath(); oCtx.moveTo(0, y); oCtx.lineTo(TEX_W, y); oCtx.stroke();
  }

  // Turquoise continental shelf coastal glow around all continents!
  oCtx.save();
  oCtx.shadowColor = 'rgba(14, 165, 233, 0.42)';
  oCtx.shadowBlur = 14;
  oCtx.fillStyle = '#0d3b66';
  for (const c of countries) {
    oCtx.beginPath();
    drawGeometryPath(oCtx, c.geom, TEX_W, TEX_H);
    oCtx.fill();
  }
  oCtx.restore();

  // Bump + Roughness canvases (land raised + matte, oceans low + shimmering!)
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 1024; bumpCanvas.height = 512;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#141414';
  bCtx.fillRect(0, 0, 1024, 512);
  bCtx.fillStyle = '#c8c8c8';
  for (const c of countries) {
    bCtx.beginPath();
    drawGeometryPath(bCtx, c.geom, 1024, 512);
    bCtx.fill();
  }

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 1024; roughCanvas.height = 512;
  const rCtx = roughCanvas.getContext('2d');
  rCtx.fillStyle = '#525252'; // Glossy ocean sunlight glint!
  rCtx.fillRect(0, 0, 1024, 512);
  rCtx.fillStyle = '#d8d8d8'; // Matte textured land
  for (const c of countries) {
    rCtx.beginPath();
    drawGeometryPath(rCtx, c.geom, 1024, 512);
    rCtx.fill();
  }

  // Dynamic Albedo Canvas painted whenever political state or selection changes
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = TEX_W;
  albedoCanvas.height = TEX_H;
  const aCtx = albedoCanvas.getContext('2d');

  // Procedural Soft 3D Cloud Layer Texture
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = 1024; cloudCanvas.height = 512;
  const cCtx = cloudCanvas.getContext('2d');
  cCtx.clearRect(0, 0, 1024, 512);
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 1024;
    const y = 30 + Math.random() * 452;
    const rx = 18 + Math.random() * 68;
    const ry = 6 + Math.random() * 20;
    const g = cCtx.createRadialGradient(x, y, 2, x, y, rx);
    g.addColorStop(0, 'rgba(255,255,255,0.22)');
    g.addColorStop(0.55, 'rgba(220,238,255,0.09)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    cCtx.save();
    cCtx.translate(x, y);
    cCtx.scale(1, ry / rx);
    cCtx.fillStyle = g;
    cCtx.beginPath();
    cCtx.arc(0, 0, rx, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();
  }

  const albedoTexture = new THREE.CanvasTexture(albedoCanvas);
  albedoTexture.colorSpace = THREE.SRGBColorSpace;
  albedoTexture.anisotropy = 8;

  const bumpTexture = new THREE.CanvasTexture(bumpCanvas);
  const roughTexture = new THREE.CanvasTexture(roughCanvas);
  const cloudTexture = new THREE.CanvasTexture(cloudCanvas);
  cloudTexture.wrapS = THREE.RepeatWrapping;

  function repaintEarthTexture(gameState) {
    aCtx.drawImage(oceanBaseCanvas, 0, 0);
    const pNation = gameState.nations[gameState.playerId];

    for (const c of countries) {
      const runtime = gameState.countries[c.id];
      const ownerId = runtime ? runtime.owner : c.id;
      const isSelected = gameState.selectedId === c.id || (!gameState.started && gameState.playerId === c.id);
      const isHovered  = gameState.hoveredId === c.id;
      const isMine = gameState.started && ownerId === gameState.playerId;
      const isWar  = gameState.started && pNation && pNation.enemies.has(ownerId);
      const isAlly = gameState.started && pNation && pNation.allies.has(ownerId);

      let [r, g, b] = c.baseRgb;
      if (gameState.started) {
        if (isMine)      { r = 24;  g = 178; b = 122; }
        else if (isWar)  { r = 204; g = 46;  b = 54;  }
        else if (isAlly) { r = 26;  g = 138; b = 212; }
        else if (ownerId !== c.id) {
          // Occupied by another AI power — blend toward their color
          const ow = gameState.nations[ownerId];
          if (ow) { r = ow.color[0]; g = ow.color[1]; b = ow.color[2]; }
        }
      } else if (isSelected) {
        r = 28; g = 186; b = 130;
      }

      if (isSelected) { r = Math.min(255, r + 35); g = Math.min(255, g + 35); b = Math.min(255, b + 20); }
      else if (isHovered) { r = Math.min(255, r + 22); g = Math.min(255, g + 22); b = Math.min(255, b + 22); }

      aCtx.fillStyle = `rgb(${r},${g},${b})`;
      aCtx.beginPath();
      drawGeometryPath(aCtx, c.geom, TEX_W, TEX_H);
      aCtx.fill();

      aCtx.strokeStyle = isSelected ? '#fbbf24' :
                         isMine ? 'rgba(167, 243, 208, 0.72)' :
                         isWar ? 'rgba(254, 202, 202, 0.65)' :
                         'rgba(12, 24, 42, 0.55)';
      aCtx.lineWidth = isSelected ? 2.6 : 0.85;
      aCtx.stroke();
    }

    // Re-stroke selected country on top so its gold border never gets covered by neighbors
    const selId = gameState.selectedId || (!gameState.started ? gameState.playerId : null);
    if (selId && byId[selId]) {
      aCtx.save();
      aCtx.strokeStyle = '#fde047';
      aCtx.lineWidth = 3.0;
      aCtx.shadowColor = '#f59e0b';
      aCtx.shadowBlur = 8;
      aCtx.beginPath();
      drawGeometryPath(aCtx, byId[selId].geom, TEX_W, TEX_H);
      aCtx.stroke();
      aCtx.restore();
    }

    albedoTexture.needsUpdate = true;
  }

  return {
    countries,
    byId,
    pickCountryByUV,
    repaintEarthTexture,
    textures: { albedoTexture, bumpTexture, roughTexture, cloudTexture }
  };
}
