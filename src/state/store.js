// =========================================================================
// SECTION 1: STATE, RELAY GLOW & SEQUENTIAL ACTUATION ENGINE
// =========================================================================
import { RELAY_IDS, STEP_RELAY_DELAY } from './constants.js';

export function createInitialBreakers() {
  return {
    QF1: true, QF2: true, QF3: true, QF4: true,
    QF5: true, QF17: true, QF24: true, QF25: true,
    // M1/M2
    M1_QF10: true, M1_QF11: true, M1_QF15: true, M1_QF12: true, M1_QF36: true,
    M1_QF20: true, M1_QF21: true, M1_QF23: true, M1_QF29: true, M1_QF30: true, M1_QF33: true, M1_QF35: true,
    // Ma
    MA_QF10: true, MA_QF11: true, MA_QF15: true, MA_QF12: true, MA_QF36: true,
    MA_QF20: true, MA_QF21: true, MA_QF22: true, MA_QF23: true, MA_QF29: true, MA_QF30: true, MA_QF33: true, MA_QF35: true,
    // T1/T2
    T_QF10: true, T_QF11: true, T_QF15: true, T_QF16: true, T_QF36: true,
    T_QF20: true, T_QF21: true, T_QF22: true, T_QF23: true, T_QF33: true, T_QF35: true, T_QF12: true,
    // Mc1/Mc2 110VDC
    MC_QF8: true, MC_QF9: true, MC_QF10: true, MC_QF11: true, MC_QF12: true, MC_QF13: true, MC_QF14: true, MC_QF15: true,
    MC_QF18: true, MC_QF19: true, MC_QF20: true, MC_QF21: true, MC_QF23: true, MC_QF26: true, MC_QF27: true, MC_QF28: true,
    MC_QF29: true, MC_QF30: true, MC_QF31: true, MC_QF32: true, MC_QF33: true, MC_QF35: true, MC_QF36: true,
    // Mc1/Mc2 24VDC (DCCP1 authentic 5 loads)
    QF241: true, QF242: true, QF243: true, QF244: true, QF245: true
  };
}

export function createInitialRelayFaults() {
  const map = {};
  RELAY_IDS.forEach(id => {
    map[id] = { coilFault: false, contactFault: false, contactStuckState: false, contactInverted: false };
  });
  return map;
}

export function createInitialState() {
  return {
    mode: 'step',            // 'step' | 'live'
    currentStep: 0,          // 0 .. 8 (9 sequential stages)
    stepElapsed: 0,          // seconds elapsed inside current step
    stepTimerElapsed: 0,     // 0..30s off-delay countdown progress inside Step 9
    stepPostTimerElapsed: 0, // real seconds elapsed after 30s expiration in Step 9 (for 1s KM1/KM2 delay)
    autoCamera: false,
    cleanView: false,
    drawerOpen: true,

    // Driver inputs & system conditions
    sbtPressed: false,
    fbtPressed: false,
    has750V: true,
    acm1Fault: false,
    timeScale: 1,

    // Relay coils (electrical energization)
    coils: {
      KC1: false, KC2: false,
      KC3: false, KC4: false,
      KM1: false, KM2: false,
      KC5: false, KC6: false
    },
    // Previous coils for edge detection (glow & flyback triggers)
    prevCoils: {
      KC1: false, KC2: false,
      KC3: false, KC4: false,
      KM1: false, KM2: false,
      KC5: false, KC6: false
    },
    // Physical contactor states (actuate ~1.0s after coil)
    contactStates: {
      KC1: false, KC2: false,
      KC3: false, KC4: false,
      KM1: false, KM2: false,
      KC5: false, KC6: false
    },
    // Live-mode mechanical delay timers per relay
    contactPendingTimers: {
      KC1: 0, KC2: 0,
      KC3: 0, KC4: 0,
      KM1: 0, KM2: 0,
      KC5: 0, KC6: 0
    },
    contactDelaySec: 1.0,

    // User-injected relay faults (coil open/unresponsive, contactor mechanically stuck)
    relayFaults: createInitialRelayFaults(),

    // Off-delay timers KC3 & KC4 (30s) and VCU 5s software shutdown tracking
    kc3Timer: 0,
    kc4Timer: 0,
    prevTimedContacts: { KC3: false, KC4: false },
    dx89ShutdownRequested: false,
    vcuShutdownElapsed: 0,
    vcuAcmShutdown: false,

    // ACM & Battery Charging status
    acm1Running: false,
    acm2Running: false,
    acm1ChargingGB1: false,
    acm2ChargingGB2: false,
    pvl1Voltage: 0.0,

    // Momentary Red (ON) & Blue (OFF) Glow State
    coilGlow: {
      KC1: { type: null, timer: 0 }, KC2: { type: null, timer: 0 },
      KC3: { type: null, timer: 0 }, KC4: { type: null, timer: 0 },
      KM1: { type: null, timer: 0 }, KM2: { type: null, timer: 0 },
      KC5: { type: null, timer: 0 }, KC6: { type: null, timer: 0 }
    },
    contactGlow: {
      KC1: { type: null, timer: 0, delay: 0, queuedType: null },
      KC2: { type: null, timer: 0, delay: 0, queuedType: null },
      KC3: { type: null, timer: 0, delay: 0, queuedType: null },
      KC4: { type: null, timer: 0, delay: 0, queuedType: null },
      KM1: { type: null, timer: 0, delay: 0, queuedType: null },
      KM2: { type: null, timer: 0, delay: 0, queuedType: null },
      KC5: { type: null, timer: 0, delay: 0, queuedType: null },
      KC6: { type: null, timer: 0, delay: 0, queuedType: null }
    },
    // Flyback diode flash timers (Note 4)
    flybackFlash: {
      VDB3: 0, VDB4: 0, VDB5: 0, VDB6: 0,
      VDB7: 0, VDB8: 0, VDB13: 0, VDB14: 0
    },

    // Computed wire potentials
    nodes: {
      w101: false, w102: false, w105: false,
      w111: false, w112: false, w115: false,
      w121: false, w122: false, w123: false,
      w106: false, w106a: false, w107: false,
      w116: false, w116a: false, w117: false,
      w103a: false, w113a: false, w103: false, w113: false,
      w110: false, w124: false, w125: false,
      w110b: false, w209: false, w24v: false, wPB01: false, wPB02: false
    },

    // Solved DC electrical network telemetry (node voltages, signed branch currents, diode states)
    nodeVoltages: {},
    branchCurrents: {},
    diodeStates: {},

    // Miniature Circuit Breakers (all default CLOSED)
    breakers: createInitialBreakers()
  };
}

export const state = createInitialState();

export function resetState() {
  Object.assign(state, createInitialState());
}

export function resolveCoilState(id, desiredEnergized) {
  const f = state.relayFaults && state.relayFaults[id];
  return (f && f.coilFault) ? false : !!desiredEnergized;
}

export function resolveContactState(id, desiredActuated) {
  const f = state.relayFaults && state.relayFaults[id];
  return (f && f.contactFault) ? !!f.contactStuckState : !!desiredActuated;
}

export function isRelayContactClosed(id, desiredActuated = null) {
  const f = state.relayFaults && state.relayFaults[id];
  const isNc = id === 'KC5' || id === 'KC6';
  if (f && f.contactFault) {
    const stuckActuated = !!f.contactStuckState;
    return isNc ? !stuckActuated : stuckActuated;
  }
  const actuated = desiredActuated !== null
    ? !!desiredActuated
    : (id === 'KC3' ? !!(state.contactStates.KC3 || state.kc3Timer > 0)
      : (id === 'KC4' ? !!(state.contactStates.KC4 || state.kc4Timer > 0)
        : !!state.contactStates[id]));
  const normalClosed = isNc ? !actuated : actuated;
  return (f && f.contactInverted) ? !normalClosed : normalClosed;
}

export function clearCircuitNodes() {
  state.sbtPressed = false;
  state.fbtPressed = false;
  RELAY_IDS.forEach(id => {
    state.coils[id] = false;
    state.contactStates[id] = resolveContactState(id, false);
    state.contactPendingTimers[id] = 0;
  });
  state.kc3Timer = 0;
  state.kc4Timer = 0;
  state.dx89ShutdownRequested = false;
  state.vcuShutdownElapsed = 0;
  state.vcuAcmShutdown = false;
  state.acm1Running = false;
  state.acm2Running = false;
  state.acm1ChargingGB1 = false;
  state.acm2ChargingGB2 = false;
  state.pvl1Voltage = 0.0;
  Object.keys(state.nodes).forEach(k => { state.nodes[k] = false; });
  state.nodeVoltages = {};
  state.branchCurrents = {};
  state.diodeStates = {};
}

export function resetAllGlows() {
  RELAY_IDS.forEach(id => {
    state.coilGlow[id] = { type: null, timer: 0 };
    state.contactGlow[id] = { type: null, timer: 0, delay: 0, queuedType: null };
  });
  Object.keys(state.flybackFlash).forEach(k => { state.flybackFlash[k] = 0; });
}

export function updateRelayGlowEffects(dt) {
  const GLOW_DURATION = 1.35;
  RELAY_IDS.forEach(id => {
    const nowOn = !!state.coils[id];
    const wasOn = !!state.prevCoils[id];
    const f = state.relayFaults && state.relayFaults[id];
    if (nowOn !== wasOn) {
      const gType = nowOn ? 'on' : 'off';
      state.coilGlow[id] = { type: gType, timer: GLOW_DURATION };
      if (!f || !f.contactFault) {
        state.contactGlow[id] = { type: null, timer: 0, delay: STEP_RELAY_DELAY, queuedType: gType };
      }
      state.prevCoils[id] = nowOn;
    }

    // Decay coil glow
    const cg = state.coilGlow[id];
    if (cg.timer > 0) {
      cg.timer = Math.max(0, cg.timer - dt);
      if (cg.timer === 0) cg.type = null;
    }

    // Advance contactor delayed glow (suppress if contactor is stuck)
    const ktg = state.contactGlow[id];
    if (f && f.contactFault) {
      ktg.type = null;
      ktg.timer = 0;
      ktg.queuedType = null;
      ktg.delay = 0;
    } else if (ktg.queuedType) {
      ktg.delay -= dt;
      if (ktg.delay <= 0) {
        ktg.type = ktg.queuedType;
        ktg.timer = GLOW_DURATION;
        ktg.queuedType = null;
        ktg.delay = 0;
      }
    } else if (ktg.timer > 0) {
      ktg.timer = Math.max(0, ktg.timer - dt);
      if (ktg.timer === 0) ktg.type = null;
    }
  });

  // Also flash KC3 & KC4 contactors blue when their 30s timed contact physically opens
  ['KC3', 'KC4'].forEach(id => {
    const f = state.relayFaults && state.relayFaults[id];
    const timedClosed = (f && f.contactFault)
      ? !!f.contactStuckState
      : (state.contactStates[id] || ((id === 'KC3' ? state.kc3Timer : state.kc4Timer) > 0));
    const prevClosed = state.prevTimedContacts[id];
    if (prevClosed && !timedClosed && (!f || !f.contactFault)) {
      state.contactGlow[id] = { type: 'off', timer: 1.45, delay: 0, queuedType: null };
    }
    state.prevTimedContacts[id] = timedClosed;
  });
}
