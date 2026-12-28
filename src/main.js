import './style.css';
import * as THREE from 'three';
import { buildWorldData, BLOC_LABELS } from './worldData.js';
import { Globe3D } from './globe3d.js';
import { GameEngine, WEAPONS, STRUCTS } from './gameEngine.js';
import { SFX } from './audio.js';

// ============================================================================
// BOOTSTRAP THREE.JS 3D GLOBE + GAME ENGINE
// ============================================================================
const canvas = document.getElementById('globeCanvas');
const overlayLayer = document.getElementById('overlayLayer');
const hoverTip = document.getElementById('hoverTip');

const worldData = buildWorldData();
const globe = new Globe3D(canvas, worldData);

const activeFloaters = [];
let toastTimer = 0;
let toastCountryId = null;
let uiDirty = true;

const game = new GameEngine(worldData, globe, {
  onToast(msg, color, cid) {
    document.getElementById('toastDot').style.background = color;
    document.getElementById('toastText').textContent = msg;
    document.getElementById('toastBar').classList.remove('hidden');
    toastTimer = 3.4;
    toastCountryId = cid;
  },
  onThreat(proj, text) {
    const bar = document.getElementById('threatBanner');
    if (!proj) {
      bar.classList.add('hidden');
    } else {
      document.getElementById('threatText').textContent = text;
      bar.classList.remove('hidden');
    }
  },
  onEnd(victory, desc) {
    document.getElementById('endIcon').textContent = victory ? '🏆' : '💥';
    document.getElementById('endTitle').textContent = victory ? 'WORLD DOMINANCE' : 'DEFEAT';
    document.getElementById('endDesc').textContent = desc;
    document.getElementById('endModal').classList.remove('hidden');
  },
  onFloat(vec3, text, color) {
    const el = document.createElement('div');
    el.className = 'hit-float';
    el.textContent = text;
    el.style.color = color;
    overlayLayer.appendChild(el);
    activeFloaters.push({ pos: vec3.clone(), el, age: 0, dur: 1.85 });
  },
  onActionCamStart(proj) {
    enterActionCamUI(proj);
  },
  onActionCamEnd() {
    leaveActionCamUI();
  },
  onStateDirty() {
    uiDirty = true;
  }
});

// Initial Earth texture paint
worldData.repaintEarthTexture(game);
game.textureDirty = false;

// ============================================================================
// ACTION CAM UI TRANSITIONS
// ============================================================================
function enterActionCamUI(proj) {
  const titles = {
    rocket: proj.wid === 'hypersonic' ? 'HYPERSONIC CAM' : 'ROCKET CAM',
    jet: 'WINGMAN CAM',
    soldiers: 'ASSAULT CAM',
    orbital: proj.wid === 'cyber' ? 'CYBER CAM' : 'DRONE CAM'
  };
  document.getElementById('camTitle').textContent = titles[proj.camType] || 'ACTION CAM';
  document.getElementById('letterboxWrap').classList.add('active');
  document.getElementById('camBanner').classList.remove('hidden');
  document.getElementById('topHud').classList.add('faded');
  document.getElementById('commandDock').classList.add('faded');
  hoverTip.classList.add('hidden');

  globe.engageActionCam(proj, (telemetry) => {
    if (telemetry === null) {
      leaveActionCamUI();
    } else {
      document.getElementById('camTelemetry').textContent = telemetry;
    }
  });
}

function leaveActionCamUI() {
  globe.exitActionCam();
  document.getElementById('letterboxWrap').classList.remove('active');
  document.getElementById('camBanner').classList.add('hidden');
  document.getElementById('topHud').classList.remove('faded');
  document.getElementById('commandDock').classList.remove('faded');
}

// ============================================================================
// NATIVE MULTI-TOUCH (1-FINGER ORBIT + 2-FINGER PINCH ZOOM) & MOUSE CONTROLS
// ============================================================================
const pointers = new Map();
let isDragging = false;
let dragMoved = false;
let prevPinchDist = 0;
let lastPtX = 0, lastPtY = 0, lastMoveTime = 0;

canvas.addEventListener('pointerdown', (e) => {
  SFX.unlock();
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pointers.size === 1) {
    isDragging = true;
    dragMoved = false;
    lastPtX = e.clientX;
    lastPtY = e.clientY;
    lastMoveTime = performance.now();
    globe.cam.velLon = 0;
    globe.cam.velLat = 0;
    globe.cam.targetLon = null;
    globe.cam.targetLat = null;
  } else if (pointers.size === 2) {
    dragMoved = true;
    const pts = Array.from(pointers.values());
    prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (globe.cam.mode !== 'orbit') leaveActionCamUI();
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  // 2-Finger Native Pinch-to-Zoom!
  if (pointers.size === 2) {
    const pts = Array.from(pointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (prevPinchDist > 0) {
      const delta = prevPinchDist - dist;
      globe.cam.targetDist = THREE.MathUtils.clamp(globe.cam.targetDist + delta * 0.0042, 1.32, 3.2);
    }
    prevPinchDist = dist;
    hoverTip.classList.add('hidden');
    return;
  }

  // 1-Finger / Mouse Drag Orbit
  if (isDragging && pointers.size === 1) {
    const now = performance.now();
    const dt = Math.max(0.005, (now - lastMoveTime) / 1000);
    lastMoveTime = now;
    const dx = e.clientX - lastPtX;
    const dy = e.clientY - lastPtY;
    if (Math.hypot(dx, dy) > 4) {
      dragMoved = true;
      if (globe.cam.mode !== 'orbit') leaveActionCamUI();
    }
    lastPtX = e.clientX;
    lastPtY = e.clientY;

    const sens = (globe.cam.dist - 0.82) * 0.165;
    const dLo = -dx * sens;
    const dLa = dy * sens;
    globe.cam.lon += dLo;
    globe.cam.lat = THREE.MathUtils.clamp(globe.cam.lat + dLa, -76, 76);
    globe.cam.velLon = THREE.MathUtils.clamp(dLo / dt, -140, 140);
    globe.cam.velLat = THREE.MathUtils.clamp(dLa / dt, -90, 90);
    hoverTip.classList.add('hidden');
    return;
  }

  // Desktop Hover Preview
  if (e.pointerType === 'mouse' && globe.cam.mode === 'orbit') {
    const hid = globe.pickCountryAtClient(e.clientX, e.clientY);
    if (hid !== game.hoveredId) {
      game.hoveredId = hid;
      game.textureDirty = true;
    }
    if (hid && game.countries[hid]) {
      const co = game.countries[hid];
      const ow = game.nations[co.owner];
      const tag = game.started && co.owner !== co.id ? ` (${ow.name})` : '';
      hoverTip.textContent = `${co.name}${tag}`;
      hoverTip.style.left = `${e.clientX + 14}px`;
      hoverTip.style.top = `${e.clientY - 14}px`;
      hoverTip.classList.remove('hidden');
      canvas.style.cursor = 'pointer';
    } else {
      hoverTip.classList.add('hidden');
      canvas.style.cursor = 'grab';
    }
  }
});

function handlePointerEnd(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) prevPinchDist = 0;

  if (pointers.size === 0 && isDragging) {
    isDragging = false;
    if (!dragMoved) {
      if (globe.cam.mode !== 'orbit') {
        leaveActionCamUI();
        return;
      }
      const picked = globe.pickCountryAtClient(e.clientX, e.clientY);
      if (picked && game.countries[picked]) {
        SFX.tap();
        if (!game.started) {
          selectStartNation(picked, false);
        } else {
          selectCountry(picked);
        }
      } else if (game.started) {
        game.selectedId = null;
        game.textureDirty = true;
        document.getElementById('commandDock').classList.add('hidden');
      }
    }
  } else if (pointers.size === 1) {
    // Smoothly resume single-finger drag after pinch ends
    const [rem] = pointers.values();
    lastPtX = rem.x;
    lastPtY = rem.y;
  }
}

canvas.addEventListener('pointerup', handlePointerEnd);
canvas.addEventListener('pointercancel', handlePointerEnd);

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (globe.cam.mode !== 'orbit') leaveActionCamUI();
  globe.cam.targetDist = THREE.MathUtils.clamp(globe.cam.targetDist + e.deltaY * 0.0012, 1.32, 3.2);
}, { passive: false });

window.addEventListener('resize', () => globe.resize());
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (globe.cam.mode !== 'orbit') leaveActionCamUI();
    else document.getElementById('diploModal').classList.add('hidden');
  }
});

// ============================================================================
// UI RENDERING (Start Screen, Top HUD, Bottom Dock, 3D Labels)
// ============================================================================
const QUICK_PICKS = ['504', '840', '250', '792', '076', '392', '156', '643', '818', '356'];

function renderQuickPicks() {
  const row = document.getElementById('quickPickRow');
  row.innerHTML = '';
  for (const id of QUICK_PICKS) {
    const n = game.nations[id];
    if (!n) continue;
    const b = document.createElement('button');
    b.className = `pick-chip ${game.playerId === id ? 'active' : ''}`;
    b.textContent = n.name;
    b.onclick = () => { SFX.tap(); selectStartNation(id, true); };
    row.appendChild(b);
  }
}

function selectStartNation(id, doPan) {
  game.playerId = id;
  game.textureDirty = true;
  const n = game.nations[id];
  const c = game.countries[id];
  document.getElementById('startNationName').textContent = n.name;
  document.getElementById('startNationMeta').textContent = `• ${BLOC_LABELS[n.bloc]}${n.allies.size ? ` (${n.allies.size})` : ''}`;
  if (doPan && c) globe.panTo(c.cLat, c.cLon, 2.08);
  renderQuickPicks();
}

function startCampaign() {
  SFX.capture();
  game.started = true;
  game.textureDirty = true;
  document.getElementById('startTop').classList.add('hidden');
  document.getElementById('startBottom').classList.add('hidden');
  document.getElementById('topHud').classList.remove('hidden');
  const pn = game.nations[game.playerId];
  const pc = game.countries[game.playerId];
  document.getElementById('hudName').textContent = pn.name;
  if (pc) globe.panTo(pc.cLat, pc.cLon, 1.98);
  updateHud();
}

function selectCountry(id) {
  game.selectedId = id;
  game.manualStruct = null;
  game.textureDirty = true;
  document.getElementById('commandDock').classList.remove('hidden');
  renderDock();
}

function updateHud() {
  if (!game.started) return;
  const p = game.nations[game.playerId];
  if (!p) return;
  document.getElementById('hudCount').textContent = game.getOwned(game.playerId).length;
  document.getElementById('hudFunds').textContent = Math.floor(p.funds);
  document.getElementById('hudTroops').textContent = Math.floor(p.troops);
  document.getElementById('hudTech').textContent = Math.floor(p.tech);
}

function renderDock() {
  if (!game.selectedId || !game.countries[game.selectedId]) return;
  const c = game.countries[game.selectedId];
  const ow = game.nations[c.owner];
  const pl = game.nations[game.playerId];
  const isMine = c.owner === game.playerId;
  const isWar = pl.enemies.has(c.owner);
  const isAlly = pl.allies.has(c.owner);
  const breached = game.isBreached(c);
  const samUp = game.samChance(c) > 0.25;

  document.getElementById('dockColor').style.background =
    isMine ? '#10b981' : isWar ? '#ef4444' : isAlly ? '#0ea5e9' : `rgb(${ow.color.join(',')})`;
  document.getElementById('dockName').textContent = c.name;
  document.getElementById('dockOwner').textContent = c.owner !== c.id ? `(${ow.name})` : '';

  const stEl = document.getElementById('dockStatus');
  stEl.textContent = isMine ? 'YOURS' : breached ? 'BREACHED' : 'FORTIFIED';
  stEl.className = `badge ${isMine ? 'mine' : breached ? 'breached' : ''}`;

  const allyEl = document.getElementById('dockAllies');
  const liveAllies = Array.from(ow.allies).filter(id => game.nations[id]?.alive).length;
  const fractured = game.simTime < c.pactFracturedUntil;
  if (!isMine && liveAllies > 0) {
    allyEl.classList.remove('hidden');
    allyEl.textContent = fractured ? '🕵 SPLIT' : `🛡 ${liveAllies}`;
  } else {
    allyEl.classList.add('hidden');
  }

  const dipBtn = document.getElementById('btnDockDiplo');
  if (!isMine && !isAlly) {
    dipBtn.classList.remove('hidden');
    if (isWar) {
      dipBtn.textContent = '🕊 $120';
      dipBtn.disabled = pl.funds < 120;
      dipBtn.onclick = () => {
        if (pl.funds < 120) return;
        pl.funds -= 120;
        pl.enemies.delete(c.owner);
        ow.enemies.delete(game.playerId);
        game.textureDirty = true;
        SFX.tap();
        game.cb.onToast(`🕊 Peace signed with ${ow.name}`, '#38bdf8');
        renderDock();
      };
    } else {
      dipBtn.textContent = '🤝 $140';
      dipBtn.disabled = pl.funds < 140;
      dipBtn.onclick = () => {
        if (pl.funds < 140) return;
        pl.funds -= 140;
        if (pl.infamy > 65) {
          game.cb.onToast(`✖ ${ow.name} rejected alliance`, '#f59e0b');
        } else {
          pl.allies.add(c.owner);
          ow.allies.add(game.playerId);
          game.textureDirty = true;
          SFX.capture();
          game.cb.onToast(`🤝 Allied with ${ow.name}`, '#10b981');
        }
        renderDock();
      };
    }
  } else {
    dipBtn.classList.add('hidden');
  }

  // 4 Structure Meters (reused DOM nodes — never swallows clicks during live ticks!)
  const sWrap = document.getElementById('dockStructs');
  if (!sWrap._built) {
    sWrap._built = true;
    sWrap._nodes = {};
    for (const s of STRUCTS) {
      const btn = document.createElement('button');
      btn.className = 'struct-btn';
      btn.innerHTML = `
        <div class="struct-top">
          <span>${s.icon} ${s.name}</span>
          <span class="struct-pct">100%</span>
        </div>
        <div class="struct-track"><div class="struct-fill" style="width:100%"></div></div>
      `;
      btn.onclick = () => {
        game.manualStruct = game.manualStruct === s.key ? null : s.key;
        SFX.tap();
        renderDock();
      };
      sWrap.appendChild(btn);
      sWrap._nodes[s.key] = {
        btn,
        pctEl: btn.querySelector('.struct-pct'),
        fillEl: btn.querySelector('.struct-fill')
      };
    }
  }
  for (const s of STRUCTS) {
    const st = c.structures[s.key];
    const pct = Math.round((st.hp / st.maxHp) * 100);
    const jammed = s.key === 'sam' && game.simTime < c.samJammedUntil;
    const locked = game.manualStruct === s.key;
    const fillCol = jammed ? '#38bdf8' : pct <= 20 ? '#ef4444' : pct <= 55 ? '#f59e0b' : '#10b981';
    const node = sWrap._nodes[s.key];
    node.btn.className = `struct-btn ${locked ? 'locked' : ''}`;
    node.pctEl.textContent = jammed ? 'EMP' : `${pct}%`;
    node.pctEl.className = `struct-pct ${jammed ? 'emp' : pct <= 20 ? 'low' : ''}`;
    node.fillEl.style.width = `${pct}%`;
    node.fillEl.style.background = fillCol;
  }

  // Action Grid (only rebuilds when switching between Own vs Foreign mode — zero click drops!)
  const wWrap = document.getElementById('dockWeapons');
  const mode = isMine ? 'own' : 'enemy';
  if (wWrap._mode !== mode) {
    wWrap._mode = mode;
    wWrap.innerHTML = '';
    if (isMine) {
      wWrap.className = 'weapon-grid own-grid';
      const bRep = document.createElement('button');
      bRep.className = 'own-btn repair';
      bRep.textContent = '🔧 Repair • $80';
      bRep.onclick = () => {
        const cur = game.countries[game.selectedId];
        const p = game.nations[game.playerId];
        if (!cur || p.funds < 80) return;
        p.funds -= 80;
        for (const s of STRUCTS) {
          cur.structures[s.key].hp = Math.min(cur.structures[s.key].maxHp, cur.structures[s.key].hp + cur.structures[s.key].maxHp * 0.45);
        }
        SFX.tap();
        game.cb.onToast(`🔧 Repaired ${cur.name}`, '#10b981');
        renderDock();
        updateHud();
      };
      const bFort = document.createElement('button');
      bFort.className = 'own-btn fortify';
      bFort.onclick = () => {
        const cur = game.countries[game.selectedId];
        const p = game.nations[game.playerId];
        if (!cur || p.funds < 120 || cur.fortified >= 3) return;
        p.funds -= 120;
        cur.fortified++;
        for (const s of STRUCTS) { cur.structures[s.key].maxHp += 25; cur.structures[s.key].hp += 25; }
        SFX.capture();
        game.cb.onToast(`🛡 Fortified ${cur.name}`, '#38bdf8');
        renderDock();
        updateHud();
      };
      wWrap.append(bRep, bFort);
      wWrap._ownBtns = { bRep, bFort };
    } else {
      wWrap.className = 'weapon-grid';
      wWrap._wBtns = {};
      for (const w of WEAPONS) {
        const btn = document.createElement('button');
        btn.className = 'w-btn';
        btn.innerHTML = `
          <span class="w-icon">${w.icon}</span>
          <span class="w-name">${w.name}</span>
          <span class="w-cost">$${w.cost}</span>
        `;
        btn.onclick = () => {
          const cur = game.countries[game.selectedId];
          const p = game.nations[game.playerId];
          if (!cur || !p) return;
          if (!p.unlocked[w.id]) {
            if (p.tech >= w.tech) {
              p.tech -= w.tech;
              p.unlocked[w.id] = true;
              SFX.capture();
              game.cb.onToast(`🔓 Unlocked ${w.name}!`, '#38bdf8');
              renderDock();
              updateHud();
            }
            return;
          }
          game.launchAttack(game.playerId, cur.id, w.id, game.manualStruct);
          renderDock();
          updateHud();
        };
        wWrap.appendChild(btn);
        wWrap._wBtns[w.id] = { btn, costEl: btn.querySelector('.w-cost') };
      }
    }
  }

  if (isMine) {
    const { bRep, bFort } = wWrap._ownBtns;
    bRep.disabled = pl.funds < 80;
    bFort.disabled = pl.funds < 120 || c.fortified >= 3;
    bFort.textContent = c.fortified >= 3 ? '🛡 MAX FORTIFIED' : `🛡 Fortify (${c.fortified}/3) • $120`;
  } else {
    for (const w of WEAPONS) {
      const { btn, costEl } = wWrap._wBtns[w.id];
      const unlocked = pl.unlocked[w.id];
      const orig = game.bestOrigin(game.playerId, c, w.id);
      const inRange = orig && orig.deg <= w.range;
      const canBuy = pl.funds >= w.cost && (!w.troops || pl.troops >= w.troops);
      const canUnlock = !unlocked && pl.tech >= w.tech;
      const isCapture = w.id === 'soldiers' && breached;

      const isRecommended = unlocked && inRange && canBuy && (
        (samUp && (w.id === 'drones' || w.id === 'cyber')) ||
        (!samUp && !breached && (w.id === 'jets' || w.id === 'rocket' || w.id === 'hypersonic'))
      );

      btn.className = `w-btn ${isCapture && inRange && canBuy ? 'capture-now' : canUnlock ? 'unlockable' : isRecommended ? 'recommended' : ''}`;
      btn.disabled = unlocked ? (!inRange || !canBuy) : !canUnlock;
      costEl.textContent = !unlocked ? (canUnlock ? `🔓 ${w.tech}⚡` : `🔒 ${w.tech}⚡`) :
                           (!orig && w.silo) ? 'NO SILO' :
                           !inRange ? 'RANGE' :
                           isCapture ? 'CAPTURE!' : `$${w.cost}`;
    }
  }
}

function renderDiploModal() {
  const pl = game.nations[game.playerId];
  const allies = Array.from(pl.allies).filter(id => game.nations[id]?.alive);
  const enemies = Array.from(pl.enemies).filter(id => game.nations[id]?.alive);
  const top = Object.values(game.nations)
    .filter(n => n.alive)
    .map(n => ({ n, cnt: game.getOwned(n.id).length }))
    .sort((a, b) => b.cnt - a.cnt || b.n.tier - a.n.tier)
    .slice(0, 8);

  document.getElementById('diploBody').innerHTML = `
    <div class="diplo-grid">
      <div class="diplo-box">
        <h4 style="color:#7dd3fc">🛡 Allies (${allies.length})</h4>
        <div>${allies.length ? allies.map(id => game.nations[id].name).join(', ') : 'None'}</div>
      </div>
      <div class="diplo-box">
        <h4 style="color:#fca5a5">⚔ At War (${enemies.length})</h4>
        <div>${enemies.length ? enemies.map(id => game.nations[id].name).join(', ') : 'At peace'}</div>
      </div>
    </div>
    ${top.map(({ n, cnt }) => `
      <div class="diplo-row">
        <strong style="color:${n.id === game.playerId ? '#6ee7b7' : '#fff'}">${n.name}</strong>
        <span style="font-family:monospace;color:#cbd5e1">🗺 ${cnt} • 🛡 ${n.allies.size}</span>
      </div>
    `).join('')}
  `;
}

// ============================================================================
// 3D-PROJECTED COUNTRY LABELS & FLOATING DAMAGE NUMBERS
// ============================================================================
const labelNodes = new Map();
function syncOverlayLabels(dt) {
  const showSet = new Set();
  for (const c of Object.values(game.countries)) {
    const isSel = game.selectedId === c.id || (!game.started && game.playerId === c.id);
    const isMine = game.started && c.owner === game.playerId;
    const show = isSel || isMine || c.tier === 3 ||
                 (c.tier === 2 && globe.cam.dist < 2.2) ||
                 (globe.cam.dist < 1.65 && c.area > 14);
    if (!show) continue;
    const scr = globe.projectToScreen(c.centerVec.clone().multiplyScalar(1.022));
    if (!scr || scr.x < -30 || scr.x > window.innerWidth + 30 || scr.y < -20 || scr.y > window.innerHeight + 20) continue;

    showSet.add(c.id);
    let el = labelNodes.get(c.id);
    if (!el) {
      el = document.createElement('div');
      el.className = 'globe-label';
      overlayLayer.appendChild(el);
      labelNodes.set(c.id, el);
    }
    const br = game.started && !isMine && game.isBreached(c);
    el.textContent = br ? `${c.name} ★` : c.name;
    el.className = `globe-label ${isSel ? 'sel' : isMine ? 'mine' : br ? 'breached' : ''}`;
    el.style.left = `${scr.x}px`;
    el.style.top = `${scr.y}px`;
  }
  for (const [id, el] of labelNodes.entries()) {
    if (!showSet.has(id)) {
      el.remove();
      labelNodes.delete(id);
    }
  }

  // Update floating combat damage numbers
  for (let i = activeFloaters.length - 1; i >= 0; i--) {
    const f = activeFloaters[i];
    f.age += dt;
    if (f.age >= f.dur) {
      f.el.remove();
      activeFloaters.splice(i, 1);
      continue;
    }
    f.pos.multiplyScalar(1 + dt * 0.018);
    const scr = globe.projectToScreen(f.pos);
    if (!scr) {
      f.el.style.opacity = '0';
    } else {
      f.el.style.left = `${scr.x}px`;
      f.el.style.top = `${scr.y}px`;
      f.el.style.opacity = String(Math.max(0, 1 - f.age / f.dur));
    }
  }
}

// ============================================================================
// WIRE BUTTONS & RUN 60FPS MAIN LOOP
// ============================================================================
document.getElementById('btnStartPlay').onclick = startCampaign;
document.getElementById('btnDockClose').onclick = () => {
  game.selectedId = null;
  game.textureDirty = true;
  document.getElementById('commandDock').classList.add('hidden');
};
document.getElementById('btnSkipCam').onclick = leaveActionCamUI;
document.getElementById('btnTrackThreat').onclick = () => {
  if (game.activeThreat && !game.activeThreat.done) enterActionCamUI(game.activeThreat);
};
document.getElementById('toastBar').onclick = () => {
  if (toastCountryId && game.countries[toastCountryId]) {
    const c = game.countries[toastCountryId];
    globe.panTo(c.cLat, c.cLon, 1.98);
  }
};
document.getElementById('btnFocusHome').onclick = () => {
  const owned = game.getOwned(game.playerId);
  if (owned.length) globe.panTo(owned[0].cLat, owned[0].cLon, 1.98);
};
document.getElementById('btnZoomIn').onclick = () => {
  if (globe.cam.mode !== 'orbit') leaveActionCamUI();
  globe.cam.targetDist = THREE.MathUtils.clamp(globe.cam.targetDist - 0.32, 1.32, 3.2);
};
document.getElementById('btnZoomOut').onclick = () => {
  if (globe.cam.mode !== 'orbit') leaveActionCamUI();
  globe.cam.targetDist = THREE.MathUtils.clamp(globe.cam.targetDist + 0.32, 1.32, 3.2);
};
document.getElementById('btnAlliances').onclick = () => {
  renderDiploModal();
  document.getElementById('diploModal').classList.remove('hidden');
};
document.getElementById('btnCloseDiplo').onclick = () => document.getElementById('diploModal').classList.add('hidden');
document.getElementById('btnCamToggle').onclick = (e) => {
  game.actionCamsOn = !game.actionCamsOn;
  e.target.textContent = `🎥 ${game.actionCamsOn ? 'ON' : 'OFF'}`;
  e.target.classList.toggle('cam-on', game.actionCamsOn);
};
document.getElementById('btnSpeed').onclick = (e) => {
  game.speed = game.speed === 1 ? 2 : game.speed === 2 ? 0 : 1;
  e.target.textContent = game.speed === 0 ? '⏸' : `${game.speed}x`;
};
document.getElementById('btnSound').onclick = (e) => {
  e.target.textContent = SFX.toggle() ? '🔊' : '🔇';
};
document.getElementById('btnRestart').onclick = () => location.reload();

selectStartNation('504', true);

let lastTs = performance.now();
let hudTick = 0;

function animate(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) document.getElementById('toastBar').classList.add('hidden');
  }

  game.update(dt);
  if (game.textureDirty) {
    worldData.repaintEarthTexture(game);
    game.textureDirty = false;
  }

  globe.update(dt, game, isDragging);
  syncOverlayLabels(dt);

  hudTick += dt;
  if (game.started && (uiDirty || hudTick >= 0.4)) {
    hudTick = 0;
    uiDirty = false;
    updateHud();
    if (game.selectedId) renderDock();
  }

  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
