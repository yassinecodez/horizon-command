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

// Reusable scratch vectors to avoid per-frame GC allocations on mobile
const _slerpA = new THREE.Vector3();
const _slerpB = new THREE.Vector3();
const _prevPos = new THREE.Vector3();
const _dirVec = new THREE.Vector3();
const _deltaVec = new THREE.Vector3();
const EMPTY_OWNED = Object.freeze([]);

function slerpVec3Into(a, b, t, out) {
  _slerpA.copy(a).normalize();
  _slerpB.copy(b).normalize();
  const d = THREE.MathUtils.clamp(_slerpA.dot(_slerpB), -1, 1);
  const th = Math.acos(d);
  if (th < 1e-4) {
    return out.copy(_slerpA).lerp(_slerpB, t).normalize();
  }
  const s = Math.sin(th);
  const w1 = Math.sin((1 - t) * th) / s;
  const w2 = Math.sin(t * th) / s;
  return out.copy(_slerpA).multiplyScalar(w1).addScaledVector(_slerpB, w2);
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
    this.countryList = [];
    this.nationList = [];
    this._ownedMap = new Map();
    this.projectiles = [];
    this.activeThreat = null;
    this.textureDirty = true;

    this.stats = {
      captured: 0,
      strikesLaunched: 0,
      missilesIntercepted: 0,
      structuresDestroyed: 0,
      warsWon: 0
    };

    this.playerLevel = 1;
    this.playerXp = 0;
    this.playerXpNext = 100;
    this._xpTrackedPlayerId = null;
    this._knownUnlocked = null;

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

    this.countryList = Object.values(this.countries);
    this.nationList = Object.values(this.nations);
    this._rebuildOwnedCache();

    // Wire starting defense pacts symmetrically
    for (let i = 0; i < this.nationList.length; i++) {
      const a = this.nationList[i];
      if (a.bloc === 'NONE') continue;
      for (let j = 0; j < this.nationList.length; j++) {
        const b = this.nationList[j];
        if (a.id !== b.id && b.bloc === a.bloc) a.allies.add(b.id);
      }
    }
  }

  _rebuildOwnedCache() {
    this._ownedMap.clear();
    for (let i = 0; i < this.nationList.length; i++) {
      this._ownedMap.set(this.nationList[i].id, []);
    }
    for (let i = 0; i < this.countryList.length; i++) {
      const c = this.countryList[i];
      let arr = this._ownedMap.get(c.owner);
      if (!arr) {
        arr = [];
        this._ownedMap.set(c.owner, arr);
      }
      arr.push(c);
    }
  }

  _moveOwnership(T, oldId, newId) {
    const oldArr = this._ownedMap.get(oldId);
    if (oldArr) {
      const idx = oldArr.indexOf(T);
      if (idx !== -1) oldArr.splice(idx, 1);
    }
    let newArr = this._ownedMap.get(newId);
    if (!newArr) {
      newArr = [];
      this._ownedMap.set(newId, newArr);
    }
    newArr.push(T);
  }

  getOwned(nationId) {
    return this._ownedMap.get(nationId) || EMPTY_OWNED;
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
    // Underdog home defense morale slightly sharpens homeland SAM batteries
    let moraleBonus = 0;
    if (c.id === c.owner && c.tier <= 2) {
      const cnt = this.getOwned(c.owner).length;
      if (cnt === 1) moraleBonus = 0.06;
      else if (cnt === 2) moraleBonus = 0.03;
    }
    return THREE.MathUtils.clamp((0.68 + c.fortified * 0.08 + moraleBonus) * Math.min(1, r * 1.15), 0, 0.90);
  }

  bestOrigin(nationId, targetC, wid) {
    const owned = this.getOwned(nationId);
    const w = WEAPON_MAP[wid];
    let best = null, bestD = Infinity;
    for (let i = 0; i < owned.length; i++) {
      const c = owned[i];
      if (w.silo && c.structures.ind.hp <= 10) continue;
      const d = greatCircleDeg(c.centerVec, targetC.centerVec);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best ? { origin: best, deg: bestD } : null;
  }

  _inRange(nationId, targetC, wid) {
    const orig = this.bestOrigin(nationId, targetC, wid);
    return !!(orig && orig.deg <= WEAPON_MAP[wid].range);
  }

  pickSmartStruct(c, wid, allowManual = true) {
    if (allowManual && this.manualStruct) return this.manualStruct;
    if (wid === 'soldiers') return 'hq';
    if (wid === 'drones' || wid === 'cyber') return 'sam';
    if (wid === 'covert') return 'base';
    if (c.structures.base.hp > c.structures.base.maxHp * 0.22) return 'base';
    if (c.structures.ind.hp > c.structures.ind.maxHp * 0.22) return 'ind';
    if (c.structures.sam.hp > c.structures.sam.maxHp * 0.22) return 'sam';
    return 'hq';
  }

  getTacticalHint(country) {
    const c = typeof country === 'string' ? this.countries[country] : country;
    if (!c || c.owner === this.playerId) return null;

    const pl = this.nations[this.playerId];
    const ow = this.nations[c.owner];
    if (!pl || !ow) return null;

    // 1. Capital Breached -> Capture with Soldiers!
    if (this.isBreached(c)) {
      if (this._inRange(this.playerId, c, 'soldiers')) {
        return { badge: '⚔ CAPTURE!', weaponId: 'soldiers', color: '#10b981' };
      }
      return { badge: '🗺 NEED BASE', weaponId: 'soldiers', color: '#f59e0b' };
    }

    // 2. Heavily Allied & Not Yet At War -> Split Allies with Covert!
    const fractured = this.simTime < c.pactFracturedUntil;
    const atWar = pl.enemies.has(c.owner);
    if (!atWar && !fractured && ow.allies.size >= 2) {
      let liveAllies = 0;
      for (const aid of ow.allies) {
        if (aid !== this.playerId && this.nations[aid]?.alive) liveAllies++;
      }
      if (liveAllies >= 2 && (pl.unlocked.covert || pl.tech >= WEAPON_MAP.covert.tech)) {
        return { badge: '🕵 SPLIT ALLIES', weaponId: 'covert', color: '#fbbf24' };
      }
    }

    // 3. SAM Currently EMP-Jammed -> Cash in +35% Jammed Crit!
    if (this.simTime < c.samJammedUntil) {
      if (pl.unlocked.hypersonic && this._inRange(this.playerId, c, 'hypersonic')) {
        return { badge: '☄ JAMMED CRIT!', weaponId: 'hypersonic', color: '#f43f5e' };
      }
      if (pl.unlocked.rocket && this._inRange(this.playerId, c, 'rocket')) {
        return { badge: '🚀 JAMMED CRIT!', weaponId: 'rocket', color: '#f97316' };
      }
      if (this._inRange(this.playerId, c, 'jets')) {
        return { badge: '✈ JAMMED CRIT!', weaponId: 'jets', color: '#f59e0b' };
      }
      return { badge: '✈ SMASH BASE', weaponId: 'jets', color: '#f59e0b' };
    }

    // 4. SAM Active -> Jam or Suppress SAM first!
    if (this.samChance(c) > 0.25) {
      if (pl.unlocked.cyber) {
        return { badge: '⚡ JAM SAM', weaponId: 'cyber', color: '#38bdf8' };
      }
      if (this._inRange(this.playerId, c, 'drones')) {
        return { badge: '⚡ JAM SAM', weaponId: 'drones', color: '#38bdf8' };
      }
      if (pl.unlocked.hypersonic && this._inRange(this.playerId, c, 'hypersonic')) {
        return { badge: '☄ PIERCE SAM', weaponId: 'hypersonic', color: '#f43f5e' };
      }
      return { badge: '⚡ JAM SAM', weaponId: 'cyber', color: '#38bdf8' };
    }

    // 5. Airspace Clear -> Smash Base or Silo to Trigger Breach!
    const baseUp = c.structures.base.hp >= c.structures.base.maxHp * 0.22;
    if (baseUp) {
      if (this._inRange(this.playerId, c, 'jets')) {
        return { badge: '✈ SMASH BASE', weaponId: 'jets', color: '#f59e0b' };
      }
      if (pl.unlocked.hypersonic && this._inRange(this.playerId, c, 'hypersonic')) {
        return { badge: '☄ SMASH BASE', weaponId: 'hypersonic', color: '#f43f5e' };
      }
      if (pl.unlocked.rocket && this._inRange(this.playerId, c, 'rocket')) {
        return { badge: '🚀 SMASH BASE', weaponId: 'rocket', color: '#f97316' };
      }
      return { badge: '🚀 SMASH BASE', weaponId: 'rocket', color: '#f97316' };
    }

    // Base is down, finish Silo/SAM to breach
    if (this._inRange(this.playerId, c, 'jets')) {
      return { badge: '✈ BREACH SILO', weaponId: 'jets', color: '#f59e0b' };
    }
    if (pl.unlocked.rocket && this._inRange(this.playerId, c, 'rocket')) {
      return { badge: '🚀 BREACH SILO', weaponId: 'rocket', color: '#f97316' };
    }
    return { badge: '✦ BREACH SAM', weaponId: 'drones', color: '#38bdf8' };
  }

  getPlayerDamageMult() {
    return 1 + (this.playerLevel - 1) * 0.08;
  }

  getPlayerProgress() {
    const level = this.playerLevel;
    const xpNext = this.playerXpNext;
    const xp = level >= 10 ? xpNext : Math.floor(this.playerXp);
    const pct = level >= 10 ? 100 : THREE.MathUtils.clamp(Math.round((this.playerXp / Math.max(1, xpNext)) * 100), 0, 100);
    return {
      level,
      xp,
      xpNext,
      pct,
      dmgBonusPct: (level - 1) * 8
    };
  }

  addPlayerXp(amount) {
    if (!amount || amount <= 0) return false;
    if (this.playerLevel >= 10) {
      this.playerXp = this.playerXpNext;
      return false;
    }
    this.playerXp += amount;
    let leveled = false;
    while (this.playerLevel < 10 && this.playerXp >= this.playerXpNext) {
      this.playerXp -= this.playerXpNext;
      this.playerLevel++;
      this.playerXpNext = Math.round(this.playerXpNext * 1.45);
      leveled = true;
    }
    if (this.playerLevel >= 10) {
      this.playerXp = this.playerXpNext;
    }
    if (leveled) {
      SFX.capture?.();
      SFX.haptic?.('capture');
      this.cb.onToast?.(`⭐ COMMAND LVL ${this.playerLevel} — +8% Power!`, '#fbbf24');
    }
    this.cb.onStateDirty?.();
    return leveled;
  }

  researchWeapon(wid) {
    const pl = this.nations[this.playerId];
    const w = WEAPON_MAP[wid];
    if (!pl || !w || pl.unlocked[wid] || pl.tech < w.tech) return false;
    pl.tech -= w.tech;
    pl.unlocked[wid] = true;
    if (this._knownUnlocked && this._xpTrackedPlayerId === this.playerId) {
      this._knownUnlocked[wid] = true;
    }
    this.addPlayerXp(40);
    this.cb.onStateDirty?.();
    return true;
  }

  getCountryLevel(country) {
    const c = typeof country === 'string' ? this.countries[country] : country;
    if (!c) return 1;
    const ownedCount = this.getOwned(c.owner).length;
    let lvl = c.tier >= 3 ? 4 : c.tier === 2 ? 2 : 1;
    if (c.fortified >= 2) lvl += 2;
    else if (c.fortified >= 1) lvl += 1;
    if (ownedCount >= 6) lvl += 2;
    else if (ownedCount >= 3) lvl += 1;
    return THREE.MathUtils.clamp(Math.round(lvl), 1, 5);
  }

  getThreatComparison(country) {
    const level = this.getCountryLevel(country);
    const playerOwned = this.getOwned(this.playerId).length;
    const playerPower = 1.6 + (this.playerLevel - 1) * 0.40 + Math.min(2.0, Math.max(0, playerOwned - 1) * 0.25);
    const diff = level - playerPower;
    if (diff <= -0.5) return { level, tag: 'EASY', color: '#10b981' };
    if (diff <= 0.5)  return { level, tag: 'EVEN', color: '#38bdf8' };
    if (diff <= 1.6)  return { level, tag: 'HARD', color: '#f59e0b' };
    return { level, tag: 'EXTREME', color: '#ef4444' };
  }

  getCountryHealthSummary(country) {
    const c = typeof country === 'string' ? this.countries[country] : country;
    if (!c) {
      return {
        defensePct: 0,
        hqPct: 0,
        hqHp: 0,
        hqMaxHp: 0,
        overallPct: 0,
        breached: false,
        structuresAlive: 0,
        phaseLabel: '',
        captureHitsLeft: 0
      };
    }

    const breached = this.isBreached(c);
    const samJammed = this.simTime < c.samJammedUntil;
    const baseRatio = THREE.MathUtils.clamp(c.structures.base.hp / Math.max(1, c.structures.base.maxHp), 0, 1);
    const samRatio  = samJammed ? 0 : THREE.MathUtils.clamp(c.structures.sam.hp / Math.max(1, c.structures.sam.maxHp), 0, 1);
    const indRatio  = THREE.MathUtils.clamp(c.structures.ind.hp / Math.max(1, c.structures.ind.maxHp), 0, 1);

    const baseUp = c.structures.base.hp >= c.structures.base.maxHp * 0.22;
    const samUp  = !samJammed && c.structures.sam.hp >= c.structures.sam.maxHp * 0.25;
    const indUp  = c.structures.ind.hp >= c.structures.ind.maxHp * 0.25;
    const structuresAlive = (samUp ? 1 : 0) + (baseUp ? 1 : 0) + (indUp ? 1 : 0);

    const defensePct = breached
      ? 0
      : Math.round(THREE.MathUtils.clamp((baseRatio * 0.44 + samRatio * 0.28 + indRatio * 0.28) * 100, 0, 100));

    const hqHp = Math.round(c.structures.hq.hp);
    const hqMaxHp = Math.round(c.structures.hq.maxHp);
    const hqPct = Math.round(THREE.MathUtils.clamp((c.structures.hq.hp / Math.max(1, c.structures.hq.maxHp)) * 100, 0, 100));
    const overallPct = Math.round(THREE.MathUtils.clamp(defensePct * 0.65 + hqPct * 0.35, 0, 100));

    const expectedSoldierDmg = Math.max(1, Math.round(96 * this.getPlayerDamageMult()));
    const captureHitsLeft = c.structures.hq.hp <= 0
      ? 0
      : Math.max(1, Math.ceil(c.structures.hq.hp / expectedSoldierDmg));

    let phaseLabel;
    if (breached) {
      phaseLabel = 'BREACHED — STORM HQ!';
    } else if (c.owner === this.playerId) {
      phaseLabel = defensePct < 60 ? 'DEFENSES DAMAGED' : 'DEFENSES INTACT';
    } else {
      phaseLabel = `BREAK DEFENSES (${structuresAlive}/3 UP)`;
    }

    return {
      defensePct,
      hqPct,
      hqHp,
      hqMaxHp,
      overallPct,
      breached,
      structuresAlive,
      phaseLabel,
      captureHitsLeft
    };
  }

  _computeWeaponDamage(T, wid, targetStruct, attackerId, isPreview = false) {
    const isPlayer = attackerId === this.playerId;
    const lvlMult = isPlayer ? this.getPlayerDamageMult() : 1;
    const breached = this.isBreached(T);
    const samJammed = this.simTime < T.samJammedUntil;

    if (wid === 'cyber') {
      return { dmg: Math.round(20 * lvlMult), isJammedCrit: false, flakHit: false };
    }
    if (wid === 'covert') {
      return { dmg: Math.round(38 * lvlMult), isJammedCrit: false, flakHit: false };
    }
    if (wid === 'soldiers') {
      if (!breached) {
        return { dmg: Math.round(18 * lvlMult), isJammedCrit: false, flakHit: false };
      }
      const base = isPreview ? 96 : (92 + Math.random() * 12);
      return { dmg: Math.round(base * lvlMult), isJammedCrit: false, flakHit: false };
    }

    let dmg = 45;
    if (wid === 'drones')     dmg = targetStruct === 'sam' ? 72 : 25;
    if (wid === 'jets')       dmg = (targetStruct === 'base' || targetStruct === 'ind') ? 74 : 34;
    if (wid === 'rocket')     dmg = (targetStruct === 'ind'  || targetStruct === 'base') ? 92 : 58;
    if (wid === 'hypersonic') dmg = 120;

    if (isPlayer) {
      dmg = Math.round(dmg * lvlMult);
    }

    // Jammed-SAM Critical Combo: +35% bonus damage with Jets, Rocket, or Hypersonic!
    const isJammedCrit = samJammed && (wid === 'jets' || wid === 'rocket' || wid === 'hypersonic');
    if (isJammedCrit) {
      dmg = Math.round(dmg * 1.35);
    }

    let flakHit = false;
    if (wid === 'jets') {
      const sp = this.samChance(T);
      if (sp > 0) {
        const flakProb = sp * 0.85;
        if (isPreview) {
          dmg = Math.round(dmg * (1 - flakProb * 0.72));
        } else if (Math.random() < flakProb) {
          dmg = Math.round(dmg * 0.28);
          flakHit = true;
        }
      }
    }

    if (targetStruct === 'hq' && !breached) {
      dmg = Math.round(dmg * 0.25);
    }

    // Underdog Home Defense Morale: small nations resist superpower/empire steamrolling on home soil
    if (!isJammedCrit && T.id === T.owner) {
      const defOwned = this.getOwned(T.owner).length;
      const atkOwned = this.getOwned(attackerId).length;
      const D = this.nations[T.owner];
      const A = this.nations[attackerId];
      if (defOwned <= 2 && D && A) {
        if (atkOwned > defOwned + 1 || A.tier > D.tier) {
          dmg = Math.max(8, Math.round(dmg * 0.84));
        } else if (defOwned === 1) {
          dmg = Math.max(8, Math.round(dmg * 0.94));
        }
      }
    }

    return { dmg, isJammedCrit, flakHit };
  }

  getWeaponPreview(country, weaponId, forcedStruct = null) {
    const c = typeof country === 'string' ? this.countries[country] : country;
    if (!c || !WEAPON_MAP[weaponId]) return null;

    if (weaponId === 'cyber') {
      const st = c.structures.sam;
      const { dmg: expectedDmg } = this._computeWeaponDamage(c, 'cyber', 'sam', this.playerId, true);
      const currentHp = Math.round(st.hp);
      const hpNeeded = Math.max(0, st.hp - 5);
      const hitsToDestroy = hpNeeded <= 0 ? 0 : Math.max(1, Math.ceil(hpNeeded / Math.max(1, expectedDmg)));
      return {
        targetStruct: 'sam',
        expectedDmg,
        currentHp,
        hitsToDestroy,
        canDestroyInOneHit: hpNeeded > 0 && hitsToDestroy <= 1,
        shortLabel: 'EMP 24s'
      };
    }

    if (weaponId === 'covert') {
      const st = c.structures.base;
      const { dmg: expectedDmg } = this._computeWeaponDamage(c, 'covert', 'base', this.playerId, true);
      const currentHp = Math.round(st.hp);
      const hpNeeded = Math.max(0, st.hp - 5);
      const hitsToDestroy = hpNeeded <= 0 ? 0 : Math.max(1, Math.ceil(hpNeeded / Math.max(1, expectedDmg)));
      return {
        targetStruct: 'base',
        expectedDmg,
        currentHp,
        hitsToDestroy,
        canDestroyInOneHit: hpNeeded > 0 && hitsToDestroy <= 1,
        shortLabel: 'SPLIT 50s'
      };
    }

    if (weaponId === 'soldiers') {
      const st = c.structures.hq;
      const currentHp = Math.round(st.hp);
      if (!this.isBreached(c)) {
        return {
          targetStruct: 'hq',
          expectedDmg: 0,
          currentHp,
          hitsToDestroy: 0,
          canDestroyInOneHit: false,
          shortLabel: 'BREACH 1ST'
        };
      }
      const { dmg: expectedDmg } = this._computeWeaponDamage(c, 'soldiers', 'hq', this.playerId, true);
      const hitsToDestroy = currentHp <= 0 ? 0 : Math.max(1, Math.ceil(st.hp / Math.max(1, expectedDmg)));
      const canDestroyInOneHit = currentHp > 0 && hitsToDestroy <= 1;
      return {
        targetStruct: 'hq',
        expectedDmg,
        currentHp,
        hitsToDestroy,
        canDestroyInOneHit,
        shortLabel: canDestroyInOneHit ? 'CAPTURE!' : `-${expectedDmg} HQ (${hitsToDestroy}x)`
      };
    }

    const targetStruct = forcedStruct || this.pickSmartStruct(c, weaponId, c.id === this.selectedId);
    const st = c.structures[targetStruct];
    if (!st) return null;

    const { dmg: expectedDmg } = this._computeWeaponDamage(c, weaponId, targetStruct, this.playerId, true);
    const currentHp = Math.round(st.hp);
    const hpNeeded = targetStruct === 'hq' ? st.hp : Math.max(0, st.hp - 5);
    const hitsToDestroy = hpNeeded <= 0 ? 0 : Math.max(1, Math.ceil(hpNeeded / Math.max(1, expectedDmg)));
    const canDestroyInOneHit = hpNeeded > 0 && hitsToDestroy <= 1;

    let shortLabel;
    if (hpNeeded <= 0) {
      shortLabel = (weaponId === 'drones' && targetStruct === 'sam') ? 'EMP 9s' : 'DOWN';
    } else if (canDestroyInOneHit) {
      shortLabel = 'KILL!';
    } else {
      shortLabel = `-${expectedDmg} (${hitsToDestroy}x)`;
    }

    return {
      targetStruct,
      expectedDmg,
      currentHp,
      hitsToDestroy,
      canDestroyInOneHit,
      shortLabel
    };
  }

  getStructureHitsLeft(country, structKey) {
    const c = typeof country === 'string' ? this.countries[country] : country;
    const st = c?.structures?.[structKey];
    if (!c || !st) {
      return { hp: 0, maxHp: 0, pct: 0, bestWeapon: null, hitsLeft: 0 };
    }

    const hp = Math.round(st.hp);
    const maxHp = Math.round(st.maxHp);
    const pct = Math.round(THREE.MathUtils.clamp((st.hp / Math.max(1, st.maxHp)) * 100, 0, 100));

    if ((structKey !== 'hq' && st.hp <= 5) || st.hp <= 0) {
      return { hp, maxHp, pct, bestWeapon: null, hitsLeft: 0 };
    }

    if (structKey === 'hq' && this.isBreached(c)) {
      const preview = this.getWeaponPreview(c, 'soldiers', 'hq');
      return {
        hp,
        maxHp,
        pct,
        bestWeapon: 'soldiers',
        hitsLeft: preview ? preview.hitsToDestroy : 1
      };
    }

    const pl = this.nations[this.playerId];
    const candidates = ['hypersonic', 'rocket', 'jets', 'drones'];
    let bestInRange = null;
    let bestInRangeDmg = -1;
    let bestInRangeHits = 0;
    let bestAny = null;
    let bestAnyDmg = -1;
    let bestAnyHits = 0;

    for (let i = 0; i < candidates.length; i++) {
      const wid = candidates[i];
      if (pl && !pl.unlocked[wid]) continue;
      const preview = this.getWeaponPreview(c, wid, structKey);
      if (!preview || preview.expectedDmg <= 0) continue;

      if (preview.expectedDmg > bestAnyDmg) {
        bestAnyDmg = preview.expectedDmg;
        bestAny = wid;
        bestAnyHits = preview.hitsToDestroy;
      }
      if (this._inRange(this.playerId, c, wid) && preview.expectedDmg > bestInRangeDmg) {
        bestInRangeDmg = preview.expectedDmg;
        bestInRange = wid;
        bestInRangeHits = preview.hitsToDestroy;
      }
    }

    if (bestInRange) {
      return { hp, maxHp, pct, bestWeapon: bestInRange, hitsLeft: bestInRangeHits };
    }
    return { hp, maxHp, pct, bestWeapon: bestAny, hitsLeft: bestAnyHits };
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
          SFX.alarm?.();
          SFX.haptic?.('warning');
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

    const isPlayer = aId === this.playerId;
    const targetStruct = forcedStruct || this.pickSmartStruct(T, wid, isPlayer && targetCid === this.selectedId);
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
      isPlayer,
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

    if (isPlayer) {
      this.stats.strikesLaunched++;
      this.addPlayerXp(12);
      if (wid === 'hypersonic') {
        if (typeof SFX.hypersonic === 'function') SFX.hypersonic(); else SFX.rocket?.();
      } else if (w.cam === 'rocket') {
        SFX.rocket?.();
      } else if (w.cam === 'jet') {
        SFX.jet?.();
      } else if (w.cam === 'soldiers') {
        SFX.soldiers?.();
      } else if (wid === 'drones') {
        if (typeof SFX.drone === 'function') SFX.drone(); else SFX.cyber?.();
      } else if (wid === 'covert') {
        if (typeof SFX.covert === 'function') SFX.covert(); else SFX.cyber?.();
      } else {
        SFX.cyber?.();
      }
      SFX.haptic?.(w.cam === 'rocket' ? 'heavy' : 'light');

      if (this.actionCamsOn) {
        this.cb.onActionCamStart(proj);
      }
    } else if (T.owner === this.playerId) {
      SFX.alarm?.();
      SFX.haptic?.('warning');
      this.activeThreat = proj;
      this.cb.onThreat(proj, `${w.icon} ${A.name} → ${T.name}`);
    }

    this.cb.onStateDirty();
    return true;
  }

  _applyStructDamage(T, key, amount, attackerId) {
    const st = T.structures[key];
    const wasAlive = st.hp > 5;
    st.hp = Math.max(0, st.hp - amount);
    if (wasAlive && st.hp <= 5 && attackerId === this.playerId && T.owner !== this.playerId) {
      this.stats.structuresDestroyed++;
      this.addPlayerXp(35);
    }
  }

  _checkBreachTransition(T, wasBreached, attackerId) {
    if (wasBreached || !this.isBreached(T)) return;
    const callPos = T.structures.hq.pos.clone().multiplyScalar(1.055);
    this.cb.onFloat(callPos, '★ CAPITAL BREACHED!', '#fbbf24');
    this.textureDirty = true;

    if (attackerId === this.playerId) {
      SFX.breach?.();
      SFX.haptic?.('breach');
      this.cb.onToast(`★ ${T.name} BREACHED — Send Soldiers!`, '#fbbf24', T.id);
    } else if (T.owner === this.playerId) {
      SFX.alarm?.();
      SFX.haptic?.('warning');
      this.cb.onToast(`⚠ ${T.name} BREACHED — Repair now!`, '#ef4444', T.id);
    } else if (this.globe.cam.followProj && this.globe.cam.followProj.targetId === T.id) {
      SFX.breach?.();
    }
  }

  _resolveImpact(p) {
    const T = this.countries[p.targetId];
    const A = this.nations[p.aId];
    if (!T || !A) return;
    const playerRel = p.aId === this.playerId || T.owner === this.playerId;
    const isFollowed = this.globe.cam.followProj === p;

    if (p.intercepted) {
      if (T.owner === this.playerId) {
        this.stats.missilesIntercepted++;
        this.addPlayerXp(25);
      }
      this.globe.spawnExplosion(p.pos, 0x38bdf8, 'small');
      this.cb.onFloat(p.pos.clone(), '🛡 INTERCEPTED', '#38bdf8');
      if (playerRel || isFollowed) {
        SFX.intercept?.();
        SFX.haptic?.('light');
      }
      this.cb.onStateDirty();
      return;
    }

    const pos = p.endVec.clone().multiplyScalar(1.012);
    const wasBreached = this.isBreached(T);

    if (p.wid === 'cyber') {
      const { dmg } = this._computeWeaponDamage(T, 'cyber', 'sam', p.aId, false);
      T.samJammedUntil = Math.max(T.samJammedUntil, this.simTime + 24);
      this._applyStructDamage(T, 'sam', dmg, p.aId);
      this.globe.spawnExplosion(pos, 0x38bdf8, 'emp');
      this.cb.onFloat(pos, '⚡ SAM JAMMED 24s', '#38bdf8');
      if (playerRel || isFollowed) {
        SFX.cyber?.();
        SFX.haptic?.('emp');
      }
      this._checkBreachTransition(T, wasBreached, p.aId);
      this.cb.onStateDirty();
      return;
    }
    if (p.wid === 'covert') {
      const { dmg } = this._computeWeaponDamage(T, 'covert', 'base', p.aId, false);
      T.pactFracturedUntil = Math.max(T.pactFracturedUntil, this.simTime + 50);
      this._applyStructDamage(T, 'base', dmg, p.aId);
      this.globe.spawnExplosion(pos, 0xfbbf24, 'small');
      this.cb.onFloat(pos, '🕵 ALLIES SPLIT', '#fbbf24');
      if (playerRel || isFollowed) {
        if (typeof SFX.covert === 'function') SFX.covert(); else SFX.cyber?.();
        SFX.haptic?.('light');
      }
      this._checkBreachTransition(T, wasBreached, p.aId);
      this.cb.onStateDirty();
      return;
    }
    if (p.wid === 'soldiers') {
      if (!wasBreached) {
        const { dmg } = this._computeWeaponDamage(T, 'soldiers', 'base', p.aId, false);
        this._applyStructDamage(T, 'base', dmg, p.aId);
        this.globe.spawnExplosion(pos, 0xef4444, 'small');
        this.cb.onFloat(pos, '✖ DESTROY BASE FIRST', '#ef4444');
        if (playerRel || isFollowed) {
          SFX.explode?.(false);
          SFX.haptic?.('light');
        }
        this._checkBreachTransition(T, wasBreached, p.aId);
        this.cb.onStateDirty();
        return;
      }
      const { dmg } = this._computeWeaponDamage(T, 'soldiers', 'hq', p.aId, false);
      this._applyStructDamage(T, 'hq', dmg, p.aId);
      this.globe.spawnExplosion(pos, 0xf59e0b, 'medium');
      if (T.structures.hq.hp <= 5) {
        this._occupy(T, p.aId);
      } else {
        this.cb.onFloat(pos, `⭐ HQ -${dmg}`, '#fbbf24');
        if (playerRel || isFollowed) {
          SFX.explode?.(false);
          SFX.haptic?.('medium');
        }
        this.cb.onStateDirty();
      }
      return;
    }

    const { dmg, isJammedCrit, flakHit } = this._computeWeaponDamage(T, p.wid, p.targetStruct, p.aId, false);
    if (flakHit) {
      this.cb.onFloat(p.endVec.clone().multiplyScalar(1.045), '📡 SAM FLAK!', '#38bdf8');
    }

    this._applyStructDamage(T, p.targetStruct, dmg, p.aId);

    // Drones targeting SAM apply a 9s tactical ECM disruption so early players can combo into Jets!
    let droneJammed = false;
    if (p.wid === 'drones' && p.targetStruct === 'sam') {
      T.samJammedUntil = Math.max(T.samJammedUntil, this.simTime + 9);
      droneJammed = true;
    }

    const big = p.wid === 'rocket' || p.wid === 'hypersonic';
    const expStyle = droneJammed ? 'emp' :
                     (big || isJammedCrit) ? 'big' :
                     p.wid === 'jets' ? 'medium' : 'small';
    const colHex = droneJammed ? 0x38bdf8 :
                   p.wid === 'hypersonic' ? 0xf43f5e :
                   p.wid === 'rocket' ? 0xf97316 :
                   isJammedCrit ? 0xfde047 : 0xfbbf24;
    const colCss = droneJammed ? '#38bdf8' :
                   p.wid === 'hypersonic' ? '#f43f5e' :
                   p.wid === 'rocket' ? '#f97316' :
                   isJammedCrit ? '#fde047' : '#fbbf24';

    this.globe.spawnExplosion(pos, colHex, expStyle);
    this.cb.onFloat(pos, droneJammed ? `SAM -${dmg} ⚡` : `${p.targetStruct.toUpperCase()} -${dmg}`, colCss);

    if (isJammedCrit) {
      this.cb.onFloat(p.endVec.clone().multiplyScalar(1.055), '⚡ JAMMED CRIT!', '#fde047');
    }

    if (playerRel || isFollowed) {
      if (isJammedCrit) {
        SFX.crit?.();
        SFX.haptic?.('crit');
      }
      SFX.explode?.(big || isJammedCrit);
      if (!isJammedCrit) SFX.haptic?.(big ? 'heavy' : 'medium');
      this.globe.cam.shake = (big || isJammedCrit) ? 0.028 : 0.013;
    }

    this._checkBreachTransition(T, wasBreached, p.aId);
    this.cb.onStateDirty();
  }

  _occupy(T, newId) {
    const oldId = T.owner;
    const N = this.nations[newId], O = this.nations[oldId];
    T.owner = newId;
    this._moveOwnership(T, oldId, newId);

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

    this.globe.spawnExplosion(T.centerVec.clone().multiplyScalar(1.015), 0x10b981, 'capture');
    this.cb.onFloat(T.centerVec.clone().multiplyScalar(1.045), `🏴 ${N.name.toUpperCase()}!`, '#10b981');

    if (newId === this.playerId) {
      this.stats.captured++;
      SFX.capture?.();
      SFX.haptic?.('capture');
      this.cb.onToast(`🏴 Occupied ${T.name}!`, '#10b981', T.id);
      this.addPlayerXp(85);
    } else if (oldId === this.playerId) {
      SFX.alarm?.();
      SFX.haptic?.('warning');
      this.cb.onToast(`✖ Lost ${T.name} to ${N.name}!`, '#ef4444', T.id);
    }

    if (O && this.getOwned(oldId).length === 0) {
      O.alive = false;
      if (newId === this.playerId) {
        this.stats.warsWon++;
      }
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
    const allCountries = this.countryList;
    const allNations = this.nationList;

    // Count active non-player-involved AI projectiles once per tick (mobile perf cap <= 14)
    let aiProjCount = 0;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.isPlayer && this.countries[p.targetId]?.owner !== this.playerId) {
        aiProjCount++;
      }
    }

    for (let ni = 0; ni < allNations.length; ni++) {
      const n = allNations[ni];
      if (!n.alive) continue;
      const owned = this.getOwned(n.id);
      const ownedCount = owned.length;
      if (ownedCount === 0) { n.alive = false; continue; }

      let fr = 3.6, tr = 2.8, te = 1.4;
      for (let oi = 0; oi < ownedCount; oi++) {
        const c = owned[oi];
        const ir = c.structures.ind.hp / c.structures.ind.maxHp;
        const br = c.structures.base.hp / c.structures.base.maxHp;
        fr += (4.4 + c.tier * 2.2) * (0.2 + 0.8 * ir);
        tr += (3.2 + c.tier * 1.4) * (0.2 + 0.8 * br);
        te += (1.2 + c.tier * 0.65) * (0.25 + 0.75 * ir);
      }

      // Overextension upkeep for large empires (>5 territories)
      if (ownedCount > 5) {
        const upkeepMult = Math.max(0.55, 1 - (ownedCount - 5) * 0.032);
        fr *= upkeepMult;
      } else if (ownedCount <= 2 && n.enemies.size > 0) {
        // Underdog wartime home mobilization morale boost
        const moraleMult = ownedCount === 1 ? 1.18 : 1.10;
        fr *= moraleMult;
        tr *= moraleMult;
      }

      // Player Command Level grants +6% funds/tech income per level
      if (n.id === this.playerId && this.playerLevel > 1) {
        const lvlInc = 1 + (this.playerLevel - 1) * 0.06;
        fr *= lvlInc;
        te *= lvlInc;
      }

      n.funds  = Math.min(2500, n.funds  + fr * dt);
      n.troops = Math.min(1200, n.troops + tr * dt);
      n.tech   = Math.min(1200, n.tech   + te * dt);
      n.infamy = Math.max(0, n.infamy - dt * 0.22);

      if (n.id === this.playerId) {
        if (this._xpTrackedPlayerId !== this.playerId) {
          this._xpTrackedPlayerId = this.playerId;
          this._knownUnlocked = { ...n.unlocked };
        } else {
          for (let wi = 0; wi < WEAPONS.length; wi++) {
            const wid = WEAPONS[wi].id;
            if (n.unlocked[wid] && !this._knownUnlocked[wid]) {
              this._knownUnlocked[wid] = true;
              this.addPlayerXp(40);
            }
          }
        }
        continue;
      }
      n.aiCd -= dt;
      if (n.aiCd > 0) continue;
      n.aiCd = (n.tier >= 2 ? 4.2 : 10.0) + Math.random() * 6.0;

      // Symmetric tech research
      for (const wid of ['cyber', 'rocket', 'covert', 'hypersonic']) {
        const w = WEAPON_MAP[wid];
        if (!n.unlocked[wid] && n.tech >= w.tech) { n.tech -= w.tech; n.unlocked[wid] = true; break; }
      }

      // Repair damaged home territory
      const home = owned[0];
      if (this.simTime > home.samJammedUntil && n.funds >= 95 &&
          (home.structures.sam.hp < home.structures.sam.maxHp * 0.45 || home.structures.base.hp < home.structures.base.maxHp * 0.45)) {
        n.funds -= 80;
        for (let si = 0; si < STRUCTS.length; si++) {
          const sk = STRUCTS[si].key;
          home.structures[sk].hp = Math.min(home.structures[sk].maxHp, home.structures[sk].hp + home.structures[sk].maxHp * 0.38);
        }
        continue;
      }

      // Fortify homeland when flush with funds
      if (n.funds >= 380 && home.fortified < 2 && Math.random() < 0.14) {
        n.funds -= 120;
        home.fortified++;
        for (let si = 0; si < STRUCTS.length; si++) {
          const sk = STRUCTS[si].key;
          home.structures[sk].maxHp += 25;
          home.structures[sk].hp += 25;
        }
        continue;
      }

      // Cap ambient AI-vs-AI projectiles cleanly at <= 14 while always allowing strikes against player
      const fightingPlayer = n.enemies.has(this.playerId);
      if (aiProjCount >= 14 && !fightingPlayer) continue;

      // Zero-allocation single-pass target selection
      let target = null;
      let bestScore = Infinity;

      if (n.enemies.size > 0) {
        for (let ci = 0; ci < allCountries.length; ci++) {
          const c = allCountries[ci];
          if (!n.enemies.has(c.owner)) continue;
          const score = greatCircleDeg(home.centerVec, c.centerVec) - (this.isBreached(c) ? 35 : 0) - (this.simTime < c.samJammedUntil ? 18 : 0);
          if (score < bestScore) {
            bestScore = score;
            target = c;
          }
        }
      } else if (n.funds >= 210 && (n.tier >= 2 ? Math.random() < 0.24 : Math.random() < 0.07)) {
        for (let ci = 0; ci < allCountries.length; ci++) {
          const c = allCountries[ci];
          if (c.owner === n.id || n.allies.has(c.owner)) continue;
          const deg = greatCircleDeg(home.centerVec, c.centerVec);
          if (deg >= 28) continue;
          const score = this.nations[c.owner].allies.size * 16 + deg;
          if (score < bestScore) {
            bestScore = score;
            target = c;
          }
        }
      }
      if (!target) continue;
      if (target.owner !== this.playerId && aiProjCount >= 14) continue;

      const samUp = this.samChance(target) > 0.25;
      const samJammed = this.simTime < target.samJammedUntil;
      const br = this.isBreached(target);
      const targetOwner = this.nations[target.owner];
      let wid = null, st = null;

      // Smart symmetric tactical choices using true frontier origin distance
      if (br && n.troops >= 38 && n.funds >= 60 && this._inRange(n.id, target, 'soldiers')) {
        wid = 'soldiers'; st = 'hq';
      } else if (!n.enemies.has(target.owner) && n.unlocked.covert && n.funds >= 120 &&
                 targetOwner && targetOwner.allies.size >= 2 && this.simTime >= target.pactFracturedUntil && Math.random() < 0.55) {
        wid = 'covert'; st = 'base';
      } else if (samJammed) {
        // Exploit +35% Jammed-SAM Critical Combo!
        st = target.structures.base.hp > target.structures.base.maxHp * 0.22 ? 'base' : 'ind';
        if (n.unlocked.hypersonic && n.funds >= 210 && this._inRange(n.id, target, 'hypersonic') && Math.random() < 0.45) wid = 'hypersonic';
        else if (n.unlocked.rocket && n.funds >= 130 && this._inRange(n.id, target, 'rocket') && Math.random() < 0.55) wid = 'rocket';
        else if (n.funds >= 100 && this._inRange(n.id, target, 'jets')) wid = 'jets';
      } else if (samUp) {
        if (n.unlocked.cyber && n.funds >= 90 && Math.random() < 0.6) { wid = 'cyber'; st = 'sam'; }
        else if (n.unlocked.hypersonic && n.funds >= 210 && this._inRange(n.id, target, 'hypersonic') && Math.random() < 0.4) { wid = 'hypersonic'; st = 'sam'; }
        else if (n.funds >= 70 && this._inRange(n.id, target, 'drones')) { wid = 'drones'; st = 'sam'; }
        else if (n.unlocked.rocket && n.funds >= 135 && this._inRange(n.id, target, 'rocket')) { wid = 'rocket'; st = 'ind'; }
      } else {
        st = target.structures.base.hp > target.structures.base.maxHp * 0.22 ? 'base' : 'ind';
        const dOrig = this.bestOrigin(n.id, target, 'jets');
        const d = dOrig ? dOrig.deg : 999;
        if (n.unlocked.hypersonic && n.funds >= 210 && this._inRange(n.id, target, 'hypersonic') && Math.random() < 0.35) wid = 'hypersonic';
        else if (n.unlocked.rocket && n.funds >= 130 && this._inRange(n.id, target, 'rocket') && (d > 42 || Math.random() < 0.5)) wid = 'rocket';
        else if (n.funds >= 100 && d <= 84) wid = 'jets';
        else if (n.funds >= 70 && this._inRange(n.id, target, 'drones')) wid = 'drones';
      }

      if (wid && this.launchAttack(n.id, target.id, wid, st)) {
        if (target.owner !== this.playerId) aiProjCount++;
      }
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      _prevPos.copy(p.pos);
      p.t += dt / p.dur;
      const u = THREE.MathUtils.clamp(p.t, 0, 1);
      slerpVec3Into(p.startVec, p.endVec, u, _dirVec);
      const alt = p.wid === 'rocket' ? 0.012 + Math.sin(u * Math.PI) * p.maxAlt :
                  p.wid === 'hypersonic' ? 0.012 + Math.pow(Math.sin(u * Math.PI), 0.7) * (p.maxAlt * 0.7) :
                  p.wid === 'jets' ? 0.016 + Math.sin(u * Math.PI) * 0.055 :
                  p.wid === 'soldiers' ? 0.012 : 0.018 + Math.sin(u * Math.PI) * 0.095;

      p.pos.copy(_dirVec).multiplyScalar(1.0 + alt);
      _deltaVec.copy(p.pos).sub(_prevPos);
      if (_deltaVec.lengthSq() > 1e-10) p.velDir.copy(_deltaVec).normalize();

      // Recycle trail Vector3 nodes to eliminate steady-state per-frame allocations
      const maxTrail = (p.wid === 'rocket' || p.wid === 'hypersonic') ? 32 : 16;
      if (p.trail.length >= maxTrail) {
        const recycled = p.trail.shift();
        recycled.copy(p.pos);
        p.trail.push(recycled);
      } else {
        p.trail.push(p.pos.clone());
      }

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
