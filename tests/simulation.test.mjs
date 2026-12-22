import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP_RELAY_DELAY } from '../src/state/constants.js';
import { state, resetState } from '../src/state/store.js';
import { steps } from '../src/simulation/steps.js';
import { evaluateCircuit } from '../src/simulation/solver.js';

function runLiveSeconds(seconds, stepDt = 0.05) {
  const iterations = Math.round(seconds / stepDt);
  for (let i = 0; i < iterations; i++) {
    evaluateCircuit(stepDt);
  }
}

test('Step-by-step walkthrough energizes buses and reaches 114.5V with battery charging', () => {
  resetState();
  state.mode = 'step';

  // Step 1: Battery standby energizes Bus 121
  steps[0].apply(STEP_RELAY_DELAY);
  assert.equal(state.nodes.w101, true);
  assert.equal(state.nodes.w121, true);
  assert.equal(state.nodes.w110, false);
  assert.equal(state.pvl1Voltage, 0);

  // Step 2: SBT energizes KC1/KC2 coils at t=0, contactors close at t=1.0s
  steps[1].apply(0);
  assert.equal(state.coils.KC1, true);
  assert.equal(state.contactStates.KC1, false);
  steps[1].apply(STEP_RELAY_DELAY);
  assert.equal(state.contactStates.KC1, true);
  assert.equal(state.nodes.wPB01, true);

  // Step 4: KM1/KM2 close -> Main Bus 110 powered by battery (110.0V) + DCCP1 24V ON
  steps[3].apply(STEP_RELAY_DELAY);
  assert.equal(state.nodes.w110, true);
  assert.equal(state.pvl1Voltage, 105.0);
  assert.equal(state.nodes.w24v, true);

  // Step 6: ACM1/ACM2 running -> 114.5V & reverse battery charging
  steps[5].apply(STEP_RELAY_DELAY);
  assert.equal(state.acm1Running, true);
  assert.equal(state.acm2Running, true);
  assert.equal(state.acm1ChargingGB1, true);
  assert.equal(state.acm2ChargingGB2, true);
  assert.equal(state.pvl1Voltage, 110.0);
});

test('Step 9 off-delay sequence: VCU stops ACMs at 5s, KM1/KM2 open after 30s + 1s delay', () => {
  resetState();
  state.mode = 'step';
  state.currentStep = 8;

  // At t=2s (before 5s VCU stop): ACMs still running at 114.5V
  state.stepTimerElapsed = 2.0;
  steps[8].apply();
  assert.equal(state.vcuAcmShutdown, false);
  assert.equal(state.acm1Running, true);
  assert.equal(state.pvl1Voltage, 110.0);

  // At t=6s (after 5s VCU stop): ACMs stopped, Bus 110 drops to 110.0V battery, lines 124/125 stay live
  state.stepTimerElapsed = 6.0;
  steps[8].apply();
  assert.equal(state.vcuAcmShutdown, true);
  assert.equal(state.acm1Running, false);
  assert.equal(state.acm2Running, false);
  assert.equal(state.nodes.w124, true);
  assert.equal(state.nodes.w125, true);
  assert.equal(state.pvl1Voltage, 105.0);

  // At t=30s + 1.0s post-timer delay: KM1/KM2 open, Main Bus 110, 124/125 & PVL1 drop to 0V
  state.stepTimerElapsed = 30.0;
  state.stepPostTimerElapsed = STEP_RELAY_DELAY;
  steps[8].apply();
  assert.equal(state.contactStates.KC3, false);
  assert.equal(state.contactStates.KM1, false);
  assert.equal(state.nodes.w110, false);
  assert.equal(state.nodes.w124, false);
  assert.equal(state.nodes.w125, false);
  assert.equal(state.pvl1Voltage, 0);
});

test('Live mode full startup (SBT) and shutdown (FBT) with 5s VCU and 30s KC3/KC4 off-delay', () => {
  resetState();
  state.mode = 'live';

  // Hold SBT for 1.5s to energize & latch KC1/KC2
  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;

  // Let KC3/KC4 -> KM1/KM2 cascade close (each has 1.0s mechanical delay)
  runLiveSeconds(3.5);
  assert.equal(state.coils.KC1, true);
  assert.equal(state.contactStates.KM1, true);
  assert.equal(state.nodes.w110, true);
  assert.equal(state.acm1Running, true);
  assert.equal(state.acm2Running, true);
  assert.equal(state.pvl1Voltage, 110.0);

  // Hold FBT for 2.5s to energize KC5/KC6 and drop KC1/KC2 latch
  state.fbtPressed = true;
  runLiveSeconds(2.5);
  state.fbtPressed = false;
  runLiveSeconds(1.5);

  assert.equal(state.coils.KC1, false);
  assert.equal(state.contactStates.KC1, false);
  assert.equal(state.dx89ShutdownRequested, true);

  // Advance 5.5s -> VCU shuts down ACMs while Bus 110 (110.0V) and lines 124/125 stay energized
  runLiveSeconds(5.5);
  assert.equal(state.vcuAcmShutdown, true);
  assert.equal(state.acm1Running, false);
  assert.equal(state.nodes.w124, true);
  assert.equal(state.nodes.w125, true);
  assert.equal(state.pvl1Voltage, 105.0);

  // Advance remaining 26s (total > 30s + 1s KM1/KM2 drop) -> Train fully shut down
  runLiveSeconds(26.0);
  assert.equal(state.kc3Timer, 0);
  assert.equal(state.contactStates.KM1, false);
  assert.equal(state.nodes.w110, false);
  assert.equal(state.nodes.w124, false);
  assert.equal(state.nodes.w125, false);
  assert.equal(state.pvl1Voltage, 0);
});

test('Note 5 fault isolation: ACM1 fault isolates Sys1 while ACM2 powers Bus 110 & charges GB2 only', () => {
  resetState();
  state.mode = 'step';
  state.acm1Fault = true;

  steps[5].apply(STEP_RELAY_DELAY);
  assert.equal(state.acm1Running, false);
  assert.equal(state.acm1ChargingGB1, false);
  assert.equal(state.nodes.w103, false);

  assert.equal(state.acm2Running, true);
  assert.equal(state.acm2ChargingGB2, true);
  assert.equal(state.nodes.w110, true);
  assert.equal(state.pvl1Voltage, 110.0);
});

test('Circuit breaker trips affect PVL1 (QF5), DCCP1 (QF17), and Bus 121 (QF1/QF2)', () => {
  resetState();
  state.mode = 'step';

  steps[5].apply(STEP_RELAY_DELAY);
  assert.equal(state.pvl1Voltage, 110.0);
  assert.equal(state.nodes.w24v, true);

  // Trip QF5 -> PVL1 voltmeter reads 0V while Bus 110 remains live
  state.breakers.QF5 = false;
  steps[5].apply(STEP_RELAY_DELAY);
  assert.equal(state.nodes.w110, true);
  assert.equal(state.pvl1Voltage, 0);

  // Trip QF17 -> DCCP1 24VDC turns off
  state.breakers.QF17 = false;
  steps[5].apply(STEP_RELAY_DELAY);
  assert.equal(state.nodes.w24v, false);

  // Trip both QF1 and QF2 -> Bus 121 dead
  state.breakers.QF1 = false;
  state.breakers.QF2 = false;
  steps[0].apply(STEP_RELAY_DELAY);
  assert.equal(state.nodes.w121, false);
});

test('Relay coil faults prevent coil energization and cascade cleanly in Step & Live modes', () => {
  // 1. KC1 coil fault in Step mode: System 1 stays dead, System 2 still feeds Bus 110
  resetState();
  state.mode = 'step';
  state.relayFaults.KC1.coilFault = true;

  steps[5].apply(STEP_RELAY_DELAY);
  assert.equal(state.coils.KC1, false);
  assert.equal(state.contactStates.KC1, false);
  assert.equal(state.nodes.w106, false);
  assert.equal(state.nodes.w106a, false);
  assert.equal(state.nodes.wPB01, false);
  assert.equal(state.coils.KC3, false);
  assert.equal(state.coils.KM1, false);
  assert.equal(state.contactStates.KM1, false);
  assert.equal(state.acm1ChargingGB1, false);
  // System 2 remains operational
  assert.equal(state.contactStates.KM2, true);
  assert.equal(state.nodes.w110, true);
  assert.equal(state.acm2Running, true);
  assert.equal(state.acm2ChargingGB2, true);

  // 2. KC5 coil fault in Step 7-9: FBT cannot open KC5 NC -> System 1 stays latched & powered, System 2 shuts down
  resetState();
  state.mode = 'step';
  state.relayFaults.KC5.coilFault = true;
  state.currentStep = 8;
  state.stepTimerElapsed = 30.0;
  state.stepPostTimerElapsed = STEP_RELAY_DELAY;
  steps[8].apply();
  assert.equal(state.coils.KC5, false);
  assert.equal(state.contactStates.KC5, false); // NC stayed closed
  assert.equal(state.nodes.w106a, true);
  assert.equal(state.contactStates.KC1, true);
  assert.equal(state.nodes.wPB01, true);
  assert.equal(state.dx89ShutdownRequested, false);
  assert.equal(state.contactStates.KM1, true);
  assert.equal(state.contactStates.KM2, false); // System 2 shut down normally
  assert.equal(state.nodes.w110, true);
  assert.equal(state.pvl1Voltage, 110.0);
});

test('Relay contactor stuck faults freeze contact position despite coil commands in Live mode', () => {
  // 1. KM1 stuck OPEN during startup: KM1 coil energizes, but KM1 contact stays open (no 103a / no GB1 charge)
  resetState();
  state.mode = 'live';
  state.relayFaults.KM1.contactFault = true;
  state.relayFaults.KM1.contactStuckState = false;

  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);

  assert.equal(state.coils.KM1, true);
  assert.equal(state.contactStates.KM1, false);
  assert.equal(state.nodes.w103a, false);
  assert.equal(state.acm1ChargingGB1, false);
  assert.equal(state.contactStates.KM2, true);
  assert.equal(state.nodes.w110, true);

  // 2. KM1 stuck CLOSED during shutdown: KM1 coil drops after 30s, but KM1 stays closed keeping Bus 110 at 110V
  resetState();
  state.mode = 'live';
  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);
  assert.equal(state.contactStates.KM1, true);

  // Jam KM1 closed, then press FBT and run full shutdown
  state.relayFaults.KM1.contactFault = true;
  state.relayFaults.KM1.contactStuckState = true;
  state.fbtPressed = true;
  runLiveSeconds(2.5);
  state.fbtPressed = false;
  runLiveSeconds(35.0);

  assert.equal(state.coils.KM1, false);
  assert.equal(state.contactStates.KM1, true);
  assert.equal(state.contactStates.KM2, false);
  assert.equal(state.nodes.w103a, true);
  assert.equal(state.nodes.w110, true);
  assert.equal(state.pvl1Voltage, 105.0);
});

test('Timed contact (KC3) stuck closed & NC contact (KC5) stuck open alter downstream logic', () => {
  // 1. KC3 stuck CLOSED after shutdown keeps w107 and KM1 energized past 30s
  resetState();
  state.mode = 'live';
  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(3.5);

  state.relayFaults.KC3.contactFault = true;
  state.relayFaults.KC3.contactStuckState = true;
  state.fbtPressed = true;
  runLiveSeconds(2.5);
  state.fbtPressed = false;
  runLiveSeconds(35.0);

  assert.equal(state.coils.KC3, false);
  assert.equal(state.kc3Timer, 0);
  assert.equal(state.nodes.w107, true);
  assert.equal(state.coils.KM1, true);
  assert.equal(state.contactStates.KM1, true);
  assert.equal(state.contactStates.KM2, false);

  // 2. KC5 NC stuck OPEN blocks 106a and prevents KC1 self-latching in Live mode
  resetState();
  state.mode = 'live';
  state.relayFaults.KC5.contactFault = true;
  state.relayFaults.KC5.contactStuckState = true; // actuated = NC open

  state.sbtPressed = true;
  runLiveSeconds(1.5);
  state.sbtPressed = false;
  runLiveSeconds(2.0);

  assert.equal(state.nodes.w106a, false);
  assert.equal(state.coils.KC1, false);
  assert.equal(state.contactStates.KC1, false);
  assert.equal(state.coils.KC3, false);
  assert.equal(state.coils.KC2, true); // System 2 still latches
});
