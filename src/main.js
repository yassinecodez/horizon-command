import './style.css';
import * as THREE from 'three';
import { buildWorldData } from './worldData.js';
import { Globe3D } from './globe3d.js';
import { GameEngine } from './gameEngine.js';
import { createUIController } from './ui.js';
import { SFX } from './audio.js';

// ============================================================================
// BOOTSTRAP THREE.JS 3D GLOBE, GAME ENGINE & UI CONTROLLER
// ============================================================================
const canvas = document.getElementById('globeCanvas');
const overlayLayer = document.getElementById('overlayLayer');
const hoverTip = document.getElementById('hoverTip');
if (hoverTip) {
  hoverTip.style.left = '0px';
  hoverTip.style.top = '0px';
}

const isMobile = typeof window !== 'undefined' && (
  window.matchMedia?.('(pointer: coarse)')?.matches ||
  'ontouchstart' in window ||
  window.innerWidth <= 900
);
const initialQuality = isMobile ? 'smooth' : 'high';

const worldData = buildWorldData();
const globe = new Globe3D(canvas, worldData);
globe.setQuality(initialQuality);

let vpW = window.innerWidth;
let vpH = window.innerHeight;
let uiDirty = true;
let hoverTextureDirty = false;
let lastHoverRepaintMs = 0;
let lastHoverRaycastMs = 0;
let lastHoverTipText = '';
let prevShake = 0;
let ui = null;

// ============================================================================
// POOLED GPU-COMPOSITED FLOATING HIT MARKERS (ZERO DOM CHURN)
// ============================================================================
const activeFloaters = [];
const floaterPool = [];
const _scrOut = { x: 0, y: 0 };
const _labelPos = new THREE.Vector3();

function spawnFloater(vec3, text, color) {
  let slot = floaterPool.pop();
  if (!slot) {
    const el = document.createElement('div');
    el.className = 'hit-float';
    el.style.left = '0px';
    el.style.top = '0px';
    overlayLayer.appendChild(el);
    slot = {
      el,
      pos: new THREE.Vector3(),
      age: 0,
      dur: 1.85,
      lastX: -99999,
      lastY: -99999,
      lastOp: '',
      lastText: '',
      lastColor: '',
      visible: true
    };
  }

  slot.pos.copy(vec3);
  slot.age = 0;
  slot.dur = 1.85;
  slot.lastX = -99999;
  slot.lastY = -99999;
  slot.lastOp = '';

  if (slot.lastText !== text) {
    slot.lastText = text;
    slot.el.textContent = text;
  }
  const col = color || '#fbbf24';
  if (slot.lastColor !== col) {
    slot.lastColor = col;
    slot.el.style.color = col;
  }
  if (!slot.visible) {
    slot.visible = true;
    slot.el.style.display = '';
  }

  const scr = globe.projectToScreen(slot.pos, _scrOut);
  if (scr) {
    const ix = Math.round(scr.x);
    const iy = Math.round(scr.y);
    slot.lastX = ix;
    slot.lastY = iy;
    slot.el.style.transform = `translate3d(${ix}px,${iy}px,0) translate(-50%,-50%)`;
    slot.lastOp = '1';
    slot.el.style.opacity = '1';
  } else {
    slot.lastOp = '0';
    slot.el.style.opacity = '0';
  }

  activeFloaters.push(slot);
}

// ============================================================================
// ACTION CAM COORDINATION
// ============================================================================
function enterActionCam(proj) {
  if (!proj || proj.done) return;
  ui?.enterActionCamUI(proj);
  globe.engageActionCam(proj, (tel) => {
    if (tel === null) {
      ui?.leaveActionCamUI();
    } else {
      ui?.setCamTelemetry(tel);
    }
  });
}

function leaveActionCam() {
  globe.exitActionCam();
  ui?.leaveActionCamUI();
}

// ============================================================================
// GAME ENGINE + UI CONTROLLER WIRING
// ============================================================================
const game = new GameEngine(worldData, globe, {
  onToast(msg, color, cid) {
    ui?.showToast(msg, color, cid);
  },
  onThreat(proj, text) {
    ui?.setThreat(proj, text);
  },
  onEnd(victory, desc) {
    ui?.showEndModal(victory, desc, game.stats);
  },
  onFloat(vec3, text, color) {
    spawnFloater(vec3, text, color);
  },
  onActionCamStart(proj) {
    enterActionCam(proj);
  },
  onActionCamEnd() {
    leaveActionCam();
  },
  onStateDirty() {
    uiDirty = true;
  }
});

let smoothedFps = 60;
ui = createUIController(game, {
  initialQuality,
  onPanTo(lat, lon, dist) {
    globe.panTo(lat, lon, dist);
  },
  onEnterActionCam(proj) {
    enterActionCam(proj);
  },
  onLeaveActionCam() {
    leaveActionCam();
  },
  onQualityChange(mode) {
    globe.setQuality(mode);
  },
  onShowFpsChange(enabled) {
    if (enabled) ui.updateFpsDisplay(smoothedFps);
  }
});

// Initial nation focus & Earth texture paint
ui.selectStartNation('504', true);
worldData.repaintEarthTexture(game);
game.textureDirty = false;

// ============================================================================
// NATIVE MULTI-TOUCH (1-FINGER INERTIA ORBIT + 2-FINGER PINCH ZOOM) & MOUSE
// ============================================================================
const pointers = new Map();
let isDragging = false;
let dragMoved = false;
let prevPinchDist = 0;
let lastPtX = 0;
let lastPtY = 0;
let lastMoveTime = 0;

function hideHoverTip() {
  if (hoverTip && !hoverTip.classList.contains('hidden')) {
    hoverTip.classList.add('hidden');
  }
}

canvas.addEventListener('pointerdown', (e) => {
  SFX.unlock();
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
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
    const it = pointers.values();
    const p0 = it.next().value;
    const p1 = it.next().value;
    prevPinchDist = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    if (globe.cam.mode !== 'orbit') leaveActionCam();
  }
});

canvas.addEventListener('pointermove', (e) => {
  const rec = pointers.get(e.pointerId);
  if (rec) {
    rec.x = e.clientX;
    rec.y = e.clientY;
  }

  // 2-Finger Native Pinch-to-Zoom
  if (pointers.size === 2) {
    const it = pointers.values();
    const p0 = it.next().value;
    const p1 = it.next().value;
    const dist = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    if (prevPinchDist > 0) {
      const delta = prevPinchDist - dist;
      globe.cam.targetDist = THREE.MathUtils.clamp(globe.cam.targetDist + delta * 0.0042, 1.32, 3.2);
    }
    prevPinchDist = dist;
    hideHoverTip();
    return;
  }

  // 1-Finger / Mouse Drag Orbit with Inertia
  if (isDragging && pointers.size === 1) {
    const now = performance.now();
    const dt = Math.max(0.005, (now - lastMoveTime) / 1000);
    lastMoveTime = now;
    const dx = e.clientX - lastPtX;
    const dy = e.clientY - lastPtY;
    if (Math.hypot(dx, dy) > 4) {
      dragMoved = true;
      if (globe.cam.mode !== 'orbit') leaveActionCam();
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
    hideHoverTip();
    return;
  }

  // Desktop Mouse Hover Preview ONLY (never on touch pointers, throttled >= 55ms)
  if (e.pointerType === 'mouse' && globe.cam.mode === 'orbit' && !isDragging && pointers.size === 0) {
    if (hoverTip && !hoverTip.classList.contains('hidden')) {
      hoverTip.style.transform = `translate3d(${Math.round(e.clientX + 14)}px,${Math.round(e.clientY - 14)}px,0)`;
    }

    const now = performance.now();
    if (now - lastHoverRaycastMs < 55) return;
    lastHoverRaycastMs = now;

    const hid = globe.pickCountryAtClient(e.clientX, e.clientY);
    if (hid !== game.hoveredId) {
      game.hoveredId = hid;
      hoverTextureDirty = true;
    }

    if (hid && game.countries[hid]) {
      const co = game.countries[hid];
      const ow = game.nations[co.owner];
      const tag = game.started && co.owner !== co.id && ow ? ` (${ow.name})` : '';
      const txt = `${co.name}${tag}`;
      if (hoverTip) {
        if (lastHoverTipText !== txt) {
          lastHoverTipText = txt;
          hoverTip.textContent = txt;
        }
        hoverTip.style.transform = `translate3d(${Math.round(e.clientX + 14)}px,${Math.round(e.clientY - 14)}px,0)`;
        hoverTip.classList.remove('hidden');
      }
      canvas.style.cursor = 'pointer';
    } else {
      hideHoverTip();
      canvas.style.cursor = 'grab';
    }
  }
});

canvas.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'mouse') {
    hideHoverTip();
    if (game.hoveredId !== null) {
      game.hoveredId = null;
      hoverTextureDirty = true;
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
        leaveActionCam();
        return;
      }
      const picked = globe.pickCountryAtClient(e.clientX, e.clientY);
      if (picked && game.countries[picked]) {
        SFX.tap();
        if (!game.started) {
          ui.selectStartNation(picked, false);
        } else {
          ui.selectCountry(picked);
        }
      } else if (game.started) {
        ui.closeDock();
      }
    }
  } else if (pointers.size === 1) {
    // Smoothly resume single-finger drag after pinch ends
    const rem = pointers.values().next().value;
    lastPtX = rem.x;
    lastPtY = rem.y;
    lastMoveTime = performance.now();
  }
}

canvas.addEventListener('pointerup', handlePointerEnd);
canvas.addEventListener('pointercancel', handlePointerEnd);

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (globe.cam.mode !== 'orbit') leaveActionCam();
  globe.cam.targetDist = THREE.MathUtils.clamp(globe.cam.targetDist + e.deltaY * 0.0012, 1.32, 3.2);
}, { passive: false });

const btnZoomIn = document.getElementById('btnZoomIn');
const btnZoomOut = document.getElementById('btnZoomOut');
if (btnZoomIn) {
  btnZoomIn.onclick = () => {
    SFX.tap();
    if (globe.cam.mode !== 'orbit') leaveActionCam();
    globe.cam.targetDist = THREE.MathUtils.clamp(globe.cam.targetDist - 0.32, 1.32, 3.2);
  };
}
if (btnZoomOut) {
  btnZoomOut.onclick = () => {
    SFX.tap();
    if (globe.cam.mode !== 'orbit') leaveActionCam();
    globe.cam.targetDist = THREE.MathUtils.clamp(globe.cam.targetDist + 0.32, 1.32, 3.2);
  };
}

window.addEventListener('resize', () => {
  vpW = window.innerWidth;
  vpH = window.innerHeight;
  globe.resize();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && globe.cam.mode !== 'orbit') {
    leaveActionCam();
  }
});

// ============================================================================
// ZERO-LAYOUT-THRASHING 3D-PROJECTED LABELS & FLOATING COMBAT POPUPS
// ============================================================================
const labelNodes = new Map();
const visibleLabelIds = new Set();

function syncOverlayLabels(dt) {
  visibleLabelIds.clear();
  const countries = game.countryList;
  const dist = globe.cam.dist;
  const started = game.started;
  const selId = game.selectedId;
  const playerId = game.playerId;

  const pNation = game.nations[playerId];

  for (let i = 0; i < countries.length; i++) {
    const c = countries[i];
    const isSel = selId === c.id || (!started && playerId === c.id);
    const isMine = started && c.owner === playerId;
    const isWar = started && pNation && pNation.enemies.has(c.owner);
    const isDamaged = started && (
      c.structures.sam.hp < c.structures.sam.maxHp * 0.98 ||
      c.structures.base.hp < c.structures.base.maxHp * 0.98 ||
      c.structures.ind.hp < c.structures.ind.maxHp * 0.98 ||
      c.structures.hq.hp < c.structures.hq.maxHp * 0.98
    );
    const show = isSel || isMine || isWar || isDamaged || c.tier === 3 ||
                 (c.tier === 2 && dist < 2.2) ||
                 (dist < 1.65 && c.area > 14);
    if (!show) continue;

    // Single scratch vector — never clone() per frame!
    _labelPos.copy(c.centerVec).multiplyScalar(1.024);
    const scr = globe.projectToScreen(_labelPos, _scrOut);
    if (!scr || scr.x < -40 || scr.x > vpW + 40 || scr.y < -25 || scr.y > vpH + 25) continue;

    visibleLabelIds.add(c.id);
    let rec = labelNodes.get(c.id);
    if (!rec) {
      const el = document.createElement('div');
      el.className = 'globe-tag';
      el.style.left = '0px';
      el.style.top = '0px';
      el.innerHTML = `<div class="globe-name-row"><span class="globe-label"></span><span class="globe-lvl"></span></div><div class="globe-hp-bar" style="display:none"><div class="globe-hp-fill"></div></div>`;
      overlayLayer.appendChild(el);
      rec = {
        el,
        nameEl: el.querySelector('.globe-label'),
        lvlEl: el.querySelector('.globe-lvl'),
        hpBarEl: el.querySelector('.globe-hp-bar'),
        hpFillEl: el.querySelector('.globe-hp-fill'),
        visible: true,
        lastX: -99999,
        lastY: -99999,
        lastText: '',
        lastClass: '',
        lastLvlText: '',
        lastLvlClass: '',
        lastHpShow: false,
        lastHpPct: -1,
        lastHpClass: ''
      };
      labelNodes.set(c.id, rec);
    } else if (!rec.visible) {
      rec.visible = true;
      rec.el.style.display = '';
    }

    const br = started && !isMine && game.isBreached(c);
    const txt = br ? `${c.name} ★` : c.name;
    if (rec.lastText !== txt) {
      rec.lastText = txt;
      rec.nameEl.textContent = txt;
    }

    const cls = isSel ? 'globe-label sel'
      : isMine ? 'globe-label mine'
      : br ? 'globe-label breached'
      : 'globe-label';
    if (rec.lastClass !== cls) {
      rec.lastClass = cls;
      rec.nameEl.className = cls;
    }

    // Level pill awareness directly on the 3D globe
    const showLvl = started || isSel || c.tier === 3;
    let lvlTxt = '';
    let lvlCls = 'globe-lvl';
    if (showLvl) {
      const cmp = game.getThreatComparison(c);
      lvlTxt = `L${cmp.level}`;
      if (isMine) lvlCls = 'globe-lvl mine';
      else if (cmp.tag === 'EASY') lvlCls = 'globe-lvl easy';
      else if (cmp.tag === 'EVEN') lvlCls = 'globe-lvl fair';
      else if (cmp.tag === 'HARD') lvlCls = 'globe-lvl hard';
      else lvlCls = 'globe-lvl extreme';
    }
    if (rec.lastLvlText !== lvlTxt) {
      rec.lastLvlText = lvlTxt;
      rec.lvlEl.textContent = lvlTxt;
      rec.lvlEl.style.display = lvlTxt ? '' : 'none';
    }
    if (rec.lastLvlClass !== lvlCls) {
      rec.lastLvlClass = lvlCls;
      rec.lvlEl.className = lvlCls;
    }

    // Live floating mini-healthbar for selected, war, or damaged countries!
    const showHp = started && (isSel || isWar || isDamaged);
    if (rec.lastHpShow !== showHp) {
      rec.lastHpShow = showHp;
      rec.hpBarEl.style.display = showHp ? '' : 'none';
    }
    if (showHp) {
      const sum = game.getCountryHealthSummary(c);
      const pct = br ? sum.hqPct : sum.overallPct;
      const hpCls = br ? 'globe-hp-fill breached'
        : pct <= 35 ? 'globe-hp-fill red'
        : pct <= 70 ? 'globe-hp-fill amber'
        : 'globe-hp-fill green';
      if (rec.lastHpPct !== pct) {
        rec.lastHpPct = pct;
        rec.hpFillEl.style.width = `${pct}%`;
      }
      if (rec.lastHpClass !== hpCls) {
        rec.lastHpClass = hpCls;
        rec.hpFillEl.className = hpCls;
      }
    }

    const ix = Math.round(scr.x);
    const iy = Math.round(scr.y);
    if (ix !== rec.lastX || iy !== rec.lastY) {
      rec.lastX = ix;
      rec.lastY = iy;
      rec.el.style.transform = `translate3d(${ix}px,${iy}px,0) translate(-50%,-50%)`;
    }
  }

  // Hide out-of-view labels without destroying/re-appending DOM nodes
  for (const [id, rec] of labelNodes.entries()) {
    if (!visibleLabelIds.has(id) && rec.visible) {
      rec.visible = false;
      rec.el.style.display = 'none';
    }
  }

  // Update pooled GPU-composited floating hit markers
  for (let i = activeFloaters.length - 1; i >= 0; i--) {
    const f = activeFloaters[i];
    f.age += dt;
    if (f.age >= f.dur) {
      f.visible = false;
      f.el.style.display = 'none';
      activeFloaters.splice(i, 1);
      floaterPool.push(f);
      continue;
    }

    f.pos.multiplyScalar(1 + dt * 0.018);
    const scr = globe.projectToScreen(f.pos, _scrOut);
    if (!scr) {
      if (f.lastOp !== '0') {
        f.lastOp = '0';
        f.el.style.opacity = '0';
      }
    } else {
      const ix = Math.round(scr.x);
      const iy = Math.round(scr.y);
      if (ix !== f.lastX || iy !== f.lastY) {
        f.lastX = ix;
        f.lastY = iy;
        f.el.style.transform = `translate3d(${ix}px,${iy}px,0) translate(-50%,-50%)`;
      }
      const op = Math.max(0, 1 - f.age / f.dur).toFixed(2);
      if (op !== f.lastOp) {
        f.lastOp = op;
        f.el.style.opacity = op;
      }
    }
  }
}

// ============================================================================
// 60 FPS MAIN LOOP WITH LIVE ROLLING FPS METER
// ============================================================================
let lastTs = performance.now();
let hudTick = 0;
let fpsFrames = 0;
let fpsAccum = 0;

function animate(ts) {
  const rawDt = Math.max(0.001, (ts - lastTs) / 1000);
  const dt = Math.min(0.05, rawDt);
  lastTs = ts;

  // Live rolling FPS meter updated every 0.5s
  fpsFrames++;
  fpsAccum += rawDt;
  if (fpsAccum >= 0.5) {
    const instFps = fpsFrames / fpsAccum;
    smoothedFps = smoothedFps * 0.3 + instFps * 0.7;
    fpsFrames = 0;
    fpsAccum = 0;
    ui.updateFpsDisplay(smoothedFps);
  }

  ui.tickToast(dt);
  game.update(dt);

  // Trigger GPU impact flash on heavy rocket/hypersonic/crit shake impulse
  const curShake = globe.cam.shake;
  if (curShake > 0.018 && (curShake > prevShake + 0.001 || prevShake <= 0.018)) {
    ui.triggerImpactFlash(true);
  }

  // Immediate texture repaint for selection/ownership/war/breach; throttled for mouse hover
  if (game.textureDirty) {
    worldData.repaintEarthTexture(game);
    game.textureDirty = false;
    hoverTextureDirty = false;
    lastHoverRepaintMs = ts;
  } else if (hoverTextureDirty && ts - lastHoverRepaintMs >= 85) {
    worldData.repaintEarthTexture(game);
    hoverTextureDirty = false;
    lastHoverRepaintMs = ts;
  }

  globe.update(dt, game, isDragging);
  prevShake = globe.cam.shake;

  syncOverlayLabels(dt);

  hudTick += dt;
  if (game.started && (uiDirty || hudTick >= 0.4)) {
    hudTick = 0;
    uiDirty = false;
    ui.updateHud();
    if (game.selectedId) ui.renderDock();
  }

  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
