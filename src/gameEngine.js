import * as THREE from 'three';
import { greatCircleDeg } from './worldData.js';
import { getSurfaceBasis } from './globe3d.js';
import { SFX } from './audio.js';

export const WEAPONS = [
  { id: 'soldiers',   icon: '⚔',  name: 'Soldiers', cost: 55,  troops: 35, tech: 0,   range: 46,  cam: 'soldiers', speed: 0.24 },
  { id: 'drones',     icon: '✦',  name: 'Drones',   cost: 65,  troops: 0,  tech: 0,   range: 62,  cam: 'orbital',  speed: 0.36 },
  { id: 'jets',       icon: '✈',  name: 'Jets',     cost: 95,  troops: 0,  tech: 0,   range: 84,  cam: 'jet',      speed: 0.44 },
  { id: 'cyber',      icon: '⚡',  name: 'Cyber',    cost: 85,  troops: 0,  tech: 50,  range: 180, cam: 'orbital',  speed: 0.90 },
  { id: 'rocket',     icon: '🚀', name: 'Rocket',   cost: 125, troops: 0,  tech: 70,  range: 180, cam: 'rocket',   speed: 0.27, silo: true },
  { id: 'covert',     icon: '🕵', name: 'Split',    cost: 110, troops: 0,  tech: 90,  range: 180, cam: 'orbital',  speed: 0.92 },
  { id: 'hypersonic', icon: '☄',  name: 'Hyper',    cost: 200, troops: 0,  tech: 150, range: 180, cam: 'rocket',   speed: 0.45, silo: true }
];
export const WEAPON_MAP = Object.fromEntries(WEAPONS.map(w => [w.id, w]));

export const STRUCTS = [
  { key: 'sam',  icon: '📡', name: 'SAM'  },
  { key: 'base', icon: '🏰', name: 'BASE' },
  { key: 'ind',  icon: '🚀', name: 'SILO' },
  { key: 'hq',   icon: '⭐', name: 'HQ'   }
];

function slerpVec3(a, b, t) {
  const va = a.clone().normalize();
  const vb = b.clone().normalize();
  const d = THREE.MathUtils.clamp(va.dot(vb), -1, 1);
  const th = Math.acos(d);
  if (th < 1e-4) return va.lerp(vb, t).normalize();
  const s = Math.sin(th);
  const w1 = Math.sin((1 - t) * th) / s;
  const w2 = Math.sin(t * th) / s;
  return va.multiplyScalar(w1).addScaledVector(vb, w2);
}

export class GameEngine {
  constructor(worldData, globe, callbacks) {
    this.worldData = worldData;
    this.globe = globe;
    this.cb = callbacks; // { onToast, onThreat, onEnd, onFloat, onActionCamStart, onActionCamEnd, onStateDirty }

    this.started = false;
    this.paused = false;
    this.speed = 1;
    this.simTime = 0;
    this.actionCamsOn = true;
    this.playerId = '504'; // Morocco
    this.selectedId = null;
    this.hoveredId = null;
    this.manualStruct = null;

    this.countries = {};
    this.nations = {};
    this.projectiles = [];
    this.activeThreat = null;
    this.textureDirty = true;

    this._initEntities();
  }

  _initEntities() {
    for (const c of this.worldData.countries) {
      const basis = getSurfaceBasis(c.centerVec);
      const span = THREE.MathUtils.clamp(Math.sqrt(c.area) * 0.0045, 0.014, 0.055);
      const sPos = (ox, oy) => c.centerVec.clone()
        .addScaledVector(basis.east, ox * span)
        .addScaledVector(basis.north, oy * span)
        .normalize();

      const hpBase = c.tier === 3 ? 140 : c.tier === 2 ? 100 : 75;
      this.countries[c.id] = {
        id: c.id,
        name: c.name,
        tier: c.tier,
        owner: c.id,
        cLat: c.cLat,
        cLon: c.cLon,
        area: c.area,
        centerVec: c.centerVec.clone(),
        samJammedUntil: 0,
        pactFracturedUntil: 0,
        fortified: 0,
        structures: {
          sam:  { hp: hpBase,      maxHp: hpBase,      pos: sPos(-0.75,  0.55) },
          base: { hp: hpBase,      maxHp: hpBase,      pos: sPos( 0.75,  0.45) },
          ind:  { hp: hpBase,      maxHp: hpBase,      pos: sPos(-0.65, -0.58) },
          hq:   { hp: hpBase + 25, maxHp: hpBase + 25, pos: sPos( 0.10, -0.05) }
        }
      };

      const unlocked = {
        soldiers: true, drones: true, jets: true,
        cyber: false, rocket: c.tier === 3, covert: false, hypersonic: false
      };

      this.nations[c.id] = {
        id: c.id,
        name: c.name,
        tier: c.tier,
        bloc: c.bloc,
        color: [...c.baseRgb],
        alive: true,
        funds: c.tier === 3 ? 340 : c.tier === 2 ? 275 : 220,
        troops: c.tier === 3 ? 230 : c.tier === 2 ? 175 : 130,
        tech: c.tier === 3 ? 55 : c.tier === 2 ? 38 : 25,
        infamy: 0,
        unlocked,
        allies: new Set(),
        enemies: new Set(),
        aiCd: 3 + Math.random() * 8
      };
    }

    // Wire starting defense pacts symmetrically
    for (const a of Object.values(this.nations)) {
      if (a.bloc === 'NONE') continue;
      for (const b of Object.values(this.nations)) {
        if (a.id !== b.id && b.bloc === a.bloc) a.allies.add(b.id);
      }
    }
  }

  getOwned(nationId) {
    return Object.values(this.countries).filter(c => c.owner === nationId);
  }

  isBreached(c) {
    const baseDown = c.structures.base.hp < c.structures.base.maxHp * 0.22;
    const samDown  = c.structures.sam.hp  < c.structures.sam.maxHp * 0.25 || this.simTime < c.samJammedUntil;
    const indDown  = c.structures.ind.hp  < c.structures.ind.maxHp * 0.25;
    return baseDown && (samDown || indDown);
  }

  samChance(c) {
    if (this.simTime < c.samJammedUntil) return 0;
    const r = c.structures.sam.hp / c.structures.sam.maxHp;
    if (r <= 0.15) return 0;
    return THREE.MathUtils.clamp((0.68 + c.fortified * 0.08) * Math.min(1, r * 1.15), 0, 0.88);
  }

  bestOrigin(nationId, targetC, wid) {
    const owned = this.getOwned(nationId);
    const w = WEAPON_MAP[wid];
    let best = null, bestD = Infinity;
    for (const c of owned) {
      if (w.silo && c.structures.ind.hp <= 10) continue;
      const d = greatCircleDeg(c.centerVec, targetC.centerVec);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best ? { origin: best, deg: bestD } : null;
  }

  pickSmartStruct(c, wid) {
    if (this.manualStruct) return this.manualStruct;
    if (wid === 'soldiers') return 'hq';
    if (wid === 'drones' || wid === 'cyber') return 'sam';
    if (wid === 'covert') return 'base';
    if (c.structures.base.hp > c.structures.base.maxHp * 0.22) return 'base';
    if (c.structures.ind.hp > c.structures.ind.maxHp * 0.22) return 'ind';
    if (c.structures.sam.hp > c.structures.sam.maxHp * 0.22) return 'sam';
    return 'hq';
  }

  declareWar(aId, dId, silent = false) {
    if (aId === dId) return;
    const A = this.nations[aId], D = this.nations[dId];
    if (!A || !D || !A.alive || !D.alive || A.enemies.has(dId)) return;
    A.allies.delete(dId); D.allies.delete(aId);
    A.enemies.add(dId);   D.enemies.add(aId);
    this.textureDirty = true;

    if (!silent) {
      A.infamy = THREE.MathUtils.clamp(A.infamy + 12, 0, 100);
      if (aId === this.playerId || dId === this.playerId) {
        this.cb.onToast(`⚔ War: ${A.name} vs ${D.name}`, '#ef4444', dId);
      }
      const home = this.countries[dId];
      const fractured = home && this.simTime < home.pactFracturedUntil;
      if (!fractured && D.allies.size > 0) {
        let joined = 0;
        for (const allyId of Array.from(D.allies)) {
          const al = this.nations[allyId];
          if (!al || !al.alive || allyId === aId || al.enemies.has(aId)) continue;
          al.allies.delete(aId); A.allies.delete(allyId);
          al.enemies.add(aId);   A.enemies.add(allyId);
          al.aiCd = Math.min(al.aiCd, 1.5 + Math.random() * 2.5);
          joined++;
        }
        if (joined > 0 && aId === this.playerId) {
          SFX.alarm();
          this.cb.onToast(`🛡 ${joined} allies entered war against you!`, '#ef4444', dId);
        }
      }
    }
  }

  launchAttack(aId, targetCid, wid, forcedStruct = null) {
    const A = this.nations[aId];
    const T = this.countries[targetCid];
    const w = WEAPON_MAP[wid];
    if (!A || !T || !w || !A.alive || T.owner === aId) return false;
    if (!A.unlocked[wid]) return false;
    if (A.funds < w.cost || (w.troops && A.troops < w.troops)) return false;

    const orig = this.bestOrigin(aId, T, wid);
    if (!orig || orig.deg > w.range) return false;

    const targetStruct = forcedStruct || this.pickSmartStruct(T, wid);
    A.funds -= w.cost;
    if (w.troops) A.troops -= w.troops;
    if (wid !== 'covert') this.declareWar(aId, T.owner, false);

    const startVec = (w.silo ? orig.origin.structures.ind.pos : orig.origin.structures.base.pos).clone();
    const endVec = T.structures[targetStruct].pos.clone();
    const arcDeg = greatCircleDeg(startVec, endVec);
    const dur = THREE.MathUtils.clamp(arcDeg / (w.speed * 42) + (w.cam === 'rocket' ? 1.85 : 1.1), 1.45, 5.2);

    const proj = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      aId,
      isPlayer: aId === this.playerId,
      targetId: T.id,
      wid,
      camType: w.cam,
      targetStruct,
      startVec,
      endVec,
      t: 0,
      dur,
      maxAlt: w.cam === 'rocket' ? THREE.MathUtils.clamp(0.18 + arcDeg * 0.0046, 0.22, 0.54) :
              w.cam === 'jet' ? 0.064 :
              w.cam === 'soldiers' ? 0.014 : 0.12,
      pos: startVec.clone().multiplyScalar(1.01),
      velDir: endVec.clone().sub(startVec).normalize(),
      trail: [],
      intercepted: false,
      checked: false,
      iLaunched: false,
      iPos: null,
      done: false
    };

    this.projectiles.push(proj);

    if (aId === this.playerId) {
      if (w.cam === 'rocket') SFX.rocket();
      else if (w.cam === 'jet') SFX.jet();
      else if (w.cam === 'soldiers') SFX.soldiers();
      else SFX.cyber();

      if (this.actionCamsOn) {
        this.cb.onActionCamStart(proj);
      }
    } else if (T.owner === this.playerId) {
      SFX.alarm();
      this.activeThreat = proj;
      this.cb.onThreat(proj, `${w.icon} ${A.name} → ${T.name}`);
    }

    this.cb.onStateDirty();
    return true;
  }

  _resolveImpact(p) {
    const T = this.countries[p.targetId];
    const A = this.nations[p.aId];
    if (!T || !A) return;
    const playerRel = p.aId === this.playerId || T.owner === this.playerId;

    if (p.intercepted) {
      this.globe.spawnExplosion(p.pos, 0x38bdf8, false);
      this.cb.onFloat(p.pos.clone(), '🛡 INTERCEPTED', '#38bdf8');
      if (playerRel) SFX.intercept();
      return;
    }

    const pos = p.endVec.clone().multiplyScalar(1.012);
    const st = T.structures[p.targetStruct];

    if (p.wid === 'cyber') {
      T.samJammedUntil = this.simTime + 24;
      T.structures.sam.hp = Math.max(0, T.structures.sam.hp - 20);
      this.globe.spawnExplosion(pos, 0x38bdf8, false);
      this.cb.onFloat(pos, '⚡ SAM JAMMED 24s', '#38bdf8');
      if (playerRel) SFX.cyber();
      return;
    }
    if (p.wid === 'covert') {
      T.pactFracturedUntil = this.simTime + 50;
      T.structures.base.hp = Math.max(0, T.structures.base.hp - 38);
      this.globe.spawnExplosion(pos, 0xfbbf24, false);
      this.cb.onFloat(pos, '🕵 ALLIES SPLIT', '#fbbf24');
      if (playerRel) SFX.cyber();
      return;
    }
    if (p.wid === 'soldiers') {
      if (!this.isBreached(T)) {
        T.structures.base.hp = Math.max(0, T.structures.base.hp - 18);
        this.globe.spawnExplosion(pos, 0xef4444, false);
        this.cb.onFloat(pos, '✖ DESTROY BASE FIRST', '#ef4444');
        if (playerRel) SFX.explode(false);
        return;
      }
      const dmg = 82 + Math.random() * 28;
      T.structures.hq.hp = Math.max(0, T.structures.hq.hp - dmg);
      this.globe.spawnExplosion(pos, 0xf59e0b, false);
      if (T.structures.hq.hp <= 5) {
        this._occupy(T, p.aId);
      } else {
        this.cb.onFloat(pos, `⭐ HQ -${Math.round(dmg)}`, '#fbbf24');
        if (playerRel) SFX.explode(false);
      }
      return;
    }

    let dmg = 45;
    if (p.wid === 'drones')     dmg = p.targetStruct === 'sam' ? 72 : 25;
    if (p.wid === 'jets')       dmg = (p.targetStruct === 'base' || p.targetStruct === 'ind') ? 74 : 34;
    if (p.wid === 'rocket')     dmg = (p.targetStruct === 'ind'  || p.targetStruct === 'base') ? 92 : 58;
    if (p.wid === 'hypersonic') dmg = 120;

    if (p.wid === 'jets') {
      const sp = this.samChance(T);
      if (sp > 0 && Math.random() < sp * 0.85) {
        dmg = Math.round(dmg * 0.28);
        this.cb.onFloat(p.endVec.clone().multiplyScalar(1.045), '📡 SAM FLAK!', '#38bdf8');
      }
    }
    if (p.targetStruct === 'hq' && !this.isBreached(T)) dmg = Math.round(dmg * 0.25);

    st.hp = Math.max(0, st.hp - dmg);
    const big = p.wid === 'rocket' || p.wid === 'hypersonic';
    const colHex = p.wid === 'hypersonic' ? 0xf43f5e : p.wid === 'rocket' ? 0xf97316 : 0xfbbf24;
    const colCss = p.wid === 'hypersonic' ? '#f43f5e' : p.wid === 'rocket' ? '#f97316' : '#fbbf24';
    this.globe.spawnExplosion(pos, colHex, big);
    this.cb.onFloat(pos, `${p.targetStruct.toUpperCase()} -${dmg}`, colCss);

    if (playerRel || this.globe.cam.followProj === p) {
      SFX.explode(big);
      this.globe.cam.shake = big ? 0.025 : 0.012;
    }
    this.cb.onStateDirty();
  }

  _occupy(T, newId) {
    const oldId = T.owner;
    const N = this.nations[newId], O = this.nations[oldId];
    T.owner = newId;
    T.structures.hq.hp   = Math.round(T.structures.hq.maxHp * 0.65);
    T.structures.base.hp = Math.round(T.structures.base.maxHp * 0.38);
    T.structures.sam.hp  = Math.round(T.structures.sam.maxHp * 0.35);
    T.structures.ind.hp  = Math.round(T.structures.ind.maxHp * 0.42);
    T.samJammedUntil = 0;
    T.pactFracturedUntil = 0;

    N.funds += 100;
    N.tech += 25;
    N.infamy = THREE.MathUtils.clamp(N.infamy + 8, 0, 100);
    this.textureDirty = true;

    this.globe.spawnExplosion(T.centerVec.clone().multiplyScalar(1.015), 0x10b981, true);
    this.cb.onFloat(T.centerVec.clone().multiplyScalar(1.045), `🏴 ${N.name.toUpperCase()}!`, '#10b981');

    if (newId === this.playerId) {
      SFX.capture();
      this.cb.onToast(`🏴 Occupied ${T.name}!`, '#10b981', T.id);
    } else if (oldId === this.playerId) {
      SFX.alarm();
      this.cb.onToast(`✖ Lost ${T.name} to ${N.name}!`, '#ef4444', T.id);
    }

    if (O && this.getOwned(oldId).length === 0) {
      O.alive = false;
      if (oldId === this.playerId) {
        this.paused = true;
        this.cb.onEnd(false, `Your last territory fell to ${N.name}.`);
      }
    }
    const ownedCount = this.getOwned(newId).length;
    if (newId === this.playerId && ownedCount >= 25) {
      this.paused = true;
      this.cb.onEnd(true, `${N.name} now commands ${ownedCount} nations across Earth!`);
    }
    this.cb.onStateDirty();
  }

  update(dt) {
    if (!this.started || this.paused) return;
    const sdt = dt * this.speed;
    if (sdt <= 0) return;

    this.simTime += sdt;
    this._updateEconomyAndAI(sdt);
    this._updateProjectiles(sdt);
  }

  _updateEconomyAndAI(dt) {
    const allCountries = Object.values(this.countries);

    for (const n of Object.values(this.nations)) {
      if (!n.alive) continue;
      const owned = this.getOwned(n.id);
      if (!owned.length) { n.alive = false; continue; }

      let fr = 3.6, tr = 2.8, te = 1.4;
      for (const c of owned) {
        const ir = c.structures.ind.hp / c.structures.ind.maxHp;
        const br = c.structures.base.hp / c.structures.base.maxHp;
        fr += (4.4 + c.tier * 2.2) * (0.2 + 0.8 * ir);
        tr += (3.2 + c.tier * 1.4) * (0.2 + 0.8 * br);
        te += (1.2 + c.tier * 0.65) * (0.25 + 0.75 * ir);
      }
      n.funds  = Math.min(2500, n.funds  + fr * dt);
      n.troops = Math.min(1200, n.troops + tr * dt);
      n.tech   = Math.min(1200, n.tech   + te * dt);
      n.infamy = Math.max(0, n.infamy - dt * 0.22);

      if (n.id === this.playerId) continue;
      n.aiCd -= dt;
      if (n.aiCd > 0) continue;
      n.aiCd = (n.tier >= 2 ? 4.2 : 10.0) + Math.random() * 6.0;

      // Symmetric tech research
      for (const wid of ['cyber', 'rocket', 'covert', 'hypersonic']) {
        const w = WEAPON_MAP[wid];
        if (!n.unlocked[wid] && n.tech >= w.tech) { n.tech -= w.tech; n.unlocked[wid] = true; break; }
      }

      // Repair damaged home
      const home = owned[0];
      if (this.simTime > home.samJammedUntil && n.funds >= 95 &&
          (home.structures.sam.hp < home.structures.sam.maxHp * 0.45 || home.structures.base.hp < home.structures.base.maxHp * 0.45)) {
        n.funds -= 80;
        for (const s of STRUCTS) {
          home.structures[s.key].hp = Math.min(home.structures[s.key].maxHp, home.structures[s.key].hp + home.structures[s.key].maxHp * 0.38);
        }
        continue;
      }

      if (this.projectiles.length > 22 && !n.enemies.has(this.playerId)) continue;

      let target = null;
      const enemyCs = allCountries.filter(c => n.enemies.has(c.owner));
      if (enemyCs.length) {
        enemyCs.sort((a, b) =>
          (greatCircleDeg(home.centerVec, a.centerVec) - (this.isBreached(a) ? 35 : 0)) -
          (greatCircleDeg(home.centerVec, b.centerVec) - (this.isBreached(b) ? 35 : 0))
        );
        target = enemyCs[0];
      } else if (n.funds >= 210 && (n.tier >= 2 ? Math.random() < 0.24 : Math.random() < 0.07)) {
        const near = allCountries.filter(c => c.owner !== n.id && !n.allies.has(c.owner) && greatCircleDeg(home.centerVec, c.centerVec) < 28);
        if (near.length) {
          near.sort((a, b) =>
            (this.nations[a.owner].allies.size * 16 + greatCircleDeg(home.centerVec, a.centerVec)) -
            (this.nations[b.owner].allies.size * 16 + greatCircleDeg(home.centerVec, b.centerVec))
          );
          target = near[0];
        }
      }
      if (!target) continue;

      const samUp = this.samChance(target) > 0.25;
      const br = this.isBreached(target);
      const d = greatCircleDeg(home.centerVec, target.centerVec);
      let wid = null, st = null;
      if (br && n.troops >= 38 && n.funds >= 60 && d <= 46) { wid = 'soldiers'; st = 'hq'; }
      else if (samUp) {
        if (n.unlocked.cyber && n.funds >= 90 && Math.random() < 0.6) { wid = 'cyber'; st = 'sam'; }
        else if (n.unlocked.hypersonic && n.funds >= 210 && Math.random() < 0.4) { wid = 'hypersonic'; st = 'sam'; }
        else if (n.funds >= 70 && d <= 62) { wid = 'drones'; st = 'sam'; }
        else if (n.unlocked.rocket && n.funds >= 135) { wid = 'rocket'; st = 'ind'; }
      } else {
        st = target.structures.base.hp > target.structures.base.maxHp * 0.22 ? 'base' : 'ind';
        if (n.unlocked.hypersonic && n.funds >= 210 && Math.random() < 0.35) wid = 'hypersonic';
        else if (n.unlocked.rocket && n.funds >= 130 && (d > 42 || Math.random() < 0.5)) wid = 'rocket';
        else if (n.funds >= 100 && d <= 84) wid = 'jets';
        else if (n.funds >= 70 && d <= 62) wid = 'drones';
      }
      if (wid) this.launchAttack(n.id, target.id, wid, st);
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const prev = p.pos.clone();
      p.t += dt / p.dur;
      const u = THREE.MathUtils.clamp(p.t, 0, 1);
      const dir = slerpVec3(p.startVec, p.endVec, u);
      const alt = p.wid === 'rocket' ? 0.012 + Math.sin(u * Math.PI) * p.maxAlt :
                  p.wid === 'hypersonic' ? 0.012 + Math.pow(Math.sin(u * Math.PI), 0.7) * (p.maxAlt * 0.7) :
                  p.wid === 'jets' ? 0.016 + Math.sin(u * Math.PI) * 0.055 :
                  p.wid === 'soldiers' ? 0.012 : 0.018 + Math.sin(u * Math.PI) * 0.095;

      p.pos.copy(dir).multiplyScalar(1.0 + alt);
      const delta = p.pos.clone().sub(prev);
      if (delta.lengthSq() > 1e-10) p.velDir.copy(delta).normalize();

      p.trail.push(p.pos.clone());
      if (p.trail.length > (p.wid === 'rocket' || p.wid === 'hypersonic' ? 32 : 16)) p.trail.shift();

      // SAM Interception check at 76% flight for Ballistic Rockets
      if (!p.checked && u >= 0.76 && p.wid === 'rocket') {
        p.checked = true;
        const T = this.countries[p.targetId];
        if (Math.random() < this.samChance(T)) {
          p.intercepted = true;
          p.iLaunched = true;
          p.iPos = T.structures.sam.pos.clone().multiplyScalar(1.01);
        }
      }
      if (p.iLaunched && p.iPos) {
        p.iPos.lerp(p.pos, THREE.MathUtils.clamp(dt * 9.5, 0, 1));
      }

      if (p.t >= (p.intercepted ? 0.87 : 1.0)) {
        p.done = true;
        this._resolveImpact(p);
        if (this.activeThreat === p) {
          this.activeThreat = null;
          this.cb.onThreat(null);
        }
        if (this.globe.cam.followProj === p) {
          this.globe.cam.holdTimer = 0.95;
          this.globe.cam.holdPos.copy(this.globe.cam.pos);
          this.globe.cam.holdLook.copy(p.pos);
          this.globe.cam.holdUp.copy(this.globe.cam.up);
        }
        this.projectiles.splice(i, 1);
      }
    }
  }
}
