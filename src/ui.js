import { BLOC_LABELS } from './worldData.js';
import { WEAPONS, STRUCTS } from './gameEngine.js';
import { SFX } from './audio.js';

const QUICK_PICKS = ['504', '840', '250', '792', '076', '392', '156', '643', '818', '356'];

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createUIController(game, callbacks = {}) {
  const $ = (id) => document.getElementById(id);

  const el = {
    hoverTip: $('hoverTip'),
    dangerVignette: $('dangerVignette'),
    impactFlash: $('impactFlash'),
    letterboxWrap: $('letterboxWrap'),
    camBanner: $('camBanner'),
    camTitle: $('camTitle'),
    camTelemetry: $('camTelemetry'),
    btnSkipCam: $('btnSkipCam'),
    toastBar: $('toastBar'),
    toastDot: $('toastDot'),
    toastText: $('toastText'),
    threatBanner: $('threatBanner'),
    threatText: $('threatText'),
    btnTrackThreat: $('btnTrackThreat'),

    startTop: $('startTop'),
    startBottom: $('startBottom'),
    startNationName: $('startNationName'),
    startNationMeta: $('startNationMeta'),
    btnStartPlay: $('btnStartPlay'),
    btnStartSearch: $('btnStartSearch'),
    quickPickRow: $('quickPickRow'),

    topHud: $('topHud'),
    btnFocusHome: $('btnFocusHome'),
    hudName: $('hudName'),
    hudCount: $('hudCount'),
    hudFunds: $('hudFunds'),
    hudTroops: $('hudTroops'),
    hudTech: $('hudTech'),
    fpsBadge: $('fpsBadge'),
    btnSearch: $('btnSearch'),
    btnAlliances: $('btnAlliances'),
    btnSpeed: $('btnSpeed'),
    btnSettings: $('btnSettings'),

    commandDock: $('commandDock'),
    dockColor: $('dockColor'),
    dockName: $('dockName'),
    dockOwner: $('dockOwner'),
    dockStatus: $('dockStatus'),
    dockAllies: $('dockAllies'),
    btnDockDiplo: $('btnDockDiplo'),
    btnDockClose: $('btnDockClose'),
    dockStructs: $('dockStructs'),
    dockWeapons: $('dockWeapons'),

    settingsModal: $('settingsModal'),
    btnCloseSettings: $('btnCloseSettings'),
    btnQualSmooth: $('btnQualSmooth'),
    btnQualHigh: $('btnQualHigh'),
    btnCamToggle: $('btnCamToggle'),
    btnSound: $('btnSound'),
    btnFpsToggle: $('btnFpsToggle'),
    btnSettingsSearch: $('btnSettingsSearch'),

    searchModal: $('searchModal'),
    btnCloseSearch: $('btnCloseSearch'),
    searchInput: $('searchInput'),
    btnClearSearch: $('btnClearSearch'),
    searchCount: $('searchCount'),
    searchList: $('searchList'),

    diploModal: $('diploModal'),
    btnCloseDiplo: $('btnCloseDiplo'),
    diploBody: $('diploBody'),

    endModal: $('endModal'),
    endIcon: $('endIcon'),
    endTitle: $('endTitle'),
    endDesc: $('endDesc'),
    statCaptured: $('statCaptured'),
    statStrikes: $('statStrikes'),
    statIntercepted: $('statIntercepted'),
    btnRestart: $('btnRestart')
  };

  // Internal UI state
  let toastTimer = 0;
  let toastCountryId = null;
  let showFps = false;
  let lastFpsInt = -1;
  let impactAnim = null;
  let impactTimer = null;

  const isMobileLike = typeof window !== 'undefined' &&
    (window.innerWidth <= 900 || 'ontouchstart' in window);
  let qualityMode = callbacks.initialQuality || (isMobileLike ? 'smooth' : 'high');

  const lastHud = { count: null, funds: null, troops: null, tech: null };
  const quickPickNodes = new Map();

  // Cached country list sorted alphabetically for instant search
  const sortedCountries = Object.values(game.countries || {})
    .sort((a, b) => a.name.localeCompare(b.name));

  // ============================================================================
  // HELPERS
  // ============================================================================
  function setTileVal(btn, text) {
    if (!btn) return;
    const valEl = btn.querySelector('.setting-val');
    if (valEl) valEl.textContent = text;
    else btn.textContent = text;
  }

  function closeAllModals() {
    el.settingsModal?.classList.add('hidden');
    el.searchModal?.classList.add('hidden');
    el.diploModal?.classList.add('hidden');
    el.btnSettings?.classList.remove('active');
  }

  function resolveTacticalHint(c, isMine, isAlly, breached, samUp) {
    if (isMine) return { text: 'YOURS', tone: 'mine' };
    if (isAlly) return { text: '🤝 ALLY', tone: 'ally' };

    if (typeof game.getTacticalHint === 'function') {
      const hint = game.getTacticalHint(c);
      if (typeof hint === 'string' && hint.trim()) {
        const up = hint.toUpperCase();
        const tone = up.includes('CAPTURE') ? 'capture'
                   : up.includes('SAM') || up.includes('EMP') || up.includes('JAM') ? 'sam'
                   : up.includes('ALLY') || up.includes('SPLIT') ? 'ally'
                   : up.includes('BASE') || up.includes('SILO') || up.includes('SMASH') || up.includes('BREACH') ? 'strike'
                   : breached ? 'capture' : 'default';
        return { text: hint, tone };
      }
      if (hint && typeof hint === 'object') {
        const text = hint.text || hint.label || (breached ? '⚔ CAPTURE!' : samUp ? '⚡ BREAK SAM' : '✈ SMASH BASE');
        const tone = hint.tone || hint.type || hint.cls || (breached ? 'capture' : samUp ? 'sam' : 'strike');
        return { text, tone };
      }
    }

    if (breached) return { text: '⚔ CAPTURE!', tone: 'capture' };
    if (samUp) return { text: '⚡ BREAK SAM', tone: 'sam' };
    if (c.structures.base.hp >= c.structures.base.maxHp * 0.22) return { text: '✈ SMASH BASE', tone: 'strike' };
    return { text: '🚀 HIT SILO', tone: 'strike' };
  }

  function syncQualityButtons() {
    el.btnQualSmooth?.classList.toggle('active', qualityMode === 'smooth');
    el.btnQualHigh?.classList.toggle('active', qualityMode === 'high');
  }

  function syncSettingsUI() {
    syncQualityButtons();
    if (el.btnCamToggle) {
      el.btnCamToggle.classList.toggle('cam-on', !!game.actionCamsOn);
      setTileVal(el.btnCamToggle, game.actionCamsOn ? '🎥 ON' : '🎥 OFF');
    }
    if (el.btnSound) {
      el.btnSound.classList.toggle('on', !!SFX.enabled);
      setTileVal(el.btnSound, SFX.enabled ? '🔊 ON' : '🔇 OFF');
    }
    if (el.btnFpsToggle) {
      el.btnFpsToggle.classList.toggle('on', showFps);
      setTileVal(el.btnFpsToggle, showFps ? 'FPS ON' : 'FPS OFF');
    }
  }

  // ============================================================================
  // START SCREEN & QUICK PICKS (Reused Chip Nodes)
  // ============================================================================
  function buildQuickPicksOnce() {
    if (!el.quickPickRow || quickPickNodes.size > 0) return;
    el.quickPickRow.innerHTML = '';
    for (const id of QUICK_PICKS) {
      const n = game.nations[id];
      if (!n) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick-chip';
      b.textContent = n.name;
      b.onclick = () => {
        SFX.tap();
        selectStartNation(id, true);
      };
      el.quickPickRow.appendChild(b);
      quickPickNodes.set(id, b);
    }
  }

  function updateQuickPickActive() {
    buildQuickPicksOnce();
    for (const [id, btn] of quickPickNodes.entries()) {
      btn.classList.toggle('active', game.playerId === id);
    }
  }

  function selectStartNation(id, doPan = false) {
    const n = game.nations[id];
    const c = game.countries[id];
    if (!n || !c) return;
    game.playerId = id;
    game.textureDirty = true;

    if (el.startNationName) el.startNationName.textContent = n.name;
    if (el.startNationMeta) {
      const blocLabel = BLOC_LABELS[n.bloc] || 'Non-Aligned';
      el.startNationMeta.textContent = `• ${blocLabel}${n.allies.size ? ` (${n.allies.size})` : ''}`;
    }
    if (doPan) callbacks.onPanTo?.(c.cLat, c.cLon, 2.08);
    updateQuickPickActive();
  }

  function startCampaign() {
    if (game.started) return;
    SFX.capture();
    game.started = true;
    game.textureDirty = true;

    closeAllModals();
    el.startTop?.classList.add('hidden');
    el.startBottom?.classList.add('hidden');
    el.topHud?.classList.remove('hidden');

    const pn = game.nations[game.playerId];
    const pc = game.countries[game.playerId];
    if (el.hudName && pn) el.hudName.textContent = pn.name;
    if (pc) callbacks.onPanTo?.(pc.cLat, pc.cLon, 1.98);
    updateHud();
  }

  // ============================================================================
  // TOP HUD & FPS BADGE
  // ============================================================================
  function updateHud() {
    if (!game.started) return;
    const p = game.nations[game.playerId];
    if (!p) return;

    const count = game.getOwned(game.playerId).length;
    const funds = Math.floor(p.funds);
    const troops = Math.floor(p.troops);
    const tech = Math.floor(p.tech);

    if (el.hudCount && lastHud.count !== count) {
      lastHud.count = count;
      el.hudCount.textContent = String(count);
    }
    if (el.hudFunds && lastHud.funds !== funds) {
      lastHud.funds = funds;
      el.hudFunds.textContent = String(funds);
    }
    if (el.hudTroops && lastHud.troops !== troops) {
      lastHud.troops = troops;
      el.hudTroops.textContent = String(troops);
    }
    if (el.hudTech && lastHud.tech !== tech) {
      lastHud.tech = tech;
      el.hudTech.textContent = String(tech);
    }
  }

  function updateFpsDisplay(fps) {
    if (!showFps || !el.fpsBadge) return;
    const val = Math.max(0, Math.round(Number(fps) || 0));
    if (val === lastFpsInt) return;
    lastFpsInt = val;
    el.fpsBadge.textContent = `${val} FPS`;
    el.fpsBadge.classList.toggle('mid', val >= 30 && val < 50);
    el.fpsBadge.classList.toggle('low', val < 30);
  }

  // ============================================================================
  // BOTTOM COMMAND DOCK (Reused DOM Nodes — Zero Dropped Taps!)
  // ============================================================================
  function ensureStructNodes() {
    const sWrap = el.dockStructs;
    if (!sWrap || sWrap._built) return;
    sWrap._built = true;
    sWrap._nodes = {};
    sWrap.innerHTML = '';

    for (const s of STRUCTS) {
      const btn = document.createElement('button');
      btn.type = 'button';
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

  function ensureWeaponNodes(isMine) {
    const wWrap = el.dockWeapons;
    if (!wWrap) return;
    const mode = isMine ? 'own' : 'enemy';
    if (wWrap._mode === mode) return;

    wWrap._mode = mode;
    wWrap.innerHTML = '';

    if (isMine) {
      wWrap.className = 'weapon-grid own-grid';
      if (!wWrap._ownBtns) {
        const bRep = document.createElement('button');
        bRep.type = 'button';
        bRep.className = 'own-btn repair';
        bRep.textContent = '🔧 Repair • $80';
        bRep.onclick = () => {
          const cur = game.countries[game.selectedId];
          const p = game.nations[game.playerId];
          if (!cur || !p || cur.owner !== game.playerId || p.funds < 80) return;
          p.funds -= 80;
          for (const s of STRUCTS) {
            cur.structures[s.key].hp = Math.min(
              cur.structures[s.key].maxHp,
              cur.structures[s.key].hp + cur.structures[s.key].maxHp * 0.45
            );
          }
          SFX.tap();
          showToast(`🔧 Repaired ${cur.name}`, '#10b981', cur.id);
          renderDock();
          updateHud();
        };

        const bFort = document.createElement('button');
        bFort.type = 'button';
        bFort.className = 'own-btn fortify';
        bFort.onclick = () => {
          const cur = game.countries[game.selectedId];
          const p = game.nations[game.playerId];
          if (!cur || !p || cur.owner !== game.playerId || p.funds < 120 || cur.fortified >= 3) return;
          p.funds -= 120;
          cur.fortified++;
          for (const s of STRUCTS) {
            cur.structures[s.key].maxHp += 25;
            cur.structures[s.key].hp += 25;
          }
          SFX.capture();
          showToast(`🛡 Fortified ${cur.name}`, '#38bdf8', cur.id);
          renderDock();
          updateHud();
        };

        wWrap._ownBtns = { bRep, bFort };
      }
      wWrap.append(wWrap._ownBtns.bRep, wWrap._ownBtns.bFort);
    } else {
      wWrap.className = 'weapon-grid';
      if (!wWrap._wBtns) {
        wWrap._wBtns = {};
        for (const w of WEAPONS) {
          const btn = document.createElement('button');
          btn.type = 'button';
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
                showToast(`🔓 Unlocked ${w.name}!`, '#38bdf8');
                renderDock();
                updateHud();
              }
              return;
            }
            game.launchAttack(game.playerId, cur.id, w.id, game.manualStruct);
            renderDock();
            updateHud();
          };
          wWrap._wBtns[w.id] = { btn, costEl: btn.querySelector('.w-cost') };
        }
      }
      for (const w of WEAPONS) {
        wWrap.appendChild(wWrap._wBtns[w.id].btn);
      }
    }
  }

  function renderDock() {
    if (!game.selectedId || !game.countries[game.selectedId]) return;
    const c = game.countries[game.selectedId];
    const ow = game.nations[c.owner];
    const pl = game.nations[game.playerId];
    if (!ow || !pl) return;

    const isMine = c.owner === game.playerId;
    const isWar = pl.enemies.has(c.owner);
    const isAlly = pl.allies.has(c.owner);
    const breached = game.isBreached(c);
    const samUp = game.samChance(c) > 0.25;

    if (el.dockColor) {
      el.dockColor.style.background =
        isMine ? '#10b981' : isWar ? '#ef4444' : isAlly ? '#0ea5e9' : `rgb(${ow.color.join(',')})`;
    }
    if (el.dockName) el.dockName.textContent = c.name;
    if (el.dockOwner) el.dockOwner.textContent = c.owner !== c.id ? `(${ow.name})` : '';

    if (el.dockStatus) {
      const hint = resolveTacticalHint(c, isMine, isAlly, breached, samUp);
      el.dockStatus.textContent = hint.text;
      el.dockStatus.className = `badge ${hint.tone}`;
    }

    if (el.dockAllies) {
      const liveAllies = Array.from(ow.allies).filter((id) => game.nations[id]?.alive).length;
      const fractured = game.simTime < c.pactFracturedUntil;
      if (!isMine && liveAllies > 0) {
        el.dockAllies.classList.remove('hidden');
        el.dockAllies.textContent = fractured ? '🕵 SPLIT' : `🛡 ${liveAllies}`;
      } else {
        el.dockAllies.classList.add('hidden');
      }
    }

    if (el.btnDockDiplo) {
      if (!isMine && !isAlly) {
        el.btnDockDiplo.classList.remove('hidden');
        if (isWar) {
          el.btnDockDiplo.textContent = '🕊 $120';
          el.btnDockDiplo.className = 'diplo-btn peace';
          el.btnDockDiplo.disabled = pl.funds < 120;
        } else {
          el.btnDockDiplo.textContent = '🤝 $140';
          el.btnDockDiplo.className = 'diplo-btn';
          el.btnDockDiplo.disabled = pl.funds < 140;
        }
      } else {
        el.btnDockDiplo.classList.add('hidden');
      }
    }

    // Update 4 reused structure meter nodes
    ensureStructNodes();
    if (el.dockStructs?._nodes) {
      for (const s of STRUCTS) {
        const st = c.structures[s.key];
        const pct = Math.max(0, Math.min(100, Math.round((st.hp / st.maxHp) * 100)));
        const jammed = s.key === 'sam' && game.simTime < c.samJammedUntil;
        const locked = game.manualStruct === s.key;
        const fillCol = jammed ? '#38bdf8' : pct <= 20 ? '#ef4444' : pct <= 55 ? '#f59e0b' : '#10b981';
        const node = el.dockStructs._nodes[s.key];
        node.btn.classList.toggle('locked', locked);
        node.pctEl.textContent = jammed ? 'EMP' : `${pct}%`;
        node.pctEl.className = `struct-pct ${jammed ? 'emp' : pct <= 20 ? 'low' : ''}`;
        node.fillEl.style.width = `${pct}%`;
        node.fillEl.style.background = fillCol;
      }
    }

    // Update reused weapon / homeland buttons
    ensureWeaponNodes(isMine);
    if (isMine && el.dockWeapons?._ownBtns) {
      const { bRep, bFort } = el.dockWeapons._ownBtns;
      bRep.disabled = pl.funds < 80;
      bFort.disabled = pl.funds < 120 || c.fortified >= 3;
      bFort.textContent = c.fortified >= 3 ? '🛡 MAX FORTIFIED' : `🛡 Fortify (${c.fortified}/3) • $120`;
    } else if (!isMine && el.dockWeapons?._wBtns) {
      for (const w of WEAPONS) {
        const { btn, costEl } = el.dockWeapons._wBtns[w.id];
        const unlocked = !!pl.unlocked[w.id];
        const orig = game.bestOrigin(game.playerId, c, w.id);
        const inRange = !!(orig && orig.deg <= w.range);
        const canBuy = pl.funds >= w.cost && (!w.troops || pl.troops >= w.troops);
        const canUnlock = !unlocked && pl.tech >= w.tech;
        const isCapture = w.id === 'soldiers' && breached;

        const isRecommended = unlocked && inRange && canBuy && (
          (samUp && (w.id === 'drones' || w.id === 'cyber')) ||
          (!samUp && !breached && (w.id === 'jets' || w.id === 'rocket' || w.id === 'hypersonic'))
        );

        btn.className = `w-btn ${
          isCapture && inRange && canBuy ? 'capture-now'
            : canUnlock ? 'unlockable'
            : isRecommended ? 'recommended'
            : ''
        }`;
        btn.disabled = unlocked ? (!inRange || !canBuy) : !canUnlock;
        costEl.textContent = !unlocked ? (canUnlock ? `🔓 ${w.tech}⚡` : `🔒 ${w.tech}⚡`)
          : (!orig && w.silo) ? 'NO SILO'
          : !inRange ? 'RANGE'
          : isCapture ? 'CAPTURE!'
          : `$${w.cost}`;
      }
    }
  }

  function selectCountry(id) {
    if (!id || !game.countries[id]) {
      closeDock();
      return;
    }
    game.selectedId = id;
    game.manualStruct = null;
    game.textureDirty = true;
    el.commandDock?.classList.remove('hidden');
    renderDock();
  }

  function closeDock() {
    game.selectedId = null;
    game.manualStruct = null;
    game.textureDirty = true;
    el.commandDock?.classList.add('hidden');
  }

  // ============================================================================
  // TOAST, THREAT VIGNETTE, IMPACT FLASH & ACTION CAM UI
  // ============================================================================
  function showToast(msg, color = '#f59e0b', cid = null) {
    if (!el.toastBar) return;
    if (el.toastDot) el.toastDot.style.background = color || '#f59e0b';
    if (el.toastText) el.toastText.textContent = msg;
    el.toastBar.classList.remove('hidden');
    toastTimer = 3.4;
    toastCountryId = cid;
  }

  function tickToast(dt) {
    if (toastTimer <= 0) return;
    toastTimer -= dt;
    if (toastTimer <= 0) {
      toastTimer = 0;
      el.toastBar?.classList.add('hidden');
    }
  }

  function setThreat(proj, text) {
    if (!proj) {
      el.threatBanner?.classList.add('hidden');
      el.dangerVignette?.classList.remove('active');
    } else {
      if (el.threatText) el.threatText.textContent = text || 'INCOMING ROCKET';
      el.threatBanner?.classList.remove('hidden');
      el.dangerVignette?.classList.add('active');
    }
  }

  function triggerImpactFlash(big = false) {
    const flash = el.impactFlash;
    if (!flash) return;
    if (typeof flash.animate === 'function') {
      if (impactAnim) impactAnim.cancel();
      impactAnim = flash.animate(
        [{ opacity: big ? 0.34 : 0.18 }, { opacity: 0 }],
        { duration: big ? 360 : 220, easing: 'ease-out', fill: 'none' }
      );
    } else {
      flash.classList.remove('flash', 'flash-big');
      clearTimeout(impactTimer);
      flash.classList.add(big ? 'flash-big' : 'flash');
      impactTimer = setTimeout(() => flash.classList.remove('flash', 'flash-big'), big ? 400 : 260);
    }
  }

  function enterActionCamUI(proj) {
    const titles = {
      rocket: proj?.wid === 'hypersonic' ? 'HYPERSONIC CAM' : 'ROCKET CAM',
      jet: 'WINGMAN CAM',
      soldiers: 'ASSAULT CAM',
      orbital: proj?.wid === 'cyber' ? 'CYBER CAM' : proj?.wid === 'covert' ? 'COVERT CAM' : 'DRONE CAM'
    };
    if (el.camTitle) el.camTitle.textContent = titles[proj?.camType] || 'ACTION CAM';
    if (el.camTelemetry) el.camTelemetry.textContent = 'LOCKED';
    closeAllModals();
    el.letterboxWrap?.classList.add('active');
    el.camBanner?.classList.remove('hidden');
    el.topHud?.classList.add('faded');
    el.commandDock?.classList.add('faded');
    el.hoverTip?.classList.add('hidden');
  }

  function leaveActionCamUI() {
    el.letterboxWrap?.classList.remove('active');
    el.camBanner?.classList.add('hidden');
    el.topHud?.classList.remove('faded');
    el.commandDock?.classList.remove('faded');
  }

  function setCamTelemetry(text) {
    if (el.camTelemetry && text != null) {
      el.camTelemetry.textContent = String(text);
    }
  }

  // ============================================================================
  // MODALS: COUNTRY SEARCH, ALLIANCES, SETTINGS, END-OF-CAMPAIGN SUMMARY
  // ============================================================================
  function renderSearchList(query = '') {
    if (!el.searchList) return;
    const q = query.trim().toLowerCase();
    el.btnClearSearch?.classList.toggle('hidden', q.length === 0);

    let matches;
    if (!q) {
      matches = sortedCountries;
    } else {
      matches = sortedCountries.filter((c) => {
        const n = game.nations[c.id];
        const bloc = n ? (BLOC_LABELS[n.bloc] || '').toLowerCase() : '';
        const ow = game.nations[c.owner];
        const ownerName = ow ? ow.name.toLowerCase() : '';
        return c.name.toLowerCase().includes(q) || bloc.includes(q) || ownerName.includes(q);
      });
      matches.sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name);
      });
    }

    if (el.searchCount) {
      el.searchCount.textContent = q
        ? `${matches.length} match${matches.length === 1 ? '' : 'es'}`
        : `${matches.length} nations`;
    }

    if (matches.length === 0) {
      el.searchList.innerHTML = `<div class="search-empty">No country found for "${escapeHtml(query)}"</div>`;
      return;
    }

    const pl = game.nations[game.playerId];
    const html = matches.map((c) => {
      const n = game.nations[c.id];
      const ow = game.nations[c.owner];
      const isMine = game.started && c.owner === game.playerId;
      const isWar = game.started && pl?.enemies.has(c.owner);
      const isAlly = game.started && pl?.allies.has(c.owner);
      const dotColor = isMine ? '#10b981'
        : isWar ? '#ef4444'
        : isAlly ? '#0ea5e9'
        : ow ? `rgb(${ow.color.join(',')})` : '#94a3b8';

      const meta = game.started
        ? (isMine ? 'YOURS' : c.owner !== c.id && ow ? ow.name : isWar ? 'AT WAR' : isAlly ? 'ALLY' : BLOC_LABELS[n?.bloc] || '')
        : (BLOC_LABELS[n?.bloc] || 'Non-Aligned');

      return `
        <button type="button" class="search-row" data-cid="${escapeHtml(c.id)}">
          <span class="search-row-left">
            <span class="dock-dot" style="background:${dotColor}"></span>
            <span class="search-row-name">${escapeHtml(c.name)}</span>
          </span>
          <span class="search-row-meta">${escapeHtml(meta)}</span>
        </button>
      `;
    }).join('');

    el.searchList.innerHTML = html;
  }

  function openSearchModal() {
    closeAllModals();
    if (!el.searchModal) return;
    el.searchModal.classList.remove('hidden');
    if (el.searchInput) {
      el.searchInput.value = '';
      renderSearchList('');
      el.searchInput.focus();
    } else {
      renderSearchList('');
    }
  }

  function renderDiploModal() {
    if (!el.diploBody) return;
    const pl = game.nations[game.playerId];
    if (!pl) return;
    const allies = Array.from(pl.allies).filter((id) => game.nations[id]?.alive);
    const enemies = Array.from(pl.enemies).filter((id) => game.nations[id]?.alive);
    const top = Object.values(game.nations)
      .filter((n) => n.alive)
      .map((n) => ({ n, cnt: game.getOwned(n.id).length }))
      .sort((a, b) => b.cnt - a.cnt || b.n.tier - a.n.tier)
      .slice(0, 10);

    el.diploBody.innerHTML = `
      <div class="diplo-grid">
        <div class="diplo-box">
          <h4 style="color:#7dd3fc">🛡 Allies (${allies.length})</h4>
          <div class="diplo-chips">
            ${allies.length
              ? allies.map((id) => `<button type="button" class="diplo-chip" data-nid="${escapeHtml(id)}">${escapeHtml(game.nations[id].name)}</button>`).join('')
              : '<span style="color:#94a3b8">None</span>'}
          </div>
        </div>
        <div class="diplo-box">
          <h4 style="color:#fca5a5">⚔ At War (${enemies.length})</h4>
          <div class="diplo-chips">
            ${enemies.length
              ? enemies.map((id) => `<button type="button" class="diplo-chip" data-nid="${escapeHtml(id)}">${escapeHtml(game.nations[id].name)}</button>`).join('')
              : '<span style="color:#94a3b8">At peace</span>'}
          </div>
        </div>
      </div>
      ${top.map(({ n, cnt }) => `
        <button type="button" class="diplo-row" data-nid="${escapeHtml(n.id)}">
          <strong style="color:${n.id === game.playerId ? '#6ee7b7' : '#fff'}">${escapeHtml(n.name)}</strong>
          <span style="font-family:ui-monospace,monospace;color:#cbd5e1">🗺 ${cnt} • 🛡 ${n.allies.size}</span>
        </button>
      `).join('')}
    `;
  }

  function showEndModal(victory, desc, stats) {
    closeAllModals();
    const s = stats || game.stats || {};
    const captured = s.captured ?? s.territoriesCaptured ?? Math.max(0, game.getOwned(game.playerId).length - 1);
    const strikes = s.strikes ?? s.strikesLaunched ?? s.attacks ?? 0;
    const intercepted = s.intercepted ?? s.missilesIntercepted ?? s.intercepts ?? 0;

    if (el.endIcon) el.endIcon.textContent = victory ? '🏆' : '💥';
    if (el.endTitle) el.endTitle.textContent = victory ? 'WORLD DOMINANCE' : 'DEFEAT';
    if (el.endDesc) el.endDesc.textContent = desc || '';
    if (el.statCaptured) el.statCaptured.textContent = String(captured);
    if (el.statStrikes) el.statStrikes.textContent = String(strikes);
    if (el.statIntercepted) el.statIntercepted.textContent = String(intercepted);

    el.dangerVignette?.classList.remove('active');
    el.threatBanner?.classList.add('hidden');
    el.endModal?.classList.remove('hidden');
  }

  // ============================================================================
  // WIRE EVENTS ONCE
  // ============================================================================
  if (el.btnStartPlay) el.btnStartPlay.onclick = startCampaign;
  if (el.btnStartSearch) el.btnStartSearch.onclick = () => { SFX.tap(); openSearchModal(); };
  if (el.btnSearch) el.btnSearch.onclick = () => { SFX.tap(); openSearchModal(); };
  if (el.btnDockClose) el.btnDockClose.onclick = () => { SFX.tap(); closeDock(); };

  if (el.btnDockDiplo) {
    el.btnDockDiplo.onclick = () => {
      const c = game.countries[game.selectedId];
      if (!c) return;
      const ow = game.nations[c.owner];
      const pl = game.nations[game.playerId];
      if (!ow || !pl || c.owner === game.playerId || pl.allies.has(c.owner)) return;

      if (pl.enemies.has(c.owner)) {
        if (pl.funds < 120) return;
        pl.funds -= 120;
        pl.enemies.delete(c.owner);
        ow.enemies.delete(game.playerId);
        game.textureDirty = true;
        SFX.tap();
        showToast(`🕊 Peace signed with ${ow.name}`, '#38bdf8', c.id);
      } else {
        if (pl.funds < 140) return;
        pl.funds -= 140;
        if (pl.infamy > 65) {
          showToast(`✖ ${ow.name} rejected alliance`, '#f59e0b', c.id);
        } else {
          pl.allies.add(c.owner);
          ow.allies.add(game.playerId);
          game.textureDirty = true;
          SFX.capture();
          showToast(`🤝 Allied with ${ow.name}`, '#10b981', c.id);
        }
      }
      renderDock();
      updateHud();
    };
  }

  if (el.btnSkipCam) {
    el.btnSkipCam.onclick = () => {
      SFX.tap();
      if (callbacks.onLeaveActionCam) callbacks.onLeaveActionCam();
      else leaveActionCamUI();
    };
  }

  if (el.btnTrackThreat) {
    el.btnTrackThreat.onclick = () => {
      if (game.activeThreat && !game.activeThreat.done) {
        SFX.tap();
        if (callbacks.onEnterActionCam) callbacks.onEnterActionCam(game.activeThreat);
        else enterActionCamUI(game.activeThreat);
      }
    };
  }

  if (el.toastBar) {
    el.toastBar.onclick = () => {
      if (toastCountryId && game.countries[toastCountryId]) {
        const c = game.countries[toastCountryId];
        SFX.tap();
        callbacks.onPanTo?.(c.cLat, c.cLon, 1.98);
        if (game.started) selectCountry(c.id);
      }
    };
  }

  if (el.btnFocusHome) {
    el.btnFocusHome.onclick = () => {
      const owned = game.getOwned(game.playerId);
      if (owned.length) {
        SFX.tap();
        callbacks.onPanTo?.(owned[0].cLat, owned[0].cLon, 1.98);
      }
    };
  }

  if (el.btnAlliances) {
    el.btnAlliances.onclick = () => {
      SFX.tap();
      closeAllModals();
      renderDiploModal();
      el.diploModal?.classList.remove('hidden');
    };
  }
  if (el.btnCloseDiplo) el.btnCloseDiplo.onclick = () => { SFX.tap(); el.diploModal?.classList.add('hidden'); };
  if (el.diploModal) {
    el.diploModal.onclick = (e) => {
      if (e.target === el.diploModal) el.diploModal.classList.add('hidden');
    };
  }
  if (el.diploBody) {
    el.diploBody.onclick = (e) => {
      const btn = e.target.closest('[data-nid]');
      if (!btn) return;
      const nid = btn.getAttribute('data-nid');
      const owned = game.getOwned(nid);
      const target = owned[0] || game.countries[nid];
      if (!target) return;
      SFX.tap();
      el.diploModal?.classList.add('hidden');
      callbacks.onPanTo?.(target.cLat, target.cLon, 1.98);
      if (game.started) selectCountry(target.id);
    };
  }

  if (el.btnSpeed) {
    el.btnSpeed.onclick = () => {
      SFX.tap();
      game.speed = game.speed === 1 ? 2 : game.speed === 2 ? 0 : 1;
      el.btnSpeed.textContent = game.speed === 0 ? '⏸' : `${game.speed}x`;
    };
  }

  // Settings Popover Controls
  if (el.btnSettings) {
    el.btnSettings.onclick = () => {
      SFX.tap();
      const willOpen = el.settingsModal?.classList.contains('hidden');
      closeAllModals();
      if (willOpen && el.settingsModal) {
        syncSettingsUI();
        el.settingsModal.classList.remove('hidden');
        el.btnSettings.classList.add('active');
      }
    };
  }
  if (el.btnCloseSettings) {
    el.btnCloseSettings.onclick = () => {
      SFX.tap();
      el.settingsModal?.classList.add('hidden');
      el.btnSettings?.classList.remove('active');
    };
  }
  if (el.settingsModal) {
    el.settingsModal.onclick = (e) => {
      if (e.target === el.settingsModal) {
        el.settingsModal.classList.add('hidden');
        el.btnSettings?.classList.remove('active');
      }
    };
  }

  if (el.btnQualSmooth) {
    el.btnQualSmooth.onclick = () => {
      if (qualityMode === 'smooth') return;
      qualityMode = 'smooth';
      SFX.tap();
      syncQualityButtons();
      callbacks.onQualityChange?.('smooth');
      showToast('⚡ Graphics: Smooth (60 FPS)', '#10b981');
    };
  }
  if (el.btnQualHigh) {
    el.btnQualHigh.onclick = () => {
      if (qualityMode === 'high') return;
      qualityMode = 'high';
      SFX.tap();
      syncQualityButtons();
      callbacks.onQualityChange?.('high');
      showToast('✨ Graphics: Ultra', '#38bdf8');
    };
  }

  if (el.btnCamToggle) {
    el.btnCamToggle.onclick = () => {
      SFX.tap();
      game.actionCamsOn = !game.actionCamsOn;
      syncSettingsUI();
    };
  }

  if (el.btnSound) {
    el.btnSound.onclick = () => {
      SFX.toggle();
      if (SFX.enabled) SFX.tap();
      syncSettingsUI();
    };
  }

  if (el.btnFpsToggle) {
    el.btnFpsToggle.onclick = () => {
      SFX.tap();
      showFps = !showFps;
      lastFpsInt = -1;
      el.fpsBadge?.classList.toggle('hidden', !showFps);
      syncSettingsUI();
      callbacks.onShowFpsChange?.(showFps);
    };
  }

  if (el.btnSettingsSearch) {
    el.btnSettingsSearch.onclick = () => {
      SFX.tap();
      openSearchModal();
    };
  }

  // Country Search Modal Controls
  if (el.btnCloseSearch) {
    el.btnCloseSearch.onclick = () => {
      SFX.tap();
      el.searchModal?.classList.add('hidden');
    };
  }
  if (el.searchModal) {
    el.searchModal.onclick = (e) => {
      if (e.target === el.searchModal) el.searchModal.classList.add('hidden');
    };
  }
  if (el.searchInput) {
    el.searchInput.oninput = () => renderSearchList(el.searchInput.value);
  }
  if (el.btnClearSearch) {
    el.btnClearSearch.onclick = () => {
      if (!el.searchInput) return;
      el.searchInput.value = '';
      renderSearchList('');
      el.searchInput.focus();
    };
  }
  if (el.searchList) {
    el.searchList.onclick = (e) => {
      const row = e.target.closest('[data-cid]');
      if (!row) return;
      const cid = row.getAttribute('data-cid');
      const c = game.countries[cid];
      if (!c) return;
      SFX.tap();
      el.searchModal?.classList.add('hidden');
      if (!game.started) {
        selectStartNation(cid, true);
      } else {
        selectCountry(cid);
        callbacks.onPanTo?.(c.cLat, c.cLon, 1.98);
      }
    };
  }

  if (el.btnRestart) el.btnRestart.onclick = () => location.reload();

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (el.searchModal && !el.searchModal.classList.contains('hidden')) {
      el.searchModal.classList.add('hidden');
    } else if (el.settingsModal && !el.settingsModal.classList.contains('hidden')) {
      el.settingsModal.classList.add('hidden');
      el.btnSettings?.classList.remove('active');
    } else if (el.diploModal && !el.diploModal.classList.contains('hidden')) {
      el.diploModal.classList.add('hidden');
    }
  });

  // Initial sync
  buildQuickPicksOnce();
  syncSettingsUI();

  return {
    updateHud,
    renderDock,
    selectStartNation,
    startCampaign,
    selectCountry,
    closeDock,
    showToast,
    setThreat,
    enterActionCamUI,
    leaveActionCamUI,
    setCamTelemetry,
    showEndModal,
    triggerImpactFlash,
    updateFpsDisplay,
    tickToast
  };
}
