// =========================================================================
// Declarative Consumer MCB Bank Definitions (DKZ11A-00-00-000DY Sh.12)
// =========================================================================

export const M1_M2_BANK = {
  xFeed: 122,
  columns: [
    { x: 85,  top: { id: 'M1_QF10', qf: 'QF10', wire: '407', name: 'DC LAMP', dwg: 'DWG.17' },  bot: { id: 'M1_QF20', qf: 'QF20', wire: '130', name: 'TCC EQUIP', dwg: 'DWG.50' } },
    { x: 160, top: { id: 'M1_QF11', qf: 'QF11', wire: '780', name: 'INVERTER', dwg: 'DWG.38' }, bot: { id: 'M1_QF21', qf: 'QF21', wire: '469', name: 'DISPLAY', dwg: 'DWG.31' } },
    { x: 235, top: { id: 'M1_QF15', qf: 'QF15', wire: '650', name: 'CAR DOOR', dwg: 'DWG.21' }, bot: { id: 'M1_QF23', qf: 'QF23', wire: '300', name: 'BRAKE PWR', dwg: 'DWG.7' } },
    { x: 310, top: { id: 'M1_QF12', qf: 'QF12', wire: '460', name: 'PA', dwg: 'DWG.32' },       bot: { id: 'M1_QF29', qf: 'QF29', wire: '141', name: 'MCM1 PWR', dwg: 'DWG.42' } },
    { x: 385, top: { id: 'M1_QF36', qf: 'QF36', wire: '468', name: 'LCD', dwg: 'DWG.18' },      bot: { id: 'M1_QF30', qf: 'QF30', wire: '142', name: 'MCM2 PWR', dwg: 'DWG.42' } },
    { x: 460, top: null,                                                                       bot: { id: 'M1_QF33', qf: 'QF33', wire: '143', name: 'HV BOX', dwg: 'DWG.42' } },
    { x: 535, top: null,                                                                       bot: { id: 'M1_QF35', qf: 'QF35', wire: 'VH4', name: 'SPARE', dwg: '' } }
  ]
};

export const MA_BANK = {
  xFeed: 687,
  columns: [
    { x: 650,  top: { id: 'MA_QF10', qf: 'QF10', wire: '407', name: 'DC LAMP', dwg: 'DWG.17' },  bot: { id: 'MA_QF20', qf: 'QF20', wire: '130', name: 'TCC EQUIP', dwg: 'DWG.49' } },
    { x: 725,  top: { id: 'MA_QF11', qf: 'QF11', wire: '780', name: 'INVERTER', dwg: 'DWG.38' }, bot: { id: 'MA_QF21', qf: 'QF21', wire: '469', name: 'DISPLAY', dwg: 'DWG.31' } },
    { x: 800,  top: { id: 'MA_QF15', qf: 'QF15', wire: '650', name: 'CAR DOOR', dwg: 'DWG.21' }, bot: { id: 'MA_QF22', qf: 'QF22', wire: '907', name: 'COMPRESSOR', dwg: 'DWG.19' } },
    { x: 875,  top: { id: 'MA_QF12', qf: 'QF12', wire: '460', name: 'PA', dwg: 'DWG.32' },       bot: { id: 'MA_QF23', qf: 'QF23', wire: '300', name: 'BRAKE PWR', dwg: 'DWG.7' } },
    { x: 950,  top: { id: 'MA_QF36', qf: 'QF36', wire: '468', name: 'LCD', dwg: 'DWG.18' },      bot: { id: 'MA_QF29', qf: 'QF29', wire: '141', name: 'MCM1 PWR', dwg: 'DWG.42' } },
    { x: 1025, top: null,                                                                       bot: { id: 'MA_QF30', qf: 'QF30', wire: '142', name: 'MCM2 PWR', dwg: 'DWG.42' } },
    { x: 1100, top: null,                                                                       bot: { id: 'MA_QF33', qf: 'QF33', wire: '143', name: 'HV BOX', dwg: 'DWG.42' } },
    { x: 1175, top: null,                                                                       bot: { id: 'MA_QF35', qf: 'QF35', wire: 'VH4', name: 'SPARE', dwg: '' } }
  ]
};

export const T1_T2_BANK = {
  xFeed: 1327,
  columns: [
    { x: 1290, top: { id: 'T_QF10', qf: 'QF10', wire: '407', name: 'DC LAMP', dwg: 'DWG.17' },  bot: { id: 'T_QF20', qf: 'QF20', wire: '130', name: 'TCC EQUIP', dwg: 'DWG.48' } },
    { x: 1365, top: { id: 'T_QF11', qf: 'QF11', wire: '780', name: 'INVERTER', dwg: 'DWG.38' }, bot: { id: 'T_QF21', qf: 'QF21', wire: '469', name: 'DISPLAY', dwg: 'DWG.31' } },
    { x: 1440, top: { id: 'T_QF15', qf: 'QF15', wire: '650', name: 'CAR DOOR', dwg: 'DWG.21' }, bot: { id: 'T_QF22', qf: 'QF22', wire: '907', name: 'COMPRESSOR', dwg: 'DWG.19' } },
    { x: 1515, top: { id: 'T_QF16', qf: 'QF16', wire: '441', name: 'EXT PWR', dwg: 'DWG.18' },  bot: { id: 'T_QF23', qf: 'QF23', wire: '300', name: 'BRAKE PWR', dwg: 'DWG.7' } },
    { x: 1590, top: { id: 'T_QF36', qf: 'QF36', wire: '468', name: 'LCD', dwg: 'DWG.18' },      bot: { id: 'T_QF33', qf: 'QF33', wire: '143', name: 'HV BOX', dwg: 'DWG.43' } },
    { x: 1665, top: null,                                                                       bot: { id: 'T_QF35', qf: 'QF35', wire: 'VH4', name: 'SPARE', dwg: '' } },
    { x: 1740, top: null,                                                                       bot: { id: 'T_QF12', qf: 'QF12', wire: '460', name: 'PA', dwg: 'DWG.32' } }
  ]
};

export const MC1_MC2_BANK = {
  xFeed: 3979,
  columns: [
    { x: 3940, top: { id: 'MC_QF8',  qf: 'QF8',  wire: '417', name: 'HEAD LAMP',   dwg: 'DWG.16' }, bot: { id: 'MC_QF18', qf: 'QF18', wire: '201',  name: 'TRACTION',    dwg: 'DWG.5' } },
    { x: 4018, top: { id: 'MC_QF9',  qf: 'QF9',  wire: '801', name: 'SIGNAL',      dwg: 'DWG.36' }, bot: { id: 'MC_QF19', qf: 'QF19', wire: '301',  name: 'BRAKING',     dwg: 'DWG.7' } },
    { x: 4096, top: { id: 'MC_QF10', qf: 'QF10', wire: '407', name: 'DC LAMP',     dwg: 'DWG.16' }, bot: { id: 'MC_QF20', qf: 'QF20', wire: '130',  name: 'TCC EQUIP',   dwg: 'DWG.44~48' } },
    { x: 4174, top: { id: 'MC_QF11', qf: 'QF11', wire: '780', name: 'INVERTER',    dwg: 'DWG.38' }, bot: { id: 'MC_QF21', qf: 'QF21', wire: '469',  name: 'DISPLAY',     dwg: 'DWG.30~31' } },
    { x: 4252, top: { id: 'MC_QF12', qf: 'QF12', wire: '460', name: 'PA',          dwg: 'DWG.34' }, bot: { id: 'MC_QF23', qf: 'QF23', wire: '300',  name: 'BRAKE PWR',   dwg: 'DWG.7' } },
    { x: 4330, top: { id: 'MC_QF13', qf: 'QF13', wire: '466', name: 'RADIO',       dwg: 'DWG.33' }, bot: { id: 'MC_QF26', qf: 'QF26', wire: '901',  name: 'COMP CTRL',   dwg: 'DWG.19' } },
    { x: 4408, top: { id: 'MC_QF14', qf: 'QF14', wire: '601', name: 'DOOR CTRL',   dwg: 'DWG.21' }, bot: { id: 'MC_QF27', qf: 'QF27', wire: '700',  name: 'HVAC',        dwg: 'DWG.25' } },
    { x: 4486, top: { id: 'MC_QF15', qf: 'QF15', wire: '650', name: 'CAR DOOR',    dwg: 'DWG.21' }, bot: { id: 'MC_QF28', qf: 'QF28', wire: '481',  name: 'HEATER CTRL', dwg: 'DWG.15' } },
    { x: 4564, top: null,                                                                           bot: { id: 'MC_QF29', qf: 'QF29', wire: '141',  name: 'MCM1 PWR',    dwg: 'DWG.42' } },
    { x: 4642, top: null,                                                                           bot: { id: 'MC_QF30', qf: 'QF30', wire: '142',  name: 'MCM2 PWR',    dwg: 'DWG.42' } },
    { x: 4720, top: null,                                                                           bot: { id: 'MC_QF31', qf: 'QF31', wire: '850', gndWire: '100A', doublePole: true, name: 'ATP', dwg: 'DWG.10' } },
    { x: 4798, top: null,                                                                           bot: { id: 'MC_QF32', qf: 'QF32', wire: '470',  name: 'WIPER',       dwg: 'DWG.34' } },
    { x: 4876, top: null,                                                                           bot: { id: 'MC_QF33', qf: 'QF33', wire: '143',  name: 'HV BOX',      dwg: 'DWG.43' } },
    { x: 4954, top: null,                                                                           bot: { id: 'MC_QF35', qf: 'QF35', wire: 'VH4',  name: 'SPARE',       dwg: '' } },
    { x: 5032, top: null,                                                                           bot: { id: 'MC_QF36', qf: 'QF36', wire: '468',  name: 'LCD',         dwg: 'DWG.18' } }
  ]
};

export const CAB_24V_BRANCHES = [
  { id: 'QF241', x: 3865, wire: '24V11', lines: ['CAB WATER', 'PUMP'],       spare: false },
  { id: 'QF242', x: 3980, wire: '24V12', lines: ['CAB SUN', 'SHADE'],        spare: false },
  { id: 'QF243', x: 4095, wire: '24V13', lines: ['SPARE'],                   spare: true  },
  { id: 'QF244', x: 4210, wire: '24V14', lines: ['CAB', '(DDIO)'],           spare: false },
  { id: 'QF245', x: 4325, wire: '24V15', lines: ['CAB CONTROL', 'CIRCUIT'],  spare: false }
];
