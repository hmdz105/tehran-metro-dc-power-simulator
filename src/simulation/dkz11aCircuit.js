// =========================================================================
// DKZ11A-00-00-000DY Sh.12 ELECTRICAL NETWORK TOPOLOGY
//   Models batteries GB1/GB2, regulated ACM1/ACM2 sources, blocking & flyback
//   diodes VDB1–VDB14, MCBs, pushbuttons SBT/FBT, relay coils & contacts,
//   DCCP1 110V->24V converter, and loads/grounds as a real DC circuit graph.
// =========================================================================
import { RELAY_IDS } from '../state/constants.js';
import { DC_OPEN_RESISTANCE, solveDcNetwork } from './dcNetwork.js';

export const DKZ_BATTERY_VOLTAGE = 110.0;
export const DKZ_ACM_VOLTAGE = 114.5;
export const DKZ_DCCP1_VOLTAGE = 24.0;
export const DKZ_ACTIVE_NODE_V = 55.0;       // Threshold to classify a 110V wire/bus as energized
export const DKZ_ACTIVE_24V_V = 12.0;        // Threshold to classify the 24V rail as energized
export const DKZ_COIL_RESISTANCE = 1000.0;   // Nominal 110VDC relay coil resistance (Ohm)
export const DKZ_COIL_PICKUP_A = 0.055;      // Pickup current (~55V / 1000 Ohm)
export const DKZ_CHARGE_CURRENT_A = 0.1;     // Minimum reverse current (A) indicating battery charging

export const DKZ_COIL_FLYBACK_MAP = {
  KM1: 'VDB3',
  KM2: 'VDB4',
  KC1: 'VDB5',
  KC2: 'VDB6',
  KC3: 'VDB7',
  KC4: 'VDB8',
  KC5: 'VDB13',
  KC6: 'VDB14'
};

/**
 * Builds the flat list of DC electrical components for DKZ11A Sh.12
 * given current physical switch/contact/fault/source states.
 */
export function buildDkz11aComponents(inputs) {
  const {
    breakers,
    contacts,
    kc3TimedClosed,
    kc4TimedClosed,
    sbtPressed,
    fbtPressed,
    relayFaults,
    acm1Fault,
    acm1Enabled,
    acm2Enabled,
    dccp1Enabled
  } = inputs;

  const isCoilOpen = (id) => !!(relayFaults && relayFaults[id] && relayFaults[id].coilFault);
  const coilR = (id) => (isCoilOpen(id) ? DC_OPEN_RESISTANCE : DKZ_COIL_RESISTANCE);

  const components = [
    // ---- 1. DC Voltage Sources (Batteries GB1/GB2, Regulated ACM1/ACM2, DCCP1 24V) ----
    { id: 'GB1', type: 'voltage_source', pos: 'w101', neg: 'GND', voltage: DKZ_BATTERY_VOLTAGE, resistance: 0.08, enabled: true },
    { id: 'GB2', type: 'voltage_source', pos: 'w111', neg: 'GND', voltage: DKZ_BATTERY_VOLTAGE, resistance: 0.08, enabled: true },
    { id: 'ACM1', type: 'voltage_source', pos: 'w103', neg: 'GND', voltage: DKZ_ACM_VOLTAGE, resistance: 0.001, enabled: !!acm1Enabled },
    { id: 'ACM2', type: 'voltage_source', pos: 'w113', neg: 'GND', voltage: DKZ_ACM_VOLTAGE, resistance: 0.001, enabled: !!acm2Enabled },
    { id: 'DCCP1', type: 'voltage_source', pos: 'w24v', neg: 'GND', voltage: DKZ_DCCP1_VOLTAGE, resistance: 0.05, enabled: !!dccp1Enabled },

    // ---- 2. Main & Standby Miniature Circuit Breakers (MCBs) ----
    { id: 'QF1', type: 'switch', from: 'w101', to: 'w102', closed: !!breakers.QF1 },
    { id: 'QF2', type: 'switch', from: 'w111', to: 'w112', closed: !!breakers.QF2 },
    { id: 'QF3', type: 'switch', from: 'w102', to: 'w105', closed: !!breakers.QF3 },
    { id: 'QF4', type: 'switch', from: 'w112', to: 'w115', closed: !!breakers.QF4 },
    { id: 'QF5', type: 'switch', from: 'w110', to: 'w110b', closed: !!breakers.QF5 },
    { id: 'QF17', type: 'switch', from: 'w110', to: 'w209', closed: !!breakers.QF17 },
    { id: 'QF24', type: 'switch', from: 'w110', to: 'w124', closed: !!breakers.QF24 },
    { id: 'QF25', type: 'switch', from: 'w110', to: 'w125', closed: !!breakers.QF25 },

    // ---- 3. Blocking & Latch Steering Diodes (VDB1, VDB2, VDB9–VDB12) ----
    { id: 'VDB1', type: 'diode', anode: 'w103', cathode: 'w110' },
    { id: 'VDB2', type: 'diode', anode: 'w113', cathode: 'w110' },
    { id: 'VDB9', type: 'diode', anode: 'w105', cathode: 'w121' },
    { id: 'VDB10', type: 'diode', anode: 'w115', cathode: 'w121' },
    { id: 'VDB11', type: 'diode', anode: 'w106a', cathode: 'wKC1_coil' },
    { id: 'VDB12', type: 'diode', anode: 'w116a', cathode: 'wKC2_coil' },
    // Bus 122 coil feed isolation (prevents Sys1/Sys2 latch back-feeding each other via Bus 122)
    { id: 'SBT_ISO1', type: 'diode', anode: 'w122', cathode: 'wKC1_coil' },
    { id: 'SBT_ISO2', type: 'diode', anode: 'w122', cathode: 'wKC2_coil' },

    // ---- 4. Antiparallel Coil Flyback Diodes (VDB3–VDB8, VDB13–VDB14) ----
    { id: 'VDB3', type: 'diode', anode: 'GND', cathode: 'w107' },
    { id: 'VDB4', type: 'diode', anode: 'GND', cathode: 'w117' },
    { id: 'VDB5', type: 'diode', anode: 'GND', cathode: 'wKC1_coil' },
    { id: 'VDB6', type: 'diode', anode: 'GND', cathode: 'wKC2_coil' },
    { id: 'VDB7', type: 'diode', anode: 'GND', cathode: 'w106a' },
    { id: 'VDB8', type: 'diode', anode: 'GND', cathode: 'w116a' },
    { id: 'VDB13', type: 'diode', anode: 'GND', cathode: 'w123' },
    { id: 'VDB14', type: 'diode', anode: 'GND', cathode: 'w123' },

    // ---- 5. Driver Cab Pushbuttons (SBT, FBT) ----
    { id: 'SBT', type: 'switch', from: 'w121', to: 'w122', closed: !!sbtPressed },
    { id: 'FBT', type: 'switch', from: 'w110', to: 'w123', closed: !!fbtPressed },

    // ---- 6. Relay & Main Contactor Contacts (NO / NC / Off-Delay Timed) ----
    { id: 'KC1_latch', type: 'switch', from: 'w121', to: 'w106', closed: !!contacts.KC1 },
    { id: 'KC1_aux_pb01', type: 'switch', from: 'w121', to: 'wPB01', closed: !!contacts.KC1 },
    { id: 'KC2_latch', type: 'switch', from: 'w121', to: 'w116', closed: !!contacts.KC2 },
    { id: 'KC5_nc', type: 'switch', from: 'w106', to: 'w106a', closed: !contacts.KC5 },
    { id: 'KC6_nc', type: 'switch', from: 'w116', to: 'w116a', closed: !contacts.KC6 },
    { id: 'KC3_timed', type: 'switch', from: 'w121', to: 'w107', closed: !!kc3TimedClosed },
    { id: 'KC4_timed', type: 'switch', from: 'w121', to: 'w117', closed: !!kc4TimedClosed },
    { id: 'KM1_main', type: 'switch', from: 'w102', to: 'w103a', closed: !!contacts.KM1 },
    { id: 'KM2_main', type: 'switch', from: 'w112', to: 'w113a', closed: !!contacts.KM2 },

    // ---- 7. ACM Internal B+ Bridges (Note 1: 103a <-> 103; Note 5: opens on ACM1 fault) ----
    { id: 'ACM1_bridge', type: 'switch', from: 'w103a', to: 'w103', closed: !acm1Fault },
    { id: 'ACM2_bridge', type: 'switch', from: 'w113a', to: 'w113', closed: true },

    // ---- 8. Relay & Contactor Coils (open-circuited on coilFault) ----
    { id: 'COIL_KC1', type: 'resistor', from: 'wKC1_coil', to: 'GND', resistance: coilR('KC1') },
    { id: 'COIL_KC2', type: 'resistor', from: 'wKC2_coil', to: 'GND', resistance: coilR('KC2') },
    { id: 'COIL_KC3', type: 'resistor', from: 'w106a', to: 'GND', resistance: coilR('KC3') },
    { id: 'COIL_KC4', type: 'resistor', from: 'w116a', to: 'GND', resistance: coilR('KC4') },
    { id: 'COIL_KM1', type: 'resistor', from: 'w107', to: 'GND', resistance: coilR('KM1') },
    { id: 'COIL_KM2', type: 'resistor', from: 'w117', to: 'GND', resistance: coilR('KM2') },
    { id: 'COIL_KC5', type: 'resistor', from: 'w123', to: 'GND', resistance: coilR('KC5') },
    { id: 'COIL_KC6', type: 'resistor', from: 'w123', to: 'GND', resistance: coilR('KC6') },

    // ---- 9. Bus Loads, Voltmeter PVL1, DCCP1 Input, ACM Control & DX89 Sense ----
    { id: 'LOAD_BUS110', type: 'resistor', from: 'w110', to: 'GND', resistance: 1000.0 },
    { id: 'LOAD_PVL1', type: 'resistor', from: 'w110b', to: 'GND', resistance: 100000.0 },
    { id: 'LOAD_DCCP1_IN', type: 'resistor', from: 'w209', to: 'GND', resistance: 2000.0 },
    { id: 'LOAD_ACM1_CTRL', type: 'resistor', from: 'w124', to: 'GND', resistance: 5000.0 },
    { id: 'LOAD_ACM2_CTRL', type: 'resistor', from: 'w125', to: 'GND', resistance: 5000.0 },
    { id: 'LOAD_DX89_PB01', type: 'resistor', from: 'wPB01', to: 'GND', resistance: 10000.0 },
    { id: 'LOAD_BUS121', type: 'resistor', from: 'w121', to: 'GND', resistance: 10000.0 },
    { id: 'LOAD_BUS122', type: 'resistor', from: 'w122', to: 'GND', resistance: 20000.0 },
    { id: 'LOAD_BUS123', type: 'resistor', from: 'w123', to: 'GND', resistance: 20000.0 },
    { id: 'LOAD_103A_SENSE', type: 'resistor', from: 'w103a', to: 'GND', resistance: 100000.0 },
    { id: 'LOAD_113A_SENSE', type: 'resistor', from: 'w113a', to: 'GND', resistance: 100000.0 },
    { id: 'LOAD_ACM1_OUT', type: 'resistor', from: 'w103', to: 'GND', resistance: 100000.0 },
    { id: 'LOAD_ACM2_OUT', type: 'resistor', from: 'w113', to: 'GND', resistance: 100000.0 }
  ];

  // ---- 10. DCCP1 24VDC Output Breakers & Loads (QF241–QF245) ----
  const qf24Ids = ['QF241', 'QF242', 'QF243', 'QF244', 'QF245'];
  for (let i = 0; i < qf24Ids.length; i++) {
    const qfId = qf24Ids[i];
    const loadNode = `w24_${qfId}`;
    components.push(
      { id: qfId, type: 'switch', from: 'w24v', to: loadNode, closed: !!breakers[qfId] },
      { id: `LOAD_${qfId}`, type: 'resistor', from: loadNode, to: 'GND', resistance: 100.0 }
    );
  }

  return components;
}

/**
 * Solves the DKZ11A Sh.12 electrical network in two coupled passes:
 *   Pass 1: Battery & passive distribution determines ACM control power (w124/w125)
 *           and DCCP1 input power (w209).
 *   Pass 2: Active regulated sources (ACM1/ACM2 at 114.5V, DCCP1 at 24.0V) are
 *           enabled according to Pass 1 + 750V/fault/VCU interlocks, yielding
 *           exact steady-state node voltages, reverse battery charging currents,
 *           diode blocking states, and relay coil energization.
 */
export function solveDkz11aTopology(inputs) {
  // Pass 1: Passive / battery-powered network
  const pass1Components = buildDkz11aComponents({
    ...inputs,
    acm1Enabled: false,
    acm2Enabled: false,
    dccp1Enabled: false
  });
  const pass1 = solveDcNetwork(pass1Components);

  const w124Live = (pass1.nodeVoltages.w124 || 0) >= DKZ_ACTIVE_NODE_V;
  const w125Live = (pass1.nodeVoltages.w125 || 0) >= DKZ_ACTIVE_NODE_V;
  const w209Live = (pass1.nodeVoltages.w209 || 0) >= DKZ_ACTIVE_NODE_V;

  const acm1Running = w124Live && !!inputs.has750V && !inputs.acm1Fault && !inputs.vcuAcmShutdown;
  const acm2Running = w125Live && !!inputs.has750V && !inputs.vcuAcmShutdown;
  const dccp1Running = w209Live;

  // Pass 2: Full active network with regulated ACM1/ACM2 & DCCP1 sources
  const pass2Components = buildDkz11aComponents({
    ...inputs,
    acm1Enabled: acm1Running,
    acm2Enabled: acm2Running,
    dccp1Enabled: dccp1Running
  });
  const result = solveDcNetwork(pass2Components);
  const v = result.nodeVoltages;
  const curr = result.branchCurrents;

  const isLive110 = (node) => (v[node] || 0) >= DKZ_ACTIVE_NODE_V;
  const isLive24 = (node) => (v[node] || 0) >= DKZ_ACTIVE_24V_V;

  // Relay coil energization emerges from solved coil currents (0A if coilFault)
  const coils = {};
  for (let i = 0; i < RELAY_IDS.length; i++) {
    const id = RELAY_IDS[i];
    coils[id] = (curr[`COIL_${id}`] || 0) >= DKZ_COIL_PICKUP_A;
  }

  // Reverse battery charging emerges from negative current through KM1/KM2 into GB1/GB2
  const acm1ChargingGB1 =
    (curr.KM1_main || 0) < -DKZ_CHARGE_CURRENT_A &&
    (curr.GB1 || 0) < -DKZ_CHARGE_CURRENT_A;
  const acm2ChargingGB2 =
    (curr.KM2_main || 0) < -DKZ_CHARGE_CURRENT_A &&
    (curr.GB2 || 0) < -DKZ_CHARGE_CURRENT_A;

  // Cab voltmeter PVL1 reads solved node voltage w110b (rounded to 0.1V)
  const rawPvl = v.w110b || 0;
  const pvl1Voltage = rawPvl >= DKZ_ACTIVE_NODE_V ? Math.round(rawPvl * 10) / 10 : 0.0;

  // Boolean node map for backward compatibility with schematic & visualRenderer
  const nodes = {
    w101: isLive110('w101'),
    w102: isLive110('w102'),
    w105: isLive110('w105'),
    w111: isLive110('w111'),
    w112: isLive110('w112'),
    w115: isLive110('w115'),
    w121: isLive110('w121'),
    w122: isLive110('w122'),
    w123: isLive110('w123'),
    w106: isLive110('w106'),
    w106a: isLive110('w106a'),
    w107: isLive110('w107'),
    w116: isLive110('w116'),
    w116a: isLive110('w116a'),
    w117: isLive110('w117'),
    w103a: isLive110('w103a') && Math.abs(curr.KM1_main || 0) > 1e-4,
    w113a: isLive110('w113a') && Math.abs(curr.KM2_main || 0) > 1e-4,
    w103: isLive110('w103'),
    w113: isLive110('w113'),
    w110: isLive110('w110'),
    w124: isLive110('w124'),
    w125: isLive110('w125'),
    w110b: isLive110('w110b'),
    w209: isLive110('w209'),
    w24v: isLive24('w24v'),
    wPB01: isLive110('wPB01')
  };

  return {
    nodes,
    coils,
    acm1Running,
    acm2Running,
    acm1ChargingGB1,
    acm2ChargingGB2,
    pvl1Voltage,
    nodeVoltages: v,
    branchCurrents: curr,
    diodeStates: result.diodeStates,
    converged: pass1.converged && result.converged,
    iterations: pass1.iterations + result.iterations
  };
}
