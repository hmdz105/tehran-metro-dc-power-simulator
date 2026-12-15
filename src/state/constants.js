// =========================================================================
// Shared Constants for DKZ11A DC Power Supply Circuit Simulator
// =========================================================================

export const STEP_RELAY_DELAY = 1.0; // ~1.0s mechanical delay between coil & contactor

export const RELAY_IDS = ['KC1', 'KC2', 'KC3', 'KC4', 'KM1', 'KM2', 'KC5', 'KC6'];

export const SVG_NS = 'http://www.w3.org/2000/svg';

export const BUS_Y = {
  110: 118,
  121: 154,
  122: 190,
  123: 226
};

export const MCB_QUICK_CONTROLS = [
  { id: 'QF1', sub: 'GB1 Main' },
  { id: 'QF2', sub: 'GB2 Main' },
  { id: 'QF3', sub: 'Sys1 121' },
  { id: 'QF4', sub: 'Sys2 121' },
  { id: 'QF24', sub: 'ACM1 Pwr' },
  { id: 'QF25', sub: 'ACM2 Pwr' },
  { id: 'QF5', sub: 'PVL1' },
  { id: 'QF17', sub: 'DCCP1' },
  { id: 'QF241', sub: '24V Pump' }
];
