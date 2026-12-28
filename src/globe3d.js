import * as THREE from 'three';
import { DEG, latLonToVec3, vec3ToLatLon } from './worldData.js';

// Build a tangent frame { east, north, up } at any point on the unit sphere
export function getSurfaceBasis(unitPos) {
  const up = unitPos.clone().normalize();
  const ref = Math.abs(up.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const east = new THREE.Vector3().crossVectors(ref, up).normalize();
  const north = new THREE.Vector3().crossVectors(up, east).normalize();
  return { east, north, up };
}

export function orientToNormal(obj, unitPos, radius = 1.004) {
  const up = unitPos.clone().normalize();
  obj.position.copy(up).multiplyScalar(radius);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
}

// ============================================================================
// REUSABLE 3D MODEL BUILDERS (Real Three.js Meshes, GPU-Friendly)
// ============================================================================
const MAT = {
  steel: new THREE.MeshStandardMaterial({ color: 0xdbeafe, metalness: 0.65, roughness: 0.3 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 }),
  samCyan: new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, metalness: 0.4, roughness: 0.25 }),
  samJammed: new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.7, roughness: 0.3 }),
  baseOrange: new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.45, metalness: 0.45, roughness: 0.4 }),
  siloGold: new THREE.MeshStandardMaterial({ color: 0xeab308, emissive: 0xa16207, emissiveIntensity: 0.55, metalness: 0.5, roughness: 0.3 }),
  hqWhite: new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.35, metalness: 0.4, roughness: 0.25 }),
  ruin: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, metalness: 0.1 }),
  rocketNose: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.5, roughness: 0.3 }),
  hyperNose: new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.9, roughness: 0.2 }),
  flame: new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.92 }),
  plasmaFlame: new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.95 }),
  jetBody: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 }),
  afterburner: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  tankFriendly: new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x065f46, emissiveIntensity: 0.35, roughness: 0.45 }),
  tankEnemy: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.35, roughness: 0.45 }),
  droneGlow: new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
  cyberBeam: new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  breachRing: new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
  lockRing: new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
  samRing: new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
};

const GEO = {
  dome: new THREE.SphereGeometry(0.0085, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  dish: new THREE.ConeGeometry(0.006, 0.004, 8, 1, true),
  bunker: new THREE.CylinderGeometry(0.008, 0.011, 0.008, 6),
  siloTube: new THREE.CylinderGeometry(0.006, 0.0075, 0.015, 10),
  siloRing: new THREE.TorusGeometry(0.0085, 0.0014, 6, 14),
  hqBase: new THREE.CylinderGeometry(0.007, 0.011, 0.014, 6),
  hqSpire: new THREE.ConeGeometry(0.0055, 0.020, 6),
  ring: new THREE.RingGeometry(0.012, 0.0155, 20),
  ruin: new THREE.CylinderGeometry(0.007, 0.009, 0.003, 6),
  // Projectiles
  rocketBody: new THREE.CylinderGeometry(0.0038, 0.0048, 0.026, 8),
  rocketCone: new THREE.ConeGeometry(0.0038, 0.012, 8),
  rocketFlame: new THREE.ConeGeometry(0.0045, 0.024, 8),
  jetFuselage: new THREE.ConeGeometry(0.0032, 0.022, 6),
  jetWing: new THREE.BoxGeometry(0.024, 0.0012, 0.0075),
  tankHull: new THREE.BoxGeometry(0.008, 0.0045, 0.012),
  tankTurret: new THREE.BoxGeometry(0.005, 0.0035, 0.006),
  droneSphere: new THREE.OctahedronGeometry(0.0035, 0),
  shockTorus: new THREE.TorusGeometry(0.022, 0.0028, 8, 24),
  fireball: new THREE.IcosahedronGeometry(0.018, 1),
  spark: new THREE.SphereGeometry(0.0026, 5, 5)
};

function createRocketMesh(isHypersonic) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(GEO.rocketBody, MAT.steel);
  body.rotation.x = Math.PI * 0.5;
  g.add(body);

  const nose = new THREE.Mesh(GEO.rocketCone, isHypersonic ? MAT.hyperNose : MAT.rocketNose);
  nose.rotation.x = Math.PI * 0.5;
  nose.position.z = 0.019;
  g.add(nose);

  const flame = new THREE.Mesh(GEO.rocketFlame, isHypersonic ? MAT.plasmaFlame : MAT.flame);
  flame.rotation.x = -Math.PI * 0.5;
  flame.position.z = -0.023;
  flame.name = 'flame';
  g.add(flame);

  const glow = new THREE.PointLight(isHypersonic ? 0xf43f5e : 0xf97316, 1.4, 0.45);
  glow.position.z = -0.02;
  g.add(glow);
  return g;
}

function createJetSquadronMesh() {
  const g = new THREE.Group();
  const offsets = [[0, 0, 0], [-0.018, 0, -0.015], [0.018, 0, -0.015]];
  for (const [ox, oy, oz] of offsets) {
    const jet = new THREE.Group();
    const fuse = new THREE.Mesh(GEO.jetFuselage, MAT.jetBody);
    fuse.rotation.x = Math.PI * 0.5;
    jet.add(fuse);
    const wing = new THREE.Mesh(GEO.jetWing, MAT.steel);
    wing.position.z = -0.002;
    jet.add(wing);
    const burner = new THREE.Mesh(GEO.spark, MAT.afterburner);
    burner.position.z = -0.012;
    jet.add(burner);
    jet.position.set(ox, oy, oz);
    g.add(jet);
  }
  return g;
}

function createSoldiersMesh(isPlayer) {
  const g = new THREE.Group();
  const mat = isPlayer ? MAT.tankFriendly : MAT.tankEnemy;
  const offsets = [[0, 0, 0.008], [-0.012, 0, -0.006], [0.012, 0, -0.006]];
  for (const [ox, oy, oz] of offsets) {
    const tank = new THREE.Group();
    const hull = new THREE.Mesh(GEO.tankHull, mat);
    tank.add(hull);
    const tur = new THREE.Mesh(GEO.tankTurret, MAT.darkSteel);
    tur.position.y = 0.0038;
    tank.add(tur);
    tank.position.set(ox, oy, oz);
    g.add(tank);
  }
  return g;
}

function createDroneSwarmMesh() {
  const g = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const d = new THREE.Mesh(GEO.droneSphere, MAT.droneGlow);
    d.userData.phase = (i / 8) * Math.PI * 2;
    g.add(d);
  }
  return g;
}

function createCyberOrbMesh(isCovert) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(GEO.siloRing, isCovert ? MAT.lockRing : MAT.cyberBeam);
  g.add(ring);
  const core = new THREE.Mesh(GEO.droneSphere, isCovert ? MAT.lockRing : MAT.samCyan);
  g.add(core);
  return g;
}

// ============================================================================
// MAIN THREE.JS 3D GLOBE ENGINE
// ============================================================================
export class Globe3D {
  constructor(canvas, worldData) {
    this.canvas = canvas;
    this.worldData = worldData;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030712);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.02, 50);
    this.camera.position.set(0, 0, 2.5);

    this.raycaster = new THREE.Raycaster();
    this.clockTime = 0;

    // Camera state
    this.cam = {
      mode: 'orbit', // orbit | rocket | jet | soldiers | orbital
      lon: -8,
      lat: 29,
      dist: 2.38,
      velLon: 0,
      velLat: 0,
      targetLon: null,
      targetLat: null,
      targetDist: 2.38,
      pos: latLonToVec3(29, -8, 2.38),
      lookAt: new THREE.Vector3(0, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      fov: 45,
      shake: 0,
      followProj: null,
      holdTimer: 0,
      holdPos: new THREE.Vector3(),
      holdLook: new THREE.Vector3(),
      holdUp: new THREE.Vector3(0, 1, 0)
    };

    // Scene Groups
    this.earthGroup = new THREE.Group();
    this.structGroup = new THREE.Group();
    this.arcGroup = new THREE.Group();
    this.projGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.scene.add(this.earthGroup, this.structGroup, this.arcGroup, this.projGroup, this.fxGroup);

    this.projMeshes = new Map();
    this.explosions = [];
    this.structNodes = new Map(); // countryId -> Group
    this.lastArcKey = '';

    this._buildLightsAndSpace();
    this._buildEarth();
    this.resize();
  }

  _buildLightsAndSpace() {
    // Rich orbital sunlight + cool blue space fill
    const ambient = new THREE.HemisphereLight(0xbbe6ff, 0x16253b, 0.95);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xfff7ed, 2.1);
    sun.position.set(5, 3.2, 4.5);
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-4, -2, -4);
    this.scene.add(rimLight);

    // 3D Starfield (1,800 crisp stars)
    const count = 1800;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const r = 12 + Math.random() * 14;
      const sr = Math.sqrt(1 - u * u);
      pos[i * 3] = r * sr * Math.cos(th);
      pos[i * 3 + 1] = r * u;
      pos[i * 3 + 2] = r * sr * Math.sin(th);
      const tint = 0.78 + Math.random() * 0.22;
      col[i * 3] = tint;
      col[i * 3 + 1] = tint * 0.98;
      col[i * 3 + 2] = Math.min(1, tint * 1.1);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sm = new THREE.PointsMaterial({ size: 0.08, vertexColors: true, transparent: true, opacity: 0.85 });
    this.scene.add(new THREE.Points(sg, sm));
  }

  _buildEarth() {
    const { albedoTexture, bumpTexture, roughTexture, cloudTexture } = this.worldData.textures;

    // 1. Primary 3D Shaded Earth Sphere
    const earthGeo = new THREE.SphereGeometry(1.0, 96, 64);
    const earthMat = new THREE.MeshStandardMaterial({
      map: albedoTexture,
      bumpMap: bumpTexture,
      bumpScale: 0.018,
      roughnessMap: roughTexture,
      roughness: 0.92,
      metalness: 0.08
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.earthGroup.add(this.earthMesh);

    // 2. Soft Drifting 3D Cloud Layer
    const cloudGeo = new THREE.SphereGeometry(1.012, 64, 48);
    const cloudMat = new THREE.MeshLambertMaterial({
      map: cloudTexture,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    this.earthGroup.add(this.cloudMesh);

    // 3. Custom GLSL Atmospheric Fresnel Glow Halo (soft NASA-style orbital fade!)
    const atmosGeo = new THREE.SphereGeometry(1.09, 64, 48);
    const atmosMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          // On BackSide, -vNormal faces camera at limb (dot ~ 0 at outer edge, > 0 inward)
          float d = max(0.0, dot(-normalize(vNormal), normalize(vViewPos)));
          float glow = pow(clamp(d * 1.45, 0.0, 1.0), 3.6) * 0.85;
          gl_FragColor = vec4(0.22, 0.72, 1.0, glow);
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false
    });
    this.earthGroup.add(new THREE.Mesh(atmosGeo, atmosMat));

    // Subtle front-side atmospheric horizon scatter rim
    const rimGeo = new THREE.SphereGeometry(1.006, 64, 48);
    const rimMat = new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          float rim = 1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewPos)));
          float glow = pow(rim, 4.2) * 0.52;
          gl_FragColor = vec4(0.32, 0.78, 1.0, glow);
        }
      `,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      transparent: true,
      depthWrite: false
    });
    this.earthGroup.add(new THREE.Mesh(rimGeo, rimMat));
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  pickCountryAtClient(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.earthMesh, false);
    if (!hits.length || !hits[0].uv) return null;
    const uv = hits[0].uv;
    return this.worldData.pickCountryByUV(uv.x, uv.y);
  }

  panTo(lat, lon, dist = null) {
    if (this.cam.mode !== 'orbit') this.exitActionCam();
    this.cam.targetLat = THREE.MathUtils.clamp(lat, -74, 74);
    this.cam.targetLon = lon;
    this.cam.velLon = 0;
    this.cam.velLat = 0;
    if (dist !== null) this.cam.targetDist = THREE.MathUtils.clamp(dist, 1.32, 3.2);
  }

  engageActionCam(proj, onBannerUpdate) {
    this.cam.mode = proj.camType;
    this.cam.followProj = proj;
    this.cam.holdTimer = 0;
    this.cam.velLon = 0;
    this.cam.velLat = 0;
    this.onBannerUpdate = onBannerUpdate;
  }

  exitActionCam() {
    if (this.cam.mode === 'orbit') return false;
    if (this.cam.followProj) {
      const { lat, lon } = vec3ToLatLon(this.cam.followProj.endVec);
      this.cam.lat = THREE.MathUtils.clamp(lat, -74, 74);
      this.cam.lon = lon;
      this.cam.targetLat = null;
      this.cam.targetLon = null;
    }
    this.cam.mode = 'orbit';
    this.cam.followProj = null;
    this.cam.holdTimer = 0;
    return true;
  }

  // Sync 3D Strategic Structures on relevant countries (selected, player, war enemies, zoomed-in)
  syncStructures(gameState) {
    const activeIds = new Set();
    const pNation = gameState.nations[gameState.playerId];
    const closeZoom = this.cam.dist < 1.85;

    if (gameState.started) {
      if (gameState.selectedId) activeIds.add(gameState.selectedId);
      for (const c of Object.values(gameState.countries)) {
        if (c.owner === gameState.playerId || (pNation && pNation.enemies.has(c.owner))) {
          activeIds.add(c.id);
        } else if (closeZoom && c.tier >= 2) {
          activeIds.add(c.id);
        }
      }
    }

    // Remove unneeded groups
    for (const [cid, grp] of this.structNodes.entries()) {
      if (!activeIds.has(cid)) {
        this.structGroup.remove(grp);
        this.structNodes.delete(cid);
      }
    }

    // Add or update visible structure groups
    for (const cid of activeIds) {
      const c = gameState.countries[cid];
      if (!c) continue;
      let grp = this.structNodes.get(cid);
      if (!grp) {
        grp = this._createCountryStructGroup(c);
        this.structGroup.add(grp);
        this.structNodes.set(cid, grp);
      }
      this._updateCountryStructGroup(grp, c, gameState);
    }
  }

  _createCountryStructGroup(c) {
    const grp = new THREE.Group();
    const makeNode = (key) => {
      const node = new THREE.Group();
      orientToNormal(node, c.structures[key].pos, 1.003);
      if (key === 'sam') {
        const dome = new THREE.Mesh(GEO.dome, MAT.samCyan);
        dome.name = 'body';
        node.add(dome);
        const dish = new THREE.Mesh(GEO.dish, MAT.steel);
        dish.position.y = 0.011;
        dish.rotation.z = 0.45;
        dish.name = 'spinner';
        node.add(dish);
        const pulse = new THREE.Mesh(GEO.ring, MAT.samRing);
        pulse.rotation.x = -Math.PI * 0.5;
        pulse.position.y = 0.002;
        pulse.name = 'pulse';
        node.add(pulse);
      } else if (key === 'base') {
        const b = new THREE.Mesh(GEO.bunker, MAT.baseOrange);
        b.position.y = 0.004;
        b.name = 'body';
        node.add(b);
      } else if (key === 'ind') {
        const s = new THREE.Mesh(GEO.siloTube, MAT.siloGold);
        s.position.y = 0.0075;
        s.name = 'body';
        node.add(s);
        const r = new THREE.Mesh(GEO.siloRing, MAT.steel);
        r.rotation.x = Math.PI * 0.5;
        r.position.y = 0.014;
        node.add(r);
      } else {
        const b = new THREE.Mesh(GEO.hqBase, MAT.hqWhite);
        b.position.y = 0.007;
        b.name = 'body';
        node.add(b);
        const sp = new THREE.Mesh(GEO.hqSpire, MAT.hqWhite);
        sp.position.y = 0.022;
        sp.name = 'spire';
        node.add(sp);
        const br = new THREE.Mesh(GEO.ring, MAT.breachRing);
        br.rotation.x = -Math.PI * 0.5;
        br.position.y = 0.004;
        br.visible = false;
        br.name = 'breachRing';
        node.add(br);
      }
      const lock = new THREE.Mesh(GEO.ring, MAT.lockRing);
      lock.rotation.x = -Math.PI * 0.5;
      lock.position.y = 0.003;
      lock.scale.setScalar(1.35);
      lock.visible = false;
      lock.name = 'lockRing';
      node.add(lock);

      node.userData.key = key;
      grp.add(node);
    };
    makeNode('sam');
    makeNode('base');
    makeNode('ind');
    makeNode('hq');
    return grp;
  }

  _updateCountryStructGroup(grp, c, gameState) {
    const isSel = gameState.selectedId === c.id;
    const jammed = gameState.simTime < c.samJammedUntil;
    const breached = gameState.isBreached(c);

    for (const node of grp.children) {
      const k = node.userData.key;
      const st = c.structures[k];
      const alive = st.hp > 5;
      const body = node.getObjectByName('body');
      const spinner = node.getObjectByName('spinner');
      const pulse = node.getObjectByName('pulse');
      const spire = node.getObjectByName('spire');
      const br = node.getObjectByName('breachRing');
      const lk = node.getObjectByName('lockRing');

      if (body) {
        body.scale.y = alive ? 1.0 : 0.25;
        if (k === 'sam') body.material = !alive ? MAT.ruin : jammed ? MAT.samJammed : MAT.samCyan;
        else if (k === 'base') body.material = !alive ? MAT.ruin : MAT.baseOrange;
        else if (k === 'ind') body.material = !alive ? MAT.ruin : MAT.siloGold;
        else body.material = !alive ? MAT.ruin : MAT.hqWhite;
      }
      if (spinner) {
        spinner.visible = alive && !jammed;
        spinner.rotation.y = this.clockTime * 2.6;
      }
      if (pulse) {
        pulse.visible = alive && !jammed;
        const p = (this.clockTime * 0.9) % 1;
        pulse.scale.setScalar(0.8 + p * 1.9);
      }
      if (spire) spire.visible = alive;
      if (br) {
        br.visible = breached && c.owner !== gameState.playerId;
        br.scale.setScalar(1.25 + Math.sin(this.clockTime * 7) * 0.25);
      }
      if (lk) {
        lk.visible = isSel && gameState.manualStruct === k;
        lk.rotation.z = this.clockTime * 2.2;
      }
    }
  }

  // Sync glowing 3D Diplomatic & War Arcs for the selected country
  syncArcs(gameState) {
    const selId = gameState.selectedId;
    const key = selId ? `${selId}:${gameState.countries[selId]?.owner}:${gameState.simTime | 0}` : '';
    if (key === this.lastArcKey) return;
    this.lastArcKey = key;

    while (this.arcGroup.children.length) {
      const m = this.arcGroup.children.pop();
      m.geometry?.dispose();
      m.material?.dispose();
    }
    if (!selId || !gameState.countries[selId]) return;
    const sc = gameState.countries[selId];
    const sn = gameState.nations[sc.owner];
    if (!sn) return;

    const addArc = (targetId, color, peak) => {
      const tc = gameState.countries[targetId];
      if (!tc || !gameState.nations[targetId]?.alive) return;
      const pts = [];
      const steps = 28;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const v = new THREE.Vector3().copy(sc.centerVec).lerp(tc.centerVec, t).normalize();
        v.multiplyScalar(1.008 + Math.sin(t * Math.PI) * peak);
        pts.push(v);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 24, 0.0032, 5, false);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 });
      this.arcGroup.add(new THREE.Mesh(geo, mat));
    };

    let count = 0;
    for (const aid of sn.allies) {
      if (count++ > 8) break;
      addArc(aid, 0x38bdf8, 0.16);
    }
    for (const eid of sn.enemies) {
      addArc(eid, 0xef4444, 0.11);
    }
  }

  // Sync 3D Projectiles, Trails, and SAM Interceptors
  syncProjectiles(projectiles) {
    const aliveSet = new Set(projectiles.map(p => p.id));
    for (const [id, rec] of this.projMeshes.entries()) {
      if (!aliveSet.has(id)) {
        this.projGroup.remove(rec.mesh);
        if (rec.trail) { this.projGroup.remove(rec.trail); rec.trail.geometry.dispose(); rec.trail.material.dispose(); }
        if (rec.interceptor) this.projGroup.remove(rec.interceptor);
        this.projMeshes.delete(id);
      }
    }

    for (const p of projectiles) {
      let rec = this.projMeshes.get(p.id);
      if (!rec) {
        let mesh;
        if (p.wid === 'rocket' || p.wid === 'hypersonic') mesh = createRocketMesh(p.wid === 'hypersonic');
        else if (p.wid === 'jets') mesh = createJetSquadronMesh();
        else if (p.wid === 'soldiers') mesh = createSoldiersMesh(p.isPlayer);
        else if (p.wid === 'drones') mesh = createDroneSwarmMesh();
        else mesh = createCyberOrbMesh(p.wid === 'covert');

        this.projGroup.add(mesh);
        const trailCol = p.wid === 'hypersonic' ? 0xf43f5e :
                         p.wid === 'rocket' ? 0xf97316 :
                         p.wid === 'jets' ? 0xe2e8f0 :
                         p.wid === 'cyber' ? 0x38bdf8 :
                         p.wid === 'soldiers' ? 0x10b981 : 0xfacc15;
        const trailMat = new THREE.LineBasicMaterial({ color: trailCol, transparent: true, opacity: 0.85 });
        const trailGeo = new THREE.BufferGeometry();
        const trail = new THREE.Line(trailGeo, trailMat);
        this.projGroup.add(trail);

        rec = { mesh, trail, interceptor: null };
        this.projMeshes.set(p.id, rec);
      }

      // Position & orient 3D model along flight vector!
      rec.mesh.position.copy(p.pos);
      const lookAhead = p.pos.clone().add(p.velDir);
      rec.mesh.up.copy(p.pos).normalize();
      rec.mesh.lookAt(lookAhead);

      if (p.wid === 'rocket' || p.wid === 'hypersonic') {
        const fl = rec.mesh.getObjectByName('flame');
        if (fl) fl.scale.y = 0.8 + Math.random() * 0.55;
      } else if (p.wid === 'drones') {
        for (const ch of rec.mesh.children) {
          const a = this.clockTime * 8 + ch.userData.phase;
          ch.position.set(Math.cos(a) * 0.015, Math.sin(a * 1.6) * 0.008, Math.sin(a) * 0.015);
        }
      } else if (p.wid === 'jets') {
        rec.mesh.rotateZ(Math.sin(p.t * Math.PI * 2) * 0.28);
      }

      // Update trail vertices
      if (p.trail.length >= 2) {
        rec.trail.geometry.setFromPoints(p.trail);
      }

      // SAM Interceptor missile visual!
      if (p.iLaunched && p.iPos) {
        if (!rec.interceptor) {
          const im = new THREE.Mesh(GEO.spark, MAT.samCyan);
          im.scale.setScalar(1.8);
          this.projGroup.add(im);
          rec.interceptor = im;
        }
        rec.interceptor.position.copy(p.iPos);
      }
    }
  }

  spawnExplosion(pos, colorHex, big = false) {
    const grp = new THREE.Group();
    orientToNormal(grp, pos, pos.length());

    const shock = new THREE.Mesh(GEO.shockTorus, new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 }));
    shock.rotation.x = Math.PI * 0.5;
    grp.add(shock);

    const ball = new THREE.Mesh(GEO.fireball, new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 }));
    grp.add(ball);

    const light = new THREE.PointLight(colorHex, big ? 4.5 : 2.5, 0.8);
    light.position.y = 0.03;
    grp.add(light);

    const sparks = [];
    const sparkMat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    for (let i = 0; i < (big ? 16 : 10); i++) {
      const sp = new THREE.Mesh(GEO.spark, sparkMat);
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 0.14 : 0.09) * (0.4 + Math.random() * 0.8);
      sp.userData.vel = new THREE.Vector3(Math.cos(a) * spd, 0.06 + Math.random() * 0.12, Math.sin(a) * spd);
      grp.add(sp);
      sparks.push(sp);
    }

    this.fxGroup.add(grp);
    this.explosions.push({ grp, shock, ball, light, sparks, sparkMat, age: 0, dur: big ? 1.15 : 0.85, big });
  }

  update(dt, gameState, isDragging) {
    this.clockTime += dt;
    this.cloudMesh.rotation.y += dt * 0.008;

    // Update 3D explosions
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.age += dt;
      const t = e.age / e.dur;
      if (t >= 1) {
        this.fxGroup.remove(e.grp);
        e.shock.material.dispose();
        e.ball.material.dispose();
        e.sparkMat.dispose();
        this.explosions.splice(i, 1);
        continue;
      }
      const s = e.big ? 1 + t * 5.2 : 0.8 + t * 3.0;
      e.shock.scale.setScalar(s);
      e.shock.material.opacity = Math.max(0, 1 - t);
      e.ball.scale.setScalar((e.big ? 1.4 : 0.9) * Math.sin(Math.min(1, t * 1.4) * Math.PI));
      e.ball.material.opacity = Math.max(0, 1 - t * 1.35);
      e.light.intensity = (e.big ? 4.5 : 2.5) * (1 - t);
      e.sparkMat.opacity = Math.max(0, 1 - t);
      for (const sp of e.sparks) {
        sp.position.addScaledVector(sp.userData.vel, dt);
        sp.userData.vel.y -= dt * 0.12;
      }
    }

    this._updateCamera(dt, gameState, isDragging);
    this.syncStructures(gameState);
    this.syncArcs(gameState);
    this.syncProjectiles(gameState.projectiles);

    this.renderer.render(this.scene, this.camera);
  }

  _updateCamera(dt, gameState, isDragging) {
    const c = this.cam;
    c.shake = Math.max(0, c.shake - dt * 0.055);

    if (c.mode !== 'orbit' && c.followProj) {
      if (c.holdTimer > 0) {
        c.holdTimer -= dt;
        const out = c.holdPos.clone().normalize();
        c.pos.copy(c.holdPos).addScaledVector(out, (0.95 - c.holdTimer) * 0.14);
        c.lookAt.copy(c.holdLook);
        c.up.copy(c.holdUp);
        if (c.holdTimer <= 0) {
          this.exitActionCam();
          if (this.onBannerUpdate) this.onBannerUpdate(null);
        }
      } else {
        const p = c.followProj;
        const radial = p.pos.clone().normalize();
        const toEnd = p.endVec.clone().sub(p.startVec);
        const tang = toEnd.clone().addScaledVector(radial, -toEnd.dot(radial));
        const hFwd = tang.lengthSq() > 1e-5 ? tang.normalize() : getSurfaceBasis(radial).east;
        const side = new THREE.Vector3().crossVectors(hFwd, radial).normalize();
        const surfaceAhead = radial.clone().lerp(p.endVec, 0.44).normalize().multiplyScalar(1.006);
        const tName = gameState.countries[p.targetId]?.name || '';

        let dPos, dLook, dUp = radial.clone(), dFov = 54, label = '';
        if (c.mode === 'rocket') {
          const km = Math.max(5, Math.round((p.pos.length() - 1.006) * 1450));
          const mach = (p.wid === 'hypersonic' ? 18.4 : 11.2 + Math.sin(p.t * Math.PI) * 4.8).toFixed(1);
          dPos = p.pos.clone().addScaledVector(hFwd, -0.34).addScaledVector(radial, 0.24).addScaledVector(side, 0.13);
          dLook = p.pos.clone().lerp(surfaceAhead, 0.50);
          dFov = 56;
          label = `${km} KM • M${mach} → ${tName}`;
        } else if (c.mode === 'jet') {
          const bank = Math.sin(p.t * Math.PI * 2) * 0.15;
          dPos = p.pos.clone().addScaledVector(hFwd, -0.20).addScaledVector(radial, 0.11).addScaledVector(side, 0.08);
          dLook = p.pos.clone().lerp(p.endVec.clone().multiplyScalar(1.006), 0.45);
          dUp = radial.clone().addScaledVector(side, bank).normalize();
          dFov = 54;
          label = `MACH 2.2 → ${tName}`;
        } else if (c.mode === 'soldiers') {
          dPos = p.pos.clone().addScaledVector(hFwd, -0.17).addScaledVector(radial, 0.085).addScaledVector(side, 0.10);
          dLook = p.pos.clone().lerp(p.endVec.clone().multiplyScalar(1.006), 0.56);
          dFov = 48;
          label = `ASSAULT → ${tName}`;
        } else {
          const tn = p.endVec.clone().normalize();
          const b = getSurfaceBasis(tn);
          const a = this.clockTime * 0.55;
          dPos = tn.clone().multiplyScalar(1.42).addScaledVector(b.east, Math.cos(a) * 0.14).addScaledVector(b.north, Math.sin(a) * 0.14);
          dLook = tn.clone().multiplyScalar(1.008);
          dUp = b.north;
          dFov = 42;
          label = `LOCKED → ${tName}`;
        }

        const bl = 1 - Math.exp(-dt * 8.0);
        c.pos.lerp(dPos, bl);
        c.lookAt.lerp(dLook, bl);
        c.up.lerp(dUp, bl).normalize();
        c.fov += (dFov - c.fov) * bl;
        if (this.onBannerUpdate) this.onBannerUpdate(label);
      }
    } else {
      // Smooth Direct 1:1 Orbital Trackball with Natural Inertia!
      if (!gameState.started && !isDragging && c.targetLon === null) {
        c.lon += dt * 5.0;
      }
      if (c.targetLon !== null && c.targetLat !== null) {
        const s = 1 - Math.exp(-dt * 7.5);
        const dLo = ((c.targetLon - c.lon + 540) % 360) - 180;
        c.lon += dLo * s;
        c.lat += (c.targetLat - c.lat) * s;
        if (Math.abs(dLo) < 0.2 && Math.abs(c.targetLat - c.lat) < 0.2) {
          c.targetLon = null; c.targetLat = null;
        }
      } else if (!isDragging) {
        c.lon += c.velLon * dt;
        c.lat = THREE.MathUtils.clamp(c.lat + c.velLat * dt, -76, 76);
        const damp = Math.exp(-dt * 6.5);
        c.velLon *= damp;
        c.velLat *= damp;
      }
      c.dist += (c.targetDist - c.dist) * (1 - Math.exp(-dt * 10));

      const dPos = latLonToVec3(c.lat, c.lon, c.dist);
      const bl = 1 - Math.exp(-dt * 16);
      c.pos.lerp(dPos, bl);
      c.lookAt.lerp(new THREE.Vector3(0, 0, 0), bl);
      c.up.lerp(new THREE.Vector3(0, 1, 0), bl).normalize();
      c.fov += (45 - c.fov) * bl;
    }

    // Apply camera & shake
    this.camera.position.copy(c.pos);
    if (c.shake > 0.0005) {
      this.camera.position.x += (Math.random() - 0.5) * c.shake;
      this.camera.position.y += (Math.random() - 0.5) * c.shake;
      this.camera.position.z += (Math.random() - 0.5) * c.shake;
    }
    this.camera.up.copy(c.up);
    this.camera.lookAt(c.lookAt);
    if (Math.abs(this.camera.fov - c.fov) > 0.05) {
      this.camera.fov = c.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // Project a 3D world point to 2D screen coordinates (for crisp HTML floating markers/damage pops)
  projectToScreen(vec3) {
    const camPos = this.camera.position;
    // Check horizon visibility against sphere
    const r2 = vec3.lengthSq();
    if (camPos.clone().sub(vec3).dot(vec3) < 0.02 * r2) return null;
    const p = vec3.clone().project(this.camera);
    if (p.z > 1) return null;
    return {
      x: (p.x * 0.5 + 0.5) * window.innerWidth,
      y: (-p.y * 0.5 + 0.5) * window.innerHeight
    };
  }
}
