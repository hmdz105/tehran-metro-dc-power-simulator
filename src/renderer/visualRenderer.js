// =========================================================================
// SECTION 5: LIVE VISUAL RENDERER (WIRES, COILS, CONTACTORS, TELEMETRY)
// =========================================================================
import { RELAY_IDS } from '../state/constants.js';
import { state, isRelayContactClosed } from '../state/store.js';
import { schematicVisuals } from '../schematic/registry.js';

const CONTACT_TO_RELAY = {
  KC1_latch: 'KC1',
  KC1_aux_pb01: 'KC1',
  KC2_aux_pb02: 'KC2',
  KC2_latch: 'KC2',
  KC5_nc: 'KC5',
  KC6_nc: 'KC6',
  KC3_timed: 'KC3',
  KC4_timed: 'KC4',
  KM1_main: 'KM1',
  KM2_main: 'KM2'
};

export function renderVisuals() {
  const {
    wireElements,
    mcbVisuals,
    diodeVisuals,
    contactVisuals,
    coilVisuals,
    sbtVisual,
    fbtVisual,
    sys1Cfg,
    sys2Cfg,
    pvlSvgVisual,
    dccpSvgVisual,
    cab24LoadBoxes
  } = schematicVisuals;

  // 1. Update Wires (Static Voltage Color vs Animated Current Flow)
  for (let i = 0; i < wireElements.length; i++) {
    const w = wireElements[i];
    const energized = !!w.evalFn();
    const flowing = w.flowFn ? !!w.flowFn() : energized;
    if (energized) {
      const col = w.colorFn();
      if (flowing) {
        const rev = w.reverseFn ? !!w.reverseFn() : false;
        w.base.setAttribute('stroke', w.isGround ? '#64748b' : col);
        w.base.setAttribute('opacity', w.isGround ? '0.65' : '0.42');
        w.flow.setAttribute('stroke', col);
        w.flow.setAttribute('visibility', 'visible');
        w.flow.setAttribute('class', rev ? 'wire-flow-rev' : 'wire-flow');
      } else {
        // Open-circuit energized branch: static voltage potential only, ZERO current animation
        w.base.setAttribute('stroke', w.isGround ? '#475569' : col);
        w.base.setAttribute('opacity', w.isGround ? '1' : '0.88');
        w.flow.setAttribute('visibility', 'hidden');
      }
    } else {
      w.base.setAttribute('stroke', w.isGround ? '#475569' : '#334155');
      w.base.setAttribute('opacity', '1');
      w.flow.setAttribute('visibility', 'hidden');
    }
  }

  // 2. Update MCB Visuals
  for (const [id, vis] of Object.entries(mcbVisuals)) {
    const closed = !!state.breakers[id];
    if (vis.orientation === 'horizontal') {
      vis.blade.setAttribute('x2', closed ? '40' : '34');
      vis.blade.setAttribute('y2', closed ? '0' : '-12');
    } else {
      vis.blade.setAttribute('x2', closed ? '0' : '11');
      vis.blade.setAttribute('y2', closed ? '18' : '13');
      if (vis.blade2) {
        vis.blade2.setAttribute('x2', closed ? String(vis.poleDx) : String(vis.poleDx + 11));
        vis.blade2.setAttribute('y2', closed ? '18' : '13');
        vis.blade2.setAttribute('stroke', closed ? '#34d399' : '#f87171');
      }
    }
    vis.blade.setAttribute('stroke', closed ? '#34d399' : '#f87171');
    vis.badge.setAttribute('fill', closed ? '#e2e8f0' : '#fca5a5');
  }

  // 3. Update Relay Coils + Momentary Red (ON) & Blue (OFF) Glow + Coil Faults
  for (const id of RELAY_IDS) {
    const vis = coilVisuals[id];
    if (!vis) continue;
    const on = !!state.coils[id];
    const glow = state.coilGlow[id];
    const coilFault = !!(state.relayFaults && state.relayFaults[id] && state.relayFaults[id].coilFault);

    if (coilFault) {
      vis.box.removeAttribute('filter');
      vis.box.setAttribute('stroke', '#ef4444');
      vis.box.setAttribute('stroke-dasharray', '4 2');
      vis.box.setAttribute('fill', 'rgba(239, 68, 68, 0.22)');
      vis.txt.setAttribute('fill', '#fca5a5');
      if (vis.faultBadge) vis.faultBadge.setAttribute('visibility', 'visible');
    } else {
      vis.box.removeAttribute('stroke-dasharray');
      if (vis.faultBadge) vis.faultBadge.setAttribute('visibility', 'hidden');
      if (glow && glow.type === 'on') {
        vis.box.setAttribute('stroke', '#ef4444');
        vis.box.setAttribute('fill', 'rgba(239, 68, 68, 0.28)');
        vis.box.setAttribute('filter', 'url(#glow-red)');
        vis.txt.setAttribute('fill', '#fecaca');
      } else if (glow && glow.type === 'off') {
        vis.box.setAttribute('stroke', '#3b82f6');
        vis.box.setAttribute('fill', 'rgba(59, 130, 246, 0.28)');
        vis.box.setAttribute('filter', 'url(#glow-blue)');
        vis.txt.setAttribute('fill', '#bfdbfe');
      } else {
        vis.box.removeAttribute('filter');
        vis.box.setAttribute('stroke', on ? '#f59e0b' : '#64748b');
        vis.box.setAttribute('fill', on ? 'rgba(245, 158, 11, 0.18)' : '#0f172a');
        vis.txt.setAttribute('fill', on ? '#fde68a' : '#e2e8f0');
      }
    }
  }

  // 4. Update Relay Contactors + Delayed Red (ON) & Blue (OFF) Glow + Stuck / Inverted Indicators
  const ct = state.contactStates;
  const rf = state.relayFaults || {};
  const contactClosedMap = {
    KC1_latch: isRelayContactClosed('KC1'),
    KC1_aux_pb01: isRelayContactClosed('KC1'),
    KC2_aux_pb02: isRelayContactClosed('KC2'),
    KC2_latch: isRelayContactClosed('KC2'),
    KC5_nc: isRelayContactClosed('KC5'),
    KC6_nc: isRelayContactClosed('KC6'),
    KC3_timed: isRelayContactClosed('KC3'),
    KC4_timed: isRelayContactClosed('KC4'),
    KM1_main: isRelayContactClosed('KM1'),
    KM2_main: isRelayContactClosed('KM2')
  };

  for (const [cid, vis] of Object.entries(contactVisuals)) {
    const isClosed = !!contactClosedMap[cid];
    const rId = CONTACT_TO_RELAY[cid];
    const glow = state.contactGlow[rId];
    const contactFault = !!(rf[rId] && rf[rId].contactFault);
    const contactInverted = !contactFault && !!(rf[rId] && rf[rId].contactInverted);

    if (vis.orientation === 'horizontal') {
      vis.blade.setAttribute('x2', isClosed ? '18' : '14');
      vis.blade.setAttribute('y2', isClosed ? '0' : '-13');
    } else {
      // Vertical contactors (including KC5 & KC6 NC): swing wide open to (13, -15) when open!
      vis.blade.setAttribute('x2', isClosed ? (vis.type === 'NC' ? '-3' : '0') : '13');
      vis.blade.setAttribute('y2', isClosed ? '-18' : '-15');
    }

    if (vis.isTimed && vis.timerTxt) {
      const tVal = (cid === 'KC3_timed') ? state.kc3Timer : state.kc4Timer;
      if (tVal > 0 && !state.coils[rId]) {
        const elapsed = Math.min(30, Math.max(0, 30 - tVal));
        vis.timerTxt.textContent = `${elapsed.toFixed(1)}s / 30s`;
        vis.timerTxt.setAttribute('fill', '#fbbf24');
      } else {
        vis.timerTxt.textContent = tVal > 0 ? '30.0s RDY' : '0.0s';
        vis.timerTxt.setAttribute('fill', tVal > 0 ? '#38bdf8' : '#64748b');
      }
    }

    if (contactFault) {
      vis.blade.setAttribute('stroke', '#ef4444');
      vis.blade.removeAttribute('filter');
      vis.aura.setAttribute('fill', 'rgba(239, 68, 68, 0.16)');
      vis.aura.setAttribute('stroke', '#ef4444');
      vis.aura.setAttribute('stroke-dasharray', '4 2');
      vis.aura.setAttribute('opacity', '1');
      vis.labelEl.setAttribute('fill', '#fca5a5');
      if (vis.faultBadge) {
        vis.faultBadge.textContent = isClosed ? 'STUCK ON' : 'STUCK OFF';
        vis.faultBadge.setAttribute('fill', '#f87171');
        vis.faultBadge.setAttribute('visibility', 'visible');
      }
    } else if (contactInverted) {
      vis.blade.setAttribute('stroke', isClosed ? '#34d399' : '#38bdf8');
      vis.blade.removeAttribute('filter');
      vis.aura.setAttribute('fill', 'rgba(56, 189, 248, 0.12)');
      vis.aura.setAttribute('stroke', '#38bdf8');
      vis.aura.setAttribute('stroke-dasharray', '3 2');
      vis.aura.setAttribute('opacity', '1');
      vis.labelEl.setAttribute('fill', '#7dd3fc');
      if (vis.faultBadge) {
        const isDefaultNc = rId === 'KC5' || rId === 'KC6';
        vis.faultBadge.textContent = isDefaultNc ? 'NO (INV)' : 'NC (INV)';
        vis.faultBadge.setAttribute('fill', '#38bdf8');
        vis.faultBadge.setAttribute('visibility', 'visible');
      }
    } else {
      vis.aura.removeAttribute('stroke-dasharray');
      if (vis.faultBadge) vis.faultBadge.setAttribute('visibility', 'hidden');
      if (glow && glow.type === 'on') {
        vis.blade.setAttribute('stroke', '#ef4444');
        vis.blade.setAttribute('filter', 'url(#glow-red)');
        vis.aura.setAttribute('fill', 'rgba(239, 68, 68, 0.25)');
        vis.aura.setAttribute('stroke', '#f87171');
        vis.aura.setAttribute('opacity', '1');
        vis.labelEl.setAttribute('fill', '#fca5a5');
      } else if (glow && glow.type === 'off') {
        vis.blade.setAttribute('stroke', '#3b82f6');
        vis.blade.setAttribute('filter', 'url(#glow-blue)');
        vis.aura.setAttribute('fill', 'rgba(59, 130, 246, 0.25)');
        vis.aura.setAttribute('stroke', '#60a5fa');
        vis.aura.setAttribute('opacity', '1');
        vis.labelEl.setAttribute('fill', '#93c5fd');
      } else {
        vis.blade.setAttribute('stroke', isClosed ? '#34d399' : '#94a3b8');
        vis.blade.removeAttribute('filter');
        vis.aura.setAttribute('opacity', '0');
        vis.labelEl.setAttribute('fill', isClosed ? '#6ee7b7' : '#cbd5e1');
      }
    }
  }

  // Sync live physical contact state pills in the Relay Faults drawer
  for (let i = 0; i < RELAY_IDS.length; i++) {
    const rId = RELAY_IDS[i];
    const pill = document.getElementById(`rf-live-${rId}`);
    if (!pill) continue;
    const faulted = !!(rf[rId] && rf[rId].contactFault);
    const physClosed = isRelayContactClosed(rId);
    pill.textContent = physClosed ? 'CLOSED' : 'OPEN';
    pill.className = `rf-live-pill ${faulted ? 'fault' : (physClosed ? 'on' : 'off')}`;
  }

  // 5. Update Flyback Diodes (Note 4)
  for (const [vid, flash] of Object.entries(state.flybackFlash)) {
    const dVis = diodeVisuals[vid];
    if (!dVis) continue;
    if (flash > 0.05) {
      dVis.body.setAttribute('fill', '#22d3ee');
      dVis.body.setAttribute('stroke', '#67e8f9');
      dVis.body.setAttribute('filter', 'url(#glow-cyan)');
    } else {
      dVis.body.setAttribute('fill', '#1e293b');
      dVis.body.setAttribute('stroke', '#94a3b8');
      dVis.body.removeAttribute('filter');
    }
  }

  // 6. Update SBT & FBT Pushbutton Plungers
  if (sbtVisual) {
    const xOff = state.sbtPressed ? 3 : 11;
    sbtVisual.bar.setAttribute('x1', xOff);
    sbtVisual.bar.setAttribute('x2', xOff);
    sbtVisual.cap.setAttribute('x', xOff);
  }
  if (fbtVisual) {
    const xOff = state.fbtPressed ? 3 : 11;
    fbtVisual.bar.setAttribute('x1', xOff);
    fbtVisual.bar.setAttribute('x2', xOff);
    fbtVisual.cap.setAttribute('x', xOff);
  }

  // 7. Update ACM1, ACM2 & Battery Charging Badges
  [
    { cfg: sys1Cfg, run: state.acm1Running, fault: state.acm1Fault, chg: state.acm1ChargingGB1, pwr: state.nodes.w110 && state.breakers.QF24 },
    { cfg: sys2Cfg, run: state.acm2Running, fault: false, chg: state.acm2ChargingGB2, pwr: state.nodes.w110 && state.breakers.QF25 }
  ].forEach(item => {
    if (!item.cfg) return;
    if (item.cfg.batChargeEl) {
      item.cfg.batChargeEl.setAttribute('visibility', item.chg ? 'visible' : 'hidden');
    }
    if (item.fault) {
      item.cfg.acmBoxEl.setAttribute('stroke', '#ef4444');
      item.cfg.acmStatusEl.setAttribute('fill', '#f87171');
      item.cfg.acmStatusEl.textContent = 'ISOLATED / FAULT';
    } else if (state.vcuAcmShutdown && item.pwr) {
      item.cfg.acmBoxEl.setAttribute('stroke', '#f59e0b');
      item.cfg.acmStatusEl.setAttribute('fill', '#fbbf24');
      item.cfg.acmStatusEl.textContent = 'VCU SW OFF (5s)';
    } else if (item.run) {
      item.cfg.acmBoxEl.setAttribute('stroke', '#10b981');
      item.cfg.acmStatusEl.setAttribute('fill', '#34d399');
      item.cfg.acmStatusEl.textContent = item.chg ? `LVR ON · CHG ${item.cfg.w103aNum}` : 'LVR ON · 110.0V';
    } else {
      item.cfg.acmBoxEl.setAttribute('stroke', '#475569');
      item.cfg.acmStatusEl.setAttribute('fill', '#64748b');
      item.cfg.acmStatusEl.textContent = 'DCU/A · LVR: OFF';
    }
  });

  // 8. Update DX89 & VCU Boxes
  if (sys1Cfg && sys1Cfg.dxBoxEl) {
    const dxOn = state.dx89ShutdownRequested;
    const pb1 = !!state.nodes.wPB01;
    const pb2 = !!state.nodes.wPB02;
    const anyPb = pb1 || pb2;
    const bothPb = pb1 && pb2;
    sys1Cfg.dxBoxEl.setAttribute('stroke', dxOn ? '#22d3ee' : (bothPb ? '#10b981' : (anyPb ? '#f59e0b' : '#0284c7')));
    sys1Cfg.dxStatusEl.setAttribute('fill', dxOn ? '#67e8f9' : (bothPb ? '#34d399' : (anyPb ? '#fbbf24' : '#94a3b8')));
    sys1Cfg.dxStatusEl.textContent = dxOn
      ? 'SHUTDOWN REQ!'
      : `PB01:${pb1 ? 'ON' : 'OFF'} · PB02:${pb2 ? 'ON' : 'OFF'}`;

    sys1Cfg.vcuBoxEl.setAttribute('stroke', dxOn ? '#22d3ee' : '#334155');
    sys1Cfg.vcuStatusEl.setAttribute('fill', state.vcuAcmShutdown ? '#fbbf24' : (dxOn ? '#67e8f9' : '#64748b'));
    sys1Cfg.vcuStatusEl.textContent = state.vcuAcmShutdown
      ? 'ACMs STOPPED BY VCU (5s)'
      : (dxOn ? `MVB SHUTDOWN (${state.vcuShutdownElapsed.toFixed(1)}s)` : 'STANDBY / NORMAL');
  }

  // 9. Update PVL1, DCCP1 & 24VDC Cab Load Boxes
  if (pvlSvgVisual) {
    const v = state.pvl1Voltage;
    pvlSvgVisual.readout.textContent = `${v.toFixed(1)}V`;
    pvlSvgVisual.readout.setAttribute('fill', v > 107.5 ? '#34d399' : (v > 0 ? '#fbbf24' : '#94a3b8'));
    pvlSvgVisual.circle.setAttribute('stroke', v > 107.5 ? '#10b981' : (v > 0 ? '#f59e0b' : '#475569'));
  }
  if (dccpSvgVisual) {
    const on24 = state.nodes.w24v;
    dccpSvgVisual.box.setAttribute('stroke', on24 ? '#a855f7' : '#475569');
    dccpSvgVisual.status.setAttribute('fill', on24 ? '#d8b4fe' : '#64748b');
    dccpSvgVisual.status.textContent = on24 ? '24VDC: ACTIVE' : '24VDC: OFF';
  }
  if (cab24LoadBoxes) {
    cab24LoadBoxes.forEach(item => {
      const active = state.nodes.w24v && state.breakers[item.id];
      item.box.setAttribute('stroke', active ? '#a855f7' : '#475569');
      item.box.setAttribute('fill', active ? 'rgba(168, 85, 247, 0.14)' : '#0f172a');
    });
  }

  // 10. Update Header & Side Telemetry Readouts
  const hdrPvl = document.getElementById('hdr-pvl1');
  if (hdrPvl) {
    hdrPvl.textContent = `${state.pvl1Voltage.toFixed(1)}V`;
    hdrPvl.style.color = state.pvl1Voltage > 107.5 ? '#34d399' : (state.pvl1Voltage > 0 ? '#fbbf24' : '#94a3b8');
  }
  const telePvl = document.getElementById('tele-pvl1');
  if (telePvl) {
    const src = state.pvl1Voltage > 107.5 ? ' (ACM)' : (state.pvl1Voltage > 0 ? ' (BAT)' : '');
    telePvl.textContent = `${state.pvl1Voltage.toFixed(1)}V${src}`;
    telePvl.style.color = state.pvl1Voltage > 107.5 ? '#34d399' : (state.pvl1Voltage > 0 ? '#fbbf24' : '#94a3b8');
  }
  const teleDccp = document.getElementById('tele-dccp1');
  if (teleDccp) {
    teleDccp.textContent = state.nodes.w24v ? '24.0 VDC ON' : 'OFF (0V)';
    teleDccp.style.color = state.nodes.w24v ? '#c084fc' : '#94a3b8';
  }
  const teleTimer = document.getElementById('tele-timer');
  if (teleTimer) {
    const tMax = Math.max(state.kc3Timer, state.kc4Timer);
    if (tMax > 0 && !state.coils.KC3) {
      const elp = Math.min(30, Math.max(0, 30 - tMax));
      teleTimer.textContent = `${elp.toFixed(1)}s / 30s`;
      teleTimer.style.color = '#fbbf24';
    } else {
      teleTimer.textContent = tMax > 0 ? '30.0s ARMED' : '0.0 s';
      teleTimer.style.color = tMax > 0 ? '#38bdf8' : '#94a3b8';
    }
  }
  const teleDx = document.getElementById('tele-dx89');
  if (teleDx) {
    const pb1 = !!state.nodes.wPB01;
    const pb2 = !!state.nodes.wPB02;
    if (state.vcuAcmShutdown) {
      teleDx.textContent = 'VCU STOPPED ACMs';
      teleDx.style.color = '#fbbf24';
    } else if (state.dx89ShutdownRequested) {
      teleDx.textContent = 'MVB SHUTDOWN';
      teleDx.style.color = '#22d3ee';
    } else if (pb1 && pb2) {
      teleDx.textContent = 'PB01 & PB02 ON';
      teleDx.style.color = '#34d399';
    } else if (pb1 || pb2) {
      teleDx.textContent = pb1 ? 'PB01 ON · PB02 OFF' : 'PB01 OFF · PB02 ON';
      teleDx.style.color = '#fbbf24';
    } else {
      teleDx.textContent = 'STANDBY';
      teleDx.style.color = '#94a3b8';
    }
  }
  const teleAcm1 = document.getElementById('tele-acm1');
  if (teleAcm1) {
    teleAcm1.textContent = state.acm1Fault ? 'FAULT/ISOL' : (state.vcuAcmShutdown ? 'VCU SW OFF' : (state.acm1ChargingGB1 ? 'RUN · CHG GB1' : (state.acm1Running ? 'RUNNING' : 'OFF')));
    teleAcm1.style.color = state.acm1Fault ? '#f87171' : (state.vcuAcmShutdown ? '#fbbf24' : (state.acm1Running ? '#34d399' : '#94a3b8'));
  }
  const teleAcm2 = document.getElementById('tele-acm2');
  if (teleAcm2) {
    teleAcm2.textContent = state.vcuAcmShutdown ? 'VCU SW OFF' : (state.acm2ChargingGB2 ? 'RUN · CHG GB2' : (state.acm2Running ? 'RUNNING' : 'OFF'));
    teleAcm2.style.color = state.vcuAcmShutdown ? '#fbbf24' : (state.acm2Running ? '#34d399' : '#94a3b8');
  }
}
