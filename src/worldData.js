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

// Natural Earth satellite-inspired terrain tones based on latitude, longitude & index
function naturalTerrainColor(lat, lon, idx) {
  const absLat = Math.abs(lat);
  const v = ((idx * 37) % 17) - 8; // subtle country-to-country distinction
  // Arctic tundra / Greenland / polar ice
  if (absLat > 65 || (lat > 59 && lon > -62 && lon < -18)) {
    return [168 + v, 184 + v, 196 + v];
  }
  // Sahara / Arabian / Iranian / Central Asian / Outback / Atacama deserts
  const inSaharaArabia = lat > 14 && lat < 33 && lon > -17 && lon < 62;
  const inCentralAsiaDesert = lat > 34 && lat < 46 && lon > 52 && lon < 108;
  const inOutback = lat < -16 && lat > -32 && lon > 114 && lon < 146;
  const inAtacama = lat < -14 && lat > -29 && lon > -74 && lon < -66;
  if (inSaharaArabia || inOutback || inAtacama) return [158 + v, 136 + v, 96 + v];
  if (inCentralAsiaDesert) return [134 + v, 126 + v, 96 + v];
  // Equatorial rainforests
  if (absLat < 12) return [56 + v, 108 + v, 70 + v];
  // Boreal northern forests
  if (lat > 52) return [68 + v, 104 + v, 84 + v];
  // Temperate forests & plains
  return [80 + v, 118 + v, 84 + v];
}

// Major world capitals & strategic hubs for subtle glowing city dots: [lon, lat, weight]
const MAJOR_CITIES = [
  [-77.0, 38.9, 1.0], [-74.0, 40.7, 1.0], [-118.2, 34.0, 0.9], [-87.6, 41.9, 0.8],
  [-79.4, 43.7, 0.8], [-99.1, 19.4, 0.9], [-46.6, -23.5, 0.9], [-58.4, -34.6, 0.9],
  [-74.1, 4.7, 0.7],  [-77.0, -12.0, 0.7], [-70.6, -33.4, 0.7],
  [-0.1, 51.5, 1.0],  [2.3, 48.9, 1.0],   [13.4, 52.5, 0.9],   [-3.7, 40.4, 0.9],
  [12.5, 41.9, 0.9],  [4.9, 52.4, 0.7],   [21.0, 52.2, 0.8],   [30.5, 50.4, 0.8],
  [18.1, 59.3, 0.7],  [10.7, 59.9, 0.7],  [23.7, 38.0, 0.7],   [29.0, 41.0, 0.9],
  [37.6, 55.8, 1.0],  [30.3, 59.9, 0.8],  [82.9, 55.0, 0.7],
  [-6.8, 34.0, 0.9],  [-7.6, 33.6, 0.8],  [3.0, 36.8, 0.8],    [10.2, 36.8, 0.7],
  [31.2, 30.0, 0.9],  [46.7, 24.7, 0.9],  [55.3, 25.2, 0.9],   [51.4, 35.7, 0.9],
  [44.4, 33.3, 0.8],  [3.4, 6.5, 0.8],    [15.3, -4.3, 0.7],   [36.8, -1.3, 0.7],
  [38.7, 9.0, 0.7],   [28.0, -26.2, 0.9], [18.4, -33.9, 0.7],
  [77.2, 28.6, 1.0],  [72.9, 19.1, 0.9],  [77.6, 13.0, 0.8],   [67.0, 24.9, 0.8],
  [90.4, 23.8, 0.8],  [116.4, 39.9, 1.0], [121.5, 31.2, 1.0],  [114.2, 22.3, 0.9],
  [106.5, 29.6, 0.8], [139.7, 35.7, 1.0], [135.5, 34.7, 0.8],  [127.0, 37.6, 0.9],
  [121.5, 25.0, 0.8], [100.5, 13.8, 0.8], [106.7, 10.8, 0.8],  [103.8, 1.3, 0.9],
  [106.8, -6.2, 0.9], [121.0, 14.6, 0.8], [151.2, -33.9, 0.9], [145.0, -37.8, 0.8],
  [174.8, -36.8, 0.7],[76.9, 43.2, 0.7],  [32.9, 39.9, 0.8]
];

// Major mountain belts & elevated plateaus: [lon, lat, rxDeg, ryDeg, angleRad, strength]
const MOUNTAIN_BELTS = [
  [86, 31, 16, 6.5, -0.18, 1.0],   // Himalayas & Tibetan Plateau
  [72, 37, 8, 4.5, 0.35, 0.85],    // Pamir / Hindu Kush / Karakoram
  [-70, -18, 4.5, 19, -0.12, 0.95],// Central & Northern Andes
  [-71, -40, 3.2, 13, 0.06, 0.85], // Southern Andes
  [-112, 44, 7.5, 14, -0.32, 0.85],// Rocky Mountains
  [-103, 23, 4.5, 8.5, -0.45, 0.65],// Sierra Madre
  [10, 46.5, 7.5, 2.8, 0.12, 0.8], // European Alps
  [-4, 32.5, 7.5, 2.4, -0.22, 0.72],// Atlas Mountains
  [44, 42.5, 5.5, 2.2, -0.25, 0.72],// Caucasus
  [50, 32.5, 7.0, 3.5, -0.55, 0.72],// Zagros / Iranian Plateau
  [39, 9.0, 5.5, 6.5, 0.15, 0.75], // Ethiopian Highlands
  [35, -3.0, 4.5, 8.0, 0.05, 0.65],// East African Rift
  [60, 60, 3.0, 11.0, 0.08, 0.55], // Ural Mountains
  [14, 64, 4.0, 8.0, 0.42, 0.6],   // Scandinavian Mountains
  [-42, 72, 15, 9.0, 0.0, 0.65],   // Greenland Ice Cap
  [138, 36.5, 3.5, 4.5, 0.5, 0.6], // Japanese Alps
  [102, 30, 6.5, 8.0, 0.15, 0.7]   // Hengduan / Yunnan Highlands
];

// Deep ocean trenches & shallow seas for realistic bathymetry: [lon, lat, rxDeg, ryDeg, angle, type]
const OCEAN_FEATURES = [
  // Deep abyssal trenches & basins
  [146, 18, 5, 16, 0.25, 'trench'],   // Mariana Trench
  [-174, -22, 4.5, 14, 0.15, 'trench'],// Tonga-Kermadec Trench
  [-74, -22, 4, 18, -0.1, 'trench'],  // Peru-Chile Trench
  [108, -10, 14, 4.5, -0.22, 'trench'],// Java Trench
  [154, 45, 12, 4.5, 0.55, 'trench'], // Kuril-Kamchatka Trench
  [-66, 19.5, 9, 3.5, 0.05, 'trench'],// Puerto Rico Trench
  [-145, 10, 32, 22, 0.0, 'abyss'],   // Central Pacific Basin
  [-42, 24, 22, 18, -0.2, 'abyss'],   // North Atlantic Basin
  [-22, -26, 20, 22, 0.1, 'abyss'],   // South Atlantic Basin
  [78, -22, 26, 20, 0.1, 'abyss'],    // Central Indian Basin
  // Shallow turquoise seas & ridges
  [-78, 17, 15, 8, -0.1, 'shallow'],  // Caribbean Sea
  [17, 36, 19, 5, -0.1, 'shallow'],   // Mediterranean Sea
  [114, 12, 11, 13, 0.3, 'shallow'],  // South China Sea
  [124, 32, 9, 8, 0.1, 'shallow'],    // East China / Yellow Sea
  [3, 56, 7, 6, 0.0, 'shallow'],      // North Sea
  [51, 26.5, 5.5, 3, -0.45, 'shallow'],// Persian Gulf
  [148, -17, 13, 9, -0.25, 'shallow'],// Coral Sea / Great Barrier Reef
  [-82, 59, 11, 7, 0.0, 'shallow'],   // Hudson Bay
  [-30, 15, 5, 42, -0.2, 'ridge'],    // Mid-Atlantic Ridge (north)
  [-14, -30, 5, 34, 0.05, 'ridge']    // Mid-Atlantic Ridge (south)
];

function traceGeometryPath(target, geom, W, H) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  for (const poly of polys) {
    for (const ring of poly) {
      if (ring.length < 3) continue;
      let prevLon = ring[0][0];
      let hasWrap = false;
      for (let i = 1; i < ring.length; i++) {
        if (Math.abs(ring[i][0] - prevLon) > 180) { hasWrap = true; break; }
        prevLon = ring[i][0];
      }
      if (hasWrap) {
        target.moveTo(((ring[0][0] < -150 ? 180 : ring[0][0]) + 180) / 360 * W, (90 - ring[0][1]) / 180 * H);
        for (let i = 1; i < ring.length; i++) {
          const lo = ring[i][0] < -150 ? 180 : ring[i][0];
          target.lineTo((lo + 180) / 360 * W, (90 - ring[i][1]) / 180 * H);
        }
        target.closePath();
      } else {
        target.moveTo((ring[0][0] + 180) / 360 * W, (90 - ring[0][1]) / 180 * H);
        for (let i = 1; i < ring.length; i++) {
          target.lineTo((ring[i][0] + 180) / 360 * W, (90 - ring[i][1]) / 180 * H);
        }
        target.closePath();
      }
    }
  }
}

function drawGeometryPath(ctx, geom, W, H) {
  traceGeometryPath(ctx, geom, W, H);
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

function drawCityDot(ctx, x, y, weight) {
  const rOuter = 3.2 + weight * 3.0;
  const g = ctx.createRadialGradient(x, y, 0.3, x, y, rOuter);
  g.addColorStop(0.0, 'rgba(255, 244, 198, 0.92)');
  g.addColorStop(0.35, 'rgba(251, 191, 36, 0.42)');
  g.addColorStop(1.0, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, rOuter, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 251, 235, 0.95)';
  ctx.beginPath();
  ctx.arc(x, y, 0.95 + weight * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

export function buildWorldData() {
  const geoms = worldAtlas.objects.countries.geometries;
  const gMar = geoms.find(g => String(g.id) === '504');
  const gWs  = geoms.find(g => String(g.id) === '732');
  const mergedMoroccoGeom = (gMar && gWs) ? merge(worldAtlas, [gMar, gWs]) : null;

  const fc = feature(worldAtlas, worldAtlas.objects.countries);
  const countries = [];
  const byId = {};

  const TEX_W = 2048, TEX_H = 1024;
  const hasPath2D = typeof Path2D !== 'undefined';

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

    let path2d = null;
    if (hasPath2D) {
      path2d = new Path2D();
      traceGeometryPath(path2d, geom, TEX_W, TEX_H);
    }

    const country = {
      index: idx, // 0..N-1
      id,
      name,
      tier,
      bloc,
      geom,
      path2d,
      cLon,
      cLat,
      area,
      centerVec,
      baseRgb,
      cities: []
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
    if (c.path2d) {
      idCtx.fill(c.path2d);
    } else {
      idCtx.beginPath();
      drawGeometryPath(idCtx, c.geom, ID_W, ID_H);
      idCtx.fill();
    }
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

  // Assign major world capital & hub dots to their respective countries (for both static base & active repaint)
  for (const [lon, lat, weight] of MAJOR_CITIES) {
    const u = (lon + 180) / 360;
    const v = (lat + 90) / 180;
    const cid = pickCountryByUV(u, v);
    const x = u * TEX_W;
    const y = (1 - v) * TEX_H;
    if (cid && byId[cid]) {
      byId[cid].cities.push({ x, y, weight });
    }
  }
  // Ensure every regional/superpower without an explicit listed city still gets a subtle capital dot
  for (const c of countries) {
    if (c.cities.length === 0 && c.tier >= 2) {
      c.cities.push({
        x: ((c.cLon + 180) / 360) * TEX_W,
        y: ((90 - c.cLat) / 180) * TEX_H,
        weight: c.tier === 3 ? 0.9 : 0.65
      });
    }
  }

  // Helper to fill or stroke a country path using cached Path2D when available
  function fillCountry(ctx, c) {
    if (c.path2d) {
      ctx.fill(c.path2d);
    } else {
      ctx.beginPath();
      drawGeometryPath(ctx, c.geom, TEX_W, TEX_H);
      ctx.fill();
    }
  }
  function strokeCountry(ctx, c) {
    if (c.path2d) {
      ctx.stroke(c.path2d);
    } else {
      ctx.beginPath();
      drawGeometryPath(ctx, c.geom, TEX_W, TEX_H);
      ctx.stroke();
    }
  }

  // 2. Bake Static Neutral World Base Canvas ONCE at startup (Ocean + Shelves + Topographic Land + Relief + Capitals + Borders)
  const worldBaseCanvas = document.createElement('canvas');
  worldBaseCanvas.width = TEX_W;
  worldBaseCanvas.height = TEX_H;
  const wCtx = worldBaseCanvas.getContext('2d');

  // 2a. Rich Deep Ocean Bathymetry Gradient
  const grad = wCtx.createLinearGradient(0, 0, 0, TEX_H);
  grad.addColorStop(0.0,  '#06172d');
  grad.addColorStop(0.14, '#07203f');
  grad.addColorStop(0.35, '#082c54');
  grad.addColorStop(0.50, '#0a3663');
  grad.addColorStop(0.65, '#082c54');
  grad.addColorStop(0.86, '#071f3c');
  grad.addColorStop(1.0,  '#051428');
  wCtx.fillStyle = grad;
  wCtx.fillRect(0, 0, TEX_W, TEX_H);

  // 2b. Abyssal Trenches, Deep Basins, Mid-Ocean Ridges & Shallow Turquoise Seas
  for (const [lon, lat, rxDeg, ryDeg, ang, type] of OCEAN_FEATURES) {
    const cx = ((lon + 180) / 360) * TEX_W;
    const cy = ((90 - lat) / 180) * TEX_H;
    const rx = (rxDeg / 360) * TEX_W;
    const ry = (ryDeg / 180) * TEX_H;
    wCtx.save();
    wCtx.translate(cx, cy);
    wCtx.rotate(ang);
    wCtx.scale(1, ry / Math.max(1, rx));
    const g = wCtx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
    if (type === 'trench') {
      g.addColorStop(0.0, 'rgba(2, 10, 26, 0.62)');
      g.addColorStop(0.55, 'rgba(3, 16, 38, 0.28)');
      g.addColorStop(1.0, 'rgba(3, 16, 38, 0)');
    } else if (type === 'abyss') {
      g.addColorStop(0.0, 'rgba(4, 20, 44, 0.36)');
      g.addColorStop(0.65, 'rgba(5, 25, 52, 0.14)');
      g.addColorStop(1.0, 'rgba(5, 25, 52, 0)');
    } else if (type === 'shallow') {
      g.addColorStop(0.0, 'rgba(20, 168, 198, 0.30)');
      g.addColorStop(0.55, 'rgba(14, 128, 178, 0.14)');
      g.addColorStop(1.0, 'rgba(14, 128, 178, 0)');
    } else {
      // Mid-ocean ridge
      g.addColorStop(0.0, 'rgba(56, 152, 212, 0.16)');
      g.addColorStop(0.6, 'rgba(36, 118, 178, 0.06)');
      g.addColorStop(1.0, 'rgba(36, 118, 178, 0)');
    }
    wCtx.fillStyle = g;
    wCtx.beginPath();
    wCtx.arc(0, 0, rx, 0, Math.PI * 2);
    wCtx.fill();
    wCtx.restore();
  }

  // 2c. Subtle Tactical Lat/Lon Graticule in Ocean
  wCtx.strokeStyle = 'rgba(56, 189, 248, 0.075)';
  wCtx.lineWidth = 1;
  for (let lon = -150; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * TEX_W;
    wCtx.beginPath(); wCtx.moveTo(x, 0); wCtx.lineTo(x, TEX_H); wCtx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * TEX_H;
    wCtx.beginPath(); wCtx.moveTo(0, y); wCtx.lineTo(TEX_W, y); wCtx.stroke();
  }

  // 2d. Layered Turquoise Continental Shelves (Baked ONCE — zero shadowBlur!)
  const combinedLandPath = hasPath2D ? new Path2D() : null;
  if (combinedLandPath) {
    for (const c of countries) combinedLandPath.addPath(c.path2d);
  }

  const shelfPasses = [
    { width: 26, color: 'rgba(14, 165, 233, 0.08)' },
    { width: 15, color: 'rgba(20, 184, 166, 0.15)' },
    { width: 8,  color: 'rgba(45, 212, 191, 0.24)' },
    { width: 3.2, color: 'rgba(103, 232, 249, 0.34)' }
  ];
  wCtx.save();
  wCtx.lineJoin = 'round';
  wCtx.lineCap = 'round';
  for (const pass of shelfPasses) {
    wCtx.strokeStyle = pass.color;
    wCtx.lineWidth = pass.width;
    if (combinedLandPath) {
      wCtx.stroke(combinedLandPath);
    } else {
      for (const c of countries) strokeCountry(wCtx, c);
    }
  }
  wCtx.restore();

  // 2e. Neutral Topographic Land Fill + Subtle Biome & Mountain Relief Shading
  for (const c of countries) {
    const [r, g, b] = c.baseRgb;
    wCtx.fillStyle = `rgb(${r},${g},${b})`;
    fillCountry(wCtx, c);
  }

  // Clip relief washes strictly to landmass
  wCtx.save();
  if (combinedLandPath) {
    wCtx.clip(combinedLandPath);
  } else {
    wCtx.beginPath();
    for (const c of countries) drawGeometryPath(wCtx, c.geom, TEX_W, TEX_H);
    wCtx.clip();
  }

  // Polar ice/snow latitude wash (north & south)
  const polarN = wCtx.createLinearGradient(0, 0, 0, TEX_H * 0.22);
  polarN.addColorStop(0.0, 'rgba(226, 238, 248, 0.62)');
  polarN.addColorStop(0.55, 'rgba(206, 224, 238, 0.22)');
  polarN.addColorStop(1.0, 'rgba(206, 224, 238, 0)');
  wCtx.fillStyle = polarN;
  wCtx.fillRect(0, 0, TEX_W, TEX_H * 0.22);

  // Subtle biome washes (warm arid belts, rich tropical canopy)
  const biomeWashes = [
    // Sahara & Arabian sand sweep
    [16, 23, 38, 10, 'rgba(196, 168, 114, 0.24)'],
    // Central Asian steppe & Gobi
    [82, 41, 24, 8, 'rgba(176, 158, 114, 0.20)'],
    // Australian Outback
    [132, -24, 16, 8, 'rgba(194, 148, 96, 0.24)'],
    // Amazon rainforest basin
    [-62, -4, 15, 10, 'rgba(34, 96, 54, 0.26)'],
    // Congo rainforest basin
    [22, 0, 10, 7, 'rgba(34, 94, 52, 0.24)'],
    // Maritime SE Asia lush jungle
    [114, 1, 18, 9, 'rgba(36, 98, 56, 0.20)']
  ];
  for (const [lon, lat, rxDeg, ryDeg, col] of biomeWashes) {
    const cx = ((lon + 180) / 360) * TEX_W;
    const cy = ((90 - lat) / 180) * TEX_H;
    const rx = (rxDeg / 360) * TEX_W;
    const ry = (ryDeg / 180) * TEX_H;
    wCtx.save();
    wCtx.translate(cx, cy);
    wCtx.scale(1, ry / Math.max(1, rx));
    const g = wCtx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    wCtx.fillStyle = g;
    wCtx.beginPath();
    wCtx.arc(0, 0, rx, 0, Math.PI * 2);
    wCtx.fill();
    wCtx.restore();
  }

  // Subtle Mountain Range Relief (sunlit NW ridge + shadowed SE slope)
  for (const [lon, lat, rxDeg, ryDeg, ang, str] of MOUNTAIN_BELTS) {
    const cx = ((lon + 180) / 360) * TEX_W;
    const cy = ((90 - lat) / 180) * TEX_H;
    const rx = (rxDeg / 360) * TEX_W;
    const ry = (ryDeg / 180) * TEX_H;

    // Shadowed SE flank
    wCtx.save();
    wCtx.translate(cx + 3, cy + 3);
    wCtx.rotate(ang);
    wCtx.scale(1, ry / Math.max(1, rx));
    const gs = wCtx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    gs.addColorStop(0, `rgba(18, 28, 36, ${0.34 * str})`);
    gs.addColorStop(0.6, `rgba(24, 34, 42, ${0.14 * str})`);
    gs.addColorStop(1, 'rgba(18, 28, 36, 0)');
    wCtx.fillStyle = gs;
    wCtx.beginPath();
    wCtx.arc(0, 0, rx, 0, Math.PI * 2);
    wCtx.fill();
    wCtx.restore();

    // Sunlit high alpine crest
    wCtx.save();
    wCtx.translate(cx - 2, cy - 2);
    wCtx.rotate(ang);
    wCtx.scale(1, ry / Math.max(1, rx));
    const gh = wCtx.createRadialGradient(0, 0, rx * 0.04, 0, 0, rx * 0.78);
    gh.addColorStop(0, `rgba(232, 236, 240, ${0.36 * str})`);
    gh.addColorStop(0.45, `rgba(176, 166, 148, ${0.18 * str})`);
    gh.addColorStop(1, 'rgba(200, 200, 200, 0)');
    wCtx.fillStyle = gh;
    wCtx.beginPath();
    wCtx.arc(0, 0, rx * 0.78, 0, Math.PI * 2);
    wCtx.fill();
    wCtx.restore();
  }
  wCtx.restore(); // end land clip

  // 2f. Subtle Country Borders & Crisp Coastlines on Static Base
  wCtx.strokeStyle = 'rgba(10, 22, 38, 0.52)';
  wCtx.lineWidth = 0.85;
  wCtx.lineJoin = 'round';
  for (const c of countries) {
    strokeCountry(wCtx, c);
  }

  // 2g. Subtle Warm Glowing City Dots on Major Capitals
  for (const c of countries) {
    for (const city of c.cities) {
      drawCityDot(wCtx, city.x, city.y, city.weight);
    }
  }

  // 3. Bump + Roughness Maps (1024x512 — raised continents & 3D mountain ridges, glossy oceans, matte land)
  const BUMP_W = 1024, BUMP_H = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = BUMP_W; bumpCanvas.height = BUMP_H;
  const bCtx = bumpCanvas.getContext('2d');
  bCtx.fillStyle = '#101010';
  bCtx.fillRect(0, 0, BUMP_W, BUMP_H);

  bCtx.save();
  bCtx.fillStyle = '#a8a8a8';
  for (const c of countries) {
    bCtx.beginPath();
    drawGeometryPath(bCtx, c.geom, BUMP_W, BUMP_H);
    bCtx.fill();
  }
  // Clip mountain height peaks to continents
  bCtx.beginPath();
  for (const c of countries) drawGeometryPath(bCtx, c.geom, BUMP_W, BUMP_H);
  bCtx.clip();
  for (const [lon, lat, rxDeg, ryDeg, ang, str] of MOUNTAIN_BELTS) {
    const cx = ((lon + 180) / 360) * BUMP_W;
    const cy = ((90 - lat) / 180) * BUMP_H;
    const rx = (rxDeg / 360) * BUMP_W;
    const ry = (ryDeg / 180) * BUMP_H;
    bCtx.save();
    bCtx.translate(cx, cy);
    bCtx.rotate(ang);
    bCtx.scale(1, ry / Math.max(1, rx));
    const g = bCtx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    g.addColorStop(0, `rgba(255, 255, 255, ${0.88 * str})`);
    g.addColorStop(0.5, `rgba(215, 215, 215, ${0.42 * str})`);
    g.addColorStop(1, 'rgba(180, 180, 180, 0)');
    bCtx.fillStyle = g;
    bCtx.beginPath();
    bCtx.arc(0, 0, rx, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  }
  bCtx.restore();

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = BUMP_W; roughCanvas.height = BUMP_H;
  const rCtx = roughCanvas.getContext('2d');
  rCtx.fillStyle = '#4c4c4c'; // Glossy ocean sunlight glint
  rCtx.fillRect(0, 0, BUMP_W, BUMP_H);
  rCtx.fillStyle = '#dadada'; // Matte textured land
  for (const c of countries) {
    rCtx.beginPath();
    drawGeometryPath(rCtx, c.geom, BUMP_W, BUMP_H);
    rCtx.fill();
  }
  // Slightly smoother polar ice sheen
  const iceRough = rCtx.createLinearGradient(0, 0, 0, BUMP_H * 0.16);
  iceRough.addColorStop(0, 'rgba(155, 155, 155, 0.65)');
  iceRough.addColorStop(1, 'rgba(155, 155, 155, 0)');
  rCtx.fillStyle = iceRough;
  rCtx.fillRect(0, 0, BUMP_W, BUMP_H * 0.16);

  // 4. Dynamic Albedo Canvas (Blits worldBaseCanvas + repaints ONLY active countries!)
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = TEX_W;
  albedoCanvas.height = TEX_H;
  const aCtx = albedoCanvas.getContext('2d');

  // 5. Crisp Atmospheric Procedural Cloud Texture (Baked ONCE at startup, seamless wrap-around)
  const CLOUD_W = 1024, CLOUD_H = 512;
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = CLOUD_W; cloudCanvas.height = CLOUD_H;
  const cCtx = cloudCanvas.getContext('2d');
  cCtx.clearRect(0, 0, CLOUD_W, CLOUD_H);

  // Deterministic pseudo-random so clouds look crisp and well-balanced every launch
  let seed = 42197;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const stampCloudPuff = (x, y, rx, ry, rot, alpha) => {
    for (const ox of [-CLOUD_W, 0, CLOUD_W]) {
      const px = x + ox;
      if (px + rx < -10 || px - rx > CLOUD_W + 10) continue;
      cCtx.save();
      cCtx.translate(px, y);
      cCtx.rotate(rot);
      cCtx.scale(1, ry / Math.max(1, rx));
      const g = cCtx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      g.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
      g.addColorStop(0.45, `rgba(235, 246, 255, ${alpha * 0.55})`);
      g.addColorStop(0.78, `rgba(210, 232, 255, ${alpha * 0.18})`);
      g.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      cCtx.fillStyle = g;
      cCtx.beginPath();
      cCtx.arc(0, 0, rx, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.restore();
    }
  };

  // 5a. Mid-latitude sweeping weather fronts & cyclonic arcs
  for (let s = 0; s < 26; s++) {
    const hemi = s % 2 === 0 ? 1 : -1;
    const bx = rand() * CLOUD_W;
    const by = CLOUD_H * 0.5 + hemi * (75 + rand() * 115);
    const arcLen = 70 + rand() * 120;
    const curve = hemi * (0.28 + rand() * 0.35);
    const puffs = 9 + Math.floor(rand() * 7);
    for (let p = 0; p < puffs; p++) {
      const t = p / (puffs - 1);
      const px = (bx + (t - 0.5) * arcLen + CLOUD_W) % CLOUD_W;
      const py = THREE.MathUtils.clamp(by + Math.sin(t * Math.PI) * 26 * hemi + (t - 0.5) * 18 * curve, 22, CLOUD_H - 22);
      const envelope = Math.sin(t * Math.PI * 0.85 + 0.15);
      const rx = (12 + rand() * 24) * (0.65 + envelope * 0.55);
      const ry = (5 + rand() * 10) * (0.65 + envelope * 0.45);
      stampCloudPuff(px, py, rx, ry, curve * 0.6 + (rand() - 0.5) * 0.3, 0.16 + envelope * 0.14);
    }
  }

  // 5b. Equatorial ITCZ broken trade-wind cumulus clusters
  for (let i = 0; i < 65; i++) {
    const x = rand() * CLOUD_W;
    const y = CLOUD_H * 0.5 + (rand() - 0.5) * 68;
    const cluster = 3 + Math.floor(rand() * 4);
    for (let k = 0; k < cluster; k++) {
      stampCloudPuff(
        (x + (rand() - 0.5) * 28 + CLOUD_W) % CLOUD_W,
        y + (rand() - 0.5) * 10,
        8 + rand() * 16,
        4 + rand() * 7,
        (rand() - 0.5) * 0.25,
        0.14 + rand() * 0.14
      );
    }
  }

  // 5c. High-altitude crisp cirrus streaks
  for (let i = 0; i < 90; i++) {
    const x = rand() * CLOUD_W;
    const y = 32 + rand() * (CLOUD_H - 64);
    stampCloudPuff(x, y, 22 + rand() * 42, 3.2 + rand() * 5.5, (rand() - 0.5) * 0.32, 0.09 + rand() * 0.10);
  }

  const albedoTexture = new THREE.CanvasTexture(albedoCanvas);
  albedoTexture.colorSpace = THREE.SRGBColorSpace;
  albedoTexture.anisotropy = 4; // Mobile-friendly crispness

  const bumpTexture = new THREE.CanvasTexture(bumpCanvas);
  const roughTexture = new THREE.CanvasTexture(roughCanvas);
  const cloudTexture = new THREE.CanvasTexture(cloudCanvas);
  cloudTexture.wrapS = THREE.RepeatWrapping;

  function repaintEarthTexture(gameState) {
    // Ultra-fast blit of pre-baked neutral Earth (<1ms on mobile!)
    aCtx.drawImage(worldBaseCanvas, 0, 0);

    const pNation = gameState.nations[gameState.playerId];
    const selId = gameState.selectedId || (!gameState.started ? gameState.playerId : null);
    const hovId = gameState.hoveredId;

    aCtx.lineJoin = 'round';

    // Repaint ONLY active countries (owned by player, at war, allied, conquered, hovered, or selected)
    for (const c of countries) {
      const runtime = gameState.countries[c.id];
      const ownerId = runtime ? runtime.owner : c.id;
      const isSelected = selId === c.id;
      const isHovered  = hovId === c.id;
      const isMine = gameState.started && ownerId === gameState.playerId;
      const isWar  = gameState.started && pNation && pNation.enemies.has(ownerId);
      const isAlly = gameState.started && pNation && pNation.allies.has(ownerId);
      const isConquered = gameState.started && ownerId !== c.id;

      if (!isSelected && !isHovered && !isMine && !isWar && !isAlly && !isConquered) continue;

      let paintedPolitical = false;
      let r = c.baseRgb[0], g = c.baseRgb[1], b = c.baseRgb[2];

      if (gameState.started) {
        if (isMine)      { r = 24;  g = 178; b = 122; paintedPolitical = true; }
        else if (isWar)  { r = 204; g = 46;  b = 54;  paintedPolitical = true; }
        else if (isAlly) { r = 26;  g = 138; b = 212; paintedPolitical = true; }
        else if (isConquered) {
          const ow = gameState.nations[ownerId];
          if (ow) { r = ow.color[0]; g = ow.color[1]; b = ow.color[2]; paintedPolitical = true; }
        }
      } else if (isSelected) {
        r = 28; g = 186; b = 130; paintedPolitical = true;
      }

      if (paintedPolitical) {
        if (isSelected)     { r = Math.min(255, r + 34); g = Math.min(255, g + 34); b = Math.min(255, b + 18); }
        else if (isHovered) { r = Math.min(255, r + 22); g = Math.min(255, g + 22); b = Math.min(255, b + 22); }
        // Slight alpha lets subtle baked mountain relief show through political colors
        aCtx.fillStyle = `rgba(${r},${g},${b},0.86)`;
        fillCountry(aCtx, c);
      } else {
        // Neutral country that is hovered or selected: luminous highlight over topographic terrain
        aCtx.fillStyle = isSelected ? 'rgba(255, 248, 214, 0.28)' : 'rgba(255, 255, 255, 0.17)';
        fillCountry(aCtx, c);
      }

      aCtx.strokeStyle = isMine ? 'rgba(167, 243, 208, 0.78)' :
                         isWar  ? 'rgba(254, 202, 202, 0.72)' :
                         isAlly ? 'rgba(186, 230, 253, 0.64)' :
                         'rgba(12, 24, 42, 0.58)';
      aCtx.lineWidth = (isMine || isWar) ? 1.15 : 0.9;
      strokeCountry(aCtx, c);

      // Re-stamp warm capital city dots on repainted countries
      for (const city of c.cities) {
        drawCityDot(aCtx, city.x, city.y, city.weight);
      }
    }

    // Re-stroke selected country on top with crisp double-stroke (ZERO shadowBlur — blazing fast on mobile!)
    if (selId && byId[selId]) {
      const selCountry = byId[selId];
      aCtx.save();
      aCtx.lineJoin = 'round';
      aCtx.lineCap = 'round';
      // Outer translucent amber glow stroke
      aCtx.strokeStyle = 'rgba(245, 158, 11, 0.50)';
      aCtx.lineWidth = 5;
      strokeCountry(aCtx, selCountry);
      // Inner crisp bright gold stroke
      aCtx.strokeStyle = '#fde047';
      aCtx.lineWidth = 2;
      strokeCountry(aCtx, selCountry);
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

