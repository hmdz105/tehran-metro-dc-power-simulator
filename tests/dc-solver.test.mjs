import test from 'node:test';
import assert from 'node:assert/strict';

import { solveDcNetwork } from '../src/simulation/dcNetwork.js';
import { state, resetState } from '../src/state/store.js';
import { evaluateCircuit } from '../src/simulation/solver.js';

function runLiveSeconds(seconds, stepDt = 0.05) {
  const iterations = Math.round(seconds / stepDt);
  for (let i = 0; i < iterations; i++) {
    evaluateCircuit(stepDt);
  }
}

test('DC network solver obeys Ohm law, KVL, KCL, and diode blocking', () => {
  // Voltage divider with ideal blocking diode:
  // 100V (Rint=0.001) -> R1(100) -> mid -> D1 -> out -> R2(100) -> GND
  const forward = solveDcNetwork([
    { id: 'V1', type: 'voltage_source', pos: 'src', neg: 'GND', voltage: 100, resistance: 1e-3 },
    { id: 'R1', type: 'resistor', from: 'src', to: 'mid', resistance: 100 },
    { id: 'D1', type: 'diode', anode: 'mid', cathode: 'out' },
    { id: 'R2', type: 'resistor', from: 'out', to: 'GND', resistance: 100 }
  ]);

  assert.equal(forward.converged, true);
  assert.equal(forward.diodeStates.D1, 'conducting');
  assert.ok(Math.abs(forward.nodeVoltages.mid - 50) < 0.01);
  assert.ok(Math.abs(forward.nodeVoltages.out - 50) < 0.01);
  // KCL at 'mid' and 'out': I_R1 === I_D1 === I_R2 === 0.5A
  assert.ok(Math.abs(forward.branchCurrents.R1 - 0.5) < 1e-3);
  assert.ok(Math.abs(forward.branchCurrents.R1 - forward.branchCurrents.D1) < 1e-6);
  assert.ok(Math.abs(forward.branchCurrents.D1 - forward.branchCurrents.R2) < 1e-6);

  // Reverse the diode: current must be blocked (~0A) and V(out) ≈ 0V
  const reverse = solveDcNetwork([
    { id: 'V1', type: 'voltage_source', pos: 'src', neg: 'GND', voltage: 100, resistance: 1e-3 },
    { id: 'R1', type: 'resistor', from: 'src', to: 'mid', resistance: 100 },
    { id: 'D1', type: 'diode', anode: 'out', cathode: 'mid' },
    { id: 'R2', type: 'resistor', from: 'out', to: 'GND', resistance: 100 }
  ]);

  assert.equal(reverse.converged, true);
  assert.equal(reverse.diodeStates.D1, 'blocking');
  assert.ok(Math.abs(reverse.nodeVoltages.mid - 100) < 0.01);
  assert.ok(Math.abs(reverse.nodeVoltages.out) < 1e-4);
  assert.ok(Math.abs(reverse.branchCurrents.D1) < 1e-5);
});

test('Reverse battery charging (103a/113a) emerges from 110.0V ACM vs 105.0V battery topology', () => {
  resetState();
  state.mode = 'live';
  state.has750V = false; // Start on battery only

  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);

  // Battery-only mode: GB1 & GB2 discharge upward through KM1/KM2
  assert.equal(state.acm1Running, false);
  assert.equal(state.acm2Running, false);
  assert.equal(state.acm1ChargingGB1, false);
  assert.equal(state.acm2ChargingGB2, false);
  assert.equal(state.pvl1Voltage, 105.0);
  assert.ok(state.branchCurrents.GB1 > 0.05, 'GB1 should discharge (positive current)');
  assert.ok(state.branchCurrents.KM1_main > 0.05, 'Wire 103a current should flow upward');

  // Restore 750V third rail -> ACM1 & ACM2 start at 110.0V and reverse-charge GB1/GB2
  state.has750V = true;
  runLiveSeconds(0.2);

  assert.equal(state.acm1Running, true);
  assert.equal(state.acm2Running, true);
  assert.equal(state.acm1ChargingGB1, true);
  assert.equal(state.acm2ChargingGB2, true);
  assert.equal(state.pvl1Voltage, 110.0);
  assert.ok(state.branchCurrents.KM1_main < -10, 'Wire 103a current should reverse into GB1');
  assert.ok(state.branchCurrents.GB1 < -10, 'GB1 should absorb charging current');
  assert.ok(state.branchCurrents.KM2_main < -10, 'Wire 113a current should reverse into GB2');
  assert.ok(state.branchCurrents.GB2 < -10, 'GB2 should absorb charging current');

  // Trip QF1 -> GB1 charging current drops to ~0 while GB2 continues charging
  state.breakers.QF1 = false;
  runLiveSeconds(0.1);
  assert.equal(state.acm1ChargingGB1, false);
  assert.ok(Math.abs(state.branchCurrents.GB1) < 1e-4);
  assert.equal(state.acm2ChargingGB2, true);
});

test('Note 5 ACM1 fault isolation emerges from VDB1 & VDB9 reverse-bias blocking in Live mode', () => {
  resetState();
  state.mode = 'live';
  state.acm1Fault = true;

  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);

  assert.equal(state.acm1Running, false);
  assert.equal(state.acm2Running, true);
  assert.equal(state.acm1ChargingGB1, false);
  assert.equal(state.acm2ChargingGB2, true);

  // VDB1 blocks Bus 110 (110.0V) from back-feeding into faulted ACM1 (w103 ≈ 0V)
  assert.equal(state.diodeStates.VDB1, 'blocking');
  assert.equal(state.diodeStates.VDB2, 'conducting');
  assert.ok(state.nodeVoltages.w103 < 1.0);
  assert.ok(state.nodeVoltages.w110 > 109.5);

  // VDB9 blocks Bus 121 (~109.4V from Sys2) from cross-charging GB1 (105.0V)
  assert.equal(state.diodeStates.VDB9, 'blocking');
  assert.equal(state.diodeStates.VDB10, 'conducting');
  assert.ok(state.branchCurrents.GB1 > -0.05, 'GB1 must not be cross-charged by ACM2');
  assert.ok(state.branchCurrents.GB2 < -10, 'GB2 should be charged by ACM2');
});

test('Relay coil open-circuit fault yields zero coil current & flyback diodes block in steady state', () => {
  resetState();
  state.mode = 'live';
  state.relayFaults.KC1.coilFault = true;

  state.sbtPressed = true;
  runLiveSeconds(1.5);

  assert.equal(state.coils.KC1, false);
  assert.ok(state.branchCurrents.COIL_KC1 < 1e-5, 'Faulted KC1 coil should draw ~0A');
  assert.equal(state.coils.KC2, true);
  assert.ok(state.branchCurrents.COIL_KC2 > 0.1, 'Healthy KC2 coil should draw ~0.105A');

  // All antiparallel flyback diodes must be reverse-biased (blocking) in steady-state DC
  for (const vdb of ['VDB3', 'VDB4', 'VDB5', 'VDB6', 'VDB7', 'VDB8', 'VDB13', 'VDB14']) {
    assert.equal(state.diodeStates[vdb], 'blocking', `${vdb} should block in steady-state DC`);
  }
});

test('DCCP1 110V->24V converter and 24V load MCBs (QF17, QF241-QF245) solve accurate voltages & currents', () => {
  resetState();
  state.mode = 'live';

  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);

  assert.equal(state.nodes.w209, true);
  assert.equal(state.nodes.w24v, true);
  assert.ok(Math.abs(state.nodeVoltages.w24v - 24.0) < 0.2);
  assert.ok(Math.abs(state.branchCurrents.QF241 - 0.24) < 0.02);

  // Trip QF241 -> only QF241 load current drops to 0A
  state.breakers.QF241 = false;
  runLiveSeconds(0.1);
  assert.ok(Math.abs(state.branchCurrents.QF241) < 1e-5);
  assert.ok(Math.abs(state.branchCurrents.QF242 - 0.24) < 0.02);

  // Trip QF17 -> DCCP1 input & 24V rail collapse to 0V
  state.breakers.QF17 = false;
  runLiveSeconds(0.1);
  assert.equal(state.nodes.w209, false);
  assert.equal(state.nodes.w24v, false);
  assert.ok(state.nodeVoltages.w24v < 0.1);
});

test('Step mode populates nodeVoltages across buses and rails for the voltage probe', () => {
  resetState();
  state.mode = 'step';

  // Step 1 (index 0): Bus 121 energized at 105V, Bus 110 and 24V at 0V
  state.currentStep = 0;
  evaluateCircuit(1.0);
  assert.equal(state.nodeVoltages.GND, 0.0);
  assert.ok(Math.abs(state.nodeVoltages.w121 - 105.0) < 0.01);
  assert.equal(state.nodeVoltages.w110, 0.0);
  assert.equal(state.nodeVoltages.w24v, 0.0);

  // Step 6 (index 5): ACMs running -> Bus 110 at 110.0V, DCCP1 24V at 24.0V
  state.currentStep = 5;
  state.stepElapsed = 1.0;
  evaluateCircuit(0.05);
  assert.ok(Math.abs(state.nodeVoltages.w110 - 110.0) < 0.1);
  assert.ok(Math.abs(state.nodeVoltages.w110b - 110.0) < 0.1);
  assert.ok(Math.abs(state.nodeVoltages.w24v - 24.0) < 0.2);
});

test('Open keys, breakers, contactors, and no-load branches carry exact 0A (static voltage only)', () => {
  resetState();
  state.mode = 'live';

  // Standby: GB1/GB2 + QF1..QF4 closed, but SBT/FBT/KC1..KC4/KM1..KM2 are ALL OPEN
  evaluateCircuit(0.05);

  // Bus 121 has static 105V potential, but ZERO current flows anywhere (no grounded load connected!)
  assert.ok(Math.abs(state.nodeVoltages.w101 - 105.0) < 0.05);
  assert.ok(Math.abs(state.nodeVoltages.w121 - 105.0) < 0.05);
  assert.equal(state.branchCurrents.SBT, 0);
  assert.equal(state.branchCurrents.FBT, 0);
  assert.equal(state.branchCurrents.KM1_main, 0);
  assert.equal(state.branchCurrents.KM2_main, 0);
  assert.equal(state.branchCurrents.KC1_latch, 0);
  assert.ok(Math.abs(state.branchCurrents.GB1) < 1e-5, 'GB1 must carry ~0A with no grounded load');
  assert.ok(Math.abs(state.branchCurrents.QF3) < 1e-5, 'QF3 must carry ~0A with no grounded load');

  // Press SBT -> real current now flows through SBT and KC1/KC2 coils to GND, while open KM1 stays 0A
  state.sbtPressed = true;
  evaluateCircuit(0.05);
  assert.ok(state.branchCurrents.SBT > 0.2, 'SBT closed feeds KC1+KC2 coils to GND');
  assert.ok(state.branchCurrents.GB1 > 0.05, 'GB1 supplies real current to grounded coils');
  assert.equal(state.branchCurrents.KM1_main, 0, 'Open KM1 contactor must still carry exact 0A');

  // Start train fully so DCCP1 24V is live
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);

  // QF243 (SPARE) is CLOSED but has NO grounded load -> static 24V potential, ~0A current!
  assert.equal(state.breakers.QF243, true);
  assert.ok(Math.abs(state.nodeVoltages.w24_QF243 - 24.0) < 0.2);
  assert.ok(Math.abs(state.branchCurrents.QF243) < 1e-5, 'Open SPARE wire QF243 must carry ~0A');

  // Trip all real 24V loads (QF241, QF242, QF244, QF245) while leaving QF243 SPARE closed -> DCCP1 carries ~0A!
  state.breakers.QF241 = false;
  state.breakers.QF242 = false;
  state.breakers.QF244 = false;
  state.breakers.QF245 = false;
  evaluateCircuit(0.05);
  assert.equal(state.branchCurrents.QF241, 0);
  assert.ok(Math.abs(state.nodeVoltages.w24v - 24.0) < 0.1, '24A rail keeps static 24V potential');
  assert.ok(Math.abs(state.branchCurrents.DCCP1) < 1e-5, 'DCCP1 carries ~0A with no grounded 24V loads');
});

test('KCL conservation holds across every junction on Bus 110, Bus 121, and 24A including asymmetric trips', () => {
  resetState();
  state.mode = 'live';

  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);

  // Trip QF4 (Sys2 Bus 121 feed open) and trip QF245 (rightmost 24V breaker)
  state.breakers.QF4 = false;
  state.breakers.QF245 = false;
  evaluateCircuit(0.05);

  const I = (id) => state.branchCurrents[id] || 0;

  // Bus 121 total KCL sum must be ~0, and VDB9 must feed Sys2's KC2_latch + KC4_timed across the middle!
  assert.equal(I('VDB10'), 0);
  const kcl121 = I('VDB9') + I('VDB10')
    - I('KC1_aux_pb01') - I('KC1_latch') - I('KC3_timed')
    - I('KC2_aux_pb02') - I('KC2_latch') - I('KC4_timed') - I('SBT');
  assert.ok(Math.abs(kcl121) < 1e-4, `Bus 121 KCL residual too large: ${kcl121}`);
  const mid121Right = I('VDB9') - I('KC1_aux_pb01') - I('KC1_latch') - I('KC3_timed');
  assert.ok(mid121Right > 0.2, 'Bus 121 parent segment must carry current feeding Sys2 child relays');

  // Bus 110 total KCL sum must be ~0
  const kcl110 = (I('VDB1') - I('QF24')) + (I('VDB2') - I('QF25'))
    - I('FEEDER_M1') - I('FEEDER_MA') - I('FEEDER_T1') - I('FEEDER_MC')
    - I('FBT') - I('QF5') - I('QF17');
  assert.ok(Math.abs(kcl110) < 1e-4, `Bus 110 KCL residual too large: ${kcl110}`);

  // 24A bus: segment after QF244 leading to open QF245 must carry exact 0A
  const segToQf245 = I('DCCP1') - I('QF241') - I('QF242') - I('QF243') - I('QF244');
  assert.ok(Math.abs(segToQf245) < 1e-4, `24A segment into open QF245 must be ~0A, got ${segToQf245}`);
});

test('DX89 sends SHUTDOWN REQ! via MVB only when BOTH PB01 and PB02 are OFF', () => {
  resetState();
  state.mode = 'live';

  // Normal start -> both KC1 & KC2 closed -> PB01 & PB02 energized -> no shutdown request
  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);
  assert.equal(state.nodes.wPB01, true);
  assert.equal(state.nodes.wPB02, true);
  assert.equal(state.dx89ShutdownRequested, false);

  // Open only PB01 (stuck-open KC1 contact) while PB02 stays ON -> MUST NOT trigger shutdown
  state.relayFaults.KC1.contactFault = true;
  state.relayFaults.KC1.contactStuckState = false;
  runLiveSeconds(0.5);
  assert.equal(state.nodes.wPB01, false);
  assert.equal(state.nodes.wPB02, true);
  assert.equal(state.dx89ShutdownRequested, false, 'DX89 must not trigger when PB02 is still ON');

  // Restore KC1, open only PB02 (stuck-open KC2 contact) while PB01 stays ON -> MUST NOT trigger shutdown
  state.relayFaults.KC1.contactFault = false;
  state.relayFaults.KC2.contactFault = true;
  state.relayFaults.KC2.contactStuckState = false;
  state.sbtPressed = true;
  runLiveSeconds(1.0);
  state.sbtPressed = false;
  runLiveSeconds(0.5);
  assert.equal(state.nodes.wPB01, true);
  assert.equal(state.nodes.wPB02, false);
  assert.equal(state.dx89ShutdownRequested, false, 'DX89 must not trigger when PB01 is still ON');

  // Press FBT -> both KC1 and KC2 drop out -> BOTH PB01 & PB02 OFF while KM1/KM2 hold -> SHUTDOWN REQ!
  state.relayFaults.KC2.contactFault = false;
  state.fbtPressed = true;
  runLiveSeconds(1.5);
  state.fbtPressed = false;
  runLiveSeconds(1.5);
  assert.equal(state.nodes.wPB01, false);
  assert.equal(state.nodes.wPB02, false);
  assert.equal(state.dx89ShutdownRequested, true, 'DX89 must send SHUTDOWN REQ! when both PB01 and PB02 are OFF');
});

test('Contactor fault injection supports stuck-current, toggle-stuck, stuck-on/off, and normal for NO and NC relays', async () => {
  const { setContactFaultMode, isContactPhysicallyClosed } = await import('../src/ui/controls.js');
  // Stub minimal DOM API so controls.js safely runs headless in Node
  globalThis.document = { getElementById: () => null };

  resetState();
  state.mode = 'live';
  evaluateCircuit(0.05);

  // Initially in standby: NO contact KC1 is OPEN, NC contact KC5 is CLOSED
  assert.equal(isContactPhysicallyClosed('KC1'), false);
  assert.equal(isContactPhysicallyClosed('KC5'), true);

  // 1. Toggle & Stuck on OPEN NO contact KC1 -> flips to CLOSED (ON) and stays stuck even without SBT
  setContactFaultMode('KC1', 'toggle-stuck');
  assert.equal(state.relayFaults.KC1.contactFault, true);
  assert.equal(isContactPhysicallyClosed('KC1'), true);
  runLiveSeconds(1.5);
  assert.equal(state.contactStates.KC1, true, 'KC1 must remain stuck CLOSED');
  assert.equal(state.nodes.wPB01, true, 'Stuck-CLOSED KC1 must energize PB01');

  // 2. Toggle & Stuck again while already stuck -> flips to OPEN (OFF) and stays stuck
  setContactFaultMode('KC1', 'toggle-stuck');
  assert.equal(isContactPhysicallyClosed('KC1'), false);
  runLiveSeconds(0.5);
  assert.equal(state.nodes.wPB01, false, 'Flipped KC1 must de-energize PB01');

  // 3. Toggle & Stuck on CLOSED NC contact KC5 -> flips to OPEN (OFF, actuated=true) and stays stuck
  setContactFaultMode('KC5', 'toggle-stuck');
  assert.equal(state.relayFaults.KC5.contactFault, true);
  assert.equal(state.relayFaults.KC5.contactStuckState, true, 'NC KC5 stuck OPEN requires actuated=true');
  assert.equal(isContactPhysicallyClosed('KC5'), false);

  // 4. Direct stuck-on / stuck-off on NC contact KC5
  setContactFaultMode('KC5', 'stuck-on');
  assert.equal(isContactPhysicallyClosed('KC5'), true, 'stuck-on on NC KC5 must physically close it');
  setContactFaultMode('KC5', 'stuck-off');
  assert.equal(isContactPhysicallyClosed('KC5'), false, 'stuck-off on NC KC5 must physically open it');

  // 5. Restore normal clears contactFault
  setContactFaultMode('KC1', 'normal');
  setContactFaultMode('KC5', 'normal');
  assert.equal(state.relayFaults.KC1.contactFault, false);
  assert.equal(state.relayFaults.KC5.contactFault, false);
  delete globalThis.document;
});

test('Contactor Close/Open changes default NO/NC behavior in DC solver and Reset All restores defaults to Step 1', async () => {
  const { setContactPosition, toggleContactStuck, resetAllElectrical, isContactPhysicallyClosed } = await import('../src/ui/controls.js');
  globalThis.document = {
    getElementById: () => null,
    querySelectorAll: () => []
  };

  resetState();
  state.mode = 'live';
  evaluateCircuit(0.05);

  // KM1 is normally NO (OPEN in standby -> Bus 110 is 0V)
  assert.equal(isContactPhysicallyClosed('KM1'), false);
  assert.equal(state.nodes.w110, false);

  // Click "1- Close" on unstuck KM1 -> inverts KM1 to NC (CLOSED while coil OFF -> powers Bus 110 at 105V!)
  setContactPosition('KM1', true);
  assert.equal(state.relayFaults.KM1.contactFault, false, 'KM1 remains unstuck');
  assert.equal(state.relayFaults.KM1.contactInverted, true, 'KM1 is now inverted (NC)');
  assert.equal(isContactPhysicallyClosed('KM1'), true);
  evaluateCircuit(0.05);
  assert.equal(state.nodes.w103a, true, 'Inverted KM1 must energize 103a');
  assert.equal(state.nodes.w110, true, 'Inverted KM1 must energize Bus 110 via DC solver');
  assert.equal(state.acm1Running, true, 'Energized Bus 110 starts ACM1 with 750V available');
  assert.ok(Math.abs(state.nodeVoltages.w110 - 110.0) < 0.2);

  // Now toggle "3- STUCK" -> freezes KM1 CLOSED; then click "2- Open" -> stuck OPEN
  toggleContactStuck('KM1');
  assert.equal(state.relayFaults.KM1.contactFault, true);
  assert.equal(isContactPhysicallyClosed('KM1'), true);
  setContactPosition('KM1', false);
  assert.equal(isContactPhysicallyClosed('KM1'), false);
  evaluateCircuit(0.05);
  assert.equal(state.nodes.w110, false, 'Stuck-OPEN KM1 must cut Bus 110');

  // Also inject a coil fault and trip circuit breakers, move to Step 5
  state.relayFaults.KC1.coilFault = true;
  state.breakers.QF1 = false;
  state.breakers.QF17 = false;
  state.currentStep = 4;

  // Reset All restores relays (coils + contactors), QF breakers (all closed), and moves to Step 1
  resetAllElectrical();
  assert.equal(state.mode, 'step');
  assert.equal(state.currentStep, 0, 'Reset All must move simulation to Step 1');
  assert.equal(state.relayFaults.KM1.contactFault, false);
  assert.equal(state.relayFaults.KM1.contactInverted, false);
  assert.equal(state.relayFaults.KC1.coilFault, false);
  assert.equal(state.breakers.QF1, true);
  assert.equal(state.breakers.QF17, true);
  assert.equal(isContactPhysicallyClosed('KM1'), false);
  assert.equal(isContactPhysicallyClosed('KC5'), true);

  delete globalThis.document;
});



