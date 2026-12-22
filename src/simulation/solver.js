// =========================================================================
// SECTION 3: ELECTRICAL SOLVER ENGINE (STEP MODE & REAL-TIME LIVE MODE)
//   Live mode solves the full DKZ11A Sh.12 DC electrical network topology
//   (KCL/KVL/Ohm's law + piecewise-linear diodes) via dkz11aCircuit.js.
// =========================================================================
import { RELAY_IDS, STEP_RELAY_DELAY } from '../state/constants.js';
import { state, resolveContactState, isRelayContactClosed, updateRelayGlowEffects } from '../state/store.js';
import { steps } from './steps.js';
import { DKZ_COIL_FLYBACK_MAP, solveDkz11aTopology, solveDkz11aStepSnapshot } from './dkz11aCircuit.js';

export function triggerFlybackIfDropped(prev, curr) {
  for (let i = 0; i < RELAY_IDS.length; i++) {
    const id = RELAY_IDS[i];
    if (prev[id] && !curr[id]) {
      const vdb = DKZ_COIL_FLYBACK_MAP[id];
      if (vdb) state.flybackFlash[vdb] = 1.0;
    }
  }
}

function solveStepElectricalSnapshot() {
  const ct = state.contactStates;
  const kc3TimedClosed = resolveContactState('KC3', ct.KC3 || (state.kc3Timer > 0));
  const kc4TimedClosed = resolveContactState('KC4', ct.KC4 || (state.kc4Timer > 0));
  const snapshot = solveDkz11aStepSnapshot({
    breakers: state.breakers,
    contacts: ct,
    kc3TimedClosed,
    kc4TimedClosed,
    sbtPressed: state.sbtPressed,
    fbtPressed: state.fbtPressed,
    relayFaults: state.relayFaults,
    acm1Fault: state.acm1Fault,
    acm1Enabled: state.acm1Running,
    acm2Enabled: state.acm2Running,
    dccp1Enabled: state.nodes.w24v,
    coilMask: state.coils
  });
  state.nodeVoltages = snapshot.nodeVoltages;
  state.branchCurrents = snapshot.branchCurrents;
  state.diodeStates = snapshot.diodeStates;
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
    solveStepElectricalSnapshot();
    triggerFlybackIfDropped(prevCoils, state.coils);
    updateRelayGlowEffects(dt);
    Object.keys(state.flybackFlash).forEach(k => {
      if (state.flybackFlash[k] > 0) state.flybackFlash[k] = Math.max(0, state.flybackFlash[k] - dt * 1.4);
    });
    return;
  }

  // ---- LIVE PLAY MODE (TOPOLOGY-BASED DC CIRCUIT SOLVER) ----
  const c = state.coils;
  const ct = state.contactStates;
  const rf = state.relayFaults;
  const prevCoils = { ...c };

  // 1. Mechanical actuation delay (~1.0s) between each relay coil and its physical contactor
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

  // 2. Resolve KC3/KC4 off-delay timed contact states from current timer + mechanical state
  const kc3TimedClosed = resolveContactState('KC3', ct.KC3 || (state.kc3Timer > 0));
  const kc4TimedClosed = resolveContactState('KC4', ct.KC4 || (state.kc4Timer > 0));

  // 3. Solve the DKZ11A Sh.12 DC electrical network (nodal voltages, branch currents, diodes, coils)
  const runTopologySolve = () => solveDkz11aTopology({
    breakers: state.breakers,
    contacts: ct,
    kc3TimedClosed,
    kc4TimedClosed,
    sbtPressed: state.sbtPressed,
    fbtPressed: state.fbtPressed,
    relayFaults: rf,
    acm1Fault: state.acm1Fault,
    has750V: state.has750V,
    vcuAcmShutdown: state.vcuAcmShutdown
  });

  let solved = runTopologySolve();

  // 4. Update relay coil states from solved coil currents
  for (let i = 0; i < RELAY_IDS.length; i++) {
    const id = RELAY_IDS[i];
    c[id] = solved.coils[id];
  }

  // 5. Off-Delay Timers KC3 & KC4 (30s countdown once coils de-energize)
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

  // 6. DX89 -> MVB -> VCU 5s Software Shutdown Sequence (triggers ONLY when BOTH PB01 and PB02 are OFF)
  const prevVcuShutdown = state.vcuAcmShutdown;
  const bothPbOff = !solved.nodes.wPB01 && !solved.nodes.wPB02;
  const trainStillPowered = isRelayContactClosed('KM1') || isRelayContactClosed('KM2');
  if (bothPbOff && trainStillPowered && (state.kc3Timer > 0 || state.kc4Timer > 0 || state.dx89ShutdownRequested)) {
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

  // If VCU software shutdown toggled this tick, re-solve so ACMs & voltages reflect it immediately
  if (state.vcuAcmShutdown !== prevVcuShutdown) {
    solved = runTopologySolve();
    for (let i = 0; i < RELAY_IDS.length; i++) {
      const id = RELAY_IDS[i];
      c[id] = solved.coils[id];
    }
  }

  // 7. Store solved electrical state & telemetry
  state.nodes = solved.nodes;
  state.nodeVoltages = solved.nodeVoltages;
  state.branchCurrents = solved.branchCurrents;
  state.diodeStates = solved.diodeStates;
  state.acm1Running = solved.acm1Running;
  state.acm2Running = solved.acm2Running;
  state.acm1ChargingGB1 = solved.acm1ChargingGB1;
  state.acm2ChargingGB2 = solved.acm2ChargingGB2;
  state.pvl1Voltage = solved.pvl1Voltage;

  // 8. Trigger flyback diode flashes & sequential Red/Blue glow effects
  triggerFlybackIfDropped(prevCoils, c);
  updateRelayGlowEffects(dt);
  Object.keys(state.flybackFlash).forEach(k => {
    if (state.flybackFlash[k] > 0) state.flybackFlash[k] = Math.max(0, state.flybackFlash[k] - dt * 1.4);
  });
}
