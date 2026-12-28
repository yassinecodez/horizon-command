import * as THREE from 'three';
import { DEG, latLonToVec3, vec3ToLatLon } from './worldData.js';
import {
  createCountryStructGroup,
  updateCountryStructGroup,
  getSurfaceBasis,
  orientToNormal
} from './countryModels.js';
import {
  createWeaponMesh,
  animateWeaponMesh,
  createInterceptorMesh,
  getTrailColor,
  ExplosionManager
} from './weaponModels.js';

export { getSurfaceBasis, orientToNormal };

// ============================================================================
// MODULE-SCOPED SCRATCH OBJECTS & SHARED MATERIALS (ZERO PER-FRAME ALLOCATIONS)
// ============================================================================
const MAX_TRAIL_PTS = 36;
const SMOOTH_BG_STRUCT_CAP = 6;

const _ndc = new THREE.Vector2();
const _zeroVec = new THREE.Vector3(0, 0, 0);
const _yUp = new THREE.Vector3(0, 1, 0);
const _xAxis = new THREE.Vector3(1, 0, 0);

const _radial = new THREE.Vector3();
const _toEnd = new THREE.Vector3();
const _tang = new THREE.Vector3();
const _hFwd = new THREE.Vector3();
const _side = new THREE.Vector3();
const _surfAhead = new THREE.Vector3();
const _dPos = new THREE.Vector3();
const _dLook = new THREE.Vector3();
const _dUp = new THREE.Vector3();
const _basisEast = new THREE.Vector3();
const _basisNorth = new THREE.Vector3();
const _basisUp = new THREE.Vector3();
const _tmpA = new THREE.Vector3();
const _tmpB = new THREE.Vector3();
const _projTmp = new THREE.Vector3();
const _camDir = new THREE.Vector3();

const ARC_MAT_ALLY = new THREE.MeshBasicMaterial({
  color: 0x38bdf8,
  transparent: true,
  opacity: 0.65,
  depthWrite: false
});

const ARC_MAT_WAR = new THREE.MeshBasicMaterial({
  color: 0xef4444,
  transparent: true,
  opacity: 0.72,
  depthWrite: false
});

const TRAIL_MAT_CACHE = new Map();
function getSharedTrailMaterial(wid) {
  let mat = TRAIL_MAT_CACHE.get(wid);
  if (!mat) {
    mat = new THREE.LineBasicMaterial({
      color: getTrailColor(wid),
      transparent: true,
      opacity: 0.85
    });
    TRAIL_MAT_CACHE.set(wid, mat);
  }
  return mat;
}

function latLonToVec3Into(lat, lon, r, out) {
  const phi = lat * DEG;
  const lam = lon * DEG;
  const cp = Math.cos(phi);
  return out.set(
    r * cp * Math.cos(lam),
    r * Math.sin(phi),
    -r * cp * Math.sin(lam)
  );
}

function surfaceBasisInto(unitPos, eastOut, northOut, upOut) {
  upOut.copy(unitPos).normalize();
  const ref = Math.abs(upOut.y) > 0.92 ? _xAxis : _yUp;
  eastOut.crossVectors(ref, upOut).normalize();
  northOut.crossVectors(upOut, eastOut).normalize();
}

// ============================================================================
// MAIN THREE.JS 3D GLOBE ENGINE (60 FPS MOBILE-OPTIMIZED)
// ============================================================================
export class Globe3D {
  constructor(canvas, worldData) {
    this.canvas = canvas;
    this.worldData = worldData;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030712);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.02, 50);
    this.camera.position.set(0, 0, 2.5);

    this.raycaster = new THREE.Raycaster();
    this.clockTime = 0;
    this.quality = 'high';
    this.viewportW = 1;
    this.viewportH = 1;
    this._rectLeft = 0;
    this._rectTop = 0;
    this._rectW = 1;
    this._rectH = 1;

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

    // Pooled GPU-friendly explosion system (ZERO dynamic PointLights!)
    this.explosionMgr = new ExplosionManager(this.fxGroup);

    this.projMeshes = new Map();
    this.structNodes = new Map(); // countryId -> Group
    this.lastArcKey = '';
    this.onBannerUpdate = null;
    this._lastTelemetry = null;

    // Reusable collections for zero-alloc per-frame syncs
    this._activeStructIds = new Set();
    this._aliveProjIds = new Set();
    this._bgTopIds = new Array(SMOOTH_BG_STRUCT_CAP).fill(null);
    this._bgTopDots = new Float32Array(SMOOTH_BG_STRUCT_CAP);

    this._buildLightsAndSpace();
    this._buildEarth();
    this.setQuality('high');
  }

  _buildLightsAndSpace() {
    // Exactly 3 static scene lights created once at startup (ZERO dynamic PointLights)
    const ambient = new THREE.HemisphereLight(0xcbe8ff, 0x1a273d, 1.05);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xfff5e4, 2.25);
    sun.position.set(5, 3.4, 4.5);
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.72);
    rimLight.position.set(-4.2, -1.8, -4.2);
    this.scene.add(rimLight);

    // Pre-baked lightweight procedural metallic reflection environment (zero per-frame cost!)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0b1526);
      const keyPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(8, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff3d6, side: THREE.DoubleSide })
      );
      keyPanel.position.set(5, 4, 5);
      keyPanel.lookAt(0, 0, 0);
      envScene.add(keyPanel);
      const coolPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 6),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
      );
      coolPanel.position.set(-5, -2, -4);
      coolPanel.lookAt(0, 0, 0);
      envScene.add(coolPanel);
      const envRT = pmrem.fromScene(envScene, 0.04);
      this.scene.environment = envRT.texture;
      if ('environmentIntensity' in this.scene) this.scene.environmentIntensity = 0.55;
      keyPanel.geometry.dispose();
      keyPanel.material.dispose();
      coolPanel.geometry.dispose();
      coolPanel.material.dispose();
      pmrem.dispose();
    } catch (_) {}

    // 3D Starfield (1,600 crisp stars)
    const count = 1600;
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

    // 1. Primary 3D Shaded Earth Sphere (64x48: crisp curvature at half the vertex cost)
    const earthGeo = new THREE.SphereGeometry(1.0, 64, 48);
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

    // 2. Soft Drifting 3D Cloud Layer (40x28 segments for mobile GPU efficiency)
    const cloudGeo = new THREE.SphereGeometry(1.012, 40, 28);
    const cloudMat = new THREE.MeshLambertMaterial({
      map: cloudTexture,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    this.cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    this.earthGroup.add(this.cloudMesh);

    // 3. Custom GLSL Atmospheric Fresnel Glow Halo (fixed soft NASA orbital fade)
    const atmosGeo = new THREE.SphereGeometry(1.09, 40, 28);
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

    // 4. Subtle front-side atmospheric horizon scatter rim
    const rimGeo = new THREE.SphereGeometry(1.006, 40, 28);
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

  setQuality(mode = 'high') {
    this.quality = mode === 'smooth' ? 'smooth' : 'high';
    const dpr = window.devicePixelRatio || 1;
    const maxDpr = this.quality === 'smooth' ? 1.45 : 2.0;
    this.renderer.setPixelRatio(Math.min(dpr, maxDpr));
    if (this.cloudMesh) this.cloudMesh.visible = true;
    this.resize();
  }

  resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.viewportW = w;
    this.viewportH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);

    const rect = this.canvas.getBoundingClientRect();
    this._rectLeft = rect.left;
    this._rectTop = rect.top;
    this._rectW = rect.width || w;
    this._rectH = rect.height || h;
  }

  pickCountryAtClient(clientX, clientY) {
    _ndc.set(
      ((clientX - this._rectLeft) / this._rectW) * 2 - 1,
      -((clientY - this._rectTop) / this._rectH) * 2 + 1
    );
    this.raycaster.setFromCamera(_ndc, this.camera);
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
    this._lastTelemetry = null;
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
    this._lastTelemetry = null;
    return true;
  }

  // Sync detailed 3D Strategic Structures on relevant countries (zero per-frame allocations)
  syncStructures(gameState) {
    const activeIds = this._activeStructIds;
    activeIds.clear();

    if (gameState.started) {
      const pNation = gameState.nations[gameState.playerId];
      const closeZoom = this.cam.dist < 1.85;
      const isSmooth = this.quality === 'smooth';
      const countries = gameState.countryList || Object.values(gameState.countries);

      if (gameState.selectedId) activeIds.add(gameState.selectedId);
      if (this.cam.followProj?.targetId) activeIds.add(this.cam.followProj.targetId);

      // Reset top-N nearest background structure tracking for Smooth mobile mode
      let bgCount = 0;
      if (closeZoom && isSmooth) {
        _camDir.copy(this.camera.position).normalize();
        for (let k = 0; k < SMOOTH_BG_STRUCT_CAP; k++) {
          this._bgTopIds[k] = null;
          this._bgTopDots[k] = -2;
        }
      }

      for (let i = 0; i < countries.length; i++) {
        const c = countries[i];
        if (c.owner === gameState.playerId || (pNation && pNation.enemies.has(c.owner))) {
          activeIds.add(c.id);
        } else if (closeZoom && c.tier >= 2) {
          if (!isSmooth) {
            activeIds.add(c.id);
          } else {
            // Keep only the nearest 6 non-war background countries facing the camera
            const dot = c.centerVec.dot(_camDir);
            if (dot > 0.25) {
              if (bgCount < SMOOTH_BG_STRUCT_CAP) {
                this._bgTopIds[bgCount] = c.id;
                this._bgTopDots[bgCount] = dot;
                bgCount++;
              } else {
                let minIdx = 0;
                let minDot = this._bgTopDots[0];
                for (let k = 1; k < SMOOTH_BG_STRUCT_CAP; k++) {
                  if (this._bgTopDots[k] < minDot) {
                    minDot = this._bgTopDots[k];
                    minIdx = k;
                  }
                }
                if (dot > minDot) {
                  this._bgTopIds[minIdx] = c.id;
                  this._bgTopDots[minIdx] = dot;
                }
              }
            }
          }
        }
      }

      if (closeZoom && isSmooth) {
        for (let k = 0; k < bgCount; k++) {
          if (this._bgTopIds[k]) activeIds.add(this._bgTopIds[k]);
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
        grp = createCountryStructGroup(c);
        this.structGroup.add(grp);
        this.structNodes.set(cid, grp);
      }
      updateCountryStructGroup(grp, c, gameState, this.clockTime);
    }
  }

  // Sync glowing 3D Diplomatic & War Arcs strictly when selection/ownership/alliances change
  syncArcs(gameState) {
    const selId = gameState.selectedId;
    const sc = selId ? gameState.countries[selId] : null;
    const sn = sc ? gameState.nations[sc.owner] : null;
    const key = (selId && sc && sn)
      ? `${selId}:${sc.owner}:${sn.allies.size}:${sn.enemies.size}`
      : '';

    if (key === this.lastArcKey) return;
    this.lastArcKey = key;

    while (this.arcGroup.children.length) {
      const m = this.arcGroup.children.pop();
      m.geometry?.dispose();
    }
    if (!selId || !sc || !sn) return;

    const addArc = (targetId, mat, peak) => {
      const tc = gameState.countries[targetId];
      if (!tc || !gameState.nations[targetId]?.alive) return;
      const pts = [];
      const steps = 24;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const v = new THREE.Vector3().copy(sc.centerVec).lerp(tc.centerVec, t).normalize();
        v.multiplyScalar(1.008 + Math.sin(t * Math.PI) * peak);
        pts.push(v);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 22, 0.0032, 5, false);
      this.arcGroup.add(new THREE.Mesh(geo, mat));
    };

    let count = 0;
    for (const aid of sn.allies) {
      if (count++ > 8) break;
      addArc(aid, ARC_MAT_ALLY, 0.16);
    }
    for (const eid of sn.enemies) {
      addArc(eid, ARC_MAT_WAR, 0.11);
    }
  }

  // Sync 3D Projectiles, Pre-allocated Trail Buffers, and SAM Interceptors
  syncProjectiles(projectiles) {
    const aliveSet = this._aliveProjIds;
    aliveSet.clear();
    for (let i = 0; i < projectiles.length; i++) {
      aliveSet.add(projectiles[i].id);
    }

    for (const [id, rec] of this.projMeshes.entries()) {
      if (!aliveSet.has(id)) {
        this.projGroup.remove(rec.mesh);
        if (rec.trail) {
          this.projGroup.remove(rec.trail);
          rec.trailGeo.dispose();
        }
        if (rec.interceptor) {
          this.projGroup.remove(rec.interceptor);
        }
        this.projMeshes.delete(id);
      }
    }

    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      let rec = this.projMeshes.get(p.id);

      if (!rec) {
        const mesh = createWeaponMesh(p.wid, p.isPlayer);
        this.projGroup.add(mesh);

        // Pre-allocate Float32Array(36 * 3) ONCE per projectile — never call setFromPoints()!
        const trailPositions = new Float32Array(MAX_TRAIL_PTS * 3);
        const trailGeo = new THREE.BufferGeometry();
        const trailPosAttr = new THREE.BufferAttribute(trailPositions, 3);
        trailPosAttr.setUsage(THREE.DynamicDrawUsage);
        trailGeo.setAttribute('position', trailPosAttr);
        trailGeo.setDrawRange(0, 0);

        const trail = new THREE.Line(trailGeo, getSharedTrailMaterial(p.wid));
        trail.frustumCulled = false;
        this.projGroup.add(trail);

        rec = {
          mesh,
          trail,
          trailGeo,
          trailPosAttr,
          trailPositions,
          interceptor: null
        };
        this.projMeshes.set(p.id, rec);
      }

      // Position & orient 3D weapon model along flight vector (zero allocations)
      rec.mesh.position.copy(p.pos);
      _tmpA.copy(p.pos).add(p.velDir);
      rec.mesh.up.copy(p.pos).normalize();
      rec.mesh.lookAt(_tmpA);

      // Animate flames, plasma cones, tank cannons, jet banking, drone swarm, EMP rings
      animateWeaponMesh(rec.mesh, p.wid, this.clockTime, p.t);

      // Update pre-allocated trail buffer in place
      const trailPts = p.trail;
      const total = trailPts.length;
      if (total >= 2) {
        const count = total > MAX_TRAIL_PTS ? MAX_TRAIL_PTS : total;
        const startIdx = total - count;
        const arr = rec.trailPositions;
        for (let k = 0; k < count; k++) {
          const pt = trailPts[startIdx + k];
          const o = k * 3;
          arr[o] = pt.x;
          arr[o + 1] = pt.y;
          arr[o + 2] = pt.z;
        }
        rec.trailPosAttr.needsUpdate = true;
        rec.trailGeo.setDrawRange(0, count);
      } else {
        rec.trailGeo.setDrawRange(0, 0);
      }

      // Detailed SAM Interceptor missile visual
      if (p.iLaunched && p.iPos) {
        if (!rec.interceptor) {
          const im = createInterceptorMesh();
          this.projGroup.add(im);
          rec.interceptor = im;
        }
        rec.interceptor.position.copy(p.iPos);
        rec.interceptor.up.copy(p.iPos).normalize();
        rec.interceptor.lookAt(p.pos);
        const iud = rec.interceptor.userData;
        if (iud && iud.flame) {
          const fl = 0.85 + 0.35 * Math.sin(this.clockTime * 72);
          iud.flame.scale.set(1, 1, fl);
          if (iud.glow) iud.glow.scale.setScalar(0.015 + fl * 0.005);
        }
      }
    }
  }

  spawnExplosion(pos, colorHex, style) {
    const resolvedStyle = typeof style === 'boolean'
      ? (style ? 'big' : 'medium')
      : (style || 'medium');
    this.explosionMgr.spawn(pos, colorHex, resolvedStyle);
  }

  update(dt, gameState, isDragging) {
    this.clockTime += dt;
    if (this.cloudMesh && this.cloudMesh.visible) {
      this.cloudMesh.rotation.y += dt * 0.008;
    }

    this.explosionMgr.update(dt);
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
        _tmpA.copy(c.holdPos).normalize();
        c.pos.copy(c.holdPos).addScaledVector(_tmpA, (0.95 - c.holdTimer) * 0.14);
        c.lookAt.copy(c.holdLook);
        c.up.copy(c.holdUp);
        if (c.holdTimer <= 0) {
          this.exitActionCam();
          if (this.onBannerUpdate) this.onBannerUpdate(null);
        }
      } else {
        const p = c.followProj;
        _radial.copy(p.pos).normalize();
        _toEnd.subVectors(p.endVec, p.startVec);
        _tang.copy(_toEnd).addScaledVector(_radial, -_toEnd.dot(_radial));

        if (_tang.lengthSq() > 1e-5) {
          _hFwd.copy(_tang).normalize();
        } else {
          surfaceBasisInto(_radial, _basisEast, _basisNorth, _basisUp);
          _hFwd.copy(_basisEast);
        }
        _side.crossVectors(_hFwd, _radial).normalize();
        _surfAhead.copy(_radial).lerp(p.endVec, 0.44).normalize().multiplyScalar(1.006);

        const tName = gameState.countries[p.targetId]?.name || '';
        _dUp.copy(_radial);
        let dFov = 54;
        let label = '';

        if (c.mode === 'rocket') {
          const km = Math.max(5, Math.round((p.pos.length() - 1.006) * 1450));
          const mach = (p.wid === 'hypersonic' ? 18.4 : 11.2 + Math.sin(p.t * Math.PI) * 4.8).toFixed(1);
          _dPos.copy(p.pos)
            .addScaledVector(_hFwd, -0.34)
            .addScaledVector(_radial, 0.24)
            .addScaledVector(_side, 0.13);
          _dLook.copy(p.pos).lerp(_surfAhead, 0.50);
          dFov = 56;
          label = `${km} KM • M${mach} → ${tName}`;
        } else if (c.mode === 'jet') {
          const bank = Math.sin(p.t * Math.PI * 2) * 0.15;
          _dPos.copy(p.pos)
            .addScaledVector(_hFwd, -0.20)
            .addScaledVector(_radial, 0.11)
            .addScaledVector(_side, 0.08);
          _tmpB.copy(p.endVec).multiplyScalar(1.006);
          _dLook.copy(p.pos).lerp(_tmpB, 0.45);
          _dUp.copy(_radial).addScaledVector(_side, bank).normalize();
          dFov = 54;
          label = `MACH 2.2 → ${tName}`;
        } else if (c.mode === 'soldiers') {
          _dPos.copy(p.pos)
            .addScaledVector(_hFwd, -0.17)
            .addScaledVector(_radial, 0.085)
            .addScaledVector(_side, 0.10);
          _tmpB.copy(p.endVec).multiplyScalar(1.006);
          _dLook.copy(p.pos).lerp(_tmpB, 0.56);
          dFov = 48;
          label = `ASSAULT → ${tName}`;
        } else {
          surfaceBasisInto(p.endVec, _basisEast, _basisNorth, _basisUp);
          const a = this.clockTime * 0.55;
          _dPos.copy(_basisUp).multiplyScalar(1.42)
            .addScaledVector(_basisEast, Math.cos(a) * 0.14)
            .addScaledVector(_basisNorth, Math.sin(a) * 0.14);
          _dLook.copy(_basisUp).multiplyScalar(1.008);
          _dUp.copy(_basisNorth);
          dFov = 42;
          label = `LOCKED → ${tName}`;
        }

        const bl = 1 - Math.exp(-dt * 8.0);
        c.pos.lerp(_dPos, bl);
        c.lookAt.lerp(_dLook, bl);
        c.up.lerp(_dUp, bl).normalize();
        c.fov += (dFov - c.fov) * bl;

        if (this.onBannerUpdate && label !== this._lastTelemetry) {
          this._lastTelemetry = label;
          this.onBannerUpdate(label);
        }
      }
    } else {
      // Smooth Direct 1:1 Orbital Trackball with Natural Inertia
      if (!gameState.started && !isDragging && c.targetLon === null) {
        c.lon += dt * 5.0;
      }
      if (c.targetLon !== null && c.targetLat !== null) {
        const s = 1 - Math.exp(-dt * 7.5);
        const dLo = ((c.targetLon - c.lon + 540) % 360) - 180;
        c.lon += dLo * s;
        c.lat += (c.targetLat - c.lat) * s;
        if (Math.abs(dLo) < 0.2 && Math.abs(c.targetLat - c.lat) < 0.2) {
          c.targetLon = null;
          c.targetLat = null;
        }
      } else if (!isDragging) {
        c.lon += c.velLon * dt;
        c.lat = THREE.MathUtils.clamp(c.lat + c.velLat * dt, -76, 76);
        const damp = Math.exp(-dt * 6.5);
        c.velLon *= damp;
        c.velLat *= damp;
      }
      c.dist += (c.targetDist - c.dist) * (1 - Math.exp(-dt * 10));

      latLonToVec3Into(c.lat, c.lon, c.dist, _dPos);
      const bl = 1 - Math.exp(-dt * 16);
      c.pos.lerp(_dPos, bl);
      c.lookAt.lerp(_zeroVec, bl);
      c.up.lerp(_yUp, bl).normalize();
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

  // Zero-allocation 3D-to-2D screen projection (pass reusable `out` object in hot loops)
  projectToScreen(vec3, out = null) {
    const r2 = vec3.lengthSq();
    _tmpA.subVectors(this.camera.position, vec3);
    if (_tmpA.dot(vec3) < 0.02 * r2) return null;

    _projTmp.copy(vec3).project(this.camera);
    if (_projTmp.z > 1) return null;

    const target = out || { x: 0, y: 0 };
    target.x = (_projTmp.x * 0.5 + 0.5) * this.viewportW;
    target.y = (-_projTmp.y * 0.5 + 0.5) * this.viewportH;
    return target;
  }
}
