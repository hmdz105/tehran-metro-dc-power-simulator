// =========================================================================
// UI Controls, Step/Play Controller, Cab Buttons, Faults & Keyboard Bindings
// =========================================================================
import { RELAY_IDS, STEP_RELAY_DELAY, MCB_QUICK_CONTROLS } from '../state/constants.js';
import { state, createInitialBreakers, isRelayContactClosed, clearCircuitNodes, resetAllGlows, updateRelayGlowEffects } from '../state/store.js';
import { steps } from '../simulation/steps.js';
import { triggerFlybackIfDropped } from '../simulation/solver.js';
import { renderVisuals } from '../renderer/visualRenderer.js';
import { setCamera, zoomBy, toggleAutoFocus } from './camera.js';

export function updateStepAndPlayUI() {
  const st = steps[state.currentStep];
  const total = steps.length;
  const num = state.currentStep + 1;

  const hdrBadge = document.getElementById('hdr-step-badge');
  if (hdrBadge) hdrBadge.textContent = state.mode === 'live' ? 'LIVE' : `Step ${num}/${total}`;

  const counterLbl = document.getElementById('step-counter-label');
  if (counterLbl) counterLbl.textContent = `${num} / ${total}`;

  const modeBadge = document.getElementById('mode-indicator-badge');
  if (modeBadge) {
    modeBadge.textContent = state.mode === 'live' ? 'LIVE PLAY MODE' : 'STEP-BY-STEP MODE';
    modeBadge.style.color = state.mode === 'live' ? '#34d399' : '#67e8f9';
  }

  const sel = document.getElementById('step-selector');
  if (sel) sel.value = String(state.currentStep);

  const pathBox = document.getElementById('step-path-box');
  if (pathBox) pathBox.textContent = st.pathLabel;
  const tEn = document.getElementById('step-title-en');
  if (tEn) tEn.textContent = st.titleEn;
  const dEn = document.getElementById('step-desc-en');
  if (dEn) dEn.textContent = st.descEn;
  const tFa = document.getElementById('step-title-fa');
  if (tFa) tFa.textContent = st.titleFa;
  const dFa = document.getElementById('step-desc-fa');
  if (dFa) dFa.textContent = st.descFa;

  const isLive = state.mode === 'live';
  const hdrPlayBtn = document.getElementById('hdr-play-btn');
  const hdrPlayIcon = document.getElementById('hdr-play-icon');
  const hdrPlayLbl = document.getElementById('hdr-play-label');
  if (hdrPlayBtn && hdrPlayIcon && hdrPlayLbl) {
    hdrPlayIcon.textContent = isLive ? '⏸' : '▶';
    hdrPlayLbl.textContent = isLive ? 'Pause' : 'Play';
    hdrPlayBtn.className = isLive ? 'btn btn-amber' : 'btn btn-emerald';
    hdrPlayBtn.style.padding = '5px 9px';
  }

  const drawerPlay = document.getElementById('drawer-play-btn');
  if (drawerPlay) {
    drawerPlay.textContent = isLive ? '⏸ Pause Live' : '▶ Play Live';
    drawerPlay.className = isLive ? 'btn btn-amber' : 'btn btn-emerald';
  }

  const cleanPlay = document.getElementById('clean-play-btn');
  if (cleanPlay) {
    cleanPlay.textContent = isLive ? '⏸' : '▶';
    cleanPlay.className = isLive ? 'icon-pill-btn amber font-mono-tech' : 'icon-pill-btn emerald font-mono-tech';
  }
}

export function goToStep(index) {
  state.mode = 'step';
  state.currentStep = Math.max(0, Math.min(steps.length - 1, index));
  state.stepElapsed = 0;
  state.stepTimerElapsed = 0;
  state.stepPostTimerElapsed = 0;

  // Baseline from completed previous step so ONLY changing relays trigger sequential glow!
  resetAllGlows();
  clearCircuitNodes();
  if (state.currentStep > 0) {
    steps[state.currentStep - 1].apply(STEP_RELAY_DELAY);
  }
  state.prevCoils = { ...state.coils };
  state.prevTimedContacts = {
    KC3: state.contactStates.KC3 || state.kc3Timer > 0,
    KC4: state.contactStates.KC4 || state.kc4Timer > 0
  };

  const beforeCoils = { ...state.coils };
  steps[state.currentStep].apply(0);
  triggerFlybackIfDropped(beforeCoils, state.coils);
  updateRelayGlowEffects(0.001);

  if (state.autoCamera && steps[state.currentStep].camera) {
    setCamera(steps[state.currentStep].camera);
  }
  updateStepAndPlayUI();
  renderVisuals();
}

export function nextStep() {
  goToStep((state.currentStep + 1) % steps.length);
}

export function prevStep() {
  goToStep((state.currentStep - 1 + steps.length) % steps.length);
}

export function togglePlayPause() {
  if (state.mode === 'step') {
    state.mode = 'live';
    state.sbtPressed = false;
    state.fbtPressed = false;
  } else {
    state.mode = 'step';
  }
  updateStepAndPlayUI();
}

export function pressSBT() {
  if (state.mode !== 'live') {
    state.mode = 'live';
    updateStepAndPlayUI();
  }
  state.sbtPressed = true;
}

export function releaseSBT() {
  state.sbtPressed = false;
}

export function pressFBT() {
  if (state.mode !== 'live') {
    state.mode = 'live';
    updateStepAndPlayUI();
  }
  state.fbtPressed = true;
}

export function releaseFBT() {
  state.fbtPressed = false;
}

export function toggle750V(val) {
  state.has750V = val;
  if (state.mode === 'step') {
    steps[state.currentStep].apply(state.stepElapsed);
    renderVisuals();
  }
}

export function toggleAcm1Fault(val) {
  state.acm1Fault = val;
  if (state.mode === 'step') {
    steps[state.currentStep].apply(state.stepElapsed);
    renderVisuals();
  }
}

export function setTimerSpeed(spd) {
  state.timeScale = spd;
  const b1 = document.getElementById('spd-1x');
  const b5 = document.getElementById('spd-5x');
  if (b1) b1.className = spd === 1 ? 'btn btn-cyan' : 'btn';
  if (b5) b5.className = spd === 5 ? 'btn btn-cyan' : 'btn';
}

export function buildMcbControlGrid() {
  const grid = document.getElementById('mcb-control-grid');
  if (!grid) return;
  grid.innerHTML = '';
  MCB_QUICK_CONTROLS.forEach(k => {
    const closed = !!state.breakers[k.id];
    const btn = document.createElement('button');
    btn.className = `mcb-btn font-mono-tech ${closed ? 'closed' : 'open'}`;
    btn.innerHTML = `<span>${k.id} ${closed ? 'ON' : 'OFF'}</span><span style="font-size:9px;opacity:0.8;">${k.sub}</span>`;
    btn.addEventListener('click', () => toggleBreaker(k.id));
    grid.appendChild(btn);
  });
}

export function toggleBreaker(id) {
  state.breakers[id] = !state.breakers[id];
  buildMcbControlGrid();
  if (state.mode === 'step') {
    steps[state.currentStep].apply(state.stepElapsed);
  }
  renderVisuals();
}

function getNormalActuated(id) {
  if (id === 'KC3') return !!(state.contactStates.KC3 || state.kc3Timer > 0);
  if (id === 'KC4') return !!(state.contactStates.KC4 || state.kc4Timer > 0);
  return !!state.contactStates[id];
}

export function isContactPhysicallyClosed(id) {
  return isRelayContactClosed(id);
}

/**
 * Sets a contactor physically CLOSED or OPEN:
 * - If STUCK (contactFault=true): updates the stuck position directly.
 * - If UNSTUCK (contactFault=false): flips contactInverted (default NO <-> NC)
 *   so the contact immediately takes the requested Close/Open position while
 *   continuing to respond inversely to its coil!
 */
export function setContactPosition(id, wantClosed) {
  const f = state.relayFaults[id];
  if (!f) return;
  const isNc = id === 'KC5' || id === 'KC6';

  if (f.contactFault) {
    f.contactStuckState = isNc ? !wantClosed : !!wantClosed;
    state.contactStates[id] = !!f.contactStuckState;
    state.contactPendingTimers[id] = 0;
  } else {
    const normalAct = getNormalActuated(id);
    const normalClosed = isNc ? !normalAct : normalAct;
    f.contactInverted = (normalClosed !== !!wantClosed);
  }

  buildRelayFaultGrid();
  if (state.mode === 'step') {
    steps[state.currentStep].apply(state.stepElapsed);
  }
  renderVisuals();
}

export function toggleContactStuck(id) {
  const f = state.relayFaults[id];
  if (!f) return;
  const isNc = id === 'KC5' || id === 'KC6';

  if (!f.contactFault) {
    // Freeze in exact current physical position
    const curClosed = isRelayContactClosed(id);
    f.contactStuckState = isNc ? !curClosed : curClosed;
    f.contactFault = true;
    state.contactStates[id] = !!f.contactStuckState;
    state.contactPendingTimers[id] = 0;
  } else {
    f.contactFault = false;
  }

  buildRelayFaultGrid();
  if (state.mode === 'step') {
    steps[state.currentStep].apply(state.stepElapsed);
  }
  renderVisuals();
}

export function setContactFaultMode(id, mode) {
  const f = state.relayFaults[id];
  if (!f) return;
  const isNc = id === 'KC5' || id === 'KC6';

  if (mode === 'normal') {
    f.contactFault = false;
    f.contactInverted = false;
  } else if (mode === 'stuck-current') {
    const curClosed = isRelayContactClosed(id);
    f.contactStuckState = isNc ? !curClosed : curClosed;
    f.contactFault = true;
    state.contactPendingTimers[id] = 0;
  } else if (mode === 'toggle-stuck') {
    const nextClosed = !isRelayContactClosed(id);
    f.contactStuckState = isNc ? !nextClosed : nextClosed;
    f.contactFault = true;
    state.contactPendingTimers[id] = 0;
  } else if (mode === 'stuck-on') {
    f.contactStuckState = !isNc;
    f.contactFault = true;
    state.contactPendingTimers[id] = 0;
  } else if (mode === 'stuck-off') {
    f.contactStuckState = isNc;
    f.contactFault = true;
    state.contactPendingTimers[id] = 0;
  }

  if (f.contactFault) {
    state.contactStates[id] = !!f.contactStuckState;
  }
  buildRelayFaultGrid();
  if (state.mode === 'step') {
    steps[state.currentStep].apply(state.stepElapsed);
  }
  renderVisuals();
}

let activeFaultMenuEl = null;

export function closeContactFaultMenu() {
  if (activeFaultMenuEl && activeFaultMenuEl.parentNode) {
    activeFaultMenuEl.parentNode.removeChild(activeFaultMenuEl);
  }
  activeFaultMenuEl = null;
}

export function openContactFaultMenu(id, clientX, clientY) {
  closeContactFaultMenu();
  const f = state.relayFaults[id];
  if (!f) return;

  const isDefaultNc = id === 'KC5' || id === 'KC6';
  const effNc = f.contactInverted ? !isDefaultNc : isDefaultNc;
  const roleTag = effNc ? (f.contactInverted ? 'NC*' : 'NC') : (f.contactInverted ? 'NO*' : (id === 'KC3' || id === 'KC4' ? '30s NO' : (id.startsWith('KM') ? 'MAIN NO' : 'NO')));
  const physClosed = isRelayContactClosed(id);
  const isStuck = !!f.contactFault;

  const menu = document.createElement('div');
  menu.id = 'contact-fault-menu';
  menu.className = 'contact-fault-menu font-mono-tech';
  menu.addEventListener('click', (e) => e.stopPropagation());

  const hdr = document.createElement('div');
  hdr.className = 'cfm-header';
  hdr.innerHTML = `<span>${id} <small>(${roleTag})</small></span><span style="display:inline-flex;align-items:center;gap:5px;"><span class="cfm-pill ${isStuck ? 'fault' : (physClosed ? 'on' : 'off')}">${physClosed ? 'CLOSED' : 'OPEN'}</span><button type="button" class="cfm-close" title="Close">✕</button></span>`;
  hdr.querySelector('.cfm-close').addEventListener('click', closeContactFaultMenu);
  menu.appendChild(hdr);

  const btnClose = document.createElement('button');
  btnClose.className = `cfm-btn font-mono-tech${physClosed ? ' cfm-active' : ''}`;
  btnClose.textContent = '1- Close';
  btnClose.title = isStuck ? `Set ${id} stuck CLOSED` : `Close ${id} contactor (inverts default NO/NC if needed)`;
  btnClose.addEventListener('click', () => {
    setContactPosition(id, true);
    openContactFaultMenu(id, clientX, clientY);
  });
  menu.appendChild(btnClose);

  const btnOpen = document.createElement('button');
  btnOpen.className = `cfm-btn font-mono-tech${!physClosed ? ' cfm-active' : ''}`;
  btnOpen.textContent = '2- Open';
  btnOpen.title = isStuck ? `Set ${id} stuck OPEN` : `Open ${id} contactor (inverts default NO/NC if needed)`;
  btnOpen.addEventListener('click', () => {
    setContactPosition(id, false);
    openContactFaultMenu(id, clientX, clientY);
  });
  menu.appendChild(btnOpen);

  const btnStuck = document.createElement('button');
  btnStuck.className = `cfm-btn font-mono-tech ${isStuck ? 'cfm-state-unstuck' : 'cfm-state-stuck'}`;
  btnStuck.textContent = isStuck ? '3- 🔓 Unstuck' : '3- 🔒 Stuck';
  btnStuck.title = isStuck ? `Click to UNSTUCK ${id} (resume coil control)` : `Click to STUCK ${id} in its current position`;
  btnStuck.addEventListener('click', () => {
    toggleContactStuck(id);
    openContactFaultMenu(id, clientX, clientY);
  });
  menu.appendChild(btnStuck);

  document.body.appendChild(menu);
  activeFaultMenuEl = menu;

  // Position near pointer and clamp within viewport
  const pad = 10;
  const rect = menu.getBoundingClientRect();
  let left = clientX + 12;
  let top = clientY + 12;
  if (left + rect.width > window.innerWidth - pad) left = Math.max(pad, clientX - rect.width - 12);
  if (top + rect.height > window.innerHeight - pad) top = Math.max(pad, window.innerHeight - rect.height - pad);
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

export function buildRelayFaultGrid() {
  const grid = document.getElementById('relay-fault-grid');
  if (!grid) return;
  grid.innerHTML = '';
  let anyFault = false;

  RELAY_IDS.forEach(id => {
    const f = state.relayFaults[id];
    const isDefaultNc = id === 'KC5' || id === 'KC6';
    const effNc = f.contactInverted ? !isDefaultNc : isDefaultNc;
    const physClosed = isRelayContactClosed(id);
    if (f.coilFault || f.contactFault || f.contactInverted) anyFault = true;

    const cell = document.createElement('div');
    cell.className = 'relay-fault-cell font-mono-tech';

    const hdr = document.createElement('div');
    hdr.className = 'relay-fault-hdr';
    const roleTag = effNc ? (f.contactInverted ? 'NC*' : 'NC') : (f.contactInverted ? 'NO*' : (id === 'KC3' || id === 'KC4' ? '30s' : (id.startsWith('KM') ? 'MAIN' : 'NO')));
    hdr.innerHTML = `<span>${id} <span style="font-size:9px;color:${f.contactInverted ? '#38bdf8' : '#64748b'};">${roleTag}</span></span><span id="rf-live-${id}" class="rf-live-pill ${f.contactFault ? 'fault' : (physClosed ? 'on' : 'off')}">${physClosed ? 'CLOSED' : 'OPEN'}</span>`;
    cell.appendChild(hdr);

    const topRow = document.createElement('div');
    topRow.className = 'relay-fault-btns';

    const coilBtn = document.createElement('button');
    coilBtn.className = `rf-btn font-mono-tech${f.coilFault ? ' coil-fault' : ''}`;
    coilBtn.textContent = f.coilFault ? 'Coil FAULT' : 'Coil OK';
    coilBtn.title = `Toggle ${id} coil open fault (unresponsive to current)`;
    coilBtn.addEventListener('click', () => toggleCoilFault(id));
    topRow.appendChild(coilBtn);

    const stuckBtn = document.createElement('button');
    stuckBtn.className = `rf-btn font-mono-tech ${f.contactFault ? 'state-unstuck' : 'state-stuck'}`;
    stuckBtn.textContent = f.contactFault ? '🔓 Unstuck' : '🔒 Stuck';
    stuckBtn.title = f.contactFault ? `Click to UNSTUCK ${id}` : `Click to STUCK ${id} in current position`;
    stuckBtn.addEventListener('click', () => toggleContactStuck(id));
    topRow.appendChild(stuckBtn);

    cell.appendChild(topRow);

    const contactRow = document.createElement('div');
    contactRow.className = 'relay-fault-btns';

    const closeBtn = document.createElement('button');
    closeBtn.className = `rf-btn font-mono-tech${physClosed ? ' active-pos' : ''}`;
    closeBtn.textContent = 'Close';
    closeBtn.title = f.contactFault ? `Set ${id} stuck CLOSED` : `Close ${id} (changes default NO/NC if needed)`;
    closeBtn.addEventListener('click', () => setContactPosition(id, true));
    contactRow.appendChild(closeBtn);

    const openBtn = document.createElement('button');
    openBtn.className = `rf-btn font-mono-tech${!physClosed ? ' active-pos' : ''}`;
    openBtn.textContent = 'Open';
    openBtn.title = f.contactFault ? `Set ${id} stuck OPEN` : `Open ${id} (changes default NO/NC if needed)`;
    openBtn.addEventListener('click', () => setContactPosition(id, false));
    contactRow.appendChild(openBtn);

    cell.appendChild(contactRow);
    grid.appendChild(cell);
  });

  const clearBtn = document.getElementById('btn-clear-relay-faults');
  if (clearBtn) clearBtn.style.display = anyFault ? 'inline-flex' : 'none';
}

export function toggleCoilFault(id) {
  const f = state.relayFaults[id];
  if (!f) return;
  f.coilFault = !f.coilFault;
  if (f.coilFault) {
    state.coils[id] = false;
  }
  buildRelayFaultGrid();
  if (state.mode === 'step') {
    steps[state.currentStep].apply(state.stepElapsed);
  }
  renderVisuals();
}

export function toggleContactFault(id, event = null) {
  const f = state.relayFaults[id];
  if (!f) return;
  if (event && event.shiftKey) {
    setContactFaultMode(id, 'toggle-stuck');
    return;
  }
  if (event && typeof event.clientX === 'number') {
    openContactFaultMenu(id, event.clientX, event.clientY);
    return;
  }
  setContactFaultMode(id, f.contactFault ? 'normal' : 'stuck-current');
}

export function clearAllRelayFaults() {
  closeContactFaultMenu();
  RELAY_IDS.forEach(id => {
    state.relayFaults[id].coilFault = false;
    state.relayFaults[id].contactFault = false;
    state.relayFaults[id].contactStuckState = false;
    state.relayFaults[id].contactInverted = false;
  });
  buildRelayFaultGrid();
  if (state.mode === 'step') {
    steps[state.currentStep].apply(state.stepElapsed);
  }
  renderVisuals();
}

export function resetAllElectrical() {
  closeContactFaultMenu();
  // Restore all relays (coils & contactors) to default NO/NC and unstuck
  RELAY_IDS.forEach(id => {
    state.relayFaults[id].coilFault = false;
    state.relayFaults[id].contactFault = false;
    state.relayFaults[id].contactStuckState = false;
    state.relayFaults[id].contactInverted = false;
  });
  // Restore all QF circuit breakers to default CLOSED state
  Object.assign(state.breakers, createInitialBreakers());
  // Move simulation to Step 1 (preserves custom labels & label positions)
  goToStep(0);
  buildMcbControlGrid();
  buildRelayFaultGrid();
  renderVisuals();
}

export function toggleControlDrawer(forceOpen) {
  state.drawerOpen = typeof forceOpen === 'boolean' ? forceOpen : !state.drawerOpen;
  const drawer = document.getElementById('control-drawer');
  const floatTab = document.getElementById('floating-drawer-tab');
  const hdrLbl = document.getElementById('hdr-drawer-label');

  if (drawer) drawer.classList.toggle('collapsed', !state.drawerOpen);
  if (floatTab) floatTab.style.display = (!state.drawerOpen && !state.cleanView) ? 'inline-flex' : 'none';
  if (hdrLbl) hdrLbl.textContent = state.drawerOpen ? 'Hide Panel ▶' : '◀ Show Panel';
}

export function toggleCleanView(forceState) {
  state.cleanView = typeof forceState === 'boolean' ? forceState : !state.cleanView;
  const header = document.getElementById('main-header');
  const camBar = document.getElementById('camera-toolbar');
  const legend = document.getElementById('legend-overlay');
  const floatTab = document.getElementById('floating-drawer-tab');
  const cleanBar = document.getElementById('clean-mode-floating-bar');

  if (state.cleanView) {
    toggleControlDrawer(false);
    if (header) header.classList.add('hidden');
    if (camBar) camBar.classList.add('hidden');
    if (legend) legend.classList.add('hidden');
    if (floatTab) floatTab.style.display = 'none';
    if (cleanBar) cleanBar.style.display = 'flex';
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  } else {
    if (header) header.classList.remove('hidden');
    if (camBar) camBar.classList.remove('hidden');
    if (legend) legend.classList.remove('hidden');
    if (cleanBar) cleanBar.style.display = 'none';
    toggleControlDrawer(true);
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }
}

export function populateStepSelector() {
  const sel = document.getElementById('step-selector');
  if (!sel) return;
  sel.innerHTML = '';
  steps.forEach((s, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = s.shortLabel;
    sel.appendChild(opt);
  });
}

export function bindUIEvents() {
  // Action buttons (header, drawer, clean floating bar)
  document.querySelectorAll('[data-action]').forEach(btn => {
    const action = btn.getAttribute('data-action');
    btn.addEventListener('click', () => {
      switch (action) {
        case 'prev-step': prevStep(); break;
        case 'next-step': nextStep(); break;
        case 'toggle-play': togglePlayPause(); break;
        case 'enter-clean-view': toggleCleanView(true); break;
        case 'exit-clean-view': toggleCleanView(false); break;
        case 'toggle-drawer': toggleControlDrawer(); break;
        case 'open-drawer': toggleControlDrawer(true); break;
        case 'close-drawer': toggleControlDrawer(false); break;
        case 'toggle-autofocus': toggleAutoFocus(); break;
        case 'reset-all': resetAllElectrical(); break;
        default: break;
      }
    });
  });

  // Camera presets
  document.querySelectorAll('[data-camera]').forEach(btn => {
    const preset = btn.getAttribute('data-camera');
    btn.addEventListener('click', () => setCamera(preset));
  });

  // Zoom controls
  document.querySelectorAll('[data-zoom]').forEach(btn => {
    const factor = parseFloat(btn.getAttribute('data-zoom'));
    btn.addEventListener('click', () => zoomBy(factor));
  });

  // Timer speed buttons
  document.querySelectorAll('[data-speed]').forEach(btn => {
    const spd = parseInt(btn.getAttribute('data-speed'), 10);
    btn.addEventListener('click', () => setTimerSpeed(spd));
  });

  // Step selector dropdown
  const stepSel = document.getElementById('step-selector');
  if (stepSel) {
    stepSel.addEventListener('change', (e) => goToStep(parseInt(e.target.value, 10)));
  }

  // Checkboxes
  const chkAutoCam = document.getElementById('chk-autocam');
  if (chkAutoCam) {
    chkAutoCam.addEventListener('change', (e) => toggleAutoFocus(e.target.checked));
  }
  const chk750v = document.getElementById('chk-750v');
  if (chk750v) {
    chk750v.addEventListener('change', (e) => toggle750V(e.target.checked));
  }
  const chkAcm1Fault = document.getElementById('chk-acm1-fault');
  if (chkAcm1Fault) {
    chkAcm1Fault.addEventListener('change', (e) => toggleAcm1Fault(e.target.checked));
  }
  const btnClearRelayFaults = document.getElementById('btn-clear-relay-faults');
  if (btnClearRelayFaults) {
    btnClearRelayFaults.addEventListener('click', clearAllRelayFaults);
  }

  // Cab pushbuttons (SBT & FBT)
  const btnSbt = document.getElementById('btn-sbt');
  if (btnSbt) {
    btnSbt.addEventListener('mousedown', pressSBT);
    btnSbt.addEventListener('mouseup', releaseSBT);
    btnSbt.addEventListener('mouseleave', releaseSBT);
    btnSbt.addEventListener('touchstart', (e) => { e.preventDefault(); pressSBT(); }, { passive: false });
    btnSbt.addEventListener('touchend', releaseSBT);
  }
  const btnFbt = document.getElementById('btn-fbt');
  if (btnFbt) {
    btnFbt.addEventListener('mousedown', pressFBT);
    btnFbt.addEventListener('mouseup', releaseFBT);
    btnFbt.addEventListener('mouseleave', releaseFBT);
    btnFbt.addEventListener('touchstart', (e) => { e.preventDefault(); pressFBT(); }, { passive: false });
    btnFbt.addEventListener('touchend', releaseFBT);
  }

  // Fullscreen exit sync
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && state.cleanView) {
      toggleCleanView(false);
    }
  });

  // Dismiss floating contactor fault menu on outside click
  document.addEventListener('click', () => closeContactFaultMenu());

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeContactFaultMenu(); return; }
    if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); nextStep(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prevStep(); }
    else if (e.key === ' ') { e.preventDefault(); togglePlayPause(); }
    else if (e.key === 'h' || e.key === 'H' || e.key === 'f' || e.key === 'F') { e.preventDefault(); toggleCleanView(); }
    else if (e.key === 'l' || e.key === 'L') { e.preventDefault(); toggleAutoFocus(); }
  });
}
