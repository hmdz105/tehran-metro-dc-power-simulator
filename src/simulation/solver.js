// =========================================================================
// SECTION 3: ELECTRICAL SOLVER ENGINE (STEP MODE & REAL-TIME LIVE MODE)
// =========================================================================
import { RELAY_IDS, STEP_RELAY_DELAY } from '../state/constants.js';
import { state, resolveCoilState, resolveContactState, updateRelayGlowEffects } from '../state/store.js';
import { steps } from './steps.js';

export function triggerFlybackIfDropped(prev, curr) {
  if (prev.KM1 && !curr.KM1) state.flybackFlash.VDB3 = 1.0;
  if (prev.KM2 && !curr.KM2) state.flybackFlash.VDB4 = 1.0;
  if (prev.KC1 && !curr.KC1) state.flybackFlash.VDB5 = 1.0;
  if (prev.KC2 && !curr.KC2) state.flybackFlash.VDB6 = 1.0;
  if (prev.KC3 && !curr.KC3) state.flybackFlash.VDB7 = 1.0;
  if (prev.KC4 && !curr.KC4) state.flybackFlash.VDB8 = 1.0;
  if (prev.KC5 && !curr.KC5) state.flybackFlash.VDB13 = 1.0;
  if (prev.KC6 && !curr.KC6) state.flybackFlash.VDB14 = 1.0;
}

export function evaluateCircuit(dt) {
  if (state.mode === 'step') {
    state.stepElapsed += dt;
    if (state.currentStep === 8 && state.stepElapsed >= STEP_RELAY_DELAY) {
      if (state.stepTimerElapsed < 30.0) {
        state.stepTimerElapsed = Math.min(30.0, state.stepTimerElapsed + dt * state.timeScale);
      } else {
        state.stepPostTimerElapsed += dt;
      }
    }
    const prevCoils = { ...state.coils };
    steps[state.currentStep].apply(state.stepElapsed);
    triggerFlybackIfDropped(prevCoils, state.coils);
    updateRelayGlowEffects(dt);
    Object.keys(state.flybackFlash).forEach(k => {
      if (state.flybackFlash[k] > 0) state.flybackFlash[k] = Math.max(0, state.flybackFlash[k] - dt * 1.4);
    });
    return;
  }

  // ---- LIVE PLAY MODE (REAL-TIME CONTINUOUS PHYSICS) ----
  const b = state.breakers;
  const c = state.coils;
  const ct = state.contactStates;
  const rf = state.relayFaults;
  const prevCoils = { ...c };

  // 1. Battery Standby Path (101/111 -> QF1/2 -> 102/112 -> QF3/4 -> 105/115 -> VDB9/10 -> Bus 121)
  const w101 = true;
  const w111 = true;
  const w102 = b.QF1;
  const w112 = b.QF2;
  const w105 = w102 && b.QF3;
  const w115 = w112 && b.QF4;
  const w121 = w105 || w115;

  // 2. Mechanical actuation delay (~1.0s) between each relay coil and its physical contactor
  RELAY_IDS.forEach(id => {
    if (rf[id] && rf[id].contactFault) {
      // Contactor is mechanically stuck in its faulted position; coil cannot move it
      ct[id] = !!rf[id].contactStuckState;
      state.contactPendingTimers[id] = 0;
    } else if (ct[id] !== c[id]) {
      state.contactPendingTimers[id] += dt;
      if (state.contactPendingTimers[id] >= state.contactDelaySec) {
        ct[id] = c[id];
        state.contactPendingTimers[id] = 0;
      }
    } else {
      state.contactPendingTimers[id] = 0;
    }
  });

  // 3. SBT -> Bus 122, FBT -> Bus 123 (uses current Bus 110 potential)
  const w122 = w121 && state.sbtPressed;
  const w123 = state.nodes.w110 && state.fbtPressed;

  // 4. Shutdown Coils KC5 & KC6
  c.KC5 = resolveCoilState('KC5', w123);
  c.KC6 = resolveCoilState('KC6', w123);

  // 5. Self-Latching Loops (121 -> KC1/KC2 NO -> 106/116 -> KC5/KC6 NC -> 106a/116a -> VDB11/12)
  const w106 = w121 && ct.KC1;
  const w116 = w121 && ct.KC2;
  const w106a = w106 && !ct.KC5;
  const w116a = w116 && !ct.KC6;

  c.KC1 = resolveCoilState('KC1', w122 || w106a);
  c.KC2 = resolveCoilState('KC2', w122 || w116a);

  // 6. Off-Delay Timers KC3 & KC4 (30s countdown once coils de-energize)
  c.KC3 = resolveCoilState('KC3', w106a);
  c.KC4 = resolveCoilState('KC4', w116a);

  if (c.KC3) {
    state.kc3Timer = 30.0;
  } else if (state.kc3Timer > 0) {
    state.kc3Timer = Math.max(0, state.kc3Timer - dt * state.timeScale);
  }

  if (c.KC4) {
    state.kc4Timer = 30.0;
  } else if (state.kc4Timer > 0) {
    state.kc4Timer = Math.max(0, state.kc4Timer - dt * state.timeScale);
  }

  const kc3ContactClosed = resolveContactState('KC3', ct.KC3 || (state.kc3Timer > 0));
  const kc4ContactClosed = resolveContactState('KC4', ct.KC4 || (state.kc4Timer > 0));

  // 7. Main Contactor Coils KM1 & KM2 via Wires 107 & 117
  const w107 = w121 && kc3ContactClosed;
  const w117 = w121 && kc4ContactClosed;
  c.KM1 = resolveCoilState('KM1', w107);
  c.KM2 = resolveCoilState('KM2', w117);

  // 8. DX89 -> MVB -> VCU 5s Software Shutdown Sequence
  const wPB01 = w121 && ct.KC1;
  const trainStillPowered = ct.KM1 || ct.KM2;
  if (!wPB01 && trainStillPowered && (state.kc3Timer > 0 || state.kc4Timer > 0 || state.dx89ShutdownRequested)) {
    state.dx89ShutdownRequested = true;
    state.vcuShutdownElapsed = Math.min(30.0, state.vcuShutdownElapsed + dt * state.timeScale);
    if (state.vcuShutdownElapsed >= 5.0) {
      state.vcuAcmShutdown = true;
    }
  } else {
    state.dx89ShutdownRequested = false;
    state.vcuShutdownElapsed = 0;
    state.vcuAcmShutdown = false;
  }

  // 9. Main Power Path: 102/112 -> KM1/KM2 -> 103a/113a -> ACM1/2 (B+ internal link) -> 103/113 -> VDB1/2 -> Bus 110
  const batFeed1 = w102 && ct.KM1;
  const batFeed2 = w112 && ct.KM2;
  const bus110FromBat = (batFeed1 && !state.acm1Fault) || batFeed2;

  // Lines 124/125 remain energized as long as Bus 110 (via 103/113) is live, even after VCU stops ACMs at 5s
  const w124 = bus110FromBat && b.QF24;
  const w125 = bus110FromBat && b.QF25;

  // ACMs shut down via VCU command at 5s before KM1/KM2 cut battery power at 30s
  state.acm1Running = w124 && state.has750V && !state.acm1Fault && !state.vcuAcmShutdown;
  state.acm2Running = w125 && state.has750V && !state.vcuAcmShutdown;

  const w110 = bus110FromBat || state.acm1Running || state.acm2Running;

  // Reverse Battery Charging (Note 5: VDB1 & VDB9 block cross-charging if ACM1 faults)
  state.acm1ChargingGB1 = state.acm1Running && ct.KM1 && b.QF1;
  state.acm2ChargingGB2 = state.acm2Running && ct.KM2 && b.QF2;

  const w103a = batFeed1 || state.acm1ChargingGB1;
  const w113a = batFeed2 || state.acm2ChargingGB2;
  const w103 = (batFeed1 && !state.acm1Fault) || state.acm1Running;
  const w113 = batFeed2 || state.acm2Running;

  // 10. Cab Voltmeter PVL1 & DCCP1 (110V -> 24V)
  const w110b = w110 && b.QF5;
  const w209 = w110 && b.QF17;
  const w24v = w209;
  state.pvl1Voltage = w110b ? ((state.acm1Running || state.acm2Running) ? 114.5 : 110.0) : 0.0;

  // Store computed nodes
  state.nodes = {
    w101, w102, w105, w111, w112, w115,
    w121, w122, w123,
    w106, w106a, w107,
    w116, w116a, w117,
    w103a, w113a, w103, w113,
    w110, w124, w125, w110b, w209, w24v, wPB01
  };

  // Trigger flyback diode flashes & sequential Red/Blue glow effects
  triggerFlybackIfDropped(prevCoils, c);
  updateRelayGlowEffects(dt);
  Object.keys(state.flybackFlash).forEach(k => {
    if (state.flybackFlash[k] > 0) state.flybackFlash[k] = Math.max(0, state.flybackFlash[k] - dt * 1.4);
  });
}
