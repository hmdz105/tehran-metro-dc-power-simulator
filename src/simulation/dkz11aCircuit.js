// =========================================================================
// DKZ11A-00-00-000DY Sh.12 ELECTRICAL NETWORK TOPOLOGY
//   Models batteries GB1/GB2, regulated ACM1/ACM2 sources, blocking & flyback
//   diodes VDB1–VDB14, MCBs, pushbuttons SBT/FBT, relay coils & contacts,
//   DCCP1 110V->24V converter, and REAL grounded loads (zero artificial bus
//   loads; open circuits carry exact 0A).
// =========================================================================
import { RELAY_IDS } from '../state/constants.js';
import { solveDcNetwork } from './dcNetwork.js';

export const DKZ_BATTERY_VOLTAGE = 105.0;
export const DKZ_ACM_VOLTAGE = 110.0;
export const DKZ_DCCP1_VOLTAGE = 24.0;
export const DKZ_ACTIVE_NODE_V = 55.0;       // Threshold to classify a 110V wire/bus as energized
export const DKZ_ACTIVE_24V_V = 12.0;        // Threshold to classify the 24V rail as energized
export const DKZ_COIL_RESISTANCE = 1000.0;   // Nominal 110VDC relay coil resistance (Ohm)
export const DKZ_COIL_PICKUP_A = 0.055;      // Pickup current (~55V / 1000 Ohm)
export const DKZ_CHARGE_CURRENT_A = 0.1;     // Minimum reverse current (A) indicating battery charging
export const DKZ_FLOW_THRESHOLD_A = 1e-4;    // Minimum real current (0.1 mA) to animate current flow
export const DKZ_CONSUMER_LOAD_R = 25000.0;  // Per-MCB grounded car consumer load resistance (Ohm)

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

export const DKZ_CONSUMER_BANKS = {
  FEEDER_M1: [
    'M1_QF10', 'M1_QF11', 'M1_QF15', 'M1_QF12', 'M1_QF36',
    'M1_QF20', 'M1_QF21', 'M1_QF23', 'M1_QF29', 'M1_QF30', 'M1_QF33', 'M1_QF35'
  ],
  FEEDER_MA: [
    'MA_QF10', 'MA_QF11', 'MA_QF15', 'MA_QF12', 'MA_QF36',
    'MA_QF20', 'MA_QF21', 'MA_QF22', 'MA_QF23', 'MA_QF29', 'MA_QF30', 'MA_QF33', 'MA_QF35'
  ],
  FEEDER_T1: [
    'T_QF10', 'T_QF11', 'T_QF15', 'T_QF16', 'T_QF36',
    'T_QF20', 'T_QF21', 'T_QF22', 'T_QF23', 'T_QF33', 'T_QF35', 'T_QF12'
  ],
  FEEDER_MC: [
    'MC_QF8', 'MC_QF9', 'MC_QF10', 'MC_QF11', 'MC_QF12', 'MC_QF13', 'MC_QF14', 'MC_QF15',
    'MC_QF18', 'MC_QF19', 'MC_QF20', 'MC_QF21', 'MC_QF23', 'MC_QF26', 'MC_QF27', 'MC_QF28',
    'MC_QF29', 'MC_QF30', 'MC_QF31', 'MC_QF32', 'MC_QF33', 'MC_QF35', 'MC_QF36'
  ]
};

/**
 * Builds the flat list of DC electrical components for DKZ11A Sh.12
 * given current physical switch/contact/fault/source states.
 * Only real electrical loads connected to GND carry current; open switches,
 * open spare wires (QF243), and open-circuit coil faults carry exact 0A.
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
    dccp1Enabled,
    coilMask
  } = inputs;

  const isCoilOpen = (id) => {
    if (relayFaults && relayFaults[id] && relayFaults[id].coilFault) return true;
    if (coilMask && coilMask[id] === false) return true;
    return false;
  };
  const coilR = (id) => (isCoilOpen(id) ? Infinity : DKZ_COIL_RESISTANCE);

  const components = [
    // ---- 1. DC Voltage Sources (Batteries GB1/GB2, Regulated ACM1/ACM2, DCCP1 24V) ----
    { id: 'GB1', type: 'voltage_source', pos: 'w101', neg: 'GND', voltage: DKZ_BATTERY_VOLTAGE, resistance: 0.08, enabled: true },
    { id: 'GB2', type: 'voltage_source', pos: 'w111', neg: 'GND', voltage: DKZ_BATTERY_VOLTAGE, resistance: 0.08, enabled: true },
    { id: 'ACM1', type: 'voltage_source', pos: 'w103', neg: 'GND', voltage: DKZ_ACM_VOLTAGE, resistance: 0.0005, enabled: !!acm1Enabled },
    { id: 'ACM2', type: 'voltage_source', pos: 'w113', neg: 'GND', voltage: DKZ_ACM_VOLTAGE, resistance: 0.0005, enabled: !!acm2Enabled },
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

    // ---- 6. Relay & Main Contactor Contacts (NO / NC / Off-Delay Timed + NC/NO Inversion) ----
    ...(() => {
      const isInv = (id) => !!(relayFaults && relayFaults[id] && !relayFaults[id].contactFault && relayFaults[id].contactInverted);
      const noClosed = (id, act) => (isInv(id) ? !act : !!act);
      const ncClosed = (id, act) => (isInv(id) ? !!act : !act);
      return [
        { id: 'KC1_latch', type: 'switch', from: 'w121', to: 'w106', closed: noClosed('KC1', contacts.KC1) },
        { id: 'KC1_aux_pb01', type: 'switch', from: 'w121', to: 'wPB01', closed: noClosed('KC1', contacts.KC1) },
        { id: 'KC2_latch', type: 'switch', from: 'w121', to: 'w116', closed: noClosed('KC2', contacts.KC2) },
        { id: 'KC2_aux_pb02', type: 'switch', from: 'w121', to: 'wPB02', closed: noClosed('KC2', contacts.KC2) },
        { id: 'KC5_nc', type: 'switch', from: 'w106', to: 'w106a', closed: ncClosed('KC5', contacts.KC5) },
        { id: 'KC6_nc', type: 'switch', from: 'w116', to: 'w116a', closed: ncClosed('KC6', contacts.KC6) },
        { id: 'KC3_timed', type: 'switch', from: 'w121', to: 'w107', closed: noClosed('KC3', kc3TimedClosed) },
        { id: 'KC4_timed', type: 'switch', from: 'w121', to: 'w117', closed: noClosed('KC4', kc4TimedClosed) },
        { id: 'KM1_main', type: 'switch', from: 'w102', to: 'w103a', closed: noClosed('KM1', contacts.KM1) },
        { id: 'KM2_main', type: 'switch', from: 'w112', to: 'w113a', closed: noClosed('KM2', contacts.KM2) }
      ];
    })(),

    // ---- 7. ACM Internal B+ Bridges (Note 1: 103a <-> 103; Note 5: opens on ACM1 fault) ----
    { id: 'ACM1_bridge', type: 'switch', from: 'w103a', to: 'w103', closed: !acm1Fault },
    { id: 'ACM2_bridge', type: 'switch', from: 'w113a', to: 'w113', closed: true },

    // ---- 8. Relay & Contactor Coils (real grounded loads; Infinity = open on coilFault) ----
    { id: 'COIL_KC1', type: 'resistor', from: 'wKC1_coil', to: 'GND', resistance: coilR('KC1') },
    { id: 'COIL_KC2', type: 'resistor', from: 'wKC2_coil', to: 'GND', resistance: coilR('KC2') },
    { id: 'COIL_KC3', type: 'resistor', from: 'w106a', to: 'GND', resistance: coilR('KC3') },
    { id: 'COIL_KC4', type: 'resistor', from: 'w116a', to: 'GND', resistance: coilR('KC4') },
    { id: 'COIL_KM1', type: 'resistor', from: 'w107', to: 'GND', resistance: coilR('KM1') },
    { id: 'COIL_KM2', type: 'resistor', from: 'w117', to: 'GND', resistance: coilR('KM2') },
    { id: 'COIL_KC5', type: 'resistor', from: 'w123', to: 'GND', resistance: coilR('KC5') },
    { id: 'COIL_KC6', type: 'resistor', from: 'w123', to: 'GND', resistance: coilR('KC6') },

    // ---- 9. Real Grounded Loads (Voltmeter PVL1, DCCP1 Input, ACM Control, DX89 Inputs) ----
    { id: 'LOAD_PVL1', type: 'resistor', from: 'w110b', to: 'GND', resistance: 50000.0 },
    { id: 'LOAD_DCCP1_IN', type: 'resistor', from: 'w209', to: 'GND', resistance: 2000.0 },
    { id: 'LOAD_ACM1_CTRL', type: 'resistor', from: 'w124', to: 'GND', resistance: 5000.0 },
    { id: 'LOAD_ACM2_CTRL', type: 'resistor', from: 'w125', to: 'GND', resistance: 5000.0 },
    { id: 'LOAD_DX89_PB01', type: 'resistor', from: 'wPB01', to: 'GND', resistance: 10000.0 },
    { id: 'LOAD_DX89_PB02', type: 'resistor', from: 'wPB02', to: 'GND', resistance: 10000.0 }
  ];

  // ---- 10. 110VDC Consumer Bank Feeders & Real Grounded MCB Loads ----
  for (const [feederId, mcbIds] of Object.entries(DKZ_CONSUMER_BANKS)) {
    const bankNode = `w_${feederId}`;
    components.push({ id: feederId, type: 'resistor', from: 'w110', to: bankNode, resistance: 0.001 });
    let closedCount = 0;
    for (let i = 0; i < mcbIds.length; i++) {
      if (breakers[mcbIds[i]]) closedCount++;
    }
    if (closedCount > 0) {
      components.push({
        id: `LOAD_${feederId}`,
        type: 'resistor',
        from: bankNode,
        to: 'GND',
        resistance: DKZ_CONSUMER_LOAD_R / closedCount
      });
    }
  }

  // ---- 11. DCCP1 24VDC Output Breakers & Real Grounded Loads (QF243 is SPARE = open wire!) ----
  const qf24Items = [
    { id: 'QF241', spare: false },
    { id: 'QF242', spare: false },
    { id: 'QF243', spare: true },  // Open spare wire: NO grounded load!
    { id: 'QF244', spare: false },
    { id: 'QF245', spare: false }
  ];
  for (let i = 0; i < qf24Items.length; i++) {
    const item = qf24Items[i];
    const loadNode = `w24_${item.id}`;
    components.push({ id: item.id, type: 'switch', from: 'w24v', to: loadNode, closed: !!breakers[item.id] });
    if (!item.spare) {
      components.push({ id: `LOAD_${item.id}`, type: 'resistor', from: loadNode, to: 'GND', resistance: 100.0 });
    }
  }

  return components;
}

function populateConsumerMcbCurrents(result, breakers) {
  const v = result.nodeVoltages;
  const curr = result.branchCurrents;
  for (const [feederId, mcbIds] of Object.entries(DKZ_CONSUMER_BANKS)) {
    const bankV = v[`w_${feederId}`] || 0;
    for (let i = 0; i < mcbIds.length; i++) {
      const mcbId = mcbIds[i];
      curr[mcbId] = breakers[mcbId] ? (bankV / DKZ_CONSUMER_LOAD_R) : 0;
    }
  }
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
  populateConsumerMcbCurrents(result, inputs.breakers);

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

  // Boolean node map for compatibility with schematic & visualRenderer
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
    w103a: isLive110('w103a') && ((inputs.relayFaults && inputs.relayFaults.KM1 && !inputs.relayFaults.KM1.contactFault && inputs.relayFaults.KM1.contactInverted) ? !inputs.contacts.KM1 : !!inputs.contacts.KM1),
    w113a: isLive110('w113a') && ((inputs.relayFaults && inputs.relayFaults.KM2 && !inputs.relayFaults.KM2.contactFault && inputs.relayFaults.KM2.contactInverted) ? !inputs.contacts.KM2 : !!inputs.contacts.KM2),
    w103: isLive110('w103'),
    w113: isLive110('w113'),
    w110: isLive110('w110'),
    w124: isLive110('w124'),
    w125: isLive110('w125'),
    w110b: isLive110('w110b'),
    w209: isLive110('w209'),
    w24v: isLive24('w24v'),
    wPB01: isLive110('wPB01'),
    wPB02: isLive110('wPB02')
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

/**
 * Solves a single-pass DC snapshot for Step-by-Step mode so nodeVoltages,
 * branchCurrents, and diodeStates obey exact KCL/KVL/Ohm's law in Step mode too.
 */
export function solveDkz11aStepSnapshot(inputs) {
  const components = buildDkz11aComponents(inputs);
  const result = solveDcNetwork(components);
  populateConsumerMcbCurrents(result, inputs.breakers);
  return result;
}
